const Q = require("../lib/quartets");
const rooms = require("../lib/rooms");
const { UPSTASH_URL, UPSTASH_TOKEN } = require("../lib/config");

const TTL = 60 * 60 * 24; // кімната живе добу

async function redis(...cmd) {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw new Error("Не налаштовано сховище: заповни lib/config.js");
  const res = await fetch(UPSTASH_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` },
    body: JSON.stringify(cmd),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error);
  return json.result;
}

const key = (code) => `q:${code}`;

async function load(code) {
  const raw = await redis("GET", key(code));
  if (!raw) throw new Error("Кімнату не знайдено");
  return JSON.parse(raw);
}

const save = (room) => redis("SET", key(room.code), JSON.stringify(room), "EX", TTL);

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { action, pid, name, photo, deck } = req.body || {};
  const code = String(req.body?.code || "").trim().toUpperCase();
  try {
    if (!pid) throw new Error("Немає pid");
    let room;

    if (action === "create") {
      let c;
      do { c = Q.newCode(); } while (await redis("EXISTS", key(c)));
      room = Q.createRoom(c, name, pid, photo, deck);
      await save(room);
      await rooms.beat("q", c, 1);
    } else {
      room = await load(code);
      if (Q.deckName(room) !== (deck || "bible")) throw new Error("Ця кімната з іншої гри");
      if (action === "join") Q.join(room, name, pid, photo);
      else if (action === "options") Q.setOption(room, pid, req.body.showSets);
      else if (action === "start") Q.start(room, pid);
      else if (action === "restart") Q.restart(room, pid);
      else if (action === "give") Q.give(room, pid, +req.body.card, +req.body.to);
      else if (action !== "state") throw new Error("Невідома дія");
      if (action !== "state") await save(room);
      await rooms.beat("q", code, action === "state" ? 0.1 : 1);
    }
    res.status(200).json({ view: Q.view(room, pid) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
