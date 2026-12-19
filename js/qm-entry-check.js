/* ============================================================================
   JIDA · 发起前的相似检查
   点击「发起急寻」时先找附近正在等人的急寻 / 活动，提示「直接加入」还是「坚持发起」。
   只在浏览页被 match.js 调用，不改变浏览页本身的视觉。
   ========================================================================== */
(() => {
  'use strict';

  const QM = window.QMSession;
  if (!QM) return;

  let layer;
  let card;
  let timer;
  let lastFocus;

  const ICON_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.4-6.1 6.4-11A6.4 6.4 0 0 0 5.6 10c0 4.9 6.4 11 6.4 11Z"/><circle cx="12" cy="10" r="2.4"/></svg>';

  function markTime(node, deadline) {
    node.dataset.deadline = deadline;
    node.textContent = QM.time(deadline - Date.now());
  }

  function needRow(item, now) {
    const row = document.createElement('a');
    row.className = 'qm-pick';
    row.href = `./need.html?id=${encodeURIComponent(item.id)}`;

    const image = document.createElement('img');
    image.src = `./assets/${item.photo}.jpg`;
    image.alt = '';
    image.loading = 'lazy';

    const copy = document.createElement('span');
    copy.className = 'qm-pick__copy';
    const title = document.createElement('span');
    title.className = 'qm-pick__title';
    title.textContent = item.title;
    const meta = document.createElement('span');
    meta.className = 'qm-pick__meta';
    const clock = document.createElement('time');
    markTime(clock, item.deadline);
    meta.append(`${item.type} · ${item.destination || item.place} · 还差 `);
    meta.append(clock);
    meta.append(` · ${item.matched}/${item.total} 人`);
    copy.append(title, meta);

    const go = document.createElement('span');
    go.className = 'qm-pick__go';
    go.textContent = '加入';

    row.append(image, copy, go);
    row.addEventListener('click', () => QM.rememberInterest(item.type));
    return row;
  }

  function activityRow(item) {
    const row = document.createElement('a');
    row.className = 'qm-pick';
    row.href = './index.html#recommend';

    const image = document.createElement('img');
    image.src = `./assets/${item.photo}.jpg`;
    image.alt = '';
    image.loading = 'lazy';

    const copy = document.createElement('span');
    copy.className = 'qm-pick__copy';
    const title = document.createElement('span');
    title.className = 'qm-pick__title';
    title.textContent = item.title;
    const meta = document.createElement('span');
    meta.className = 'qm-pick__meta';
    meta.textContent = `${item.type} · ${item.start} 开始 · 已报名 ${item.matched}/${item.total} 人`;
    copy.append(title, meta);

    const go = document.createElement('span');
    go.className = 'qm-pick__go';
    go.textContent = '看看';

    row.append(image, copy, go);
    return row;
  }

  function render(result) {
    const { needs, activities } = result;
    const body = layer.querySelector('[data-body]');
    const sub = layer.querySelector('[data-sub]');
    body.replaceChildren();

    const total = needs.length + activities.length;
    sub.textContent = `附近有 ${total} 条可能顺路，先看看再决定。直接加入比自己重新发一条更快成行。`;

    if (needs.length) {
      const group = document.createElement('div');
      group.className = 'qm-group';
      const label = document.createElement('p');
      label.className = 'qm-group__label';
      label.textContent = '正在等人的急寻';
      group.append(label, ...needs.map(item => needRow(item)));
      body.append(group);
    }

    if (activities.length) {
      const group = document.createElement('div');
      group.className = 'qm-group';
      const label = document.createElement('p');
      label.className = 'qm-group__label';
      label.textContent = '更合适的活动';
      group.append(label, ...activities.map(activityRow));
      body.append(group);
    }
  }

  function build() {
    layer = document.createElement('div');
    layer.className = 'qm-sheet-layer qm';
    layer.hidden = true;
    layer.innerHTML = `
      <div class="qm-sheet" role="dialog" aria-modal="true" aria-labelledby="qmeTitle">
        <div class="qm-sheet__grab" aria-hidden="true"></div>
        <div class="qm-sheet__head">
          <div>
            <p class="qm-kicker"><span class="qm-dot" aria-hidden="true"></span>要先自己发吗</p>
            <h2 class="qm-sheet__title" id="qmeTitle" tabindex="-1">先看看，可能不用发</h2>
          </div>
          <button class="qm-sheet__close" type="button" data-close aria-label="关闭">×</button>
        </div>
        <p class="qm-sheet__sub" data-sub></p>
        <div class="qm-sheet__body" data-body></div>
        <div class="qm-sheet__actions">
          <a class="qm-btn qm-btn--line qm-btn--block" href="./publish.html?from=check">还是自己发一条</a>
          <button class="qm-btn qm-btn--ghost qm-btn--sm qm-btn--block" type="button" data-close>先看看，不发了</button>
        </div>
        <p class="qm-note qm-note--safe" style="margin-top:12px">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.4 3v6.2c0 4.3-3 7.2-7.4 8.8-4.4-1.6-7.4-4.5-7.4-8.8V6L12 3Z"/><path d="m9 12 2.2 2.2L15.4 10"/></svg>
          <span>限时窗口用尽仍未成局时，急寻会自动关闭并提示你重新发起或转为活动，<b>不会自动续时</b>，也不扣信用分。</span>
        </p>
      </div>`;
    document.body.append(layer);
    card = layer.querySelector('.qm-sheet');
    layer.addEventListener('click', event => {
      if (event.target === layer || event.target.closest('[data-close]')) close();
    });
    layer.querySelectorAll('a.qm-btn, a.qm-pick').forEach(link => {
      link.addEventListener('click', () => close(true));
    });
  }

  function open(trigger) {
    const remembered = QM.interest();
    const query = typeof remembered === 'string' ? { type: remembered } : (remembered || {});
    const result = QM.similar({ ...query, exclude: query.id }, 3, Date.now());
    const total = result.needs.length + result.activities.length;
    if (!total) {
      location.href = './publish.html?from=check';
      return;
    }
    if (!layer) build();
    lastFocus = trigger || document.activeElement;
    render(result);
    layer.hidden = false;
    layer.classList.add('is-open');
    const title = layer.querySelector('#qmeTitle');
    title.focus({ preventScroll: true });
    clearInterval(timer);
    timer = setInterval(() => {
      if (!layer.classList.contains('is-open')) return;
      layer.querySelectorAll('time[data-deadline]').forEach(node => {
        node.textContent = QM.time(Number(node.dataset.deadline) - Date.now());
      });
    }, 1000);
  }

  function close(leaving) {
    if (!layer) return;
    layer.classList.remove('is-open');
    layer.hidden = true;
    clearInterval(timer);
    if (!leaving && lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && layer?.classList.contains('is-open')) close();
  });

  window.QMEntryCheck = { open, close };
})();