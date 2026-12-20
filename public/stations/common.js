// Спільні дані гри «Станції»: розклад, кольори, іконки, підрахунок балів.
// Підключається і на екрані, і в міні-апці, і (через require) у тестах.
(function () {
  var ST = [
    { n: 'Сніжки', ic: '<path d="M32 6V58M9.5 19L54.5 45M9.5 45L54.5 19M25 11l7 6 7-6M25 53l7-6 7 6M10 29l9 1-3-9M54 35l-9-1 3 9M10 35l9-1-3 9M54 29l-9 1 3-9"/>' },
    { n: 'Геогесер', ic: '<circle cx="32" cy="32" r="24"/><ellipse cx="32" cy="32" rx="10" ry="24"/><path d="M8 32H56M12 20Q32 26 52 20M12 44Q32 38 52 44"/>' },
    { n: 'Довжина', ic: '<rect x="5" y="21" width="54" height="22" rx="3" transform="rotate(-20 32 32)"/><path transform="rotate(-20 32 32)" d="M15 21v8M25 21v12M35 21v8M45 21v12"/>' },
    { n: '94%', ic: '<circle cx="19" cy="19" r="8"/><circle cx="45" cy="45" r="8"/><path d="M50 12L14 52"/>' }
  ];
  // S[раунд][станція] = [командаA, командаB]. Кожна команда на кожній станції по разу, суперники різні.
  var S = [
    [[1, 5], [2, 6], [3, 7], [4, 8]],
    [[2, 8], [1, 7], [4, 6], [3, 5]],
    [[3, 6], [4, 5], [1, 8], [2, 7]],
    [[4, 7], [3, 8], [2, 5], [1, 6]]
  ];
  var COL = ['#ff5d73', '#ffb12e', '#3ddc97', '#36c5f0', '#b583ff', '#ff7ad9', '#e6ee4a', '#f2f2f2'];
  var WIN = 3, DRAW = 1;

  function stationOf(team, r) {
    for (var s = 0; s < 4; s++) if (S[r][s][0] === team || S[r][s][1] === team) return s;
    return -1;
  }
  // Бали з матчів: results["раунд-станція"] = "A" | "B" | "D".
  function matchPoints(results) {
    var t = [0, 0, 0, 0, 0, 0, 0, 0];
    for (var r = 0; r < 4; r++) for (var s = 0; s < 4; s++) {
      var x = results && results[r + '-' + s], p = S[r][s];
      if (x === 'A') t[p[0] - 1] += WIN;
      else if (x === 'B') t[p[1] - 1] += WIN;
      else if (x === 'D') { t[p[0] - 1] += DRAW; t[p[1] - 1] += DRAW; }
    }
    return t;
  }
  function totals(results, adj) {
    var t = matchPoints(results);
    return t.map(function (v, i) { return v + ((adj && adj[i]) || 0); });
  }
  function remaining(timer, now) {
    if (timer.status === 'run') return Math.max(0, timer.endAt - now);
    return timer.left;
  }
  var API = { ST: ST, S: S, COL: COL, WIN: WIN, DRAW: DRAW, stationOf: stationOf, matchPoints: matchPoints, totals: totals, remaining: remaining };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.SC = API;
})();
