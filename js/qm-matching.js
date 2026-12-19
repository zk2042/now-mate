(() => {
  'use strict';

  const qm = window.QMSession;
  const view = window.MatchView;
  if (!qm || !view) return;

  const { slow, query, home } = view;
  const el = id => document.getElementById(id);
  let need = view.read();
  if (!need) return location.replace(home);

  let timer = 0;
  let timers = [];
  function clearTimers() {
    if (timer) {
      clearInterval(timer);
      timer = 0;
    }
    timers.forEach(clearTimeout);
    timers = [];
  }
  const result = () => location.replace(`./result.html${query}`);
  const goResult = () => {
    clearTimers();
    result();
  };
  if ((slow ? need.phase : qm.settle(need).state) !== 'matching') return result();

  const page = document.body;
  const visual = window.MatchingVisual || null;
  const signal = el('liveRadar');
  const timeEl = el('liveTime');
  const stack = el('liveStack');
  const statusEl = el('liveEmpty');

  const ORBIT_ANGLES = [
    [-135],
    [-135, -45],
    [-135, -45, 45],
    [-135, -45, 45, 135]
  ];

  /* ---------- 1. 场景与模式 ------------------------------------------------- */

  const pageTitle = slow ? '活动报名中' : '匹配中';
  page.dataset.mode = slow ? 'slow' : 'fast';
  document.title = `${pageTitle} · 即搭`;
  const barTitle = el('liveBarTitle');
  if (barTitle) barTitle.textContent = pageTitle;
  el('liveClose').href = home;

  const PHOTO_BY_TYPE = {
    出行: 'nearby-road',
    娱乐: 'nearby-dinner',
    运动: 'nearby-basketball',
    学习: 'nearby-study',
    兴趣: 'recommend',
    生活: 'recommend'
  };
  const photo = el('livePhoto');
  if (photo) {
    const fallback = `./assets/${PHOTO_BY_TYPE[need.type] || 'nearby-road'}.jpg`;
    let photoUsedFallback = false;
    photo.addEventListener('error', () => {
      if (photoUsedFallback) {
        photo.hidden = true;
        return;
      }
      photoUsedFallback = true;
      photo.src = fallback;
    });
    photo.src = need.cover || fallback;
  }

  /* ---------- 2. 核心信息：一行一个字段 ------------------------------------- */
  // 类型 = 发布快匹配时的「分类 + 具体项目」对照，例如「吃饭 · 食堂约饭」。

  el('briefTitle').textContent = need.title || '快匹配';
  // 与发布快匹配表单保持一致：分类 + 具体项目（例如「运动 · 篮球」「学习 · 自习」）。
  const typeText = [need.type, need.project].filter(Boolean).join(' · ');
  el('briefType').textContent = typeText || (slow ? '活动' : '快匹配');
  el('briefStart').textContent = qm.formatStart(need.start);
  el('briefFrom').textContent = need.meetPoint || '校内集合点';
  el('briefTo').textContent = need.destination || '待定';

  if (slow) {
    el('liveLabel').textContent = '已加入人数';
    el('liveTime').removeAttribute('role');
    el('liveCancel').textContent = '返回活动';
    el('liveMembersTitle').textContent = '已加入';
  }

  /* ---------- 3. 时间 / 进度显示 -------------------------------------------- */

  function describeTime(text) {
    const value = String(text);
    if (value.includes(':')) {
      const [minutes, seconds] = value.split(':');
      return `${Number(minutes) || 0} 分 ${Number(seconds) || 0} 秒`;
    }
    if (value.includes('/')) return `${value} 人`;
    return value;
  }

  function renderTime(text) {
    const value = String(text);
    const parts = value.split(/([:/])/);
    timeEl.replaceChildren(...parts.map(part => {
      const span = document.createElement('span');
      span.className = part === ':' || part === '/' ? 'time-sep' : 'time-num';
      span.textContent = part;
      return span;
    }));
    timeEl.setAttribute('aria-label', describeTime(value));
  }

  function updateProgress() {
    const total = Math.max(1, (Number(need.expires) || 0) - (Number(need.created) || 0));
    const left = slow ? 0 : qm.remaining(need);
    const ratio = slow
      ? need.matched / Math.max(1, need.total || 1)
      : Math.min(1, left / total);
    signal.style.setProperty('--progress', `${Math.max(0, Math.min(100, ratio * 100))}%`);
  }

  /* ---------- 4. 成员轨道与状态 --------------------------------------------- */

  function orbitAngles(count) {
    if (count <= 4) return ORBIT_ANGLES[Math.max(0, count - 1)] || ORBIT_ANGLES[0];
    const start = -135;
    const step = 270 / (count - 1);
    return Array.from({ length: count }, (_, index) => start + index * step);
  }

  function memberKey(person) {
    return `${person.name || ''}|${person.avatar || ''}`;
  }

  function setOrbitAngle(node, angle) {
    node.style.setProperty('--a', `${angle}deg`);
    node.style.setProperty('--a-inv', `${-angle}deg`);
  }

  function buildAvatar(person, index, angle, isNew) {
    const node = document.createElement('span');
    node.className = 'orbit-avatar';
    node.dataset.key = memberKey(person);
    setOrbitAngle(node, angle);
    if (index === 0) node.dataset.self = 'true';
    if (isNew) node.classList.add('is-new');
    const face = view.face(person);
    face.alt = person.name || '同行同学';
    face.draggable = false;
    face.addEventListener('dragstart', event => event.preventDefault());
    node.append(face);
    return node;
  }

  function renderMembers(members) {
    const angles = orbitAngles(members.length);
    const existing = [...stack.children];
    const previous = existing.length;
    let prefixMatches = previous <= members.length;
    if (prefixMatches) {
      for (let index = 0; index < previous; index += 1) {
        if (existing[index].dataset.key !== memberKey(members[index])) {
          prefixMatches = false;
          break;
        }
      }
    }
    if (!prefixMatches) stack.replaceChildren();
    const kept = prefixMatches ? previous : 0;
    existing.slice(0, kept).forEach((node, index) => setOrbitAngle(node, angles[index] ?? -135));
    for (let index = kept; index < members.length; index += 1) {
      stack.append(buildAvatar(members[index], index, angles[index] ?? -135, kept > 0));
    }
    stack.dataset.count = String(members.length);
    return previous;
  }

  function updateStatus() {
    const left = Math.max(0, (Number(need.total) || 0) - (Number(need.matched) || 0));
    const joinedText = slow ? '已加入' : '已匹配';
    statusEl.textContent = left > 0
      ? `${joinedText} ${need.matched}/${need.total} 人 · 还差 ${left} 人`
      : `${joinedText} ${need.matched}/${need.total} 人`;
  }

  function maybeJoinPulse(previous, members) {
    if (previous > 0 && members.length > previous) visual?.join?.();
  }

  function paint() {
    const members = view.members(need);
    const previous = renderMembers(members);
    updateStatus();
    el('liveMembersTitle').textContent = slow ? '已加入' : '已匹配';
    if (slow) renderTime(`${need.matched}/${need.total}`);
    updateProgress();
    maybeJoinPulse(previous, members);
  }

  /* ---------- 6. 快匹配：倒计时与演示推进 ----------------------------------- */

  function tick() {
    const left = qm.remaining(need);
    renderTime(qm.time(left));
    updateProgress();
    const urgent = left > 0 && left <= 60000;
    if (urgent) page.dataset.urgent = 'true';
    else delete page.dataset.urgent;
    if (!left) {
      qm.settle(need);
      goResult();
    }
  }

  function respond() {
    if (!qm.remaining(need)) return tick();
    const next = qm.addCandidate(need);
    if (!next || next.matched === need.matched) return;
    need = next;
    if (qm.settle(need).state !== 'matching') return goResult();
    paint();
    tick();
  }

  /* ---------- 7. 取消 / 返回 ------------------------------------------------- */

  el('liveCancel').onclick = () => {
    if (slow) return location.assign(home);
    qm.sheet({
      kicker: '取消匹配',
      title: '确定结束这次匹配？',
      sub: '已经响应的同学会收到结束提醒。重新发起后将重新计时。',
      actions: [
        { label: '继续匹配', tone: 'lime' },
        {
          label: '确认取消',
          tone: 'line',
          run() {
            clearTimers();
            qm.finish('canceled', need);
            location.replace(home);
          }
        }
      ]
    });
  };

  /* ---------- 8. 启动 ------------------------------------------------------- */

  paint();
  if (!slow) {
    tick();
    timer = setInterval(() => {
      if (!document.hidden) tick();
    }, 1000);
    const delays = qm.params.get('auto') === '0' ? [] : [9000, 21000, 36000];
    timers = delays.map(delay => setTimeout(() => respond(), delay));
    window.addEventListener('pagehide', clearTimers);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) tick();
    });
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
})();
