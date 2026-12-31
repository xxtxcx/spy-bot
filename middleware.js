// Пароль на «Станції» та «Корпоратив»: без нього сервер не віддає ні сторінок, ні картинок, ні даних.
// Пароль той самий, що в ведучого (lib/config.js). Cookie тримається 30 днів.
import cfg from "./lib/config.js";

export const config = {
  runtime: "nodejs",
  matcher: ["/stations/:path*", "/corp/:path*", "/api/stations", "/api/corp"],
};

const PASSWORD = process.env.STATIONS_PASSWORD || cfg.STATIONS_PASSWORD;
const COOKIE = "gate";

async function token() {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("gate:" + PASSWORD));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const PAGE = `<!doctype html>
<html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Вхід</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #16151a; color: #fff; font: 18px/1.4 system-ui, sans-serif; }
  form { width: min(90vw, 320px); display: flex; flex-direction: column; gap: 12px; text-align: center; }
  input, button { font: inherit; padding: 14px; border-radius: 12px; border: 1px solid #555; background: #221f2e; color: #fff; }
  button { background: #6c3bff; border: 0; font-weight: 700; }
  #err { color: #ff8a9b; min-height: 1.4em; }
</style></head><body>
<form id="f"><div style="font-size:40px">🔒</div>
<input id="p" type="password" placeholder="Пароль" autocomplete="current-password" autofocus required>
<button>Увійти</button><div id="err"></div></form>
<script>
const tg = window.Telegram && Telegram.WebApp;
if (tg) { tg.ready(); tg.expand(); }
document.getElementById("f").onsubmit = async (e) => {
  e.preventDefault();
  const password = document.getElementById("p").value.trim();
  const res = await fetch(location.pathname, { method: "POST", headers: { "x-gate-password": encodeURIComponent(password) } });
  if (!res.ok) { document.getElementById("err").textContent = "Невірний пароль"; return; }
  // одразу стаємо ведучим, щоб не вводити пароль двічі
  if (tg && tg.initData) {
    await Promise.all(["/api/stations", "/api/corp"].map((url) => fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "join", password, initData: tg.initData }),
    }).catch(() => {})));
  }
  location.reload();
};
</script></body></html>`;

export default async function middleware(request) {
  const expected = await token();
  const cookies = (request.headers.get("cookie") || "").split(/;\s*/);
  if (cookies.includes(`${COOKIE}=${expected}`)) return; // пропускаємо далі

  const { pathname } = new URL(request.url);
  const attempt = request.headers.get("x-gate-password");
  if (request.method === "POST" && attempt !== null) {
    if (attempt !== encodeURIComponent(PASSWORD)) return new Response("wrong password", { status: 403 });
    return new Response("ok", {
      headers: { "Set-Cookie": `${COOKIE}=${expected}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` },
    });
  }

  const headers = { "Cache-Control": "no-store" };
  if (request.method === "GET" && /\.html$|\/$|\/[^/.]+$/.test(pathname) && !pathname.startsWith("/api/")) {
    return new Response(PAGE, { status: 401, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  }
  return new Response(JSON.stringify({ error: "Потрібен пароль" }), {
    status: 401,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}
