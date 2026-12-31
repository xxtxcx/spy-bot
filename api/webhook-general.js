// Другий бот: «Квартети — все на світі». Токен і секрет беруться з lib/config.js.
const { GENERAL_BOT_TOKEN: TOKEN, GENERAL_WEBHOOK_SECRET: SECRET } = require("../lib/config");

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

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("ok");
  if (!TOKEN || req.headers["x-telegram-bot-api-secret-token"] !== SECRET) {
    return res.status(401).send("unauthorized");
  }
  try {
    const msg = (req.body || {}).message;
    if (msg) {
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
