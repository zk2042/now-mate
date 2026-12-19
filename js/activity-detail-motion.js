/* 即搭活动详情 · 动效与招牌交互层
 * 视觉/动效方向来自角色 Agent：
 *   - ui-designer：封面即校园海报、纸张上盖、墨岩黑行程票根、聚光沿触点游走、报名后席位点亮
 *   - motion-designer：动效只服务层级/反馈/状态确认；暖纸静态，珊瑚负责回弹，青柠只在成功与选中时亮起
 * 组件来源（已按即搭品牌 token 改写）：
 *   - Magic Card（聚光卡片）· 改写自 Magic UI（MIT）→ 行程票根聚光 #adTicket
 *   - Magnetic Button（磁吸按钮）· 改写自 Motion Primitives（MIT）→ 底部主 CTA 磁吸（仅精细指针）
 *   - Scroll Progress（阅读进度）→ 主 JS 的顶栏进度条，见 activity-detail.js
 * GSAP 3.13（本地 vendor/gsap）按需加载；减弱动态 / saveData / 新 2G / 低端机跳过全部装饰动效。
 */
(function () {
  'use strict';

  const page = document.querySelector('.ad-page');
  if (!page || page.classList.contains('is-missing')) return;
  const root = document.documentElement;
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
  const saveData = Boolean(connection.saveData) || /(^|-)2g$/.test(String(connection.effectiveType || ''));
  const lowMemory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2;
  const lite = () => reduceQuery.matches || saveData || lowMemory;
  let gsap = null;
  let spotlightPaint = () => {};
  let resetMagnetic = () => {};
  let heroPointerCleanup = () => {};

  function enableLite() {
    root.classList.add('motion-lite');
  }
  if (lite()) {
    enableLite();
  } else {
    setupHeroPointer();
    setupTicketSpotlight();
    setupMagnetic();
    loadGsap();
  }

  /* ======================================================================
     1. 封面：指针光斑微视差 + 滚动视差（参考 need-visual.js 的“壁纸即舞台”）
     触控端不跟随手指旋转，只保留滚动视差（见下方 parallax）。
     ====================================================================== */
  function setupHeroPointer() {
    const hero = document.getElementById('adHero');
    if (!hero) return;
    const S = { gx: 54, gy: 38, g: 0 };
    const T = { gx: 54, gy: 38, g: 0 };
    let raf = 0;
    let last = 0;
    const paint = () => {
      const st = hero.style;
      st.setProperty('--ad-gx', S.gx.toFixed(2) + '%');
      st.setProperty('--ad-gy', S.gy.toFixed(2) + '%');
      st.setProperty('--ad-glow-o', (0.86 + S.g * 0.14).toFixed(3));
    };
    const tick = t => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000) || 0.016;
      last = t;
      let moving = false;
      for (const key of ['gx', 'gy', 'g']) {
        S[key] += (T[key] - S[key]) * (1 - Math.exp(-dt * (key === 'g' ? 7 : 12)));
        if (Math.abs(T[key] - S[key]) > 0.015) moving = true; else S[key] = T[key];
      }
      paint();
      raf = moving ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const kick = () => {
      if (reduceQuery.matches) { Object.assign(S, T); paint(); return; }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const aim = event => {
      if (event.pointerType === 'touch' || lite()) return;
      const rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      T.gx = ((event.clientX - rect.left) / rect.width) * 100;
      T.gy = ((event.clientY - rect.top) / rect.height) * 100;
      T.g = 1;
      kick();
    };
    const leave = () => {
      T.gx = 54; T.gy = 38; T.g = 0;
      kick();
    };
    hero.addEventListener('pointermove', aim);
    hero.addEventListener('pointerleave', leave);
    hero.addEventListener('pointercancel', leave);
    heroPointerCleanup = () => {
      hero.removeEventListener('pointermove', aim);
      hero.removeEventListener('pointerleave', leave);
      hero.removeEventListener('pointercancel', leave);
      cancelAnimationFrame(raf);
      hero.style.removeProperty('--ad-gx'); hero.style.removeProperty('--ad-gy');
      hero.style.removeProperty('--ad-glow-o');
    };

    /* 滚动视差：封面图以约 0.26 倍速滞后于页面滚动，纸张标题层从照片里“升”出来 */
    const media = document.getElementById('adHeroMedia');
    if (media) {
      let scrollRaf = 0;
      const updateParallax = () => {
        scrollRaf = 0;
        if (lite()) {
          media.style.removeProperty('--ad-hero-shift');
          media.style.removeProperty('--ad-hero-scale');
          return;
        }
        const y = window.scrollY || window.pageYOffset || 0;
        const progress = Math.min(1, Math.max(0, y / Math.max(1, hero.offsetHeight)));
        media.style.setProperty('--ad-hero-shift', (y * 0.26).toFixed(1) + 'px');
        media.style.setProperty('--ad-hero-scale', (1.045 + progress * 0.03).toFixed(4));
      };
      const onScroll = () => { if (scrollRaf) return; scrollRaf = requestAnimationFrame(updateParallax); };
      window.addEventListener('scroll', onScroll, { passive: true });
      updateParallax();
    }
  }

  /* ======================================================================
     2. Magic Card · 行程票根聚光（DSH Design Studio 组件改写）
     指针位置 → 目标；每帧指数逼近；离开只降亮度；触控端按下出现、松开淡出。
     ====================================================================== */
  function setupTicketSpotlight() {
    const el = document.getElementById('adTicket');
    if (!el) return;
    const S = { x: -300, y: -300, o: 0 };
    const T = { x: -300, y: -300, o: 0 };
    let raf = 0;
    let last = 0;
    let touchTimer = 0;
    let touching = false;
    const paint = () => {
      const st = el.style;
      st.setProperty('--mc-x', S.x.toFixed(1) + 'px');
      st.setProperty('--mc-y', S.y.toFixed(1) + 'px');
      st.setProperty('--mc-o', Math.max(0, Math.min(1, S.o)).toFixed(3));
    };
    const tick = t => {
      if (reduceQuery.matches) { S.o = 0; S.x = T.x; S.y = T.y; paint(); raf = 0; last = 0; return; }
      const dt = Math.min(0.05, (t - (last || t)) / 1000) || 0.016;
      last = t;
      let moving = false;
      for (const p of ['x', 'y', 'o']) {
        S[p] += (T[p] - S[p]) * (1 - Math.exp(-dt * (p === 'o' ? 7 : 14)));
        if (Math.abs(T[p] - S[p]) > (p === 'o' ? 0.002 : 0.2)) moving = true; else S[p] = T[p];
      }
      paint();
      raf = moving ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const kick = () => {
      if (reduceQuery.matches) { S.o = 0; paint(); return; }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const aim = (x, y) => {
      if (!S.o) { S.x = x; S.y = y; }
      T.x = x; T.y = y; T.o = 1;
      kick();
    };
    const off = () => { T.o = 0; kick(); };
    const localPoint = event => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return { x: (event.clientX - rect.left) * (el.offsetWidth / rect.width), y: (event.clientY - rect.top) * (el.offsetHeight / rect.height) };
    };
    el.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') {
        if (!touching) return;
        const point = localPoint(event);
        if (point) aim(point.x, point.y);
        return;
      }
      const point = localPoint(event);
      if (point) aim(point.x, point.y);
    });
    el.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') off(); });
    el.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch') return;
      touching = true;
      window.clearTimeout(touchTimer);
      const point = localPoint(event);
      if (point) aim(point.x, point.y);
    });
    const touchEnd = () => {
      if (!touching) return;
      touching = false;
      window.clearTimeout(touchTimer);
      touchTimer = window.setTimeout(off, 680);
    };
    el.addEventListener('pointerup', touchEnd);
    el.addEventListener('pointercancel', touchEnd);
    spotlightPaint = () => { if (reduceQuery.matches) { T.o = 0; S.o = 0; paint(); } };
  }

  /* ======================================================================
     3. Magnetic Button · 底部主 CTA（DSH Design Studio / Motion Primitives 改写）
     只在精细指针设备启用；110px 内按钮以弹簧跟随 0.16 倍偏移，触控端不吸附。
     ====================================================================== */
  function setupMagnetic() {
    const button = document.getElementById('adApply');
    if (!button) return;
    const RANGE = 100;
    const PULL = 0.16;
    const SPRING = { K: 26.7, C: 4.1, M: 0.2 };
    const S = { x: 0, y: 0 }; const V = { x: 0, y: 0 }; const T = { x: 0, y: 0 };
    let raf = 0; let last = 0;
    const paint = () => {
      button.style.setProperty('--mg-x', S.x.toFixed(2) + 'px');
      button.style.setProperty('--mg-y', S.y.toFixed(2) + 'px');
    };
    const tick = t => {
      const dt = Math.min(0.032, (t - (last || t)) / 1000) || 0.016;
      last = t;
      let moving = false;
      for (const axis of ['x', 'y']) {
        for (let i = 0, count = Math.ceil(dt / 0.002), h = dt / count; i !== count; i++) {
          V[axis] += (-SPRING.K * (S[axis] - T[axis]) - SPRING.C * V[axis]) / SPRING.M * h;
          S[axis] += V[axis] * h;
        }
        if (Math.abs(S[axis] - T[axis]) > 0.02 || Math.abs(V[axis]) > 0.02) moving = true;
        else { S[axis] = T[axis]; V[axis] = 0; }
      }
      paint();
      raf = moving ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const kick = () => {
      if (lite() || !finePointer.matches) { S.x = S.y = V.x = V.y = 0; T.x = T.y = 0; paint(); return; }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const aim = event => {
      if (lite() || !finePointer.matches || event.pointerType === 'touch' || button.disabled) { T.x = 0; T.y = 0; kick(); return; }
      const rect = button.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
      if (distance <= RANGE) { T.x = dx * PULL; T.y = dy * PULL; }
      else { T.x = 0; T.y = 0; }
      kick();
    };
    window.addEventListener('pointermove', aim, { passive: true });
    window.addEventListener('pointerdown', aim, { passive: true });
    document.addEventListener('pointerleave', () => { T.x = 0; T.y = 0; kick(); });
    resetMagnetic = () => {
      T.x = T.y = 0; S.x = S.y = 0; V.x = V.y = 0; cancelAnimationFrame(raf); paint();
      button.style.removeProperty('--mg-x'); button.style.removeProperty('--mg-y');
    };
    paint();
  }

  /* ======================================================================
     4. GSAP 3.13 按需加载：首屏编排、视口揭示、报名成功席位点亮
     ====================================================================== */
  function loadGsap() {
    if (window.gsap) { bootGsap(window.gsap); return; }
    const script = document.createElement('script');
    script.src = './vendor/gsap/gsap.min.js';
    script.async = true;
    script.onload = () => {
      if (window.gsap) bootGsap(window.gsap);
    };
    script.onerror = () => { /* 装饰动效不可用时内容保持默认可见 */ };
    document.head.appendChild(script);
  }

  function bootGsap(g) {
    if (lite()) return;
    gsap = g;
    const titleParts = [...document.querySelectorAll('.ad-title-sheet > *')];
    const heroImg = document.getElementById('adHeroImg');
    const primary = document.getElementById('adApply');

    if (heroImg) g.fromTo(heroImg, { scale: 1.07 }, { scale: 1, duration: 1.05, ease: 'power3.out', clearProps: 'transform' });
    if (titleParts.length) {
      g.fromTo(titleParts, { y: 15, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.52, ease: 'power3.out', stagger: 0.055, delay: 0.06, clearProps: 'all' });
    }
    if (primary) {
      g.fromTo(primary, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.42, ease: 'power2.out', delay: 0.28, clearProps: 'opacity,visibility' });
      window.setTimeout(() => playShine(primary), 880);
    }

    /* 视口揭示：已在首屏的区块也轻入场一次；其余由 IntersectionObserver 在进入视口时触发 */
    const revealItems = [...document.querySelectorAll('.ad-reveal')];
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        g.fromTo(entry.target, { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out', clearProps: 'all' });
      }
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' }) : null;
    revealItems.forEach((el, index) => {
      const top = el.getBoundingClientRect().top;
      if (top < window.innerHeight * 0.98) {
        g.fromTo(el, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out', delay: 0.18 + index * 0.06, clearProps: 'all' });
      } else if (io) {
        io.observe(el);
      }
    });

    /* 提交成功：席位条依次点亮、新头像弹入、盖章落位（失败或无动效时由 toast 与状态文字兜底） */
    window.addEventListener('jida:activity-applied', event => {
      if (!gsap || lite()) return;
      const detail = event.detail || {};
      const filled = [...document.querySelectorAll('#adMeter i.is-filled')];
      if (filled.length) {
        g.fromTo(filled, { scaleX: 0 }, { scaleX: 1, duration: 0.42, ease: 'back.out(1.8)', stagger: 0.026, clearProps: 'transform' });
      }
      const avatars = [...document.querySelectorAll('#adAvatars img')];
      if (avatars.length) {
        const last = avatars[avatars.length - 1];
        g.fromTo(last, { scale: 0.25, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.52, ease: 'back.out(2.1)', clearProps: 'all' });
      }
      const stamp = document.getElementById('adStamp');
      if (stamp) {
        g.killTweensOf(stamp);
        g.fromTo(stamp, { scale: 1.55, rotation: -16, autoAlpha: 0 }, { scale: 1, rotation: -7, autoAlpha: 1, duration: 0.46, ease: 'back.out(1.7)', onComplete: () => { g.to(stamp, { autoAlpha: 0, duration: 0.32, delay: 1.55, clearProps: 'all' }); } });
      }
      if (primary) {
        g.fromTo(primary, { scale: 0.94 }, { scale: 1, duration: 0.55, ease: 'elastic.out(1, .48)', clearProps: 'transform' });
      }
    });
  }

  function playShine(button) {
    if (!button || lite()) return;
    button.classList.remove('is-shining');
    void button.offsetWidth;
    button.classList.add('is-shining');
    window.setTimeout(() => button.classList.remove('is-shining'), 760);
  }

  /* 系统动态偏好切换：运行时关闭装饰动效并恢复清晰终态 */
  if (reduceQuery.addEventListener) {
    reduceQuery.addEventListener('change', event => {
      if (!event.matches) return;
      enableLite();
      heroPointerCleanup();
      spotlightPaint();
      resetMagnetic();
      if (gsap) {
        const targets = [...document.querySelectorAll('.ad-reveal, .ad-title-sheet > *, .ad-primary, #adHeroImg')];
        gsap.killTweensOf(targets);
        targets.forEach(el => { el.style.removeProperty('opacity'); el.style.removeProperty('visibility'); el.style.removeProperty('transform'); });
      }
    });
  }
})();
