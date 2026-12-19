/* ============================================================================
   JIDA · 快匹配详情页（need.html）
   数据来源：浏览页交接（sessionStorage） → 内置数据源 → 失效兜底
   字段对照发布快匹配：分类 / 具体项目 / 标题 / 描述 / 封面 / 人数 /
   出发时间 / 目的地 / 集合地 / 倒计时时长 / 附近范围 / 性别要求
   ========================================================================== */
(() => {
  'use strict';

  const QM = window.QMSession;
  if (!QM) return;

  const params = new URLSearchParams(location.search);
  const id = params.get('id') || '';
  const wantRespond = params.get('respond') === '1';
  const FAV = 'jida.match.favorite.v1:';
  const RESP = 'jida.qm.response.v1:';
  const SNAP = 'jida.qm.need.snapshot.v1:';

  const shell = document.getElementById('needShell');
  const $ = selector => document.querySelector(selector);

  const store = {
    get(key) {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
      } catch { /* ignore */ }
    }
  };

  /* ---------- 头像序列：与快匹配浏览页保持同一套顺序 ------------------------ */

  const demoAvatars = [
    'avatar.jpg', 'nearby-basketball.jpg', 'nearby-dinner.jpg', 'nearby-study.jpg',
    'hero-campus.jpg', 'nearby-road.jpg', 'recommend.jpg'
  ];

  const PROJECT_FALLBACK = {
    运动: '篮球', 吃饭: '食堂约饭', 学习: '自习', 娱乐: '桌游',
    出行: '拼车', 兴趣: '读书交流', 生活: '校园办事'
  };

  function guessProject(item) {
    const explicit = String(item.project || item.activity || '').trim();
    if (explicit) return explicit;
    const title = String(item.title || '');
    const type = item.type || '生活';
    const rules = {
      出行: [[/拼车|同行|高铁|地铁|南站|车站/, '拼车'], [/骑/, '骑行'], [/散步/, '校园散步'], [/周边|出游|公园|博物馆/, '周边出游']],
      娱乐: [[/桌游|卡坦|阿瓦隆|三国杀|海龟汤|推理/, '桌游'], [/电影/, '电影'], [/K\s*歌|唱歌/, 'K 歌'], [/电竞|游戏/, '电竞']],
      运动: [[/羽毛球/, '羽毛球'], [/乒乓球/, '乒乓球'], [/足球/, '足球'], [/跑步/, '跑步'], [/健身/, '健身'], [/篮球|半场/, '篮球']],
      吃饭: [[/奶茶|甜品/, '奶茶甜品'], [/夜宵/, '夜宵'], [/校外|聚餐/, '校外聚餐'], [/食堂/, '食堂约饭']],
      学习: [[/语言|口语|英语/, '语言练习'], [/小组|讨论|复盘|错题/, '小组讨论'], [/期末|考|复习/, '考前复习'], [/自习/, '自习']],
      兴趣: [[/摄影|速写|拍照/, '摄影'], [/手作|手帐|拼贴/, '手作'], [/书|读|诗/, '读书交流'], [/音乐|琴|歌/, '音乐']],
      生活: [[/超市/, '逛超市'], [/快递/, '取快递'], [/二手|交换/, '二手交换'], [/办事/, '校园办事']]
    };
    const hit = (rules[type] || []).find(([pattern]) => pattern.test(title));
    return hit ? hit[1] : (PROJECT_FALLBACK[type] || '校园搭子');
  }

  // 总匹配时长（毫秒）：用于倒计时进度条的分母，进度从 0 走到 1（已用时间 / 总时长）。
  function resolveWindow(item, extra = {}) {
    const explicitWindow = Number(extra.window ?? item.window);
    if (Number.isFinite(explicitWindow) && explicitWindow > 0) return Math.max(120000, explicitWindow);

    const created = Number(extra.created ?? item.created);
    const expires = Number(extra.expires ?? item.expires);
    if (Number.isFinite(created) && Number.isFinite(expires) && expires > created) {
      return Math.max(120000, expires - created);
    }

    const durationMinutes = Number(extra.duration ?? item.duration);
    if (Number.isFinite(durationMinutes) && durationMinutes > 0) {
      return Math.max(120000, durationMinutes * 60000);
    }

    const seconds = Number(item.seconds);
    if (Number.isFinite(seconds) && seconds > 0) {
      // 浏览页按波次生成的校园卡：从波次起点到截止时间就是它的总窗口。
      if (String(item.id || '').startsWith('campus-')) return Math.max(120000, seconds * 1000);
      // 内置示例卡：演示轮次只使用 10 / 20 分钟两档，截止时间按轮次循环。
      return (typeof demoDuration === 'function' ? demoDuration(item) : (seconds > 600 ? 20 : 10)) * 60000;
    }
    return 600000;
  }

  function startLabel(item, extra) {
    if (extra.departure) return extra.departure;
    const raw = item.start;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return QM.formatStart(raw);
    }
    if (typeof raw === 'string') {
      if (/^\d{12,}$/.test(raw)) return QM.formatStart(Number(raw));
      if (raw.includes('-') || raw.includes('/')) {
        const parsed = Date.parse(raw);
        if (!Number.isNaN(parsed)) return QM.formatStart(parsed);
      }
    }
    const now = new Date();
    const fallback = raw || '18:00';
    return `${fallback > now.toTimeString().slice(0, 5) ? '今天' : '明天'} ${fallback}`;
  }

  /* ---------- 取数 -------------------------------------------------------- */

  function normalize(item, extra = {}) {
    const total = Math.min(QM.MAX, Math.max(2, Number(item.total) || 2));
    const matched = Math.min(total, Math.max(1, Number(item.matched) || 1));
    const windowMs = resolveWindow(item, extra);
    return {
      id: item.id,
      type: item.type || '生活',
      project: guessProject(item),
      photo: item.photo || 'nearby-road',
      photoSource: (typeof item.cover === 'string' && item.cover.trim())
        ? item.cover
        : `./assets/${item.photo || 'nearby-road'}.jpg`,
      title: item.title || '快匹配',
      description: String(item.description || item.note || '').trim(),
      place: item.meetPoint || item.place || '校内集合点',
      destination: item.destination || item.place || '待定',
      author: item.author || '同校同学',
      level: item.level || 'Lv.3',
      matched,
      total,
      duration: Math.max(1, Math.round(windowMs / 60000)),
      radius: Number(item.radius) > 0 ? Number(item.radius) : 1,
      gender: item.gender || '不限',
      school: item.school || '仙林校区木叶沁学院',
      verified: item.verified !== false,
      departure: startLabel(item, extra),
      deadline: Number(extra.deadline) || demoDeadline(item),
      window: windowMs,
      position: extra.position != null && Number.isInteger(Number(extra.position)) ? Number(extra.position) : null,
      favoriteIdentity: extra.identity || item.favoriteIdentity || item.identity || item.id
    };
  }

  function remember(data) {
    // 让分享链接在同一浏览器的新标签/刷新后仍能解析（纯本地原型无法跨设备持久化）。
    try {
      localStorage.setItem(SNAP + data.id, JSON.stringify({
        item: { ...data, cover: data.photoSource, meetPoint: data.place },
        identity: data.favoriteIdentity,
        deadline: data.deadline,
        position: data.position,
        departure: data.departure
      }));
    } catch { /* ignore */ }
    return data;
  }

  function resolve() {
    let handoff = null;
    try {
      handoff = JSON.parse(sessionStorage.getItem('jida.qm.handoff') || 'null');
    } catch { /* ignore */ }
    if (handoff && handoff.id === id && handoff.item) {
      return remember(normalize(handoff.item, handoff));
    }
    const index = urgentMatches.findIndex(item => item.id === id);
    if (index >= 0) {
      const fixture = urgentMatches[index];
      return remember(normalize(fixture, { deadline: demoDeadline(fixture), position: index }));
    }
    const snapshot = store.get(SNAP + id);
    if (snapshot && snapshot.item) return normalize(snapshot.item, snapshot);
    return null;
  }

  const need = resolve();

  /* ---------- 失效兜底 ---------------------------------------------------- */

  if (!need) {
    shell.classList.add('is-missing');
    const box = document.createElement('div');
    box.className = 'need-missing';
    box.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 8v4.6l3 1.8"/></svg>
      <h1>这条急寻已结束</h1>
      <p>链接可能已过期，或发起者已关闭本次急寻。附近还有别的同学在等人。</p>
      <div class="need-missing__actions">
        <a class="qm-btn qm-btn--ink qm-btn--block" href="./match.html">浏览附近急寻</a>
        <a class="qm-btn qm-btn--ghost qm-btn--block" href="./index.html">回首页</a>
      </div>`;
    shell.replaceChildren(box);
    document.title = '急寻已结束 · 即搭';
    return;
  }

  /* ---------- 渲染 -------------------------------------------------------- */

  const left = () => Math.max(0, need.deadline - Date.now());
  const isFull = () => need.matched >= need.total;
  const response = store.get(RESP + need.id);
  let closed = left() <= 0;
  let joined = response?.phase === 'waiting';
  // 过期响应不再占位：清理本地响应，避免详情页与发布流长期把它当成等待确认。
  if (joined && (closed || (response.deadline && Number(response.deadline) <= Date.now()))) {
    store.remove(RESP + need.id);
    joined = false;
  }
  const relatedClocks = [];
  const seeded = need.position != null ? Math.abs(need.position) : need.author.length;
  const hostAvatar = need.position != null
    ? `./assets/${demoAvatars[seeded % demoAvatars.length]}`
    : (QM.AVATARS[need.author.length % QM.AVATARS.length] || `./assets/${demoAvatars[0]}`);

  function renderSeats() {
    const faces = $('#needMatchedAvatars');
    faces.replaceChildren();
    for (let index = 0; index < need.matched; index += 1) {
      const face = document.createElement('img');
      face.className = 'need-seat-face';
      face.alt = '';
      face.decoding = 'async';
      face.src = `./assets/${demoAvatars[(seeded + index) % demoAvatars.length]}`;
      faces.append(face);
    }
    for (let index = need.matched; index < need.total; index += 1) {
      const empty = document.createElement('span');
      empty.className = 'need-seat-empty';
      empty.setAttribute('aria-hidden', 'true');
      faces.append(empty);
    }
    faces.setAttribute('aria-label', `已匹配 ${need.matched} 人，共 ${need.total} 人`);
  }

  function paint() {
    document.title = `${need.title} · 即搭`;
    const photo = $('#needPhoto');
    photo.alt = need.title;
    photo.addEventListener('error', () => {
      if (photo.dataset.fallback === '1') {
        photo.classList.add('is-broken');
        return;
      }
      photo.dataset.fallback = '1';
      photo.src = `./assets/${need.photo}.jpg`;
    });
    photo.src = need.photoSource;

    $('#needType').textContent = need.type;
    const titleNode = $('#needTitle');
    titleNode.textContent = need.title;
    titleNode.classList.toggle('is-long', need.title.length > 16);
    titleNode.classList.toggle('is-xlong', need.title.length > 30);
    $('#needFrom').textContent = need.place;
    $('#needTo').textContent = need.destination;
    $('#needStart').textContent = need.departure;
    $('#needDuration').textContent = `${need.duration} 分钟`;
    $('#needRadius').textContent = `${need.radius} km`;
    $('#needGender').textContent = need.gender;
    $('#needDesc').textContent = need.description;
    $('#needDescCard').hidden = !need.description;

    $('#needAuthor').textContent = need.author;
    $('#needLevel').textContent = need.level;
    $('#needSchool').textContent = need.school;
    $('#needVerified').hidden = !need.verified;
    const avatar = $('#needAvatar');
    avatar.alt = need.author;
    avatar.addEventListener('error', function onError() {
      avatar.removeEventListener('error', onError);
      avatar.src = QM.AVATARS[need.author.length % QM.AVATARS.length] || `./assets/${demoAvatars[0]}`;
    });
    avatar.src = hostAvatar;

    renderSeats();

    const spots = need.total - need.matched;
    $('#needSpots').textContent = spots > 0 ? `还差 ${spots} 人` : '已满员';
    $('#needGap').classList.toggle('is-full', spots <= 0);
    $('#needSeats').textContent = `已匹配 ${need.matched} / ${need.total} 人`;

    paintState();
    paintRelated();
    syncFavorite();
  }

  function paintState() {
    const button = $('#needRespond');
    const label = $('#needRespondLabel');
    const kicker = $('#needLiveKick');
    const withdraw = $('#needWithdraw');
    shell.classList.toggle('is-closed', closed);
    shell.classList.toggle('is-joined', joined);
    withdraw.hidden = !joined || closed;

    if (closed) {
      button.disabled = true;
      label.textContent = '本次急寻已结束';
      if (kicker) kicker.textContent = '本次急寻已结束';
      $('#needSpots').textContent = isFull() ? '已满员' : '已结束';
      return;
    }

    if (kicker) kicker.textContent = joined ? '等待发起者确认' : '限时响应';

    if (joined) {
      button.disabled = true;
      label.textContent = '已响应 · 等待确认';
      return;
    }

    if (isFull()) {
      button.disabled = true;
      label.textContent = '已满员，看看别的';
      return;
    }

    button.disabled = false;
    label.textContent = '立即响应';
  }

  function paintRelated() {
    const box = $('#needRelated');
    const section = box.closest('.need-related');
    const withAuthor = item => {
      const index = urgentMatches.findIndex(fixture => fixture.id === item.id);
      if (index < 0) return item;
      return { ...urgentMatches[index], ...item, position: index };
    };
    // 条件推荐：只展示其他仍可响应、且达到相似阈值的急寻；没有相似项时整块隐藏。
    const { needs } = QM.similar({
      type: need.type,
      project: need.project,
      destination: need.destination,
      exclude: need.id
    }, 3);
    const picked = needs.filter(item => item.id !== need.id).map(withAuthor).slice(0, 2);
    relatedClocks.length = 0;
    box.replaceChildren();

    if (!picked.length) {
      if (section) section.hidden = true;
      return;
    }
    if (section) section.hidden = false;

    for (const item of picked) {
      const row = document.createElement('a');
      row.className = 'need-rel';
      row.href = `./need.html?id=${encodeURIComponent(item.id)}`;
      row.addEventListener('click', () => {
        try {
          sessionStorage.setItem('jida.qm.handoff', JSON.stringify({
            id: item.id,
            item,
            deadline: item.deadline,
            position: item.position
          }));
        } catch { /* ignore */ }
      });

      const photoWrap = document.createElement('span');
      photoWrap.className = 'need-rel__photo';
      const image = document.createElement('img');
      image.src = `./assets/${item.photo || 'nearby-road'}.jpg`;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      const badge = document.createElement('span');
      badge.className = 'need-rel__badge';
      badge.innerHTML = '<i class="iconfont icon-shandian" aria-hidden="true"></i><span></span>';
      badge.querySelector('span').textContent = item.type || '急寻';
      photoWrap.append(image, badge);

      const copy = document.createElement('span');
      copy.className = 'need-rel__copy';
      const top = document.createElement('span');
      top.className = 'need-rel__top';
      const title = document.createElement('strong');
      title.className = 'need-rel__title';
      title.textContent = item.title;
      const clockWrap = document.createElement('span');
      clockWrap.className = 'need-rel__clock';
      const clockLabel = document.createElement('small');
      clockLabel.textContent = '剩余';
      const clock = document.createElement('time');
      const remaining = Math.max(0, item.deadline - Date.now());
      clock.textContent = QM.time(remaining);
      clockWrap.append(clockLabel, clock);
      top.append(title, clockWrap);
      relatedClocks.push([clock, item.deadline]);

      const facts = document.createElement('span');
      facts.className = 'need-rel__facts';
      const factIcons = {
        time: '<svg class="match-fact__ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 1.9"/></svg>',
        pin: '<svg class="match-fact__ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-5.4 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.4 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>'
      };
      const addFact = (label, value, icon) => {
        const fact = document.createElement('span');
        fact.className = 'need-rel__fact';
        const key = document.createElement('span');
        key.className = 'need-rel__fact-label';
        key.innerHTML = factIcons[icon] + label;
        const content = document.createElement('span');
        content.className = 'need-rel__fact-value';
        content.textContent = value;
        fact.append(key, content);
        facts.append(fact);
      };
      addFact('时间', startLabel(item, item), 'time');
      addFact('目的地', item.destination || item.place || '待定', 'pin');

      const matched = Math.max(1, Math.min(Number(item.matched) || 1, Number(item.total) || 2));
      const total = Math.max(matched, Number(item.total) || matched);
      const seed = item.position != null ? Math.abs(item.position) : (item.author?.length || 0);
      const people = document.createElement('span');
      people.className = 'need-rel__people';
      const faces = document.createElement('span');
      faces.className = 'need-rel__faces';
      faces.setAttribute('aria-hidden', 'true');
      for (let index = 0; index < matched; index += 1) {
        const face = document.createElement('img');
        face.src = `./assets/${demoAvatars[(seed + index) % demoAvatars.length]}`;
        face.alt = '';
        face.decoding = 'async';
        faces.append(face);
      }
      const capacity = document.createElement('span');
      capacity.textContent = `已匹配 ${matched}/${total} 人`;
      const spots = document.createElement('span');
      spots.className = 'need-rel__spots';
      spots.textContent = `还差 ${total - matched} 人`;
      people.append(faces, capacity, spots);

      const host = document.createElement('span');
      host.className = 'need-rel__host';
      const hostFace = document.createElement('img');
      hostFace.src = `./assets/${demoAvatars[seed % demoAvatars.length]}`;
      hostFace.alt = '';
      hostFace.decoding = 'async';
      const hostName = document.createElement('b');
      hostName.textContent = item.author || '同校同学';
      const level = document.createElement('span');
      level.className = 'level-badge';
      const levelIcon = document.createElement('i');
      levelIcon.className = 'iconfont icon-guanfangbanben';
      levelIcon.setAttribute('aria-hidden', 'true');
      const levelText = document.createElement('span');
      levelText.textContent = item.level || 'Lv.1';
      level.append(levelIcon, levelText);
      host.append(hostFace, hostName, level);

      copy.append(top, facts, people, host);

      row.append(photoWrap, copy);
      box.append(row);
    }
  }

  const favoriteKey = () => FAV + (need.favoriteIdentity || need.id);

  function favoriteSaved() {
    try {
      return localStorage.getItem(favoriteKey()) === '1';
    } catch {
      return false;
    }
  }

  function syncFavorite() {
    const input = $('#needSave');
    if (!input) return;
    const saved = favoriteSaved();
    input.checked = saved;
    const action = saved ? '取消收藏' : '收藏';
    input.setAttribute('aria-label', action);
    input.title = action;
  }

  paint();

  /* ---------- 顶栏：滚过封面后吸顶，返回/分享始终可达 ---------------------- */

  const topbar = $('.need-bar');
  if (topbar) {
    let barQueued = false;
    const syncTopbar = () => topbar.classList.toggle('is-stuck', window.scrollY > 18);
    syncTopbar();
    window.addEventListener('scroll', () => {
      if (barQueued) return;
      barQueued = true;
      requestAnimationFrame(() => {
        barQueued = false;
        syncTopbar();
      });
    }, { passive: true });
    window.addEventListener('pageshow', syncTopbar);
  }

  /* ---------- 倒计时 ------------------------------------------------------ */

  const clockNode = $('#needClock');
  const track = $('#needTrack');
  const fill = track.querySelector('i');
  let timer;

  function updateRelatedClocks() {
    for (const [node, deadline] of relatedClocks) {
      node.textContent = QM.time(Math.max(0, deadline - Date.now()));
    }
  }

  function tick() {
    const ms = left();
    clockNode.textContent = QM.time(ms);
    // 进度条表示剩余可匹配时间：倒计时开始时满格，随时间推进逐步缩短到 0。
    const ratio = Math.min(1, Math.max(0, ms / Math.max(1, need.window)));
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    track.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    shell.classList.toggle('is-urgent', !closed && ms > 0 && ms <= 60000);

    if (ms <= 0 && !closed) {
      closed = true;
      shell.classList.remove('is-urgent');
      if (joined) {
        store.remove(RESP + need.id);
        joined = false;
      }
      paintState();
    }
    updateRelatedClocks();
  }

  tick();
  timer = setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
  window.addEventListener('pagehide', () => clearInterval(timer));
  // bfcache 返回时恢复倒计时，避免计时器停在离开页面的那一刻。
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    clearInterval(timer);
    tick();
    timer = setInterval(tick, 1000);
  });

  /* ---------- 收藏 / 分享 / 响应 ------------------------------------------ */

  $('#needBack').addEventListener('click', () => {
    let referrerPath = '';
    try {
      referrerPath = new URL(document.referrer, location.href).pathname;
    } catch { /* ignore */ }
    const fromMatch = referrerPath.endsWith('/match.html');
    if (fromMatch) {
      // 让快匹配浏览页在从详情返回时恢复模式、批次与滚动位置。
      try {
        sessionStorage.setItem('jida.match.browse.restore.v1', '1');
      } catch { /* ignore */ }
    }
    if (history.length > 1 && (fromMatch || referrerPath.endsWith('/need.html'))) {
      history.back();
      return;
    }
    location.href = './match.html';
  });

  const saveControl = $('#needSave');
  saveControl.addEventListener('change', () => {
    const key = favoriteKey();
    try {
      if (saveControl.checked) {
        localStorage.setItem(key, '1');
        QM.toast('已收藏，可在本机回看');
      } else {
        localStorage.removeItem(key);
        QM.toast('已取消收藏');
      }
    } catch {
      saveControl.checked = favoriteSaved();
      QM.toast('无法保存收藏，请检查浏览器存储权限');
    }
    syncFavorite();
  });

  // 与快匹配浏览页共用同一个收藏记录（浏览页使用 '1'），并跨标签同步。
  window.addEventListener('storage', event => {
    if (!event.key || event.key === favoriteKey()) syncFavorite();
  });

  async function copyShareLink(link) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        return true;
      }
    } catch { /* fall through to the legacy copy command */ }
    try {
      const area = document.createElement('textarea');
      area.value = link;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;';
      document.body.append(area);
      area.select();
      const copied = document.execCommand('copy');
      area.remove();
      return copied;
    } catch {
      return false;
    }
  }

  // 不再调用 navigator.share / canShare：Windows 版 Edge 的 Web Share 实现会在部分环境触发
  // 渲染进程崩溃（RESULT_CODE_KILLED_BAD_MESSAGE）。改为复制链接，复制失败则弹出可手动复制的链接面板。
  $('#needShare').addEventListener('click', async () => {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('id', need.id);
    const link = url.href;
    if (await copyShareLink(link)) {
      QM.toast('已复制分享链接');
      return;
    }
    openShareSheet(link);
  });

  /* ---------- 弹层 -------------------------------------------------------- */

  let layer;
  let lastFocus;
  let sheetCloseTimer = 0;
  let previousOverflow = '';
  const safeText = value => (typeof QM.esc === 'function'
    ? QM.esc(String(value))
    : String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])));

  function sheet({ title, sub, actions, kicker = '快匹配响应' }) {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'qm-sheet-layer qm';
      layer.hidden = true;
      document.body.append(layer);
      layer.addEventListener('click', event => {
        if (event.target === layer || event.target.closest('[data-close]')) hideSheet();
      });
    }
    clearTimeout(sheetCloseTimer);
    if (!layer.classList.contains('is-open')) {
      previousOverflow = document.body.style.overflow;
    }
    document.body.style.overflow = 'hidden';
    layer.innerHTML = `
      <div class="qm-sheet" role="dialog" aria-modal="true" aria-labelledby="needSheetTitle">
        <div class="qm-sheet__grab" aria-hidden="true"></div>
        <div class="qm-sheet__head">
          <div>
            <p class="qm-kicker"><span class="qm-dot" aria-hidden="true"></span>${safeText(kicker)}</p>
            <h2 class="qm-sheet__title" id="needSheetTitle" tabindex="-1">${safeText(title)}</h2>
          </div>
          <button class="qm-sheet__close" type="button" data-close aria-label="关闭">×</button>
        </div>
        <p class="qm-sheet__sub">${safeText(sub)}</p>
        <div class="qm-sheet__actions" data-actions></div>
      </div>`;
    const box = layer.querySelector('[data-actions]');
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `qm-btn qm-btn--${action.tone || 'ghost'} qm-btn--block`;
      button.textContent = action.label;
      button.addEventListener('click', () => {
        hideSheet();
        action.run?.();
      });
      box.append(button);
    }
    lastFocus = document.activeElement;
    layer.hidden = false;
    layer.classList.remove('is-closing');
    layer.classList.add('is-open');
    layer.querySelector('#needSheetTitle').focus({ preventScroll: true });
  }

  function openShareSheet(link) {
    sheet({
      kicker: '快匹配分享',
      title: '分享这条急寻',
      sub: '复制链接发给同学，对方打开即可查看这条急寻。',
      actions: [{ label: '完成' }]
    });
    const actions = layer.querySelector('[data-actions]');
    if (!actions) return;
    const field = document.createElement('label');
    field.className = 'qm-share-link';
    const caption = document.createElement('span');
    caption.textContent = '分享链接';
    const input = document.createElement('input');
    input.type = 'text';
    input.readOnly = true;
    input.value = link;
    input.setAttribute('aria-label', '分享链接');
    input.addEventListener('focus', () => input.select());
    input.addEventListener('click', () => input.select());
    field.append(caption, input);
    actions.before(field);
    input.focus({ preventScroll: true });
    input.select();
  }

  function hideSheet() {
    if (!layer || !layer.classList.contains('is-open') || layer.classList.contains('is-closing')) return;
    layer.classList.add('is-closing');
    clearTimeout(sheetCloseTimer);
    sheetCloseTimer = setTimeout(() => {
      layer.classList.remove('is-open', 'is-closing');
      layer.hidden = true;
      document.body.style.overflow = previousOverflow;
      if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    }, 180);
  }

  document.addEventListener('keydown', event => {
    if (!layer || !layer.classList.contains('is-open') || layer.classList.contains('is-closing')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      hideSheet();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...layer.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter(node => !node.disabled && node.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const index = focusable.indexOf(document.activeElement);
    if (index === -1) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && index === 0) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && index === focusable.length - 1) {
      event.preventDefault();
      first.focus();
    }
  });

  $('#needRespond').addEventListener('click', () => {
    if (joined || closed || isFull()) {
      if (isFull() && !closed) location.href = './match.html';
      return;
    }
    if (!store.set(RESP + need.id, { phase: 'waiting', at: Date.now(), deadline: need.deadline })) {
      QM.toast('无法保存响应，请检查浏览器存储权限');
      return;
    }
    joined = true;
    paintState();
    sheet({
      title: '响应已发出',
      sub: `在剩余 ${QM.time(left())} 内，等 ${need.author} 确认后即成局。成局会进入活动房间，在此之前双方都看不到联系方式。`,
      actions: [
        { label: '等着发起者确认', tone: 'lime' },
        { label: '撤回这次响应', run: () => withdraw() }
      ]
    });
  });

  function withdraw() {
    store.remove(RESP + need.id);
    joined = false;
    paintState();
    QM.toast('已撤回响应，不扣信用分');
  }

  $('#needWithdraw').addEventListener('click', () => {
    sheet({
      title: '撤回这次响应？',
      sub: '撤回后这条急寻对你不再占用位置，可以改看别的急寻；发起者不会被扣分，你也不会。',
      actions: [
        { label: '确认撤回', tone: 'lime', run: withdraw },
        { label: '继续等待' }
      ]
    });
  });

  if (wantRespond && !joined && !closed && !isFull()) {
    QM.toast('点下面的按钮即可加入这条急寻');
    const button = $('#needRespond');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && !document.body.classList.contains('qm-lite')) {
      button.animate?.(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }],
        { duration: 620, easing: 'ease-out' }
      );
    }
  }
})();
