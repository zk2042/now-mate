/* 即搭 · 快匹配浏览页动效（与首页共用动效语言）
 * - 卡片首次进入视口：图片/标题/事实/参与人/发起人/操作逐层显现（CSS 负责动画，JS 只加一次 class）
 * - 单列/双列切换：模式图标弹转 + 视口内卡片轻级联；不重排、不阻塞 match.js 原有逻辑
 * - 卡片聚光已按最新反馈移除；本文件不再创建 .match-spot 或绑定 pointer 光斑
 * - 降低动态 / 保存流量 / 慢网 / 低端机：直接返回，所有内容保持可见与可操作
 */
(function () {
  'use strict';

  const feed = document.getElementById('matchFeed');
  const scroller = document.getElementById('matchScroller');
  const modeToggle = document.getElementById('matchMode');
  if (!feed || !scroller) return;

  const isLite = () => (window.JidaMotionEnv ? window.JidaMotionEnv.isLite() : document.documentElement.classList.contains('motion-lite'));
  if (isLite() || !('IntersectionObserver' in window)) return;
  const returning = document.documentElement.classList.contains('match-returning');

  const cardObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const card = entry.target;
      if (!card.isConnected) { cardObserver.unobserve(card); return; }
      cardObserver.unobserve(card);
      card.classList.remove('is-armed');
      card.classList.add('is-inview');
    });
  }, { root: scroller, threshold: 0.22, rootMargin: '0px 0px -2% 0px' });

  function prepareCard(card, initial = false) {
    if (!card || card.dataset.jmCard === '1') return;
    card.dataset.jmCard = '1';

    const rect = card.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const visible = rect.bottom > view.top + view.height * 0.06 && rect.top < view.bottom - view.height * 0.02;

    if (returning && initial) {
      // 从详情/申请返回并恢复阅读位置时不重播已读卡片
      card.classList.add('is-inview', 'is-instant');
    } else if (visible) {
      // 首屏/当前可见卡片：直接播放一次入场，不先隐藏等待观察器
      card.classList.add('is-inview');
    } else {
      card.classList.add('is-armed');
      cardObserver.observe(card);
    }
  }

  function scanCards(initial = false) {
    feed.querySelectorAll('.match-card').forEach(card => prepareCard(card, initial));
  }

  scanCards(true);

  // match.js 会在滚动到底时追加新卡片，也会在单列/双列间移动节点；用 MutationObserver 接入新卡片，不逐个绑定事件
  if ('MutationObserver' in window) {
    let scheduled = false;
    const mutationObserver = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        scheduled = false;
        scanCards();
      });
    });
    mutationObserver.observe(feed, { childList: true, subtree: true });
  }

  // 单列 / 双列切换：图标弹转 + 当前视口内卡片级联（match.js 的监听先注册，本监听在其后执行）
  if (modeToggle) {
    modeToggle.addEventListener('click', () => {
      if (isLite()) return;
      modeToggle.classList.remove('is-toggling');
      void modeToggle.offsetWidth;
      modeToggle.classList.add('is-toggling');
      window.setTimeout(() => modeToggle.classList.remove('is-toggling'), 560);

      window.requestAnimationFrame(() => {
        if (isLite()) return;
        const view = scroller.getBoundingClientRect();
        let index = 0;
        feed.querySelectorAll('.match-card').forEach(card => {
          const rect = card.getBoundingClientRect();
          if (rect.bottom <= view.top || rect.top >= view.bottom) return;
          card.style.setProperty('--jm-layout-i', String(Math.min(index, 5)));
          index += 1;
          card.classList.remove('is-layout-in');
          void card.offsetWidth;
          card.classList.add('is-layout-in');
        });
        window.setTimeout(() => {
          feed.querySelectorAll('.match-card.is-layout-in').forEach(card => card.classList.remove('is-layout-in'));
        }, 720);
      });
    });
  }
})();
