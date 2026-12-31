// Стан гри «Корпоратив» (Біблійний LinkedIn): чиста логіка без введення-виведення (зберігання — в api/corp.js).
const PROFILES = require("./corp-profiles");
const CATEGORIES = require("./corp-categories");

const POINTS = [1000, 700, 400]; // бали залежно від того, скільки підказок відкрито
const EYES_POINTS = 500; // раунд «по очах»
const REBUS_COUNT = 10; // картинки public/corp/rebus/1.jpg … 10.jpg
const REBUS_MS = 20000; // відлік лише для ведучого: нічого не блокує
const BID_POINTS = 500; // «вірю — не вірю»: тому, хто встиг перелічити
const BID_MS = 30000;
const BID_GRACE = 3000; // останній дотик ведучого може летіти до сервера
const BID_MAX = 200;
const MAIN = 12; // профілів в основній грі, решта — запас
const VIEWS = ["title", "profile", "eyes", "rebus", "bid", "music", "scores", "final"];
const MIN_TEAMS = 2;
const MAX_TEAMS = 12;

const tableName = (i) => "Стіл " + (i + 1);
// Список людей для раунду «по очах» у git не лежить: api/corp.js підставляє його зі сховища в state.people.
const peopleOf = (state) => state.people || [];

// round — номер раунду, start — стіл, що називає першим, bids — названі числа по черзі
const defaultRebus = () => ({ idx: null, startedAt: null, done: {} });
const defaultBid = () => ({ cat: null, used: {}, round: 0, start: 0, bids: [], doubt: false, startedAt: null, hits: 0, fail: false });

// null — раунд ще триває
function bidResult(b, now) {
  const n = b.bids[b.bids.length - 1];
  if (b.fail) return "lose";
  if (!b.startedAt) return null;
  if (b.hits >= n) return "win";
  return now > b.startedAt + BID_MS + BID_GRACE ? "lose" : null;
}

function applyBid(state, action, p, now) {
  const b = state.bid || (state.bid = defaultBid());
  const tables = state.teams.length;
  const last = b.bids[b.bids.length - 1] || 0;
  if (action !== "bidDraw" && b.cat === null) bad("Спершу витягніть категорію");
  switch (action) {
    case "bidDraw": {
      // нову категорію без жодної ставки просто замінюємо, інакше це наступний раунд
      if (b.cat === null || b.bids.length) b.round += 1;
      let left = CATEGORIES.map((_, i) => i).filter((i) => !b.used[i] && i !== b.cat);
      if (!left.length) { b.used = {}; left = CATEGORIES.map((_, i) => i).filter((i) => i !== b.cat); }
      const i = left[Math.floor(Math.random() * left.length)];
      Object.assign(b, { cat: i, start: (b.round - 1) % tables, bids: [], doubt: false, startedAt: null, hits: 0, fail: false });
      state.view = "bid";
      break;
    }
    case "bidStarter":
      if (b.bids.length) bad("Ставки вже почалися");
      b.start = teamIndex(state, p.team);
      break;
    case "bidSay": {
      const n = +p.n;
      if (b.doubt) bad("Ставки вже закриті");
      if (!(Number.isInteger(n) && n > last && n <= BID_MAX)) bad("Число має бути більшим за попереднє");
      b.bids.push(n);
      b.used[b.cat] = true;
      break;
    }
    case "bidDoubt":
      if (!b.bids.length) bad("Ще ніхто не назвав число");
      b.doubt = true;
      break;
    case "bidBack": // крок назад, якщо ведучий натиснув не те
      if (b.startedAt || b.fail) Object.assign(b, { startedAt: null, hits: 0, fail: false });
      else if (b.doubt) b.doubt = false;
      else b.bids.pop();
      delete state.awards["b" + b.round];
      break;
    case "bidStart":
      if (!b.doubt) bad("Спершу «Не вірю»");
      Object.assign(b, { startedAt: now, hits: 0, fail: false });
      delete state.awards["b" + b.round];
      break;
    case "bidCount": {
      const hits = +p.hits;
      if (!b.startedAt) bad("Таймер ще не запущений");
      if (!(Number.isInteger(hits) && hits >= 0 && hits <= last)) bad("Невірна кількість");
      if (hits > b.hits && (b.fail || now > b.startedAt + BID_MS + BID_GRACE)) bad("Час вийшов");
      b.hits = hits;
      const key = "b" + b.round;
      if (hits >= last) state.awards[key] = { [(b.start + b.bids.length - 1) % tables]: BID_POINTS };
      else delete state.awards[key];
      break;
    }
    case "bidFail":
      if (!b.startedAt || b.hits >= last) bad("Зараз не можна");
      b.fail = true;
      break;
    default:
      bad("Невідома дія");
  }
}

