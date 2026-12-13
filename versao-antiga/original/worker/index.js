const assetTypes = {
  "/": "text/html; charset=utf-8",
  "/style.css": "text/css; charset=utf-8",
  "/app.js": "text/javascript; charset=utf-8"
};
const maxPayloadBytes = 512 * 1024;
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin"
};
const json = (body, status = 200) => Response.json(body, {status, headers});
const id = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const validChoice = (choices, value) => typeof value === "string" && Object.hasOwn(choices,value);
const validDay = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

function validNotebook(rows) {
  if (!Array.isArray(rows)) return false;
  const seen = new Set();
  for (const row of rows) {
    if (!row || !id(row.id) || seen.has(row.id) ||
        !validChoice(notebookSubjects,row.subject) || !validChoice(notebookExams,row.exam) ||
        !validChoice(notebookCategories,row.category) || typeof row.topic !== "string" ||
        (row.tags !== undefined && (!Array.isArray(row.tags) || row.tags.length > Object.keys(notebookTags).length ||
          new Set(row.tags).size !== row.tags.length || !row.tags.every(tag => validChoice(notebookTags,tag)))) ||
        !row.topic.trim() || row.topic.length > notebookLimits.topic ||
        typeof row.description !== "string" || row.description.length > notebookLimits.description ||
        !Number.isInteger(row.occurrences) || row.occurrences < 0 || row.occurrences > notebookLimits.occurrences ||
        !validDay(row.updatedDay) || !Number.isSafeInteger(row.updatedAt) || row.updatedAt < 0) return false;
    seen.add(row.id);
  }
  return true;
}

function validState(state) {
  if (!state || ![state.nodes,state.history,state.agenda].every(Array.isArray)) return false;
  if (state.errors !== undefined && !validNotebook(state.errors)) return false;
  const nodes = new Map();
  for (const node of state.nodes) {
    if (!node || !id(node.id) || nodes.has(node.id) || typeof node.name !== "string" ||
        !node.name.trim() || node.name.length > 80 ||
        (node.parent === null ? !Number.isInteger(node.color) || node.color < 0 || node.color > 5 : !id(node.parent))) return false;
    nodes.set(node.id, node);
  }
  for (const node of nodes.values()) {
    const path = new Set([node.id]);
    for (let parent = node.parent; parent !== null; parent = nodes.get(parent).parent) {
      if (!nodes.has(parent) || path.has(parent)) return false;
      path.add(parent);
    }
  }
  const seen = new Set();
  for (const row of [...state.history,...state.agenda]) {
    if (!row || !id(row.id) || seen.has(row.id) || !nodes.has(row.node) ||
        !validDay(row.day) || typeof row.notes !== "string" || row.notes.length > 1200 ||
        (row.minutes != null && (!Number.isInteger(row.minutes) || row.minutes < 1 || row.minutes > 1440)) ||
        (row.plannedDay != null && !validDay(row.plannedDay)) ||
        (row.cycle == null ? row.offset != null : !id(row.cycle) || !Number.isInteger(row.offset) || row.offset < 1 || row.offset > 365)) return false;
    seen.add(row.id);
  }
  return true;
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxPayloadBytes) {
      await reader.cancel();
      throw new RangeError("payload limit");
    }
    text += decoder.decode(value,{stream:true});
  }
  return JSON.parse(text + decoder.decode());
}

async function studyState(request, env, url) {
  const owner = request.headers.get("oai-authenticated-user-id");
  if (!owner || !request.headers.get("oai-authenticated-user-email")) return json({error:"sign_in"},401);
  if (request.method === "GET") {
    const record = await env.DB.prepare("SELECT revision, payload FROM study_state WHERE owner_id = ?").bind(owner).first();
    return json({owner, revision:record?.revision ?? 0, data:record ? JSON.parse(record.payload) : null});
  }
  if (request.method !== "PUT") return json({error:"method"},405);
  if (request.headers.get("Origin") !== url.origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return json({error:"origin"},403);
  let body;
  try { body = await readBody(request); }
  catch (error) { return json({error:error instanceof RangeError?"size":"invalid"},error instanceof RangeError?413:400); }
  if (body?.owner !== owner) return json({error:"account_changed"},409);
  if (!Number.isSafeInteger(body.revision) || body.revision < 0 || !validState(body.data)) return json({error:"invalid"},400);
  const {revision,data} = body;
  const payload = JSON.stringify({
    nodes:data.nodes.map(({id,name,parent,color})=>({id,name,parent,color})),
    history:data.history.map(({id,node,day,notes,minutes,plannedDay,cycle,offset})=>({id,node,day,notes,minutes,plannedDay,cycle,offset})),
    agenda:data.agenda.map(({id,node,day,notes,cycle,offset})=>({id,node,day,notes,cycle,offset})),
    errors:data.errors?.map(({id,subject,exam,topic,category,tags,occurrences,description,updatedDay,updatedAt})=>
      ({id,subject,exam,topic,category,tags,occurrences,description,updatedDay,updatedAt}))
  });
  const statement = revision === 0
    ? env.DB.prepare("INSERT INTO study_state(owner_id, revision, payload) VALUES (?, 1, ?) ON CONFLICT(owner_id) DO NOTHING").bind(owner,payload)
    : env.DB.prepare("UPDATE study_state SET payload = json_patch(payload, ?), revision = revision + 1 WHERE owner_id = ? AND revision = ?").bind(payload,owner,revision);
  const result = await statement.run();
  if (!result.meta.changes) return json({error:"revision"},409);
  return json({revision:revision+1});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/study-state") {
      try { return await studyState(request,env,url); }
      catch {
        console.error("Study state database operation failed");
        return json({error:"storage"},503);
      }
    }
    if (!["GET","HEAD"].includes(request.method) || !Object.hasOwn(assetTypes,url.pathname)) {
      return new Response("Página não encontrada",{status:404,headers});
    }
    return new Response(request.method === "HEAD" ? null : assets[url.pathname],{
      headers:{
        ...headers,
        "content-type":assetTypes[url.pathname],
        "Content-Security-Policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'self'; object-src 'none'"
      }
    });
  }
};
