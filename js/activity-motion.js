/*
 * JIDA · 活动发起页动态交互层
 * 核心交互在 activity.js 中独立可用；这里只负责邀请函、选择反馈与封缄庆祝。
 * 思路参考并改写自 DSH Design Studio：
 * - tilt-card：桌面精准指针下的轻微邀请函视差与高光
 * - magnetic-button（Motion Primitives Magnetic，MIT）：主按钮 ≤3px 轻磁吸
 * - timeline-steps（Origin UI comp-530，MIT）：当前节点呼吸光环（样式在 activity-motion.css）
 * 所有动效仅作用于 transform / opacity / 轻色彩，并尊重 prefers-reduced-motion。
 */
(() => {
  const app = document.getElementById('activityApp');
  if (!app) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = () => reducedQuery.matches;
  const EASE = 'cubic-bezier(.22, 1, .36, 1)';
  const SPRING = 'cubic-bezier(.34, 1.56, .64, 1)';
  const invite = $('#invitePoster');
  const stage = invite?.closest('.act-stage');
  const inviteCover = $('#posterCover');
  const inviteSheen = $('.act-invite__sheen', invite || document);
  const submitButton = $('#submitActivity');

  document.documentElement.classList.add('act-motion-ready');

  /* ---------- 轻量纸屑：珊瑚、奶油与暖金，不使用青柠 ---------- */
  const PALETTE = ['#ff795c', '#ffd0bd', '#fff1df', '#f3c36d', '#ff9a80'];
  let layer;

  function getLayer() {
    if (!layer || !layer.isConnected) {
      layer = document.createElement('div');
      layer.className = 'act-fx-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }

  function petalStyle(size, color, petal, index) {
    const radius = petal
      ? '62% 38% 58% 42% / 48% 56% 44% 52%'
      : index % 3 === 0
        ? '3px'
        : '50%';
    return `width:${size.toFixed(1)}px;height:${(petal ? size * 1.18 : size).toFixed(1)}px;border-radius:${radius};background:${color};`;
  }

  function bloom(origin, count = 4, spread = 28) {
    if (reduced() || !origin || !origin.isConnected || typeof origin.animate !== 'function') return;
    const rect = origin.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const host = getLayer();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    for (let index = 0; index < count; index += 1) {
      const bit = document.createElement('span');
      const size = 3.8 + Math.random() * 2.8;
      const petal = index % 2 === 0;
      bit.className = 'act-fx-petal';
      bit.style.cssText = [
        'position:fixed',
        `left:${cx.toFixed(1)}px`,
        `top:${cy.toFixed(1)}px`,
        `margin-left:${(-size / 2).toFixed(1)}px`,
        `margin-top:${(-size / 2).toFixed(1)}px`,
        petalStyle(size, PALETTE[index % PALETTE.length], petal, index),
        'box-shadow:0 2px 5px rgba(38,26,16,.12)'
      ].join(';');
      host.append(bit);
      const angle = (Math.PI * 2 * index) / count + (Math.random() - .5) * .8;
      const distance = spread * (.6 + Math.random() * .5);
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance - 8;
      const rotation = (Math.random() * 2 - 1) * 140;
      const animation = bit.animate([
        { transform: 'translate3d(0, 0, 0) scale(.45) rotate(0deg)', opacity: 1 },
        { transform: `translate3d(${(dx * .72).toFixed(1)}px, ${(dy * .72).toFixed(1)}px, 0) scale(1) rotate(${(rotation * .62).toFixed(1)}deg)`, opacity: 1, offset: .56 },
        { transform: `translate3d(${dx.toFixed(1)}px, ${(dy + 14).toFixed(1)}px, 0) scale(.76) rotate(${rotation.toFixed(1)}deg)`, opacity: 0 }
      ], { duration: 460 + Math.random() * 170, easing: 'cubic-bezier(.16,.84,.32,1)' });
      const cleanup = () => bit.remove();
      animation.onfinish = cleanup;
      animation.oncancel = cleanup;
    }
  }

  function burstInside(container, origin, count = 18) {
    if (reduced() || !container || !origin || typeof origin.animate !== 'function') return;
    const box = container.getBoundingClientRect();
    const rect = origin.getBoundingClientRect();
    if (!box.width || !rect.width) return;
    const cx = rect.left + rect.width / 2 - box.left;
    const cy = rect.top + rect.height / 2 - box.top;
    for (let index = 0; index < count; index += 1) {
      const bit = document.createElement('span');
      const size = 4 + Math.random() * 3.8;
      const petal = index % 3 !== 0;
      bit.style.cssText = [
        'position:absolute',
        `left:${cx.toFixed(1)}px`,
        `top:${cy.toFixed(1)}px`,
        `margin-left:${(-size / 2).toFixed(1)}px`,
        `margin-top:${(-size / 2).toFixed(1)}px`,
        petalStyle(size, PALETTE[index % PALETTE.length], petal, index),
        'pointer-events:none',
        'opacity:0'
      ].join(';');
      container.append(bit);
      const angle = (Math.PI * 2 * index) / count + (Math.random() - .5) * .5;
      const distance = 46 + Math.random() * 82;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance * .78 - 22;
      const rotation = (Math.random() * 2 - 1) * 210;
      const animation = bit.animate([
        { transform: 'translate3d(0, 0, 0) scale(.25) rotate(0deg)', opacity: 0 },
        { transform: `translate3d(${(dx * .55).toFixed(1)}px, ${(dy * .55 - 10).toFixed(1)}px, 0) scale(1.04) rotate(${(rotation * .4).toFixed(1)}deg)`, opacity: 1, offset: .28 },
        { transform: `translate3d(${dx.toFixed(1)}px, ${(dy + 64).toFixed(1)}px, 0) scale(.84) rotate(${rotation.toFixed(1)}deg)`, opacity: 0 }
      ], { duration: 900 + Math.random() * 480, delay: 90 + Math.random() * 120, easing: 'cubic-bezier(.17,.67,.32,1)', fill: 'backwards' });
      const cleanup = () => bit.remove();
      animation.onfinish = cleanup;
      animation.oncancel = cleanup;
    }
  }

  /* ---------- 通用微反馈 ---------- */
  function pop(element, from = .95, to = 1.028) {
    if (reduced() || !element || typeof element.animate !== 'function') return;
    element.animate([
      { transform: `scale(${from})` },
      { transform: `scale(${to})`, offset: .56 },
      { transform: 'scale(1)' }
    ], { duration: 300, easing: SPRING });
  }

  const lastShake = new WeakMap();
  function shake(element) {
    if (reduced() || !element || typeof element.animate !== 'function') return;
    const now = performance.now();
    if (now - (lastShake.get(element) || 0) < 300) return;
    lastShake.set(element, now);
    element.animate([
      { transform: 'translateX(0)' },
      { transform: 'translateX(-4px)', offset: .16 },
      { transform: 'translateX(3px)', offset: .34 },
      { transform: 'translateX(-2px)', offset: .52 },
      { transform: 'translateX(1.5px)', offset: .7 },
      { transform: 'translateX(0)' }
    ], { duration: 320, easing: 'cubic-bezier(.36,.07,.19,.97)' });
  }

  const sheenAnimations = new WeakMap();
  function playSheen() {
    if (reduced() || !inviteSheen || typeof inviteSheen.animate !== 'function') return;
    sheenAnimations.get(inviteSheen)?.cancel();
    const animation = inviteSheen.animate([
      { transform: 'translateX(0%) rotate(8deg)', opacity: 0 },
      { transform: 'translateX(70%) rotate(8deg)', opacity: .88, offset: .2 },
      { transform: 'translateX(365%) rotate(8deg)', opacity: 0 }
    ], { duration: 940, delay: 60, easing: 'cubic-bezier(.22,1,.36,1)' });
    sheenAnimations.set(inviteSheen, animation);
  }

  /* ---------- 邀请函：桌面端指针轻微视差与柔光 ---------- */
  const tilt = { x: 0, y: 0, gx: 28, gy: 18, go: 0 };
  const target = { x: 0, y: 0, gx: 28, gy: 18, go: 0 };
  const tiltKeys = ['x', 'y', 'gx', 'gy', 'go'];
  let tiltFrame = 0;

  function paintTilt() {
    if (!invite) return;
    invite.style.setProperty('--tilt-y', `${tilt.x.toFixed(2)}deg`);
    invite.style.setProperty('--tilt-x', `${(-tilt.y).toFixed(2)}deg`);
    invite.style.setProperty('--glare-x', `${tilt.gx.toFixed(1)}%`);
    invite.style.setProperty('--glare-y', `${tilt.gy.toFixed(1)}%`);
    invite.style.setProperty('--glare-o', `${Math.max(0, Math.min(1, tilt.go)).toFixed(3)}`);
  }

  function tiltTick() {
    tiltFrame = 0;
    let moving = false;
    tiltKeys.forEach(key => {
      const delta = target[key] - tilt[key];
      if (Math.abs(delta) > .004) moving = true;
      tilt[key] += delta * .17;
    });
    paintTilt();
    if (moving) tiltFrame = requestAnimationFrame(tiltTick);
    else {
      tiltKeys.forEach(key => {
        tilt[key] = target[key];
      });
      paintTilt();
    }
  }

  function scheduleTilt() {
    if (!tiltFrame) tiltFrame = requestAnimationFrame(tiltTick);
  }

  function resetTilt() {
    target.x = 0;
    target.y = 0;
    target.gx = 28;
    target.gy = 18;
    target.go = 0;
    if (tiltFrame) cancelAnimationFrame(tiltFrame);
    tiltFrame = 0;
    if (reduced()) {
      tiltKeys.forEach(key => {
        tilt[key] = 0;
      });
      paintTilt();
      return;
    }
    scheduleTilt();
  }

  function bindTilt() {
    if (!invite || !stage) return;
    stage.addEventListener('pointermove', event => {
      if (!finePointer.matches || reduced() || event.pointerType === 'touch') return;
      const rect = invite.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(-1, ((event.clientX - rect.left) / rect.width - .5) * 2));
      const py = Math.min(1, Math.max(-1, ((event.clientY - rect.top) / rect.height - .5) * 2));
      target.x = px * 3.2;
      target.y = py * 2.6;
      target.gx = (px * .5 + .5) * 100;
      target.gy = (py * .5 + .5) * 100;
      target.go = .6;
      scheduleTilt();
    });
    stage.addEventListener('pointerleave', resetTilt);
    stage.addEventListener('pointercancel', resetTilt);
    finePointer.addEventListener?.('change', resetTilt);
  }

  /* ---------- 主按钮：桌面端 3px 轻磁吸 ---------- */
  function resetMagnetic() {
    if (!submitButton) return;
    submitButton.style.removeProperty('--mg-x');
    submitButton.style.removeProperty('--mg-y');
  }

  function bindMagnetic() {
    if (!submitButton) return;
    submitButton.addEventListener('pointermove', event => {
      if (!finePointer.matches || reduced() || submitButton.classList.contains('is-loading')) return;
      const rect = submitButton.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const clamp = value => Math.max(-3, Math.min(3, value));
      submitButton.style.setProperty('--mg-x', `${clamp(dx * .14).toFixed(2)}px`);
      submitButton.style.setProperty('--mg-y', `${clamp(dy * .2).toFixed(2)}px`);
    });
    submitButton.addEventListener('pointerleave', resetMagnetic);
    submitButton.addEventListener('pointercancel', resetMagnetic);
    submitButton.addEventListener('pointerdown', resetMagnetic);
  }

  /* ---------- 首屏入场：内容始终可见，只做轻量落位 ---------- */
  function playIntro() {
    if (reduced() || typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return;
    stage?.animate([
      { opacity: .8, transform: 'translateY(12px) scale(.988)' },
      { opacity: 1, transform: 'translateY(0) scale(1)' }
    ], { duration: 600, easing: EASE, fill: 'backwards' });
    $('.act-flow')?.animate([
      { opacity: .65, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 460, delay: 90, easing: EASE, fill: 'backwards' });
    window.setTimeout(playSheen, 460);
  }

  /* ---------- 事件桥接：activity.js 只发语义事件 ---------- */
  let stampTimer = 0;
  document.addEventListener('act:fx', event => {
    const detail = event.detail || {};
    const origin = detail.origin;
    if (reduced()) return;

    switch (detail.type) {
      case 'category':
        if (origin) {
          pop(origin, .94, 1.025);
          bloom(origin, 4, 28);
        }
        break;
      case 'project':
        if (origin) {
          pop(origin, .97, 1.02);
          bloom(origin, 3, 22);
        }
        break;
      case 'cover':
        if (origin) {
          origin.animate([
            { opacity: .55, transform: 'scale(1.008)' },
            { opacity: 1, transform: 'scale(1)' }
          ], { duration: 360, easing: EASE });
        }
        inviteCover?.animate([
          { transform: 'scale(1.085)' },
          { transform: 'scale(1.045)' }
        ], { duration: 560, easing: EASE });
        playSheen();
        break;
      case 'capacity':
        pop($('#peopleValue'), .92, 1.04);
        break;
      case 'place': {
        if (origin) pop(origin, .995, 1.008);
        break;
      }
      case 'more-open': {
        const content = $('.act-more-content');
        if (content && !morePanelHidden()) {
          content.animate([
            { opacity: .25, transform: 'translateY(-7px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ], { duration: 330, delay: 50, easing: EASE, fill: 'backwards' });
        }
        break;
      }
      case 'gender':
        if (origin) pop(origin, .96, 1.015);
        break;
      case 'time':
        if (origin) pop(origin, .985, 1.012);
        break;
      case 'time-error':
        shake(origin || timeDialogSheet());
        break;
      case 'complete':
        if (invite) {
          window.clearTimeout(stampTimer);
          invite.classList.remove('is-stamped');
          void invite.offsetWidth;
          invite.classList.add('is-stamped');
          stampTimer = window.setTimeout(() => invite.classList.remove('is-stamped'), 760);
          bloom($('.act-invite__postmark', invite), 6, 38);
        }
        playSheen();
        break;
      case 'submit':
        resetMagnetic();
        if (origin) bloom(origin, 7, 52);
        break;
      case 'success': {
        const success = $('.act-success');
        const plane = $('.act-success__plane');
        const burst = $('#successBurst');
        if (success && plane && burst) {
          window.setTimeout(() => burstInside(burst, plane, 14), 300);
        }
        break;
      }
      default:
        break;
    }
  });

  function morePanelHidden() {
    return $('#morePanel')?.hidden !== false;
  }

  function timeDialogSheet() {
    return $('.act-time-sheet');
  }

  reducedQuery.addEventListener?.('change', () => {
    if (reduced()) {
      resetTilt();
      resetMagnetic();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetMagnetic();
      if (tiltFrame) cancelAnimationFrame(tiltFrame);
      tiltFrame = 0;
      tiltKeys.forEach(key => {
        tilt[key] = 0;
      });
      target.go = 0;
      paintTilt();
    }
  });

  bindTilt();
  bindMagnetic();
  playIntro();
})();