// Поточний раунд «вірю — не вірю» для екрана й пульта.
function bid(state, now) {
  const b = state.bid;
  if (!b || b.cat === null) return null;
  const tables = state.teams.length, said = b.bids.length;
  return {
    round: b.round,
    category: CATEGORIES[b.cat].name,
    n: b.bids[said - 1] || 0,
    said,
    bidder: said ? (b.start + said - 1) % tables : null,
    turn: (b.start + said) % tables, // хто наступний, а після «Не вірю» — хто не повірив
    doubt: b.doubt,
    endsAt: b.startedAt ? b.startedAt + BID_MS : null,
    ms: BID_MS,
    grace: BID_GRACE,
    hits: b.hits,
    result: bidResult(b, now),
    points: BID_POINTS,
  };
}

function defaultState(admins) {
  return {
    v: 1,
    view: "title",
    idx: 0, // номер відкритого профілю в PROFILES
    prog: {}, // idx -> { step: 1..3, open: bool }
    awards: {}, // idx -> { номер столу: бали }
    eyes: { idx: null, open: false, done: {} }, // idx — номер у списку людей
    bid: defaultBid(),
    rebus: defaultRebus(),
    teams: [0, 1, 2, 3, 4, 5].map(tableName),
    adj: [0, 0, 0, 0, 0, 0], // ручні поправки
    admins: admins || [],
  };
}

const bad = (m) => { throw new Error(m); };
const progress = (state, idx) => state.prog[idx] || { step: 1, open: false };

function teamIndex(state, v) {
  const i = +v;
  if (!(Number.isInteger(i) && i >= 0 && i < state.teams.length)) bad("Невідомий стіл");
  return i;
}

// Змінює state на місці.
function apply(state, action, p) {
  if (/^bid/.test(action)) {
    applyBid(state, action, p, Date.now());
    state.v += 1;
    return state;
  }
  const cur = progress(state, state.idx);
  switch (action) {
    case "setView":
      if (!VIEWS.includes(p.view)) bad("Невідомий екран");
      state.view = p.view;
      break;
    case "show": {
      const i = +p.idx;
      if (!(Number.isInteger(i) && i >= 0 && i < PROFILES.length)) bad("Невідомий профіль");
      state.idx = i;
      state.view = "profile";
      break;
    }
    case "hint":
      state.prog[state.idx] = { step: Math.min(POINTS.length, cur.step + 1), open: cur.open };
      break;
    case "unhint":
      state.prog[state.idx] = { step: Math.max(1, cur.step - 1), open: cur.open };
      break;
    case "reveal":
      state.prog[state.idx] = { step: cur.step, open: true };
      break;
    case "hide":
      state.prog[state.idx] = { step: cur.step, open: false };
      break;
    case "award": {
      // повторний дотик знімає бали
      const i = teamIndex(state, p.team);
      const a = state.awards[state.idx] || (state.awards[state.idx] = {});
      if (a[i] !== undefined) delete a[i];
      else a[i] = POINTS[cur.step - 1];
      break;
    }
    case "eyesShow": {
      const i = +p.idx;
      if (!(Number.isInteger(i) && i >= 0 && i < peopleOf(state).length)) bad("Невідома людина");
      state.eyes.idx = i;
      state.eyes.open = false;
      state.view = "eyes";
      break;
    }
    case "eyesReveal":
      if (state.eyes.idx === null) bad("Спершу оберіть людину");
      state.eyes.open = true;
      state.eyes.done[state.eyes.idx] = true;
      break;
    case "eyesHide":
      state.eyes.open = false;
      break;
    case "eyesAward": {
      if (state.eyes.idx === null) bad("Спершу оберіть людину");
      const i = teamIndex(state, p.team), k = "e" + state.eyes.idx;
      const a = state.awards[k] || (state.awards[k] = {});
      if (a[i] !== undefined) delete a[i];
      else a[i] = EYES_POINTS;
      break;
    }
    case "rebusShow": {
      const i = +p.idx;
      if (!(Number.isInteger(i) && i >= 0 && i < REBUS_COUNT)) bad("Невідомий ребус");
      const r = state.rebus || (state.rebus = defaultRebus());
      Object.assign(r, { idx: i, startedAt: Date.now() });
      r.done[i] = true;
      state.view = "rebus";
      break;
    }
    case "rebusTimer":
      if (!state.rebus || state.rebus.idx === null) bad("Спершу покажіть ребус");
      state.rebus.startedAt = Date.now();
      break;
    case "rebusAward": {
      if (!state.rebus || state.rebus.idx === null) bad("Спершу покажіть ребус");
      const i = teamIndex(state, p.team), k = "p" + state.rebus.idx;
      const a = state.awards[k] || (state.awards[k] = {});
      if (a[i] !== undefined) delete a[i];
      else a[i] = EYES_POINTS;
      break;
    }
    case "music": { // «Музичний батл»: бали ведучий додає сам
      const i = teamIndex(state, p.team), d = +p.delta;
      if (!Number.isFinite(d) || Math.abs(d) > 10000) bad("Невірні бали");
      const a = state.awards.music || (state.awards.music = {});
      a[i] = Math.max(0, (a[i] || 0) + d);
      break;
    }
    case "adj": {
      const i = teamIndex(state, p.team), d = +p.delta;
      if (!Number.isFinite(d) || Math.abs(d) > 10000) bad("Невірні бали");
      state.adj[i] += d;
      break;
    }
    case "names":
      if (!Array.isArray(p.names) || p.names.length !== state.teams.length) bad("Не та кількість назв");
      state.teams = p.names.map((n, i) => String(n || "").trim().slice(0, 22) || tableName(i));
      break;
    case "count": {
      const n = +p.n;
      if (!(Number.isInteger(n) && n >= MIN_TEAMS && n <= MAX_TEAMS)) bad(`Столів від ${MIN_TEAMS} до ${MAX_TEAMS}`);
      while (state.teams.length < n) { state.adj.push(0); state.teams.push(tableName(state.teams.length)); }
      state.teams.length = n;
      state.adj.length = n;
      for (const a of Object.values(state.awards)) for (const k of Object.keys(a)) if (+k >= n) delete a[k];
      break;
    }
    case "resetAll":
      Object.assign(state, defaultState(state.admins), { v: state.v });
      break;
    default:
      bad("Невідома дія");
  }
  state.v += 1;
  return state;
}

