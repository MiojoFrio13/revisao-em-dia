const notebookFilter = { query: "", subject: "", category: "", sort: "recent" };
const notebookRows = () => state.errors ?? [];
const findNotebookError = id => notebookRows().find(row => row.id === id);
const notebookNumber = new Intl.NumberFormat("pt-BR");
const notebookPlural = (number, one, many) => notebookNumber.format(number) + " " + (number === 1 ? one : many);
const notebookSort = { recent: "Recente", occurrences: "Ocorrências", subject: "Matéria" };

function notebookChoices(name, title, choices, selected, multiple = false) {
  return `<fieldset class="notebook-choices"><legend>${title}${multiple ? ' <small>opcional</small>' : ""}</legend>
    <div class="notebook-options notebook-options-${name}">
      ${Object.entries(choices).map(([value, option]) => `<label class="notebook-choice tone-${option.tone}" title="${option.label}">
        <input type="${multiple ? "checkbox" : "radio"}" name="${name}" value="${value}" aria-label="${option.label}"
          ${(multiple ? selected.includes(value) : selected === value) ? "checked" : ""} ${multiple ? "" : "required"}>
        <span>${name === "category" ? '<i aria-hidden="true"></i>' : ""}${option.short ?? option.label}</span>
      </label>`).join("")}
    </div></fieldset>`;
}

function notebookCounter(occurrences, row = null) {
  const controls = [
    { sign: "−", label: "Diminuir ocorrências", action: "notebook-minus", disabled: occurrences === 0 },
    { sign: "+", label: "Aumentar ocorrências", action: "notebook-plus", disabled: occurrences === notebookLimits.occurrences }
  ];
  const control = ({ sign, label, action, disabled }) => `<button class="notebook-step" type="button"
    data-action="${action}" data-id="${row?.id ?? ""}" aria-label="${label}${row ? " de " + safe(row.topic) : ""}"
    ${disabled ? "disabled" : ""}>${sign}</button>`;
  const value = row
    ? `<span class="notebook-count" aria-label="${notebookPlural(occurrences,"ocorrência","ocorrências")}">${notebookNumber.format(occurrences)}</span>`
    : `<div class="notebook-counter-value"><input type="number" name="occurrences" aria-label="Número de ocorrências" inputmode="numeric"
        min="0" max="${notebookLimits.occurrences}" step="1" value="${occurrences}" required><span>vezes</span></div>`;
  return `<div class="notebook-counter">${control(controls[0])}${value}${control(controls[1])}</div>`;
}

function notebookForm(row) {
  return `<form id="notebook-form" class="panel notebook-form" data-id="${row?.id ?? ""}">
    <h2>${row ? "Editar erro" : "Registrar novo erro"}</h2>
    ${notebookChoices("subject","Matéria",notebookSubjects,row?.subject)}
    ${notebookChoices("exam","Banca",notebookExams,row?.exam)}
    <label class="field">Assunto / tema
      <input name="topic" maxlength="${notebookLimits.topic}" placeholder="Ex. Eletrodinâmica" value="${safe(row?.topic)}" required>
    </label>
    ${notebookChoices("category","Categoria do erro",notebookCategories,row?.category ?? "conceitual")}
    ${notebookChoices("tags","Selos",notebookTags,row?.tags ?? [],true)}
    <fieldset class="notebook-choices"><legend>Ocorrências</legend>${notebookCounter(row?.occurrences ?? 1)}</fieldset>
    <label class="field">Descrição do erro
      <textarea name="description" rows="4" maxlength="${notebookLimits.description}" placeholder="O que você errou? Por que isso aconteceu?">${safe(row?.description)}</textarea>
    </label>
    <p class="error" id="notebook-form-error" role="alert" hidden></p>
    <div class="notebook-form-actions">
      <a class="btn secondary" href="#erros">Cancelar</a>
      <button class="btn primary" type="submit">${icon("check")}${row ? "Salvar alterações" : "Salvar erro"}</button>
    </div>
  </form>`;
}

