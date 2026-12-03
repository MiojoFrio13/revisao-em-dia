"use strict";

const icons = {
  layers:"<path d='m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5'/>",
  history:"<path d='M3 12a9 9 0 1 1 3 6.7M3 5v7h7m2-5v5l3 2'/>",
  book:"<path d='M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1 0-4h13M8 7h7m-7 4h5'/>",
  notebook:"<rect x='5' y='3' width='15' height='18' rx='2'/><path d='M3 7h4M3 12h4m-4 5h4m4-8 5 5m0-5-5 5'/>",
  calendar:"<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M16 3v4M8 3v4M3 10h18m-13 6h2m4 0h2'/>",
  device:"<rect x='3' y='4' width='18' height='13' rx='2'/><path d='M8 21h8m-4-4v4'/>",
  chevron:"<path d='m9 18 6-6-6-6'/>",
  plus:"<path d='M12 5v14M5 12h14'/>",
  check:"<path d='m5 12 5 5L20 7'/>",
  clock:"<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>",
  search:"<circle cx='10.5' cy='10.5' r='6'/><path d='m15 15 5 5'/>",
  edit:"<path d='M12 20H4v-4L16 4a2.8 2.8 0 0 1 4 4L8 20m6-14 4 4'/>",
  trash:"<path d='M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5'/>",
  close:"<path d='m6 6 12 12M6 18 18 6'/>",
  download:"<path d='M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'/>"
};
const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const icon = name => `<span data-icon="${name}">${svg(name)}</span>`;
const $ = selector => document.querySelector(selector);
const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const accentless = value => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
const uid = () => crypto.randomUUID();
const pad = n => String(n).padStart(2,"0");
const dayKey = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
const fromDay = day => { const [year,month,date] = day.split("-").map(Number); const local = new Date(2000,0,1,12); local.setFullYear(year,month-1,date); return local; };
const shift = (day, amount) => { const date=fromDay(day); date.setDate(date.getDate()+amount); return dayKey(date); };
const today = () => dayKey(new Date());
const displayDate = day => fromDay(day).toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"}).replaceAll(".","");
const palette = [
  ["#101e36","#c1dfff","#719fe0"], ["#102a1c","#c6f1ce","#71b88a"],
  ["#321e0f","#ffe0a8","#ce9c55"], ["#271936","#efd8ff","#b595d0"],
  ["#351922","#ffd6e1","#d08ca7"], ["#10292e","#bff0f4","#6cbdc9"]
];
const seed = [
  {id:"fis",name:"Física",parent:null,color:0},{id:"eletro",name:"Eletrodinâmica",parent:"fis"},{id:"res",name:"Resistores",parent:"eletro"},{id:"cap",name:"Capacitores",parent:"eletro"},
  {id:"mat",name:"Matemática",parent:null,color:1},{id:"func",name:"Funções",parent:"mat"},
  {id:"hist",name:"História",parent:null,color:2},{id:"brasil",name:"Brasil República",parent:"hist"},
  {id:"port",name:"Português",parent:null,color:3},{id:"geo",name:"Geografia",parent:null,color:5},{id:"bio",name:"Biologia",parent:null,color:1},{id:"qui",name:"Química",parent:null,color:4}
];
const legacyKey = "revisao-em-dia:v1";
const importedKey = "revisao-em-dia:imported";
const stateEndpoint = "/api/study-state";
const backupFormat = "revisao-em-dia";
const backupVersion = 1;
const maxBackupBytes = 513 * 1024;
const view = $("#view"), modal = $("#modal"), modalContent = $("#modal-content");
let state = {nodes:seed, history:[], agenda:[]};
let cloud = null, saving = false, toastTimer;
const subjects = () => state.nodes.filter(node=>node.parent===null);
const children = id => state.nodes.filter(node=>node.parent===id);
const find = id => state.nodes.find(node=>node.id===id);
function lineage(id) {
  const nodes=[];
  for (let node=find(id); node; node=find(node.parent)) nodes.unshift(node);
  return nodes;
}
function notify(message) {
  const toast=$("#toast");
  toast.hidden=false;
  toast.textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{toast.hidden=true;},4200);
}
async function commit(next, message) {
  if (!cloud || saving) return false;
  saving=true;
  try {
    const response=await fetch(stateEndpoint,{
      method:"PUT",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({owner:cloud.owner,revision:cloud.revision,data:next})
    });
    if (response.status===409) {
      notify("Os dados ou a conta mudaram. Recarregue a página antes de tentar salvar.");
      return false;
    }
    if (response.status===401) {
      notify("Sua sessão terminou. Entre novamente para salvar.");
      return false;
    }
    if (response.status===413) {
      notify("Seu histórico excedeu o limite de armazenamento.");
      return false;
    }
    if (response.status===400) {
      notify("Os dados são incompatíveis com o app. Nenhuma alteração foi salva.");
      return false;
    }
    if (!response.ok) throw new Error("save failed");
    cloud.revision=(await response.json()).revision;
    state=next;
    if (modal.open) modal.close();
    updateImportBanner();
    render();
    notify(message);
    return true;
  } catch {
    notify("Não foi possível confirmar o salvamento na nuvem. Verifique sua conexão.");
    return false;
  } finally { saving=false; }
}
function readLegacy() {
  try {
    if (localStorage.getItem(importedKey)) return null;
    const data=JSON.parse(localStorage.getItem(legacyKey));
    return data&&["nodes","history","agenda"].every(key=>Array.isArray(data[key]))?data:null;
  } catch { return null; }
}
function updateImportBanner() {
  $("#import-banner").hidden=cloud?.revision!==0||!readLegacy();
}
function importLegacy() {
  if (cloud?.revision!==0) return;
  const legacy=readLegacy();
  if (!legacy) return updateImportBanner();
  dialog("Importar dados locais",'<p class="help">As matérias, revisões e datas deste navegador serão copiadas para a conta que está conectada agora.</p>',"Importar para minha conta",async()=>{
    if (await commit(legacy,"Dados importados para a nuvem.")) {
      try { localStorage.setItem(importedKey,"1"); } catch {}
    }
  });
}
function entrance(title,description,action="") {
  view.innerHTML=`<section class="panel entrance page-title"><div><h1>${title}</h1><p>${description}</p></div>${action}</section>`;
}
async function loadCloud() {
  entrance("Revisão em Dia","Carregando seu histórico…");
  try {
    const response=await fetch(stateEndpoint,{cache:"no-store"});
    if (response.status===401) {
      const returnTo=encodeURIComponent("/"+location.hash);
      entrance("Revisão em Dia","Entre para acompanhar suas revisões e acessar seu histórico em outros dispositivos.",`<a class="btn primary" href="/signin-with-chatgpt?return_to=${returnTo}" target="_top">Entrar com ChatGPT</a>`);
      return;
    }
    if (!response.ok) throw new Error("load failed");
    const snapshot=await response.json();
    cloud={owner:snapshot.owner,revision:snapshot.revision};
    if (snapshot.data) state=snapshot.data;
    $("#sidebar").hidden=false;
    $("#topbar").hidden=false;
    $("#app-shell").classList.remove("centered-shell");
    updateImportBanner();
    render();
  } catch {
    entrance("Histórico indisponível","Não foi possível carregar seus dados na nuvem.",'<a class="btn primary" href="/">Tentar novamente</a>');
  }
}
function button(label, symbol, action, item="", type="secondary") {
  return `<button type="button" class="btn ${type}" data-action="${action}" data-id="${item}">${symbol?icon(symbol):""}${label}</button>`;
}
function quick(label, symbol, action, item) {
  return `<button type="button" class="icon-btn" aria-label="${label}" title="${label}" data-action="${action}" data-id="${item}">${icon(symbol)}</button>`;
}
function subjectStyle(subject) {
  const [back,fore,border]=palette[subject.color]??palette[0];
  return `--chip:${back};--chip-ink:${fore};--chip-border:${border}`;
}
function chip(subject) {
  return `<span class="chip" style="${subjectStyle(subject)}"><span class="dot"></span>${safe(subject.name)}</span>`;
}
function content(id) {
  const trail=lineage(id);
  const title=trail.at(-1)?.name;
  return {subject:trail[0],title,path:trail.slice(1,-1).map(node=>node.name).join(" / ")};
}
const pageTitle = (title,description,action) => `<div class="page-title"><div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
const empty = (title, help) => `<div class="empty"><strong>${title}</strong>${help}</div>`;
const demo = () => [
  {node:"res",day:shift(today(),-1),minutes:30,notes:"Associação em série e em paralelo"},
  {node:"func",day:shift(today(),-2),minutes:25,notes:"Revisão de gráficos"},
  {node:"brasil",day:shift(today(),-4),minutes:40,notes:"República Velha"}
].filter(row=>find(row.node));
let filter = {query:"",subject:""};
function stat(value, label, symbol, color) {
  return `<div class="stat"><span class="stat-icon ${color}">${svg(symbol)}</span><div><strong>${value}</strong><span>${label}</span></div></div>`;
}
function historyPage() {
  const minutes=state.history.reduce((total,row)=>total+(row.minutes||0),0);
  const time=minutes>=60?`${Math.floor(minutes/60)} h ${minutes%60?minutes%60+" min":""}`:`${minutes} min`;
  return `<section class="hero"><div class="hero-copy"><h1>Histórico de revisões</h1><p>Registre o que você revisou e planeje quando retomar.</p>${button("Registrar revisão","plus","record","","primary")}</div>
    <div class="hero-art" aria-hidden="true"><div class="orbit"></div><div class="sheet"></div><div class="sheet front"><b></b>${["✓","✓",""].map(mark=>`<div class="sheet-line"><span>${mark}</span><i></i></div>`).join("")}</div><div class="art-check">${svg("check")}</div><span class="spark one">✦</span><span class="spark two">✧</span><span class="spark three">✦</span></div></section>
    <section class="stats" aria-label="Resumo do estudo">
      ${stat(state.history.length,"Revisões feitas","check","amber")}
      ${stat(time,"Tempo de revisão","clock","blue")}
      ${stat(state.agenda.length,"Revisões na agenda","calendar","lilac")}
    </section>
    <section class="panel"><div class="panel-head"><div><h2>Revisões registradas</h2></div><div class="filters"><label class="search">${icon("search")}<input type="search" id="query" aria-label="Buscar no histórico" placeholder="Buscar revisão..." value="${safe(filter.query)}"></label><select aria-label="Filtrar por matéria" id="filter-subject"><option value="">Todas as matérias</option>${subjects().map(node=>`<option value="${node.id}" ${filter.subject===node.id?"selected":""}>${safe(node.name)}</option>`).join("")}</select></div></div>
    <div id="history-results"></div></section>`;
}
function historyResults() {
  const matches = row => {
    const trail=lineage(row.node);
    return (!filter.subject||trail[0]?.id===filter.subject) && accentless(trail.map(node=>node.name).join(" ")+" "+row.notes).includes(accentless(filter.query.trim()));
  };
  const example = !state.history.length&&!filter.subject&&!filter.query.trim();
  const rows=(example?demo():state.history.filter(matches)).slice().sort((a,b)=>b.day.localeCompare(a.day));
  if (!rows.length) return empty(filter.subject||filter.query.trim()?"Nenhuma revisão encontrada":"Nenhuma revisão registrada",filter.subject||filter.query.trim()?"Experimente mudar a busca ou o filtro.":"Use Registrar revisão para adicionar seu primeiro estudo.");
  return `<div class="table-wrap"><table aria-label="${example?"Exemplos de revisão":"Revisões registradas"}"><thead><tr><th>Matéria</th><th>Conteúdo</th><th>Data</th><th>Duração</th>${example?"":"<th><span aria-label='Ações'></span></th>"}</tr></thead><tbody>
    ${rows.map(row=>{const entry=content(row.node);return `<tr><td>${chip(entry.subject)}</td><td><strong>${safe(entry.title)}</strong>${entry.path?`<small>${safe(entry.path)}</small>`:""}${row.notes?`<small class="notes">${safe(row.notes)}</small>`:""}</td><td class="nowrap">${displayDate(row.day)}</td><td class="nowrap">${row.minutes?row.minutes+" min":"—"}</td>${example?"":`<td><div class="row-actions">${historyReviewLink(row)}${quick("Editar revisão","edit","edit-record",row.id)}${quick("Excluir revisão","trash","delete-record",row.id)}</div></td>`}</tr>`;}).join("")}
    </tbody></table></div>${example?'<div class="sample-foot">Registros de exemplo. Seu histórico aparece aqui após a primeira revisão.</div>':""}`;
}
let selectedSubject = "";
const openTopics = new Set();
function nodeActions(node, isSubject=false) {
  const name=safe(node.name);
  const add=isSubject?"":quick("Adicionar subtópico em "+name,"plus","add-node",node.id);
  return `<div class="row-actions">${add}${quick((isSubject?"Editar ":"Renomear ")+name,"edit","edit-node",node.id)}${quick("Excluir "+name,"trash","delete-node",node.id)}</div>`;
}
function subtopics(id, path=[]) {
  return children(id).flatMap(node=>[
    {node,path}, ...subtopics(node.id,[...path,node.name])
  ]);
}
function topicGroup(node) {
  const items=subtopics(node.id);
  const expanded=openTopics.has(node.id);
  const count=items.length;
  const rows=items.map(({node:subtopic,path})=>`<li class="content-row subtopic-row"><div><strong>${safe(subtopic.name)}</strong>${path.length?`<small>${safe(path.join(" / "))}</small>`:""}</div>${nodeActions(subtopic)}</li>`).join("");
  const title=`<span class="topic-label"><strong>${safe(node.name)}</strong><small>${count} ${count===1?"subtópico":"subtópicos"}</small></span>`;
  const control=count?`<button type="button" class="topic-toggle" data-action="toggle-topic" data-id="${node.id}" aria-expanded="${expanded}" aria-controls="topic-${node.id}">${icon("chevron")}${title}</button>`:`<div class="topic-toggle">${icon("book")}${title}</div>`;
  return `<li class="topic-group"><div class="content-row topic-row">${control}${nodeActions(node)}</div>${count?`<ul class="subtopic-list" id="topic-${node.id}" ${expanded?"":"hidden"}>${rows}</ul>`:""}</li>`;
}
function toggleTopic(control) {
  const {id}=control.dataset;
  const expanded=control.getAttribute("aria-expanded")!=="true";
  if (expanded) openTopics.add(id);
  else openTopics.delete(id);
  control.setAttribute("aria-expanded",String(expanded));
  document.getElementById("topic-"+id).hidden=!expanded;
}
function subjectsPage() {
  const title=pageTitle("Matérias","Escolha uma matéria para ver seus tópicos.",button("Nova matéria","plus","add-node","","primary"));
  const roots=subjects();
  const subject=roots.find(node=>node.id===selectedSubject)??roots[0];
  if (!subject) return title+empty("Nenhuma matéria cadastrada","Adicione uma matéria para começar.");
  selectedSubject=subject.id;
  const list=roots.map(node=>{
    const count=children(node.id).length;
    return `<button type="button" class="subject-choice" data-action="select-subject" data-id="${node.id}" aria-pressed="${node.id===subject.id}" style="${subjectStyle(node)}"><span class="dot"></span><span class="subject-name">${safe(node.name)}</span><span class="subject-count" aria-label="${count} ${count===1?"tópico":"tópicos"}">${count}</span></button>`;
  }).join("");
  const topics=children(subject.id);
  return title+`<div class="subjects-layout"><div class="subject-picker panel" role="group" aria-label="Selecionar matéria">${list}</div>
    <section class="subject-detail panel" aria-labelledby="subject-name">
      <div class="subject-detail-head" style="${subjectStyle(subject)}"><h2 id="subject-name"><span class="dot"></span>${safe(subject.name)}</h2>${nodeActions(subject,true)}</div>
      <div class="subject-content"><div class="subject-toolbar"><h3>Tópicos</h3>${button("Adicionar tópico","plus","add-node",subject.id)}</div>
      ${topics.length?`<ul class="topic-list">${topics.map(topicGroup).join("")}</ul>`:empty("Nenhum tópico cadastrado","Use Adicionar tópico para organizar esta matéria.")}</div>
    </section></div>`;
}
const agendaTabs = {pending:"Pendentes",scheduled:"Agendadas",done:"Concluídas"};
const agendaFilter = {status:"scheduled",subject:"",node:"",start:"",end:""};

function cycleSteps(id) {
  if (!id) return [];
  return [
    ...state.agenda.filter(row=>row.cycle===id),
    ...state.history.filter(row=>row.cycle===id).map(row=>({...row,done:true}))
  ].sort((a,b)=>a.offset-b.offset);
}
function reviewLink(row,label="Ver revisão",cycle=row.cycle) {
  const path=cycle?"sequencia/"+cycle:"revisao/"+row.id;
  return `<a class="btn secondary" href="#agenda/${path}">${label}</a>`;
}
function historyReviewLink(row) {
  const ownCycle=cycleSteps(row.id).length?row.id:row.cycle;
  return ownCycle?reviewLink(row,"Ver sequência",ownCycle):"";
}
function reviewBadge(row) {
  const date=today();
  const type=row.done?"done":row.day<=date?"late":"scheduled";
  const label=row.done?"Concluída":row.day<date?"Atrasada":row.day===date?"Hoje":"Agendada";
  return `<span class="review-status ${type}">${label}</span>`;
}
function reviewActions(row) {
  if (row.done) return quick("Editar revisão","edit","edit-record",row.id)+quick("Excluir revisão","trash","delete-record",row.id);
  return `${button("Concluir","check","complete",row.id,"primary")}<a class="btn secondary" href="${safe(googleURL(row))}" target="_blank" rel="noopener noreferrer">Google Agenda</a>${quick("Editar planejamento","edit","edit-plan",row.id)}${quick("Excluir planejamento","trash","delete-plan",row.id)}`;
}
function agendaCard(row) {
  const item=content(row.node);
  const steps=cycleSteps(row.cycle??row.id);
  const ownCycle=row.cycle&&cycleSteps(row.id).length;
  const series=steps.length?`<div class="review-offsets" aria-label="Intervalos da sequência">${steps.map(step=>`<span ${step.id===row.id?'class="current" aria-current="step"':""}>${intervalLabel(step.offset)}</span>`).join("")}</div>`:"";
  return `<article class="agenda-card panel" style="${subjectStyle(item.subject)}">
    <div class="review-copy">${chip(item.subject)}<h3>${safe(item.title)}</h3>
    ${item.path?`<p class="help">${safe(item.path)}</p>`:""}
    ${row.notes?`<p class="review-notes">${safe(row.notes)}</p>`:""}${series}</div>
    <div class="review-controls">${reviewBadge(row)}<div class="review-actions">${reviewLink(row,steps.length?"Ver sequência":"Ver revisão",steps.length?(row.cycle??row.id):null)}${ownCycle?reviewLink(row,"Ver sequência iniciada",row.id):""}${row.done?"":button("Concluir","check","complete",row.id,"primary")}</div></div>
  </article>`;
}
function agendaResults() {
  const {status,subject,node,start,end}=agendaFilter;
  if (start&&end&&start>end) return empty("Período inválido","A data inicial deve ser anterior ou igual à data final.");
  const date=today();
  const sets={
    pending:()=>state.agenda.filter(row=>row.day<=date),
    scheduled:()=>state.agenda.filter(row=>row.day>date),
    done:()=>state.history.map(row=>({...row,done:true}))
  };
  const groups=new Map();
  const order=status==="done"?-1:1;
  const rows=sets[status]().filter(row=>{
    if ((start&&row.day<start)||(end&&row.day>end)) return false;
    const trail=lineage(row.node);
    return (!subject||trail[0]?.id===subject)&&(!node||trail.some(item=>item.id===node));
  }).sort((a,b)=>order*a.day.localeCompare(b.day));
  for (const row of rows) {
    if (!groups.has(row.day)) groups.set(row.day,[]);
    groups.get(row.day).push(row);
  }
  if (!groups.size) {
    const messages={pending:"As revisões de hoje e as atrasadas aparecem aqui.",scheduled:"Use Planejar revisão ou programe intervalos ao registrar uma revisão.",done:"As revisões registradas no histórico aparecem aqui."};
    return empty("Nenhuma revisão "+{pending:"pendente",scheduled:"agendada",done:"concluída"}[status],subject||node||start||end?"Experimente ajustar os filtros.":messages[status]);
  }
  return [...groups].map(([day,items])=>`<section class="agenda-group"><header><h2><time datetime="${day}">${fromDay(day).toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</time></h2><span>${items.length} ${items.length===1?"revisão":"revisões"}</span></header>${items.map(agendaCard).join("")}</section>`).join("");
}
function agendaContents() {
  const nodes=agendaFilter.subject?subtopics(agendaFilter.subject):subjects().flatMap(subject=>
    subtopics(subject.id,[subject.name])
  );
  return '<option value="">Todos os conteúdos</option>'+nodes.map(({node,path})=>
    `<option value="${node.id}" ${agendaFilter.node===node.id?"selected":""}>${safe([...path,node.name].join(" / "))}</option>`
  ).join("");
}
function agendaPage() {
  if (!find(agendaFilter.subject)) agendaFilter.subject="";
  if (!find(agendaFilter.node)) agendaFilter.node="";
  return pageTitle("Agenda de revisões","Acompanhe suas revisões por data e veja o progresso de cada sequência.",button("Planejar revisão","plus","add-plan","","primary"))+`
    <section class="panel agenda-filters" aria-label="Filtros da agenda">
      <div class="agenda-tabs" role="group" aria-label="Situação da revisão">${Object.entries(agendaTabs).map(([id,label])=>
        `<button class="btn" type="button" data-action="agenda-tab" data-id="${id}" aria-pressed="${agendaFilter.status===id}">${label}</button>`
      ).join("")}</div>
      <div class="agenda-fields"><label class="field">Matéria <select id="agenda-subject"><option value="">Todas as matérias</option>${subjects().map(item=>`<option value="${item.id}" ${item.id===agendaFilter.subject?"selected":""}>${safe(item.name)}</option>`).join("")}</select></label>
      <label class="field">Conteúdo <select id="agenda-node">${agendaContents()}</select></label>
      <label class="field">De <input id="agenda-start" type="date" value="${agendaFilter.start}"></label>
      <label class="field">Até <input id="agenda-end" type="date" value="${agendaFilter.end}"></label></div>
    </section>
    <div id="agenda-results">${agendaResults()}</div>
    <section class="panel agenda-export">${state.agenda.length?button("Baixar calendário (.ics)","download","ics"):""}
      <details class="calendar-help"><summary>Como usar o Google Agenda ou o Calendário Samsung</summary><p class="help">Use o botão Google para abrir um evento e salvá-lo na sua conta. Para importar vários eventos, baixe o arquivo .ics e use a opção Importar e exportar no Google Agenda pelo computador. No Galaxy, ative a sincronização de Agenda na mesma conta Google para exibir os eventos no Calendário Samsung. Mudanças neste site precisam ser feitas também nos eventos que você já exportou.</p><p class="help"><a href="https://support.google.com/calendar/answer/37118?hl=pt-BR" target="_blank" rel="noopener noreferrer">Importar no Google Agenda</a> · <a href="https://www.samsung.com/pt/support/mobile-devices/how-to-sync-your-google-calendar-on-your-samsung-galaxy-device/" target="_blank" rel="noopener noreferrer">Sincronizar no Galaxy</a></p></details></section>`;
}
function reviewPage(id,isCycle) {
  const back='<a class="btn secondary" href="#agenda">Voltar à agenda</a>';
  const entry=state.history.find(row=>row.id===id);
  const plan=state.agenda.find(row=>row.id===id);
  const steps=isCycle?cycleSteps(id):[];
  const base=isCycle?entry:null;
  const row=entry??plan??steps[0];
  if (!row) return pageTitle("Revisão","Esta revisão não está disponível.",back);
  const item=content(row.node);
  const list=steps.length?steps:[entry?{...entry,done:true}:plan];
  const open=list.filter(step=>!step.done).sort((a,b)=>a.day.localeCompare(b.day));
  const next=open[0];
  return pageTitle(safe(item.title),safe([item.subject.name,item.path].filter(Boolean).join(" / ")),back)+`
    <section class="stats" aria-label="Resumo da revisão">
      ${stat(list.length-open.length,"Concluídas","check","amber")}
      ${stat(open.length,"Em aberto","calendar","blue")}
      ${stat(next?fromDay(next.day).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}):"—","Próxima data","clock","lilac")}
    </section>
    <section class="panel review-timeline">
      <div class="panel-head"><div><h2>${steps.length?"Sequência de revisões":"Detalhes da revisão"}</h2>${steps.length&&base?`<p>Revisão inicial em ${displayDate(base.day)}</p>`:""}</div>${chip(item.subject)}</div>
      <ol>${list.map((step,index)=>{
        const date=step.plannedDay??step.day;
        const label=step.offset?`Revisão ${index+1} · ${intervalLabel(step.offset)} após a inicial`:step.done?"Registro de revisão":"Revisão avulsa";
        const changedContent=step.node!==row.node?lineage(step.node).map(node=>node.name).join(" / "):"";
        return `<li class="timeline-step">${icon(step.done?"check":"calendar")}<div class="timeline-copy"><h3>${label}</h3><p>${step.done&&!step.plannedDay?"Data da revisão":"Data prevista"} · ${displayDate(date)}</p>
          ${step.done&&step.plannedDay?`<p>Concluída em ${displayDate(step.day)}</p>`:""}${changedContent?`<p>${safe(changedContent)}</p>`:""}${step.notes?`<p class="review-notes">${safe(step.notes)}</p>`:""}</div><div class="review-controls">${reviewBadge(step)}<div class="review-actions">${reviewActions(step)}</div></div></li>`;
      }).join("")}</ol>
    </section>`;
}
function render() {
  if (!cloud) return;
  let [page,section,id]=location.hash.slice(1).split("/");
  if (!["historico","materias","agenda","erros","backup"].includes(page)) page="historico";
  document.querySelectorAll("[data-page]").forEach(link=>{
    if (link.dataset.page===page) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  $("#crumb").textContent={historico:"Histórico",materias:"Matérias",agenda:"Agenda",erros:"Caderno de erros",backup:"Backup"}[page];
  view.innerHTML=page==="agenda"&&["revisao","sequencia"].includes(section)?reviewPage(id,section==="sequencia"):{historico:historyPage,materias:subjectsPage,agenda:agendaPage,erros:notebookPage,backup:backupPage}[page](section,id);
  if (page==="historico") updateHistory();
}
function updateHistory() { $("#history-results").innerHTML=historyResults(); }
function dialog(title,body,submit,save,danger=false) {
  modalContent.innerHTML=`<form><div class="modal-head"><h2 id="modal-title">${title}</h2>${quick("Fechar","close","cancel","")}</div><div class="modal-body">${body}<p class="error" role="alert" id="form-error" hidden></p></div><div class="modal-foot">${button("Cancelar",null,"cancel")}<button class="btn ${danger?"danger":"primary"}" type="submit">${submit}</button></div></form>`;
  modalContent.querySelector("form").addEventListener("submit",async event=>{
    event.preventDefault();
    if (saving) return;
    const form=event.currentTarget;
    const submitButton=event.submitter;
    if (submitButton) submitButton.disabled=true;
    const error=$("#form-error");
    error.hidden=true;
    try {
      const problem=await save(new FormData(form),form);
      if (typeof problem==="string") { error.textContent=problem; error.hidden=false; }
    } finally { if (submitButton) submitButton.disabled=false; }
  });
  if (!modal.open) modal.showModal();
}
function addSubjectPrompt() {
  dialog("Cadastre uma matéria",`<p class="help">Crie uma matéria antes de registrar uma revisão ou planejar seu próximo estudo.</p>`,"Nova matéria",()=>editNode());
}
function nodeFields(selected) {
  const trail=lineage(selected);
  return `<div class="field-grid"><label class="field">Matéria<select name="subject" required><option value="">Selecione</option>${subjects().map(node=>`<option value="${node.id}" ${node.id===trail[0]?.id?"selected":""}>${safe(node.name)}</option>`).join("")}</select></label><label class="field">Tópico ou subtópico<select name="node"></select></label></div>`;
}
function bindNodes(selected) {
  const subject=modal.querySelector("[name=subject]");
  const select=modal.querySelector("[name=node]");
  const fill=()=>{
    const options=(id,prefix="")=>children(id).map(node=>{
      const label=prefix+node.name;
      return `<option value="${node.id}">${safe(label)}</option>`+options(node.id,label+" / ");
    }).join("");
    select.innerHTML='<option value="">Matéria inteira</option>'+(subject.value?options(subject.value):"");
    select.disabled=!subject.value;
  };
  subject.addEventListener("change",fill);
  fill();
  if (selected!==subject.value) select.value=selected||"";
}
function editNode(parent=null,existing=null) {
  const root = existing ? existing.parent===null : parent===null;
  const type=root?"matéria":find(existing?.parent??parent)?.parent===null?"tópico":"subtópico";
  const label=existing?"Editar "+type:"Adicionar "+type;
  dialog(label,`<label class="field">Nome<input name="name" required maxlength="80" autofocus value="${safe(existing?.name)}"></label>${root?`<label class="field">Cor<select name="color">${["Azul","Verde","Âmbar","Roxo","Rosa","Turquesa"].map((name,i)=>`<option value="${i}" ${i===(existing?.color??subjects().length%palette.length)?"selected":""}>${name}</option>`).join("")}</select></label>`:""}`,"Salvar",async data=>{
    const name=data.get("name").trim();
    const container=existing?existing.parent:parent;
    if (!name) return "Digite um nome.";
    if (state.nodes.some(node=>node.parent===container&&node.id!==existing?.id&&accentless(node.name)===accentless(name))) return "Já existe um item com esse nome nesse nível.";
    const node={id:existing?.id??uid(),name,parent:container};
    if (root) node.color=Number(data.get("color"));
    const nodes=existing?state.nodes.map(item=>item.id===node.id?node:item):[...state.nodes,node];
    if (root) selectedSubject=node.id;
    else {
      const trail=lineage(container);
      selectedSubject=trail[0].id;
      if (trail[1]) openTopics.add(trail[1].id);
    }
    if (await commit({...state,nodes},"Organização salva.")&&location.hash!=="#materias") location.hash="materias";
  });
}
const notesField = notes => `<label class="field">Anotações <textarea name="notes" maxlength="1200" placeholder="Ex.: refazer exercícios de associação em paralelo.">${safe(notes)}</textarea></label>`;
const reviewOffsets = [1,2,3,4,5,6,7,10,14,20,28,30,60,90,120];
const defaultOffsets = [1,5,10];
function intervalLabel(days) {
  return days===1?"1 dia":`${days} dias`;
}
function intervalButton(days, checked) {
  return `<label class="interval-button"><input name="offsets" type="checkbox" value="${days}" ${checked?"checked":""}><span>${icon("check")}${intervalLabel(days)}</span></label>`;
}
function scheduleFields() {
  return `<label class="toggle"><input type="checkbox" name="schedule"> Programar as próximas revisões</label>
    <fieldset class="plan-fields" id="plan-fields" hidden disabled>
      <legend>Intervalos após a revisão</legend>
      <div id="interval-buttons" class="interval-buttons">${reviewOffsets.map(days=>intervalButton(days,defaultOffsets.includes(days))).join("")}</div>
      <details class="custom-interval"><summary>Adicionar outro intervalo</summary>
        <div class="custom-controls"><label class="field">Dias após a revisão<input id="custom-offset" type="text" inputmode="numeric" maxlength="3" placeholder="1 a 365" aria-describedby="offset-error"></label><button type="button" class="btn secondary" id="add-offset">Adicionar</button></div>
        <p class="error" role="alert" id="offset-error" hidden></p>
      </details>
      <div class="plan-dates"><strong>Datas previstas</strong><p class="help" id="plan-preview" aria-live="polite"></p></div>
    </fieldset>`;
}
function selectedOffsets(data) {
  return data.getAll("offsets").map(Number).sort((a,b)=>a-b);
}
function bindSchedule(form) {
  const fields=$("#plan-fields");
  const buttons=$("#interval-buttons");
  const custom=$("#custom-offset");
  const error=$("#offset-error");
  const update=()=>{
    fields.hidden=fields.disabled=!form.elements.schedule.checked;
    const intervals=selectedOffsets(new FormData(form));
    const base=form.elements.day.value;
    $("#plan-preview").textContent=intervals.length&&base
      ? intervals.map(days=>displayDate(shift(base,days))).join(" · ")
      : "Selecione os intervalos e informe a data da revisão.";
  };
  const addOffset=()=>{
    const value=custom.value.trim();
    const days=Number(value);
    if (!/^\d{1,3}$/.test(value)||days<1||days>365) {
      error.textContent="Digite um número inteiro de 1 a 365.";
      error.hidden=false;
      custom.setAttribute("aria-invalid","true");
      custom.focus();
      return;
    }
    let option=buttons.querySelector(`[value="${days}"]`);
    if (!option) {
      const next=[...buttons.querySelectorAll("input")].find(input=>Number(input.value)>days);
      if (next) next.closest("label").insertAdjacentHTML("beforebegin",intervalButton(days,true));
      else buttons.insertAdjacentHTML("beforeend",intervalButton(days,true));
      option=buttons.querySelector(`[value="${days}"]`);
    }
    option.checked=true;
    custom.value="";
    error.hidden=true;
    custom.removeAttribute("aria-invalid");
    custom.closest("details").open=false;
    option.focus();
    update();
  };
  form.addEventListener("input",event=>{
    if (event.target===custom) {
      error.hidden=true;
      custom.removeAttribute("aria-invalid");
    } else update();
  });
  $("#add-offset").addEventListener("click",addOffset);
  custom.addEventListener("keydown",event=>{
    if (event.key!=="Enter") return;
    event.preventDefault();
    addOffset();
  });
  update();
}
function editRecord(existing=null, planned=null) {
  if (!subjects().length) return addSubjectPrompt();
  const initial=existing??planned;
  dialog(existing?"Editar revisão":planned?"Concluir revisão":"Registrar revisão",`${nodeFields(initial?.node)}
    <div class="field-grid"><label class="field">Data da revisão<input name="day" type="date" value="${existing?.day??today()}" required max="${today()}"></label><label class="field">Duração em minutos <input name="minutes" type="number" inputmode="numeric" min="1" max="1440" placeholder="Opcional" value="${existing?.minutes??""}"></label></div>${notesField(initial?.notes)}
    ${existing?"":scheduleFields()}`,existing?"Salvar alterações":planned?"Concluir revisão":"Salvar revisão",data=>{
      const row={...existing,id:existing?.id??planned?.id??uid(),node:data.get("node")||data.get("subject"),day:data.get("day"),minutes:Number(data.get("minutes"))||null,notes:data.get("notes").trim()};
      if (row.day>today()) return "Escolha a data em que a revisão foi feita.";
      if (planned) {
        row.plannedDay=planned.day;
        if (planned.cycle) {
          row.cycle=planned.cycle;
          row.offset=planned.offset;
        }
      }
      const intervals=selectedOffsets(data);
      if (data.has("schedule")&&!intervals.length) return "Selecione pelo menos um intervalo ou desative o planejamento.";
      const agenda=state.agenda.filter(item=>item.id!==planned?.id);
      for (const offset of intervals) {
        const day=shift(row.day,offset);
        const matching=agenda.findIndex(item=>item.node===row.node&&item.day===day);
        if (matching===-1) agenda.push({id:uid(),node:row.node,day,notes:"",cycle:row.id,offset});
        else if (!agenda[matching].cycle) agenda[matching]={...agenda[matching],cycle:row.id,offset};
      }
      const history=existing?state.history.map(item=>item.id===row.id?row:item):[...state.history,row];
      return commit({...state,history,agenda},planned?"Revisão concluída e registrada no histórico.":"Revisão salva.");
    });
  bindNodes(initial?.node);
  if (!existing) bindSchedule(modal.querySelector("form"));
}
function editPlan(existing=null) {
  if (!subjects().length) return addSubjectPrompt();
  dialog(existing?"Editar planejamento":"Planejar revisão",`${nodeFields(existing?.node)}<label class="field">Data prevista<input type="date" name="day" value="${existing?.day??shift(today(),1)}" required></label>${notesField(existing?.notes)}`,"Salvar na agenda",data=>{
    const row={...existing,id:existing?.id??uid(),node:data.get("node")||data.get("subject"),day:data.get("day"),notes:data.get("notes").trim()};
    if (state.agenda.some(item=>item.id!==row.id&&item.node===row.node&&item.day===row.day)) return "Já existe uma revisão para este conteúdo nessa data.";
    const agenda=existing?state.agenda.map(item=>item.id===row.id?row:item):[...state.agenda,row];
    return commit({...state,agenda},"Agenda atualizada.");
  });
  bindNodes(existing?.node);
}
function removeRecord(collection,id) {
  const isPlan=collection==="agenda";
  const item=state[collection].find(row=>row.id===id);
  const message=isPlan?"O planejamento será removido da agenda do site.":"Este registro será removido do histórico.";
  dialog(isPlan?"Excluir planejamento?":"Excluir revisão?",`<p class="help"><strong>${safe(content(item.node).title)}</strong> · ${displayDate(item.day)}. ${message}</p>`,"Excluir",()=>commit({...state,[collection]:state[collection].filter(row=>row.id!==id)},"Registro excluído."),true);
}
function removeNode(id) {
  const node=find(id);
  const ids=new Set(state.nodes.filter(item=>lineage(item.id).some(ancestor=>ancestor.id===id)).map(item=>item.id));
  const used=[...state.history,...state.agenda].some(item=>ids.has(item.node));
  if (used) {
    dialog("Conteúdo em uso",'<p class="help">Há revisões no histórico ou na agenda ligadas a este conteúdo ou a um de seus subtópicos. Edite esses registros para outro conteúdo antes de excluir.</p>',"Entendi",()=>modal.close());
    return;
  }
  dialog("Excluir conteúdo?",`<p class="help"><strong>${safe(node.name)}</strong> será removido${ids.size>1?" com todos os seus tópicos e subtópicos":""}.</p>`,"Excluir",()=>{
    if (ids.has(filter.subject)) filter.subject="";
    return commit({...state,nodes:state.nodes.filter(item=>!ids.has(item.id))},"Conteúdo excluído.");
  },true);
}
function calendarTitle(row) {
  const label=lineage(row.node).map(node=>node.name).join(" / ");
  return "Revisão · "+label;
}
const compact = date => date.replaceAll("-","");
function googleURL(row) {
  const params=new URLSearchParams({action:"TEMPLATE",text:calendarTitle(row),dates:compact(row.day)+"/"+compact(shift(row.day,1)),details:row.notes});
  return "https://calendar.google.com/calendar/render?"+params;
}
function escapeICS(value) {
  return value.replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/[,;]/g,"\\$&");
}
function foldICS(line) {
  const encoder=new TextEncoder();
  let result="", size=0;
  for (const char of line) {
    const bytes=encoder.encode(char).length;
    if (size+bytes>75) { result+="\r\n "; size=1; }
    result+=char;
    size+=bytes;
  }
  return result;
}
function downloadFile(name, contents, type) {
  const url=URL.createObjectURL(new Blob([contents],{type}));
  const link=document.createElement("a");
  link.href=url;
  link.download=name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function ics() {
  const stamp=new Date().toISOString().replace(/[-:]|\.\d{3}/g,"");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Revisao em Dia//Agenda de estudos//PT","CALSCALE:GREGORIAN"];
  for (const row of state.agenda) {
    lines.push("BEGIN:VEVENT","UID:"+row.id+"@revisao-em-dia", "DTSTAMP:"+stamp,
      "DTSTART;VALUE=DATE:"+compact(row.day),"DTEND;VALUE=DATE:"+compact(shift(row.day,1)),
      "SUMMARY:"+escapeICS(calendarTitle(row)),"DESCRIPTION:"+escapeICS(row.notes),"END:VEVENT");
  }
  lines.push("END:VCALENDAR","");
  downloadFile("revisoes.ics",lines.map(foldICS).join("\r\n"),"text/calendar;charset=utf-8");
}
function backupPage() {
  return pageTitle("Backup","Guarde uma cópia das suas revisões fora da nuvem.","")+`
    <section class="panel backup-panel">
      <h2>Baixar backup</h2>
      <p class="help">Salve um arquivo JSON com suas matérias, tópicos, anotações, histórico, agenda e caderno de erros.</p>
      ${button("Baixar backup (.json)","download","download-backup","","primary")}
    </section>
    <section class="panel backup-panel">
      <h2>Restaurar backup</h2>
      <p class="help">Recupere os dados de um arquivo JSON do Revisão em Dia. A restauração substitui os dados atuais desta conta e sincroniza a mudança entre seus aparelhos.</p>
      ${button("Restaurar backup",null,"restore-backup")}
    </section>`;
}
function downloadBackup() {
  const backup={format:backupFormat,version:backupVersion,exportedAt:new Date().toISOString(),data:{...state,errors:notebookRows()}};
  downloadFile(`revisao-em-dia-backup-${today()}.json`,JSON.stringify(backup),"application/json;charset=utf-8");
}
function restoreBackup() {
  dialog("Restaurar backup",`
    <p class="help">O arquivo substitui os dados da conta que estiverem no backup, inclusive o caderno de erros quando ele estiver incluído. Baixe uma cópia antes de restaurar se quiser guardar o estado atual.</p>
    ${button("Baixar backup atual","download","download-backup")}
    <label class="field">Arquivo de backup<input type="file" name="backup" accept=".json,application/json" required></label>
    <label class="backup-confirm"><input type="checkbox" required> Confirmo que quero substituir os dados atuais desta conta.</label>`,"Restaurar dados",async (form,element)=>{
    const file=form.get("backup");
    if (!file?.size || file.size>maxBackupBytes) return "Selecione um arquivo de backup que caiba no limite de armazenamento do app.";
    let backup;
    try { backup=JSON.parse(await file.text()); }
    catch { return "O arquivo não contém um JSON válido."; }
    if (backup?.format!==backupFormat || backup.version!==backupVersion ||
        !["nodes","history","agenda"].every(key=>Array.isArray(backup.data?.[key]))) {
      return "Selecione um backup criado pelo Revisão em Dia.";
    }
    if (!modal.open || !modalContent.contains(element)) return;
    const restored = Object.hasOwn(backup.data,"errors") ? backup.data : {...backup.data,errors:notebookRows()};
    if (!(await commit(restored,"Backup restaurado e salvo na nuvem."))) {
      return "A restauração não foi confirmada. Confira o arquivo e recarregue a página antes de tentar de novo.";
    }
  },true);
}
document.addEventListener("click",event=>{
  const button=event.target.closest("button[data-action]");
  if (!button) return;
  const {action,id}=button.dataset;
  const actions={
    cancel:()=>{if (!saving) modal.close();},record:()=>editRecord(),
    "import-legacy":importLegacy,
    "download-backup":downloadBackup,
    "restore-backup":restoreBackup,
    "notebook-minus":()=>stepNotebookCounter(button,-1),
    "notebook-plus":()=>stepNotebookCounter(button,1),
    "notebook-sort":()=>sortNotebookRows(id),
    "agenda-tab":()=>{
      agendaFilter.status=id;
      view.querySelectorAll("[data-action=agenda-tab]").forEach(tab=>tab.setAttribute("aria-pressed",String(tab===button)));
      $("#agenda-results").innerHTML=agendaResults();
    },
    "select-subject":()=>{
      if (selectedSubject===id) return;
      selectedSubject=id;
      render();
      view.querySelector('[data-action="select-subject"][aria-pressed="true"]').focus();
    },
    "toggle-topic":()=>toggleTopic(button),
    "edit-record":()=>editRecord(state.history.find(row=>row.id===id)),
    "delete-record":()=>removeRecord("history",id),
    "add-node":()=>editNode(id||null),"edit-node":()=>editNode(null,find(id)),"delete-node":()=>removeNode(id),
    "add-plan":()=>editPlan(),"edit-plan":()=>editPlan(state.agenda.find(row=>row.id===id)),
    "delete-plan":()=>removeRecord("agenda",id), complete:()=>editRecord(null,state.agenda.find(row=>row.id===id)),ics
  };
  actions[action]?.();
});
view.addEventListener("input",event=>{
  if (event.target.id==="query") { filter.query=event.target.value; updateHistory(); }
  if (event.target.dataset.notebookFilter==="query") updateNotebookFilter(event.target);
  if (event.target.name==="occurrences" && event.target.form?.id==="notebook-form") updateNotebookStepper(event.target);
});
view.addEventListener("change",event=>{
  if (event.target.matches("select[data-notebook-filter]")) updateNotebookFilter(event.target);
  if (event.target.id==="filter-subject") { filter.subject=event.target.value; updateHistory(); }
  const field={"agenda-subject":"subject","agenda-node":"node","agenda-start":"start","agenda-end":"end"}[event.target.id];
  if (!field) return;
  agendaFilter[field]=event.target.value;
  if (field==="subject") {
    agendaFilter.node="";
    $("#agenda-node").innerHTML=agendaContents();
  }
  $("#agenda-results").innerHTML=agendaResults();
});
view.addEventListener("submit",saveNotebookError);
window.addEventListener("hashchange",()=>{ render(); window.scrollTo(0,0); });
modal.addEventListener("cancel",event=>{if (saving) event.preventDefault();});
document.querySelectorAll("[data-icon]").forEach(span=>{span.innerHTML=svg(span.dataset.icon);});
const date=$("#top-date");
date.dateTime=today();
date.innerHTML=icon("calendar")+new Date().toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
$("#app-shell").classList.add("centered-shell");
loadCloud();
