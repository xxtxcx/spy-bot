// Раунд «Чиї це очі?». Фото з сайту (p/*.bin) зашифровані: ключ приходить у посиланні screen.html#k=…
// Додані вручну лежать тільки в цьому браузері (IndexedDB), на сервер не йдуть.
// Eyes.mount(el) · Eyes.show({idx,name,open}|null) · Eyes.setup() · Eyes.count()
(function () {
  'use strict';
  var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  var MAX_SIDE = 2400;  // більша сторона збереженого фото, px
  var RATIO = 3.2;      // ширина смуги очей / висота
  var DUR = 2800;       // «відʼїзд» камери, мс

  var photos = new Map(); // ключ (нормалізоване ім'я) -> запис
  var db = null;

  /* ---------- сховище ---------- */
  function openDb() {
    return new Promise(function (res, rej) {
      var q = indexedDB.open('corp-eyes', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('photos', { keyPath: 'key' }); };
      q.onsuccess = function () { res(q.result); };
      q.onerror = function () { rej(q.error); };
    });
  }
  function tx(mode, fn) {
    if (!db) return Promise.reject(new Error('no db'));
    return new Promise(function (res, rej) {
      var t = db.transaction('photos', mode), q = fn(t.objectStore('photos'));
      t.oncomplete = function () { res(q && q.result); };
      t.onerror = t.onabort = function () { rej(t.error); };
    });
  }
  var ready = Promise.resolve().then(openDb)
    .then(function (d) { db = d; return tx('readonly', function (s) { return s.getAll(); }); })
    .then(function (all) { (all || []).forEach(function (r) { photos.set(r.key, r); }); })
    .catch(function (e) { console.warn('Eyes: сховище браузера недоступне', e); });

  /* ---------- фото з сайту ---------- */
  function siteKey() {
    var m = /[#&]k=([\w-]+)/.exec(location.hash);
    try {
      if (m) localStorage.setItem('corp-eyes-k', m[1]);
      return m ? m[1] : localStorage.getItem('corp-eyes-k');
    } catch (e) { return m && m[1]; }
  }
  function loadSite() {
    var k = siteKey();
    if (!k) return;
    var raw = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); });
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']).then(function (key) {
      var open = function (file) {
        return fetch('p/' + file, { cache: 'no-cache' }).then(function (r) {
          if (!r.ok) throw new Error(file + ' ' + r.status);
          return r.arrayBuffer();
        }).then(function (b) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)); });
      };
      return open('manifest.bin').then(function (buf) {
        var list = JSON.parse(new TextDecoder().decode(buf)), keep = new Set(list.map(function (p) { return norm(p.name); }));
        // фото з сайту, яких у списку вже немає, прибираємо з браузера; додані вручну (sig «розмір:час») не чіпаємо
        photos.forEach(function (r) { if (/^[0-9a-f]{16}$/.test(r.sig) && !keep.has(r.key)) remove(r.key); });
        return Promise.all(list.map(function (p) {
          var id = norm(p.name), old = photos.get(id);
          if (old && old.sig === p.sig) return;
          return open(p.file).then(async function (jpg) {
            var blob = new Blob([jpg], { type: 'image/jpeg' }), img = await loadImg(blob), w = img.naturalWidth, h = img.naturalHeight;
            await save({
              key: id, name: p.name, sig: p.sig, eyes: p.eyes, status: 'auto', blob: blob,
              thumb: await toBlob(shrink(img, w, h, 360)), strip: await stripBlob(img, w, h, p.eyes)
            });
            if (cur && norm(cur.name) === id) render(null);
          });
        }));
      });
    }).then(renderGrid).catch(function (e) { console.warn('Eyes: фото з сайту не завантажились', e); });
  }
  ready.then(loadSite);

  function save(rec) {
    photos.set(rec.key, rec);
    return tx('readwrite', function (s) { s.put(rec); }).catch(function () {
      note('Браузер не зберігає фото: не закривайте й не перезавантажуйте цю вкладку.');
    });
  }
  function remove(key) {
    photos.delete(key);
    return tx('readwrite', function (s) { s.delete(key); }).catch(function () {});
  }
  function wipe() {
    photos.clear();
    return tx('readwrite', function (s) { s.clear(); }).catch(function () {});
  }

  // «Тарас  ШЕВЧЕНКО» == «Шевченко Тарас»; macOS віддає назви файлів у NFD.
  function norm(s) {
    return String(s || '').normalize('NFC').toLocaleLowerCase('uk')
      .replace(/[’‘ʼ`´′]/g, "'").replace(/[\s_.,()\-–—]+/g, ' ')
      .split(' ').filter(function (w) { return w && !/^\d+$/.test(w); }).sort().join(' ');
  }

  /* ---------- зображення ---------- */
  function loadImg(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); res(im); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }
  function shrink(src, w, h, max) {
    var k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  function toBlob(c) {
    return new Promise(function (res, rej) {
      c.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/jpeg', .92);
    });
  }
  // Прямокутник смуги очей у пікселях фото: центр, розмір і нахил лінії очей.
  function cropOf(eyes, w, h) {
    var a = eyes[0], b = eyes[1];
    if (a.x > b.x) { a = eyes[1]; b = eyes[0]; }
    var dx = (b.x - a.x) * w, dy = (b.y - a.y) * h;
    var d = Math.max(8, Math.hypot(dx, dy)), ang = Math.atan2(dy, dx), up = d * .06; // трохи вище зіниць — щоб влізли брови
    return {
      x: (a.x + b.x) / 2 * w + Math.sin(ang) * up,
      y: (a.y + b.y) / 2 * h - Math.cos(ang) * up,
      w: d * 1.9, h: d * 1.9 / RATIO, ang: ang
    };
  }
  function stripBlob(src, w, h, eyes) {
    var c = document.createElement('canvas'); c.width = 480; c.height = 150;
    var g = c.getContext('2d'), r = cropOf(eyes, w, h), s = c.width / r.w;
    g.translate(c.width / 2, c.height / 2); g.rotate(-r.ang); g.scale(s, s); g.translate(-r.x, -r.y);
    g.drawImage(src, 0, 0);
    return toBlob(c);
  }

  /* ---------- автоматичний пошук очей ---------- */
  var detectorP = null;
  function detector() {
    if (!detectorP) {
      var load = import(CDN + '/vision_bundle.mjs').then(function (mp) {
        return mp.FilesetResolver.forVisionTasks(CDN + '/wasm').then(function (files) {
          return mp.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'IMAGE', minDetectionConfidence: .5 });
        });
      });
      var late = new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 20000); });
      detectorP = Promise.race([load, late]).catch(function (e) {
        console.warn('Eyes: визначення очей не завантажилось', e);
        detectorP = null;
        return null;
      });
    }
    return detectorP;
  }
  function facesIn(det, c, ox, oy, W, H) {
    return det.detect(c).detections.filter(function (d) { return d.keypoints && d.keypoints.length >= 2; }).map(function (d) {
      return [0, 1].map(function (i) { return { x: (ox + d.keypoints[i].x * c.width) / W, y: (oy + d.keypoints[i].y * c.height) / H }; });
    });
  }
  function sameFace(a, b, W, H) {
    var mx = function (f) { return (f[0].x + f[1].x) / 2 * W; }, my = function (f) { return (f[0].y + f[1].y) / 2 * H; };
    var span = function (f) { return Math.hypot((f[0].x - f[1].x) * W, (f[0].y - f[1].y) * H); };
    return Math.hypot(mx(a) - mx(b), my(a) - my(b)) < Math.max(span(a), span(b));
  }
  function detectEyes(det, c) {
    var W = c.width, H = c.height, found = facesIn(det, c, 0, 0, W, H);
    if (!found.length) { // дрібне обличчя на великому фото: пробуємо фрагментами
      var t = document.createElement('canvas'); t.width = Math.round(W * .6); t.height = Math.round(H * .6);
      var g = t.getContext('2d');
      for (var iy = 0; iy < 3; iy++) for (var ix = 0; ix < 3; ix++) {
        var ox = Math.round((W - t.width) * ix / 2), oy = Math.round((H - t.height) * iy / 2);
        g.drawImage(c, ox, oy, t.width, t.height, 0, 0, t.width, t.height);
        facesIn(det, t, ox, oy, W, H).forEach(function (f) {
          if (!found.some(function (o) { return sameFace(f, o, W, H); })) found.push(f);
        });
      }
    }
    if (found.length === 1) return { eyes: found[0], status: 'auto' };
    return { eyes: null, status: found.length ? 'multi' : 'none' };
  }

  /* ---------- імпорт ---------- */
  var queue = Promise.resolve();
  function addFiles(files) {
    queue = queue.then(function () { return importAll(files); }).catch(function (e) { console.error(e); note('Не вдалося обробити фото.'); });
  }
  async function importAll(files) {
    await ready;
    var list = files.filter(function (f) {
      return f && !/^\./.test(f.name) && (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(f.name));
    });
    showErrors([]);
    if (!list.length) return note('Зображень не знайдено.');
    note('Завантажую визначення очей…');
    var det = await detector(), errors = [], done = 0;
    for (var i = 0; i < list.length; i++) {
      var f = list[i], base = f.name.replace(/\.[^.]+$/, '').normalize('NFC').trim(), key = norm(base) || base;
      note('Обробляю ' + (i + 1) + ' з ' + list.length + ': ' + base);
      try {
        var img = await loadImg(f), c = shrink(img, img.naturalWidth, img.naturalHeight, MAX_SIDE), old = photos.get(key);
        var rec = {
          key: key, name: base, sig: f.size + ':' + f.lastModified, eyes: null, status: 'off', strip: null,
          blob: await toBlob(c), thumb: await toBlob(shrink(c, c.width, c.height, 360))
        };
        if (old && old.sig === rec.sig && old.eyes) { rec.eyes = old.eyes; rec.status = old.status; } // ручні позначки не губимо
        else if (det) {
          try { var r = detectEyes(det, c); rec.eyes = r.eyes; rec.status = r.status; }
          catch (e) { console.warn('Eyes: ' + base, e); }
        }
        if (rec.eyes) rec.strip = await stripBlob(c, c.width, c.height, rec.eyes);
        await save(rec);
        done++;
        renderGrid();
      } catch (e) {
        console.warn('Eyes: ' + f.name, e);
        errors.push(/\.hei[cf]$/i.test(f.name) || /hei[cf]/i.test(f.type)
          ? f.name + ': цей браузер не відкриває HEIC. Збережіть як JPG (Перегляд → Файл → Експортувати) або відкрийте екран у Safari.'
          : f.name + ': не вдалося відкрити це фото.');
      }
    }
    var manual = Array.from(photos.values()).filter(function (r) { return !r.eyes; }).length;
    note('Додано фото: ' + done + '.' + (det ? '' : ' Автоматика не завантажилась — позначте очі вручну.') +
      (manual ? ' Без позначених очей: ' + manual + ' — натисніть на фото.' : ''));
    showErrors(errors);
    renderGrid();
  }
  function droppedFiles(dt) {
    var entries = Array.from(dt.items || []).map(function (i) { return i.webkitGetAsEntry && i.webkitGetAsEntry(); }).filter(Boolean);
    if (!entries.length) return Promise.resolve(Array.from(dt.files || []));
    var out = [];
    function walk(e) {
      if (e.isFile) return new Promise(function (res) { e.file(function (f) { out.push(f); res(); }, function () { res(); }); });
      var reader = e.createReader();
      return new Promise(function (res) {
        (function next() {
          reader.readEntries(function (batch) {
            if (!batch.length) return res();
            Promise.all(batch.map(walk)).then(next);
          }, function () { res(); });
        })();
      });
    }
    return Promise.all(entries.map(walk)).then(function () { return out; });
  }

  /* ---------- стилі ---------- */
  var CSS = [
    '.eyes-root{position:absolute;inset:0;overflow:hidden;container-type:size;text-transform:none;font-family:var(--font,sans-serif);color:var(--ink,#fff)}',
    '.eyes-root canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.eyes-root canvas.fade{animation:eyesIn .7s ease-out}',
    '@keyframes eyesIn{from{opacity:0;transform:scale(1.03)}}',
    '.eyes-name{position:absolute;left:0;right:0;bottom:0;height:17cqh;display:flex;align-items:center;justify-content:center;white-space:nowrap;font-style:italic;font-weight:200;line-height:1.2;opacity:0;transform:translateY(3cqh)}',
    '.eyes-name span{font-size:11cqh;padding:0 .15em}',
    '.eyes-name.solo{bottom:auto;top:28cqh;height:26cqh}.eyes-name.solo span{font-size:17cqh}',
    '.eyes-name.on{opacity:1;transform:none;transition:opacity .9s,transform .9s}',
    '.eyes-msg{position:absolute;left:18%;right:18%;top:50%;transform:translateY(-50%);display:none;text-align:center;font-style:italic;font-weight:200;font-size:8cqh;padding:4cqh 0;color:var(--muted,#a9a6a3);border-top:1px solid var(--line,#fff);border-bottom:1px solid var(--line,#fff)}',
    '.eyes-msg.on{display:block}',
    '.eyes-msg.low{top:auto;bottom:14cqh;transform:none;font-size:5cqh;padding:2cqh 0;border-bottom:0}',

    '.eyes-setup{position:fixed;inset:0;z-index:1000;display:none;flex-direction:column;gap:12px;padding:20px 24px;background:var(--bg,#2b2928);color:var(--ink,#fff);font:400 15px/1.4 var(--font,sans-serif);text-transform:none;text-align:left;cursor:default}',
    '.eyes-setup.on{display:flex}',
    '.eyes-setup.over{outline:3px dashed var(--accent-hi,#ffd25a);outline-offset:-10px}',
    '.es-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.es-bar h2{font-style:italic;font-weight:200;font-size:30px;line-height:1.1;margin-right:8px}',
    '.es-sp{flex:1}',
    '.eyes-setup button{font:500 14px var(--font,sans-serif);color:var(--ink,#fff);background:var(--card2,rgba(255,255,255,.11));border:1px solid var(--hair,rgba(255,255,255,.18));border-radius:10px;padding:9px 14px;cursor:pointer}',
    '.eyes-setup button:hover{background:rgba(255,255,255,.2)}',
    '.eyes-setup button.pri{background:var(--accent,#d9140e);border-color:transparent}',
    '.eyes-setup button.danger{color:var(--bad,#ff6b6b)}',
    '.es-hint,.es-count{color:var(--muted,#a9a6a3)}',
    '.es-err{list-style:none;color:var(--warn,#ffb12e);max-height:90px;overflow:auto;flex:none}',
    '.es-grid{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));grid-auto-rows:max-content;gap:12px;align-content:start}',
    '.eyes-setup button.es-card{display:flex;flex-direction:column;gap:6px;padding:10px;text-align:left}',
    '.es-card img{display:block;width:100%;object-fit:contain;border-radius:6px}',
    '.es-th{height:130px}.es-st,.es-no{width:100%;aspect-ratio:16/5}',
    '.es-no{display:flex;align-items:center;justify-content:center;border:1px dashed var(--warn,#ffb12e);border-radius:6px;color:var(--warn,#ffb12e)}',
    '.es-card i{font-style:normal;font-size:12px;color:var(--accent-hi,#ffd25a)}.es-card i.warn{color:var(--warn,#ffb12e)}',
    '.es-mark{flex:1;min-height:0;display:none;flex-direction:column;gap:12px}',
    '.eyes-setup.marking .es-mark{display:flex}',
    '.eyes-setup.marking .es-grid,.eyes-setup.marking .es-hint,.eyes-setup.marking .es-err,.eyes-setup.marking .es-note{display:none}',
    '.es-step{color:var(--accent-hi,#ffd25a)}',
    '.es-prev{width:240px;height:75px;border-radius:6px;border:1px solid var(--hair,rgba(255,255,255,.18))}',
    '.es-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;container-type:size}',
    '.es-pic{position:relative;cursor:crosshair;line-height:0}',
    '.es-pic img{display:block;max-width:100cqw;max-height:100cqh;cursor:crosshair}',
    '.es-dot{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border:2px solid #fff;border-radius:50%;background:rgba(165,208,90,.6);box-shadow:0 0 0 1px #000;pointer-events:none}'
  ].join('\n');
  var styled = false;
  function addStyles() {
    if (styled) return;
    styled = true;
    var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  }

  /* ---------- сцена на екрані ---------- */
  var root, cv, ctx, nameEl, msgEl;
  var cur = null, scene = null, progress = 0, token = 0, raf = 0, shownKey = '';

  function mount(container) {
    addStyles();
    root = document.createElement('div'); root.className = 'eyes-root';
    root.innerHTML = '<canvas aria-hidden="true"></canvas><div class="eyes-msg">Фото ще немає</div><div class="eyes-name"><span></span></div>';
    container.appendChild(root);
    cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
    msgEl = root.querySelector('.eyes-msg'); nameEl = root.querySelector('.eyes-name');
    var relayout = function () { draw(); fitName(); };
    if (window.ResizeObserver) new ResizeObserver(relayout).observe(root);
    else window.addEventListener('resize', relayout);
    if (document.fonts) document.fonts.ready.then(fitName);
    if (cur) render(null);
  }

  function show(data) {
    var next = data && data.name ? { idx: data.idx, name: String(data.name), open: !!data.open } : null;
    if (next && cur && next.idx === cur.idx && next.name === cur.name && next.open === cur.open) return;
    if (!next && !cur) return;
    var prev = cur;
    cur = next;
    render(prev);
  }

  function setName(text, solo) {
    nameEl.classList.remove('on');
    nameEl.classList.toggle('solo', !!solo);
    nameEl.firstChild.textContent = text;
    fitName();
  }
  function fitName() {
    if (!nameEl) return;
    var span = nameEl.firstChild;
    span.style.fontSize = '';
    var max = nameEl.clientWidth * .96, w = span.offsetWidth;
    if (max && w > max) span.style.fontSize = (parseFloat(getComputedStyle(span).fontSize) * max / w) + 'px';
  }
  function nameOn() { void nameEl.offsetWidth; nameEl.classList.add('on'); }
  function message(on, low) { msgEl.classList.toggle('on', on); msgEl.classList.toggle('low', !!low); }
  function fadeIn() { cv.classList.remove('fade'); void cv.offsetWidth; cv.classList.add('fade'); }

  // prev — що було до цього: null означає «показати одразу, без анімації».
  async function render(prev) {
    var my = ++token;
    cancelAnimationFrame(raf);
    if (!root) return;
    // відкрите прибираємо одразу, ще до завантаження наступного фото
    if (!cur || !cur.open) { scene = null; draw(); setName('', false); message(false); }
    if (!cur) { shownKey = ''; return; }
    var want = cur;
    await ready;
    if (my !== token) return;
    var rec = photos.get(norm(want.name)), img = null;
    if (rec && (rec.eyes || want.open)) {
      try { img = await loadImg(rec.blob); } catch (e) { console.warn('Eyes:', e); }
      if (my !== token) return;
    }
    var fresh = shownKey !== want.idx + '|' + want.name;
    shownKey = want.idx + '|' + want.name;
    scene = img ? { img: img, crop: rec.eyes ? cropOf(rec.eyes, img.naturalWidth, img.naturalHeight) : null } : null;

    if (!want.open) {
      progress = 0;
      message(!scene);
      draw();
      if (scene && fresh) fadeIn();
      return;
    }
    setName(want.name, !scene);
    message(!scene, true);
    if (scene && scene.crop && prev) { // спершу смуга, потім камера відʼїжджає
      progress = 0;
      draw();
      var start = null;
      var step = function (t) {
        if (my !== token) return;
        if (start === null) start = t + 500;
        var k = Math.max(0, Math.min(1, (t - start) / DUR));
        progress = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        draw();
        if (k < 1) raf = requestAnimationFrame(step); else nameOn();
      };
      raf = requestAnimationFrame(step);
    } else {
      progress = 1;
      draw();
      if (scene && prev) fadeIn();
      nameOn();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // progress: 0 — тільки смуга очей, 1 — повне фото.
  function draw() {
    if (!ctx) return;
    var W = root.clientWidth, H = root.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!W || !H) return;
    var pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!scene) return;

    var img = scene.img, iw = img.naturalWidth, ih = img.naturalHeight, c = scene.crop, e = c ? progress : 1;
    var top = H * .02, nameH = H * .17;
    var s1 = Math.min(W * .96 / iw, (H - nameH - top) / ih);
    var full = { w: iw * s1, h: ih * s1 };
    full.x = (W - full.w) / 2; full.y = top + (H - nameH - top - full.h) / 2;

    var win = full, strip = null;
    if (c) {
      var sw = Math.min(W * .9, H * .62 * RATIO), sh = sw / RATIO;
      strip = { x: (W - sw) / 2, y: (H - sh) / 2, w: sw, h: sh };
      var mix = function (a, b) { return a + (b - a) * e; };
      win = { x: mix(strip.x, full.x), y: mix(strip.y, full.y), w: mix(strip.w, full.w), h: mix(strip.h, full.h) };
    }
    var radius = Math.min(win.w, win.h) * .05;

    ctx.save();
    roundRect(win.x, win.y, win.w, win.h, radius);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    if (c) {
      // очі плавно переїжджають із центру смуги на своє місце у повному фото
      var s0 = strip.w / c.w, s = s0 * Math.pow(s1 / s0, e);
      var qx = W / 2 + (full.x + c.x * s1 - W / 2) * e, qy = H / 2 + (full.y + c.y * s1 - H / 2) * e;
      ctx.translate(qx, qy); ctx.rotate(-c.ang * (1 - e)); ctx.scale(s, s); ctx.translate(-c.x, -c.y);
      ctx.drawImage(img, 0, 0);
    } else {
      ctx.drawImage(img, full.x, full.y, full.w, full.h);
    }
    ctx.restore();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    roundRect(win.x, win.y, win.w, win.h, radius);
    ctx.stroke();
    if (strip && e < 1) { // тонкі білі лінії, як на запрошенні
      var gap = H * .07;
      ctx.globalAlpha = 1 - e;
      ctx.fillStyle = '#fff';
      ctx.fillRect(strip.x, strip.y - gap, strip.w, 2);
      ctx.fillRect(strip.x, strip.y + strip.h + gap, strip.w, 2);
      ctx.globalAlpha = 1;
    }
  }

  function refresh() { if (cur) { shownKey = ''; render(null); } }

  /* ---------- налаштування ---------- */
  var ui = null, urls = [], thumbUrls = [], mark = null, wipeArmed = 0;
  var $ = function (s) { return ui.querySelector(s); };

  function note(t) { if (ui) $('.es-note').textContent = t; else console.info('Eyes:', t); }
  function showErrors(list) {
    if (!ui) return;
    $('.es-err').textContent = '';
    list.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; $('.es-err').appendChild(li); });
  }
  function isOpen() { return !!ui && ui.classList.contains('on'); }

  function build() {
    addStyles();
    ui = document.createElement('div'); ui.className = 'eyes-setup';
    ui.innerHTML =
      '<div class="es-bar"><h2>Фото для раунду «Чиї це очі?»</h2><span class="es-count"></span><span class="es-sp"></span>' +
      '<button data-a="dir">Вибрати теку</button><button data-a="files">Вибрати файли</button>' +
      '<button data-a="wipe" class="danger">Видалити все</button><button data-a="close" class="pri">Готово</button></div>' +
      '<p class="es-hint">Назва файлу = ім’я людини, наприклад «Шевченко Тарас.jpg». Теку чи файли можна перетягнути сюди. Фото лишаються тільки в цьому браузері. Натисніть на фото, щоб позначити очі вручну.</p>' +
      '<p class="es-note"></p><ul class="es-err"></ul><div class="es-grid"></div><div class="es-mark"></div>' +
      '<input type="file" class="es-dir" webkitdirectory multiple hidden><input type="file" class="es-files" accept="image/*,.heic,.heif" multiple hidden>';
    document.body.appendChild(ui);

    ui.addEventListener('click', onClick);
    ['.es-dir', '.es-files'].forEach(function (sel) {
      $(sel).addEventListener('change', function () { var f = Array.from(this.files); this.value = ''; addFiles(f); });
    });
  }

  function onClick(e) {
    var card = e.target.closest('.es-card');
    if (card) return openMark(card.getAttribute('data-k'));
    if (mark && e.target.closest('.es-pic')) return markPoint(e);
    var b = e.target.closest('button[data-a]');
    if (!b) return;
    b.blur();
    var a = b.getAttribute('data-a');
    if (a === 'dir') $('.es-dir').click();
    else if (a === 'files') $('.es-files').click();
    else if (a === 'close') setup();
    else if (a === 'back') closeMark();
    else if (a === 'redo') openMark(mark.key);
    else if (a === 'del') remove(mark.key).then(closeMark);
    else if (a === 'next') nextUnmarked();
    else if (a === 'wipe') {
      // два натискання замість системного вікна підтвердження
      if (Date.now() - wipeArmed > 4000) {
        wipeArmed = Date.now(); b.textContent = 'Точно видалити все?';
        setTimeout(function () { b.textContent = 'Видалити все'; }, 4000);
      } else {
        wipeArmed = 0; b.textContent = 'Видалити все';
        wipe().then(function () { showErrors([]); note('Усі фото видалено з браузера.'); closeMark(); });
      }
    }
  }

  var LABEL = { auto: 'очі визначено', manual: 'позначено вручну', multi: 'кілька облич — позначте очі', none: 'обличчя не знайдено — позначте очі', off: 'позначте очі вручну' };
  function sorted() {
    return Array.from(photos.values()).sort(function (a, b) { return (!!a.eyes - !!b.eyes) || a.name.localeCompare(b.name, 'uk'); });
  }
  function renderCount() {
    var n = photos.size;
    $('.es-count').textContent = n ? 'Готово: ' + count() + ' з ' + n : 'Фото ще не додані';
  }
  function renderGrid() {
    if (!ui) return;
    renderCount();
    thumbUrls.forEach(URL.revokeObjectURL); thumbUrls = [];
    var grid = $('.es-grid'), keep = grid.scrollTop;
    grid.textContent = '';
    var pic = function (blob, cls) {
      var im = document.createElement('img'), u = URL.createObjectURL(blob);
      thumbUrls.push(u); im.src = u; im.className = cls; im.alt = '';
      return im;
    };
    sorted().forEach(function (r) {
      var b = document.createElement('button'); b.className = 'es-card'; b.setAttribute('data-k', r.key);
      b.appendChild(pic(r.thumb, 'es-th'));
      if (r.eyes && r.strip) b.appendChild(pic(r.strip, 'es-st'));
      else { var no = document.createElement('span'); no.className = 'es-no'; no.textContent = 'очі не позначені'; b.appendChild(no); }
      var nm = document.createElement('b'); nm.textContent = r.name; b.appendChild(nm);
      var st = document.createElement('i'); st.textContent = LABEL[r.status] || LABEL.off; if (!r.eyes) st.className = 'warn'; b.appendChild(st);
      grid.appendChild(b);
    });
    grid.scrollTop = keep;
  }

  function dropMarkUrls() { urls.forEach(URL.revokeObjectURL); urls = []; }
  async function openMark(key) {
    var r = photos.get(key);
    if (!r) return;
    dropMarkUrls();
    var m = mark = { key: key, pts: [], img: null };
    ui.classList.add('marking');
    $('.es-mark').innerHTML =
      '<div class="es-bar"><b class="es-who"></b><span class="es-step"></span><canvas class="es-prev" width="480" height="150"></canvas><span class="es-sp"></span>' +
      '<button data-a="redo">Ще раз</button><button data-a="del" class="danger">Видалити фото</button><button data-a="next">Наступне без очей</button><button data-a="back" class="pri">До списку</button></div>' +
      '<div class="es-stage"><div class="es-pic"><img alt="" draggable="false"></div></div>';
    $('.es-who').textContent = r.name;
    $('.es-step').textContent = 'Клікніть ліве око (те, що ліворуч на фото)';
    var u = URL.createObjectURL(r.blob); urls.push(u);
    var im = $('.es-pic img'); im.src = u; m.img = im;
    try { await im.decode(); } catch (e) { /* покажеться, коли завантажиться */ }
    if (mark !== m || !r.eyes) return;
    r.eyes.forEach(dot);
    preview(im, r.eyes);
  }
  function dot(p) {
    var d = document.createElement('span'); d.className = 'es-dot';
    d.style.left = p.x * 100 + '%'; d.style.top = p.y * 100 + '%';
    $('.es-pic').appendChild(d);
  }
  function preview(img, eyes) {
    var c = $('.es-prev'), g = c.getContext('2d'), r = cropOf(eyes, img.naturalWidth, img.naturalHeight), s = c.width / r.w;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate(-r.ang); g.scale(s, s); g.translate(-r.x, -r.y);
    g.drawImage(img, 0, 0);
  }
  async function markPoint(e) {
    var m = mark, img = m.img, box = img.getBoundingClientRect();
    if (!img.naturalWidth || !box.width) return;
    var p = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    if (!m.pts.length || m.pts.length === 2) { // почати спочатку
      m.pts = [];
      ui.querySelectorAll('.es-dot').forEach(function (d) { d.remove(); });
    }
    m.pts.push(p); dot(p);
    if (m.pts.length === 1) { $('.es-step').textContent = 'Тепер праве око'; return; }
    var eyes = m.pts.slice(), r = photos.get(m.key);
    preview(img, eyes);
    var strip = await stripBlob(img, img.naturalWidth, img.naturalHeight, eyes);
    if (!r || !photos.has(m.key)) return;
    await save(Object.assign({}, r, { eyes: eyes, status: 'manual', strip: strip }));
    if (mark === m) $('.es-step').textContent = 'Збережено ✓';
    renderCount();
  }
  function nextUnmarked() {
    var rest = sorted().filter(function (r) { return !r.eyes && r.key !== mark.key; });
    if (rest.length) openMark(rest[0].key); else closeMark();
  }
  function closeMark() {
    mark = null;
    dropMarkUrls();
    ui.classList.remove('marking');
    $('.es-mark').textContent = '';
    renderGrid();
  }

  function setup() {
    if (!ui) build();
    if (isOpen()) {
      if (mark) closeMark();
      ui.classList.remove('on');
      refresh();
      return;
    }
    ui.classList.add('on');
    ready.then(renderGrid);
  }

  // перетягування: без цього браузер відкрив би кинутий файл замість екрана
  window.addEventListener('dragover', function (e) {
    if (!e.dataTransfer || Array.from(e.dataTransfer.types).indexOf('Files') < 0) return;
    e.preventDefault();
    if (isOpen()) ui.classList.add('over');
  });
  window.addEventListener('dragleave', function (e) { if (ui && !e.relatedTarget) ui.classList.remove('over'); });
  window.addEventListener('drop', function (e) {
    if (!e.dataTransfer || Array.from(e.dataTransfer.types).indexOf('Files') < 0) return;
    e.preventDefault();
    if (!isOpen()) return;
    ui.classList.remove('over');
    droppedFiles(e.dataTransfer).then(addFiles);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !isOpen()) return;
    if (mark) closeMark(); else setup();
  });

  function count() {
    var n = 0;
    photos.forEach(function (r) { if (r.eyes) n++; });
    return n;
  }

  window.Eyes = { mount: mount, show: show, setup: setup, count: count };
})();
