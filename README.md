# Star Auto Center — Node.js + Express + MySQL (Hostinger)

Site público, agendamento online e painel do proprietário. Banco MySQL da Hostinger; fotos em pasta do servidor. Sem Supabase.

## Antes de começar: confira o plano
O Node.js na Hostinger roda como um processo contínuo, com limites. No plano **Single**: 40 processos (NPROC) no total, 20 entry processes, requisições encerradas após 120 s, sem WebSockets de entrada e sem tarefas em segundo plano. Este projeto não usa nada disso. Mas a própria Hostinger tem páginas com listas diferentes dos planos que aceitam Node.js: **confirme no hPanel** se ao criar o site aparece a opção **Node.js Web App** (Websites > Create site/Adicionar site). Se não aparecer no Single, será preciso o plano Business ou Cloud.

## Passo a passo

### 1. Criar o banco MySQL
hPanel > **Bancos de dados** > Gerenciamento > crie banco, usuário e senha. Anote: host (normalmente `localhost`), nome do banco, usuário e senha.

### 2. (Opcional) Importar o SQL pelo phpMyAdmin
Abra o phpMyAdmin do banco > aba **Importar** > envie primeiro `database/schema.sql`, depois `database/seed.sql`. Se pular esta etapa, o app cria tudo sozinho ao iniciar.

### 3. Criar a pasta das fotos
No Gerenciador de Arquivos, crie uma pasta `uploads` **fora** da pasta do app (ao lado dela). Assim um novo deploy não apaga as fotos. Se não souber o caminho completo, deixe `UPLOADS_DIR` vazio: o app usa a pasta `uploads` ao lado da pasta do app e mostra o caminho nos logs ("Fotos em: ...").

### 4. Criar o site Node.js
Websites > **Create site** > **Node.js Web App**. Envie o código por GitHub (suba o conteúdo deste projeto, com `app.js` e `package.json` na raiz) ou por arquivo .zip.
- Versão do Node: **22**
- Comando de instalação: `npm install`
- Comando de início: `npm start`
- Arquivo de entrada: `app.js`

### 5. Variáveis de ambiente (no painel do site)
```
DB_HOST=localhost
DB_PORT=3306
DB_NAME=<nome do banco>
DB_USER=<usuário do banco>
DB_PASSWORD=<senha do banco>
ADMIN_USER=star.auto
ADMIN_PASSWORD=<sua senha, 10+ caracteres>
NODE_ENV=production
TZ=America/Sao_Paulo
TRUST_PROXY=1
UPLOADS_DIR=<caminho da pasta de fotos, opcional>
```
Salve e faça **redeploy/restart** (a Hostinger não recarrega variáveis sozinha).

### 6. Testar
- Site: seu domínio. Painel: `seu-dominio/admin/` (usuário `star.auto`).
- Envie uma foto na Galeria, faça **um novo deploy** e confira se a foto continua lá (prova de que a pasta está fora do app).
- Faça um agendamento de teste, confirme e cancele no painel.
- Se o painel disser "Usuário ou senha incorretos" após mudar a senha na variável: a senha só é lida na primeira execução. Troque pela aba **Segurança** ou, para recriar, no phpMyAdmin rode `DELETE FROM admin_users;` e reinicie o app.

## Fotos e o plano Single
O app converte as fotos para WebP com a biblioteca `sharp`. Ela usa processos/threads e pode pesar no limite de 40 do plano. Se o app reiniciar sozinho ou der erro ao enviar fotos, adicione `IMAGE_PROCESSING=off`: o app passa a validar (JPG, PNG ou WebP, até 5 MB) e guardar a foto original, sem converter. Se o `sharp` nem instalar, o app segue funcionando nesse modo.

## Segurança incluída
Senha com hash (scrypt), sessão por cookie HttpOnly + SameSite=Strict, proteção CSRF, limite de tentativas de login e de agendamentos, consultas SQL sempre parametrizadas, validação de entradas, tipo da imagem conferido pelo conteúdo, cabeçalhos de segurança (Helmet) e trava no banco que impede dois clientes no mesmo horário.

## Backup
Faça backup do banco (hPanel/phpMyAdmin > Exportar) e da pasta de fotos.

## Rodar no seu computador (opcional)
Node 20.12+ e um MySQL local. Copie `.env.example` para `.env`, preencha, `npm install`, `npm start`, abra http://localhost:3000.
