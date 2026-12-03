import { createServer } from "node:http";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import { loginPattern, newSecret, verifyPassword } from "./credentials.mjs";
import { openDatabase, workerDatabase } from "./database.mjs";
import worker from "../original/dist/server/index.js";

process.umask(0o077);
const origin = new URL(process.env.REVISAO_ORIGIN ?? "http://localhost:3000");
const host = process.env.REVISAO_HOST ?? "127.0.0.1";
const port = Number(process.env.REVISAO_PORT ?? 3000);
const secure = origin.protocol === "https:";
const loopback = ["localhost","127.0.0.1","[::1]"];
if (origin.href !== origin.origin + "/" || origin.username || origin.password ||
    (!secure && (origin.protocol !== "http:" || !loopback.includes(origin.hostname) ||
    !["127.0.0.1","::1","localhost"].includes(host)))) {
  throw new Error("Use uma origem HTTPS pública ou HTTP com servidor restrito ao endereço local.");
}
const db = openDatabase();
const env = { DB: workerDatabase(db) };
const cookieName = secure ? "__Host-revisao" : "revisao";
const ttl = 7 * 24 * 60 * 60;
const digest = token => createHash("sha256").update(token).digest("hex");
const selectSession = db.prepare(`SELECT local_accounts.id, local_accounts.login FROM local_sessions
  JOIN local_accounts ON local_accounts.id = local_sessions.account_id WHERE digest = ? AND expires_at > ?`);
const securityHeaders = {
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"same-origin",
  "Content-Security-Policy":"default-src 'self'; style-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
};
if (secure) securityHeaders["Strict-Transport-Security"] = "max-age=31536000";

const cookie = (value, maxAge) => `${cookieName}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
function getToken(request) {
  const field = request.headers.get("Cookie")?.split(";").map(part => part.trim())
    .find(part => part.startsWith(cookieName + "="));
  const token = field?.slice(cookieName.length + 1);
  return /^[\w-]{32}$/.test(token ?? "") ? token : null;
}
const redirect = (location, cookieValue) => new Response(null, {
  status:303, headers:{ Location:location, ...(cookieValue ? {"Set-Cookie":cookieValue} : {}) }
});
const escape = value => value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function returnPath(value) {
  return /^\/#(?:historico|materias|agenda|erros|backup)(?:\/[a-z0-9_-]+)*$/i.test(value ?? "") ? value : "/";
}
function authPage(title, content, status = 200) {
  return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Revisão em Dia</title>
    <link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/conta.css">
    <main class="account-page"><section class="panel"><h1>${title}</h1>${content}</section></main></html>`, {
    status, headers:{"Content-Type":"text/html; charset=utf-8"}
  });
}
function loginPage(next, status = 200, message = "") {
  return authPage("Entrar no Revisão em Dia",`
    ${message ? `<p role="alert">${message}</p>` : ""}
    <form method="post" action="/entrar">
      <input type="hidden" name="return_to" value="${escape(next)}">
      <label class="field">Usuário<input name="login" autocomplete="username" maxlength="40" required></label>
      <label class="field">Senha<input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>
      <button class="btn primary" type="submit">Entrar</button>
    </form>`,status);
}
async function readLogin(request) {
  if (!request.body || request.headers.get("Content-Type")?.split(";")[0] !== "application/x-www-form-urlencoded") return null;
  const decoder = new TextDecoder();
  let text = "";
  let count = 0;
  for await (const chunk of request.body) {
    count += chunk.byteLength;
    if (count > 2048) return null;
    text += decoder.decode(chunk, {stream:true});
  }
  return new URLSearchParams(text + decoder.decode());
}

