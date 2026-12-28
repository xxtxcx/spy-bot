# Ігри для Telegram (Mini App)

Статичні сторінки в `public/` + бот `api/webhook.js`, який відповідає кнопкою «Грати».
Токен і секрет захардкоджені в `api/webhook.js` та `scripts/set-webhook.js`.

## Ігри

- **Шпигун** (`public/index.html`): один телефон ходить по руках, без сховища. Локації в `public/locations.js`.
- **Квартети** (`public/quartets.html`): кожен на своєму телефоні. Кімната за кодом з 4 літер, картки приховані, передача картки гравцеві, який вгадав. Набір складений (4 з 4) викладається автоматично. Набори в `lib/sets.js`, правила в `lib/quartets.js`, API в `api/quartets.js`.

## Другий бот: «Квартети: все на світі»

Та сама гра й той самий деплой, але окремий бот і колода з відомих усім наборів по 4 (Черепашки-ніндзя, пори року, Beatles, Гаррі Поттер, ...). Колода в `lib/sets-general.js`, вибір колоди в `lib/decks.js`.
Сторінка: `public/quartets.html?deck=general`, вебхук: `api/webhook-general.js`.
Токен бота вписується в `lib/config.js` (`GENERAL_BOT_TOKEN`), потім: `node scripts/set-webhook-general.js`

## Запуск

1. Створи безкоштовну базу Upstash Redis (console.upstash.com або Vercel → Storage → Upstash) і встав `REST URL` та `REST Token` у `lib/config.js` (потрібно тільки для Квартетів).
2. Задеплой репозиторій на Vercel.
3. Зареєструй вебхук і кнопку меню: `node scripts/set-webhook.js`

## Станції (різдвяна вечірка)

Екран для глядачів і міні-апка ведучого. 8 команд, 4 станції (Сніжки, Геогесер, Довжина, 94%), 4 раунди.

- Екран: `public/stations/screen.html` (відкрити на великому екрані, `F` — повний екран, клік по значку звуку — увімкнути сигнал).
- Керування: `public/stations/control.html` — міні-апка в боті, кнопка «🎄 Станції (ведучий)» у відповіді обох ботів (`api/webhook.js`, `api/webhook-general.js`); підпис initData перевіряється токенами обох.
- API: `api/stations.js` (GET — стан для екрана, POST — дії ведучого з перевіркою Telegram initData), логіка в `lib/stations.js`, розклад і підрахунок балів у `public/stations/common.js`.
- Стан зберігається в тому ж Upstash Redis (ключ `st:state`). Щоб керувати, треба один раз ввести пароль ведучого (вкладка «Ще», `STATIONS_PASSWORD` у `lib/config.js`).
- Бали: перемога в матчі +3, нічия +1, плюс ручні поправки.

## Корпоратив (Біблійний LinkedIn)

Різдвяний корпоратив: зал вгадує біблійного героя за «LinkedIn-профілем». Три підказки, 1000 / 700 / 400 балів, столи відповідають уголос або на картках, бали нараховує ведучий.

- Екран: `public/corp/screen.html` (`F` — повний екран, значок звуку — увімкнути сигнал).
- Керування: `public/corp/control.html` — кнопка «💼 Корпоратив (ведучий)» у боті @t_games_bot; пароль той самий, що в «Станцій».
- API: `api/corp.js`, логіка в `lib/corp.js`, профілі з відповідями в `lib/corp-profiles.js` (не віддаються статикою). Стан — у Upstash, ключ `corp:state`.
- Список людей у git не лежить: `lib/corp-people.js` (локальний файл, `module.exports = ["Прізвище Ім’я", ...]`) завантажується в Upstash (ключ `corp:people`) командою `node scripts/upload-corp-people.js`.
- Раунд «Чиї це очі?» (`public/corp/eyes.js`): фото з сайту лежать зашифровані в `public/corp/p/` (репозиторій публічний); екран відкривається посиланням `screen.html#k=КЛЮЧ`, ключ — у локальному `corp-photos/_key.txt`. Перепакувати: `node scripts/pack-corp-photos.js export.json`. Фото можна додати й вручну (клавіша `P`), тоді вони лишаються тільки в браузері.
- Фінал «Одне тіло» складає бали всіх столів в один рахунок.

### Портрети героїв

Після відгадування замість порожнього аватара з’являється `public/corp/avatars/NN.jpg` (NN — номер профілю з `lib/corp-profiles.js`, з нуля: `00.jpg` — Ной). Без файлу — перша літера імені. Картини взяті з Wikimedia Commons, джерела й ліцензії — у `public/corp/avatars/SOURCES.md`.
