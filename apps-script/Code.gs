// GERADO por scripts-build-gas.mjs — não edite aqui.
if(!Object.hasOwn)Object.hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
// Mapa só de rótulos legados: erros antigos guardam o id ("fisica"); novos guardam texto livre.
const notebookSubjects = {
  biologia: { label: "Biologia", short: "Bio", tone: "green" },
  fisica: { label: "Física", short: "Fís", tone: "amber" },
  quimica: { label: "Química", short: "Quím", tone: "lilac" },
  matematica: { label: "Matemática", short: "Mat", tone: "blue" },
  portugues: { label: "Português", short: "Port", tone: "amber" },
  historia: { label: "História", short: "Hist", tone: "coral" },
  geografia: { label: "Geografia", short: "Geo", tone: "teal" },
  humanidades: { label: "Humanidades", short: "Hum", tone: "pink" },
  literatura: { label: "Literatura", short: "Lit", tone: "amber" }
};
const notebookExams = {
  enem: { label: "ENEM", tone: "amber" },
  fuvest: { label: "FUVEST", tone: "blue" },
  unicamp: { label: "UNICAMP", tone: "teal" },
  vunesp: { label: "VUNESP", tone: "lilac" }
};
const notebookCategories = {
  conceitual: { label: "Conceitual", tone: "blue" },
  conta: { label: "Conta (cálculo)", tone: "coral" },
  leitura: { label: "Leitura", tone: "amber" },
  lacuna: { label: "Lacuna", tone: "lilac" },
  cronico: { label: "Crônico", tone: "coral" },
  distracao: { label: "Distração", tone: "teal" },
  interpretacao: { label: "Interpretação", tone: "neutral" }
};
const notebookLimits = { topic: 160, subject: 100, exam: 100, description: 3000, occurrences: 9999 };
const validNotebookSubject = value => typeof value === "string" && Boolean(value.trim()) && value.trim().length <= notebookLimits.subject;
const validNotebookExam = value => typeof value === "string" && value.trim().length <= notebookLimits.exam;
const notebookSubject = value => (Object.hasOwn(notebookSubjects,value) ? notebookSubjects[value].label : value.trim());
const notebookExam = value => Object.values(notebookExams).find(option=>option.label.toLowerCase()===value.toLowerCase()) ??
  {label:value,tone:"neutral"};
const notebookTags = {
  frequente: { label: "Frequente", tone: "amber" },
  extremo: { label: "Extremo", tone: "coral" },
  rapido: { label: "Rápido", tone: "blue" },
  "cai-sempre": { label: "Cai sempre", tone: "teal" }
};
const cardFields = {
  materia: {label:"Disciplina",limit:80,required:true},
  assunto: {label:"Assunto",limit:160,required:true},
  subtopico: {label:"Subtópico",limit:160},
  pergunta: {label:"Pergunta",limit:1000,required:true,multiline:true},
  resposta: {label:"Resposta",limit:4000,required:true,multiline:true},
  trecho_origem: {label:"Trecho de origem",limit:4000,multiline:true},
  fonte: {label:"Fonte",limit:500}
};
const cardStatus = {pending:"a revisar",approved:"aprovado"};
const normalizeCardText = text => text.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s+/g," ").trim();
const cardKey = card => normalizeCardText(card.pergunta).replace(/[?!.]+$/,"").trim();

function validCardFields(card) {
  return Boolean(card && Object.entries(cardFields).every(([key,{limit,required}]) =>
    typeof card[key] === "string" && card[key].length <= limit && (!required || card[key].trim())
  ) && cardKey(card));
}

function importedCards(input, existing, makeId) {
  const list = Array.isArray(input) ? input : input?.cards;
  if (!Array.isArray(list) || !list.length) throw new Error("O JSON precisa conter uma lista de cards.");
  const seen = new Set(existing.map(cardKey));
  const added = [];
  let duplicates = 0;
  for (const [index,row] of list.entries()) {
    const card = Object.fromEntries(Object.entries(cardFields).map(([key,rule]) => {
      const value = row?.[key];
      return [key,typeof value === "string" ? value.trim() : !rule.required && value == null ? "" : value];
    }));
    if (!validCardFields(card)) throw new Error("Card " + (index + 1) + ": confira os campos obrigatórios e seus limites.");
    const key = cardKey(card);
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    added.push({...card,id:makeId(),status:cardStatus.pending,revisoes:[]});
  }
  return {added,duplicates};
}

function scheduleCard(card, offsets, dayForOffset) {
  return {...card,status:cardStatus.approved,revisoes:offsets.map(intervalo=>({intervalo,dia:dayForOffset(intervalo)}))};
}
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
        !validNotebookSubject(row.subject) || !validNotebookExam(row.exam) ||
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

function validCards(cards) {
  if (!Array.isArray(cards)) return false;
  const ids = new Set();
  const questions = new Set();
  for (const card of cards) {
    if (!validCardFields(card) || !id(card.id) || ids.has(card.id) || questions.has(cardKey(card)) ||
        !Object.values(cardStatus).includes(card.status) || !Array.isArray(card.revisoes)) return false;
    const approved = card.status === cardStatus.approved;
    if (approved !== Boolean(card.revisoes.length)) return false;
    const offsets = new Set();
    for (const step of card.revisoes) {
      if (!step || !validDay(step.dia) || !Number.isInteger(step.intervalo) ||
          step.intervalo < 1 || step.intervalo > 365 || offsets.has(step.intervalo) ||
          (step.concluidaEm !== undefined && !validDay(step.concluidaEm))) return false;
      offsets.add(step.intervalo);
    }
    ids.add(card.id);
    questions.add(cardKey(card));
  }
  return true;
}