let activeLoginChecks = 0;
let failures = 0;
let resetAt = 0;
async function signIn(request, url, token) {
  if (request.method === "GET") return loginPage(returnPath(url.searchParams.get("return_to")));
  if (request.method !== "POST") return new Response(null,{status:405});
  if (request.headers.get("Origin") !== origin.origin) return new Response(null,{status:403});
  const form = await readLogin(request);
  if (!form) return loginPage("/",400,"Não foi possível ler o formulário.");
  const next = returnPath(form.get("return_to"));
  const login = form.get("login")?.trim().toLowerCase() ?? "";
  const password = form.get("password") ?? "";
  if (!loginPattern.test(login) || !password || password.length > 256) return loginPage(next,401,"Usuário ou senha inválidos.");
  const now = Date.now();
  if (now >= resetAt) { failures = 0; resetAt = now + 60_000; }
  if (activeLoginChecks >= 1 || failures >= 8) return loginPage(next,429,"Aguarde um minuto e tente entrar novamente.");

  activeLoginChecks++;
  try {
    const account = db.prepare("SELECT * FROM local_accounts WHERE login = ?").get(login);
    if (!(await verifyPassword(password,account))) {
      failures++;
      return loginPage(next,401,"Usuário ou senha inválidos.");
    }
    const session = newSecret();
    const seconds = Math.floor(Date.now() / 1000);
    db.prepare("DELETE FROM local_sessions WHERE expires_at <= ?").run(seconds);
    if (token) db.prepare("DELETE FROM local_sessions WHERE digest = ?").run(digest(token));
    const result = db.prepare(`INSERT INTO local_sessions (digest, account_id, expires_at)
      SELECT ?, id, ? FROM local_accounts WHERE id = ? AND password_hash = ?`)
      .run(digest(session),seconds + ttl,account.id,account.password_hash);
    if (!result.changes) return loginPage(next,401,"Usuário ou senha inválidos.");
    return redirect(next,cookie(session,ttl));
  } finally { activeLoginChecks--; }
}

async function route(request) {
  const url = new URL(request.url);
  const token = getToken(request);
  if (url.pathname === "/entrar") return signIn(request,url,token);
  if (url.pathname === "/sair") {
    if (request.method === "GET") return authPage("Sair da conta",`
      <form method="post" action="/sair"><a class="btn secondary" href="/">Voltar</a>
      <button class="btn primary" type="submit">Sair</button></form>`);
    if (request.method !== "POST") return new Response(null,{status:405});
    if (request.headers.get("Origin") !== origin.origin) return new Response(null,{status:403});
    if (token) db.prepare("DELETE FROM local_sessions WHERE digest = ?").run(digest(token));
    return redirect("/",cookie("",0));
  }
  if (url.pathname === "/conta.css" && ["GET","HEAD"].includes(request.method)) {
    return new Response(request.method === "HEAD" ? null :
      ".account-page{max-width:520px;margin:6vh auto}.account-page section{padding:24px}.account-page form,.account-page p{margin-top:16px}.account-page form{display:grid;gap:14px}.account-page h1{font-size:1.5rem}", {
      headers:{"Content-Type":"text/css; charset=utf-8"}
    });
  }

  const account = token ? selectSession.get(digest(token),Math.floor(Date.now() / 1000)) : null;
  if (account) {
    request.headers.set("oai-authenticated-user-id",account.id);
    request.headers.set("oai-authenticated-user-email",account.login + "@revisao.local");
  }
  const response = await worker.fetch(request,env);
  if (request.method !== "GET" || !response.ok || !["/","/app.js"].includes(url.pathname)) return response;
  const body = (await response.text())
    .replace("/signin-with-chatgpt","/entrar")
    .replace("Entrar com ChatGPT","Entrar")
    .replace("/signout-with-chatgpt?return_to=%2F","/sair");
  return new Response(body,{status:response.status,headers:response.headers});
}

createServer(async (incoming,outgoing) => {
  try {
    const url = new URL(incoming.url,origin);
    if (url.origin !== origin.origin || !incoming.url.startsWith("/")) {
      outgoing.writeHead(400,securityHeaders).end();
      return;
    }
    const method = incoming.method;
    const headers = new Headers(incoming.headers);
    headers.delete("oai-authenticated-user-id");
    headers.delete("oai-authenticated-user-email");
    const body = ["GET","HEAD"].includes(method) ? undefined : Readable.toWeb(incoming);
    const response = await route(new Request(url,{method,headers,body,duplex:"half"}));
    outgoing.writeHead(response.status,{...securityHeaders,...Object.fromEntries(response.headers)});
    outgoing.end(method === "HEAD" ? undefined : Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error("Falha ao processar requisição:", error.name);
    outgoing.writeHead(500,securityHeaders).end("Falha interna");
  }
}).listen(port,host,() => console.log("Revisão em Dia: " + origin.origin));
