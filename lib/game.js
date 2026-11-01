// Гра без бази даних: увесь стан живе в callback_data кнопок (локація, шпигун, номер гравця)
// та в тексті повідомлення (список імен). Секрет бачить лише той, хто натиснув «Розгорнути».
const LOCATIONS = require("./locations");

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 20;
const NAMES_PREFIX = "👥 ";

const rand = (n) => Math.floor(Math.random() * n);

function parseNames(text) {
  const seen = new Set();
  const names = [];
  for (const raw of text.split(/[,\n]+/)) {
    const name = raw.trim().slice(0, 20);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      names.push(name);
    }
  }
  return names.slice(0, MAX_PLAYERS);
}

// Імена зберігаємо в останньому рядку повідомлення.
function namesFromMessage(text) {
  const line = text.split("\n").find((l) => l.startsWith(NAMES_PREFIX));
  return line ? line.slice(NAMES_PREFIX.length).split(", ") : [];
}

const namesLine = (names) => NAMES_PREFIX + names.join(", ");

function closedCard(names, i, loc, spy) {
  return {
    text: `📱 Передайте телефон: ${names[i]}\n\nНатисни, щоб побачити свою картку.\n\n${namesLine(names)}`,
    keyboard: [[{ text: "👁 Розгорнути", callback_data: `o:${i}:${loc}:${spy}` }]],
  };
}

function openCard(names, i, loc, spy) {
  const secret = i === spy ? "🕵️ Ти ШПИГУН!" : `📍 ${LOCATIONS[loc]}`;
  return {
    text: `${names[i]}\n\n${secret}\n\n${namesLine(names)}`,
    keyboard: [[{ text: "🙈 Сховати і передати далі", callback_data: `h:${i}:${loc}:${spy}` }]],
  };
}

function finalCard(names, loc, spy) {
  const first = names[rand(names.length)];
  return {
    text: `✅ Усі побачили картки.\nПерший питає: ${first}\n\n${namesLine(names)}`,
    keyboard: [
      [{ text: "🔎 Розкрити", callback_data: `r:${loc}:${spy}` }],
      [{ text: "🔄 Нова гра", callback_data: "n" }],
    ],
  };
}

function revealCard(names, loc, spy) {
  return {
    text: `🕵️ Шпигун: ${names[spy]}\n📍 Локація: ${LOCATIONS[loc]}\n\n${namesLine(names)}`,
    keyboard: [[{ text: "🔄 Нова гра", callback_data: "n" }]],
  };
}

function newGame(names) {
  return closedCard(names, 0, rand(LOCATIONS.length), rand(names.length));
}

// Повертає нове повідомлення для callback або null.
function handleCallback(data, messageText) {
  const names = namesFromMessage(messageText);
  if (names.length < MIN_PLAYERS) return null;
  const [action, a, b, c] = data.split(":");
  switch (action) {
    case "o":
      return openCard(names, +a, +b, +c);
    case "h": {
      const next = +a + 1;
      return next < names.length ? closedCard(names, next, +b, +c) : finalCard(names, +b, +c);
    }
    case "r":
      return revealCard(names, +a, +b);
    case "n":
      return newGame(names);
    default:
      return null;
  }
}

module.exports = { LOCATIONS, MIN_PLAYERS, MAX_PLAYERS, parseNames, newGame, handleCallback };
