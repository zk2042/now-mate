/* 即搭首页 · 渐进式动效与指针交互
 * - 标题/副文案入场：CSS 动画（home-motion.css，blur-fade 改写自 DSH / Magic UI）；快捷入口无入场动画，直接可见
 * - 快捷入口：Magic Card 指针聚光 + 箭头轻磁吸（jida-motion-kit 改写自 DSH magic-card / magnetic-button）
 * - Hero 背景：滚动轻视差（单元素、rAF 合帧；不动布局）
 * - 下方区块与卡片：IntersectionObserver 一次性 reveal（进入视口才显示，不重播；新加载卡片自动接入）
 * - 所有指针/视差/观察器在 prefers-reduced-motion / saveData / 慢网 / 低端机上跳过，内容默认可见。
 */
(function () {
  'use strict';

  const home = document.getElementById('home');
  if (!home) return;
  const kit = window.JidaMotionKit;
  const isLite = () => (window.JidaMotionEnv ? window.JidaMotionEnv.isLite() : document.documentElement.classList.contains('motion-lite'));
  const finePointer = () => Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  /* 1. 快捷入口：Magic Card 聚光 + 磁吸箭头（仅精细指针、非降级） */
  if (!isLite() && kit && finePointer()) {
    home.querySelectorAll('.action-card').forEach(card => {
      const spot = document.createElement('i');
      spot.className = 'action-spot';
      spot.setAttribute('aria-hidden', 'true');
      card.appendChild(spot);
      kit.bindSpotlight(card, { radius: 175 });
      const arrow = card.querySelector('.action-arrow');
      if (arrow) kit.bindMagnetic(arrow, { root: card, range: 64, strength: 0.26 });
    });
    home.querySelectorAll('.section-head .more').forEach(link => {
      kit.bindMagnetic(link, { root: link.closest('.section-head') || link, range: 92, strength: 0.22 });
    });
  }

  /* 2. Hero 背景滚动轻视差：只写一个 transform，rAF 合帧 */
  const heroPhoto = home.querySelector('.hero-photo');
  let heroFrame = 0;
  function paintHero() {
    heroFrame = 0;
    if (!heroPhoto || isLite()) return;
    const offset = Math.min(Math.max(window.scrollY || 0, 0), 360);
    heroPhoto.style.transform = 'translate3d(0, ' + (-8 + offset * 0.075).toFixed(1) + 'px, 0) scale(1.055)';
  }
  function scheduleHero() {
    if (heroFrame || isLite()) return;
    heroFrame = window.requestAnimationFrame(paintHero);
  }
  if (!isLite() && heroPhoto) {
    window.addEventListener('scroll', scheduleHero, { passive: true });
    scheduleHero();
  }

  /* 3. 滚动揭示：标题/按钮 blur-fade，卡片轻上浮；一次性，不重播 */
  if (isLite() || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      observer.unobserve(el);
      el.classList.add('is-visible');
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -3% 0px' });

  const counters = new Map();
  function arm(el) {
    if (!el || el.dataset.jmReveal === '1') return;
    el.dataset.jmReveal = '1';
    const parent = el.parentElement || home;
    const index = counters.get(parent) || 0;
    counters.set(parent, index + 1);
    const step = Math.min(index, 4);
    const isCard = el.matches('.route-card, .feed-item, .own-need');
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.93) {
      el.style.setProperty('--jm-delay', (step * 46) + 'ms');
      el.classList.add('jm-enter');
      if (isCard) el.classList.add('jm-card-reveal');
    } else {
      el.style.setProperty('--jm-i', String(step));
      el.classList.add('jm-reveal');
      if (isCard) el.classList.add('jm-card-reveal');
      observer.observe(el);
    }
  }

  function scan() {
    home.querySelectorAll('.nearby .section-head, .recommend .section-head, .nearby-list .route-card, #activityFeed .feed-item, .own-need:not([hidden]), .feed-load').forEach(arm);
  }

  scan();

  // 首页「加载更多活动」/ 正在进行的快匹配 会动态插入 DOM：自动接入同一观察器，不逐个绑定
  if ('MutationObserver' in window) {
    let scheduled = false;
    const mutationObserver = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        scheduled = false;
        scan();
      });
    });
    ['activityFeed', 'ownNeed'].forEach(id => {
      const node = document.getElementById(id);
      if (node) mutationObserver.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    });
  }
})();
