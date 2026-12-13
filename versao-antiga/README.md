# Revisão em Dia

O ZIP contém o código exato da versão 9 publicada, uma cópia dos dados de estudo e uma edição preparada para rodar no Windows, macOS ou Linux, ou para publicação em servidor próprio. A edição autônoma usa o mesmo código de interface e de regras do aplicativo, com login de usuário e senha e um banco SQLite no lugar dos serviços hospedados do ChatGPT. Os dados ficam no servidor onde você rodar o aplicativo e aparecem nos demais dispositivos quando entram na mesma conta desse servidor.

## Começar no computador

1. Extraia o ZIP inteiro e instale o [Node.js 24 LTS](https://nodejs.org/). A instalação padrão inclui o npm. A edição autônoma usa os módulos nativos do Node.js e não precisa baixar pacotes npm.
2. Abra o Terminal ou PowerShell na pasta extraída `Revisao_em_Dia`. Crie sua conta local e guarde a senha gerada.

   ```text
   npm run conta -- criar junji
   ```

   No PowerShell, se a política do Windows bloquear `npm.ps1`, use `npm.cmd` no lugar de `npm` em todos os comandos.
3. Inicie o app.

   ```text
   npm start
   ```

4. Abra [http://localhost:3000](http://localhost:3000) no navegador, clique em **Entrar** e use a conta criada no passo 2.
5. Vá em **Backup → Restaurar backup**, selecione seu backup JSON local, marque a confirmação e clique em **Restaurar dados**. Essa ação substitui os dados da conta local pelos dados do arquivo. O aplicativo também lê backups JSON baixados pelo menu da versão hospedada.

O endereço local funciona naquele computador. Para usar vários aparelhos com a mesma conta e o mesmo banco, publique em um endereço HTTPS e acesse esse endereço em todos eles.

## Republicar em servidor próprio

Pré-requisitos: servidor com Docker e Docker Compose v2, um domínio ou subdomínio apontando para o servidor e portas TCP 80 e 443 acessíveis. O [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy) recebe essas conexões e configura o HTTPS quando o DNS e as portas estiverem corretos.

1. Envie a pasta extraída para o servidor por um canal privado. Na raiz da pasta, copie `.env.example` para `.env` e troque `REVISAO_DOMINIO` pelo domínio real, sem `https://` e sem barras.
2. Suba os serviços e crie a conta do servidor.

   ```sh
   docker compose up -d --build
   docker compose exec app npm run conta -- criar junji
   ```

3. Abra `https://SEU_DOMINIO`, entre com a senha gerada no servidor e restaure o JSON pelo menu **Backup**. Você pode selecionar o JSON diretamente do seu computador, mesmo que ele não esteja no servidor.
4. Abra o mesmo endereço nos outros aparelhos e entre com a mesma conta. O volume `revisao_data` mantém os dados entre reinícios. Evite `docker compose down -v`, pois esse comando apaga os volumes do projeto.

### Publicação sem Docker

Em um servidor com Node.js 24 e Caddy, mantenha o Node escutando em `127.0.0.1:3000` e configure um proxy HTTPS para essa porta. No **Caddyfile externo**, use seu domínio como bloco e `reverse_proxy 127.0.0.1:3000` como destino. Defina `REVISAO_ORIGIN=https://SEU_DOMINIO` no processo Node e use `npm start`. Use o gerenciador de serviços do sistema para reiniciar o processo automaticamente. Configure um caminho persistente com `REVISAO_DB` e use esse mesmo caminho ao criar a conta pela linha de comando. O servidor usa `REVISAO_HOST` e `REVISAO_PORT` para o endereço de escuta e a porta, caso você precise mudar os valores padrão. O app precisa de HTTPS para uso fora do endereço local.

## Dados, banco e próximas cópias

- Guarde os backups JSON com os dados de estudo em local privado.
- `original/drizzle/0000_study_state.sql` é a estrutura de dados da versão original. A tabela `study_state` guarda uma linha por conta, com revisão de gravação e o JSON de matérias/tópicos, histórico, agenda e caderno de erros.
- `portable/auth.sql` define as tabelas adicionais de contas locais e sessões. As senhas são armazenadas como hashes, e a senha de acesso antiga do ChatGPT não é necessária nem é migrada. Para redefinir uma senha local, use `npm run conta -- redefinir junji`. No Docker, prefixe o comando com `docker compose exec app`. A redefinição encerra as sessões da conta.
- Para copiar os dados de estudo de uma conta, use **Backup → Baixar backup (.json)**. Para uma cópia do SQLite inteiro, incluindo as contas, execute `npm run conta -- backup revisao-copia.sqlite`. No Docker, use os comandos abaixo.

   ```sh
   docker compose exec app npm run conta -- backup /app/data/revisao-copia.sqlite
   docker compose cp app:/app/data/revisao-copia.sqlite ./revisao-copia.sqlite
   ```

  Para restaurar o SQLite inteiro, pare a instância de destino antes de trocar o banco. Preserve uma cópia do banco existente e de eventuais arquivos `-wal` e `-shm` antes de mover esse conjunto para fora da pasta de dados. Coloque o arquivo de backup no caminho configurado em `REVISAO_DB` (padrão local `data/revisao.sqlite`), com permissão de leitura e escrita para o usuário que executa o app, e reinicie. Quem tiver acesso à cópia integral terá acesso aos dados de todas as contas e aos hashes das credenciais. Sessões presentes na cópia expiram normalmente. Para invalidá-las de imediato, redefina a senha da conta depois da restauração.

## O que está no ZIP

| Caminho | Conteúdo |
|---|---|
| `original/` | Todos os arquivos rastreados do código publicado, inclusive o manifesto de hospedagem, os arquivos web, o servidor Worker, o script de build e a migração |
| `portable/` | Servidor Node.js, adaptação para SQLite, login local e comandos de conta e backup |

| `package.json` e `package-lock.json` | Comandos e versão de Node requerida. Sem bibliotecas externas de npm |
| `Dockerfile`, `compose.yaml`, `Caddyfile` e `.env.example` | Configuração para publicação via Docker Compose com HTTPS |
| `VERSAO.txt` | Identificação da versão e do commit original |

A edição autônoma mantém o Histórico, as Matérias e os tópicos, a Agenda, os intervalos de revisão, a exportação ICS e os atalhos de Google Agenda, o Caderno de Erros com selos e o Backup JSON. Os atalhos do Google Agenda abrem o Google, como no aplicativo original. O botão de importar dados antigos do próprio navegador só encontra dados guardados no mesmo endereço nesse navegador. Ao mudar de endereço, use o arquivo JSON.

O código em `original/` é mantido integralmente como referência da publicação. Para modificar o aplicativo, edite os arquivos da interface em `original/web/`, as opções compartilhadas em `original/shared/` e a lógica de dados em `original/worker/`. Rode `npm run build` para gerar `original/dist/server/index.js`. O comando `npm start` faz o build antes de iniciar o servidor independente.
