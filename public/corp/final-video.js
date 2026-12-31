// Відео після фіналу. Лежить зашифрованим у final-video.bin (репозиторій публічний), ключ — той самий, що для фото (#k=…).
// FinalVideo.play() · FinalVideo.stop()
(function () {
  var url = null, loading = null, box = null, wanted = false;
  window.FinalVideo = { play: play, stop: stop };

  var st = document.createElement('style');
  st.textContent = '.fvideo{position:fixed;inset:0;z-index:20;background:#000;display:flex;align-items:center;justify-content:center}' +
    '.fvideo video{width:100%;height:100%;object-fit:contain}' +
    '.fvideo button{position:absolute;bottom:5vh;font:600 3.5vmin var(--font,sans-serif);color:#fff;background:var(--red,#d9140e);border:0;border-radius:2vmin;padding:1.6vmin 3.5vmin;cursor:pointer}';
  document.head.appendChild(st);

  function key() {
    var m = /[#&]k=([\w-]+)/.exec(location.hash);
    try { return m ? m[1] : localStorage.getItem('corp-eyes-k'); } catch (e) { return m && m[1]; }
  }
  // вантажимо наперед, щоб у фіналі запустилося одразу
  function load() {
    var k = key();
    if (url || loading || !k) return loading;
    var raw = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); });
    loading = Promise.all([
      crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']),
      fetch('final-video.bin', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
    ]).then(function (x) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: x[1].slice(0, 12) }, x[0], x[1].slice(12));
    }).then(function (buf) {
      url = URL.createObjectURL(new Blob([buf], { type: 'video/mp4' }));
    }).catch(function (e) { loading = null; console.warn('Відео фіналу не завантажилось', e); });
    return loading;
  }
  load();

  function stop() {
    wanted = false;
    if (!box) return;
    box.querySelector('video').pause();
    box.remove();
    box = null;
  }

  function play() {
    stop();
    wanted = true;
    if (!url) {
      var p = load();
      if (p) p.then(function () { if (wanted && url) play(); });
      return;
    }
    box = document.createElement('div');
    box.className = 'fvideo';
    var v = document.createElement('video');
    v.playsInline = true;
    v.src = url;
    v.onended = stop;
    box.appendChild(v);
    document.body.appendChild(box);
    v.play().catch(function () {
      // без жодного кліку на сторінці браузер дозволяє лише без звуку: запускаємо так і пропонуємо увімкнути
      if (!box) return;
      v.muted = true;
      v.play();
      var b = document.createElement('button');
      b.textContent = '🔊 Увімкнути звук';
      box.appendChild(b);
      box.onclick = function () { v.muted = false; b.remove(); };
    });
  }
})();
