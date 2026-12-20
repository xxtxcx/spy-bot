// Стан гри «Станції»: чиста логіка без введення-виведення (зберігання — в api/stations.js).
const DEFAULT_SECS = 300;

function defaultState(admins) {
  return {
    v: 1,
    names: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => "Команда " + n),
    round: 0,
    view: "auto", // auto: станції (а коли час вийшов — «куди далі» або рахунок), move, scores
    timer: { status: "idle", endAt: 0, left: DEFAULT_SECS * 1000, dur: DEFAULT_SECS * 1000 },
    results: {}, // "раунд-станція" -> "A" | "B" | "D"
    adj: [0, 0, 0, 0, 0, 0, 0, 0], // ручні поправки балів
    admins: admins || [],
  };
}

const bad = (m) => { throw new Error(m); };

// Змінює state на місці. now — серверний час, мс.
function apply(state, action, p, now) {
  const t = state.timer;
  switch (action) {
    case "start":
      if (t.status === "idle" || t.status === "pause") {
        t.endAt = now + t.left;
        t.status = "run";
      }
      break;
    case "pause":
      if (t.status === "run") {
        t.left = Math.max(0, t.endAt - now);
        t.status = "pause";
      }
      break;
    case "reset":
      t.status = "idle";
      t.left = t.dur;
      break;
    case "setRound": {
      const r = +p.round;
      if (!(r >= 0 && r <= 3)) bad("Раунд 1–4");
      state.round = r;
      state.view = "auto";
      t.status = "idle";
      t.left = t.dur;
      break;
    }
    case "setView":
      if (!["auto", "move", "scores"].includes(p.view)) bad("Невідомий екран");
      state.view = p.view;
      break;
    case "result": {
      const r = +p.round, s = +p.station;
      if (!(r >= 0 && r <= 3 && s >= 0 && s <= 3)) bad("Невірна станція");
      const k = r + "-" + s;
      if (p.res === null || p.res === "") delete state.results[k];
      else if (["A", "B", "D"].includes(p.res)) state.results[k] = p.res;
      else bad("Невірний результат");
      break;
    }
    case "adj": {
      const i = +p.team, d = +p.delta;
      if (!(i >= 0 && i <= 7) || !Number.isFinite(d) || Math.abs(d) > 100) bad("Невірні бали");
      state.adj[i] = (state.adj[i] || 0) + d;
      break;
    }
    case "names": {
      if (!Array.isArray(p.names) || p.names.length !== 8) bad("Потрібно 8 назв");
      state.names = p.names.map((n, i) => String(n || "").trim().slice(0, 22) || "Команда " + (i + 1));
      break;
    }
    case "dur": {
      const s = Math.round(+p.secs);
      if (!(s >= 30 && s <= 1800)) bad("Від 30 с до 30 хв");
      t.dur = s * 1000;
      if (t.status === "idle") t.left = t.dur;
      break;
    }
    case "resetAll": {
      const admins = state.admins;
      Object.assign(state, defaultState(admins), { v: state.v });
      break;
    }
    default:
      bad("Невідома дія");
  }
  state.v += 1;
  return state;
}

module.exports = { defaultState, apply };
