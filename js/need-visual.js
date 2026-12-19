/**
 * 快匹配详情 · 视觉交互层
 * 封面指针视差 / 光斑跟随 / 点击涟漪 / 信息拼板 Card Spotlight / 滚动入场。
 * 参考 Aceternity UI 的 Spotlight 与 Card Spotlight、Magic UI 的 Border Beam、
 * 哲风壁纸“壁纸即舞台”的鼠标交互；全部原生实现，无第三方依赖。
 */
(() => {
  'use strict';

  const page = document.body;
  if (!page || !page.classList.contains('need-page')) return;

  const hero = document.getElementById('needHero');
  const media = document.getElementById('needMedia');
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const blocked = () => reduceQuery.matches || page.classList.contains('qm-lite');

  /* ---------- iconfont 不可用时的本地兜底：保证徽章/按钮图标仍然可见 -------- */

  function ensureIconFallback() {
    try {
      const probe = document.createElement('i');
      probe.className = 'iconfont icon-back';
      probe.style.cssText = 'position:absolute;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;';
      document.body.append(probe);
      const content = getComputedStyle(probe, '::before').content;
      probe.remove();
      if (!content || content === 'none' || content === 'normal' || content === '""') {
        document.documentElement.classList.add('need-icons-fallback');
        return;
      }
      // CSS 已加载但字体文件失败（或被拦截）时，也在 fonts.ready 后兜底。
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => {
          try {
            if (!document.fonts.check('16px "iconfont"')) {
              document.documentElement.classList.add('need-icons-fallback');
            }
          } catch { /* ignore */ }
        });
      }
    } catch { /* ignore */ }
  }

  ensureIconFallback();

  if (!hero || !media) return;

  /* ---------- 进入视口时的轻盈入场（默认内容始终可见，无 JS 也能阅读） ------ */

  const revealItems = [...document.querySelectorAll('.need-reveal')];

  function showAllReveal() {
    document.documentElement.classList.remove('need-motion');
    for (const item of revealItems) item.classList.add('is-in');
  }

  function setupReveal() {
    if (!revealItems.length) return;
    if (blocked() || !('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('need-motion');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      }
    }, { threshold: .12, rootMargin: '0px 0px -8% 0px' });
    for (const item of revealItems) {
      if (item.hidden) continue;
      observer.observe(item);
    }
  }

  setupReveal();

  /* ---------- 封面：指针视差 + 光斑跟随 ------------------------------------ */

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  let queued = false;
  let lastPointer = null;

  function applyPointer(clientX, clientY) {
    const rect = hero.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    const ny = clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    hero.style.setProperty('--need-rx', `${(-ny * 1.05).toFixed(2)}deg`);
    hero.style.setProperty('--need-ry', `${(nx * 1.65).toFixed(2)}deg`);
    hero.style.setProperty('--need-img-x', `${(-nx * 7).toFixed(2)}px`);
    hero.style.setProperty('--need-img-y', `${(-ny * 5).toFixed(2)}px`);
  }

  function resetPointer() {
    hero.style.setProperty('--need-rx', '0deg');
    hero.style.setProperty('--need-ry', '0deg');
    hero.style.setProperty('--need-img-x', '0px');
    hero.style.setProperty('--need-img-y', '0px');
  }

  hero.addEventListener('pointermove', event => {
    if (blocked() || event.pointerType === 'touch') return;
    lastPointer = { x: event.clientX, y: event.clientY };
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (lastPointer) applyPointer(lastPointer.x, lastPointer.y);
    });
  }, { passive: true });

  hero.addEventListener('pointerleave', resetPointer);
  window.addEventListener('blur', resetPointer);

  // 运行中切换“减少动效”时，立即停止指针效果并显示所有滚动入场内容。
  function onMotionPreference() {
    if (!blocked()) return;
    showAllReveal();
    resetPointer();
  }
  if (typeof reduceQuery.addEventListener === 'function') {
    reduceQuery.addEventListener('change', onMotionPreference);
  } else if (typeof reduceQuery.addListener === 'function') {
    reduceQuery.addListener(onMotionPreference);
  }

  /* ---------- 封面点击：一次从指尖扩散的光涟漪 ----------------------------- */

  hero.addEventListener('pointerdown', event => {
    if (blocked()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('a, button')) return;
    const rect = hero.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'need-ripple';
    ripple.setAttribute('aria-hidden', 'true');
    ripple.style.left = `${event.clientX - rect.left}px`;
    ripple.style.top = `${event.clientY - rect.top}px`;
    hero.append(ripple);
    const remove = () => ripple.remove();
    ripple.addEventListener('animationend', remove, { once: true });
    setTimeout(remove, 1200);
  });

  /* ---------- 信息拼板：鼠标位置驱动的 Card Spotlight ---------------------- */

  for (const tile of document.querySelectorAll('.need-tile')) {
    let pending = false;
    let lastEvent = null;
    tile.addEventListener('pointermove', event => {
      if (blocked() || event.pointerType === 'touch') return;
      lastEvent = event;
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (!lastEvent) return;
        const rect = tile.getBoundingClientRect();
        tile.style.setProperty('--need-mx', `${(lastEvent.clientX - rect.left).toFixed(1)}px`);
        tile.style.setProperty('--need-my', `${(lastEvent.clientY - rect.top).toFixed(1)}px`);
        lastEvent = null;
      });
    }, { passive: true });
  }
})();
