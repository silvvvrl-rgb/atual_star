process.env.TZ = process.env.TZ || 'America/Sao_Paulo'; // horários de agendamento usam o fuso do Brasil
try { process.loadEnvFile(); } catch { /* sem .env: usa as variáveis do painel da Hostinger */ }
const express = require('express');
const helmet = require('helmet');
const path = require('path');
const db = require('./db');
const auth = require('./auth');
const storage = require('./storage');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'"],
    styleSrc: ["'self'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:'], frameSrc: ["'self'", 'https://www.google.com'], objectSrc: ["'none'"], frameAncestors: ["'self'"]
  } },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '100kb' }));

app.get('/healthz', (req, res) => res.send('ok'));

// CSRF: mutações exigem cabeçalho customizado (bloqueado entre origens) + cookie SameSite=Strict
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.get('x-requested-with') !== 'fetch') return res.status(403).json({ error: 'Requisição inválida.' });
  next();
});
app.use('/api', require('./routes-public'));
app.use('/api/admin', require('./routes-admin'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

app.use('/uploads', express.static(storage.dir, { maxAge: '30d', immutable: true, index: false, dotfiles: 'ignore' }));
app.use('/admin', express.static(path.join(__dirname, '..', 'admin')));
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Erro interno.' }); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function connectWithRetry() {
  for (let i = 1; i <= 6; i++) {
    try { await db.init(); return; }
    catch (e) {
      console.error(`Banco indisponível (tentativa ${i}/6): ${e.message}`);
      if (i === 6) throw new Error('Não conectou ao MySQL. Confira DB_HOST, DB_NAME, DB_USER e DB_PASSWORD nas variáveis de ambiente.');
      await sleep(5000);
    }
  }
}
(async () => {
  await connectWithRetry();
  await auth.ensureAdmin();
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Star Auto Center no ar na porta ${port}`));
})().catch((e) => { console.error('Falha ao iniciar:', e.message); process.exit(1); });
