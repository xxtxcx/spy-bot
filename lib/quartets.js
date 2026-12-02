// Чиста логіка гри «Квартети»: кімната — це простий JSON-обʼєкт.
const SETS = require("./sets");

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 8;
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

function newCode() {
  let s = "";
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

function createRoom(code, name, pid) {
  return { code, status: "lobby", sets: [], players: [{ pid, name: cleanName(name), hand: [], sets: [] }], log: [] };
}

const playerOf = (room, pid) => room.players.find((p) => p.pid === pid);

function join(room, name, pid) {
  if (playerOf(room, pid)) return;
  if (room.status !== "lobby") throw new Error("Гра вже йде");
  if (room.players.length >= MAX_PLAYERS) throw new Error("Кімната повна");
  room.players.push({ pid, name: cleanName(name), hand: [], sets: [] });
}

function addLog(room, text) {
  room.log.push(text);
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
      addLog(room, `🏆 ${player.name} склав квартет «${SETS[s].name}»`);
    }
  }
  if (room.players.reduce((n, p) => n + p.sets.length, 0) === room.sets.length) room.status = "done";
}

function start(room, pid) {
  if (room.players[0].pid !== pid) throw new Error("Почати може тільки той, хто створив кімнату");
  if (room.players.length < MIN_PLAYERS) throw new Error(`Потрібно мінімум ${MIN_PLAYERS} гравці`);
  const setCount = room.players.length <= 4 ? 8 : 12;
  room.sets = shuffle(SETS.map((_, i) => i)).slice(0, setCount);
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
  addLog(room, `${from.name} → ${to.name}: ${SETS[card >> 2].cards[card & 3]}`);
  layQuartets(room, to);
}

// Що бачить конкретний гравець: чужих карток немає, лише їх кількість.
function view(room, pid) {
  const me = room.players.findIndex((p) => p.pid === pid);
  if (me < 0) throw new Error("Тебе немає в цій кімнаті");
  const player = room.players[me];
  const order = (c) => room.sets.indexOf(c >> 2) * 4 + (c & 3);
  const setInfo = (s) => ({ name: SETS[s].name, emoji: SETS[s].emoji });
  const maxSets = Math.max(...room.players.map((p) => p.sets.length));
  return {
    code: room.code,
    status: room.status,
    me,
    host: me === 0,
    players: room.players.map((p, i) => ({ i, name: p.name, count: p.hand.length, sets: p.sets.map(setInfo) })),
    hand: player.hand.slice().sort((a, b) => order(a) - order(b)).map((c) => ({
      id: c,
      name: SETS[c >> 2].cards[c & 3],
      set: SETS[c >> 2].name,
      emoji: SETS[c >> 2].emoji,
      members: SETS[c >> 2].cards,
    })),
    log: room.log.slice(-6).reverse(),
    winners: room.status === "done" ? room.players.filter((p) => p.sets.length === maxSets).map((p) => p.name) : [],
  };
}

module.exports = { SETS, MIN_PLAYERS, MAX_PLAYERS, newCode, createRoom, join, start, restart, give, view };
