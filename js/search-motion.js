/* 即搭 · 搜索页动效层（原生实现，无构建链）
 * 1) 今日灵感 Magic Card：本地改写自 DSH Design Studio「Magic Card / 聚光卡片」（Magic UI Magic Card，MIT）
 *    —— 指针位置 → 每帧指数逼近，只写 --mc-x / --mc-y / --mc-o；离开只降亮度。
 * 2) 猜你想搜 → 输入框：参考 DSH「Suggestion Chips / 建议气泡」的点选飞入手势，用 WAAPI 做幽灵飞入（无 FLIP 插件依赖）。
 * 3) 「入轨」Query Orbit：按动效角色方案的原生 Canvas 2D 一次性粒子，从搜索框飞向活动/快匹配分组头；结束后清空画布并停止 rAF。
 * 性能降级：prefers-reduced-motion、saveData、2G/3G、低核数/低内存设备进入 motion-lite，禁用粒子、飞入与旋转动效（功能不变）。
 */
(function () {
  'use strict';

  const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const connection = navigator.connection || {};
  const lowHardware = (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2)
    || (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2);
  const slowNetwork = Boolean(connection.saveData) || /(^|-)2g$|(^|-)3g$/i.test(String(connection.effectiveType || ''));
  const lite = () => reduceQuery.matches || lowHardware || slowNetwork;

  function syncLite() {
    if (lite()) document.documentElement.classList.add('motion-lite');
    else document.documentElement.classList.remove('motion-lite');
  }
  syncLite();
  if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', syncLite);
  else if (reduceQuery.addListener) reduceQuery.addListener(syncLite);

  /* ---------- 1. Magic Card 聚光 ---------- */

  function bindMagicCard(el) {
    if (!el) return;
    const S = { x: -300, y: -300, o: 0 };
    const T = { x: -300, y: -300, o: 0 };
    let raf = 0;
    let last = 0;

    function paint() {
      el.style.setProperty('--mc-x', S.x.toFixed(1) + 'px');
      el.style.setProperty('--mc-y', S.y.toFixed(1) + 'px');
      el.style.setProperty('--mc-o', S.o.toFixed(3));
    }

    function tick(time) {
      const dt = Math.min(0.05, (time - (last || time)) / 1000) || 0.016;
      last = time;
      let moving = false;
      for (const key of ['x', 'y', 'o']) {
        const rate = key === 'o' ? 7 : 14;
        S[key] += (T[key] - S[key]) * (1 - Math.exp(-dt * rate));
        if (Math.abs(T[key] - S[key]) > (key === 'o' ? 0.002 : 0.2)) moving = true;
        else S[key] = T[key];
      }
      paint();
      raf = moving ? window.requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    }

    function kick() {
      if (lite()) {
        Object.assign(S, T);
        paint();
        return;
      }
      if (!raf) raf = window.requestAnimationFrame(tick);
    }

    function aim(x, y) {
      if (!S.o) { S.x = x; S.y = y; }
      T.x = x; T.y = y; T.o = 1;
      kick();
    }

    function off() { T.o = 0; kick(); }

    el.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' && event.pressure === 0) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      aim((event.clientX - rect.left) / rect.width * el.offsetWidth, (event.clientY - rect.top) / rect.height * el.offsetHeight);
    });
    el.addEventListener('pointerdown', event => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      aim((event.clientX - rect.left) / rect.width * el.offsetWidth, (event.clientY - rect.top) / rect.height * el.offsetHeight);
    });
    const clearGlow = () => off();
    el.addEventListener('pointerleave', clearGlow);
    el.addEventListener('pointercancel', clearGlow);
    el.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') clearGlow(); });
    paint();
  }

  /* ---------- 2. 关键词飞入输入框（Suggestion Chips 手势） ---------- */

  let flyTimer = 0;

  function flyKeyword(source, input, query, done) {
    const finish = () => { if (typeof done === 'function') done(); };
    if (lite() || !source || !input || typeof source.getBoundingClientRect !== 'function' || typeof document.body.animate !== 'function' && typeof source.animate !== 'function') {
      finish();
      return;
    }
    const sr = source.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    if (!sr.width || !sr.height || !ir.width) { finish(); return; }

    const ghost = document.createElement('span');
    ghost.className = 'search-fly-ghost';
    ghost.textContent = query;
    ghost.setAttribute('aria-hidden', 'true');
    document.body.append(ghost);
    const startTop = sr.top + sr.height / 2 - 16;
    ghost.style.left = sr.left + 'px';
    ghost.style.top = startTop + 'px';
    const dx = (ir.left + 10) - sr.left;
    const dy = (ir.top + ir.height / 2) - (sr.top + sr.height / 2);

    const box = input.closest('.search-box');
    if (box) {
      box.classList.remove('is-receiving');
      void box.offsetWidth;
      box.classList.add('is-receiving');
      window.setTimeout(() => box.classList.remove('is-receiving'), 480);
    }

    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(flyTimer);
      ghost.remove();
      finish();
    };

    if (typeof ghost.animate === 'function') {
      const animation = ghost.animate([
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
        { transform: `translate3d(${(dx * 0.52).toFixed(1)}px, ${(dy * 0.44 - 16).toFixed(1)}px, 0) scale(.92)`, opacity: .96, offset: .54 },
        { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(.6)`, opacity: 0 }
      ], { duration: 360, easing: 'cubic-bezier(.22,.82,.24,1)', fill: 'forwards' });
      animation.onfinish = settle;
      animation.oncancel = settle;
      flyTimer = window.setTimeout(settle, 560);
    } else {
      window.setTimeout(settle, 160);
    }
  }

  /* ---------- 3. Query Orbit 入轨粒子（Canvas 2D 一次性） ---------- */

  const canvas = document.getElementById('searchOrbit');
  let orbitRaf = 0;
  let orbitContext = null;

  function cancelOrbit() {
    if (orbitRaf) {
      window.cancelAnimationFrame(orbitRaf);
      orbitRaf = 0;
    }
    if (orbitContext) orbitContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  function orbit(sourceEl, groups) {
    if (lite() || !canvas || !sourceEl || !Array.isArray(groups)) return;
    cancelOrbit();
    const context = canvas.getContext && canvas.getContext('2d');
    if (!context) return;
    orbitContext = context;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sr = sourceEl.getBoundingClientRect();
    const sx = sr.left + sr.width * 0.55;
    const sy = sr.top + sr.height * 0.5;
    const particles = [];
    const palette = groups.filter(group => group && group.el && group.el.getClientRects().length && group.el.getBoundingClientRect().width > 0);
    if (!palette.length) return;

    palette.forEach((group, groupIndex) => {
      const rect = group.el.getBoundingClientRect();
      const gx = rect.left + rect.width / 2;
      const gy = rect.top + rect.height / 2;
      const count = 6;
      for (let i = 0; i < count; i += 1) {
        const spread = (i - (count - 1) / 2) * 7;
        particles.push({
          x0: sx + (Math.random() - .5) * 24,
          y0: sy + (Math.random() - .5) * 10,
          x1: gx + spread + (Math.random() - .5) * 5,
          y1: gy + (Math.random() - .5) * 8,
          cx: sx + (gx - sx) * (0.28 + Math.random() * 0.2) + (Math.random() - .5) * 60,
          cy: Math.min(sy, gy) - (34 + Math.random() * 56),
          color: group.color || '#ff795c',
          delay: i * 13 + groupIndex * 28,
          duration: 350 + Math.random() * 120,
          radius: 2.5 - Math.random() * 1.2
        });
      }
    });

    const endAt = Math.max(...particles.map(p => p.delay + p.duration));
    let started = 0;
    const ease = t => 1 - Math.pow(1 - t, 3);

    function frame(now) {
      if (!started) started = now;
      const elapsed = now - started;
      context.clearRect(0, 0, width, height);
      let alive = false;
      for (const p of particles) {
        const progress = (elapsed - p.delay) / p.duration;
        if (progress < 0) { alive = true; continue; }
        if (progress > 1) continue;
        alive = true;
        const eased = ease(progress);
        const inv = 1 - eased;
        const x = inv * inv * p.x0 + 2 * inv * eased * p.cx + eased * eased * p.x1;
        const y = inv * inv * p.y0 + 2 * inv * eased * p.cy + eased * eased * p.y1;
        const alpha = Math.sin(Math.min(1, progress) * Math.PI);
        context.globalAlpha = Math.max(0, alpha) * 0.9;
        context.fillStyle = p.color;
        context.beginPath();
        context.arc(x, y, p.radius * (1 + (1 - eased) * .8), 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      if (alive && elapsed < endAt + 40) {
        orbitRaf = window.requestAnimationFrame(frame);
      } else {
        context.clearRect(0, 0, width, height);
        orbitRaf = 0;
      }
    }

    orbitRaf = window.requestAnimationFrame(frame);
  }

  window.addEventListener('resize', cancelOrbit, { passive: true });
  window.addEventListener('pagehide', cancelOrbit);

  window.SearchMotion = {
    bindMagicCard,
    flyKeyword,
    orbit,
    cancelOrbit,
    lite,
    reduced: () => reduceQuery.matches
  };
})();
