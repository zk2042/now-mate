/* ============================================================================
   JIDA · 搭子档案（Member Dossier）
   匹配结果页「查看更多」打开的右侧全屏档案页 + 照片查看器。

   数据都来自 MatchView.profile() 传入的搭子对象；真实字段优先，只有
   缺少资料的候选人用 demoData() 补齐模拟的活动、评价与照片。
   所有展示时间统一格式化为 yyyy-MM-dd HH:mm；活动模式读取各自的 mode，
   不再根据文本推测快 / 慢匹配。
   ========================================================================== */
(() => {
  'use strict';

  const qm = window.QMSession;
  const drawer = document.getElementById('memberDrawer');
  const content = document.getElementById('memberDrawerContent');
  const chrome = document.getElementById('dossierChrome');
  const modeSlot = document.getElementById('drawerModeTag');
  const closeButton = document.getElementById('drawerClose');
  const topButton = document.getElementById('drawerTop');
  const title = document.getElementById('memberDrawerTitle');
  const titlePerson = document.getElementById('drawerPersonName');
  const viewer = document.getElementById('photoViewer');
  if (!drawer || !content || !viewer) return;

  document.documentElement.classList.add('has-js');

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReduced = () => reducedQuery.matches;
  const isLite = () => document.body.classList.contains('qm-lite');
  const motionOff = () => prefersReduced() || isLite();
  const pad = value => String(value).padStart(2, '0');

  const photoStage = document.getElementById('photoStage');
  const photoStageWrap = document.getElementById('photoStageWrap');
  const photoClose = document.getElementById('photoClose');
  const photoPrev = document.getElementById('photoPrev');
  const photoNext = document.getElementById('photoNext');
  const photoDots = document.getElementById('photoDots');
  const photoCaption = document.getElementById('photoCaption');
  const photoError = document.getElementById('photoError');

  const PHOTO_TAG = 'photo';
  const MORE_TAG = 'more-reviews';
  const ACTIVITY_MORE_TAG = 'more-activities';
  const HELPFUL_TAG = 'helpful';

  /* ---------- 时间与模式 -------------------------------------------------- */

  function toDate(value) {
    if (value == null || value === '' || value === 0 || value === '0') return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value === 'number') {
      const date = new Date(value < 1e11 ? value * 1000 : value);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const text = String(value).trim();
    if (!text) return null;
    if (/^\d{10,13}$/.test(text)) {
      const number = Number(text);
      const date = new Date(text.length === 10 ? number * 1000 : number);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    // 带时区的 ISO 交给浏览器解析；否则按本地时间处理 yyyy-MM-dd HH:mm。
    const parsed = /T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) || /GMT|UTC/i.test(text) ? new Date(text) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) return parsed;
    const match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (match) {
      const date = new Date(+match[1], +match[2] - 1, +match[3], +(match[4] || 0), +(match[5] || 0));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const fallback = new Date(text);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  function formatDateTime(value) {
    const date = toDate(value);
    if (!date) return '';
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  /** 只解析显式模式；未知或缺失返回 null，避免把旧记录硬说成快 / 慢匹配。 */
  function parseMode(value) {
    if (value == null || value === '') return null;
    const text = String(value).trim();
    if (!text) return null;
    if (/slow|慢|activity|活动/i.test(text)) return 'slow';
    if (/fast|快/i.test(text)) return 'fast';
    return null;
  }

  function normalizeMode(value, fallback = 'fast') {
    return parseMode(value) || fallback;
  }

  const STATUS_MAP = {
    completed: '已成局', success: '已成局', done: '已成局', 已成局: '已成局',
    partial: '部分成行', 部分成行: '部分成行',
    canceled: '已取消', cancelled: '已取消', 已取消: '已取消',
    pending: '待开始', 待开始: '待开始',
    open: '招募中', 招募中: '招募中'
  };

  function normalizeStatus(value) {
    if (value == null || value === '') return '';
    const key = String(value).trim();
    return STATUS_MAP[key] || STATUS_MAP[key.toLowerCase()] || key;
  }

  const isDoneStatus = status => !/未|待|失败|取消/.test(status) && /已成局|成局|完成|成功/.test(status);

  /* ---------- DOM 小工具 -------------------------------------------------- */

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }

  function icon(name, extraClass) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', `ic${extraClass ? ` ${extraClass}` : ''}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
  }

  function rise(element, index) {
    element.dataset.rise = '';
    element.style.setProperty('--i', String(index || 0));
    return element;
  }

  const firstChar = name => Array.from(String(name || '搭').trim())[0] || '搭';

  function avatarBox(src, name, className, eager) {
    const box = node('span', className);
    box.dataset.initial = firstChar(name);
    if (!src) return box;
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    image.loading = eager ? 'eager' : 'lazy';
    image.src = src;
    image.addEventListener('error', () => image.remove(), { once: true });
    box.append(image);
    return box;
  }

  function modeLabel(mode) {
    return normalizeMode(mode) === 'slow' ? '慢匹配' : '快匹配';
  }

  function modeTag(mode, extraClass) {
    const normalized = normalizeMode(mode);
    const tag = node('span', `dossier-mode dossier-mode--${normalized}${extraClass ? ` ${extraClass}` : ''}`);
    tag.append(icon(normalized === 'fast' ? 'zap' : 'hourglass'), node('span', '', modeLabel(normalized)));
    return tag;
  }

  /* ---------- 模拟资料（缺少真实字段时使用） ------------------------------ */

  const DEMO_ACTIVITY_SEEDS = [
    { title: '图书馆周末自习', role: '参与', mode: 'fast', daysAgo: 2, hour: 14, minute: 30 },
    { title: '校园日落散步', role: '发起', mode: 'slow', daysAgo: 9, hour: 17, minute: 10 },
    { title: '仙林南门拼车去南京南站', role: '参与', mode: 'fast', daysAgo: 16, hour: 16, minute: 40 },
    { title: '新手桌游局·阿瓦隆', role: '参与', mode: 'slow', daysAgo: 23, hour: 19, minute: 0 },
    { title: '期末周咖啡馆互助自习', role: '发起', mode: 'fast', daysAgo: 30, hour: 10, minute: 0 },
    { title: '秋日校园摄影散步', role: '参与', mode: 'slow', daysAgo: 37, hour: 15, minute: 30 },
    { title: '晚场篮球半场 2V2', role: '参与', mode: 'fast', daysAgo: 44, hour: 17, minute: 20 }
  ];

  const DEMO_REVIEW_SEEDS = [
    {
      reviewer: '阿澄', avatar: 'nearby-study', activity: '图书馆周末自习', mode: 'fast',
      daysAgo: 2, hour: 18, minute: 42, rating: 5, helpful: 12,
      tags: ['守时靠谱', '提前确认', '沟通清楚'],
      text: '出发前会提前确认座位和楼层，到了还帮大家占了靠窗的位置，细节拉满。'
    },
    {
      reviewer: '思齐', avatar: 'nearby-road', activity: '校园日落散步', mode: 'slow',
      daysAgo: 9, hour: 20, minute: 5, rating: 5, helpful: 9,
      tags: ['好商量', '相处自然', '有耐心'],
      text: '第一次见面也不尴尬，时间和路线都很好商量，拍照也很有耐心。'
    },
    {
      reviewer: '一帆', avatar: 'nearby-basketball', activity: '仙林南门拼车去南京南站', mode: 'fast',
      daysAgo: 16, hour: 19, minute: 20, rating: 5, helpful: 8,
      tags: ['守时靠谱', '沟通清楚', '会提醒'],
      text: '守时，集合前会提前确认位置，沟通清楚。路上还提醒我别忘带身份证。'
    },
    {
      reviewer: '若竹', avatar: 'nearby-dinner', activity: '新手桌游局·阿瓦隆', mode: 'slow',
      daysAgo: 23, hour: 22, minute: 10, rating: 5, helpful: 6,
      tags: ['会照顾人', '讲解清楚', '不催人'],
      text: '很会照顾新手的体验，规则讲得清楚，也不会因为出错催人。'
    },
    {
      reviewer: '嘉树', avatar: 'avatar', activity: '期末周咖啡馆互助自习', mode: 'fast',
      daysAgo: 30, hour: 12, minute: 50, rating: 4, helpful: 5,
      tags: ['计划周全', '愿意分享', '守时靠谱'],
      text: '计划做得很好，提前订好了位置，还会主动分享复习资料。'
    },
    {
      reviewer: '雨桐', avatar: 'recommend', activity: '秋日校园摄影散步', mode: 'slow',
      daysAgo: 37, hour: 18, minute: 15, rating: 5, helpful: 4,
      tags: ['会照顾人', '相处自然', '好商量'],
      text: '很会找角度，也会照顾走得慢的同学，轻松又舒服的一次同行。'
    },
    {
      reviewer: '阿远', avatar: 'hero-campus', activity: '晚场篮球半场 2V2', mode: 'fast',
      daysAgo: 44, hour: 20, minute: 30, rating: 5, helpful: 3,
      tags: ['守时靠谱', '有耐心', '愿意分享'],
      text: '打球很拼但很友好，队友失误也会鼓励，下次还想一起。'
    },
    {
      reviewer: '小许', avatar: 'nearby-study', activity: '新手桌游局·阿瓦隆', mode: 'slow',
      daysAgo: 23, hour: 21, minute: 5, rating: 5, helpful: 2,
      tags: ['相处自然', '会照顾人', '沟通清楚'],
      text: '第二次一起玩也很合拍，会主动补位，气氛很轻松。'
    }
  ];

  const DEMO_PHOTOS = [
    ['nearby-study', 'nearby-road', 'nearby-dinner'],
    ['nearby-basketball', 'recommend', 'nearby-road'],
    ['nearby-basketball', 'recommend', 'nearby-study']
  ];

  const DEMO_COUNTS = [
    { completedMatches: 8, punctualityRate: 96, creditScore: 98 },
    { completedMatches: 6, punctualityRate: 94, creditScore: 97 },
    { completedMatches: 12, punctualityRate: 98, creditScore: 99 }
  ];

  function demoDate(daysAgo, hour, minute) {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute, 0, 0);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  /**
   * 候选人使用同一组校园场景，但轮换顺序、照片与指标，避免千人一面。
   * 评价只从「当前档案本人以外」的同行者里选，并只引用公开足迹里的活动，
   * 避免出现自己评价自己、或评价里出现档案中没有的活动。
   */
  function demoData(index = 0, personName = '', completedOverride = null) {
    const safeIndex = Math.abs(Number(index) || 0);
    const offset = safeIndex % DEMO_ACTIVITY_SEEDS.length;
    const dayShift = safeIndex % 3;
    const rotate = list => list.map((_, position) => list[(position + offset) % list.length]);
    const byNewest = (a, b) => (toDate(b.date)?.getTime() || 0) - (toDate(a.date)?.getTime() || 0);
    const selfName = String(personName || '').trim();

    const baseMetrics = DEMO_COUNTS[safeIndex % DEMO_COUNTS.length];
    const overrideCount = completedOverride == null || completedOverride === '' ? NaN : Number(completedOverride);
    const metrics = Number.isFinite(overrideCount) && overrideCount > 0
      ? { ...baseMetrics, completedMatches: Math.round(overrideCount) }
      : baseMetrics;
    // 公开的足迹条数不超过历史成局数，避免出现「历史成局 3 次」却列出 7 条记录。
    const activityLimit = Number.isFinite(metrics.completedMatches)
      ? Math.max(1, Math.min(DEMO_ACTIVITY_SEEDS.length, metrics.completedMatches))
      : DEMO_ACTIVITY_SEEDS.length;
    const activities = rotate(DEMO_ACTIVITY_SEEDS).map(seed => ({
      title: seed.title,
      role: seed.role,
      mode: seed.mode,
      status: '已成局',
      date: demoDate(seed.daysAgo + dayShift, seed.hour, seed.minute)
    })).sort(byNewest).slice(0, activityLimit);
    const visibleTitles = new Set(activities.map(activity => activity.title));

    const reviews = rotate(DEMO_REVIEW_SEEDS)
      .filter(seed => visibleTitles.has(seed.activity) && seed.reviewer !== selfName)
      .map(seed => ({
        reviewer: seed.reviewer,
        reviewerAvatar: `./assets/${seed.avatar}.jpg`,
        activity: seed.activity,
        mode: seed.mode,
        date: demoDate(seed.daysAgo + dayShift, seed.hour, seed.minute),
        rating: seed.rating,
        helpful: seed.helpful,
        tags: seed.tags.slice(),
        text: seed.text
      })).sort(byNewest);

    const photos = (DEMO_PHOTOS[safeIndex % DEMO_PHOTOS.length] || [])
      .map(name => `./assets/${name}.jpg`);
    return { activities, reviews, realPhotos: photos, ...metrics };
  }

  /* ---------- 数据规范化 -------------------------------------------------- */

  const TAG_LEXICON = [
    { label: '守时靠谱', test: /守时|准时|提前到|按时/ },
    { label: '沟通清楚', test: /沟通|说清楚|讲清楚|同步|提醒/ },
    { label: '会照顾人', test: /照顾|耐心|不尴尬|帮大家|不催/ },
    { label: '好商量', test: /好商量|商量|灵活|合拍/ },
    { label: '计划周全', test: /计划|路线|安排|准备|订好/ },
    { label: '相处自然', test: /自然|轻松|舒服|友好/ }
  ];

  function deriveTags(text) {
    const source = String(text || '');
    return TAG_LEXICON.filter(item => item.test.test(source)).map(item => item.label).slice(0, 3);
  }

  function normalizeActivities(profile) {
    const list = Array.isArray(profile.activities) ? profile.activities : [];
    const mapped = list.map((raw, index) => {
      const activity = typeof raw === 'string' ? { title: raw } : (raw && typeof raw === 'object' ? raw : {});
      const dateValue = toDate(activity.date ?? activity.occurredAt ?? activity.time ?? activity.start ?? activity.createdAt ?? null);
      const status = normalizeStatus(activity.status ?? activity.statusText ?? '');
      return {
        key: String(activity.id || `activity-${index}`),
        title: String(activity.title || activity.name || activity.activity || '同行活动'),
        role: String(activity.role || '参与'),
        // 记录级模式只认真实字段；缺失时保持 null，不用页面上下文硬补。
        mode: parseMode(activity.mode ?? activity.matchMode ?? activity.activityMode),
        date: dateValue,
        dateText: dateValue ? formatDateTime(dateValue) : '',
        iso: dateValue ? dateValue.toISOString() : '',
        status,
        done: isDoneStatus(status),
        stamp: dateValue ? dateValue.getTime() : 0
      };
    });
    return mapped.sort((a, b) => b.stamp - a.stamp);
  }

  function normalizeReviews(profile, activities) {
    const list = Array.isArray(profile.reviews) ? profile.reviews : [];
    const activityModes = new Map(activities.filter(item => item.mode).map(item => [item.title, item.mode]));
    const mapped = list.map((raw, index) => {
      const review = typeof raw === 'string' ? { text: raw } : (raw && typeof raw === 'object' ? raw : {});
      const author = review.author && typeof review.author === 'object' ? review.author : {};
      const reviewerObject = review.reviewer && typeof review.reviewer === 'object' ? review.reviewer : {};
      const reviewer = String(
        review.reviewerName || reviewerObject.nickname || reviewerObject.name ||
        author.nickname || author.name ||
        (typeof review.reviewer === 'string' ? review.reviewer : '') || '同行同学'
      );
      const avatar = review.reviewerAvatar || review.avatar || reviewerObject.avatar || author.avatar || '';
      const activityRaw = review.activityName || (typeof review.activity === 'string' ? review.activity : review.activity && review.activity.title) || '';
      const activity = String(activityRaw || '同行活动');
      const text = String(review.text || review.content || review.comment || review.review || '').trim();
      const dateValue = toDate(review.date ?? review.createdAt ?? review.time ?? review.occurredAt ?? null);
      const ratingNumber = review.rating == null || review.rating === '' ? null : Number(review.rating);
      const helpfulNumber = review.helpful == null || review.helpful === '' ? null : Number(review.helpful);
      let tags = Array.isArray(review.tags) ? review.tags.map(item => String(item).trim()).filter(Boolean) : [];
      if (!tags.length) tags = deriveTags(text);
      const explicitMode = review.mode ?? review.matchMode ?? review.activityMode ?? (review.activity && review.activity.mode);
      return {
        id: String(review.id || `review-${index}`),
        reviewer,
        avatar,
        activity,
        mode: parseMode(explicitMode) ?? activityModes.get(activity) ?? null,
        text,
        date: dateValue,
        dateText: dateValue ? formatDateTime(dateValue) : '',
        iso: dateValue ? dateValue.toISOString() : '',
        rating: ratingNumber != null && Number.isFinite(ratingNumber) ? Math.min(5, Math.max(0, ratingNumber)) : null,
        helpful: helpfulNumber != null && Number.isFinite(helpfulNumber) && helpfulNumber >= 0 ? Math.round(helpfulNumber) : null,
        tags,
        stamp: dateValue ? dateValue.getTime() : 0
      };
    }).filter(item => item.text);
    return mapped.sort((a, b) => b.stamp - a.stamp);
  }

  function keywordTally(reviews) {
    const counts = new Map();
    for (const review of reviews) {
      for (const tag of review.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([label, count]) => ({ label, count }));
  }

  function buildSummary(profile, reviews, keywords) {
    const provided = typeof profile.aiSummary === 'string'
      ? profile.aiSummary.trim()
      : (profile.aiSummary && typeof profile.aiSummary === 'object' ? String(profile.aiSummary.text || profile.aiSummary.summary || '').trim() : '');
    let text = provided;
    if (!text) {
      if (!reviews.length) {
        text = '还没有公开的同行评价。等同行者留下反馈后，这里会生成 AI 总结。';
      } else {
        const labels = keywords.map(item => item.label);
        const name = profile.name || '这位搭子';
        if (labels.length >= 3) text = `从 ${reviews.length} 条同行评价来看，${name}最常被提到的是「${labels[0]}」和「${labels[1]}」，${labels[2]}也让人印象深刻。`;
        else if (labels.length === 2) text = `从 ${reviews.length} 条同行评价来看，${name}最常被提到的是「${labels[0]}」和「${labels[1]}」。`;
        else if (labels.length === 1) text = `从 ${reviews.length} 条同行评价来看，${name}最常被提到的是「${labels[0]}」。`;
        else text = `已经收到 ${reviews.length} 条同行评价，具体反馈可以看下面的评价内容。`;
      }
    }
    return {
      text,
      source: reviews.length ? `基于 ${reviews.length} 条同行评价` : (provided ? '来自同行评价' : '暂无评价'),
      keywords,
      hasSource: Boolean(reviews.length || provided)
    };
  }

  /* ---------- 档案渲染 ---------------------------------------------------- */

  let state = null;
  let closing = false;
  let closeTimer = null;
  let revealObserver = null;
  let countRaf = 0;
  let drag = null;
  let suppressClickUntil = 0;

  function sectionHead(iconName, heading, meta, headingId) {
    const head = node('header', 'dossier-section__head');
    const titleWrap = node('div', 'dossier-section__title');
    const iconWrap = node('span', 'dossier-section__icon');
    iconWrap.append(icon(iconName));
    const headingEl = node('h3', '', heading);
    headingEl.id = headingId;
    titleWrap.append(iconWrap, headingEl);
    const metaEl = node('span', 'dossier-section__meta', meta || '');
    head.append(titleWrap, metaEl);
    return head;
  }

  function renderHero(profile, currentState) {
    const mode = currentState.mode;
    const hero = node('section', `dossier-hero dossier-hero--${mode}`);
    hero.dataset.mode = mode;
    hero.setAttribute('aria-label', '搭子名片');

    const rings = node('span', 'dossier-hero__rings');
    rings.setAttribute('aria-hidden', 'true');
    rings.append(node('i'), node('i'), node('i'));
    hero.append(rings);

    const top = node('div', 'dossier-hero__top');
    const avatar = avatarBox(profile.avatar, profile.name, 'dossier-avatar', true);
    avatar.setAttribute('aria-hidden', 'true');
    avatar.append(node('span', 'dossier-avatar__ring'));
    const id = node('div', 'dossier-id');
    const nameRow = node('div', 'dossier-id__name');
    const name = node('h3', 'dossier-name', profile.name || '同行同学');
    name.id = 'dossierName';
    nameRow.append(name);
    if (!profile.levelDemo || profile.demo) {
      // 积分等级紧贴昵称，样式沿用首页的 level-badge。
      const level = node('span', 'level-badge dossier-level');
      const levelIcon = node('i', 'iconfont icon-guanfangbanben');
      levelIcon.setAttribute('aria-hidden', 'true');
      level.append(levelIcon, node('span', '', String(profile.level || 'Lv.1').replace(/^lv\.?\s*/i, 'Lv.')));
      nameRow.append(level);
    }
    if (profile.verified !== false && (!profile.verifiedDemo || profile.demo)) {
      // 学生认证放在昵称同一行的最右侧，胶囊样式与快匹配页面一致。
      const verified = node('span', 'dossier-verified');
      const certIcon = node('i', 'iconfont icon-shidirenzheng');
      certIcon.setAttribute('aria-hidden', 'true');
      verified.append(certIcon, node('span', '', '学生认证'));
      verified.title = '已通过学生认证';
      nameRow.append(verified);
    }
    const schoolText = profile.schoolDemo && !profile.demo ? '暂未填写学校' : (profile.school || '暂未填写学校');
    const school = node('p', 'dossier-school', schoolText);
    id.append(nameRow, school);
    top.append(avatar, id);

    const metrics = node('dl', 'dossier-metrics');
    (profile.metrics || []).forEach((metric, index) => {
      const [label, value, unit] = metric;
      const missing = value == null || value === '';
      const cell = node('div', 'dossier-metric');
      cell.style.setProperty('--i', String(index));
      cell.append(node('dt', '', label));
      const dd = node('dd', '');
      if (missing) {
        const dash = node('span', 'dossier-metric__num', '—');
        dash.setAttribute('aria-hidden', 'true');
        dd.append(dash, node('span', 'dossier-sr', '暂无记录'));
      } else {
        const raw = String(value).replace(/%$/, '');
        const number = node('span', 'dossier-metric__num', raw);
        if (/^\d+(\.\d+)?$/.test(raw)) number.dataset.countup = raw;
        const unitEl = node('span', 'dossier-metric__unit', unit || '');
        dd.append(number, unitEl);
      }
      cell.append(dd);
      metrics.append(cell);
    });

    hero.append(top, metrics);
    return hero;
  }

  function emptyPhoto() {
    const empty = node('div', 'photo-empty');
    const art = node('div', 'photo-empty__art');
    art.setAttribute('aria-hidden', 'true');
    const back = node('span', 'photo-empty__frame photo-empty__frame--back');
    const front = node('span', 'photo-empty__frame photo-empty__frame--front');
    front.append(icon('image-off'));
    const star = node('span', 'photo-empty__spark');
    art.append(back, front, star);
    const copy = node('div', 'photo-empty__copy');
    copy.append(node('strong', '', '暂未公开照片'), node('p', '', '这位搭子还没有上传照片。'));
    empty.append(art, copy);
    return empty;
  }

  function renderPhotos(profile, currentState) {
    const photos = currentState.photos;
    const section = node('section', 'dossier-section dossier-photos');
    section.setAttribute('aria-labelledby', 'dossierPhotosTitle');
    section.append(rise(sectionHead('camera', '真实照片', photos.length ? `${photos.length} 张` : '未上传', 'dossierPhotosTitle'), 0));
    if (!photos.length) {
      section.append(rise(emptyPhoto(), 1));
      return section;
    }
    const grid = node('div', 'photo-grid');
    grid.dataset.count = String(Math.min(photos.length, 3));
    photos.slice(0, 3).forEach((src, index) => {
      const tile = node('div', 'photo-tile');
      rise(tile, index + 1);
      const button = node('button', 'photo-tile__btn');
      button.type = 'button';
      button.dataset[PHOTO_TAG] = String(index);
      button.setAttribute('aria-label', `查看${profile.name}的第 ${index + 1} 张照片，共 ${photos.length} 张`);
      const image = new Image();
      image.alt = '';
      image.draggable = false;
      image.decoding = 'async';
      image.loading = 'lazy';
      image.src = src;
      image.addEventListener('error', () => {
        button.disabled = true;
        button.classList.add('is-broken');
        button.setAttribute('aria-label', `第 ${index + 1} 张照片加载失败`);
        const broken = node('span', 'photo-tile__broken');
        broken.append(icon('image-off'), node('span', '', '照片加载失败'));
        button.append(broken);
      }, { once: true });
      const shade = node('span', 'photo-tile__shade');
      shade.setAttribute('aria-hidden', 'true');
      const hint = node('span', 'photo-tile__hint');
      hint.setAttribute('aria-hidden', 'true');
      hint.append(icon('expand'));
      const number = node('span', 'photo-tile__no', `${pad(index + 1)} / ${pad(photos.length)}`);
      number.setAttribute('aria-hidden', 'true');
      button.append(image, shade, hint, number);
      if (index === 2 && photos.length > 3) {
        const more = node('span', 'photo-tile__more', `+${photos.length - 3}`);
        more.setAttribute('aria-hidden', 'true');
        button.append(more);
      }
      tile.append(button);
      grid.append(tile);
    });
    section.append(grid);
    return section;
  }

  function footprintItem(activity, index, options = {}) {
    const item = node('li', 'footprint');
    item.dataset.role = activity.role;
    if (options.isNew) {
      item.classList.add('footprint--new');
      item.style.setProperty('--new-i', String(options.newIndex || 0));
    } else rise(item, index + 1);
    const rail = node('span', 'footprint__rail');
    rail.setAttribute('aria-hidden', 'true');
    rail.append(node('span', 'footprint__dot'));
    const main = node('div', 'footprint__main');
    const head = node('div', 'footprint__head');
    const role = node('span', 'role-pill', activity.role);
    role.dataset.role = activity.role;
    head.append(role, node('span', 'footprint__title', activity.title));
    if (activity.mode) head.append(modeTag(activity.mode));
    const metaRow = node('div', 'footprint__meta');
    const timeWrap = node('span', 'footprint__time');
    timeWrap.append(icon('clock'));
    if (activity.date) {
      const time = node('time', '', activity.dateText);
      if (activity.iso) time.dateTime = activity.iso;
      timeWrap.append(time);
    } else timeWrap.append(node('span', '', '时间未记录'));
    metaRow.append(timeWrap);
    if (activity.status) {
      const status = node('span', `footprint__status${activity.done ? ' is-done' : ''}`);
      if (activity.done) status.append(icon('check'));
      status.append(node('span', '', activity.status));
      metaRow.append(status);
    }
    main.append(head, metaRow);
    item.append(rail, main);
    return item;
  }

  function activityMoreContent(currentState) {
    const total = currentState.activities.length;
    const remaining = Math.max(0, total - currentState.shownActivities);
    if (remaining > 0) {
      const button = node('button', 'review-more');
      button.type = 'button';
      button.setAttribute(`data-${ACTIVITY_MORE_TAG}`, '');
      button.setAttribute('aria-controls', 'dossierActivityList');
      button.setAttribute('aria-label', `查看更多活动足迹，还有 ${remaining} 条`);
      button.append(
        node('span', 'review-more__label', '查看更多足迹'),
        node('span', 'review-more__count', `还有 ${remaining} 条`),
        icon('chevron-down', 'review-more__chev')
      );
      return button;
    }
    // 不超过 5 条时不需要收起 / 结束提示；超过 5 条并全部展开后给出结束态。
    if (total <= 5) return null;
    const end = node('p', 'review-end');
    end.append(icon('check'), node('span', '', `已展示全部 ${total} 条足迹`));
    return end;
  }

  function syncActivityMore() {
    if (!state) return;
    const wrap = content.querySelector('[data-activity-more-wrap]');
    if (!wrap) return;
    const more = activityMoreContent(state);
    if (more) wrap.replaceChildren(more);
    else wrap.replaceChildren();
  }

  function renderFootprints(profile, currentState) {
    const activities = currentState.activities;
    const section = node('section', 'dossier-section dossier-footprints');
    section.setAttribute('aria-labelledby', 'dossierFootprintsTitle');
    const meta = profile.count == null ? '' : `历史成局 ${profile.count} 次`;
    section.append(rise(sectionHead('footprints', '活动足迹', meta, 'dossierFootprintsTitle'), 0));
    if (!activities.length) {
      section.append(rise(node('p', 'dossier-empty', '暂无公开的参与或发起记录。'), 1));
      return section;
    }
    const list = node('ol', 'footprint-list');
    list.id = 'dossierActivityList';
    activities.slice(0, currentState.shownActivities).forEach((activity, index) => list.append(footprintItem(activity, index)));
    section.append(list);
    const moreWrap = node('div', 'dossier-more');
    moreWrap.dataset.activityMoreWrap = '';
    const more = activityMoreContent(currentState);
    if (more) {
      moreWrap.append(more);
      rise(moreWrap, currentState.shownActivities + 1);
      section.append(moreWrap);
      const live = node('span', 'dossier-sr');
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      live.dataset.activityStatus = '';
      section.append(live);
    }
    return section;
  }

  function renderAiBrief(currentState) {
    const { summary, mode } = currentState;
    const brief = node('aside', 'ai-brief');
    brief.dataset.mode = mode;
    brief.setAttribute('aria-label', 'AI 总结');
    const head = node('div', 'ai-brief__head');
    const label = node('div', 'ai-brief__label');
    const iconWrap = node('span', 'ai-brief__icon');
    iconWrap.append(icon('sparkles'));
    label.append(iconWrap, node('span', '', 'AI 总结'));
    head.append(label, node('span', 'ai-brief__source', summary.source));
    brief.append(head, node('p', 'ai-brief__text', summary.text));
    if (summary.keywords.length) {
      const tags = node('ul', 'ai-brief__tags');
      tags.setAttribute('aria-label', '评价关键词');
      summary.keywords.forEach((keyword, index) => {
        const item = node('li');
        item.style.setProperty('--i', String(index));
        const tag = node('span', 'ai-brief__tag');
        tag.append(node('span', '', keyword.label), node('em', '', `×${keyword.count}`));
        tag.title = `${keyword.count} 条评价提到`;
        item.append(tag);
        tags.append(item);
      });
      brief.append(tags);
    }
    if (summary.hasSource) {
      const note = node('p', 'ai-brief__note');
      note.append(icon('info'), node('span', '', '由同行评价自动提炼，仅供参考'));
      brief.append(note);
    }
    return brief;
  }

  function reviewItem(review, index, options = {}) {
    const item = node('li', 'review');
    if (options.isNew) {
      item.classList.add('review--new');
      item.style.setProperty('--new-i', String(options.newIndex || 0));
    } else rise(item, index + 2);

    const avatar = avatarBox(review.avatar, review.reviewer, 'review__avatar');
    const main = node('div', 'review__main');
    const head = node('div', 'review__head');
    head.append(node('strong', 'review__name', review.reviewer));
    if (review.rating != null) {
      const score = node('span', 'review__score');
      score.setAttribute('aria-label', `评分 ${review.rating.toFixed(1)} 分，满分 5 分`);
      score.append(icon('star', 'ic--star'), node('span', '', review.rating.toFixed(1)));
      head.append(score);
    }
    const activityRow = node('div', 'review__activity');
    const activityName = node('span', 'review__activity-name');
    activityName.append(icon('calendar'), node('span', '', review.activity));
    activityRow.append(activityName);
    if (review.mode) activityRow.append(modeTag(review.mode));

    const foot = node('div', 'review__foot');
    if (review.date) {
      const time = node('time', 'review__time', review.dateText);
      if (review.iso) time.dateTime = review.iso;
      foot.append(time);
    } else foot.append(node('span', 'review__time', '时间未记录'));
    // 没有真实点赞数时从 0 开始；是否点过「有用」只保存在本次会话里。
    const helpfulBase = review.helpful == null ? 0 : review.helpful;
    const helpful = node('button', 'review__helpful');
    helpful.type = 'button';
    helpful.dataset[HELPFUL_TAG] = review.id;
    helpful.dataset.base = String(helpfulBase);
    helpful.setAttribute('aria-pressed', 'false');
    helpful.setAttribute('aria-label', `觉得${review.reviewer}的这条评价有用`);
    helpful.append(icon('thumbs-up'), node('span', '', '有用'), node('b', '', String(helpfulBase)));
    foot.append(helpful);
    main.append(head, activityRow, node('p', 'review__text', review.text), foot);
    item.append(avatar, main);
    return item;
  }

  function moreContent(currentState) {
    const remaining = Math.max(0, currentState.reviews.length - currentState.shown);
    if (remaining > 0) {
      const button = node('button', 'review-more');
      button.type = 'button';
      button.setAttribute(`data-${MORE_TAG}`, '');
      button.setAttribute('aria-controls', 'dossierReviewList');
      button.setAttribute('aria-label', `查看更多同行评价，还有 ${remaining} 条`);
      button.append(
        node('span', 'review-more__label', '查看更多评价'),
        node('span', 'review-more__count', `还有 ${remaining} 条`),
        icon('chevron-down', 'review-more__chev')
      );
      return button;
    }
    const end = node('p', 'review-end');
    end.append(icon('check'), node('span', '', `已展示全部 ${currentState.reviews.length} 条评价`));
    return end;
  }

  function syncMore() {
    if (!state) return;
    const wrap = content.querySelector('[data-more-wrap]');
    if (!wrap) return;
    wrap.replaceChildren(moreContent(state));
  }

  function renderReviews(profile, currentState) {
    const reviews = currentState.reviews;
    const section = node('section', 'dossier-section dossier-reviews');
    section.setAttribute('aria-labelledby', 'dossierReviewsTitle');
    section.append(rise(sectionHead('message', '同行评价', reviews.length ? `共 ${reviews.length} 条` : '暂无', 'dossierReviewsTitle'), 0));
    section.append(rise(renderAiBrief(currentState), 1));
    if (!reviews.length) {
      section.append(rise(node('p', 'dossier-empty', '暂无公开的同行评价。'), 2));
      return section;
    }
    const list = node('ul', 'review-list');
    list.id = 'dossierReviewList';
    reviews.slice(0, currentState.shown).forEach((review, index) => list.append(reviewItem(review, index)));
    section.append(list);
    const moreWrap = node('div', 'dossier-more');
    moreWrap.dataset.moreWrap = '';
    moreWrap.append(moreContent(currentState));
    rise(moreWrap, currentState.shown + 2);
    section.append(moreWrap);
    const live = node('span', 'dossier-sr');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.dataset.moreStatus = '';
    section.append(live);
    return section;
  }

  function renderFooter() {
    const foot = node('footer', 'dossier-foot');
    const brand = node('p', 'dossier-foot__brand');
    brand.append(node('span', '', 'JIDA · 即搭'), node('i', ''), node('span', '', '和同频的人，一起出发'));
    foot.append(brand);
    return foot;
  }

  function renderDossier(profile, currentState) {
    const root = node('div', 'dossier');
    root.append(renderHero(profile, currentState));
    const body = node('div', 'dossier-body');
    body.append(
      renderPhotos(profile, currentState),
      renderFootprints(profile, currentState),
      renderReviews(profile, currentState),
      renderFooter()
    );
    root.append(body);
    return root;
  }

  /* ---------- 滚动、入场与微交互 ------------------------------------------ */

  let scrollRaf = 0;
  function updateScrollUi() {
    scrollRaf = 0;
    if (chrome) chrome.classList.toggle('is-stuck', content.scrollTop > 6);
    if (topButton) topButton.classList.toggle('is-on', content.scrollTop > 420 && !closing);
  }

  content.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(updateScrollUi);
  }, { passive: true });

  function setupReveal() {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    const sections = [...content.querySelectorAll('.dossier-section')];
    if (motionOff() || !('IntersectionObserver' in window)) {
      sections.forEach(section => section.classList.add('is-in'));
      return;
    }
    revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        revealObserver?.unobserve(entry.target);
      }
    }, { root: content, threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
    sections.forEach(section => revealObserver.observe(section));
  }

  function animateMetrics() {
    const nodes = [...content.querySelectorAll('[data-countup]')];
    if (!nodes.length || motionOff()) return;
    const runs = [];
    nodes.forEach((element, index) => {
      const target = Number(element.dataset.countup);
      if (!Number.isFinite(target)) return;
      const decimals = (element.dataset.countup.split('.')[1] || '').length;
      element.textContent = (0).toFixed(decimals);
      runs.push({ element, target, decimals, start: performance.now() + 220 + index * 55 });
    });
    if (!runs.length) return;
    const tick = now => {
      let pending = false;
      for (const run of runs) {
        const progressValue = Math.min(1, Math.max(0, (now - run.start) / 420));
        run.element.textContent = (run.target * (1 - Math.pow(1 - progressValue, 3))).toFixed(run.decimals);
        if (progressValue < 1) pending = true;
      }
      if (pending) countRaf = requestAnimationFrame(tick);
      else {
        countRaf = 0;
        for (const run of runs) run.element.textContent = run.target.toFixed(run.decimals);
      }
    };
    if (countRaf) cancelAnimationFrame(countRaf);
    countRaf = requestAnimationFrame(tick);
  }

  function bindPhotoTilt() {
    if (motionOff()) return;
    content.querySelectorAll('.photo-tile__btn').forEach(button => {
      let rect = null;
      const reset = () => {
        rect = null;
        button.style.removeProperty('--rx');
        button.style.removeProperty('--ry');
        button.style.removeProperty('--gx');
        button.style.removeProperty('--gy');
      };
      button.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse' || motionOff()) return;
        rect = button.getBoundingClientRect();
      });
      button.addEventListener('pointermove', event => {
        if (!rect || event.pointerType !== 'mouse' || motionOff()) return;
        const x = (event.clientX - rect.left) / Math.max(1, rect.width);
        const y = (event.clientY - rect.top) / Math.max(1, rect.height);
        button.style.setProperty('--ry', `${((x - 0.5) * 5).toFixed(2)}deg`);
        button.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
        button.style.setProperty('--gx', `${(x * 100).toFixed(0)}%`);
        button.style.setProperty('--gy', `${(y * 100).toFixed(0)}%`);
      });
      button.addEventListener('pointerleave', reset);
      button.addEventListener('pointercancel', reset);
    });
  }

  function toggleHelpful(button) {
    const pressed = button.getAttribute('aria-pressed') === 'true';
    const next = !pressed;
    const base = Number(button.dataset.base) || 0;
    button.setAttribute('aria-pressed', String(next));
    const count = button.querySelector('b');
    if (count) count.textContent = String(base + (next ? 1 : 0));
    button.classList.remove('is-bump');
    void button.offsetWidth;
    button.classList.add('is-bump');
    button.addEventListener('animationend', () => button.classList.remove('is-bump'), { once: true });
  }

  // 追加内容后把焦点交给第一条新条目，只滚内容区，避免连带滚动 document 或外层 dialog。
  function focusAndReveal(element) {
    if (!element) return;
    element.tabIndex = -1;
    element.focus({ preventScroll: true });
    const contentRect = content.getBoundingClientRect();
    const itemRect = element.getBoundingClientRect();
    const offset = Math.max(16, (content.clientHeight - itemRect.height) / 2);
    const targetTop = content.scrollTop + (itemRect.top - contentRect.top) - offset;
    content.scrollTo({ top: Math.max(0, targetTop), behavior: motionOff() ? 'auto' : 'smooth' });
  }

  function loadMore() {
    if (!state || state.loading) return;
    const remaining = state.reviews.length - state.shown;
    if (remaining <= 0) return;
    state.loading = true;
    const wrap = content.querySelector('[data-more-wrap]');
    const list = content.querySelector('#dossierReviewList');
    const button = wrap?.querySelector(`[data-${MORE_TAG}]`);
    if (!wrap || !list || !button) {
      state.loading = false;
      return;
    }
    button.disabled = true;
    button.classList.add('is-loading');
    button.replaceChildren(icon('loader', 'review-more__spinner'), node('span', 'review-more__label', '正在加载评价…'));

    const finish = () => {
      if (!drawer.open || !state) return;
      state.loadTimer = null;
      const batch = state.reviews.slice(state.shown, state.shown + 3);
      const start = state.shown;
      state.shown += batch.length;
      state.loading = false;
      let firstNew = null;
      batch.forEach((review, index) => {
        const item = reviewItem(review, start + index, { isNew: true, newIndex: index });
        if (!firstNew) firstNew = item;
        list.append(item);
      });
      syncMore();
      updateScrollUi();
      const live = content.querySelector('[data-more-status]');
      const left = state.reviews.length - state.shown;
      if (live) live.textContent = left
        ? `已加载 ${batch.length} 条评价，还有 ${left} 条`
        : `已加载全部 ${state.reviews.length} 条评价`;
      focusAndReveal(firstNew);
    };
    if (motionOff()) finish();
    else state.loadTimer = setTimeout(finish, 300);
  }

  function loadMoreActivities() {
    if (!state || state.activityLoading) return;
    const remaining = state.activities.length - state.shownActivities;
    if (remaining <= 0) return;
    const wrap = content.querySelector('[data-activity-more-wrap]');
    const list = content.querySelector('#dossierActivityList');
    const button = wrap?.querySelector(`[data-${ACTIVITY_MORE_TAG}]`);
    if (!wrap || !list || !button) return;
    state.activityLoading = true;
    button.disabled = true;
    button.classList.add('is-loading');
    button.replaceChildren(icon('loader', 'review-more__spinner'), node('span', 'review-more__label', '正在加载足迹…'));

    const finish = () => {
      if (!drawer.open || !state) return;
      state.activityTimer = null;
      const batch = state.activities.slice(state.shownActivities, state.shownActivities + 5);
      const start = state.shownActivities;
      state.shownActivities += batch.length;
      state.activityLoading = false;
      let firstNew = null;
      batch.forEach((activity, index) => {
        const item = footprintItem(activity, start + index, { isNew: true, newIndex: index });
        if (!firstNew) firstNew = item;
        list.append(item);
      });
      syncActivityMore();
      updateScrollUi();
      const live = content.querySelector('[data-activity-status]');
      const left = state.activities.length - state.shownActivities;
      if (live) live.textContent = left
        ? `已加载 ${batch.length} 条活动足迹，还有 ${left} 条`
        : `已加载全部 ${state.activities.length} 条活动足迹`;
      focusAndReveal(firstNew);
    };
    if (motionOff()) finish();
    else state.activityTimer = setTimeout(finish, 300);
  }

  function onContentClick(event) {
    if (performance.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const helpful = event.target.closest(`[data-${HELPFUL_TAG}]`);
    if (helpful) {
      toggleHelpful(helpful);
      return;
    }
    const photo = event.target.closest(`[data-${PHOTO_TAG}]`);
    if (photo) {
      openPhotos(Number(photo.dataset[PHOTO_TAG]) || 0, photo);
      return;
    }
    const moreActivities = event.target.closest(`[data-${ACTIVITY_MORE_TAG}]`);
    if (moreActivities) {
      loadMoreActivities();
      return;
    }
    const more = event.target.closest(`[data-${MORE_TAG}]`);
    if (more) loadMore();
  }

  content.addEventListener('click', onContentClick);

  /* ---------- 右滑关闭（只在内容到顶时接管横向手势） ---------------------- */

  content.addEventListener('pointerdown', event => {
    if (!drawer.open || !state || closing) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (content.scrollTop > 0) return;
    if (performance.now() < state.enteredAt) return;
    if (event.target.closest('.review__helpful, .review-more')) return;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, started: performance.now(),
      active: false, captured: false, width: drawer.getBoundingClientRect().width || 1, dx: 0
    };
  });

  content.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dx) < 10) return;
      if (dx > 0 && dx > Math.abs(dy) * 1.4) {
        drag.active = true;
        drawer.classList.add('is-dragging');
        try {
          content.setPointerCapture(event.pointerId);
          drag.captured = true;
        } catch { /* pointer capture is a nicety */ }
      } else {
        drag = null;
        return;
      }
    }
    if (!drag.active) return;
    if (event.cancelable) event.preventDefault();
    drag.dx = Math.max(0, dx);
    drag.lastMove = performance.now();
    drawer.style.transform = `translateX(${(drag.dx * 0.9).toFixed(1)}px)`;
  }, { passive: false });

  function finishDrag(event) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const current = drag;
    drag = null;
    if (!current.active) return;
    const now = performance.now();
    const elapsed = Math.max(1, now - current.started);
    const distance = current.dx || 0;
    const velocity = distance / elapsed;
    const threshold = current.width * (isLite() ? 0.35 : 0.28);
    const shouldClose = distance > threshold || velocity > 0.5;
    if (current.captured) {
      try { content.releasePointerCapture(current.id); } catch { /* already released */ }
    }
    suppressClickUntil = performance.now() + 260;
    drawer.classList.remove('is-dragging');
    drawer.style.transform = '';
    if (shouldClose) requestClose();
  }

  content.addEventListener('pointerup', finishDrag);
  content.addEventListener('pointercancel', finishDrag);
  drawer.addEventListener('dragstart', event => {
    if (event.target.closest('.member-drawer__scroll')) event.preventDefault();
  });

  /* ---------- 打开 / 关闭档案抽屉 ---------------------------------------- */

  function requestClose() {
    if (!drawer.open || closing) return;
    closing = true;
    drag = null;
    if (state?.loadTimer) {
      clearTimeout(state.loadTimer);
      state.loadTimer = null;
      state.loading = false;
    }
    if (state?.activityTimer) {
      clearTimeout(state.activityTimer);
      state.activityTimer = null;
      state.activityLoading = false;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (motionOff()) {
      drawer.classList.remove('is-open', 'is-dragging');
      drawer.classList.add('is-closing');
      drawer.style.transform = '';
      if (drawer.open) drawer.close();
      return;
    }
    drawer.classList.remove('is-open', 'is-dragging');
    drawer.classList.add('is-closing');
    drawer.style.transform = '';
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (drawer.open) drawer.close();
    }, 230);
  }

  function cleanupAnimations() {
    if (countRaf) {
      cancelAnimationFrame(countRaf);
      countRaf = 0;
    }
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    if (scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
  }

  drawer.addEventListener('cancel', event => {
    event.preventDefault();
    requestClose();
  });

  drawer.addEventListener('pointerdown', event => {
    if (event.target === drawer) drawer.dataset.outside = '1';
    else delete drawer.dataset.outside;
  });
  drawer.addEventListener('click', event => {
    if (event.target === drawer && drawer.dataset.outside === '1') requestClose();
    delete drawer.dataset.outside;
  });

  closeButton?.addEventListener('click', requestClose);
  topButton?.addEventListener('click', () => {
    if (!drawer.open) return;
    content.scrollTo({ top: 0, behavior: motionOff() ? 'auto' : 'smooth' });
  });

  drawer.addEventListener('close', () => {
    closing = false;
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    cleanupAnimations();
    if (state?.loadTimer) {
      clearTimeout(state.loadTimer);
      state.loadTimer = null;
    }
    if (state?.activityTimer) {
      clearTimeout(state.activityTimer);
      state.activityTimer = null;
    }
    drawer.classList.remove('is-open', 'is-closing', 'is-dragging');
    drawer.style.transform = '';
    content.replaceChildren();
    if (chrome) chrome.classList.remove('is-stuck');
    if (topButton) topButton.classList.remove('is-on');
    if (titlePerson) titlePerson.textContent = '';
    const trigger = state?.trigger;
    state = null;
    if (trigger && trigger.isConnected) {
      trigger.setAttribute('aria-expanded', 'false');
      trigger.focus({ preventScroll: true });
    }
  });

  function open(profile, trigger) {
    if (!drawer || drawer.open) return;
    const contextMode = window.MatchView && window.MatchView.slow ? 'slow' : 'fast';
    const mode = normalizeMode(profile.mode || contextMode);
    const activities = normalizeActivities(profile);
    const reviews = normalizeReviews(profile, activities);
    const keywords = keywordTally(reviews);
    state = {
      profile,
      mode,
      trigger: trigger || document.activeElement,
      activities,
      reviews,
      keywords,
      summary: buildSummary(profile, reviews, keywords),
      photos: Array.isArray(profile.realPhotos) ? profile.realPhotos.filter(Boolean) : [],
      shown: Math.min(3, reviews.length),
      loading: false,
      loadTimer: null,
      shownActivities: Math.min(5, activities.length),
      activityLoading: false,
      activityTimer: null,
      enteredAt: 0
    };

    content.replaceChildren(renderDossier(profile, state));
    drawer.dataset.mode = mode;
    if (modeSlot) modeSlot.replaceChildren(modeTag(mode, 'dossier-mode--bar'));
    if (titlePerson) titlePerson.textContent = profile.name ? `：${profile.name}` : '';
    drawer.classList.remove('is-open', 'is-closing', 'is-dragging');
    drawer.style.transform = '';
    content.scrollTop = 0;
    updateScrollUi();
    if (state.trigger && typeof state.trigger.setAttribute === 'function') state.trigger.setAttribute('aria-expanded', 'true');

    drawer.showModal();
    content.scrollTop = 0;
    updateScrollUi();
    if (title) title.focus({ preventScroll: true });
    state.enteredAt = performance.now() + 360;

    requestAnimationFrame(() => {
      if (!drawer.open || !state) return;
      void drawer.offsetWidth;
      content.scrollTop = 0;
      drawer.classList.add('is-open');
      updateScrollUi();
      setupReveal();
      animateMetrics();
    });
    bindPhotoTilt();
  }

  /* ---------- 照片查看器 -------------------------------------------------- */

  let viewerState = null;
  let viewerClosing = false;
  let viewerCloseTimer = null;
  let viewerSuppressClickUntil = 0;

  function currentPhoto() {
    if (!viewerState) return null;
    return viewerState.photos[viewerState.index] || null;
  }

  function updateViewerDots() {
    if (!photoDots || !viewerState) return;
    photoDots.querySelectorAll('[data-photo-dot]').forEach(button => {
      const active = Number(button.dataset.photoDot) === viewerState.index;
      if (active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function showViewerImage(index, options = {}) {
    if (!viewerState) return;
    const total = viewerState.photos.length;
    if (!total) return;
    viewerState.index = ((index % total) + total) % total;
    const src = viewerState.photos[viewerState.index];
    const previous = photoStage.getAttribute('src');
    viewer.classList.remove('is-photo-error');
    if (photoError) photoError.hidden = true;
    photoStage.src = src;
    photoStage.alt = `${viewerState.name} 的第 ${viewerState.index + 1} 张照片`;
    let coverUrl = src;
    try { coverUrl = new URL(src, document.baseURI).href; } catch { /* keep the relative source */ }
    viewer.style.setProperty('--photo-cover', `url("${coverUrl}")`);
    photoCaption.textContent = `${viewerState.name} · 第 ${viewerState.index + 1} 张 / 共 ${total} 张`;
    const single = total <= 1;
    if (photoPrev) photoPrev.hidden = single;
    if (photoNext) photoNext.hidden = single;
    if (photoDots) {
      photoDots.hidden = single;
      updateViewerDots();
    }
    if (options.animate !== false && previous && previous !== src && !motionOff()) {
      try {
        photoStage.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      } catch { /* Web Animations is optional */ }
    }
    if (total > 1) {
      const preload = new Image();
      preload.src = viewerState.photos[(viewerState.index + 1) % total];
    }
  }

  function buildViewerDots() {
    if (!photoDots || !viewerState) return;
    photoDots.replaceChildren();
    viewerState.photos.forEach((_, index) => {
      const dot = node('button', 'photo-dot');
      dot.type = 'button';
      dot.dataset.photoDot = String(index);
      dot.setAttribute('aria-label', `查看第 ${index + 1} 张照片`);
      photoDots.append(dot);
    });
  }

  function openPhotos(startIndex, trigger) {
    if (!state || !state.photos.length || !photoStage) return;
    if (viewer.open) return;
    const total = state.photos.length;
    const index = Math.min(Math.max(0, startIndex), total - 1);
    viewerState = {
      photos: state.photos.slice(),
      index,
      name: state.profile.name || '同行同学',
      trigger: trigger || document.activeElement,
      sourceImage: trigger ? (trigger.querySelector('img') || trigger) : null
    };
    viewer.dataset.mode = state.mode;
    if (viewerCloseTimer) {
      clearTimeout(viewerCloseTimer);
      viewerCloseTimer = null;
    }
    viewerClosing = false;
    viewer.classList.remove('is-open', 'is-closing');
    buildViewerDots();
    showViewerImage(index, { animate: false });
    viewer.showModal();
    photoClose?.focus({ preventScroll: true });

    requestAnimationFrame(() => {
      if (!viewer.open) return;
      viewer.classList.add('is-open');
      playOpenFlip(viewerState?.sourceImage);
    });
  }

  // 冷缓存时图片尚未 decode，等 load 后再测量并播放缩略图 → 大图的 FLIP；超时则放弃。
  function playOpenFlip(source) {
    if (!source || motionOff()) return;
    const run = () => {
      if (viewer.open && viewerState) flipViewerFrom(source);
    };
    if (photoStage.complete && photoStage.naturalWidth > 0) {
      requestAnimationFrame(run);
      return;
    }
    let settled = false;
    const cleanup = () => {
      photoStage.removeEventListener('load', onLoad);
      photoStage.removeEventListener('error', onError);
      clearTimeout(timer);
    };
    const onLoad = () => {
      if (settled) return;
      settled = true;
      cleanup();
      requestAnimationFrame(run);
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
    }, 520);
    photoStage.addEventListener('load', onLoad);
    photoStage.addEventListener('error', onError);
  }

  function flipViewerFrom(source) {
    if (!source || !viewerState || motionOff()) return;
    const final = photoStage.getBoundingClientRect();
    const start = source.getBoundingClientRect();
    if (!final.width || !final.height || !start.width || !start.height) return;
    const dx = (start.left + start.width / 2) - (final.left + final.width / 2);
    const dy = (start.top + start.height / 2) - (final.top + final.height / 2);
    const scaleX = start.width / final.width;
    const scaleY = start.height / final.height;
    try {
      photoStage.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`, opacity: 0.55, borderRadius: '16px' },
        { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1, borderRadius: '12px' }
      ], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    } catch { /* keep the plain viewer if the browser declines the animation */ }
  }

  function requestViewerClose() {
    if (!viewer.open || viewerClosing) return;
    viewerClosing = true;
    if (viewerCloseTimer) {
      clearTimeout(viewerCloseTimer);
      viewerCloseTimer = null;
    }
    if (motionOff()) {
      viewer.classList.remove('is-open', 'is-closing');
      if (viewer.open) viewer.close();
      return;
    }
    viewer.classList.remove('is-open');
    viewer.classList.add('is-closing');
    viewerCloseTimer = setTimeout(() => {
      viewerCloseTimer = null;
      if (viewer.open) viewer.close();
    }, 190);
  }

  viewer.addEventListener('cancel', event => {
    event.preventDefault();
    requestViewerClose();
  });

  viewer.addEventListener('pointerdown', event => {
    if (event.target === viewer) viewer.dataset.outside = '1';
    else delete viewer.dataset.outside;
  });
  viewer.addEventListener('click', event => {
    if (event.target === viewer && viewer.dataset.outside === '1') {
      requestViewerClose();
      delete viewer.dataset.outside;
    }
  });
  photoClose?.addEventListener('click', requestViewerClose);

  photoStage?.addEventListener('load', () => {
    viewer.classList.remove('is-photo-error');
    if (photoError) photoError.hidden = true;
  });
  photoStage?.addEventListener('error', () => {
    if (!viewer.open || !viewerState) return;
    viewer.classList.add('is-photo-error');
    if (photoError) photoError.hidden = false;
    if (photoCaption) photoCaption.textContent = `${viewerState.name} · 照片加载失败`;
  });

  viewer.addEventListener('keydown', event => {
    if (!viewerState) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      showViewerImage(viewerState.index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      showViewerImage(viewerState.index + 1);
    }
  });

  photoPrev?.addEventListener('click', () => {
    if (viewerState) showViewerImage(viewerState.index - 1);
  });
  photoNext?.addEventListener('click', () => {
    if (viewerState) showViewerImage(viewerState.index + 1);
  });
  photoDots?.addEventListener('click', event => {
    const dot = event.target.closest('[data-photo-dot]');
    if (dot && viewerState) showViewerImage(Number(dot.dataset.photoDot) || 0);
  });
  photoStageWrap?.addEventListener('click', event => {
    if (!viewerState || viewerState.photos.length <= 1) return;
    if (performance.now() < viewerSuppressClickUntil) return;
    if (event.target.closest('button')) return;
    showViewerImage(viewerState.index + 1);
  });

  let viewerSwipe = null;
  photoStageWrap?.addEventListener('pointerdown', event => {
    if (!viewerState || viewerState.photos.length <= 1) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    viewerSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  photoStageWrap?.addEventListener('pointerup', event => {
    if (!viewerSwipe || event.pointerId !== viewerSwipe.id) return;
    const swipe = viewerSwipe;
    viewerSwipe = null;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      viewerSuppressClickUntil = performance.now() + 260;
      showViewerImage(viewerState.index + (dx < 0 ? 1 : -1));
    }
  });
  photoStageWrap?.addEventListener('pointercancel', () => { viewerSwipe = null; });

  viewer.addEventListener('close', () => {
    if (viewerCloseTimer) {
      clearTimeout(viewerCloseTimer);
      viewerCloseTimer = null;
    }
    viewerClosing = false;
    viewer.classList.remove('is-open', 'is-closing', 'is-photo-error');
    viewer.removeAttribute('data-outside');
    if (photoError) photoError.hidden = true;
    const trigger = viewerState?.trigger;
    viewerState = null;
    viewerSwipe = null;
    if (photoStage) {
      photoStage.removeAttribute('src');
      photoStage.alt = '';
    }
    viewer.style.removeProperty('--photo-cover');
    if (photoCaption) photoCaption.textContent = '';
    if (photoDots) photoDots.replaceChildren();
    if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
  });

  /* ---------- 暴露接口 ---------------------------------------------------- */

  window.MemberDossier = { demoData, open };
})();
