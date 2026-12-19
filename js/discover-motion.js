/* 即搭活动发现 · GSAP 动效层（H5 轻量版）
 * 能力门槛通过后才按需加载本地 GSAP；减弱动态、省流量或低端设备完全不下载，页面保持默认可见。
 * 动效只做两件事：首屏当前卡片文字分层入场；列表卡片进入视口时单次上浮显现。
 */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection || {};
  const lowEnd = Boolean(connection.saveData)
    || /^(slow-2g|2g)$/.test(connection.effectiveType || '')
    || (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2)
    || (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2);

  if (reduceMotion.matches || lowEnd) {
    document.documentElement.classList.add('motion-lite');
    return;
  }

  document.documentElement.classList.add('motion-loading');
  window.setTimeout(loadMotionScript, 0);

  function loadMotionScript() {
    if (window.gsap) {
      boot(window.gsap);
      return;
    }
    const script = document.createElement('script');
    script.src = './vendor/gsap/gsap.min.js';
    script.async = true;
    script.dataset.motion = 'gsap';
    script.addEventListener('load', () => {
      if (window.gsap) boot(window.gsap);
      else fallbackToLite();
    }, { once: true });
    script.addEventListener('error', fallbackToLite, { once: true });
    document.head.appendChild(script);
  }

  function fallbackToLite() {
    document.documentElement.classList.remove('motion-loading', 'motion-ready');
    document.documentElement.classList.add('motion-lite');
  }

  function boot(gsap) {
    document.documentElement.classList.remove('motion-loading');
    document.documentElement.classList.add('motion-ready');

    const hero = document.getElementById('heroCarousel');
    const list = document.getElementById('activityList');

    /* 1. 首屏：只动当前 slide 的文字与按钮 */
    function setupHeroTimeline() {
      if (!hero || !window.DiscoverCarousel) return;
      const swiper = window.DiscoverCarousel.get(hero) || hero.swiper;
      if (!swiper) return;

      function animateSlide() {
        const slide = hero.querySelector('.hero-slide.is-active');
        if (!slide) return;
        const cat = slide.querySelector('.hero-cat');
        const title = slide.querySelector('.hero-title');
        const desc = slide.querySelector('.hero-desc');
        const cta = slide.querySelector('.hero-cta');
        const nodes = [cat, title, desc, cta].filter(Boolean);
        if (!title) return;
        gsap.killTweensOf(nodes);
        const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
        if (cat) timeline.fromTo(cat, { y: 6, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .38 }, .02);
        timeline.fromTo(title, { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .54 }, .06);
        if (desc) timeline.fromTo(desc, { y: 8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .44 }, .14);
        /* 查看活动：不向下/渐变入场，改为从略左位置向右滑入并回弹（back.out 会产生轻微向右过冲再回落）。 */
        if (cta) timeline.fromTo(cta, { x: -12 }, { x: 0, duration: .64, ease: 'back.out(2.2)', clearProps: 'transform' }, .12);
      }

      swiper.on('slideChangeTransitionStart', animateSlide);
      animateSlide();
    }

    /* 2. 列表：卡片进入视口时一次性上浮显现 */
    function setupCardReveal() {
      if (!list || !('IntersectionObserver' in window)) return;
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting || !entry.target.isConnected) return;
          observer.unobserve(entry.target);
          gsap.fromTo(entry.target,
            { y: 14, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: .46, ease: 'power3.out', clearProps: 'transform,opacity,visibility' }
          );
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -2% 0px' });

      const bind = () => {
        list.querySelectorAll('.feed-card').forEach(card => {
          if (card.dataset.revealBound) return;
          card.dataset.revealBound = '1';
          const rect = card.getBoundingClientRect();
          if (rect.top > window.innerHeight * 0.94) observer.observe(card);
          else {
            gsap.fromTo(card,
              { y: 14, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: .46, ease: 'power3.out', clearProps: 'transform,opacity,visibility' }
            );
          }
        });
      };

      bind();
      if ('MutationObserver' in window) {
        const listObserver = new MutationObserver(bind);
        listObserver.observe(list, { childList: true });
      }
    }

    setupHeroTimeline();
    setupCardReveal();
  }
})();
