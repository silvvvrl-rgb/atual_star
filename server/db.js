const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

function readConfig() {
  if (process.env.DATABASE_URL) {
    const u = new URL(process.env.DATABASE_URL);
    return { host: u.hostname, port: Number(u.port) || 3306, user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.slice(1)) };
  }
  const e = process.env;
  if (e.DB_HOST && e.DB_USER && e.DB_NAME)
    return { host: e.DB_HOST, port: Number(e.DB_PORT) || 3306, user: e.DB_USER, password: e.DB_PASSWORD || '', database: e.DB_NAME };
  return null;
}
const cfg = readConfig();
if (!cfg) {
  console.error('Faltam as variáveis do banco: DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD, DB_NAME.');
  process.exit(1);
}

// Plano Single: limite de conexões por usuário é baixo, então o pool é pequeno.
const pool = mysql.createPool({ ...cfg, charset: 'utf8mb4', waitForConnections: true, connectionLimit: 4, queueLimit: 0,
  connectTimeout: 15000, enableKeepAlive: true, keepAliveInitialDelay: 10000 });

const TRANSIENT = new Set(['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT']);
// Consultas sempre com parâmetros (?): o driver envia SQL e valores separados (protege contra SQL Injection).
async function exec(sql, params = []) {
  try { return (await pool.execute(sql, params))[0]; }
  catch (e) { if (TRANSIENT.has(e.code)) return (await pool.execute(sql, params))[0]; throw e; }
}
const bind = (c) => ({
  all: async (s, p = []) => (await c.execute(s, p))[0],
  get: async (s, p = []) => (await c.execute(s, p))[0][0],
  run: async (s, p = []) => (await c.execute(s, p))[0]
});

const db = {
  all: exec,
  get: async (s, p) => (await exec(s, p))[0],
  run: exec,
  tx: async (fn) => {
    const c = await pool.getConnection();
    try { await c.beginTransaction(); const r = await fn(bind(c)); await c.commit(); return r; }
    catch (e) { await c.rollback().catch(() => {}); throw e; }
    finally { c.release(); }
  },
  // Transação com trava nomeada: impede dois pedidos simultâneos de pegarem o mesmo horário.
  lockedTx: async (name, fn) => {
    const c = await pool.getConnection();
    try {
      const [[l]] = await c.execute('SELECT GET_LOCK(?, 5) AS l', [name]);
      if (Number(l.l) !== 1) { const e = new Error('Servidor ocupado'); e.code = 'LOCK_BUSY'; throw e; }
      try {
        await c.beginTransaction();
        const r = await fn(bind(c));
        await c.commit();
        return r;
      } catch (e) { await c.rollback().catch(() => {}); throw e; }
      finally { await c.execute('SELECT RELEASE_LOCK(?)', [name]).catch(() => {}); }
    } finally { c.release(); }
  }
};

async function init() {
  const conn = await mysql.createConnection({ ...cfg, charset: 'utf8mb4', multipleStatements: true });
  try {
    for (const f of ['schema.sql', 'seed.sql']) await conn.query(fs.readFileSync(path.join(__dirname, '..', 'database', f), 'utf8'));
  } finally { await conn.end(); }
  const has = await db.get('SELECT 1 AS x FROM services LIMIT 1');
  if (!has) {
    const s = [['Revisão completa', 'Inspeção de itens de segurança e desempenho.', 120], ['Troca de óleo e filtros', 'Óleo adequado ao seu motor.', 60],
      ['Freios e suspensão', 'Diagnóstico e reparo.', 120], ['Diagnóstico eletrônico', 'Leitura de falhas com scanner.', 60]];
    for (let i = 0; i < s.length; i++) await db.run('INSERT INTO services (name, description, duration_min, `position`) VALUES (?, ?, ?, ?)', [...s[i], i]);
  }
}
db.init = init;
module.exports = db;
