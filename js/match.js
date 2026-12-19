(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const feed = byId('matchFeed');
  const scroller = byId('matchScroller');
  if (!feed || !scroller) return;

  const cardTemplate = byId('matchCard');
  const sentinel = byId('matchSentinel');
  const modeToggle = byId('matchMode');
  const modeIcon = modeToggle?.querySelector('i.iconfont');
  const dialog = byId('matchDialog');
  const dialogTitle = byId('matchDialogTitle');
  const body = byId('matchDialogBody');
  const progressEntry = byId('progressEntry');
  const publishEntry = byId('publishEntry');
  const searchEntry = byId('matchSearch');
  const toast = byId('matchToast');
  const now = Date.now();
  const scenes = [
    ['出行', 'nearby-road', ['拼车去南京南站', '同行去地铁站', '骑行去羊山公园', '结伴去博物馆'], ['南京南站', '仙林中心站', '羊山公园', '南京博物院'], ['南门公交站', '东门停车区', '北门报刊亭']],
    ['娱乐', 'nearby-dinner', ['卡坦岛新手局', '组队玩阿瓦隆', '拼一桌三国杀', '一起推理海龟汤'], null, ['社团活动室', '学生活动中心', '校园咖啡馆']],
    ['运动', 'nearby-basketball', ['半场三对三', '一起练定点投篮', '约一轮罚球赛', '双人传球训练'], null, ['东区篮球场', '南苑球场', '体育馆副馆']],
    ['学习', 'nearby-study', ['互讲高数错题', '英语口语对练', '模拟考研面试', '一起复盘算法题'], null, ['图书馆研讨室', '教学楼讨论区', '书院共享空间']],
    ['兴趣', 'recommend', ['交换推理小说', '一起画校园速写', '交流手帐拼贴', '聊聊最近读的诗集'], null, ['书院阅读角', '艺术楼大厅', '大学生活动中心']]
  ];
  const names = ['子衿', '思齐', '阿澄', '小周', '知夏', '一帆', '阿宁', '若竹', '嘉树', '小陶', '舒言'];
  const batchSize = 10;
  const waveLength = 300000;
  const waveAt = time => Math.max(0, Math.floor((time - demoEpoch) / waveLength));
  function record(position, wave, baseEpoch = demoEpoch) {
    const i = position - urgentMatches.length;
    const epoch = baseEpoch + wave * waveLength;
    let item = urgentMatches[position];
    let startAt;
    if (!item) {
      const [type, photo, topics, destinations, places] = scenes[i % scenes.length];
      const round = Math.floor(i / scenes.length);
      const topic = (round + i % scenes.length) % topics.length;
      const place = places[(Math.floor(round / topics.length) + topic) % places.length];
      const matched = 1 + i % 3;
      const duration = [5, 10, 20][Math.abs(i) % 3];
      startAt = new Date(epoch + (20 + i % 90) * 60000);
      item = { id: `campus-${wave}-${i}`, type, photo, place, title: topics[topic], destination: destinations?.[topic] || place,
        author: names[(i * 7) % names.length], level: `Lv.${2 + round % 4}`, matched, total: Math.min(maxMatchPeople, matched + 1 + round % 2),
        // 模拟数据的倒计时只使用 5 / 10 / 20 分钟三档，截止时间从所在批次起点开始计算。
        duration, start: startAt.toTimeString().slice(0, 5), seconds: duration * 60,
        fee: type === '出行' ? '按实际交通费用分摊' : '免费', note: `${place}集合，到场后一起${topics[topic]}。` };
    }
    const deadline = i < 0 ? demoDeadline(item, now) : epoch + item.seconds * 1000;
    const windowMs = i < 0 ? demoDuration(item) * 60000 : item.seconds * 1000;
    const identity = startAt ? `${item.id}:${baseEpoch}` : item.id;
    const departureLabel = formatDepartureLabel(startAt || item.start);
    return { item, identity, baseEpoch, deadline, window: windowMs, departure: departureLabel, position, mockCertified: true };
  }
  const responds = new Map();
  const favoritePrefix = 'jida.match.favorite.v1:';
  const formatDate = value => new Date(value).toLocaleString('zh-CN', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
  });
  const pad2 = value => String(value).padStart(2, '0');
  const formatDepartureDate = value => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '待定';
    return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  };
  const formatDepartureLabel = value => {
    const text = value instanceof Date ? '' : String(value ?? '');
    const date = value instanceof Date
      ? value
      : (typeof value === 'number' || /^\d{12,}$/.test(text)
        ? new Date(Number(value))
        : (/[-/]/.test(text) ? new Date(Date.parse(text)) : null));
    if (!date || Number.isNaN(date.getTime())) return departure(value);
    const today = new Date(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(today.getDate() + 1);
    const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    if (date.toDateString() === today.toDateString()) return `今天 ${clock}`;
    if (date.toDateString() === tomorrow.toDateString()) return `明天 ${clock}`;
    return formatDepartureDate(date);
  };
  const route = (place, destination) => destination && place !== destination ? `${place} → ${destination}` : place;
  const confirmDeadline = (expires, time) => Math.min(expires, time + 60000);
  const candidateName = '同校同学';
  let mode = 'single';
  let cursor = 0;
  const loaded = new Map();
  const nearby = new Set();
  const columns = [0, 1].map(() => element('div', '', 'match-column'));
  const columnCounts = [0, 0];
  const empty = element('p', '暂时没有可响应的急寻。你仍可以发布一条。', 'match-empty');
  const clockObserver = new IntersectionObserver(changes => {
    for (const { target, isIntersecting } of changes) {
      const entry = loaded.get(target.dataset.id);
      if (!entry) continue;
      if (isIntersecting) {
        nearby.add(entry);
        entry.clock.textContent = countdown(entry.deadline - Date.now());
      } else nearby.delete(entry);
    }
  }, { root: scroller, rootMargin: '160px' });
  let opener;
  let previousOverflow;
  let view;
  let signature;
  let toastTimer;
  let seedRound;
  let ownBusy = false;
  const BROWSE_KEY = 'jida.match.browse.v1';
  const BROWSE_RESTORE_KEY = 'jida.match.browse.restore.v1';

  function saveBrowseState() {
    try {
      sessionStorage.setItem(BROWSE_KEY, JSON.stringify({
        mode,
        scrollTop: scroller.scrollTop,
        cursor,
        savedAt: Date.now()
      }));
    } catch { /* ignore */ }
  }

  function readBrowseState() {
    try {
      const state = JSON.parse(sessionStorage.getItem(BROWSE_KEY) || 'null');
      if (!state || !['single', 'grid'].includes(state.mode)) return null;
      if (!Number.isFinite(state.scrollTop) || !Number.isFinite(state.cursor)) return null;
      return state;
    } catch {
      return null;
    }
  }

  function takeBrowseRestoreFlag() {
    try {
      const requested = sessionStorage.getItem(BROWSE_RESTORE_KEY) === '1';
      sessionStorage.removeItem(BROWSE_RESTORE_KEY);
      return requested;
    } catch {
      return false;
    }
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  }
  window.JidaToast = showToast;

  function show(next, trigger) {
    view = next;
    signature = undefined;
    dialog.dataset.panel = ['detail', 'missing'].includes(next.kind) ? 'detail' : 'sheet';
    if (!dialog.open) {
      opener = trigger || document.activeElement;
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      renderView();
      dialog.showModal();
    } else {
      renderView();
    }
    dialog.scrollTop = 0;
    const responseAction = next.respond && body.querySelector('.match-sheet-actions button');
    if (responseAction) {
      responseAction.focus();
      responseAction.scrollIntoView({ block: 'nearest' });
    } else {
      (['search', 'share'].includes(next.kind) ? body.querySelector('input') : dialogTitle).focus({ preventScroll: true });
    }
    if (next.kind === 'share') body.querySelector('input').select();
  }

  function heading(title, message = '') {
    dialogTitle.textContent = title;
    body.replaceChildren();
    if (message) body.append(element('p', message));
  }

  function facts(rows) {
    const list = element('dl', '', 'match-facts');
    for (const [label, value] of rows) {
      const row = element('div');
      row.append(element('dt', label), element('dd', value));
      list.append(row);
    }
    body.append(list);
  }

  function status(text) {
    const notice = element('p', text, 'match-status');
    notice.setAttribute('role', 'status');
    body.append(notice);
    return notice;
  }

  function clock(until, label) {
    const line = status('');
    line.removeAttribute('role');
    line.append(`${label} `);
    const time = element('time');
    time.dataset.until = until;
    line.append(time);
  }

  function button(label, action, className = 'match-lime') {
    const control = element('button', label, className);
    control.type = 'button';
    control.addEventListener('click', action);
    return control;
  }

  function actions(...buttons) {
    const group = element('div', '', 'match-sheet-actions');
    group.append(...buttons);
    body.append(group);
  }

  function errorLine() {
    const line = element('p', '', 'match-error');
    line.setAttribute('role', 'alert');
    return line;
  }

  const demoAvatars = [
    'avatar.jpg', 'nearby-basketball.jpg', 'nearby-dinner.jpg', 'nearby-study.jpg',
    'hero-campus.jpg', 'nearby-road.jpg', 'recommend.jpg',
  ];

  function syncFavorite(entry, control = entry.node.querySelector('[data-action="favorite"]')) {
    let saved = false;
    try {
      saved = localStorage.getItem(favoritePrefix + entry.identity) === '1';
    } catch {
      // Browsers may block local storage.
    }
    if (!control) return;
    control.checked = saved;
    const label = saved ? '取消收藏' : '收藏';
    control.setAttribute('aria-label', label);
    control.title = label;
  }

  function toggleFavorite(entry, control) {
    const key = favoritePrefix + entry.identity;
    const saved = control.checked;
    try {
      if (saved) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
      showToast(saved ? '已收藏' : '已取消收藏');
    } catch {
      showToast('无法保存收藏，请检查浏览器存储权限');
    }
    syncFavorite(entry, control);
  }

  function shareCard(entry) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('need', entry.item.id);
    if (entry.identity !== entry.item.id) url.searchParams.set('matchEpoch', entry.baseEpoch);
    const link = url.href;
    if (!window.JidaShare) return;
    const idText = String(entry.item.id).replace(/["\\]/g, '\\$&');
    window.JidaShare.open({
      heading: '分享急寻',
      subtitle: '把这条急寻发给想一起出发的搭子',
      title: entry.item.title,
      meta: `${entry.item.type || '急寻'} · ${entry.departure || '时间待定'}`,
      url: link,
      fallbackSelector: `.match-card[data-id="${idText}"] [data-action="share"]`
    });
  }

  function card(entry) {
    const { item, departure: start, position } = entry;
    const node = cardTemplate.content.firstElementChild.cloneNode(true);
    const field = name => node.querySelector(`[data-field="${name}"]`);
    const photo = node.querySelector('.match-photo img');
    photo.src = `./assets/${item.photo}.jpg`;
    photo.loading = position < 2 ? 'eager' : 'lazy';
    const values = {
      type: item.type, title: item.title, start, route: item.destination || '未填写',
      capacity: `已匹配 ${item.matched}/${item.total} 人`,
      spots: `还差 ${item.total - item.matched} 人`, author: item.author,
      school: item.school || '仙林校区木叶沁学院', level: item.level
    };
    for (const [name, value] of Object.entries(values)) field(name).textContent = value;
    field('verified').hidden = !entry.mockCertified;
    const avatarIndex = position % demoAvatars.length;
    field('avatar').src = `./assets/${demoAvatars[avatarIndex]}`;
    const participants = field('participants');
    participants.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < item.matched; i++) {
      const avatar = element('img');
      avatar.alt = '';
      avatar.src = `./assets/${demoAvatars[(avatarIndex + i) % demoAvatars.length]}`;
      participants.append(avatar);
    }
    node.dataset.id = item.id;
    // 急寻详情已重做为独立页面：把当前条目交接过去，避免两处各写一套生成逻辑。
    const openNeed = isRespond => () => {
      saveBrowseState();
      try {
        sessionStorage.setItem(BROWSE_RESTORE_KEY, '1');
        sessionStorage.setItem('jida.qm.handoff', JSON.stringify({
          id: item.id, identity: entry.identity, item, departure: entry.departure, deadline: entry.deadline, window: entry.window, position
        }));
      } catch {
        // 存储不可用时详情页会回落到数据源查找。
      }
      window.QMSession?.rememberInterest({
        id: item.id,
        type: item.type,
        destination: item.destination || '',
        project: item.project || ''
      });
      location.href = `./need.html?id=${encodeURIComponent(item.id)}${isRespond ? '&respond=1' : ''}`;
    };
    const detail = node.querySelector('[data-action="detail"]');
    detail.addEventListener('click', openNeed(false));
    const respond = node.querySelector('[data-action="respond"]');
    respond.addEventListener('click', openNeed(true));
    const favorite = node.querySelector('[data-action="favorite"]');
    syncFavorite(entry, favorite);
    favorite.addEventListener('change', () => toggleFavorite(entry, favorite));
    const share = node.querySelector('[data-action="share"]');
    share.addEventListener('click', () => shareCard(entry, share));
    entry.clock = node.querySelector('.match-clock time');
    entry.clock.textContent = countdown(entry.deadline - Date.now());
    return node;
  }

  function placeCard(entry) {
    entry.node.querySelectorAll('button[data-action]:not([data-action="detail"])').forEach(control => {
      control.hidden = mode === 'grid';
    });
    if (mode === 'single') return feed.append(entry.node);
    const side = columnCounts[0] <= columnCounts[1] ? 0 : 1;
    entry.side = side;
    columnCounts[side]++;
    columns[side].append(entry.node);
  }

  function appendBatch(time) {
    let added = 0;
    const wave = waveAt(time);
    while (added < batchSize) {
      const entry = record(cursor++, wave);
      if (entry.deadline <= time) continue;
      empty.remove();
      loaded.set(entry.item.id, entry);
      entry.node = card(entry);
      placeCard(entry);
      clockObserver.observe(entry.node);
      added++;
    }
    if (!loaded.size && !empty.isConnected) feed.append(empty);
  }

  function observeTail() {
    tailObserver.unobserve(sentinel);
    tailObserver.observe(sentinel);
  }

  const tailObserver = new IntersectionObserver(changes => {
    if (!changes.at(-1)?.isIntersecting || dialog.open) return;
    appendBatch(Date.now());
    observeTail();
  }, { root: scroller, rootMargin: '0px 0px 480px' });

  function refreshFeed(time) {
    for (const entry of loaded.values()) {
      if (entry.deadline > time) continue;
      clockObserver.unobserve(entry.node);
      nearby.delete(entry);
      loaded.delete(entry.item.id);
      if (mode === 'grid') columnCounts[entry.side]--;
      entry.node.remove();
    }
    if (!loaded.size && !empty.isConnected) appendBatch(time);
    if (!dialog.open) for (const entry of nearby) entry.clock.textContent = countdown(entry.deadline - time);
  }

  function updateModeToggle() {
    const single = mode === 'single';
    const label = single ? '切换为双列浏览' : '切换为单列浏览';
    modeToggle?.setAttribute('aria-label', label);
    modeIcon?.classList.toggle('icon-shuanglie', single);
    modeIcon?.classList.toggle('icon-Gc_67_public-MenuOutlined', !single);
  }

  function changeMode(next) {
    if (next === mode) return;
    // Keep the card nearest the scroller's reading line when changing layouts.
    const top = scroller.getBoundingClientRect().top + scroller.clientTop;
    const bottom = top + scroller.clientHeight;
    const line = top + scroller.clientHeight * .38;
    let anchor, fraction, distance = Infinity;
    for (const entry of loaded.values()) {
      const rect = entry.node.getBoundingClientRect();
      if (rect.bottom <= top || rect.top >= bottom) continue;
      const gap = Math.max(rect.top - line, line - rect.bottom, 0);
      if (gap < distance) {
        anchor = entry.node;
        fraction = Math.min(1, Math.max(0, (line - rect.top) / Math.max(1, rect.height)));
        distance = gap;
        if (!gap) break;
      }
    }
    mode = next;
    feed.dataset.layout = mode;
    columnCounts.fill(0);
    feed.replaceChildren(...(mode === 'grid' ? columns : []));
    for (const entry of loaded.values()) placeCard(entry);
    if (!loaded.size) feed.append(empty);
    updateModeToggle();
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      scroller.scrollTop += mode === 'single' ? rect.top - top : rect.top + fraction * rect.height - line;
    }
  }

  function responsePhase(entry, time) {
    const response = responds.get(entry.identity);
    if (response?.phase === 'room') return 'room';
    if (time >= entry.deadline) return 'expired';
    if (response?.phase === 'confirm' && time >= response.until) return 'late';
    return response?.phase || 'ready';
  }

  function renderDetail(entry, time) {
    const { item } = entry;
    const phase = responsePhase(entry, time);
    const key = `detail:${phase}`;
    if (signature === key) return;
    signature = key;
    heading(item.title);
    const hero = element('img', '', 'match-detail-hero');
    hero.alt = '';
    hero.src = `./assets/${item.photo}.jpg`;
    hero.decoding = 'async';
    body.prepend(hero);
    facts([
      ['集合地点', item.place], ['目的地', item.destination || '未填写'], ['出发时间', entry.departure],
      ['费用', item.fee],
      ['名额', `${item.matched} / ${item.total} 人`], ['分类', item.type],
      ['发布者', `${item.author} · ${item.level}${entry.mockCertified ? ' · 学生认证' : ''}`],
      ['备注', item.note || '无'],
      ['安全提醒', '建议在公共地点集合，先核对路线、时间及费用；勿提前转账或提供个人联系方式。']
    ]);
    const change = (from, next) => () => {
      const at = Date.now();
      if (from.includes(responsePhase(entry, at))) {
        responds.set(entry.identity, { phase: next, until: next === 'confirm' ? confirmDeadline(entry.deadline, at) : 0 });
      }
      renderView(true);
    };
    const withdraw = button('撤回响应', change(['waiting', 'confirm'], 'withdrawn'), 'match-secondary');
    if (phase !== 'expired' && phase !== 'room') clock(entry.deadline, '总窗口剩余');
    if (phase === 'waiting') {
      status('响应已提交，等待发布者选择。');
      actions(button('发布者选择我', change(['waiting'], 'confirm')),
        button('发布者婉拒', change(['waiting'], 'declined'), 'match-secondary'), withdraw);
    } else if (phase === 'confirm') {
      clock(responds.get(entry.identity).until, '确认剩余');
      actions(button('确认成局', change(['confirm'], 'room')), withdraw);
    } else if (phase === 'room') {
      status('双方已确认成局。');
      actions(button('查看房间预览', () => show({ kind: 'room', name: item.title, place: item.place,
        start: entry.departure, back: view })));
    } else if (phase === 'expired') {
      status('本轮急寻已超时，不能再响应。');
      actions(button('返回附近急寻', () => dialog.close(), 'match-secondary'));
    } else {
      const messages = { withdrawn: '已撤回，不扣信用分。', declined: '发布者婉拒了这次响应。', late: '确认已超时，本次响应失效。' };
      if (messages[phase]) status(messages[phase]);
      actions(button(phase === 'ready' ? '响应急寻' : '重新响应',
        change(['ready', 'withdrawn', 'declined', 'late'], 'waiting')));
    }
  }

  function readOwn(time = Date.now()) {
    try {
      let need = JSON.parse(localStorage.getItem(ownKey));
      if (!need) return { phase: 'empty' };
      if (need.id.startsWith('demo-ride-')) {
        if (seedRound?.id !== need.id || need.created > seedRound.created) seedRound = ownMatch() || need;
        if (seedRound.created > need.created) need = seedRound;
      }
      need = limitOwnMatchSize(need);
      // 新流程以 phase 为唯一状态字段：非匹配中时不再占用「我的急寻」入口
      if (window.QMSession) {
        const current = window.QMSession.phaseOf(need);
        if (current !== 'matching') return { phase: current, need };
      }
      if (need.status === 'room' || need.status === 'canceled') return { phase: need.status, need };
      if (need.expires <= time) return { phase: 'expired', need };
      if (need.chosen && need.confirmUntil > time) return { phase: 'confirm', need };
      if (need.chosen) return { phase: 'late', need };
      return { phase: need.candidate ? 'candidate' : 'matching', need };
    } catch {
      return { phase: 'storage-error' };
    }
  }

  function isActive(phase) {
    return ['matching', 'candidate', 'confirm', 'late'].includes(phase);
  }

  function refreshEntry(time) {
    const active = isActive(readOwn(time).phase);
    const visible = active ? progressEntry : publishEntry;
    const hidden = active ? publishEntry : progressEntry;
    const transferFocus = document.activeElement === hidden;
    visible.hidden = false;
    hidden.hidden = true;
    if (transferFocus && !dialog.open) visible.focus({ preventScroll: true });
  }

  function ownVersion({ phase, need }) {
    return JSON.stringify([phase, need?.id, need?.created, need?.revision]);
  }

  function writeOwn(need) {
    localStorage.setItem(ownKey, JSON.stringify(need));
    window.dispatchEvent(new Event('ownchange'));
  }

  async function updateOwn(action, error, control) {
    if (ownBusy) return;
    ownBusy = true;
    if (control) control.disabled = true;
    error.textContent = '';
    try {
      const result = await withOwnLock(() => action(Date.now()));
      if (result && dialog.open) show(result);
    } catch {
      if (error.isConnected) error.textContent = '保存失败，请检查浏览器存储权限后重试。';
    } finally {
      if (control) control.disabled = false;
      ownBusy = false;
    }
  }

  function openPublish() {
    location.href = './publish.html?from=match';
  }

  function renderProgress(time) {
    const own = readOwn(time);
    const { phase, need } = own;
    const version = ownVersion(own);
    if (view.kind === 'cancel' && version !== view.version) view = { kind: 'progress' };
    const key = `${view.kind}:${version}`;
    if (signature === key) return;
    signature = key;
    heading(view.kind === 'cancel' ? '确认取消这条急寻？' : '我的急寻');
    if (!need) {
      status(phase === 'storage-error' ? '无法读取记录，请检查浏览器存储权限。' : '你还没有发布急寻。');
      if (phase !== 'storage-error') actions(button('发布急寻', openPublish));
      return;
    }
    const { project, cover, place, destination, duration, radius, gender } = need;
    if (project && typeof cover === 'string' && cover.startsWith('data:image/jpeg;base64,')) {
      const image = element('img', '', 'match-progress-cover');
      image.alt = '急寻封面';
      image.decoding = 'async';
      image.src = cover;
      body.prepend(image);
    }
    const rows = [['急寻', need.title], ['类型', need.type]];
    if (project) {
      if (place) rows.push(['集合地点', place]);
      if (destination) rows.push(['目的地', destination]);
      if (duration) rows.push(['匹配时长', `${duration} 分钟`]);
      if (radius) rows.push(['附近半径', `${radius} km`]);
      if (gender) rows.push(['性别要求', gender]);
    } else {
      rows.push(['路线', route(place || '仙林南门', destination)]);
    }
    rows.push(['出发时间', formatDate(need.start)], ['已匹配 / 总数', `${need.matched} / ${need.total} 人`], ['备注', need.note || '无']);
    facts(rows);
    const error = errorLine();
    const mutate = (label, action, className) => {
      const control = button(label, () => updateOwn(at => {
        const latest = readOwn(at);
        if (latest.phase === 'storage-error') throw new Error();
        if (ownVersion(latest) !== version) return { kind: 'progress' };
        const updated = { ...latest.need, revision: (latest.need.revision || 0) + 1 };
        action(updated, at);
        writeOwn(updated);
        return { kind: 'progress' };
      }, error, control), className);
      return control;
    };
    const clearCandidate = (updated, feedback) => {
      delete updated.candidate;
      delete updated.chosen;
      delete updated.confirmUntil;
      updated.feedback = feedback;
    };
    const finish = (updated, at, outcome) => {
      if (updated.id.startsWith('demo-ride-')) updated.id = `local-${updated.id}`;
      updated.expires = at;
      updated.status = outcome;
      clearCandidate(updated, '');
    };
    if (isActive(phase)) clock(need.expires, '匹配剩余');
    if (view.kind === 'cancel') {
      status('取消会结束当前匹配，并使未确认的响应失效。之后可以重新发布。');
      actions(mutate('确认取消急寻', (updated, at) => finish(updated, at, 'canceled')),
        button('继续匹配', () => show({ kind: 'progress' }), 'match-secondary'));
    } else if (isActive(phase)) {
      const cancel = button('取消急寻', () => show({ kind: 'cancel', version }), 'match-secondary');
      if (phase === 'confirm') {
        status(`已选择${need.candidate}，等待对方确认。`);
        clock(need.confirmUntil, '对方确认剩余');
        actions(mutate('对方确认成局', (updated, at) => {
          updated.matched = Math.min(updated.matched + 1, updated.total, maxMatchPeople);
          finish(updated, at, 'room');
        }), mutate('对方撤回', updated => clearCandidate(updated, '对方已撤回，继续匹配。'), 'match-secondary'), cancel);
      } else if (phase === 'candidate') {
        status(`${need.candidate}已响应，暂不占用正式名额。`);
        actions(mutate('选择候选人', (updated, at) => {
          updated.chosen = true;
          updated.confirmUntil = confirmDeadline(updated.expires, at);
        }), mutate('婉拒候选人', updated => clearCandidate(updated, '已婉拒候选人，继续匹配。'), 'match-secondary'), cancel);
      } else {
        status(phase === 'late' ? '对方确认超时，本次响应已失效，继续匹配。' : need.feedback || '匹配中，暂无待确认的响应。');
        actions(mutate('添加候选人', updated => {
          clearCandidate(updated, '');
          updated.candidate = candidateName;
        }), cancel);
      }
    } else if (phase === 'room') {
      status('双方已确认成局，可进入活动房间。');
      actions(button('查看房间预览', () => show({ kind: 'room', name: need.title, place, destination,
        start: formatDate(need.start), back: { kind: 'progress' } })),
      button('发布新急寻', openPublish, 'match-secondary'));
    } else {
      status(phase === 'expired' ? '匹配窗口已结束，未成局，不扣信用分。' : '急寻已取消，可重新发布。');
      actions(button('发布新急寻', openPublish));
    }
    body.append(error);
  }

  function renderSearch(time) {
    if (signature === 'search') {
      view.refreshResults(time);
      return;
    }
    signature = 'search';
    heading('搜索急寻', '仅搜索当前已加载、仍可响应的急寻。');
    const state = view;
    const form = element('form', '', 'match-form');
    const label = element('label', '关键词');
    const input = element('input');
    input.type = 'search';
    input.name = 'keyword';
    input.placeholder = '标题、地点、分类或发布者';
    input.value = state.query || '';
    label.append(input);
    const submit = element('button', '搜索', 'match-lime');
    submit.type = 'submit';
    form.append(label, submit);
    const notice = element('p', '', 'match-search-status');
    notice.setAttribute('role', 'status');
    const list = element('ul', '', 'match-search-results');
    body.append(form, notice, list);
    let rendered;
    state.refreshResults = at => {
      const terms = state.query?.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean) || [];
      const results = terms.length ? [...loaded.values()].filter(entry => {
        if (entry.deadline <= at || responsePhase(entry, at) === 'room') return false;
        const { title, place, destination, type, author } = entry.item;
        const summary = [title, place, destination, type, author].join(' ').toLocaleLowerCase();
        return terms.every(term => summary.includes(term));
      }) : [];
      const key = `${Boolean(terms.length)}:${results.map(({ item }) => item.id).join(',')}`;
      if (rendered === key) return;
      rendered = key;
      notice.textContent = !terms.length ? '输入关键词查找急寻。' : results.length ? `找到 ${results.length} 条急寻。` : '没有找到相关急寻，试试其他关键词。';
      list.replaceChildren(...results.map(entry => {
        const row = element('li');
        const control = button('', () => show({ kind: 'detail', entry, back: state }), 'match-search-result');
        control.append(element('strong', entry.item.title), element('small', `${entry.item.type} · ${route(entry.item.place, entry.item.destination)}`));
        row.append(control);
        return row;
      }));
    };
    const search = () => {
      state.query = input.value;
      state.refreshResults(Date.now());
    };
    form.addEventListener('submit', event => {
      event.preventDefault();
      search();
    });
    input.addEventListener('input', event => { if (!event.isComposing) search(); });
    input.addEventListener('compositionend', search);
    state.refreshResults(time);
  }

  function renderView(refocus = false, time = Date.now()) {
    const previous = signature;
    const hadBodyFocus = body.contains(document.activeElement);
    if (view.kind === 'detail') renderDetail(view.entry, time);
    else if (view.kind === 'search') renderSearch(time);
    else if (view.kind === 'progress' || view.kind === 'cancel') renderProgress(time);
    else if (signature !== view.kind) {
      signature = view.kind;
      if (view.kind === 'room') {
        heading('房间预览', '双方确认成局后，可在这里查看集合信息。');
        const rows = [['急寻', view.name]];
        if (view.place) rows.push(['集合地点', view.place]);
        if (view.destination) rows.push(['目的地', view.destination]);
        rows.push(['出发时间', view.start]);
        facts(rows);
        actions(button('返回成局结果', () => show(view.back), 'match-secondary'));
      } else if (view.kind === 'share') {
        heading('分享急寻', '请复制下方链接发送给同学。');
        const fields = element('div', '', 'match-form');
        const label = element('label', '分享链接');
        const input = element('input');
        input.type = 'text';
        input.readOnly = true;
        input.value = view.link;
        input.addEventListener('click', () => input.select());
        label.append(input);
        fields.append(label);
        body.append(fields);
        actions(button('完成', () => dialog.close(), 'match-secondary'));
      } else {
        heading('找不到这条急寻', '这条链接无效，或急寻已不可用。');
        actions(button('返回附近急寻', () => dialog.close(), 'match-secondary'));
      }
    }
    body.querySelectorAll('[data-until]').forEach(label => {
      label.textContent = countdown(Number(label.dataset.until) - time);
    });
    if (refocus || (hadBodyFocus && previous !== signature)) dialogTitle.focus({ preventScroll: true });
  }

  function refresh() {
    const time = Date.now();
    refreshEntry(time);
    refreshFeed(time);
    if (dialog.open && view) renderView(false, time);
  }

  let backdropStart = false;
  function outside(event) {
    const rect = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom);
  }
  dialog.addEventListener('pointerdown', event => { backdropStart = outside(event); });
  dialog.addEventListener('click', event => {
    if (backdropStart && outside(event)) dialog.close();
    backdropStart = false;
  });
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.querySelector('.match-detail-back').addEventListener('click', () => {
    if (view.back) show(view.back);
    else dialog.close();
  });
  dialog.addEventListener('cancel', event => {
    if (view.kind !== 'detail' || !view.back) return;
    event.preventDefault();
    show(view.back);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    document.body.style.overflow = previousOverflow;
    view = undefined;
    refreshEntry(Date.now());
    const fallback = progressEntry.hidden ? publishEntry : progressEntry;
    const target = opener?.isConnected && opener.getClientRects().length && opener !== document.body ? opener : fallback;
    target.focus({ preventScroll: true });
    observeTail();
  });

  updateModeToggle();
  modeToggle?.addEventListener('click', () => changeMode(mode === 'single' ? 'grid' : 'single'));
  publishEntry.addEventListener('click', () => {
    const { phase } = readOwn();
    if (isActive(phase) || phase === 'storage-error') {
      location.href = './matching.html';
      return;
    }
    openPublish();
  });
  progressEntry.addEventListener('click', () => {
    location.href = './matching.html';
  });
  searchEntry.addEventListener('click', () => { window.location.href = './search.html?from=match'; });
  document.querySelectorAll('[data-coming]').forEach(tab => tab.addEventListener('click', () =>
    showToast(`${tab.dataset.coming}暂未开放`)));
  window.addEventListener('storage', event => {
    if (!event.key || event.key === ownKey) refresh();
    if (!event.key || event.key.startsWith(favoritePrefix)) {
      for (const entry of loaded.values()) {
        if (!event.key || event.key === favoritePrefix + entry.identity) syncFavorite(entry);
      }
    }
  });
  window.addEventListener('ownchange', refresh);
  window.addEventListener('pagehide', saveBrowseState);
  function syncAllFavorites() {
    for (const entry of loaded.values()) {
      syncFavorite(entry);
    }
  }
  window.addEventListener('pageshow', event => {
    refresh();
    syncAllFavorites();
    if (event.persisted) {
      try {
        sessionStorage.removeItem(BROWSE_RESTORE_KEY);
      } catch { /* ignore */ }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    refresh();
    syncAllFavorites();
  });
  window.addEventListener('focus', syncAllFavorites);
  const params = new URLSearchParams(location.search);
  const restoreRequested = takeBrowseRestoreFlag();
  const restoreState = restoreRequested && params.get('progress') !== '1' && !params.has('need')
    ? readBrowseState()
    : null;
  if (restoreState?.mode === 'grid') {
    mode = 'grid';
    feed.dataset.layout = mode;
    feed.replaceChildren(...columns);
    columnCounts.fill(0);
    updateModeToggle();
  }
  refreshEntry(now);
  appendBatch(now);
  if (restoreState) {
    let batches = 0;
    while (cursor < restoreState.cursor && batches < 60) {
      const before = cursor;
      appendBatch(Date.now());
      batches += 1;
      if (cursor === before) break;
    }
    const restoreScroll = () => {
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      scroller.scrollTop = Math.min(Math.max(0, Number(restoreState.scrollTop) || 0), max);
    };
    restoreScroll();
    requestAnimationFrame(restoreScroll);
    setTimeout(restoreScroll, 150);
  }
  tailObserver.observe(sentinel);
  setInterval(() => { if (!document.hidden) refresh(); }, 1000);

  if (params.get('progress') === '1') show({ kind: 'progress' }, progressEntry);
  else if (params.has('need')) {
    const id = params.get('need');
    const generated = /^campus-(\d{1,9})-(\d{1,9})$/.exec(id);
    const position = generated ? urgentMatches.length + Number(generated[2]) : urgentMatches.findIndex(item => item.id === id);
    const wave = generated ? Number(generated[1]) : 0;
    const sharedEpoch = generated && params.has('matchEpoch');
    const baseEpoch = sharedEpoch ? Number(params.get('matchEpoch')) : demoEpoch;
    const validWave = Number.isSafeInteger(baseEpoch) && baseEpoch > 0 && baseEpoch + wave * waveLength <= now;
    const existing = baseEpoch === demoEpoch ? loaded.get(id) : null;
    const entry = existing || (position >= 0 && (!generated || validWave) ? record(position, wave, baseEpoch) : null);
    show(entry ? { kind: 'detail', entry } : { kind: 'missing' }, entry?.node?.querySelector('[data-action="detail"]'));
  }
})();
