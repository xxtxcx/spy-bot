// Використання: node scripts/set-webhook-general.js
// Реєструє вебхук і кнопку меню для другого бота («Квартети: все на світі»).
const { GENERAL_BOT_TOKEN: TOKEN, GENERAL_WEBHOOK_SECRET: SECRET } = require("../lib/config");
const BASE = "https://spy-bot-two.vercel.app/";
const APP_URL = `${BASE}quartets.html?deck=general`;

if (!TOKEN) {
  console.error("Заповни GENERAL_BOT_TOKEN у lib/config.js");
  process.exit(1);
}

const call = (method, body) =>
  fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());

(async () => {
  console.log(await call("setWebhook", { url: `${BASE}api/webhook-general`, secret_token: SECRET, allowed_updates: ["message"] }));
  console.log(await call("setChatMenuButton", { menu_button: { type: "web_app", text: "Грати", web_app: { url: APP_URL } } }));
})();