function notebookChip(option) {
  return `<span class="notebook-chip tone-${option.tone}">${option.label}</span>`;
}

function notebookCard(row) {
  const subject = notebookSubjects[row.subject];
  return `<article class="panel notebook-card tone-${subject.tone}">
    <div class="notebook-card-top">
      <div class="notebook-card-title">
        <div class="notebook-chips">${notebookChip(subject)}${notebookChip(notebookExams[row.exam])}${notebookChip(notebookCategories[row.category])}</div>
        <h2>${safe(row.topic)}</h2>
      </div>
      ${notebookCounter(row.occurrences,row)}
    </div>
    ${row.description ? `<p class="notebook-description">${safe(row.description)}</p>` : ""}
    ${row.tags?.length ? `<div class="notebook-chips notebook-card-tags" aria-label="Selos">${row.tags.map(tag => notebookChip(notebookTags[tag])).join("")}</div>` : ""}
    <footer class="notebook-card-footer">
      <span>Atualizado em ${displayDate(row.updatedDay)}</span>
      <a class="btn secondary" href="#erros/editar/${row.id}" aria-label="Editar ${safe(row.topic)}">${icon("edit")}Editar</a>
    </footer>
  </article>`;
}

function filteredNotebookRows(rows, filters) {
  const query = accentless(filters.query.trim());
  return rows.filter(row =>
    (!filters.subject || row.subject === filters.subject) &&
    (!filters.category || row.category === filters.category) &&
    (!query || accentless([row.topic,row.description,notebookExams[row.exam].label].join(" ")).includes(query))
  ).sort((a,b) => {
    if (filters.sort === "occurrences" && a.occurrences !== b.occurrences) return b.occurrences - a.occurrences;
    if (filters.sort === "subject") {
      const comparison = notebookSubjects[a.subject].label.localeCompare(notebookSubjects[b.subject].label,"pt-BR");
      if (comparison) return comparison;
    }
    return b.updatedAt - a.updatedAt;
  });
}

function notebookResults() {
  const rows = filteredNotebookRows(notebookRows(),notebookFilter);
  return `<div class="notebook-results-bar"><p class="notebook-results-count" role="status">${notebookPlural(rows.length,"erro encontrado","erros encontrados")}</p>
    <div class="notebook-sort" role="group" aria-label="Ordenar erros">
      ${Object.entries(notebookSort).map(([key,label]) => `<button class="btn secondary" type="button" data-action="notebook-sort" data-id="${key}"
        aria-pressed="${notebookFilter.sort === key}">${label}</button>`).join("")}
    </div></div>
    <div class="notebook-cards">${rows.length ? rows.map(notebookCard).join("") : `<div class="panel">${notebookRows().length
      ? empty("Nenhum erro encontrado","Altere os filtros ou a busca.")
      : empty("Nenhum erro registrado",'<a class="btn primary" href="#erros/registrar">Registrar primeiro erro</a>')}</div>`}</div>`;
}

function notebookSelect(key, label, choices) {
  return `<label class="field">${label}<select data-notebook-filter="${key}">
    <option value="">Todas</option>
    ${Object.entries(choices).map(([value, option]) => `<option value="${value}" ${notebookFilter[key] === value ? "selected" : ""}>${option.label}</option>`).join("")}
  </select></label>`;
}

