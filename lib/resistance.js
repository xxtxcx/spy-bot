// Чиста логіка гри «Опір» (The Resistance, 3-тє видання): кімната — це простий JSON-обʼєкт.
// Базові правила + жетон Інквізитора з коробки.

const MIN_PLAYERS = 5;
const MAX_PLAYERS = 10;
const MAX_REJECTS = 5;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

const SPIES = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };
const TEAMS = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};
// 4-та місія при 7+ гравцях провалюється лише від двох карт «провал».
const failsNeeded = (n, round) => (n >= 7 && round === 3 ? 2 : 1);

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
const player = (name, pid, photo) => ({ pid, name: cleanName(name), photo: cleanPhoto(photo) });

function newCode() {
  let s = "";
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

function createRoom(code, name, pid, photo) {
  return { code, ver: 1, gid: 0, hostPid: pid, status: "lobby", options: { inquisitor: false }, players: [player(name, pid, photo)] };
}

const indexOf = (room, pid) => room.players.findIndex((p) => p.pid === pid);

function mustBeMember(room, pid) {
  const i = indexOf(room, pid);
  if (i < 0) throw new Error("Тебе немає в цій кімнаті");
  return i;
}

function mustBeHost(room, pid) {
  if (room.hostPid !== pid) throw new Error("Тільки той, хто створив кімнату");
}

function mustBeLobby(room) {
  if (room.status !== "lobby") throw new Error("Гра вже йде");
}

function join(room, name, pid, photo) {
  if (indexOf(room, pid) >= 0) return; // повернення після перезавантаження
  mustBeLobby(room);
  if (room.players.length >= MAX_PLAYERS) throw new Error(`Уже ${MAX_PLAYERS} гравців — більше гра не дозволяє`);
  room.players.push(player(name, pid, photo));
}

function leave(room, pid) {
  const i = mustBeMember(room, pid);
  if (room.status !== "lobby") return; // під час гри місце зберігається
  room.players.splice(i, 1);
  if (room.hostPid === pid && room.players.length) room.hostPid = room.players[0].pid;
}

function kick(room, pid, target) {
  mustBeHost(room, pid);
  mustBeLobby(room);
  const p = room.players[target];
  if (!p || p.pid === pid) throw new Error("Невірний гравець");
  room.players.splice(target, 1);
}

// Порядок у списку = порядок за столом (за годинниковою стрілкою).
function move(room, pid, target) {
  mustBeHost(room, pid);
  mustBeLobby(room);
  const n = room.players.length;
  if (!room.players[target]) throw new Error("Невірний гравець");
  const prev = (target - 1 + n) % n;
  [room.players[prev], room.players[target]] = [room.players[target], room.players[prev]];
}

function setOption(room, pid, inquisitor) {
  mustBeHost(room, pid);
  mustBeLobby(room);
  room.options = { inquisitor: !!inquisitor };
}

function start(room, pid) {
  mustBeHost(room, pid);
  mustBeLobby(room);
  const n = room.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`Потрібно від ${MIN_PLAYERS} до ${MAX_PLAYERS} гравців`);
  const roles = shuffle(Array.from({ length: n }, (_, i) => i < SPIES[n]));
  const leader = Math.floor(Math.random() * n);
  Object.assign(room, {
    gid: room.gid + 1,
    status: "playing",
    phase: "roles",
    spy: roles,
    ready: [],
    round: 0,
    turn: 0, // номер пропозиції команди: відсікає запізнілі голоси
    leader,
    team: [],
    votes: {},
    cards: {},
    rejects: 0,
    results: [],
    lastVote: null,
    lastMission: null,
    lastInspect: null,
    // Інквізитор спочатку — гравець праворуч від лідера.
    inq: room.options.inquisitor ? { holder: (leader - 1 + n) % n, used: [], known: {} } : null,
    winner: null,
    reason: null,
    revealed: false,
  });
}

function restart(room, pid) {
  mustBeHost(room, pid);
  room.status = "lobby";
  ["phase", "spy", "ready", "team", "votes", "cards", "results", "lastVote", "lastMission", "lastInspect", "inq", "winner", "reason", "revealed"]
    .forEach((k) => delete room[k]);
}

function mustBePhase(room, phase, turn) {
  if (room.status !== "playing" || room.phase !== phase) throw new Error("Зараз ця дія неможлива");
  if (turn !== undefined && turn !== room.turn) throw new Error("Це вже минулий хід");
}

function ready(room, pid) {
  const i = mustBeMember(room, pid);
  if (room.status !== "playing" || room.phase !== "roles") return;
  if (!room.ready.includes(i)) room.ready.push(i);
  if (room.ready.length === room.players.length) room.phase = "team";
}

const teamSize = (room) => TEAMS[room.players.length][room.round];

function pick(room, pid, team, turn) {
  mustBePhase(room, "team", turn);
  if (mustBeMember(room, pid) !== room.leader) throw new Error("Команду обирає лідер");
  if (!Array.isArray(team)) throw new Error("Невірна команда");
  const list = [...new Set(team)];
  if (list.length > teamSize(room) || list.some((i) => !room.players[i])) throw new Error("Невірна команда");
  room.team = list;
}

function propose(room, pid, turn) {
  mustBePhase(room, "team", turn);
  if (mustBeMember(room, pid) !== room.leader) throw new Error("Команду пропонує лідер");
  if (room.team.length !== teamSize(room)) throw new Error(`У команді має бути ${teamSize(room)}`);
  room.votes = {};
  room.lastVote = null;
  room.phase = "vote";
}

