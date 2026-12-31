// Гірлянда «Light Party»: два провисаючі дроти з лампочками вгорі екрана. Lights.decorate(container)
(function () {
  var COLORS = ['#ffd25a', '#fff6e9', '#ff4a3d', '#3fc1c9'];
  var CSS = '.lights{position:absolute;left:0;top:0;width:100%;height:12vh;overflow:visible;transition:height .8s,opacity .8s}' +
    '.lights path{fill:none;stroke:rgba(255,246,233,.28);stroke-width:1.5;vector-effect:non-scaling-stroke}' +
    '.bulb{position:absolute;width:1.7vmin;height:2.3vmin;margin-left:-.85vmin;border-radius:50%;background:var(--c);box-shadow:0 0 1.6vmin .5vmin var(--c);animation:twinkle 2.4s ease-in-out infinite alternate}' +
    '.garland{position:absolute;left:0;right:0;top:0;height:12vh;transition:height .8s,opacity .8s}' +
    '.garland .lights{height:100%}' +
    '@keyframes twinkle{from{opacity:.35}to{opacity:1}}';

  function decorate(el) {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.prepend(st);
    var box = document.createElement('div');
    box.className = 'garland';
    var paths = '', bulbs = '';
    [[0, 4, 20], [1, 2, 60]].forEach(function (row) {
      var swags = row[1] + 2, depth = row[2], n = row[0];
      for (var s = 0; s < swags; s++) {
        var x0 = s * 100 / swags, w = 100 / swags;
        paths += '<path d="M' + x0 + ' 0Q' + (x0 + w / 2) + ' ' + depth * 2 + ' ' + (x0 + w) + ' 0"/>';
        for (var k = 1; k < 6; k++) {
          var t = k / 6, i = s * 5 + k + n;
          bulbs += '<i class="bulb" style="left:' + (x0 + w * t) + '%;top:' + (4 * t * (1 - t) * depth) + '%;--c:' + COLORS[i % COLORS.length] + ';animation-delay:' + (-(i * 7 % 24) / 10) + 's"></i>';
        }
      }
    });
    box.innerHTML = '<svg class="lights" viewBox="0 0 100 100" preserveAspectRatio="none">' + paths + '</svg>' + bulbs;
    el.appendChild(box);
  }
  window.Lights = { decorate: decorate };
})();
