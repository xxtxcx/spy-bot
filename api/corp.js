// API гри «Корпоратив»: екран читає (GET), міні-апка ведучого пише (POST).
// Redis, перевірка initData і пароль ведучого — спільні зі «Станціями».
const cfg = require("../lib/config");
const C = require("../lib/corp");
const { redis, verify } = require("./stations");

const PASSWORD = process.env.STATIONS_PASSWORD || cfg.STATIONS_PASSWORD;
const KEY = "corp:state";
const TTL = 60 * 60 * 24 * 7;

const PEOPLE_KEY = "corp:people";

// Ключ фото для повного посилання на екран. Репозиторій публічний, тому ключ лежить лише у Vercel,
// і ведучий отримує його тільки коли пароль теж заданий там, а не взятий з lib/config.js.
const SCREEN_KEY = process.env.STATIONS_PASSWORD ? (process.env.CORP_PHOTO_KEY || "").trim() : "";

async function load() {
  const raw = await redis("GET", KEY);
  return raw ? JSON.parse(raw) : C.defaultState([]);
}
// імена гостей не комітяться: вони в Redis (scripts/upload-corp-people.js), локально — з lib/corp-people.js
async function loadPeople() {
  const raw = await redis("GET", PEOPLE_KEY);
  if (raw) return JSON.parse(raw);
  try {
    return require("../lib/corp-people");
  } catch (e) {
    return [];
  }
}
const save = (st) => redis("SET", KEY, JSON.stringify(Object.assign({}, st, { people: undefined })), "EX", TTL);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") {
      const st = await load();
      if (st.view === "eyes") st.people = await loadPeople();
      // крайовий кеш на 1 с, щоб не навантажувати Redis
      res.setHeader("Cache-Control", "public, s-maxage=1");
      return res.status(200).json(Object.assign(C.publicState(st), { now: Date.now() }));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "GET/POST" });

    const body = req.body || {};
    let uid = verify(body.initData);
    if (uid === null && process.env.STATIONS_DEV && body.dev) uid = 1; // лише для локальних тестів
    if (uid === null) return res.status(401).json({ error: "Відкрийте міні-апку з Telegram" });

    const st = await load();
    st.people = await loadPeople();
    const action = body.action;

    if (action === "join") {
      if (String(body.password || "") !== PASSWORD) return res.status(403).json({ error: "Невірний пароль" });
      if (!st.admins.includes(uid)) { st.admins.push(uid); await save(st); }
    } else if (action !== "whoami") {
      if (!st.admins.includes(uid)) return res.status(403).json({ error: "Керувати може лише ведучий" });
      C.apply(st, action, body);
      await save(st);
    }
    const admin = st.admins.includes(uid);
    const out = Object.assign(C.publicState(st), { now: Date.now(), admin });
    if (admin) out.host = C.hostState(st);
    if (admin && SCREEN_KEY) out.screenKey = SCREEN_KEY;
    res.status(200).json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
