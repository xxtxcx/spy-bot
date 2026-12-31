// Активні столи «Квартетів» і «Опору»: пульс від телефонів, список і скидання (команди бота /tables і /stop).
const { UPSTASH_URL, UPSTASH_TOKEN } = require("./config");

const GAMES = { q: "🃏 Квартети", r: "✊ Опір" };
const STATUS = { lobby: "лобі", playing: "гра триває", done: "гру закінчено" };
const ALIVE = 90; // с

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

// Пульс пишемо лише на кожне десяте опитування, щоб не витрачати ліміт команд.
// Один відкритий телефон за 90 с опитує 45–60 разів, тож майже напевно встигне.
async function beat(prefix, code, chance = 0.1) {
  if (Math.random() >= chance) return;
  try {
    await redis("SET", `seen:${prefix}:${code}`, 1, "EX", ALIVE);
  } catch (e) {
    console.error(e);
  }
}

async function list() {
  const out = [];
  for (const [prefix, game] of Object.entries(GAMES)) {
    for (const key of await redis("KEYS", `${prefix}:*`)) {
      const raw = await redis("GET", key);
      if (!raw) continue;
      const room = JSON.parse(raw);
      out.push({
        game,
        code: key.slice(2),
        players: room.players.map((p) => p.name),
        status: STATUS[room.status] || room.status,
        open: !!(await redis("EXISTS", `seen:${key}`)),
      });
    }
  }
  return out.sort((a, b) => b.open - a.open);
}

// Видаляє всі кімнати: телефони отримують «Кімнату не знайдено», повертаються на початок і перестають опитувати.
async function wipe() {
  let n = 0;
  for (const prefix of Object.keys(GAMES)) {
    const keys = await redis("KEYS", `${prefix}:*`);
    if (keys.length) n += await redis("DEL", ...keys);
  }
  return n;
}

module.exports = { beat, list, wipe };
