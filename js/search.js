/* 即搭 · 通用搜索页逻辑
 * 独立整页（非底部弹窗），首页 / 活动发现页 / 快匹配页共用。
 * - 默认探索态：最近搜索、猜你想搜、大家正在搜
 * - 输入联想态：aria-combobox + listbox，键盘 ↑↓ / Enter / Esc
 * - 结果态：活动与快匹配严格分组，不混排；活动使用首页推荐卡，快匹配使用快匹配页双列卡
 * - 所有数据来自本地原型：discover-data 的 12 场活动 + 由 campus-data 既有急寻与快匹配生成规则得到的可响应条目
 */
(function () {
  'use strict';

  const data = window.JIDA_DISCOVER;
  if (!data || !Array.isArray(data.activities)) return;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const pad2 = value => String(value).padStart(2, '0');
  const HISTORY_KEY = 'jida.search.history.v1';
  const MAX_HISTORY = 8;
  const MAX_GENERATED_MATCHES = 16;
  const WAVE_LENGTH = 300000;
  const MATCH_SCENES = [
    ['出行', 'nearby-road', ['拼车去南京南站', '同行去地铁站', '骑行去羊山公园', '结伴去博物馆'], ['南京南站', '仙林中心站', '羊山公园', '南京博物院'], ['南门公交站', '东门停车区', '北门报刊亭']],
    ['娱乐', 'nearby-dinner', ['卡坦岛新手局', '组队玩阿瓦隆', '拼一桌三国杀', '一起推理海龟汤'], null, ['社团活动室', '学生活动中心', '校园咖啡馆']],
    ['运动', 'nearby-basketball', ['半场三对三', '一起练定点投篮', '约一轮罚球赛', '双人传球训练'], null, ['东区篮球场', '南苑球场', '体育馆副馆']],
    ['学习', 'nearby-study', ['互讲高数错题', '英语口语对练', '模拟考研面试', '一起复盘算法题'], null, ['图书馆研讨室', '教学楼讨论区', '书院共享空间']],
    ['兴趣', 'recommend', ['交换推理小说', '一起画校园速写', '交流手帐拼贴', '聊聊最近读的诗集'], null, ['书院阅读角', '艺术楼大厅', '大学生活动中心']]
  ];
  const MATCH_NAMES = ['子衿', '思齐', '阿澄', '小周', '知夏', '一帆', '阿宁', '若竹', '嘉树', '小陶', '舒言'];

  const HOT_POOLS = [
    ['篮球', '拼车', '看展', '桌游', '自习', 'Citywalk', '摄影', '音乐节'],
    ['栖霞山', '南京博物院', '图书馆', '火锅', '读书', '考研', '散步', '交换']
  ];
  const GUESS_SEEDS = ['周末远足', 'Citywalk', '剧本杀', '桌游', '看展', '摄影', '篮球', '自习', '读书', '火锅', '音乐节', '秋日校园'];

  const els = {
    app: $('#searchApp'), topbar: $('#searchTopbar'), back: $('#searchBack'), form: $('#searchForm'), box: $('#searchBox'), input: $('#searchInput'), clear: $('#searchClear'),
    explore: $('#searchExplore'), suggest: $('#searchSuggest'), suggestList: $('#suggestList'), suggestFoot: $('#suggestFoot'), results: $('#searchResults'),
    resultQuery: $('#resultQuery'), resultSummary: $('#resultSummary'), tabs: $('#searchTabs'), tabInk: $('#searchTabInk'), tabActivity: $('#searchTabActivity'), tabMatch: $('#searchTabMatch'),
    panels: $('#searchResultPanels'),
    activityGroup: $('#activityGroup'), activityResults: $('#activityResults'), activitySort: $('#activitySort'), activityMeta: $('#activityGroupMeta'), activityEmpty: $('#activityGroupEmpty'),
    matchGroup: $('#matchGroup'), matchResults: $('#matchResults'), matchSort: $('#matchSort'), matchMeta: $('#matchGroupMeta'), matchEmpty: $('#matchGroupEmpty'), matchFoot: $('.search-match-band__foot'), matchSentinel: $('#matchSentinel'), matchSentinelText: $('#matchSentinelText'),
    empty: $('#searchEmpty'), emptyQuery: $('#emptyQuery'), emptyChips: $('#emptyChips'), emptyReset: $('#emptyReset'),
    recentSection: $('#recentSection'), recentList: $('#recentList'), recentClear: $('#recentClear'), hotList: $('#hotList'), hotRefresh: $('#hotRefresh'), hotMore: $('#hotMore'), guessList: $('#guessList'),
    statActivities: $('#searchStatActivities'), statMatches: $('#searchStatMatches'), toast: $('#searchToast')
  };

  const state = {
    view: 'explore',
    input: '',
    query: '',
    committed: '',
    group: 'activity',
    activitySort: 'relevance',
    matchSort: 'relevance',
    from: '',
    hotPage: 0,
    hotExpanded: false,
    suggestions: [],
    activeSuggestion: -1,
    busyFly: false,
    matchPool: [],
    matchPoolIndex: 0,
    matchInstanceKey: 0,
    matchInstances: new Map(),
    matchFeedLoading: false,
    matchObserver: null,
    history: readHistory()
  };

  let activityRecords = [];
  let matchEntries = [];
  let matchRecords = [];
  let suggestionPool = [];
  let toastTimer = 0;
  let flyFallbackTimer = 0;
  let composing = false;

  /* ---------- 基础工具 ---------- */

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function normalizeQuery(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function lower(value) { return normalizeQuery(value).normalize('NFKC').toLowerCase(); }

  function fold(value) { return lower(value).replace(/[\s·•,，。.!！?？、:：;；\-—_/\\()（）【】\[\]「」『』"'“”‘’]+/g, ''); }

  function splitTerms(query) { return lower(query).split(' ').filter(Boolean); }

  function readHistory() {
    try {
      const raw = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      const seen = new Set();
      const list = [];
      for (const item of raw) {
        if (typeof item !== 'string') continue;
        const text = normalizeQuery(item);
        const key = lower(text);
        if (!text || seen.has(key)) continue;
        seen.add(key);
        list.push(text);
        if (list.length >= MAX_HISTORY) break;
      }
      return list;
    } catch (error) { return []; }
  }

  function saveHistory() {
    try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history)); } catch (error) { /* 存储不可用时仅本次会话有效 */ }
  }

  function rememberQuery(query) {
    const text = normalizeQuery(query);
    if (!text) return;
    const key = lower(text);
    state.history = [text, ...state.history.filter(item => lower(item) !== key)].slice(0, MAX_HISTORY);
    saveHistory();
    renderRecent();
  }

  function readJoined() {
    try {
      const stored = JSON.parse(window.localStorage.getItem('jida.discover.joined.v1') || '{}');
      return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch (error) { return {}; }
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove('is-on'), 2200);
  }

  function highlightHTML(text, query) {
    const source = String(text == null ? '' : text);
    const terms = splitTerms(query);
    if (!terms.length) return escapeHTML(source);
    const lowerSource = source.toLowerCase();
    const ranges = [];
    for (const term of terms) {
      if (!term) continue;
      let from = 0;
      while (from <= lowerSource.length) {
        const index = lowerSource.indexOf(term, from);
        if (index < 0) break;
        ranges.push([index, index + term.length]);
        from = index + Math.max(1, term.length);
      }
    }
    if (!ranges.length) return escapeHTML(source);
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const range of ranges) {
      const last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else merged.push([...range]);
    }
    let out = '';
    let cursor = 0;
    for (const [start, end] of merged) {
      out += escapeHTML(source.slice(cursor, start)) + '<mark>' + escapeHTML(source.slice(start, end)) + '</mark>';
      cursor = end;
    }
    return out + escapeHTML(source.slice(cursor));
  }

  function prefersLiteMotion() {
    return Boolean(window.SearchMotion && window.SearchMotion.lite());
  }

  /* ---------- 活动索引 ---------- */

  function buildActivityRecord(activity) {
    const hostName = (activity.host && activity.host.name) || '';
    const title = lower(activity.title);
    const project = lower(activity.project || activity.subLabel || '');
    const category = lower(activity.categoryLabel || '');
    const tags = (activity.tags || []).map(tag => ({ text: lower(tag), fold: fold(tag) }));
    const places = [activity.place, activity.dest].filter(Boolean).map(value => ({ text: lower(value), fold: fold(value) }));
    const descriptionText = [activity.summary, activity.description, activity.note].filter(Boolean).join(' ');
    const hay = [activity.title, activity.project, activity.subLabel, activity.categoryLabel, hostName, activity.place, activity.dest, activity.summary, activity.description, activity.note, ...(activity.tags || [])].filter(Boolean).join(' ');
    return {
      kind: 'activity', raw: activity,
      title, titleFold: fold(activity.title),
      projects: [{ text: project, fold: fold(project) }],
      categories: [category], tags, places, hosts: [lower(hostName)],
      descriptions: [{ text: lower(descriptionText), fold: fold(descriptionText) }],
      haystack: lower(hay), folded: fold(hay),
      start: Number(activity.startTimestamp) || 0
    };
  }

  /* ---------- 快匹配索引 ---------- */

  function formatDepartureLabel(value) {
    if (value instanceof Date) {
      const today = new Date();
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);
      const clock = pad2(value.getHours()) + ':' + pad2(value.getMinutes());
      if (value.toDateString() === today.toDateString()) return '今天 ' + clock;
      if (value.toDateString() === tomorrow.toDateString()) return '明天 ' + clock;
      return pad2(value.getMonth() + 1) + '-' + pad2(value.getDate()) + ' ' + clock;
    }
    return departure(value);
  }

  function buildMatchEntries(now = Date.now()) {
    if (typeof urgentMatches === 'undefined' || typeof demoEpoch === 'undefined') return [];
    const entries = [];
    const wave = Math.max(0, Math.floor((now - demoEpoch) / WAVE_LENGTH));
    urgentMatches.forEach((item, index) => {
      const deadline = demoDeadline(item, now);
      const windowMs = demoDuration(item) * 60000;
      entries.push({
        item, identity: item.id, baseEpoch: demoEpoch, deadline, window: windowMs,
        departure: formatDepartureLabel(item.start), position: index, source: 'fixture'
      });
    });

    let generated = 0;
    for (let i = 0; generated < MAX_GENERATED_MATCHES && i < 90; i += 1) {
      const [type, photo, topics, destinations, places] = MATCH_SCENES[i % MATCH_SCENES.length];
      const round = Math.floor(i / MATCH_SCENES.length);
      const topic = (round + i % MATCH_SCENES.length) % topics.length;
      const place = places[(Math.floor(round / topics.length) + topic) % places.length];
      const matched = 1 + i % 3;
      const duration = [5, 10, 20][Math.abs(i) % 3];
      const epoch = demoEpoch + wave * WAVE_LENGTH;
      const startAt = new Date(epoch + (20 + i % 90) * 60000);
      const item = {
        id: 'campus-' + wave + '-' + i, type, photo, place, title: topics[topic],
        destination: destinations ? destinations[topic] : place,
        author: MATCH_NAMES[(i * 7) % MATCH_NAMES.length],
        level: 'Lv.' + (2 + round % 4), matched,
        total: Math.min(maxMatchPeople, matched + 1 + round % 2),
        duration, start: startAt.toTimeString().slice(0, 5), seconds: duration * 60,
        fee: type === '出行' ? '按实际交通费用分摊' : '免费',
        note: place + '集合，到场后一起' + topics[topic] + '。'
      };
      const deadline = epoch + item.seconds * 1000;
      if (deadline <= now) continue;
      entries.push({
        item, identity: item.id + ':' + demoEpoch, baseEpoch: demoEpoch, deadline,
        window: item.seconds * 1000, departure: formatDepartureLabel(startAt),
        position: urgentMatches.length + i, source: 'generated'
      });
      generated += 1;
    }
    return entries;
  }

  function buildMatchRecord(entry) {
    const item = entry.item;
    const hay = [item.title, item.type, item.place, item.destination, item.author, item.note, item.project].filter(Boolean).join(' ');
    return {
      kind: 'match', raw: entry, entry,
      title: lower(item.title), titleFold: fold(item.title),
      projects: [{ text: lower(item.project || ''), fold: fold(item.project || '') }],
      categories: [lower(item.type || '')], tags: [],
      places: [item.place, item.destination].filter(Boolean).map(value => ({ text: lower(value), fold: fold(value) })),
      hosts: [lower(item.author || '')],
      descriptions: [{ text: lower(item.note || ''), fold: fold(item.note || '') }],
      haystack: lower(hay), folded: fold(hay),
      deadline: entry.deadline
    };
  }

  function rebuildMatchIndex(now = Date.now()) {
    matchEntries = buildMatchEntries(now);
    matchRecords = matchEntries.map(buildMatchRecord);
    if (els.statMatches) els.statMatches.textContent = String(matchEntries.length);
  }

  /* ---------- 相似度评分与查询 ---------- */

  function scoreRecord(record, query) {
    const terms = splitTerms(query);
    if (!terms.length) return 0;
    for (const term of terms) {
      const foldedTerm = fold(term);
      if (!record.haystack.includes(term) && !(foldedTerm && record.folded.includes(foldedTerm))) return 0;
    }
    const fullQuery = lower(query);
    const foldedQuery = fold(query);
    let score = 0;
    for (const term of terms) {
      const foldedTerm = fold(term);
      let termScore = 0;
      const titleExact = record.title === term || (foldedQuery && record.titleFold === foldedQuery);
      if (titleExact) termScore = 120;
      else if (record.title.startsWith(term)) termScore = 66;
      else if (record.title.includes(term) || (foldedTerm && record.titleFold.includes(foldedTerm))) termScore = 48;

      for (const project of record.projects) {
        if (!project.text) continue;
        if (project.text === term || (foldedTerm && project.fold === foldedTerm)) termScore = Math.max(termScore, 38);
        else if (project.text.includes(term) || (foldedTerm && project.fold.includes(foldedTerm))) termScore = Math.max(termScore, 24);
      }
      for (const category of record.categories) {
        if (category && category === term) termScore = Math.max(termScore, 28);
      }
      for (const tag of record.tags) {
        if (tag.text === term || (foldedTerm && tag.fold === foldedTerm)) termScore = Math.max(termScore, 30);
        else if (tag.text.includes(term) || (foldedTerm && tag.fold.includes(foldedTerm))) termScore = Math.max(termScore, 18);
      }
      for (const place of record.places) {
        if (!place.text) continue;
        if (place.text === term || (foldedTerm && place.fold === foldedTerm)) termScore = Math.max(termScore, 22);
        else if (place.text.includes(term) || (foldedTerm && place.fold.includes(foldedTerm))) termScore = Math.max(termScore, 16);
      }
      for (const host of record.hosts) {
        if (host && host.includes(term)) termScore = Math.max(termScore, 9);
      }
      for (const description of record.descriptions) {
        if ((description.text && description.text.includes(term)) || (foldedTerm && description.fold && description.fold.includes(foldedTerm))) termScore = Math.max(termScore, 7);
      }
      score += termScore;
    }
    if (foldedQuery && record.titleFold === foldedQuery) score += 60;
    if (terms.length > 1 && record.haystack.includes(fullQuery)) score += 20;
    return score;
  }

  function queryRecords(query, now = Date.now()) {
    const clean = normalizeQuery(query);
    if (!clean) return { query: '', activities: [], matches: [], aCount: 0, mCount: 0, total: 0 };
    const activities = [];
    for (const record of activityRecords) {
      const score = scoreRecord(record, clean);
      if (score > 0) activities.push({ record, score });
    }
    const matches = [];
    for (const record of matchRecords) {
      if (!record.entry || record.entry.deadline <= now) continue;
      const score = scoreRecord(record, clean);
      if (score > 0) matches.push({ record, entry: record.entry, score });
    }
    return { query: clean, activities, matches, aCount: activities.length, mCount: matches.length, total: activities.length + matches.length };
  }

  function countFor(query) {
    const result = queryRecords(query, Date.now());
    return { activities: result.aCount, matches: result.mCount, total: result.total };
  }

  function sortActivityResults(items) {
    const list = [...items];
    if (state.activitySort === 'soon') list.sort((a, b) => (a.record.start - b.record.start) || (b.score - a.score));
    else list.sort((a, b) => (b.score - a.score) || (a.record.start - b.record.start));
    return list;
  }

  function sortMatchResults(items) {
    const list = [...items];
    if (state.matchSort === 'soon') list.sort((a, b) => (a.entry.deadline - b.entry.deadline) || (b.score - a.score));
    else list.sort((a, b) => (b.score - a.score) || (a.entry.deadline - b.entry.deadline));
    return list;
  }

  /* ---------- 搜索联想池 ---------- */

  function buildSuggestionPool() {
    const seen = new Set();
    const pool = [];
    const add = (text, kind, weight) => {
      const clean = normalizeQuery(text);
      const key = lower(clean);
      if (!clean || seen.has(key)) return;
      seen.add(key);
      pool.push({ text: clean, kind: kind || '灵感', weight: Number(weight) || 0 });
    };
    ['篮球', '拼车', '看展', '桌游', '自习', 'Citywalk', '摄影', '音乐节', '栖霞山', '南京博物院'].forEach(word => add(word, '热搜', 82));
    data.activities.forEach(activity => {
      add(activity.project || activity.subLabel || '', '活动分类', 74);
      add(activity.title, '活动', 58);
      add(activity.categoryLabel, '分类', 42);
      (activity.tags || []).forEach(tag => add(tag, '活动标签', 50));
      add(activity.dest, '活动地点', 44);
      add(activity.place, '活动集合地', 32);
    });
    if (typeof urgentMatches !== 'undefined') {
      urgentMatches.forEach(item => {
        add(item.title, '快匹配', 56);
        add(item.type, '快匹配分类', 36);
        add(item.destination, '快匹配目的地', 38);
      });
    }
    return pool;
  }

  function buildSuggestions(raw) {
    const clean = normalizeQuery(raw);
    if (!clean) return [];
    const norm = lower(clean);
    const foldedQuery = fold(clean);
    const directCounts = countFor(clean);
    const list = [{
      text: clean, direct: true, kind: '搜索',
      sub: directCounts.total ? '活动 ' + directCounts.activities + ' 场 · 快匹配 ' + directCounts.matches + ' 条' : '暂无匹配，换个词试试',
      counts: directCounts
    }];
    const candidates = [];
    for (const item of suggestionPool) {
      const t = lower(item.text);
      const ft = fold(item.text);
      if (t === norm) continue;
      let rank = -1;
      if (t === norm || (foldedQuery && ft === foldedQuery)) rank = 100;
      else if (t.startsWith(norm) || (foldedQuery && ft.startsWith(foldedQuery))) rank = 80;
      else if (t.includes(norm) || (foldedQuery && ft.includes(foldedQuery))) rank = 52;
      if (rank < 0) continue;
      candidates.push({ ...item, rank: rank + item.weight * 0.01 + (t.length <= 7 ? 4 : 0) });
    }
    candidates.sort((a, b) => b.rank - a.rank || a.text.length - b.text.length);
    for (const candidate of candidates.slice(0, 5)) {
      const counts = countFor(candidate.text);
      if (!counts.total) continue;
      list.push({ ...candidate, direct: false, counts });
      if (list.length >= 6) break;
    }
    return list.slice(0, 6);
  }

  /* ---------- 视图切换 ---------- */

  function showOnly(view) {
    state.view = view;
    if (els.explore) els.explore.hidden = view !== 'explore';
    if (els.suggest) els.suggest.hidden = view !== 'suggest';
    if (els.results) els.results.hidden = view !== 'results';
    if (els.input) {
      els.input.setAttribute('aria-expanded', String(view === 'suggest'));
      if (view !== 'suggest') els.input.removeAttribute('aria-activedescendant');
    }
    if (view !== 'explore' && els.recentSection) { /* keep state, hidden by CSS through parent */ }
    if (view === 'explore') renderRecent();
  }

  function syncSearchBox() {
    if (!els.box || !els.input) return;
    const hasValue = Boolean(els.input.value);
    if (els.clear) els.clear.hidden = !hasValue;
    els.box.classList.toggle('is-active', document.activeElement === els.input || hasValue);
  }

  /* ---------- 最近搜索 / 热榜 / 猜你想搜 ---------- */

  function renderRecent() {
    if (!els.recentSection || !els.recentList) return;
    const hasHistory = state.history.length > 0;
    els.recentSection.hidden = !hasHistory;
    if (!hasHistory) {
      els.recentList.replaceChildren();
      return;
    }
    els.recentList.innerHTML = state.history.map((query, index) =>
      '<span class="search-recent-chip">' +
        '<button class="search-recent-chip__go" type="button" data-recent-go="' + index + '">' + escapeHTML(query) + '</button>' +
        '<button class="search-recent-chip__del" type="button" data-recent-del="' + index + '" aria-label="删除搜索记录：' + escapeHTML(query) + '">×</button>' +
      '</span>'
    ).join('');
  }

  function hotList(poolIndex) {
    const pool = HOT_POOLS[poolIndex % HOT_POOLS.length] || [];
    return pool.map(query => {
      const counts = countFor(query);
      return { query, counts };
    }).filter(item => item.counts.total > 0).sort((a, b) => b.counts.total - a.counts.total).slice(0, 8);
  }

  function renderHot() {
    if (!els.hotList) return;
    const allItems = hotList(state.hotPage);
    const items = state.hotExpanded ? allItems : allItems.slice(0, 5);
    els.hotList.innerHTML = items.map((item, index) => {
      const rank = index + 1;
      const badge = rank === 1 ? '<span class="search-hot-badge">热</span>' : rank === 2 ? '<span class="search-hot-badge">新</span>' : rank === 3 ? '<span class="search-hot-badge">荐</span>' : '';
      const meta = '活动 ' + item.counts.activities + ' · 快匹配 ' + item.counts.matches;
      return '<li><button class="search-hot-row" type="button" data-query="' + escapeHTML(item.query) + '" data-rank="' + rank + '" aria-label="搜索 ' + escapeHTML(item.query) + '，' + escapeHTML(meta) + '">' +
        '<span class="search-hot-rank" aria-hidden="true">' + pad2(rank) + '</span>' +
        '<span class="search-hot-main"><span class="search-hot-keyword">' + escapeHTML(item.query) + '</span>' + badge + '</span>' +
        '<span class="search-hot-meta">' + escapeHTML(meta) + '</span>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>' +
      '</button></li>';
    }).join('');
    if (els.hotMore) {
      els.hotMore.hidden = allItems.length <= 5;
      els.hotMore.setAttribute('aria-expanded', String(state.hotExpanded && allItems.length > 5));
      const label = els.hotMore.querySelector('span');
      if (label) label.textContent = state.hotExpanded ? '收起' : '查看更多';
    }
  }

  function renderGuess() {
    if (!els.guessList) return;
    const items = [];
    for (const word of GUESS_SEEDS) {
      const counts = countFor(word);
      if (counts.total > 0) items.push({ word, counts });
    }
    // 去重并保留真正有结果的词，最多 8 个
    const seen = new Set();
    const chosen = [];
    for (const item of items) {
      if (seen.has(lower(item.word))) continue;
      seen.add(lower(item.word));
      chosen.push(item);
      if (chosen.length >= 8) break;
    }
    els.guessList.innerHTML = chosen.map((item, index) =>
      '<button class="search-guess-chip" type="button" style="--i:' + index + '" data-query="' + escapeHTML(item.word) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.7c.6 4.5 4.8 8.7 9.3 9.3-4.5.6-8.7 4.8-9.3 9.3-.6-4.5-4.8-8.7-9.3-9.3 4.5-.6 8.7-4.8 9.3-9.3Z"/></svg>' +
        '<span>' + escapeHTML(item.word) + '</span>' +
      '</button>'
    ).join('');
  }

  function renderExploreLists() {
    renderRecent();
    renderHot();
    renderGuess();
    if (els.statActivities) els.statActivities.textContent = String(data.activities.length);
    if (els.statMatches) els.statMatches.textContent = String(matchEntries.length);
  }

  /* ---------- 联想态 ---------- */

  function renderSuggestions(raw) {
    const query = normalizeQuery(raw);
    if (!query) { state.suggestions = []; state.activeSuggestion = -1; return; }
    state.suggestions = buildSuggestions(query);
    state.activeSuggestion = -1;
    if (!els.suggestList) return;
    const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.6 4.6"/></svg>';
    const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
    els.suggestList.innerHTML = state.suggestions.map((item, index) => {
      const label = item.direct ? '搜索「' + escapeHTML(item.text) + '」' : highlightHTML(item.text, query);
      const meta = item.direct ? '' : (item.counts.activities ? '活动 ' + item.counts.activities : '') + (item.counts.activities && item.counts.matches ? ' · ' : '') + (item.counts.matches ? '快匹配 ' + item.counts.matches : '');
      return '<button class="search-suggest-item" type="button" role="option" id="searchSuggestOption' + index + '" aria-selected="false" data-suggest-index="' + index + '" data-query="' + escapeHTML(item.text) + '">' +
        '<span class="search-suggest-item__ico" aria-hidden="true">' + searchIcon + '</span>' +
        '<span class="search-suggest-item__main"><span class="search-suggest__keyword">' + label + '</span><span class="search-suggest-item__sub">' + escapeHTML(item.direct ? item.sub : item.kind) + '</span></span>' +
        (meta ? '<span class="search-suggest-item__meta">' + escapeHTML(meta) + '</span>' : '') + chevron +
      '</button>';
    }).join('');
    if (els.suggestFoot) els.suggestFoot.textContent = state.suggestions.length > 1 ? '选择联想词直接搜索，或按 Enter 搜索当前关键词。' : '按 Enter 搜索当前关键词；换个更宽泛的词可能更快找到。';
    if (els.input) els.input.removeAttribute('aria-activedescendant');
  }

  function updateSuggestionSelection() {
    if (!els.suggestList) return;
    $$('.search-suggest-item', els.suggestList).forEach((button, index) => {
      const selected = index === state.activeSuggestion;
      button.setAttribute('aria-selected', String(selected));
      if (selected) {
        button.scrollIntoView({ block: 'nearest' });
        if (els.input) els.input.setAttribute('aria-activedescendant', button.id);
      }
    });
    if (state.activeSuggestion < 0 && els.input) els.input.removeAttribute('aria-activedescendant');
  }

  function moveSuggestion(delta) {
    if (!state.suggestions.length) return;
    const length = state.suggestions.length;
    state.activeSuggestion = state.activeSuggestion < 0
      ? (delta > 0 ? 0 : length - 1)
      : (state.activeSuggestion + delta + length) % length;
    updateSuggestionSelection();
  }

  /* ---------- 结果卡片：活动复用首页 .feed-item ---------- */

  const ICON_CALENDAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M8 14h3v3H8z"/></svg>';
  const ICON_LEVEL = '<svg class="search-level-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="m8.7 13.4-1.4 7 4.7-2.4 4.7 2.4-1.4-7"/></svg>';

  function activityCardHTML(activity, index, joinedState) {
    const reg = joinedState[activity.id];
    const base = typeof activity.baseJoined === 'number' ? activity.baseJoined : activity.joined;
    const joined = Math.min(activity.total, base + (reg === 'registered' ? 1 : 0));
    const total = Math.max(1, Number(activity.total) || 1);
    const host = activity.host || {};
    const hostName = host.name || '同校同学';
    const hostLevel = host.level || 'Lv.3';
    const avatar = host.avatar || './assets/discover/avatar-center.webp';
    const when = activity.whenShort || `${activity.start || ''}-${activity.end || ''}`;
    const place = activity.place || activity.dest || '地点待定';
    const datetime = `${activity.dayKey || ''}T${activity.start || ''}`;
    const capacity = `已报名 ${joined}/${total}`;
    return '<a class="feed-item search-enter" style="--i:' + Math.min(index, 7) + '" href="./activity-detail.html?activity=' + encodeURIComponent(activity.id) + '">' +
      '<span class="feed-cover">' +
        '<img src="' + escapeHTML(activity.imageSmall || activity.image) + '" alt="' + escapeHTML(activity.imageAlt || activity.title + ' 活动封面') + '" width="720" height="450" loading="lazy" decoding="async">' +
        '<span class="feed-category">' + escapeHTML(activity.categoryLabel) + '</span>' +
      '</span>' +
      '<span class="feed-body">' +
        '<strong class="feed-title">' + escapeHTML(activity.title) + '</strong>' +
        '<span class="feed-time"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.3"/></svg><time datetime="' + escapeHTML(datetime) + '">' + escapeHTML(when) + '</time></span>' +
        '<span class="feed-place"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 6.4c0 3-4.5 6.5-4.5 6.5s-4.5-3.5-4.5-6.5a4.5 4.5 0 0 1 9 0Z"/><circle cx="8" cy="6.3" r="1.3"/></svg><span>' + escapeHTML(place) + '</span></span>' +
        '<span class="feed-capacity"><span>' + escapeHTML(capacity) + '</span><progress max="' + total + '" value="' + joined + '" aria-label="' + escapeHTML(capacity) + ' 人"></progress></span>' +
        '<span class="feed-host">' +
          '<span class="feed-avatar" aria-hidden="true" style="background: var(--activity-tint) url(\'' + escapeHTML(avatar) + '\') center / cover no-repeat;"></span>' +
          '<span class="feed-nickname">' + escapeHTML(hostName) + '</span>' +
          '<span class="feed-level level-badge">' + ICON_LEVEL + '<span>' + escapeHTML(hostLevel) + '</span></span>' +
        '</span>' +
      '</span>' +
    '</a>';
  }

  function renderActivityCards(sorted) {
    if (!els.activityResults) return;
    const joinedState = readJoined();
    const columns = ['', ''];
    sorted.forEach((item, index) => {
      columns[index % 2] += activityCardHTML(item.record.raw, index, joinedState);
    });
    els.activityResults.innerHTML = '<div>' + columns[0] + '</div><div>' + columns[1] + '</div>';
  }

  /* ---------- 结果卡片：快匹配复用首页「附近急寻」route-card，单列纵向无限续载 ---------- */

  function nearbyMatchCardHTML(entry, instanceKey, index) {
    const item = entry.item || {};
    const matched = Math.max(1, Math.min(Number(item.matched) || 1, Number(item.total) || 4));
    const total = Math.max(matched, Number(item.total) || matched);
    const remaining = Math.max(0, entry.deadline - Date.now());
    return '<article class="route-card search-route-card" style="--i:' + Math.min(index, 7) + '" data-match-key="' + escapeHTML(instanceKey) + '" data-match-id="' + escapeHTML(item.id) + '">' +
      '<div class="route-main">' +
        '<div>' +
          '<div class="route-credit">' +
            '<span class="route-tag">' + escapeHTML(item.type || '急寻') + '</span>' +
            '<small class="route-by">' + escapeHTML(item.author || '同校同学') + '</small>' +
            '<span class="route-level level-badge">' + ICON_LEVEL + '<span>' + escapeHTML(item.level || 'Lv.3') + '</span></span>' +
          '</div>' +
          '<strong>' + escapeHTML(item.title || '待定的急寻') + '</strong>' +
        '</div>' +
        '<img src="./assets/' + escapeHTML(item.photo) + '.jpg" alt="" loading="lazy" decoding="async">' +
      '</div>' +
      '<dl class="route-facts">' +
        '<div><dt>出发时间</dt><dd>' + escapeHTML(entry.departure || '待定') + '</dd></div>' +
        '<div><dt>已匹配 / 总数</dt><dd>' + matched + ' / ' + total + ' 人</dd></div>' +
        '<div><dt>目的地</dt><dd>' + escapeHTML(item.destination || '未填写') + '</dd></div>' +
      '</dl>' +
      '<div class="route-foot">' +
        '<span class="route-clock">限时响应　<time data-deadline="' + entry.deadline + '">' + countdown(remaining) + '</time></span>' +
        '<a class="route-details" href="./need.html?id=' + encodeURIComponent(item.id) + '" aria-label="查看急寻：' + escapeHTML(item.title || '急寻') + '">查看急寻 <span aria-hidden="true">›</span></a>' +
      '</div>' +
    '</article>';
  }

  function buildInfiniteMatchPool(sortedMatches) {
    const matched = sortedMatches.map(item => item.entry);
    const matchedIds = new Set(matched.map(entry => entry.item.id));
    const now = Date.now();
    const rest = matchEntries
      .filter(entry => entry.deadline > now && !matchedIds.has(entry.item.id))
      .sort((a, b) => a.deadline - b.deadline);
    return matched.concat(rest);
  }

  function resetMatchFeed() {
    state.matchPool = [];
    state.matchPoolIndex = 0;
    state.matchInstanceKey = 0;
    state.matchInstances = new Map();
    state.matchFeedLoading = false;
    if (els.matchResults) {
      els.matchResults.replaceChildren();
      els.matchResults.setAttribute('aria-busy', 'false');
    }
    if (els.matchSentinelText) els.matchSentinelText.textContent = '继续上滑，加载更多…';
  }

  function appendMatchBatch(count = 4) {
    if (!els.matchResults || !state.matchPool.length) return;
    const now = Date.now();
    if (state.matchPool.some(entry => entry.deadline <= now)) {
      rebuildMatchIndex(now);
      if (state.query) renderResults(state.query, { animate: false, orbit: false });
      return;
    }
    els.matchResults.setAttribute('aria-busy', 'true');
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      const entry = state.matchPool[state.matchPoolIndex % state.matchPool.length];
      state.matchPoolIndex += 1;
      const key = 'm' + state.matchInstanceKey;
      state.matchInstanceKey += 1;
      state.matchInstances.set(key, entry);
      const holder = document.createElement('div');
      holder.innerHTML = nearbyMatchCardHTML(entry, key, state.matchInstances.size - 1);
      if (holder.firstElementChild) fragment.append(holder.firstElementChild);
    }
    els.matchResults.append(fragment);
    els.matchResults.setAttribute('aria-busy', 'false');
    if (els.matchSentinelText) els.matchSentinelText.textContent = '继续上滑，加载更多…';
  }

  function renderMatchFeed(sortedMatches) {
    if (!els.matchResults) return;
    resetMatchFeed();
    state.matchPool = buildInfiniteMatchPool(sortedMatches);
    if (!state.matchPool.length) return;
    const initial = Math.max(1, Math.min(sortedMatches.length || 1, 6));
    appendMatchBatch(initial);
  }

  function requestMoreMatchCards() {
    if (state.matchFeedLoading || state.view !== 'results' || state.group !== 'match' || !currentResult || currentResult.mCount <= 0) return;
    if (!els.matchSentinel || els.matchSentinel.hidden) return;
    if (state.matchPool.some(entry => entry.deadline <= Date.now())) {
      rebuildMatchIndex(Date.now());
      if (state.query) renderResults(state.query, { animate: false, orbit: false });
      return;
    }
    const rect = els.matchSentinel.getBoundingClientRect();
    if (rect.top > window.innerHeight + 520) return;
    state.matchFeedLoading = true;
    if (els.matchSentinelText) els.matchSentinelText.textContent = '正在加载更多搭子…';
    window.setTimeout(() => {
      state.matchFeedLoading = false;
      if (state.view !== 'results' || state.group !== 'match' || !currentResult || currentResult.mCount <= 0) {
        if (els.matchSentinelText) els.matchSentinelText.textContent = '继续上滑，加载更多…';
        return;
      }
      appendMatchBatch(4);
      const next = els.matchSentinel ? els.matchSentinel.getBoundingClientRect() : null;
      if (next && next.top <= window.innerHeight + 520) requestMoreMatchCards();
    }, 90);
  }

  function openMatchEntry(entry) {
    if (!entry || !entry.item) return;
    try {
      sessionStorage.setItem('jida.qm.handoff', JSON.stringify({
        id: entry.item.id, identity: entry.identity, item: entry.item,
        departure: entry.departure, deadline: entry.deadline, window: entry.window, position: entry.position
      }));
    } catch (error) { /* 无法写 session 时详情页仍会尝试按 id 回落到内置急寻 */ }
    window.location.href = './need.html?id=' + encodeURIComponent(entry.item.id);
  }

  /* ---------- 结果态渲染 ---------- */

  let currentResult = null;

  function updateTabInk() {
    if (!els.tabs || !els.tabInk) return;
    const active = state.group === 'match' ? els.tabMatch : els.tabActivity;
    if (!active || els.tabs.hidden) { els.tabInk.style.opacity = '0'; return; }
    const tabsRect = els.tabs.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (!tabsRect.width || !rect.width) { els.tabInk.style.opacity = '0'; return; }
    const inkWidth = els.tabInk.offsetWidth || 34;
    const offset = rect.left - tabsRect.left + rect.width / 2 - inkWidth / 2;
    els.tabInk.style.opacity = '1';
    els.tabInk.style.transform = 'translateX(' + Math.max(0, offset).toFixed(1) + 'px)';
  }

  function updateTabs(result) {
    [els.tabActivity, els.tabMatch].filter(Boolean).forEach(tab => {
      const selected = tab.dataset.group === state.group;
      tab.hidden = false;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    if (els.tabs) els.tabs.hidden = result.total === 0;
    updateTabInk();
    window.requestAnimationFrame(updateTabInk);
  }

  function updatePanels() {
    if (!currentResult) return;
    if (els.activityGroup) els.activityGroup.hidden = !(currentResult.total > 0 && state.group === 'activity');
    if (els.matchGroup) els.matchGroup.hidden = !(currentResult.total > 0 && state.group === 'match');
    if (els.empty) els.empty.hidden = currentResult.total !== 0;
    if (els.panels) els.panels.hidden = false;
  }

  function renderEmpty(result) {
    if (els.emptyQuery) els.emptyQuery.textContent = result.query;
    if (els.emptyChips) {
      const pool = ['篮球', '拼车', '桌游', '看展', '摄影', '自习', 'Citywalk', '火锅'];
      const picked = [];
      for (const word of pool) {
        const counts = countFor(word);
        if (counts.total > 0 && !picked.includes(word)) picked.push(word);
        if (picked.length >= 4) break;
      }
      els.emptyChips.innerHTML = picked.map(word => '<button class="search-empty__chip" type="button" data-query="' + escapeHTML(word) + '">' + escapeHTML(word) + '</button>').join('');
    }
  }

  function updateSortButtons() {
    if (els.activitySort) {
      const label = state.activitySort === 'soon' ? '即将开始' : '综合排序';
      const span = els.activitySort.querySelector('span');
      if (span) span.textContent = label;
      els.activitySort.setAttribute('aria-label', '切换活动排序，当前' + label);
    }
    if (els.matchSort) {
      const label = state.matchSort === 'soon' ? '即将结束' : '综合排序';
      const span = els.matchSort.querySelector('span');
      if (span) span.textContent = label;
      els.matchSort.setAttribute('aria-label', '切换快匹配排序，当前' + label);
    }
  }

  function updateUrl() {
    const params = new URLSearchParams();
    if (state.from) params.set('from', state.from);
    if (state.committed) params.set('q', state.committed);
    if (state.committed && state.group) params.set('type', state.group);
    const queryString = params.toString();
    try { window.history.replaceState(null, '', './search.html' + (queryString ? '?' + queryString : '')); } catch (error) { /* file: 或受限环境忽略 URL 同步 */ }
  }

  function renderResults(query, { animate = false, orbit = false } = {}) {
    const clean = normalizeQuery(query);
    if (!clean) return;
    const raw = queryRecords(clean, Date.now());
    currentResult = raw;
    if (els.resultQuery) els.resultQuery.textContent = clean;
    if (els.resultSummary) {
      els.resultSummary.textContent = raw.total
        ? '找到 ' + raw.total + ' 条相关结果 · 活动 ' + raw.aCount + ' 场 · 快匹配 ' + raw.mCount + ' 条'
        : '暂时没有找到与「' + clean + '」相关的活动或快匹配';
    }
    if (raw.total === 0) {
      if (els.activityResults) els.activityResults.innerHTML = '';
      resetMatchFeed();
      renderEmpty(raw);
      if (els.activityGroup) els.activityGroup.hidden = true;
      if (els.matchGroup) els.matchGroup.hidden = true;
      if (els.matchSentinel) els.matchSentinel.hidden = true;
      if (els.empty) els.empty.hidden = false;
      if (els.panels) els.panels.hidden = false;
      if (els.tabs) els.tabs.hidden = true;
      updateTabs(raw);
      return;
    }
    // 不再有「全部」：默认活动优先；当前选中的分组没有结果时自动切到另一组
    if (state.group !== 'activity' && state.group !== 'match') state.group = 'activity';
    if (state.group === 'activity' && raw.aCount === 0 && raw.mCount > 0) state.group = 'match';
    else if (state.group === 'match' && raw.mCount === 0 && raw.aCount > 0) state.group = 'activity';
    if (els.empty) els.empty.hidden = true;
    if (els.panels) els.panels.hidden = false;
    const activitiesSorted = sortActivityResults(raw.activities);
    const matchesSorted = sortMatchResults(raw.matches);
    renderActivityCards(activitiesSorted);
    renderMatchFeed(matchesSorted);
    if (els.activityResults) els.activityResults.hidden = raw.aCount === 0;
    if (els.activityEmpty) els.activityEmpty.hidden = raw.aCount > 0;
    if (els.matchResults) els.matchResults.hidden = raw.mCount === 0;
    if (els.matchFoot) els.matchFoot.hidden = raw.mCount === 0;
    if (els.matchEmpty) els.matchEmpty.hidden = raw.mCount > 0;
    if (els.matchSentinel) els.matchSentinel.hidden = raw.mCount === 0;
    if (els.activityMeta) els.activityMeta.textContent = raw.aCount ? '找到 ' + raw.aCount + ' 场相关活动' : '暂时没有匹配的活动';
    if (els.matchMeta) els.matchMeta.textContent = raw.mCount ? ('找到 ' + raw.mCount + ' 条匹配 · 上滑加载更多') : '暂时没有等待中的快匹配';
    updateTabs(raw);
    updatePanels();
    updateSortButtons();
    if (state.group === 'match' && raw.mCount > 0) {
      window.requestAnimationFrame(() => requestMoreMatchCards());
    }
    if (orbit && raw.total > 0) {
      window.requestAnimationFrame(() => {
        if (!window.SearchMotion) return;
        const targets = [];
        const activityTarget = $('#activityGroup:not([hidden]) .search-group-icon') || (els.tabActivity && !els.tabActivity.hidden ? els.tabActivity : null);
        const matchTarget = $('#matchGroup:not([hidden]) .search-group-icon') || (els.tabMatch && !els.tabMatch.hidden ? els.tabMatch : null);
        if (raw.aCount && activityTarget) targets.push({ el: activityTarget, color: '#ff795c' });
        if (raw.mCount && matchTarget) targets.push({ el: matchTarget, color: '#c9f36a' });
        if (targets.length) window.SearchMotion.orbit(els.box, targets);
      });
    }
  }

  /* ---------- 提交 / 选择 / 清空 ---------- */

  function fireOrbitForCurrent() {
    if (!currentResult || !currentResult.total || !window.SearchMotion) return;
    const targets = [];
    const activityTarget = $('#activityGroup:not([hidden]) .search-group-icon') || (els.tabActivity && !els.tabActivity.hidden ? els.tabActivity : null);
    const matchTarget = $('#matchGroup:not([hidden]) .search-group-icon') || (els.tabMatch && !els.tabMatch.hidden ? els.tabMatch : null);
    if (currentResult.aCount && activityTarget) targets.push({ el: activityTarget, color: '#ff795c' });
    if (currentResult.mCount && matchTarget) targets.push({ el: matchTarget, color: '#c9f36a' });
    if (targets.length) window.SearchMotion.orbit(els.box, targets);
  }

  function commitSearch(rawQuery, { animate = true, remember = true } = {}) {
    const clean = normalizeQuery(rawQuery);
    if (!clean) return;
    window.SearchMotion && window.SearchMotion.cancelOrbit();
    state.busyFly = false;
    window.clearTimeout(flyFallbackTimer);
    state.committed = clean;
    state.query = clean;
    state.input = clean;
    if (els.input) { els.input.value = clean; els.input.setAttribute('aria-expanded', 'false'); els.input.removeAttribute('aria-activedescendant'); }
    if (els.clear) els.clear.hidden = false;
    if (remember) rememberQuery(clean);
    syncSearchBox();
    window.scrollTo(0, 0);
    renderResults(clean, { animate, orbit: false });
    showOnly('results');
    updateUrl();
    if (animate) window.requestAnimationFrame(() => fireOrbitForCurrent());
  }

  function activateKeyword(query, sourceEl) {
    const clean = normalizeQuery(query);
    if (!clean || state.busyFly) return;
    if (els.input) els.input.value = clean;
    syncSearchBox();
    if (!window.SearchMotion || prefersLiteMotion()) {
      commitSearch(clean, { animate: true });
      return;
    }
    state.busyFly = true;
    if (els.input) els.input.blur();
    window.SearchMotion.flyKeyword(sourceEl, els.input, clean, () => {
      state.busyFly = false;
      commitSearch(clean, { animate: true });
    });
  }

  function clearInput(focus = true) {
    window.SearchMotion && window.SearchMotion.cancelOrbit();
    state.busyFly = false;
    state.committed = '';
    state.query = '';
    state.input = '';
    if (els.input) { els.input.value = ''; els.input.removeAttribute('aria-activedescendant'); }
    if (els.clear) els.clear.hidden = true;
    state.suggestions = [];
    state.activeSuggestion = -1;
    syncSearchBox();
    showOnly('explore');
    updateUrl();
    if (focus && els.input) els.input.focus({ preventScroll: true });
  }

  function handleInput() {
    const raw = els.input ? els.input.value : '';
    state.input = raw;
    if (els.clear) els.clear.hidden = !raw;
    syncSearchBox();
    const clean = normalizeQuery(raw);
    if (!clean) {
      window.SearchMotion && window.SearchMotion.cancelOrbit();
      state.committed = '';
      state.query = '';
      showOnly('explore');
      updateUrl();
      return;
    }
    if (state.committed && lower(clean) === lower(state.committed)) {
      if (els.input) { els.input.value = state.committed; els.input.setAttribute('aria-expanded', 'false'); }
      showOnly('results');
      return;
    }
    showOnly('suggest');
    renderSuggestions(raw);
  }

  function shakeSearchBox() {
    if (!els.box) return;
    els.box.classList.remove('is-shake');
    void els.box.offsetWidth;
    els.box.classList.add('is-shake');
    window.setTimeout(() => els.box.classList.remove('is-shake'), 340);
  }

  /* ---------- 时钟与过期刷新 ---------- */

  function refreshCountdowns() {
    const now = Date.now();
    let expired = false;
    $$('#matchResults time[data-deadline]').forEach(time => {
      const deadline = Number(time.dataset.deadline);
      if (deadline <= now) expired = true;
    });
    if (expired) {
      rebuildMatchIndex(now);
      if (state.view === 'results' && state.query) {
        renderResults(state.query, { animate: false, orbit: false });
      } else if (state.view === 'explore') {
        renderHot();
        renderGuess();
      }
    }
    $$('#matchResults time[data-deadline]').forEach(time => {
      const deadline = Number(time.dataset.deadline);
      time.textContent = countdown(Math.max(0, deadline - Date.now()));
    });
  }

  /* ---------- 事件绑定 ---------- */

  function bindEvents() {
    // 顶栏吸顶细阴影：IntersectionObserver 哨兵，不用滚动监听
    if (els.topbar) {
      const sentinel = document.createElement('div');
      sentinel.className = 'search-top-sentinel';
      sentinel.setAttribute('aria-hidden', 'true');
      els.topbar.before(sentinel);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(entries => {
          const entry = entries[0];
          els.topbar.classList.toggle('is-stuck', !entry.isIntersecting);
        }, { rootMargin: '-1px 0px 0px 0px', threshold: 0 }).observe(sentinel);
      }
    }

    if (els.input) {
      els.input.addEventListener('focus', syncSearchBox);
      els.input.addEventListener('blur', syncSearchBox);
      els.input.addEventListener('compositionstart', () => { composing = true; });
      els.input.addEventListener('compositionend', () => { composing = false; handleInput(); });
      els.input.addEventListener('input', event => { if (composing || event.isComposing) return; handleInput(); });
      els.input.addEventListener('keydown', event => {
        if (composing || event.isComposing) return;
        if (state.view === 'suggest' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          moveSuggestion(event.key === 'ArrowDown' ? 1 : -1);
          return;
        }
        if (event.key === 'Enter' && state.view === 'suggest' && state.activeSuggestion >= 0) {
          event.preventDefault();
          const chosen = state.suggestions[state.activeSuggestion];
          if (chosen) { els.input.value = chosen.text; commitSearch(chosen.text, { animate: true }); }
          return;
        }
        if (event.key === 'Escape') {
          if (state.view === 'suggest' && state.activeSuggestion >= 0) {
            state.activeSuggestion = -1;
            updateSuggestionSelection();
          } else if (els.input.value) {
            event.preventDefault();
            clearInput(true);
          } else {
            els.input.blur();
          }
        }
      });
    }

    if (els.clear) els.clear.addEventListener('click', () => clearInput(true));

    if (els.form) els.form.addEventListener('submit', event => {
      event.preventDefault();
      if (state.busyFly) return;
      const clean = normalizeQuery(els.input ? els.input.value : '');
      if (!clean) {
        shakeSearchBox();
        showToast('输入关键词，搜一搜同频的活动与搭子');
        if (els.input) els.input.focus({ preventScroll: true });
        return;
      }
      els.input.blur();
      commitSearch(clean, { animate: true });
    });

    if (els.suggestList) els.suggestList.addEventListener('click', event => {
      const button = event.target.closest('[data-suggest-index]');
      if (!button) return;
      const item = state.suggestions[Number(button.dataset.suggestIndex)];
      if (!item) return;
      if (els.input) els.input.value = item.text;
      commitSearch(item.text, { animate: true });
    });

    if (els.suggestList) els.suggestList.addEventListener('pointermove', event => {
      const button = event.target.closest('[data-suggest-index]');
      if (!button) return;
      const index = Number(button.dataset.suggestIndex);
      if (index !== state.activeSuggestion) { state.activeSuggestion = index; updateSuggestionSelection(); }
    });

    if (els.back) els.back.addEventListener('click', () => {
      const fallback = state.from === 'match' ? './match.html' : state.from === 'discover' ? './discover.html' : './index.html';
      let sameOriginReferrer = false;
      try {
        if (document.referrer) sameOriginReferrer = new URL(document.referrer).origin === window.location.origin;
      } catch (error) { sameOriginReferrer = false; }
      if (sameOriginReferrer && window.history.length > 1) window.history.back();
      else window.location.href = fallback;
    });

    // 最近搜索 / 热榜 / 猜你想搜
    if (els.recentList) els.recentList.addEventListener('click', event => {
      const remove = event.target.closest('[data-recent-del]');
      if (remove) {
        const index = Number(remove.dataset.recentDel);
        state.history.splice(index, 1);
        saveHistory();
        renderRecent();
        showToast('已删除这条搜索记录');
        return;
      }
      const go = event.target.closest('[data-recent-go]');
      if (go) {
        const query = state.history[Number(go.dataset.recentGo)];
        if (query) activateKeyword(query, go);
      }
    });
    if (els.recentClear) els.recentClear.addEventListener('click', () => {
      state.history = [];
      saveHistory();
      renderRecent();
      showToast('已清空搜索历史');
    });

    if (els.hotList) els.hotList.addEventListener('click', event => {
      const row = event.target.closest('.search-hot-row');
      if (row && row.dataset.query) activateKeyword(row.dataset.query, row);
    });
    if (els.hotRefresh) els.hotRefresh.addEventListener('click', () => {
      state.hotPage = (state.hotPage + 1) % HOT_POOLS.length;
      state.hotExpanded = false;
      els.hotRefresh.classList.remove('is-spinning');
      void els.hotRefresh.offsetWidth;
      els.hotRefresh.classList.add('is-spinning');
      window.setTimeout(() => els.hotRefresh.classList.remove('is-spinning'), 620);
      renderHot();
    });
    if (els.hotMore) els.hotMore.addEventListener('click', () => {
      state.hotExpanded = !state.hotExpanded;
      renderHot();
    });

    if (els.guessList) els.guessList.addEventListener('click', event => {
      const chip = event.target.closest('.search-guess-chip');
      if (chip && chip.dataset.query) activateKeyword(chip.dataset.query, chip);
    });

    // 空态
    if (els.emptyChips) els.emptyChips.addEventListener('click', event => {
      const chip = event.target.closest('.search-empty__chip');
      if (chip && chip.dataset.query) activateKeyword(chip.dataset.query, chip);
    });
    if (els.emptyReset) els.emptyReset.addEventListener('click', () => clearInput(true));

    // 结果分组 tabs
    const tabButtons = [els.tabActivity, els.tabMatch].filter(Boolean);
    tabButtons.forEach(tab => {
      tab.addEventListener('click', () => {
        state.group = tab.dataset.group;
        updateTabs(currentResult || { total: 0, aCount: 0, mCount: 0 });
        updatePanels();
        updateUrl();
        if (state.group === 'match') window.requestAnimationFrame(() => requestMoreMatchCards());
      });
      tab.addEventListener('keydown', event => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        let index = tabButtons.indexOf(tab);
        if (event.key === 'ArrowRight') index = (index + 1) % tabButtons.length;
        else if (event.key === 'ArrowLeft') index = (index - 1 + tabButtons.length) % tabButtons.length;
        else if (event.key === 'Home') index = 0;
        else if (event.key === 'End') index = tabButtons.length - 1;
        const next = tabButtons[index];
        if (next) {
          next.focus();
          state.group = next.dataset.group;
          updateTabs(currentResult);
          updatePanels();
          updateUrl();
          if (state.group === 'match') window.requestAnimationFrame(() => requestMoreMatchCards());
        }
      });
    });
    window.addEventListener('resize', updateTabInk, { passive: true });

    // 排序
    if (els.activitySort) els.activitySort.addEventListener('click', () => {
      state.activitySort = state.activitySort === 'relevance' ? 'soon' : 'relevance';
      if (state.query) renderResults(state.query, { animate: false, orbit: false });
      else updateSortButtons();
    });
    if (els.matchSort) els.matchSort.addEventListener('click', () => {
      state.matchSort = state.matchSort === 'relevance' ? 'soon' : 'relevance';
      if (state.query) renderResults(state.query, { animate: false, orbit: false });
      else updateSortButtons();
    });

    // 快匹配卡片：复用首页「附近急寻」样式；整卡由 .route-details::after 覆盖，点击时先写入交接再跳转
    if (els.matchResults) els.matchResults.addEventListener('click', event => {
      const card = event.target.closest('.route-card');
      if (!card) return;
      const entry = state.matchInstances.get(card.dataset.matchKey);
      if (!entry) return;
      event.preventDefault();
      openMatchEntry(entry);
    });

    // 单列纵向无限滚动：接近底部时续载下一批；IntersectionObserver 不可用时退回 scroll 事件
    if (els.matchSentinel) {
      if ('IntersectionObserver' in window) {
        state.matchObserver = new IntersectionObserver(entries => {
          if (!entries.some(entry => entry.isIntersecting)) return;
          requestMoreMatchCards();
        }, { root: null, rootMargin: '0px 0px 520px 0px', threshold: 0 });
        state.matchObserver.observe(els.matchSentinel);
      } else {
        window.addEventListener('scroll', () => requestMoreMatchCards(), { passive: true });
      }
    }

    // 全局 / 聚焦搜索
    document.addEventListener('keydown', event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (document.querySelector('dialog[open]')) return;
      if (els.input) { event.preventDefault(); els.input.focus(); }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      refreshCountdowns();
    });

    window.addEventListener('storage', event => {
      if (event.key === HISTORY_KEY) { state.history = readHistory(); renderRecent(); }
    });

    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      state.history = readHistory();
      window.SearchMotion && window.SearchMotion.cancelOrbit();
      rebuildMatchIndex(Date.now());
      if (state.view === 'results' && state.query) renderResults(state.query, { animate: false, orbit: false });
      else if (state.view === 'explore') { renderRecent(); renderHot(); renderGuess(); }
    });
  }

  /* ---------- 初始化 ---------- */

  function initFromLocation() {
    const params = new URLSearchParams(window.location.search);
    const from = params.get('from') || '';
    state.from = ['home', 'discover', 'match'].includes(from) ? from : '';
    const type = params.get('type') || '';
    state.group = type === 'match' ? 'match' : 'activity';
    const query = normalizeQuery(params.get('q') || '');
    if (query) {
      if (els.input) els.input.value = query;
      commitSearch(query, { animate: false, remember: true });
    } else {
      showOnly('explore');
      syncSearchBox();
    }
  }

  function init() {
    activityRecords = data.activities.map(buildActivityRecord);
    rebuildMatchIndex(Date.now());
    suggestionPool = buildSuggestionPool();
    bindEvents();
    renderExploreLists();
    if (els.explore) {
      window.requestAnimationFrame(() => els.explore.classList.add('is-animated'));
    }
    initFromLocation();
    window.setInterval(refreshCountdowns, 1000);
    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches && !state.committed) {
      window.setTimeout(() => { if (els.input && state.view === 'explore') els.input.focus({ preventScroll: true }); }, 280);
    }
  }

  init();
})();
