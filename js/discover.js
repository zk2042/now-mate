/* 即搭活动发现 · 页面交互（移动端 H5）
 * 顶栏/底栏/用户信息/果冻收藏沿用首页与快匹配页；筛选为 状态 / 附近 / 时间（含自定义连续日期区间）。
 */
(function () {
  'use strict';

  const data = window.JIDA_DISCOVER;
  if (!data || !Array.isArray(data.activities)) return;

  const { activities, categories, featuredIds } = data;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const DAY_MS = 86400000;
  const SAVED_KEY = 'jida.discover.saved.v1';
  const JOINED_KEY = 'jida.discover.joined.v1';
  const JOIN_CUTOFF_MS = 3 * 60 * 60 * 1000;
  const STATUS_LABEL = { matching: '匹配中', talking: '可候补', ongoing: '进行中', ended: '已结束' };
  const STATUS_FILTER_LABEL = { all: '全部状态', matching: '匹配中', talking: '可候补', ongoing: '进行中', ended: '已结束' };
  const DISTANCE_LABEL = { all: '不限', '1': '1km', '3': '3km', '5': '5km' };
  const TIME_LABEL = { day: '近一天', week: '近一周', custom: '自定义' };

  function readStored(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeStored(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* 存储不可用时只保留本次会话 */ }
  }

  const storedSaved = readStored(SAVED_KEY, []);
  const saved = new Set(Array.isArray(storedSaved) ? storedSaved.filter(id => activities.some(item => item.id === id)) : []);
  const applications = readStored(JOINED_KEY, {});
  activities.forEach(item => {
    if (applications[item.id] !== 'registered' && applications[item.id] !== 'waitlisted') delete applications[item.id];
  });

  const state = {
    category: 'all',
    status: 'all',
    distance: 'all',
    time: 'week',
    customRange: null,
    query: ''
  };
  let draftDates = [];
  let picker = null;
  let timeReturnFocus = null;
  let openMenu = null;
  let toastTimer = 0;

  const heroTrack = $('[data-carousel-track]');
  const categoryTabs = $('#categoryTabs');
  const activityList = $('#activityList');
  const emptyState = $('#emptyState');
  const listEnd = $('#listEnd');
  const resultCount = $('#resultCount');
  const searchLink = $('#discoverSearchLink');
  const filterActiveSummary = $('#filterActiveSummary');
  const statusToggle = $('#statusToggle');
  const distanceToggle = $('#distanceToggle');
  const timeToggle = $('#timeToggle');
  const statusMenu = $('#statusMenu');
  const distanceMenu = $('#distanceMenu');
  const timeMenu = $('#timeMenu');
  const statusLabel = $('#statusLabel');
  const distanceLabel = $('#distanceLabel');
  const timeLabel = $('#timeLabel');
  const timeSheet = $('#timeSheet');
  const timeApply = $('#timeApply');
  const timeSelected = $('#timeSelected');
  const toastEl = $('#toast');
  const topbar = $('#discoverTopbar');
  const filterDock = $('#filterDock');

  const escapeHTML = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function pad2(value) { return String(value).padStart(2, '0'); }
  function dayKey(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`; }
  function formatCN(date) { return `${date.getMonth() + 1}月${date.getDate()}日`; }
  function rangeDayCount(start, end) {
    const s = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
    const e = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
    return Math.max(1, Math.round((e - s) / DAY_MS) + 1);
  }
  function formatClock(date) { return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`; }

  function icon(name, className = 'ico') {
    return '<svg class="' + className + '" aria-hidden="true"><use href="#' + name + '"></use></svg>';
  }
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2400);
  }
  window.JidaToast = showToast;

  function syncSheetScrollLock() {
    document.documentElement.classList.toggle('sheet-open', Boolean(document.querySelector('dialog[open]')));
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ---------- 有效状态与按钮 ---------- */

  function effective(raw) {
    const reg = applications[raw.id] === 'registered' || applications[raw.id] === 'waitlisted' ? applications[raw.id] : '';
    const joined = Math.min(raw.total, raw.baseJoined + (reg === 'registered' ? 1 : 0));
    const full = joined >= raw.total;
    const now = Date.now();
    let status = raw.status || 'matching';
    if (status !== 'ended' && now >= raw.endTimestamp) status = 'ended';
    else if (status !== 'ended' && now >= raw.startTimestamp) status = 'ongoing';
    else if (status === 'matching' && full) status = 'talking';
    return { ...raw, reg, joined, full, status, seatsLeft: Math.max(0, raw.total - joined) };
  }

  function thisStatusLabel(item) { return STATUS_LABEL[item.status] || '匹配中'; }

  function joinMeta(item) {
    if (item.status === 'ongoing') return { label: '进行中', cls: 'is-disabled', disabled: true };
    if (item.status === 'ended') return { label: '已结束', cls: 'is-disabled', disabled: true };
    if (item.reg === 'registered') return { label: '已报名', cls: 'is-joined', disabled: false };
    if (item.reg === 'waitlisted') return { label: '候补中', cls: 'is-joined', disabled: false };
    if (Date.now() >= item.startTimestamp - JOIN_CUTOFF_MS) {
      return { label: item.status === 'talking' || item.full ? '候补截止' : '报名截止', cls: 'is-disabled', disabled: true };
    }
    if (item.status === 'talking' || item.full) return { label: '候补', cls: 'is-wait', disabled: false };
    return { label: '报名', cls: 'is-open', disabled: false };
  }

  function schoolName(host) {
    return host.sameSchool ? '仙林校区木叶沁学院' : '仙林大学城 · 外校同学';
  }

  /* ---------- 筛选：分类 / 状态 / 附近 / 时间 ---------- */

  function matches(item) {
    if (state.category !== 'all' && item.category !== state.category) return false;
    if (state.status !== 'all' && item.status !== state.status) return false;
    if (state.distance !== 'all' && item.distanceKm > Number(state.distance)) return false;

    const now = Date.now();
    if (state.time === 'day') {
      if (item.endTimestamp < now || item.startTimestamp > now + DAY_MS) return false;
    } else if (state.time === 'week') {
      if (item.endTimestamp < now || item.startTimestamp > now + 7 * DAY_MS) return false;
    } else if (state.time === 'custom') {
      if (!state.customRange) return false;
      const startKey = dayKey(state.customRange.start);
      const endKey = dayKey(state.customRange.end);
      if (item.dayKey < startKey || item.dayKey > endKey) return false;
    }

    const q = String(state.query || '').trim().toLowerCase();
    if (q) {
      const haystack = [item.title, item.categoryLabel, item.subLabel, item.place, item.dest, item.host.name, item.tags.join(' '), item.summary].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  }

  function filteredActivities() {
    return activities
      .map(effective)
      .filter(matches)
      .sort((a, b) => a.startTimestamp - b.startTimestamp || a._order - b._order);
  }

  /* ---------- 轮播内容 ---------- */

  function renderHero() {
    if (!heroTrack) return;
    const items = featuredIds.map(id => activities.find(item => item.id === id)).filter(Boolean);
    heroTrack.innerHTML = items.map((raw, index) => {
      const item = effective(raw);
      return [
        '<article class="hero-slide swiper-slide" data-hero-id="' + item.id + '" data-title="' + escapeHTML(item.title) + '">',
          '<div class="hero-media"><picture><img src="' + (item.imageMobile || item.image) + '" alt="' + escapeHTML(item.imageAlt) + '" width="960" height="540" style="object-position:' + item.imagePosition + '" ' + (index === 0 ? 'fetchpriority="high" loading="eager"' : 'loading="lazy"') + ' decoding="async"></picture></div>',
          '<span class="hero-scrim" aria-hidden="true"></span>',
          '<span class="hero-cat">' + escapeHTML(item.categoryLabel) + '</span>',
          '<div class="hero-content">',
            '<h2 class="hero-title">' + escapeHTML(item.title) + '</h2>',
            '<p class="hero-desc">' + escapeHTML(item.summary) + '</p>',
          '</div>',
          '<button class="hero-cta" type="button" data-open-activity="' + item.id + '" data-intent="join"><span>查看活动</span>' + icon('d-arrow') + '</button>',
        '</article>'
      ].join('');
    }).join('');
  }

  /* ---------- 分类与筛选控件 ---------- */

  function renderCategories() {
    if (!categoryTabs) return;
    categoryTabs.innerHTML = categories.map(category => (
      '<button class="category-tab' + (state.category === category.key ? ' is-active' : '') + '" type="button" data-category="' + category.key + '" aria-pressed="' + (state.category === category.key) + '"><span class="category-pill">' + category.label + '</span></button>'
    )).join('');
  }

  const menuDefs = [
    { key: 'status', trigger: statusToggle, menu: statusMenu, labelEl: statusLabel, labels: STATUS_FILTER_LABEL, defaultValue: 'all', title: '状态' },
    { key: 'distance', trigger: distanceToggle, menu: distanceMenu, labelEl: distanceLabel, labels: DISTANCE_LABEL, defaultValue: 'all', title: '附近' },
    { key: 'time', trigger: timeToggle, menu: timeMenu, labelEl: timeLabel, labels: TIME_LABEL, defaultValue: 'week', title: '时间' }
  ].filter(def => def.trigger && def.menu);

  function closeMenus(restoreFocus = false) {
    const previous = openMenu;
    menuDefs.forEach(def => {
      def.menu.hidden = true;
      def.trigger.setAttribute('aria-expanded', 'false');
    });
    openMenu = null;
    if (restoreFocus && previous) previous.trigger.focus();
  }

  function syncFilterUI() {
    menuDefs.forEach(def => {
      const value = state[def.key];
      if (def.labelEl) def.labelEl.textContent = def.labels[value];
      const active = value !== def.defaultValue;
      def.trigger.classList.toggle('has-value', active);
      def.trigger.setAttribute('aria-label', def.title + '：' + def.labels[value]);
      def.menu.querySelectorAll('[data-filter]').forEach(option => {
        option.setAttribute('aria-selected', String(option.dataset.value === value));
      });
    });
    if (filterActiveSummary) {
      if (state.time === 'custom' && state.customRange) {
        const start = state.customRange.start;
        const end = state.customRange.end;
        const days = rangeDayCount(start, end);
        filterActiveSummary.textContent = days > 1
          ? '已选日期：' + formatCN(start) + ' 至 ' + formatCN(end) + '（共 ' + days + ' 天）'
          : '已选日期：' + formatCN(start) + '（共 1 天）';
        filterActiveSummary.hidden = false;
      } else {
        filterActiveSummary.textContent = '';
        filterActiveSummary.hidden = true;
      }
    }
  }

  menuDefs.forEach(def => {
    def.trigger.addEventListener('click', event => {
      event.stopPropagation();
      const willOpen = openMenu !== def;
      closeMenus(false);
      if (!willOpen) return;
      def.menu.hidden = false;
      def.trigger.setAttribute('aria-expanded', 'true');
      openMenu = def;
      const selected = def.menu.querySelector('[aria-selected="true"]');
      if (selected) selected.focus({ preventScroll: true });
    });
    def.menu.addEventListener('click', event => {
      const option = event.target.closest('[data-filter]');
      if (!option) return;
      const filter = option.dataset.filter;
      const value = option.dataset.value;
      if (filter === 'time' && value === 'custom') {
        closeMenus(true);
        openTimeSheet();
        return;
      }
      state[filter] = value;
      closeMenus(true);
      syncFilterUI();
      renderList();
    });
  });

  document.addEventListener('click', event => {
    if (openMenu && !event.target.closest('.filter-control')) closeMenus(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && openMenu) {
      event.preventDefault();
      closeMenus(true);
    }
  });

  if (categoryTabs) {
    categoryTabs.addEventListener('click', event => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      state.category = button.dataset.category;
      renderCategories();
      renderList();
      const active = $('[data-category="' + state.category + '"]', categoryTabs);
      if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    });
  }

  /* ---------- 自定义日期：Flatpickr 连续日期区间（开始至结束） ---------- */

  function updateTimeSheetUI() {
    draftDates.sort((a, b) => a - b);
    const picked = draftDates.length;
    const count = picked >= 2 ? rangeDayCount(draftDates[0], draftDates[draftDates.length - 1]) : picked;
    if (timeApply) {
      timeApply.disabled = picked === 0;
      timeApply.textContent = picked ? '确定（' + count + ' 天）' : '确定';
    }
    if (timeSelected) {
      if (!picked) timeSelected.textContent = '还没有选择日期';
      else if (picked === 1) timeSelected.textContent = '已选：' + formatCN(draftDates[0]) + '（共 1 天）';
      else {
        const start = draftDates[0];
        const end = draftDates[draftDates.length - 1];
        timeSelected.textContent = '已选：' + formatCN(start) + ' 至 ' + formatCN(end) + '（共 ' + count + ' 天）';
      }
    }
  }

  function initCalendar() {
    const calendarEl = $('#customCalendar');
    if (!calendarEl || typeof window.flatpickr !== 'function') return;
    const locale = window.flatpickr.l10ns && window.flatpickr.l10ns.zh;
    picker = window.flatpickr(calendarEl, {
      inline: true,
      mode: 'range',
      dateFormat: 'Y-m-d',
      minDate: 'today',
      maxDate: new Date(Date.now() + 30 * DAY_MS),
      showMonths: 1,
      disableMobile: true,
      locale: locale || 'default',
      onChange(selectedDates) {
        draftDates = selectedDates.map(date => new Date(date.getTime()));
        updateTimeSheetUI();
      }
    });
  }

  function openTimeSheet() {
    if (!timeSheet) return;
    timeReturnFocus = timeToggle;
    if (state.time === 'custom' && state.customRange) {
      const start = state.customRange.start;
      const end = state.customRange.end;
      draftDates = dayKey(start) === dayKey(end)
        ? [new Date(start.getTime())]
        : [new Date(start.getTime()), new Date(end.getTime())];
    } else {
      draftDates = [];
    }
    if (picker) {
      if (draftDates.length) picker.setDate(draftDates, false);
      else picker.clear(false);
    }
    updateTimeSheetUI();
    closeMenus(false);
    if (typeof timeSheet.showModal === 'function') {
      if (!timeSheet.open) timeSheet.showModal();
    } else {
      timeSheet.setAttribute('open', '');
    }
    syncSheetScrollLock();
  }

  function closeTimeSheet() {
    if (!timeSheet) return;
    if (typeof timeSheet.close === 'function' && timeSheet.open) timeSheet.close();
    else timeSheet.removeAttribute('open');
    syncSheetScrollLock();
  }

  if (timeSheet) {
    timeSheet.addEventListener('close', () => {
      syncSheetScrollLock();
      const target = timeReturnFocus;
      timeReturnFocus = null;
      if (target && target.isConnected) {
        window.setTimeout(() => target.focus({ preventScroll: true }), 0);
      }
    });
    timeSheet.addEventListener('click', event => {
      if (event.target === timeSheet || event.target.closest('#timeClose')) {
        closeTimeSheet();
        return;
      }
      if (event.target.closest('#timeClear')) {
        draftDates = [];
        if (picker) picker.clear();
        updateTimeSheetUI();
        return;
      }
      if (event.target.closest('#timeApply')) {
        if (!draftDates.length) return;
        const pickedStart = draftDates[0];
        const pickedEnd = draftDates[draftDates.length - 1];
        const days = rangeDayCount(pickedStart, pickedEnd);
        state.time = 'custom';
        state.customRange = { start: new Date(pickedStart.getTime()), end: new Date(pickedEnd.getTime()) };
        closeTimeSheet();
        syncFilterUI();
        renderList();
        showToast(days > 1
          ? '已按 ' + formatCN(pickedStart) + ' 至 ' + formatCN(pickedEnd) + ' 筛选活动'
          : '已按 ' + formatCN(pickedStart) + ' 筛选活动');
      }
    });
  }

  /* ---------- 活动卡片 ---------- */

  function cardHTML(item) {
    const status = thisStatusLabel(item);
    const join = joinMeta(item);
    const isSaved = saved.has(item.id);
    const burst = Array.from({ length: 8 }, (_, index) => '<i style="--a:' + index * 45 + 'deg"></i>').join('');
    const starPath = 'M12 2.6l2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17.2l-5.72 3.01 1.09-6.37L2.74 9.33l6.4-.93L12 2.6Z';
    return [
      '<article class="feed-card" data-card-id="' + item.id + '" data-status="' + item.status + '">',
        '<div class="feed-cover" style="--img-pos:' + item.imagePosition + '">',
          '<img src="' + (item.imageSmall || item.image) + '" alt="' + escapeHTML(item.imageAlt) + '" width="720" height="450" loading="lazy" decoding="async">',
          '<span class="feed-scrim" aria-hidden="true"></span>',
          '<span class="feed-cat">' + escapeHTML(item.categoryLabel) + '</span>',
          '<div class="cover-actions">',
            '<button class="card-share" type="button" data-share="' + item.id + '" aria-label="分享活动：' + escapeHTML(item.title) + '" title="分享"><i class="iconfont icon-fenxiang" aria-hidden="true"></i></button>',
          '</div>',
          '<div class="feed-overlay">',
            '<div class="feed-title-row">',
              '<h2 class="feed-title"><a href="?activity=' + encodeURIComponent(item.id) + '" data-open-activity="' + item.id + '">' + escapeHTML(item.title) + '</a></h2>',
              '<span class="feed-status is-' + item.status + '">' + escapeHTML(status) + '</span>',
            '</div>',
            '<p class="feed-desc">' + escapeHTML(item.summary) + '</p>',
          '</div>',
        '</div>',
        '<div class="feed-body">',
          '<div class="feed-facts">',
            '<div class="feed-fact"><span class="fact-key">' + icon('d-clock') + '时间</span><span class="fact-val">' + escapeHTML(item.whenShort) + '</span></div>',
            '<div class="feed-fact"><span class="fact-key">' + icon('d-pin') + '目的地</span><span class="fact-val">' + escapeHTML(item.dest) + '</span></div>',
          '</div>',
          '<div class="match-host feed-host">',
            '<img src="' + item.host.avatar + '" alt="' + escapeHTML(item.host.name) + ' 头像" width="36" height="36" loading="lazy" decoding="async">',
            '<div class="match-host-copy">',
              '<div class="match-host-name"><b>' + escapeHTML(item.host.name) + '</b><span class="level-badge"><i class="iconfont icon-guanfangbanben" aria-hidden="true"></i><span>' + escapeHTML(item.host.level) + '</span></span></div>',
              '<div class="match-school">' + escapeHTML(schoolName(item.host)) + '</div>',
            '</div>',
      '<span class="match-verified" role="img" aria-label="学生认证"><i class="iconfont icon-shidirenzheng" aria-hidden="true"></i>学生认证</span>',
          '</div>',
          '<div class="feed-footer">',
            '<div class="feed-capacity">',
              '<span>已报名 ' + item.joined + '/' + item.total + ' 人</span>',
              '<progress max="' + item.total + '" value="' + item.joined + '" aria-label="' + escapeHTML(item.title + '：已报名 ' + item.joined + ' / ' + item.total + ' 人') + '">' + item.joined + ' / ' + item.total + '</progress>',
            '</div>',
            '<label class="c-like-jelly card-favorite feed-favorite" data-comp="like-jelly">',
              '<input type="checkbox" data-save="' + item.id + '" aria-label="收藏：' + escapeHTML(item.title) + '"' + (isSaved ? ' checked' : '') + '>',
              '<span class="lj-btn"><svg class="lj-star" viewBox="0 0 24 24" aria-hidden="true"><path d="' + starPath + '"></path></svg></span>',
              '<span class="lj-ring" aria-hidden="true"></span>',
              '<span class="lj-burst" aria-hidden="true">' + burst + '</span>',
            '</label>',
            '<button class="feed-join ' + join.cls + '" type="button" data-join="' + item.id + '"' + (join.disabled ? ' disabled' : '') + ' aria-label="' + escapeHTML(join.label + '：' + item.title) + '">' + escapeHTML(join.label) + '</button>',
          '</div>',
        '</div>',
      '</article>'
    ].join('');
  }

  function renderList() {
    if (!activityList) return;
    const list = filteredActivities();
    const query = state.query.trim();
    const hasFilter = state.category !== 'all' || state.status !== 'all' || state.distance !== 'all' || state.time !== 'week' || Boolean(query);

    activityList.innerHTML = list.map(cardHTML).join('');
    activityList.hidden = list.length === 0;
    emptyState.hidden = list.length > 0;
    listEnd.hidden = list.length === 0;

    if (resultCount) {
      resultCount.innerHTML = list.length
        ? (hasFilter ? '找到 <b>' + list.length + '</b> 场活动' : '共 <b>' + list.length + '</b> 场活动')
        : '没有找到符合条件的活动';
    }

    if (!list.length) {
      const emptyTitle = $('#emptyTitle');
      const emptyCopy = $('#emptyCopy');
      if (query) {
        emptyTitle.textContent = '没有找到「' + query + '」相关的活动';
        emptyCopy.textContent = '试试搜索目的地或发起人，也可以清空条件重新逛逛。';
      } else if (state.status === 'ended') {
        emptyTitle.textContent = '暂时没有已结束的活动';
        emptyCopy.textContent = '换个筛选状态，或把时间范围放宽一点，看看正在招募的局。';
      } else {
        emptyTitle.textContent = '暂时没有符合条件的活动';
        emptyCopy.textContent = '换个分类或放宽筛选条件，也可以自己发布一场活动。';
      }
    }
  }

  function renderAll() {
    renderCategories();
    syncFilterUI();
    renderList();
  }

  /* ---------- 统一搜索入口（独立搜索页） ---------- */
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (document.querySelector('dialog[open]')) return;
    if (timeSheet && timeSheet.open) return;
    if (searchLink) {
      event.preventDefault();
      window.location.href = searchLink.href;
    }
  });

  const emptyReset = $('#emptyReset');
  if (emptyReset) {
    emptyReset.addEventListener('click', () => {
      state.category = 'all';
      state.status = 'all';
      state.distance = 'all';
      state.time = 'week';
      state.customRange = null;
      state.query = '';
      if (picker) picker.clear();
      renderAll();
      showToast('已清空筛选条件，恢复全部活动');
    });
  }

  /* ---------- 收藏（果冻星标）与分享 ---------- */

  function setSavedButtonState(id, isSaved) {
    $$('input[data-save="' + id + '"]').forEach(input => { input.checked = isSaved; });
  }

  function toggleSaved(id, checked) {
    if (checked) saved.add(id);
    else saved.delete(id);
    writeStored(SAVED_KEY, Array.from(saved));
    setSavedButtonState(id, checked);
    const item = activities.find(activity => activity.id === id);
    showToast((checked ? '已收藏' : '已取消收藏') + (item ? '：' + item.title : ''));
  }

  /* ---------- 活动详情整页跳转与分享 ---------- */
  function detailUrlFor(id) {
    const url = new URL('./activity-detail.html', window.location.href);
    url.searchParams.set('activity', id);
    url.hash = '';
    return url.href;
  }

  function goToActivity(id, options = {}) {
    if (!id) return;
    const url = new URL(detailUrlFor(id));
    if (options.intent === 'join') url.searchParams.set('intent', 'join');
    window.location.href = url.href;
  }

  function shareItem(id) {
    const raw = activities.find(activity => activity.id === id);
    if (!raw || !window.JidaShare) return;
    const item = effective(raw);
    window.JidaShare.open({
      title: item.title,
      meta: item.categoryLabel + ' · ' + item.whenShort,
      url: detailUrlFor(id),
      fallbackSelector: '[data-card-id="' + id + '"] .card-share'
    });
  }

  /* 从详情页返回时同步收藏/报名状态；优先保持列表滚动位置 */
  function refreshPersistentState() {
    const latestSaved = readStored(SAVED_KEY, []);
    saved.clear();
    if (Array.isArray(latestSaved)) {
      latestSaved.filter(id => activities.some(item => item.id === id)).forEach(id => saved.add(id));
    }
    Object.keys(applications).forEach(key => delete applications[key]);
    const latestJoined = readStored(JOINED_KEY, {});
    activities.forEach(item => {
      if (latestJoined[item.id] === 'registered' || latestJoined[item.id] === 'waitlisted') applications[item.id] = latestJoined[item.id];
    });
    renderAll();
  }

  window.addEventListener('pageshow', event => {
    let backForward = false;
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      backForward = Boolean(nav && nav.type === 'back_forward');
    } catch (error) { backForward = false; }
    if (!event.persisted && !backForward) return;
    refreshPersistentState();
    /* 浏览器可能晚于 pageshow 还原表单控件；再次同步避免收藏勾选被旧状态覆盖 */
    window.setTimeout(refreshPersistentState, 80);
  });
  /* ---------- 全局事件代理 ---------- */

  document.addEventListener('change', event => {
    const input = event.target.closest('input[data-save]');
    if (!input) return;
    toggleSaved(input.dataset.save, input.checked);
  });

  document.addEventListener('click', event => {
    const share = event.target.closest('[data-share]');
    if (share) {
      event.preventDefault();
      event.stopPropagation();
      shareItem(share.dataset.share);
      return;
    }
    if (event.target.closest('.card-favorite')) return;
    const join = event.target.closest('[data-join]');
    if (join && !join.disabled) {
      event.preventDefault();
      goToActivity(join.dataset.join, { intent: 'join' });
      return;
    }
    const opener = event.target.closest('[data-open-activity]');
    if (opener) {
      event.preventDefault();
      goToActivity(opener.dataset.openActivity, { intent: opener.dataset.intent || 'view' });
      return;
    }
    const card = event.target.closest('.feed-card');
    if (card && !event.target.closest('button, input, label, a')) {
      goToActivity(card.dataset.cardId, { intent: 'view' });
    }
  });

  $$('[data-demo-tab]').forEach(tab => {
    tab.addEventListener('click', () => showToast(tab.dataset.demoTab + '功能待开发，敬请期待'));
  });

  /* ---------- 顶栏吸顶状态（与首页 app.js 同逻辑） ---------- */

  function syncTopbarSurface() {
    if (!topbar) return;
    const stickyTop = parseFloat(getComputedStyle(topbar).top);
    topbar.classList.toggle('is-stuck', window.scrollY > 0 && topbar.getBoundingClientRect().top <= stickyTop + 0.5);
    if (filterDock) {
      const dockTop = parseFloat(getComputedStyle(filterDock).top);
      filterDock.classList.toggle('is-stuck', window.scrollY > 0 && filterDock.getBoundingClientRect().top <= dockTop + 0.5);
    }
  }
  window.addEventListener('scroll', syncTopbarSurface, { passive: true });
  window.addEventListener('resize', syncTopbarSurface);
  window.addEventListener('pageshow', syncTopbarSurface);

  /* ---------- 初始化 ---------- */

  renderHero();
  renderAll();
  initCalendar();
  syncTopbarSurface();

  const initialActivity = new URLSearchParams(window.location.search).get('activity');
  if (initialActivity && activities.some(item => item.id === initialActivity)) {
    window.location.replace(detailUrlFor(initialActivity));
  }
})();
