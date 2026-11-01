// Використання: node scripts/set-webhook.js
// Реєструє вебхук та кнопку меню (міні-апп) для бота.
const TOKEN = "9265083122:AAHmh60EoRGPJpDgEVOs-w0iKHmpDX2N_IM";
const SECRET = "spy_bot_secret";
const APP_URL = "https://spy-bot-two.vercel.app/";

const call = (method, body) =>
  fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());

(async () => {
  console.log(await call("setWebhook", { url: `${APP_URL}api/webhook`, secret_token: SECRET, allowed_updates: ["message"] }));
  console.log(await call("setChatMenuButton", { menu_button: { type: "web_app", text: "Грати", web_app: { url: APP_URL } } }));
})();
