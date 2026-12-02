# Біблійні ігри (Telegram Mini App)

Статичні сторінки в `public/` + бот `api/webhook.js`, який відповідає кнопкою «Грати».
Токен і секрет захардкоджені в `api/webhook.js` та `scripts/set-webhook.js`.

## Ігри

- **Шпигун** (`public/index.html`): один телефон ходить по руках, без сховища. Локації в `public/locations.js`.
- **Квартети** (`public/quartets.html`): кожен на своєму телефоні. Кімната за кодом з 4 літер, картки приховані, передача картки гравцеві, який вгадав. Набір складений (4 з 4) викладається автоматично. Набори в `lib/sets.js`, правила в `lib/quartets.js`, API в `api/quartets.js`.

## Запуск

1. Створи безкоштовну базу Upstash Redis (console.upstash.com або Vercel → Storage → Upstash) і встав `REST URL` та `REST Token` у `lib/config.js` (потрібно тільки для Квартетів).
2. Задеплой репозиторій на Vercel.
3. Зареєструй вебхук і кнопку меню: `node scripts/set-webhook.js`
