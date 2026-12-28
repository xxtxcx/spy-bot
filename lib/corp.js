// Стан гри «Корпоратив» (Біблійний LinkedIn): чиста логіка без введення-виведення (зберігання — в api/corp.js).
const PROFILES = require("./corp-profiles");

const POINTS = [1000, 700, 400]; // бали залежно від того, скільки підказок відкрито
const EYES_POINTS = 500; // раунд «по очах»
const MAIN = 12; // профілів в основній грі, решта — запас
const VIEWS = ["title", "profile", "eyes", "scores", "final"];
const MIN_TEAMS = 2;
const MAX_TEAMS = 12;

const tableName = (i) => "Стіл " + (i + 1);
// Список людей для раунду «по очах» у git не лежить: api/corp.js підставляє його зі сховища в state.people.
const peopleOf = (state) => state.people || [];

function defaultState(admins) {
  return {
    v: 1,
    view: "title",
    idx: 0, // номер відкритого профілю в PROFILES
    prog: {}, // idx -> { step: 1..3, open: bool }
    awards: {}, // idx -> { номер столу: бали }
    eyes: { idx: null, open: false, done: {} }, // idx — номер у списку людей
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

// Те, що бачить екран (і будь-хто, хто відкриє API): без відповідей і без списку ведучих.
function publicState(state) {
  return {
    v: state.v,
    view: state.view,
    teams: state.teams,
    totals: totals(state),
    card: state.view === "profile" ? card(state) : null,
    eyes: state.view === "eyes" ? eyes(state) : null,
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
    people: peopleOf(state).map((name, i) => ({ name, done: !!state.eyes.done[i] })),
    profiles: PROFILES.map((p, i) => Object.assign({ done: !!(state.prog[i] && state.prog[i].open) }, p)),
  };
}

module.exports = { defaultState, apply, totals, card, publicState, hostState, POINTS, EYES_POINTS, MAIN };
