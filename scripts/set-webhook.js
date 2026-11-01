// Використання: node scripts/set-webhook.js https://your-app.vercel.app
const TOKEN = "9265083122:AAHmh60EoRGPJpDgEVOs-w0iKHmpDX2N_IM";
const SECRET = "spy_bot_secret";

const [url] = process.argv.slice(2);
if (!url) {
  console.error("Передай URL деплою аргументом");
  process.exit(1);
}

(async () => {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: `${url.replace(/\/$/, "")}/api/webhook`,
      secret_token: SECRET,
      allowed_updates: ["message", "callback_query"],
    }),
  });
  console.log(await res.json());
})();
