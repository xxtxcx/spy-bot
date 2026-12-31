const R = require("../lib/resistance");
const rooms = require("../lib/rooms");
const { UPSTASH_URL, UPSTASH_TOKEN } = require("../lib/config");

const TTL = 60 * 60 * 24; // кімната живе добу

async function redis(...cmd) {
  const res = await fetch(UPSTASH_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` },
    body: JSON.stringify(cmd),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error);
  return json.result;
}

const key = (code) => `r:${code}`;

// Записує кімнату, лише якщо її ніхто не змінив після читання: голосують усі одночасно.
const CAS = "if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 end return 0";

const ACTIONS = {
  join: (room, b) => R.join(room, b.name, b.pid, b.photo),
  leave: (room, b) => R.leave(room, b.pid),
  kick: (room, b) => R.kick(room, b.pid, +b.target),
  move: (room, b) => R.move(room, b.pid, +b.target),
  options: (room, b) => R.setOption(room, b.pid, b.inquisitor),
  start: (room, b) => R.start(room, b.pid),
  restart: (room, b) => R.restart(room, b.pid),
  ready: (room, b) => R.ready(room, b.pid),
  pick: (room, b) => R.pick(room, b.pid, b.team, b.turn),
  propose: (room, b) => R.propose(room, b.pid, b.turn),
  vote: (room, b) => R.vote(room, b.pid, b.yes, b.turn),
  play: (room, b) => R.play(room, b.pid, b.fail, b.turn),
  inspect: (room, b) => R.inspect(room, b.pid, +b.target),
  reveal: (room, b) => R.reveal(room, b.pid),
};

async function change(code, body) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const raw = await redis("GET", key(code));
    if (!raw) throw new Error("Кімнату не знайдено");
    const room = JSON.parse(raw);
    if (body.action === "state") return R.view(room, body.pid);
    ACTIONS[body.action](room, body);
    room.ver++;
    if (await redis("EVAL", CAS, 1, key(code), raw, JSON.stringify(room), TTL)) {
      return body.action === "leave" && room.status === "lobby" ? null : R.view(room, body.pid);
    }
    await new Promise((r) => setTimeout(r, Math.random() * 40 * Math.min(attempt + 1, 8)));
  }
  throw new Error("Не вдалося зберегти, спробуй ще раз");
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = req.body || {};
  try {
    if (!body.pid) throw new Error("Немає pid");
    if (body.action === "create") {
      for (;;) {
        const room = R.createRoom(R.newCode(), body.name, body.pid, body.photo);
        if (await redis("SET", key(room.code), JSON.stringify(room), "EX", TTL, "NX")) {
          await rooms.beat("r", room.code, 1);
          return res.status(200).json({ view: R.view(room, body.pid) });
        }
      }
    }
    if (body.action !== "state" && !Object.hasOwn(ACTIONS, body.action)) throw new Error("Невідома дія");
    const code = String(body.code || "").trim().toUpperCase();
    const view = await change(code, body);
    await rooms.beat("r", code, body.action === "state" ? 0.1 : 1);
    res.status(200).json({ view });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