function notebookPage(section, id) {
  const editing = section === "editar";
  const formPage = section === "registrar" || editing;
  const row = editing ? findNotebookError(id) : null;
  return `<header class="notebook-heading"><span>${icon("notebook")}</span><h1>Caderno de erros</h1></header>
    <nav class="notebook-tabs" aria-label="Caderno de erros">
      <a class="btn" href="#erros" ${formPage ? "" : 'aria-current="page"'}>${icon("book")}Lista</a>
      <a class="btn" href="#erros/registrar" ${formPage ? 'aria-current="page"' : ""}>${icon("plus")}Registrar</a>
    </nav>
    ${formPage ? (editing && !row
      ? `<div class="panel">${empty("Erro indisponível",'<a class="btn secondary" href="#erros">Voltar à lista</a>')}</div>`
      : notebookForm(row)) : `
      <div class="panel notebook-filters">
        <label class="field">Buscar<input type="search" data-notebook-filter="query" value="${safe(notebookFilter.query)}" placeholder="Tema, banca ou descrição"></label>
        ${notebookSelect("subject","Matéria",notebookSubjects)}
        ${notebookSelect("category","Categoria",notebookCategories)}
      </div>
      <div id="notebook-results">${notebookResults()}</div>`}`;
}

function updateNotebookFilter(target) {
  notebookFilter[target.dataset.notebookFilter] = target.value;
  $("#notebook-results").innerHTML = notebookResults();
}

function sortNotebookRows(key) {
  notebookFilter.sort = key;
  $("#notebook-results").innerHTML = notebookResults();
  view.querySelector('.notebook-sort [aria-pressed="true"]').focus();
}

async function saveNotebookError(event) {
  const form = event.target;
  if (form.id !== "notebook-form") return;
  event.preventDefault();
  if (saving) return;

  const data = new FormData(form);
  const topic = data.get("topic").trim();
  const error = form.querySelector("#notebook-form-error");
  if (!topic) {
    error.textContent = "Informe o assunto ou tema do erro.";
    error.hidden = false;
    form.elements.topic.focus();
    return;
  }
  const existing = findNotebookError(form.dataset.id);
  const row = {
    id: existing?.id ?? uid(),
    subject: data.get("subject"),
    exam: data.get("exam"),
    topic,
    category: data.get("category"),
    tags: data.getAll("tags"),
    occurrences: Number(data.get("occurrences")),
    description: data.get("description").trim(),
    updatedDay: today(),
    updatedAt: Date.now()
  };
  const errors = existing ? notebookRows().map(item => item.id === row.id ? row : item) : [...notebookRows(),row];
  error.hidden = true;
  const submit = event.submitter;
  if (submit) submit.disabled = true;
  const path = location.hash;
  try {
    if (await commit({...state,errors},existing ? "Alterações salvas." : "Erro registrado.")) {
      if (location.hash === path) location.hash = "erros";
    }
  } finally {
    if (submit) submit.disabled = false;
  }
}

function stepNotebookForm(input, amount) {
  const current = input.valueAsNumber;
  input.value = Math.min(notebookLimits.occurrences,Math.max(0,(Number.isInteger(current) ? current : 0) + amount));
  updateNotebookStepper(input);
}

function updateNotebookStepper(input) {
  const form = input.form;
  form.querySelector('[data-action="notebook-minus"]').disabled = input.valueAsNumber <= 0;
  form.querySelector('[data-action="notebook-plus"]').disabled = input.valueAsNumber >= notebookLimits.occurrences;
}

async function stepNotebookCounter(button, amount) {
  if (saving) return;
  const { id, action } = button.dataset;
  if (!id) {
    stepNotebookForm(button.form.elements.occurrences,amount);
    return;
  }
  const row = findNotebookError(id);
  if (!row) return;
  const occurrences = row.occurrences + amount;
  if (occurrences < 0 || occurrences > notebookLimits.occurrences) return;
  const errors = notebookRows().map(item => item.id === id
    ? {...item,occurrences,updatedDay:today(),updatedAt:Date.now()}
    : item);
  if (await commit({...state,errors},"Ocorrências atualizadas.")) {
    const replacement = view.querySelector(`[data-action="${action}"][data-id="${id}"]`);
    if (replacement?.disabled) replacement.parentElement.querySelector("button:not(:disabled)")?.focus();
    else replacement?.focus();
  }
}
