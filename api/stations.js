// API гри «Станції»: стан в Upstash Redis, екран читає (GET), міні-апка ведучого пише (POST).
const crypto = require("crypto");
const cfg = require("../lib/config");
const S = require("../lib/stations");

const URL = process.env.UPSTASH_URL || cfg.UPSTASH_URL;
const TOK = process.env.UPSTASH_TOKEN || cfg.UPSTASH_TOKEN;
const BOT = process.env.GAMES_BOT_TOKEN || cfg.GAMES_BOT_TOKEN;
const KEY = "st:state";
const TTL = 60 * 60 * 24 * 7;

async function redis(...cmd) {
  const res = await fetch(URL, { method: "POST", headers: { Authorization: `Bearer ${TOK}` }, body: JSON.stringify(cmd) });
  const json = await res.json();
  if (json.error) throw new Error(json.error);
  return json.result;
}
async function load() {
  const raw = await redis("GET", KEY);
  return raw ? JSON.parse(raw) : S.defaultState([]);
}
const save = (st) => redis("SET", KEY, JSON.stringify(st), "EX", TTL);

// Перевірка підпису Telegram initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).
function verify(initData) {
  const params = new URLSearchParams(initData || "");
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const str = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT).digest();
  const calc = crypto.createHmac("sha256", secret).update(str).digest("hex");
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Date.now() / 1000 - Number(params.get("auth_date") || 0) > 60 * 60 * 24 * 7) return null;
  try { return JSON.parse(params.get("user")).id; } catch (e) { return null; }
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") {
      const st = await load();
      const pub = Object.assign({}, st);
      delete pub.admins;
      // екран отримує стан з крайового кешу на 1 с, щоб не навантажувати Redis
      res.setHeader("Cache-Control", "public, s-maxage=1");
      return res.status(200).json({ state: pub, now: Date.now() });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "GET/POST" });

    const body = req.body || {};
    let uid = verify(body.initData);
    if (uid === null && process.env.STATIONS_DEV && body.dev) uid = 1; // лише для локальних тестів
    if (uid === null) return res.status(401).json({ error: "Відкрийте міні-апку з Telegram" });

    const st = await load();
    const now = Date.now();
    const action = body.action;
    let code = null;

    let claimed = false;
    if (!st.admins.length) { st.admins.push(uid); claimed = true; } // перший, хто відкрив, стає ведучим
    const admin = st.admins.includes(uid);

    if (action === "whoami") {
      if (claimed) await save(st);
    } else if (action === "join") {
      const saved = await redis("GET", "st:helper");
      if (!saved || saved !== String(body.code || "")) return res.status(403).json({ error: "Невірний код" });
      if (!admin) { st.admins.push(uid); await save(st); }
    } else {
      if (!admin) return res.status(403).json({ error: "Керувати може лише ведучий" });
      if (action === "helperCode") {
        code = String(Math.floor(100000 + Math.random() * 900000));
        await redis("SET", "st:helper", code, "EX", 600);
      } else {
        S.apply(st, action, body, now);
        await save(st);
      }
    }
    const isAdmin = st.admins.includes(uid);
    const pub = Object.assign({}, st);
    delete pub.admins;
    res.status(200).json({ state: pub, now, admin: isAdmin, code });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
