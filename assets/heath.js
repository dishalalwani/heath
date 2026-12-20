/* Heath: shared behaviour for every page */
(function () {
  var d = document, w = window, RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = matchMedia('(pointer: fine)').matches;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(a, b, p) { var t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); }

  /* ---------- value noise ---------- */
  function hash(i, j) { var n = (i * 374761393 + j * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), e = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  }
  function fbm(x, y) { return vnoise(x, y) * .55 + vnoise(x * 2.1, y * 2.1) * .3 + vnoise(x * 4.3, y * 4.3) * .15; }

  /* ---------- halftone field ----------
     shape(n, x, y, p) -> dot size 0..1. Options:
       lens   : dots swell and part around the cursor
       pulses : rings of light travel out from the brain-wave line (a "timed sound")
       wave   : a dotted brain-wave line drifting across the field                     */
  function Field(cv, shape, o) {
    o = o || {};
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(w.devicePixelRatio || 1, 2), cell = 7, t = Math.random() * 100, last = 0, on = true, self = this;
    var mx = -9999, my = -9999, tx = -9999, ty = -9999, lensA = 0, lensT = 0, pulses = [], nextPulse = 1200;
    this.tint = o.tint || [143, 166, 214]; this.hot = o.hot || [214, 224, 246]; this.p = 0;
    function size() { var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cell = W < 600 ? 5.5 : (o.cell || 7); cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function waveY(x) {
      var env = Math.sin(Math.PI * clamp(x / W)) * .9 + .1;
      return H * (o.waveAt || .74) + (Math.sin(x * .012 + t * .9) * .6 + Math.sin(x * .031 - t * 1.4) * .25 + Math.sin(x * .0047 + t * .3) * .15) * 26 * env;
    }
    function draw(now) {
      ctx.clearRect(0, 0, W, H);
      var sc = 1 / 150, cols = Math.ceil(W / cell), rows = Math.ceil(H / cell), R = 190, hot = new Path2D(), base = new Path2D();
      mx += (tx - mx) * .12; my += (ty - my) * .12; lensA += (lensT - lensA) * .08;
      for (var k = pulses.length - 1; k >= 0; k--) { var pk = pulses[k]; pk.r = (now - pk.b) * .34; if (pk.r > Math.max(W, H) * 1.1) pulses.splice(k, 1); }
      for (var j = 0; j < rows; j++) {
        var y = j * cell + cell / 2, yn = y / H;
        for (var i = 0; i < cols; i++) {
          var x = i * cell + cell / 2;
          var n = fbm(x * sc + Math.sin(y * sc * 1.3 + t * .05) * .5 + t * .035, y * sc * 1.7 - t * .012);
          var v = shape(n, x / W, yn, self.p), boost = 0, px = x, py = y;
          if (o.lens && lensA > .01) {
            var dx = x - mx, dy = y - my, dd = dx * dx + dy * dy;
            if (dd < R * R) { var dist = Math.sqrt(dd) || 1, f = 1 - dist / R; f = f * f * lensA; boost += f * .6; px += dx / dist * f * 14; py += dy / dist * f * 14; }
          }
          for (var q = 0; q < pulses.length; q++) {
            var pq = pulses[q], ddx = x - pq.x, ddy = y - pq.y, rr = Math.sqrt(ddx * ddx + ddy * ddy) - pq.r;
            if (rr > -70 && rr < 70) boost += Math.exp(-(rr * rr) / 900) * .55 * Math.max(0, 1 - pq.r / (Math.max(W, H) * 1.05));
          }
          v += boost;
          if (v <= .06) continue;
          var r = Math.min(v, 1.05) * cell * .56, path = boost > .18 ? hot : base;
          path.moveTo(px + r, py); path.arc(px, py, r, 0, 6.2832);
        }
      }
      ctx.fillStyle = 'rgb(' + self.tint.join(',') + ')'; ctx.fill(base);
      ctx.fillStyle = 'rgb(' + self.hot.join(',') + ')'; ctx.fill(hot);
      if (o.wave) {
        ctx.fillStyle = 'rgba(243,244,246,.55)';
        var line = new Path2D();
        for (var xx = 4; xx < W; xx += 6) { var yy = waveY(xx); line.moveTo(xx + 1.3, yy); line.arc(xx, yy, 1.3, 0, 6.2832); }
        ctx.fill(line);
        for (var s = 0; s < pulses.length; s++) {
          var pp = pulses[s], a = Math.max(0, 1 - pp.r / 260);
          if (a > 0) { ctx.fillStyle = 'rgba(255,176,143,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(pp.x, pp.y, 3.5 + (1 - a) * 3, 0, 6.2832); ctx.fill(); }
        }
      }
    }
    function loop(now) {
      if (on && now - last > 33) {
        t += .075; last = now;
        if (o.pulses && now > nextPulse) { var px = W * (.28 + Math.random() * .44); pulses.push({ x: px, y: o.wave ? waveY(px) : H * .7, b: now, r: 0 }); nextPulse = now + 4200 + Math.random() * 1800; }
        draw(now);
      }
      requestAnimationFrame(loop);
    }
    this.redraw = function () { draw(performance.now()); };
    size(); draw(0);
    addEventListener('resize', function () { size(); draw(performance.now()); });
    if ('IntersectionObserver' in w) new IntersectionObserver(function (es) { on = es[0].isIntersecting; }).observe(cv);
    if (o.lens && FINE && !RM) {
      var host = cv.parentElement;
      host.addEventListener('pointermove', function (e) { var r = cv.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; if (mx < -999) { mx = tx; my = ty; } lensT = 1; });
      host.addEventListener('pointerleave', function () { lensT = 0; });
    }
    if (!RM) requestAnimationFrame(loop);
  }

  /* ---------- per-scroll work, shared by pages ---------- */
  var jobs = [], ticking = false;
  function frame() { ticking = false; for (var i = 0; i < jobs.length; i++) jobs[i](); }
  function onFrame(fn) { jobs.push(fn); }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  addEventListener('resize', function () { requestAnimationFrame(frame); });

  /* nav colour follows the section under it */
  var nav = d.getElementById('nav');
  onFrame(function () {
    var over = false;
    d.querySelectorAll('[data-tone="dark"]').forEach(function (s) { var r = s.getBoundingClientRect(); if (r.top <= 34 && r.bottom > 34) over = true; });
    nav.classList.toggle('light', !over);
  });

  /* mobile menu */
  var mb = d.querySelector('.menu-btn');
  if (mb) {
    mb.addEventListener('click', function () { var o = d.body.classList.toggle('menu-open'); mb.setAttribute('aria-expanded', o); });
    d.querySelectorAll('.sheet a').forEach(function (a) { a.addEventListener('click', function () { d.body.classList.remove('menu-open'); mb.setAttribute('aria-expanded', 'false'); }); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') { d.body.classList.remove('menu-open'); mb.setAttribute('aria-expanded', 'false'); } });
  }

  /* text that moves with the scroll */
  var scs = [];
  function collect() { scs = Array.prototype.slice.call(d.querySelectorAll('.sc')); }
  collect();
  if (!RM) onFrame(function () {
    var vh = innerHeight;
    scs.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top > vh * 1.2 || r.bottom < -vh * .2) return;
      var lag = el.hasAttribute('data-lag') ? Array.prototype.indexOf.call(el.parentNode.children, el) * vh * .06 : 0;
      var v = clamp((vh * .96 - r.top - lag) / (vh * .42));
      el.style.setProperty('--v', (v * v * (3 - 2 * v)).toFixed(3));
    });
  });

  /* liquid chrome drift */
  var liquid = d.querySelector('.liquid');
  if (liquid && !RM) onFrame(function () { liquid.style.setProperty('--ly', (Math.sin(scrollY / 1100) * 4).toFixed(2) + 'vh'); });

  /* hero depth: scroll parallax + gentle cursor parallax */
  var hero = d.querySelector('.hero');
  if (hero && !RM) {
    onFrame(function () { hero.style.setProperty('--hs', clamp(scrollY / innerHeight).toFixed(4)); });
    if (FINE) {
      var cx = 0, cy = 0, gx = 0, gy = 0, run = false;
      hero.addEventListener('pointermove', function (e) { gx = e.clientX / innerWidth * 2 - 1; gy = e.clientY / innerHeight * 2 - 1; if (!run) { run = true; requestAnimationFrame(step); } });
      hero.addEventListener('pointerleave', function () { gx = 0; gy = 0; });
      var step = function () {
        cx += (gx - cx) * .06; cy += (gy - cy) * .06;
        hero.style.setProperty('--mx', cx.toFixed(4)); hero.style.setProperty('--my', cy.toFixed(4));
        if (Math.abs(gx - cx) > .001 || Math.abs(gy - cy) > .001) requestAnimationFrame(step); else run = false;
      };
    }
  }

  /* soft page-to-page transition where the browser has no view transitions */
  if (!RM && !('onpagereveal' in w)) {
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || a.hasAttribute('download')) return;
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
      if (!/\.html$|\/$/.test(u.pathname)) return;
      e.preventDefault(); d.body.classList.add('leaving');
      setTimeout(function () { location.href = a.href; }, 280);
    });
    addEventListener('pageshow', function () { d.body.classList.remove('leaving'); });
  }

  w.Heath = { Field: Field, onFrame: onFrame, frame: frame, clamp: clamp, ease: ease, RM: RM, rescan: collect };
  requestAnimationFrame(frame);
})();