function totals(state) {
  return state.teams.map((_, i) => Object.values(state.awards).reduce((sum, a) => sum + (a[i] || 0), state.adj[i] || 0));
}

// Картка поточного профілю: тільки те, що вже можна показати залу.
function card(state) {
  const p = PROFILES[state.idx];
  const { step, open } = progress(state, state.idx);
  const reserve = state.idx >= MAIN;
  return {
    num: state.idx + 1,
    total: reserve ? PROFILES.length : MAIN,
    reserve,
    step,
    points: POINTS[step - 1],
    open,
    hints: p.hints.slice(0, open ? POINTS.length : step),
    answer: open ? { name: p.name, headline: p.headline, ref: p.ref, img: "avatars/" + String(state.idx).padStart(2, "0") + ".jpg" } : null,
    awarded: state.awards[state.idx] || {},
  };
}

// Поточне фото раунду «по очах». Ім'я потрібне екрану, щоб знайти знімок; показує його лише після відкриття.
function eyes(state) {
  const { idx, open } = state.eyes;
  if (idx === null) return null;
  return { idx, name: peopleOf(state)[idx] || "", open, points: EYES_POINTS, awarded: state.awards["e" + idx] || {} };
}

// Поточний біблійний ребус.
function rebus(state) {
  const r = state.rebus;
  if (!r || r.idx === null) return null;
  return { idx: r.idx, total: REBUS_COUNT, endsAt: r.startedAt + REBUS_MS, ms: REBUS_MS, points: EYES_POINTS, awarded: state.awards["p" + r.idx] || {} };
}

// Те, що бачить екран (і будь-хто, хто відкриє API): без відповідей і без списку ведучих.
function publicState(state) {
  return {
    v: state.v,
    view: state.view,
    teams: state.teams,
    totals: totals(state),
    card: state.view === "profile" ? card(state) : null,
    eyes: state.view === "eyes" ? eyes(state) : null,
    bid: state.view === "bid" ? bid(state, Date.now()) : null,
    rebus: state.view === "rebus" ? rebus(state) : null,
    music: state.view === "music" ? state.awards.music || {} : null,
  };
}

// Додаткові дані для пульта ведучого.
function hostState(state) {
  return {
    idx: state.idx,
    main: MAIN,
    points: POINTS,
    card: card(state),
    eyes: eyes(state),
    music: state.awards.music || {},
    rebus: rebus(state),
    rebusTotal: REBUS_COUNT,
    rebusDone: (state.rebus && state.rebus.done) || {},
    bid: bid(state, Date.now()),
    bidNote: state.bid && state.bid.cat !== null ? CATEGORIES[state.bid.cat].note || "" : "",
    people: peopleOf(state).map((name, i) => ({ name, done: !!state.eyes.done[i] })),
    profiles: PROFILES.map((p, i) => Object.assign({ done: !!(state.prog[i] && state.prog[i].open) }, p)),
  };
}

module.exports = { defaultState, apply, totals, card, publicState, hostState, POINTS, EYES_POINTS, MAIN };