function validState(state) {
  if (!state || ![state.nodes,state.history,state.agenda].every(Array.isArray)) return false;
  if (state.errors !== undefined && !validNotebook(state.errors)) return false;
  if (state.cards !== undefined && !validCards(state.cards)) return false;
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

// ===== Revisão em Dia — servidor Google Apps Script =====
// Dados de cada pessoa ficam no Google Drive DELA: pasta "Revisão em Dia" > dados.json,
// com cópias diárias em "Revisão em Dia/Backups" (formato de backup do app, últimos 30 dias).
const PASTA = "Revisão em Dia", ARQUIVO = "dados.json", PASTA_BACKUPS = "Backups", DIAS_BACKUP = 30;
const LIMITE_BYTES = 512 * 1024;

function doGet() {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Revisão em Dia")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
function dono_() { return Session.getActiveUser().getEmail() || Session.getTemporaryActiveUserKey(); }
function pasta_() {
  const it = DriveApp.getFoldersByName(PASTA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PASTA);
}
function subpasta_(pai, nome) {
  const it = pai.getFoldersByName(nome);
  return it.hasNext() ? it.next() : pai.createFolder(nome);
}
function arquivo_(pasta) { const it = pasta.getFilesByName(ARQUIVO); return it.hasNext() ? it.next() : null; }
function ler_(arq) {
  if (!arq) return { revision: 0, data: null };
  const rec = JSON.parse(arq.getBlob().getDataAsString());
  return { revision: rec.revision || 0, data: rec.data || null };
}
function limpar_(data) {
  return JSON.parse(JSON.stringify({
    nodes: data.nodes.map(({ id, name, parent, color }) => ({ id, name, parent, color })),
    history: data.history.map(({ id, node, day, notes, minutes, plannedDay, cycle, offset }) => ({ id, node, day, notes, minutes, plannedDay, cycle, offset })),
    agenda: data.agenda.map(({ id, node, day, notes, cycle, offset }) => ({ id, node, day, notes, cycle, offset })),
    errors: data.errors && data.errors.map(({ id, subject, exam, topic, category, tags, occurrences, description, updatedDay, updatedAt }) =>
      ({ id, subject, exam, topic, category, tags, occurrences, description, updatedDay, updatedAt })),
    cards: data.cards && data.cards.map(card => Object.assign(
      Object.fromEntries(Object.keys(cardFields).map(key => [key, card[key]])),
      { id: card.id, status: card.status, revisoes: card.revisoes.map(({ intervalo, dia, concluidaEm }) => ({ intervalo, dia, concluidaEm })) }))
  }));
}
function backupDiario_(pasta, data) {
  const dir = subpasta_(pasta, PASTA_BACKUPS);
  const dia = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
  const nome = "backup-" + dia + ".json";
  const conteudo = JSON.stringify({ format: "revisao-em-dia", version: 1, exportedAt: new Date().toISOString(), data });
  const it = dir.getFilesByName(nome);
  if (it.hasNext()) it.next().setContent(conteudo); else dir.createFile(nome, conteudo, "application/json");
  const todos = [];
  const lista = dir.getFiles();
  while (lista.hasNext()) { const f = lista.next(); if (/^backup-\d{4}-\d{2}-\d{2}\.json$/.test(f.getName())) todos.push(f); }
  todos.sort((a, b) => a.getName() < b.getName() ? 1 : -1).slice(DIAS_BACKUP).forEach(f => f.setTrashed(true));
}

// Chamado pelo app via google.script.run
function apiCarregar() {
  const rec = ler_(arquivo_(pasta_()));
  return JSON.stringify({ owner: dono_(), revision: rec.revision, data: rec.data });
}
function apiSalvar(texto) {
  if (typeof texto !== "string") return JSON.stringify({ status: 400 });
  if (Utilities.newBlob(texto).getBytes().length > LIMITE_BYTES) return JSON.stringify({ status: 413 });
  let body;
  try { body = JSON.parse(texto); } catch (e) { return JSON.stringify({ status: 400 }); }
  if (!body || body.owner !== dono_()) return JSON.stringify({ status: 409 });
  if (!Number.isSafeInteger(body.revision) || body.revision < 0 || !validState(body.data)) return JSON.stringify({ status: 400 });
  const lock = LockService.getUserLock();
  lock.waitLock(20000);
  try {
    const pasta = pasta_();
    const arq = arquivo_(pasta);
    const atual = ler_(arq);
    if (atual.revision !== body.revision) return JSON.stringify({ status: 409 });
    const data = Object.assign({}, atual.data || {}, limpar_(body.data));
    const revision = atual.revision + 1;
    const conteudo = JSON.stringify({ format: "revisao-em-dia", version: 1, revision, savedAt: new Date().toISOString(), data });
    if (arq) arq.setContent(conteudo); else pasta.createFile(ARQUIVO, conteudo, "application/json");
    try { backupDiario_(pasta, data); } catch (e) { console.error("backup diário falhou: " + e); }
    return JSON.stringify({ status: 200, revision });
  } finally { lock.releaseLock(); }
}
