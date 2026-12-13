# Revisão em Dia no Google Apps Script

Os dados de cada pessoa ficam no **Google Drive dela**: pasta `Revisão em Dia` → `dados.json`,
com uma cópia por dia em `Revisão em Dia/Backups` (últimos 30 dias, no formato que o botão Restaurar do app aceita).

## Gerar os arquivos
`node scripts-build-gas.mjs` → cria `gas/dist/Code.gs`, `gas/dist/Index.html`, `gas/dist/appsscript.json`.
Testes: `node gas/testes/unit.mjs` (servidor com Drive simulado).

## Publicar (uma vez, na conta henry.junji@gmail.com)
1. Abra https://script.google.com → **Novo projeto**. Renomeie para "Revisão em Dia".
2. Em `Código.gs`, apague tudo e cole o conteúdo de `Code.gs`.
3. **+** ao lado de Arquivos → **HTML** → nome `Index` → cole o conteúdo de `Index.html`.
4. ⚙️ Configurações do projeto → marque **Mostrar arquivo de manifesto "appsscript.json"** → volte ao editor, abra `appsscript.json` e cole o conteúdo de `appsscript.json`.
5. **Salvar** (Ctrl+S).
6. **Implantar → Nova implantação → App da Web**: Executar como **Usuário que acessa o app da Web**; Quem pode acessar **Qualquer pessoa com Conta do Google** → Implantar.
7. Autorize com sua conta. Como o app não é verificado pelo Google, aparece um aviso: **Avançado → Acessar Revisão em Dia (não seguro)**. É o seu próprio app; ele só mexe na pasta "Revisão em Dia" do Drive de quem usa.
8. Copie a **URL do app da Web** (termina em `/exec`). Esse é o link para você e seu amigo.

## Atualizar depois
Cole os arquivos novos por cima → **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão → Implantar**. A URL não muda.
