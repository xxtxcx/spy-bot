// Другий бот: «Квартети — все на світі». Токен і секрет беруться з lib/config.js.
const { GENERAL_BOT_TOKEN: TOKEN, GENERAL_WEBHOOK_SECRET: SECRET, STATIONS_PASSWORD } = require("../lib/config");
const rooms = require("../lib/rooms");

const PASSWORD = process.env.STATIONS_PASSWORD || STATIONS_PASSWORD;

const APP_URL = "https://spy-bot-two.vercel.app/quartets.html?deck=general";
const RESISTANCE_URL = "https://spy-bot-two.vercel.app/resistance.html";
const SPY_URL = "https://spy-bot-two.vercel.app/?deck=general";

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

// Службові команди ведучого: /tables пароль — хто зараз грає, /stop пароль — закрити всі столи.
async function command(msg) {
  const [cmd, ...rest] = String(msg.text || "").trim().split(/\s+/);
  const name = cmd.split("@")[0];
  if (name !== "/tables" && name !== "/stop") return null;
  if (msg.chat.type !== "private") return "Ця команда працює лише в особистих повідомленнях боту.";
  if (rest.join(" ") !== PASSWORD) return `Потрібен пароль: ${name} пароль`;
  if (name === "/stop") return `Закрито столів: ${await rooms.wipe()}. Відкриті телефони за кілька секунд повернуться на початок і перестануть опитувати сервер.`;
  const list = await rooms.list();
  if (!list.length) return "Столів немає.";
  const active = list.filter((t) => t.open).length;
  const lines = list.slice(0, 30).map((t) => `${t.open ? "🟢" : "⚪"} ${t.game} ${t.code} · ${t.status} · ${t.players.length}: ${t.players.join(", ")}`);
  return `Активних столів: ${active} з ${list.length}\n\n${lines.join("\n")}\n\n🟢 гра відкрита на чиємусь телефоні (за останні 90 с), ⚪ ніхто не дивиться.`;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("ok");
  if (!TOKEN || req.headers["x-telegram-bot-api-secret-token"] !== SECRET) {
    return res.status(401).send("unauthorized");
  }
  try {
    const msg = (req.body || {}).message;
    const reply = msg && (await command(msg));
    if (reply) {
      await tg("sendMessage", { chat_id: msg.chat.id, text: reply.slice(0, 4000) });
    } else if (msg) {
      await tg("sendMessage", {
        chat_id: msg.chat.id,
        text: "🃏 Квартети: все на світі\n✊ Опір: 5–10 гравців\n🕵️ Шпигун: один телефон по колу",
        reply_markup: { inline_keyboard: [[{ text: "🃏 Квартети", web_app: { url: APP_URL } }], [{ text: "✊ Опір", web_app: { url: RESISTANCE_URL } }], [{ text: "🕵️ Шпигун", web_app: { url: SPY_URL } }], [{ text: "🎄 Станції (ведучий)", web_app: { url: "https://spy-bot-two.vercel.app/stations/control.html" } }], [{ text: "💼 Корпоратив (ведучий)", web_app: { url: "https://spy-bot-two.vercel.app/corp/control.html" } }]] },
      });
    }
  } catch (e) {
    console.error(e);
  }
  res.status(200).send("ok");
};
