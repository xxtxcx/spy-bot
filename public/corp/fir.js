// Гілки ялинки, як на запрошенні: малюються кодом, тому чіткі на будь-якому екрані.
// Fir.decorate(container) додає чотири гілки по кутах; стилі .fir можна перевизначити на сторінці.
(function () {
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  var SHADES = [['#0e1b04', '#172a07'], ['#1f3909', '#294a0c', '#34590f'], ['#3f6c14', '#4f8019', '#629622', '#7dae30']];

  // одна «йоржикова» гілочка: стебло і густа хвоя в три шари від темного до світлого
  function twig(ctx, R, x, y, ang, len, w) {
    var pts = [], px = x, py = y, a = ang, bend = (R() - .5) * .012, n = Math.round(len / 4);
    for (var i = 0; i <= n; i++) { pts.push([px, py, a]); px += Math.cos(a) * 4; py += Math.sin(a) * 4; a += bend; }
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#33300f'; ctx.lineWidth = w * .16;
    ctx.beginPath(); pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); }); ctx.stroke();
    SHADES.forEach(function (shade, pass) {
      pts.forEach(function (p, i) {
        var t = i / pts.length;
        for (var k = 0; k < (pass === 2 ? 3 : 8); k++) {
          var side = R() < .5 ? -1 : 1, na = p[2] + side * (.25 + R() * 1.05), l = w * (.5 + R() * .55) * (1 - t * .3);
          var ox = p[0] + (R() - .5) * 5, oy = p[1] + (R() - .5) * 5;
          ctx.strokeStyle = shade[Math.floor(R() * shade.length)];
          ctx.lineWidth = 2.2 + R() * 2.2;
          ctx.beginPath(); ctx.moveTo(ox, oy);
          ctx.quadraticCurveTo(ox + Math.cos(na) * l * .6, oy + Math.sin(na) * l * .6, ox + Math.cos(na - side * .22) * l, oy + Math.sin(na - side * .22) * l);
          ctx.stroke();
        }
      });
    });
  }
  // велика гілка: бічні гілочки, поверх них центральна
  function branch(ctx, R, x, y, deg, len) {
    var ang = deg * Math.PI / 180;
    for (var d = .06, side = 1; d < .84; d += .085, side = -side) {
      var bx = x + Math.cos(ang) * len * d, by = y + Math.sin(ang) * len * d;
      twig(ctx, R, bx, by, ang + side * (.6 + R() * .35), len * (.46 - d * .26) * (.8 + R() * .4), 36);
    }
    twig(ctx, R, x, y, ang, len, 40);
  }
  var SPEC = {
    tr: { seed: 7, b: [[640, 30, 162, 450], [520, -30, 104, 250], [640, 210, 188, 220]] },
    br: { seed: 23, b: [[640, 540, 196, 430], [560, 640, 248, 270]] },
    tl: { seed: 41, b: [[-30, 10, 24, 300]] },
    left: { seed: 59, b: [[-60, 300, -8, 250], [-50, 340, 42, 180]] },
  };
  function make(name) {
    var s = SPEC[name], c = document.createElement('canvas'), R = rng(s.seed);
    c.width = c.height = 600; c.className = 'fir ' + name; c.setAttribute('aria-hidden', 'true');
    var ctx = c.getContext('2d');
    s.b.forEach(function (b) { branch(ctx, R, b[0], b[1], b[2], b[3]); });
    return c;
  }
  var CSS = '.fir{position:absolute;pointer-events:none;width:58vmin;height:58vmin;z-index:0}' +
    '.fir.tr{top:0;right:0}.fir.br{right:0;bottom:0;filter:blur(1.1vmin)}' +
    '.fir.tl{left:0;top:0;width:32vmin;height:32vmin;filter:blur(1.4vmin);opacity:.85}' +
    '.fir.left{left:0;top:34%;width:30vmin;height:30vmin;filter:blur(.8vmin)}';
  function decorate(el, names) {
    var st = document.createElement('style'); st.textContent = CSS; document.head.prepend(st);
    (names || ['tr', 'br', 'tl', 'left']).forEach(function (n) { el.appendChild(make(n)); });
  }
  window.Fir = { make: make, decorate: decorate };
})();
