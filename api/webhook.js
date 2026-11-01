const { LOCATIONS, MIN_PLAYERS, MAX_PLAYERS, parseNames, newGame, handleCallback } = require("../lib/game");

const TOKEN = "9265083122:AAHmh60EoRGPJpDgEVOs-w0iKHmpDX2N_IM";
const SECRET = "spy_bot_secret";

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

const HELP =
  "Напиши імена гравців через кому або з нового рядка — і гра почнеться.\n" +
  `Від ${MIN_PLAYERS} до ${MAX_PLAYERS} гравців.\n\n` +
  "Кожен по черзі бере телефон, тисне «Розгорнути», дивиться картку, ховає її і передає далі.";

async function onMessage(msg) {
  const chat_id = msg.chat.id;
  const text = (msg.text || "").trim();

  if (text.startsWith("/locations")) {
    return tg("sendMessage", { chat_id, text: "📜 Локації:\n\n" + LOCATIONS.join("\n") });
  }
  if (!text || text.startsWith("/")) {
    return tg("sendMessage", { chat_id, text: HELP });
  }

  const names = parseNames(text);
  if (names.length < MIN_PLAYERS) {
    return tg("sendMessage", { chat_id, text: `Потрібно мінімум ${MIN_PLAYERS} гравці. ${HELP}` });
  }
  const card = newGame(names);
  return tg("sendMessage", {
    chat_id,
    text: card.text,
    reply_markup: { inline_keyboard: card.keyboard },
  });
}

async function onCallback(cb) {
  const msg = cb.message;
  const card = msg && handleCallback(cb.data, msg.text || "");
  if (!card) return tg("answerCallbackQuery", { callback_query_id: cb.id });

  await Promise.all([
    tg("answerCallbackQuery", { callback_query_id: cb.id }),
    tg("editMessageText", {
      chat_id: msg.chat.id,
      message_id: msg.message_id,
      text: card.text,
      reply_markup: { inline_keyboard: card.keyboard },
    }),
  ]);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("ok");
  if (SECRET && req.headers["x-telegram-bot-api-secret-token"] !== SECRET) {
    return res.status(401).send("unauthorized");
  }
  try {
    const update = req.body || {};
    if (update.message) await onMessage(update.message);
    else if (update.callback_query) await onCallback(update.callback_query);
  } catch (e) {
    console.error(e);
  }
  res.status(200).send("ok");
};
