// Чиста логіка гри «Квартети»: кімната — це простий JSON-обʼєкт.
const DECKS = require("./decks");
const SETS = DECKS.bible.sets; // для сумісності: колода за замовчуванням

const deckName = (room) => (DECKS[room.deck] ? room.deck : "bible");
const setsOf = (room) => DECKS[deckName(room)].sets;

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const cleanName = (name) => String(name || "").trim().slice(0, 20) || "Гравець";
const cleanPhoto = (url) => (typeof url === "string" && /^https:\/\//.test(url) && url.length <= 300 ? url : "");

function newCode() {
  let s = "";
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

function createRoom(code, name, pid, photo, deck) {
  return { code, deck: DECKS[deck] ? deck : "bible", status: "lobby", sets: [], players: [{ pid, name: cleanName(name), photo: cleanPhoto(photo), hand: [], sets: [] }], log: [] };
}

const showSets = (room) => !room.options || room.options.showSets !== false;

function setOption(room, pid, show) {
  if (room.players[0].pid !== pid) throw new Error("Тільки той, хто створив кімнату");
  if (room.status !== "lobby") throw new Error("Налаштування змінюються до початку гри");
  room.options = { showSets: !!show };
}

const playerOf = (room, pid) => room.players.find((p) => p.pid === pid);

function join(room, name, pid, photo) {
  if (playerOf(room, pid)) return;
  if (room.status !== "lobby") throw new Error("Гра вже йде");
  if (room.players.length >= MAX_PLAYERS) throw new Error("Кімната повна");
  room.players.push({ pid, name: cleanName(name), photo: cleanPhoto(photo), hand: [], sets: [] });
}

// secret: запис про квартет, його ховаємо, якщо гравці вимкнули показ квартетів.
function addLog(room, text, secret) {
  room.log.push({ t: text, s: !!secret });
  room.log = room.log.slice(-20);
}

// Гравець зібрав усі 4 картки набору — викладаємо квартет.
function layQuartets(room, player) {
  const bySet = {};
  for (const c of player.hand) (bySet[c >> 2] = bySet[c >> 2] || []).push(c);
  for (const [s, cards] of Object.entries(bySet)) {
    if (cards.length === 4) {
      player.hand = player.hand.filter((c) => c >> 2 !== +s);
      player.sets.push(+s);
      addLog(room, `🏆 ${player.name} склав квартет «${setsOf(room)[s].name}»`, true);
    }
  }
  if (room.players.reduce((n, p) => n + p.sets.length, 0) === room.sets.length) room.status = "done";
}

function start(room, pid) {
  if (room.players[0].pid !== pid) throw new Error("Почати може тільки той, хто створив кімнату");
  if (room.players.length < MIN_PLAYERS) throw new Error(`Потрібно мінімум ${MIN_PLAYERS} гравці`);
  const sets = setsOf(room);
  const n = room.players.length;
  const setCount = Math.min(sets.length, n <= 4 ? 8 : n <= 8 ? 12 : DECKS[deckName(room)].large);
  room.sets = shuffle(sets.map((_, i) => i)).slice(0, setCount);
  const deck = shuffle(room.sets.flatMap((s) => [0, 1, 2, 3].map((k) => s * 4 + k)));
  room.players.forEach((p) => { p.hand = []; p.sets = []; });
  deck.forEach((card, i) => room.players[i % room.players.length].hand.push(card));
  room.log = [];
  room.status = "playing";
  room.players.forEach((p) => layQuartets(room, p));
}

function restart(room, pid) {
  if (room.players[0].pid !== pid) throw new Error("Тільки той, хто створив кімнату");
  room.status = "lobby";
  room.sets = [];
  room.log = [];
  room.players.forEach((p) => { p.hand = []; p.sets = []; });
}

function give(room, pid, card, toIndex) {
  if (room.status !== "playing") throw new Error("Гра не йде");
  const from = playerOf(room, pid);
  const to = room.players[toIndex];
  if (!from || !to || to === from) throw new Error("Невірний гравець");
  if (!from.hand.includes(card)) throw new Error("У тебе вже немає цієї картки");
  from.hand = from.hand.filter((c) => c !== card);
  to.hand.push(card);
  addLog(room, `${from.name} → ${to.name}: ${setsOf(room)[card >> 2].cards[card & 3]}`);
  layQuartets(room, to);
}

// Що бачить конкретний гравець: чужих карток немає, лише їх кількість.
function view(room, pid) {
  const me = room.players.findIndex((p) => p.pid === pid);
  if (me < 0) throw new Error("Тебе немає в цій кімнаті");
  const player = room.players[me];
  const order = (c) => room.sets.indexOf(c >> 2) * 4 + (c & 3);
  const SETS = setsOf(room);
  const setInfo = (s) => ({ name: SETS[s].name, emoji: SETS[s].emoji });
  const reveal = showSets(room) || room.status === "done";
  const maxSets = Math.max(...room.players.map((p) => p.sets.length));
  return {
    code: room.code,
    deck: deckName(room),
    status: room.status,
    me,
    host: me === 0,
    totalSets: room.sets.length,
    showSets: showSets(room),
    players: room.players.map((p, i) => ({
      i, name: p.name, photo: p.photo || "", count: p.hand.length, setCount: p.sets.length,
      sets: reveal ? p.sets.map(setInfo) : [],
    })),
    hand: player.hand.slice().sort((a, b) => order(a) - order(b)).map((c) => ({
      id: c,
      name: SETS[c >> 2].cards[c & 3],
      set: SETS[c >> 2].name,
      emoji: SETS[c >> 2].emoji,
      members: SETS[c >> 2].cards,
    })),
    log: room.log
      .map((e) => (typeof e === "string" ? { t: e, s: false } : e))
      .filter((e) => reveal || !e.s)
      .slice(-6).reverse().map((e) => e.t),
    winners: room.status === "done" ? room.players.filter((p) => p.sets.length === maxSets).map((p) => p.name) : [],
  };
}

module.exports = { SETS, DECKS, deckName, MIN_PLAYERS, MAX_PLAYERS, newCode, createRoom, join, setOption, start, restart, give, view };
