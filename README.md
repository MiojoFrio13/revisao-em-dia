# Revisão em Dia

App de revisões espaçadas para a faculdade: agenda as revisões em intervalos, organiza disciplinas e cards e guarda um caderno de erros. Roda no Google Apps Script, com dados e backup diário no Google Drive de cada usuário.

**App no ar:** https://script.google.com/macros/s/AKfycbw9mKu_A_63ozpygTugwBT7d-49k7Og9POTbqRQGZXsLSqKQaH-COR_5Yr244Ow__Cmqg/exec

## Estrutura
- `apps-script/` — código do app (`Code.gs`, `Index.html`, `appsscript.json`) e o passo a passo de publicação (`LEIA-ME.md`).
- `gerador-de-cards/` — script que usa o Ollama local para gerar cards a partir de PDFs (`gerar_cards.py` e o atalho `.bat`).

## Como atualizar
1. Edite os arquivos em `apps-script/` e cole no editor do Apps Script (script.google.com).
2. No Apps Script: Implantar → Gerenciar implantações → editar → Nova versão.
3. Faça commit e push aqui para manter a cópia de segurança em dia.

## Versão antiga
A pasta `versao-antiga/` guarda a versão anterior (hospedada pelo ChatGPT / versão portátil com Docker), mantida só como histórico.
