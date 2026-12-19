/**
 * 匹配中 · 信号场视觉层
 * 纯原生 Canvas + 指针物理，不依赖任何第三方库。
 * 设计参考：Aceternity UI 的 Spotlight / Aurora 氛围、Magic UI Orbiting Circles
 * 的轨道语言、哲风壁纸首页的壁纸交互感；这里按 JIDA 品牌重新绘制。
 */
(() => {
  'use strict';

  const page = document.body;
  const hero = document.getElementById('liveHero');
  const canvas = document.getElementById('liveCanvas');
  const stage = document.getElementById('liveStage');
  const signal = document.getElementById('liveRadar');
  if (!page || !hero || !canvas || !signal || !stage) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    nodes: [],
    pulses: [],
    pointer: { x: 0, y: 0, active: false },
    tx: 0,
    ty: 0,
    mx: 0,
    my: 0,
    raf: 0,
    running: false,
    staticMode: false,
    reduced: reduceQuery.matches,
    lite: page.classList.contains('qm-lite'),
    last: 0,
    burstTimer: 0,
    burstRaf: 0,
    resizeRaf: 0,
    observer: null,
    prevW: 0,
    prevH: 0,
    lastRx: 0,
    lastRy: 0,
    spotX: null,
    spotY: null,
    spotOn: false
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const isStatic = () => state.reduced || state.lite;

  function accent() {
    return page.dataset.mode === 'slow' || page.dataset.urgent === 'true'
      ? [255, 121, 92]
      : [201, 243, 106];
  }

  function heroRect() {
    return hero.getBoundingClientRect();
  }

  function setCanvasSize() {
    const rect = heroRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (state.w === w && state.h === h && state.dpr === dpr) return false;
    state.prevW = state.w;
    state.prevH = state.h;
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  function makeNodes() {
    const count = isStatic()
      ? 22
      : clamp(Math.round((state.w * state.h) / 13000), 34, 78);
    const nodes = [];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * TAU;
      const speed = .04 + Math.random() * .1;
      const big = i % 9 === 0;
      const tone = i % 13 === 0 ? 'coral' : i % 7 === 0 ? 'lime' : 'cream';
      nodes.push({
        x: Math.random() * state.w,
        y: Math.random() * state.h,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: big ? 2.2 + Math.random() * 1.1 : .8 + Math.random() * 1.2,
        big,
        tone,
        phase: Math.random() * TAU,
        ox: 0,
        oy: 0,
        px: 0,
        py: 0
      });
    }
    state.nodes = nodes;
  }

  function rebuild() {
    const changed = setCanvasSize();
    if (!state.nodes.length) {
      makeNodes();
    } else if (changed && state.prevW > 0 && state.prevW !== state.w) {
      // 宽度变化（旋转屏幕）才重新撒点；只变高度时缩放纵向位置，避免粒子瞬移。
      makeNodes();
    } else if (changed && state.prevH > 0 && state.prevH !== state.h) {
      const scaleY = state.h / state.prevH;
      for (const node of state.nodes) {
        node.y *= scaleY;
        node.px = node.x;
        node.py = node.y;
      }
    }
    if (isStatic()) {
      computeOffsets(0);
      for (const node of state.nodes) {
        node.px = node.x + node.ox;
        node.py = node.y + node.oy;
      }
      draw(0, true);
    }
  }

  function rgb(tone, alpha) {
    if (tone === 'lime') return `rgba(201, 243, 106, ${alpha})`;
    if (tone === 'coral') return `rgba(255, 121, 92, ${alpha})`;
    return `rgba(255, 252, 246, ${alpha})`;
  }

  function computeOffsets(now) {
    const active = state.pointer.active && !isStatic();
    for (const node of state.nodes) {
      node.ox = 0;
      node.oy = 0;
      if (!active) continue;
      const dx = state.pointer.x - node.x;
      const dy = state.pointer.y - node.y;
      const dist2 = dx * dx + dy * dy;
      if (dist2 > 36100) continue;
      const dist = Math.sqrt(dist2);
      const pull = Math.max(0, 1 - dist / 190);
      if (!pull) continue;
      const wobble = .82 + Math.sin(now / 900 + node.phase) * .18;
      node.ox = dx * pull * .2 * wobble;
      node.oy = dy * pull * .2 * wobble;
    }
  }

  function drawPulses(now) {
    if (!ctx) return;
    for (let i = state.pulses.length - 1; i >= 0; i -= 1) {
      const pulse = state.pulses[i];
      const t = (now - pulse.start) / pulse.duration;
      if (t >= 1) {
        state.pulses.splice(i, 1);
        continue;
      }
      if (t < 0) continue;
      const eased = 1 - Math.pow(1 - t, 3);
      const radius = pulse.r0 + (pulse.r1 - pulse.r0) * eased;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, radius, 0, TAU);
      ctx.strokeStyle = `rgba(${pulse.color.join(', ')}, ${(1 - t) * .5})`;
      ctx.lineWidth = 1 + (1 - t) * .8;
      ctx.stroke();
    }
  }

  function draw(now, still) {
    if (!ctx) return;
    const { w, h } = state;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const limit = Math.min(150, Math.max(96, w * .13));
    const active = state.pointer.active && !still;
    const nodes = state.nodes;

    // 1) 信号连线：靠近指针的线会被点亮
    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j += 1) {
        const b = nodes[j];
        const dx = a.px - b.px;
        const dy = a.py - b.py;
        const dist2 = dx * dx + dy * dy;
        if (dist2 > limit * limit) continue;
        const dist = Math.sqrt(dist2);
        let alpha = (1 - dist / limit) * .125;
        if (active) {
          const mx = (a.px + b.px) / 2 - state.pointer.x;
          const my = (a.py + b.py) / 2 - state.pointer.y;
          const near2 = mx * mx + my * my;
          const near = near2 < 44100 ? Math.max(0, 1 - Math.sqrt(near2) / 210) : 0;
          alpha += near * .18;
        }
        if (alpha < .018) continue;
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.strokeStyle = `rgba(255, 252, 246, ${alpha})`;
        ctx.lineWidth = .75;
        ctx.stroke();
      }
    }

    // 2) 漂浮信号点
    for (const node of nodes) {
      const twinkle = still ? .8 : .66 + Math.sin(now / 1300 + node.phase) * .2;
      if (node.big) {
        const glow = ctx.createRadialGradient(node.px, node.py, 0, node.px, node.py, node.r * 6.4);
        glow.addColorStop(0, rgb(node.tone, .32 * twinkle));
        glow.addColorStop(1, rgb(node.tone, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(node.px, node.py, node.r * 6.4, 0, TAU);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(node.px, node.py, node.r, 0, TAU);
      ctx.fillStyle = rgb(node.tone, (node.big ? .88 : .55) * twinkle);
      ctx.fill();
    }

    // 3) 点击 / 加入时的涟漪
    drawPulses(now);
  }

  function frame(now) {
    if (!state.running) return;
    const elapsed = Math.min(48, now - state.last);
    const dt = clamp(elapsed / 16.667, .35, 2);
    state.last = now;

    // 指针阻尼：让轨道系统带一点惯性地跟随
    const follow = 1 - Math.pow(.86, dt);
    state.mx += (state.tx - state.mx) * follow;
    state.my += (state.ty - state.my) * follow;
    if (!state.staticMode) {
      // 指针事件只记录目标值，所有样式写入集中到这里并做差值保护。
      const rx = -state.my * 3.2;
      const ry = state.mx * 4.2;
      if (Math.abs(rx - state.lastRx) > .01) {
        signal.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        state.lastRx = rx;
      }
      if (Math.abs(ry - state.lastRy) > .01) {
        signal.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        state.lastRy = ry;
      }
      if (state.spotX != null) {
        const sx = state.spotX.toFixed(2);
        const sy = state.spotY.toFixed(2);
        if (sx !== state.lastSpotX) {
          hero.style.setProperty('--spot-x', `${sx}%`);
          state.lastSpotX = sx;
        }
        if (sy !== state.lastSpotY) {
          hero.style.setProperty('--spot-y', `${sy}%`);
          state.lastSpotY = sy;
        }
      }
    }

    for (const node of state.nodes) {
      node.x += node.vx * dt;
      node.y += node.vy * dt;
      if (node.x < -8) node.x = state.w + 8;
      if (node.x > state.w + 8) node.x = -8;
      if (node.y < -8) node.y = state.h + 8;
      if (node.y > state.h + 8) node.y = -8;
    }

    computeOffsets(now);
    for (const node of state.nodes) {
      node.px = node.x + node.ox;
      node.py = node.y + node.oy;
    }

    draw(now, false);
    state.raf = requestAnimationFrame(frame);
  }

  function start() {
    if (state.running || isStatic() || !ctx) return;
    state.running = true;
    state.last = performance.now();
    state.raf = requestAnimationFrame(frame);
  }

  function stop() {
    state.running = false;
    cancelAnimationFrame(state.raf);
  }

  function resetTilt() {
    state.tx = 0;
    state.ty = 0;
    state.mx = 0;
    state.my = 0;
    state.lastRx = 0;
    state.lastRy = 0;
    state.spotX = null;
    state.spotY = null;
    state.lastSpotX = null;
    state.lastSpotY = null;
    state.spotOn = false;
    signal.style.removeProperty('--rx');
    signal.style.removeProperty('--ry');
    hero.style.removeProperty('--spot-x');
    hero.style.removeProperty('--spot-y');
  }

  function addPulse(x, y, color, opts = {}) {
    if (!ctx || isStatic()) return;
    state.pulses.push({
      x,
      y,
      color,
      r0: opts.r0 || 14,
      r1: opts.r1 || Math.max(state.w, state.h) * .42,
      start: performance.now() + (opts.delay || 0),
      duration: opts.duration || 1100
    });
  }

  function pulseAt(clientX, clientY, options = {}) {
    const rect = heroRect();
    const color = options.color || accent();
    addPulse(clientX - rect.left, clientY - rect.top, color, {
      r0: 12,
      r1: Math.min(280, Math.max(150, Math.min(rect.width, rect.height) * .46)),
      duration: 1050
    });
  }

  function burst() {
    if (isStatic()) return;
    signal.classList.remove('is-burst');
    cancelAnimationFrame(state.burstRaf);
    // 下一帧再添加类，避免用 offsetWidth 强制同步回流。
    state.burstRaf = requestAnimationFrame(() => {
      signal.classList.add('is-burst');
      clearTimeout(state.burstTimer);
      state.burstTimer = setTimeout(() => signal.classList.remove('is-burst'), 780);
    });
  }

  function joinPulse() {
    const rect = heroRect();
    const orb = signal.querySelector('.signal-orb');
    const center = orb ? orb.getBoundingClientRect() : signal.getBoundingClientRect();
    const x = center.left + center.width / 2 - rect.left;
    const y = center.top + center.height / 2 - rect.top;
    const size = Math.min(rect.width, rect.height);
    const color = accent();
    addPulse(x, y, color, { r0: size * .15, r1: size * .56, duration: 1250, delay: 0 });
    addPulse(x, y, color, { r0: size * .14, r1: size * .44, duration: 1050, delay: 170 });
    burst();
  }

  /* ---------- 指针交互 ---------------------------------------------------- */

  function updatePointer(event) {
    if (state.reduced || state.lite) return;
    if (event.pointerType === 'touch') return;
    const rect = heroRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    if (!inside) {
      state.pointer.active = false;
      state.tx = 0;
      state.ty = 0;
      state.spotX = 50;
      state.spotY = 36;
      state.spotOn = true;
      return;
    }
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.active = true;
    const nx = (x / rect.width - .5) * 2;
    const ny = (y / rect.height - .5) * 2;
    state.tx = clamp(nx, -1, 1);
    state.ty = clamp(ny, -1, 1);
    state.spotX = x / rect.width * 100;
    state.spotY = y / rect.height * 100;
    state.spotOn = true;
  }

  function clearPointer() {
    state.pointer.active = false;
    state.tx = 0;
    state.ty = 0;
    state.spotX = 50;
    state.spotY = 36;
    state.spotOn = true;
  }

  window.addEventListener('pointermove', updatePointer, { passive: true });
  window.addEventListener('blur', clearPointer);
  document.documentElement.addEventListener('pointerleave', clearPointer);
  window.addEventListener('scroll', () => {
    if (state.pointer.active) clearPointer();
  }, { passive: true });

  hero.addEventListener('pointerdown', event => {
    if (isStatic()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('a, button')) return;
    pulseAt(event.clientX, event.clientY, { color: accent() });
    burst();
  });

  /* ---------- 画布生命周期 -------------------------------------------------- */

  function onResize() {
    if (state.resizeRaf) return;
    state.resizeRaf = requestAnimationFrame(() => {
      state.resizeRaf = 0;
      rebuild();
    });
  }

  if ('ResizeObserver' in window) {
    state.observer = new ResizeObserver(onResize);
    state.observer.observe(hero);
  } else {
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
  }

  function onPreferenceChange() {
    state.reduced = reduceQuery.matches;
    state.lite = page.classList.contains('qm-lite');
    state.staticMode = isStatic();
    if (state.staticMode) {
      stop();
      resetTilt();
      clearPointer();
      rebuild();
    } else {
      rebuild();
      start();
    }
  }

  if (typeof reduceQuery.addEventListener === 'function') {
    reduceQuery.addEventListener('change', onPreferenceChange);
  } else if (typeof reduceQuery.addListener === 'function') {
    reduceQuery.addListener(onPreferenceChange);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else if (!isStatic()) {
      state.last = performance.now();
      start();
    }
  });

  window.addEventListener('pagehide', () => {
    stop();
    cancelAnimationFrame(state.burstRaf);
    cancelAnimationFrame(state.resizeRaf);
    clearTimeout(state.burstTimer);
    if (state.observer) state.observer.disconnect();
  });

  /* ---------- 启动 ---------------------------------------------------------- */

  state.staticMode = isStatic();
  rebuild();
  if (!state.staticMode && ctx) {
    state.last = performance.now();
    start();
  }

  window.MatchingVisual = {
    pulseAt,
    join: joinPulse,
    burst,
    reset: () => {
      resetTilt();
      clearPointer();
    }
  };
})();
