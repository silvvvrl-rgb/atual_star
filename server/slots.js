const db = require('./db');
const pad = (n) => String(n).padStart(2, '0');
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);

async function slotsFor(date, q = db) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const d = new Date(date + 'T12:00:00');
  if (isNaN(d)) return [];
  const cfg = {};
  (await q.all("SELECT ckey, cvalue FROM content WHERE ckey LIKE 'setting.%'")).forEach((r) => { cfg[r.ckey] = r.cvalue; });
  const setting = (k, def) => (cfg[k] !== undefined && cfg[k] !== '' ? Number(cfg[k]) : def);
  const now = new Date();
  if (d - now > setting('setting.max_days_ahead', 60) * 864e5) return [];
  const h = await q.get('SELECT open_time, close_time, closed FROM business_hours WHERE weekday = ?', [d.getDay()]);
  if (!h || h.closed) return [];
  if (await q.get('SELECT 1 AS x FROM blocked_slots WHERE `date` = ? AND `time` IS NULL', [date])) return [];
  const step = Math.max(15, setting('setting.slot_minutes', 60));
  const cap = Math.max(1, setting('setting.capacity', 1));
  const minAdv = setting('setting.min_advance_hours', 2) * 36e5;
  const blocked = new Set((await q.all('SELECT `time` AS t FROM blocked_slots WHERE `date` = ? AND `time` IS NOT NULL', [date])).map((r) => r.t));
  const taken = {};
  (await q.all("SELECT `time` AS t, CAST(COUNT(*) AS UNSIGNED) AS n FROM appointments WHERE `date` = ? AND status <> 'cancelled' GROUP BY `time`", [date]))
    .forEach((r) => { taken[r.t] = Number(r.n); });
  const out = [];
  for (let m = toMin(h.open_time); m + step <= toMin(h.close_time); m += step) {
    const t = fromMin(m);
    const future = new Date(`${date}T${t}:00`) - now >= minAdv;
    out.push({ time: t, available: future && !blocked.has(t) && (taken[t] || 0) < cap });
  }
  return out;
}
module.exports = { slotsFor };
