/* 即搭活动发现 · 首屏轮播适配层
 * 触摸滑动、循环、自动播放、分页与键盘由本地 Swiper 11 提供（MIT）。
 * 这里补充：悬停/聚焦/触摸/切后台自动暂停、读屏播报、短/长横线指示器状态与键盘焦点隔离。
 */
(function () {
  'use strict';

  const instances = new WeakMap();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function pad2(value) { return String(value).padStart(2, '0'); }

  function mount(root) {
    if (!root) return null;
    if (instances.has(root)) return instances.get(root);

    const SwiperCtor = window.Swiper;
    const track = root.querySelector('[data-carousel-track]');
    const originalSlides = track ? Array.from(track.querySelectorAll('.hero-slide')) : [];
    if (!SwiperCtor || !track || !originalSlides.length) {
      root.classList.add('is-fallback');
      return null;
    }

    const dots = root.querySelector('[data-carousel-dots]');
    const toggle = root.querySelector('[data-carousel-toggle]');
    const liveEl = root.querySelector('[data-carousel-live]');
    const count = originalSlides.length;
    const titles = originalSlides.map(slide => slide.dataset.title || '');
    const connection = navigator.connection || {};
    const lowHardware = (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2)
      || (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2);
    const autoplayEnabled = !reduceMotion.matches && !connection.saveData && !lowHardware && count > 1;
    const autoplayDelay = Number(root.dataset.autoplay) || 6500;
    const slideSpeed = reduceMotion.matches ? 0 : 520;
    const reasons = new Set();
    let manualPaused = false;
    let playing = false;
    let swiper = null;

    if (toggle) toggle.hidden = !autoplayEnabled;

    function syncActive(sw) {
      const activeSlide = sw.slides[sw.activeIndex];
      const realIndex = typeof sw.realIndex === 'number' ? sw.realIndex : sw.activeIndex;
      const index = ((realIndex % count) + count) % count;
      const focused = document.activeElement;
      let moveFocusOut = false;

      /* 非当前 slide 不进入 Tab 顺序，避免键盘焦点跑到看不见的 CTA。 */
      sw.slides.forEach(slide => {
        const isActive = slide === activeSlide;
        slide.classList.toggle('is-active', isActive);
        slide.setAttribute('aria-hidden', String(!isActive));
        if ('inert' in slide) slide.inert = !isActive;
        if (!isActive && focused && slide.contains(focused)) moveFocusOut = true;
        slide.querySelectorAll('a, button, [tabindex]').forEach(element => {
          if (isActive) {
            if (element.dataset.heroTabindex !== undefined) {
              if (element.dataset.heroTabindex === '') element.removeAttribute('tabindex');
              else element.setAttribute('tabindex', element.dataset.heroTabindex);
              delete element.dataset.heroTabindex;
            }
          } else {
            if (element.dataset.heroTabindex === undefined) element.dataset.heroTabindex = element.getAttribute('tabindex') || '';
            element.setAttribute('tabindex', '-1');
          }
        });
      });
      if (moveFocusOut) sw.el.focus({ preventScroll: true });

      if (liveEl) liveEl.textContent = '第 ' + (index + 1) + ' 个，共 ' + count + ' 个：' + titles[index];
      if (dots) {
        dots.querySelectorAll('.hero-dot').forEach((dot, dotIndex) => {
          dot.setAttribute('aria-label', '查看第 ' + (dotIndex + 1) + ' 个活动' + (titles[dotIndex] ? '：' + titles[dotIndex] : ''));
          dot.classList.toggle('is-active', dotIndex === index);
          if (dotIndex === index) dot.setAttribute('aria-current', 'true');
          else dot.removeAttribute('aria-current');
        });
      }
    }

    function syncAutoplayUI() {
      const paused = autoplayEnabled && (manualPaused || reasons.size > 0 || document.hidden);
      root.classList.toggle('is-paused', paused);
      if (toggle) {
        toggle.setAttribute('aria-pressed', String(paused));
        toggle.setAttribute('aria-label', paused ? '继续自动轮播' : '暂停自动轮播');
        toggle.textContent = paused ? '继续轮播' : '暂停轮播';
      }
    }

    function applyAutoplay() {
      if (!autoplayEnabled || !swiper || !swiper.autoplay) return;
      const shouldPlay = !manualPaused && reasons.size === 0 && !document.hidden;
      if (shouldPlay && !playing) {
        swiper.autoplay.start();
        playing = true;
      } else if (!shouldPlay && playing) {
        swiper.autoplay.stop();
        playing = false;
      }
      syncAutoplayUI();
    }

    function addReason(reason) { reasons.add(reason); applyAutoplay(); }
    function removeReason(reason) { reasons.delete(reason); applyAutoplay(); }

    /* 桌面调试时只显示编号便于排查，不影响 H5 视觉；正式不展示计数。 */
    swiper = new SwiperCtor(root, {
      slidesPerView: 1,
      spaceBetween: 0,
      loop: count > 2,
      speed: slideSpeed,
      watchOverflow: true,
      threshold: 5,
      resistanceRatio: 0.72,
      longSwipesRatio: 0.2,
      longSwipesMs: 260,
      followFinger: true,
      touchEventsTarget: 'container',
      touchStartPreventDefault: false,
      preventClicks: true,
      preventClicksPropagation: true,
      a11y: {
        enabled: true,
        containerRoleDescriptionMessage: '精选活动轮播',
        itemRoleDescriptionMessage: '精选活动',
        slideRole: 'group'
      },
      keyboard: { enabled: true, onlyInViewport: true, pageUpDown: false },
      pagination: dots ? {
        el: dots,
        clickable: true,
        bulletClass: 'hero-dot',
        bulletActiveClass: 'is-active',
        renderBullet(index, className) {
          return '<button type="button" class="' + className + '" aria-label="查看第 ' + (index + 1) + ' 个活动"><i aria-hidden="true"></i></button>';
        }
      } : undefined,
      autoplay: autoplayEnabled ? { delay: autoplayDelay, disableOnInteraction: false, pauseOnMouseEnter: false, waitForTransition: true } : false,
      on: {
        init(sw) { syncActive(sw); },
        slideChange(sw) { syncActive(sw); }
      }
    });

    root.swiper = swiper;
    if (count === 1) {
      root.classList.add('is-single');
      if (dots) dots.hidden = true;
      if (toggle) toggle.hidden = true;
    }
    syncActive(swiper);

    function onPointerEnter(event) { if (event.pointerType === 'mouse') addReason('hover'); }
    function onPointerLeave(event) { if (event.pointerType === 'mouse') removeReason('hover'); }
    function onFocusIn() { addReason('focus'); }
    function onFocusOut(event) { if (!root.contains(event.relatedTarget)) removeReason('focus'); }
    function onVisibilityChange() { applyAutoplay(); }
    function onToggleClick() {
      if (!autoplayEnabled) return;
      if (manualPaused) {
        manualPaused = false;
        reasons.delete('hover');
        reasons.delete('focus');
      } else {
        manualPaused = true;
      }
      applyAutoplay();
    }

    root.addEventListener('pointerenter', onPointerEnter);
    root.addEventListener('pointerleave', onPointerLeave);
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', onFocusOut);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (toggle) toggle.addEventListener('click', onToggleClick);
    playing = Boolean(swiper.autoplay && swiper.autoplay.running);
    applyAutoplay();

    /* 手动触摸/拖拽真正换页后保持暂停，让没有可见播放按钮的触屏用户也能停住轮播。
     * 仅轻点（如点查看活动）不置 manualPaused；自动播放自身换页不经过这里。 */
    let touchStartIndex = 0;
    swiper.on('touchStart', () => {
      if (!autoplayEnabled) return;
      touchStartIndex = swiper.realIndex;
      reasons.add('touch');
      applyAutoplay();
    });
    swiper.on('touchEnd', () => {
      reasons.delete('touch');
      if (autoplayEnabled && swiper.realIndex !== touchStartIndex) manualPaused = true;
      applyAutoplay();
    });

    /* 轮播滚出视口时停止自动播放，回到视口后再按原条件恢复。 */
    if ('IntersectionObserver' in window) {
      const visibilityObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) removeReason('offscreen');
          else addReason('offscreen');
        });
      }, { threshold: 0.1 });
      visibilityObserver.observe(root);
    }

    /* 日期/详情弹层打开时暂停背景轮播，避免读屏焦点和轮播动画互相干扰。 */
    const dialogs = Array.from(document.querySelectorAll('dialog'));
    if (dialogs.length) {
      const syncModalPause = () => {
        if (document.querySelector('dialog[open]')) reasons.add('modal');
        else reasons.delete('modal');
        applyAutoplay();
      };
      if ('MutationObserver' in window) {
        const dialogObserver = new MutationObserver(syncModalPause);
        dialogs.forEach(dialog => dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
      }
      dialogs.forEach(dialog => {
        dialog.addEventListener('close', syncModalPause);
        dialog.addEventListener('cancel', syncModalPause);
      });
      syncModalPause();
    }

    /* 运行时切换系统「减弱动态」时同步停播/恢复。 */
    const syncReducePreference = () => {
      if (reduceMotion.matches) reasons.add('reduced');
      else reasons.delete('reduced');
      applyAutoplay();
    };
    if (typeof reduceMotion.addEventListener === 'function') reduceMotion.addEventListener('change', syncReducePreference);
    syncReducePreference();

    /* 首张封面优先加载；首屏稳定后补载其余本地 WebP，保证首次滑动不白屏。省流量模式不预载。 */
    if (!connection.saveData && count > 1) {
      window.setTimeout(() => {
        root.querySelectorAll('.hero-slide img[loading="lazy"]').forEach(image => { image.loading = 'eager'; });
      }, 650);
    }
    instances.set(root, swiper);
    return swiper;
  }

  function mountAll() { document.querySelectorAll('[data-carousel]').forEach(mount); }

  window.DiscoverCarousel = { mount, mountAll, get: root => instances.get(root) || null };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll, { once: true });
  else mountAll();
})();