const nextLeader = (room) => {
  room.leader = (room.leader + 1) % room.players.length;
  room.team = [];
  room.turn++;
  room.phase = "team";
};

function finish(room, winner, reason) {
  room.status = "done";
  room.phase = "done";
  room.winner = winner;
  room.reason = reason;
}

function vote(room, pid, yes, turn) {
  mustBePhase(room, "vote", turn);
  room.votes[mustBeMember(room, pid)] = !!yes;
  const n = room.players.length;
  if (Object.keys(room.votes).length < n) return;
  const all = room.players.map((_, i) => room.votes[i]);
  const approved = all.filter(Boolean).length * 2 > n; // нічия — відмова
  room.lastVote = { votes: all, approved, leader: room.leader, team: room.team.slice(), turn: room.turn };
  room.votes = {};
  if (approved) {
    room.cards = {};
    room.phase = "mission";
    return;
  }
  room.rejects++;
  if (room.rejects >= MAX_REJECTS) return finish(room, "spies", "votes");
  nextLeader(room);
}

function nextRound(room) {
  room.round++;
  room.rejects = 0;
  nextLeader(room);
}

function play(room, pid, fail, turn) {
  mustBePhase(room, "mission", turn);
  const i = mustBeMember(room, pid);
  if (!room.team.includes(i)) throw new Error("Ти не в команді");
  if (i in room.cards) throw new Error("Карту вже зіграно");
  if (fail && !room.spy[i]) throw new Error("Опір може зіграти тільки успіх");
  room.cards[i] = !!fail;
  if (Object.keys(room.cards).length < room.team.length) return;

  // Хто яку карту зіграв, далі не зберігається.
  const cards = shuffle(Object.values(room.cards));
  room.cards = {};
  const fails = cards.filter(Boolean).length;
  const need = failsNeeded(room.players.length, room.round);
  const failed = fails >= need;
  room.results.push({ failed, fails, need });
  room.lastMission = { round: room.round, cards, fails, need, failed };

  const lost = room.results.filter((r) => r.failed).length;
  if (lost >= 3) return finish(room, "spies", "missions");
  if (room.results.length - lost >= 3) return finish(room, "resistance", "missions");
  // Інквізиція — одразу після 2-ї, 3-ї та 4-ї місій.
  if (room.inq && room.round >= 1 && room.round <= 3 && inspectable(room).length) {
    room.phase = "inquisition";
    return;
  }
  nextRound(room);
}

// Кого може перевірити Інквізитор: не себе і не тих, хто вже був Інквізитором.
const inspectable = (room) => room.players.map((_, i) => i).filter((i) => i !== room.inq.holder && !room.inq.used.includes(i));

function inspect(room, pid, target) {
  mustBePhase(room, "inquisition");
  const i = mustBeMember(room, pid);
  if (i !== room.inq.holder) throw new Error("Жетон Інквізитора не в тебе");
  if (!inspectable(room).includes(target)) throw new Error("Цього гравця перевірити не можна");
  (room.inq.known[i] = room.inq.known[i] || []).push({ i: target, spy: room.spy[target] });
  room.inq.used.push(i);
  room.inq.holder = target;
  room.lastInspect = { by: i, target, round: room.round };
  nextRound(room);
}

function reveal(room, pid) {
  mustBeHost(room, pid);
  if (room.status !== "done") throw new Error("Гра ще йде");
  room.revealed = true;
}

// Що бачить конкретний гравець: чужих ролей, голосів до відкриття та авторів карт тут немає.
function view(room, pid) {
  const me = mustBeMember(room, pid);
  const n = room.players.length;
  const base = {
    code: room.code,
    ver: room.ver,
    gid: room.gid,
    status: room.status,
    me,
    host: room.hostPid === pid,
    inquisitorOn: room.options.inquisitor,
    players: room.players.map((p, i) => ({ i, name: p.name, photo: p.photo, host: p.pid === room.hostPid })),
    spyCount: SPIES[n] || 0,
  };
  if (room.status === "lobby") return base;

  const spy = room.spy[me];
  const showAll = room.revealed === true;
  return {
    ...base,
    phase: room.phase,
    round: room.round,
    turn: room.turn,
    leader: room.leader,
    team: room.team,
    rejects: room.rejects,
    missions: TEAMS[n].map((size, r) => ({ size, need: failsNeeded(n, r), result: room.results[r] || null })),
    role: {
      spy,
      spies: spy ? room.spy.map((s, i) => (s ? i : -1)).filter((i) => i >= 0 && i !== me) : [],
      known: (room.inq && room.inq.known[me]) || [],
    },
    ready: room.ready,
    voted: room.phase === "vote" ? Object.keys(room.votes).map(Number) : [],
    myVote: room.phase === "vote" && me in room.votes ? room.votes[me] : null,
    played: room.phase === "mission" ? Object.keys(room.cards).map(Number) : [],
    myPlayed: room.phase === "mission" && me in room.cards,
    lastVote: room.lastVote,
    lastMission: room.lastMission,
    lastInspect: room.lastInspect,
    inq: room.inq ? { holder: room.inq.holder, targets: room.phase === "inquisition" ? inspectable(room) : [] } : null,
    winner: room.winner,
    reason: room.reason,
    revealed: showAll,
    spies: showAll ? room.spy.map((s, i) => (s ? i : -1)).filter((i) => i >= 0) : [],
  };
}

module.exports = {
  MIN_PLAYERS, MAX_PLAYERS, SPIES, TEAMS, failsNeeded,
  newCode, createRoom, join, leave, kick, move, setOption, start, restart, ready, pick, propose, vote, play, inspect, reveal, view,
};
