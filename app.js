(function () {
  try {
    var canvas = document.getElementById('sky');
    if (!canvas) throw new Error('canvas missing');
    var ctx = canvas.getContext('2d');
    var cam = document.getElementById('cam');
    var w = 0, h = 0, scale = 1.2, ox = 0, oy = 0;
    var useSensors = false, arMode = false, nightVision = false, showLabels = true;
    var deviceAz = 180, devicePitch = 40;
    var lat = 35.7, lon = 51.4;
    var lastPinch = 0, touches = {}, stream = null;

    function resize() {
      var dpr = window.devicePixelRatio || 1;
      w = canvas.width = Math.floor(window.innerWidth * dpr);
      h = canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      draw();
    }

    function mapPos(ra, dec, time) {
      if (useSensors || arMode) {
        var horiz = Astro.eqToHoriz(ra, dec, lat, lon, time);
        if (horiz.alt < -8) return null;
        return Astro.project(horiz, deviceAz, devicePitch, w, h, arMode ? 60 : 75);
      }
      return {
        x: (ra / 360) * w * scale + ox + w * 0.05,
        y: ((90 - dec) / 180) * h * scale + oy + h * 0.08
      };
    }

    function draw() {
      var time = Date.now();
      var dpr = window.devicePixelRatio || 1;
      if (arMode) {
        ctx.clearRect(0, 0, w, h);
      } else {
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#000010');
        g.addColorStop(1, '#050518');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        for (var i = 0; i < 160; i++) {
          var rx = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
          var ry = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
          var a = 0.2 + rx * 0.5;
          ctx.fillStyle = nightVision ? ('rgba(255,120,120,' + a + ')') : ('rgba(255,255,255,' + a + ')');
          ctx.beginPath();
          ctx.arc(rx * w, ry * h, 0.6 + ry * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (typeof SkyData === 'undefined' || typeof Astro === 'undefined') {
        ctx.fillStyle = '#ff5555';
        ctx.font = (14 * dpr) + 'px sans-serif';
        ctx.fillText('خطا: فایل‌های js لود نشدند', 40, h / 2);
        return;
      }

      SkyData.stars.forEach(function (s) {
        var p = mapPos(s.ra, s.dec, time);
        if (!p) return;
        var r = Math.max(1.5, (4 - s.mag) * (useSensors || arMode ? 1 : Math.min(scale, 2)));
        var col = nightVision ? '#ff6666' : s.color;
        ctx.beginPath();
        ctx.fillStyle = col.length === 7 ? col + '55' : col;
        ctx.globalAlpha = 0.35;
        ctx.arc(p.x, p.y, r * 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.fillStyle = col;
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        if (showLabels && s.mag < 0.5) {
          ctx.fillStyle = nightVision ? '#ffcccc' : '#dddddd';
          ctx.font = (11 * dpr) + 'px sans-serif';
          ctx.fillText(s.name, p.x + 10, p.y - 4);
        }
      });

      Astro.planets(time).forEach(function (pl) {
        var p = mapPos(pl.ra, pl.dec, time);
        if (!p) return;
        var col = nightVision ? '#ff9999' : pl.color;
        ctx.beginPath();
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.4;
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
        if (showLabels) {
          ctx.fillStyle = col;
          ctx.font = (11 * dpr) + 'px sans-serif';
          ctx.fillText(pl.name, p.x + 12, p.y + 4);
        }
      });

      var moon = Astro.moon(time);
      var mp = mapPos(moon.ra, moon.dec, time);
      if (mp) {
        var mcol = nightVision ? '#ffbbbb' : '#f5f5f5';
        ctx.beginPath();
        ctx.fillStyle = mcol;
        ctx.globalAlpha = 0.35;
        ctx.arc(mp.x, mp.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(mp.x, mp.y, 9, 0, Math.PI * 2);
        ctx.fill();
        if (showLabels) {
          ctx.fillStyle = mcol;
          ctx.font = (12 * dpr) + 'px sans-serif';
          ctx.fillText('Moon', mp.x + 14, mp.y + 4);
        }
      }

      var hud = document.getElementById('hud');
      if (hud) {
        if (arMode) hud.textContent = 'حالت AR · جهت گوشی: ' + Math.round(deviceAz) + '°';
        else if (useSensors) hud.textContent = 'حالت جهت · ' + Math.round(deviceAz) + '° / ' + Math.round(devicePitch) + '°';
        else hud.textContent = 'آسمان شب — دو انگشت زوم · لمس برای جزئیات';
      }
    }

    window.addEventListener('deviceorientation', function (e) {
      if (!useSensors && !arMode) return;
      var az = e.alpha != null ? e.alpha : e.webkitCompassHeading;
      if (az != null) deviceAz = (360 - az) % 360;
      if (e.beta != null) devicePitch = Math.min(170, Math.max(0, e.beta));
      draw();
    }, true);

    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        touches[t.identifier] = { x: t.clientX, y: t.clientY };
      }
      if (e.touches.length === 1) {
        var dpr = window.devicePixelRatio || 1;
        pick(e.touches[0].clientX * dpr, e.touches[0].clientY * dpr);
      }
    }, { passive: false });

    canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
      if (useSensors || arMode) return;
      var dpr = window.devicePixelRatio || 1;
      if (e.touches.length === 2) {
        var a = e.touches[0], b = e.touches[1];
        var dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (lastPinch) scale = Math.min(5, Math.max(0.4, scale * (dist / lastPinch)));
        lastPinch = dist;
        draw();
      } else if (e.touches.length === 1 && touches[e.touches[0].identifier]) {
        var t = e.touches[0], prev = touches[t.identifier];
        ox += (t.clientX - prev.x) * dpr;
        oy += (t.clientY - prev.y) * dpr;
        touches[t.identifier] = { x: t.clientX, y: t.clientY };
        draw();
      }
    }, { passive: false });

    canvas.addEventListener('touchend', function (e) {
      lastPinch = 0;
      for (var i = 0; i < e.changedTouches.length; i++) delete touches[e.changedTouches[i].identifier];
    });

    // mouse for desktop test
    canvas.addEventListener('click', function (e) {
      var dpr = window.devicePixelRatio || 1;
      var r = canvas.getBoundingClientRect();
      pick((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr);
    });

    function pick(x, y) {
      var time = Date.now(), best = null, bestD = 60 * (window.devicePixelRatio || 1);
      SkyData.stars.forEach(function (s) {
        var p = mapPos(s.ra, s.dec, time);
        if (!p) return;
        var d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = { t: 'star', o: s }; }
      });
      Astro.planets(time).forEach(function (pl) {
        var p = mapPos(pl.ra, pl.dec, time);
        if (!p) return;
        var d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = { t: 'planet', o: pl }; }
      });
      var moon = Astro.moon(time), mp = mapPos(moon.ra, moon.dec, time);
      if (mp && Math.hypot(mp.x - x, mp.y - y) < bestD) best = { t: 'moon', o: moon };
      if (best) openSheet(best);
    }

    function openSheet(item) {
      document.getElementById('sheet').classList.remove('hidden');
      document.getElementById('sheet-title').textContent = item.o.name;
      var body = document.getElementById('sheet-body');
      if (item.t === 'star') {
        body.innerHTML = '<p style="color:#4fc3f7">' + (item.o.nameFa || '') + '</p><p class="meta">mag ' + item.o.mag + ' · RA ' + item.o.ra.toFixed(1) + '° Dec ' + item.o.dec.toFixed(1) + '°</p>';
      } else if (item.t === 'planet') {
        body.innerHTML = '<p style="color:#4fc3f7">' + (item.o.nameFa || '') + '</p><p class="meta">RA ' + item.o.ra.toFixed(1) + '° · Dec ' + item.o.dec.toFixed(1) + '°</p>';
      } else {
        body.innerHTML = '<p style="color:#4fc3f7">ماه</p><p class="meta">روشنی ' + Math.round(item.o.illum * 100) + '% · فاصله ~' + Math.round(item.o.distKm) + ' km</p>';
      }
    }
    document.getElementById('sheetClose').onclick = function () {
      document.getElementById('sheet').classList.add('hidden');
    };

    function showView(name) {
      document.querySelectorAll('.nav-item').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-view') === name);
      });
      ['sky', 'planets', 'constellations', 'settings'].forEach(function (v) {
        var el = document.getElementById('view-' + v);
        if (el) el.classList.toggle('hidden', v !== name);
      });
      if (name === 'planets') fillPlanets();
      if (name === 'constellations') fillConsts();
    }
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () { showView(btn.getAttribute('data-view')); });
    });

    function fillPlanets() {
      var time = Date.now(), moon = Astro.moon(time), html = '';
      html += '<div class="card"><h3>Moon</h3><div class="fa">ماه</div><div class="meta">روشنی ' + Math.round(moon.illum * 100) + '% · ~' + Math.round(moon.distKm) + ' km</div></div>';
      Astro.planets(time).forEach(function (p) {
        html += '<div class="card"><h3>' + p.name + '</h3><div class="fa">' + p.nameFa + '</div><div class="meta">RA ' + p.ra.toFixed(1) + '° Dec ' + p.dec.toFixed(1) + '°</div></div>';
      });
      document.getElementById('planet-list').innerHTML = html;
    }
    function fillConsts() {
      var html = '';
      SkyData.constellations.forEach(function (c) {
        html += '<div class="card"><h3>' + c.name + '</h3><div class="fa">' + c.nameFa + '</div><div class="meta">' + c.desc + '</div></div>';
      });
      document.getElementById('constellation-list').innerHTML = html;
    }

    document.getElementById('btnPoint').onclick = function () {
      useSensors = !useSensors;
      this.classList.toggle('on', useSensors);
      if (useSensors && window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) {
        DeviceOrientationEvent.requestPermission().catch(function () {});
      }
      draw();
    };
    document.getElementById('btnAr').onclick = function () {
      if (arMode) {
        arMode = false; useSensors = false;
        this.classList.remove('on');
        document.getElementById('btnPoint').classList.remove('on');
        cam.classList.add('hidden');
        if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
        draw();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('دوربین در این مرورگر در دسترس نیست');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        .then(function (s) {
          stream = s;
          cam.srcObject = s;
          cam.classList.remove('hidden');
          arMode = true; useSensors = true;
          document.getElementById('btnAr').classList.add('on');
          document.getElementById('btnPoint').classList.add('on');
          draw();
        })
        .catch(function () { alert('اجازه دوربین داده نشد'); });
    };
    document.getElementById('btnNight').onclick = function () {
      nightVision = !nightVision;
      document.body.classList.toggle('red-mode', nightVision);
      this.classList.toggle('on', nightVision);
      var o = document.getElementById('optRed');
      if (o) o.checked = nightVision;
      draw();
    };
    var optRed = document.getElementById('optRed');
    if (optRed) optRed.onchange = function () {
      nightVision = this.checked;
      document.body.classList.toggle('red-mode', nightVision);
      draw();
    };
    var optLabels = document.getElementById('optLabels');
    if (optLabels) optLabels.onchange = function () { showLabels = this.checked; draw(); };

    document.getElementById('searchOpen').onclick = function () {
      document.getElementById('searchOverlay').classList.remove('hidden');
      renderSearch('');
    };
    document.getElementById('searchClose').onclick = function () {
      document.getElementById('searchOverlay').classList.add('hidden');
    };
    document.getElementById('searchInput').oninput = function () { renderSearch(this.value); };
    function renderSearch(q) {
      q = (q || '').toLowerCase();
      var html = '';
      SkyData.stars.forEach(function (s) {
        if (!q || s.name.toLowerCase().indexOf(q) >= 0 || (s.nameFa && s.nameFa.indexOf(q) >= 0)) {
          html += '<div class="card" data-n="' + s.name + '"><h3>' + s.name + '</h3><div class="fa">' + s.nameFa + '</div></div>';
        }
      });
      document.getElementById('searchResults').innerHTML = html || '<p class="meta">چیزی پیدا نشد</p>';
      document.querySelectorAll('#searchResults .card').forEach(function (el) {
        el.onclick = function () {
          var s = SkyData.stars.filter(function (x) { return x.name === el.getAttribute('data-n'); })[0];
          if (s) {
            document.getElementById('searchOverlay').classList.add('hidden');
            showView('sky');
            openSheet({ t: 'star', o: s });
          }
        };
      });
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function (pos) {
        lat = pos.coords.latitude;
        lon = pos.coords.longitude;
        draw();
      }, function () {}, { timeout: 5000 });
    }

    window.addEventListener('resize', resize);
    resize();
    setInterval(draw, 25000);
    var boot = document.getElementById('boot');
    if (boot) boot.style.display = 'none';
  } catch (err) {
    var boot = document.getElementById('boot');
    if (boot) {
      boot.style.display = 'flex';
      boot.innerHTML = 'خطا: ' + (err && err.message ? err.message : err);
    }
  }
})();
