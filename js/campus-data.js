const maxMatchPeople = 4;
const urgentMatches = [
  { id: 'ride', title: '拼车去赶傍晚的高铁', place: '仙林校区东门集合', destination: '南京南站', type: '出行', author: '雨桐', level: 'Lv.4', km: '0.9', start: '17:40', matched: 2, total: 3, fee: '约 ¥18', note: '高铁 18:52', seconds: 496, duration: 10, photo: 'nearby-road' },
  { id: 'games', title: '晚饭后来一局桌游', place: '桌游社活动室', destination: '桌游社活动室', type: '娱乐', author: '小林', level: 'Lv.3', km: '0.6', start: '18:30', matched: 3, total: 4, fee: '免费', note: '新手友好', seconds: 388, duration: 10, photo: 'nearby-dinner' },
  { id: 'basketball', title: '晚场篮球，来打半场', place: '东区篮球场', destination: '东区篮球场', type: '运动', author: '阿远', level: 'Lv.5', km: '0.4', start: '17:20', matched: 3, total: maxMatchPeople, fee: '免费', note: '二对二', seconds: 760, duration: 20, photo: 'nearby-basketball' },
  { id: 'study', title: '一起准备期末考', place: '图书馆一楼', destination: '图书馆自习区', type: '学习', author: '青禾', level: 'Lv.4', km: '0.3', start: '19:10', matched: 1, total: 2, fee: '免费', note: '安静自习', seconds: 520, duration: 10, photo: 'nearby-study' },
  { id: 'books', title: '带一本书来交换', place: '大学生活动中心', destination: '大学生活动中心', type: '兴趣', author: '小许', level: 'Lv.3', km: '0.8', start: '16:00', matched: 2, total: 4, fee: '免费', note: '自带书籍', seconds: 810, duration: 20, photo: 'recommend' }
];
const demoEpoch = Number(sessionStorage.getItem('jida.nearby.epoch')) || Date.now();
sessionStorage.setItem('jida.nearby.epoch', demoEpoch);
// Only fixtures repeat. Compute the round from its epoch so background tabs stay in sync.
function demoDuration(item) {
  const explicit = Number(item?.duration);
  if ([5, 10, 20].includes(explicit)) return explicit;
  return Number(item?.seconds) > 600 ? 20 : 10;
}
function demoDeadline(item, now = Date.now()) {
  const first = demoEpoch + item.seconds * 1000;
  const period = demoDuration(item) * 60000;
  return first + Math.max(0, Math.floor((now - first) / period) + 1) * period;
}
function countdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
function departure(time) {
  const now = new Date();
  return `${time > now.toTimeString().slice(0, 5) ? '今天' : '明天'} ${time}`;
}
// One local demo identity. A production publish needs the same invariant enforced server-side.
const ownKey = 'jida.demo.student.active.v1';
function limitOwnMatchSize(need) {
  if (need?.total > maxMatchPeople) {
    need.total = maxMatchPeople;
    need.seats = maxMatchPeople - 1;
    need.matched = Math.min(need.matched, maxMatchPeople);
  }
  return need;
}
function ownMatch() {
  try {
    const need = JSON.parse(localStorage.getItem(ownKey));
    if (String(need?.id).startsWith('demo-ride-') && Date.now() >= need.expires) {
      const duration = need.expires - need.created;
      const shift = Math.floor((Date.now() - need.created) / duration) * duration;
      need.created += shift;
      need.expires += shift;
      need.start += shift;
      delete need.candidate;
      delete need.chosen;
    }
    if (String(need?.id).startsWith('demo-ride-')) need.matched = 2;
    if (need?.chosen && Date.now() >= need.confirmUntil) {
      delete need.chosen;
      delete need.candidate;
      need.matched = 1;
    }
    if (!need) return null;
    // 新流程以 phase 为唯一状态字段：终态记录保留，便于回看结果
    if (window.QMSession && window.QMSession.phaseOf(need) !== 'matching') return limitOwnMatchSize(need);
    return need.expires > Date.now() ? limitOwnMatchSize(need) : null;
  } catch { return null; }
}
function withOwnLock(action) {
  return navigator.locks ? navigator.locks.request(ownKey, action) : Promise.resolve().then(action);
}
withOwnLock(() => {
  const seedKey = 'jida.demo.student.firstNeed.v1';
  if (new URLSearchParams(location.search).get('demo') !== '1' || localStorage.getItem(seedKey)) return;
  if (!ownMatch()) {
    const now = Date.now();
    const created = now - 138000;
    localStorage.setItem(ownKey, JSON.stringify({
      id: `demo-ride-${created}`, type: '出行', title: '仙林南门 → 南京南站', destination: '南京南站',
      start: now + 1800000, seats: 2, matched: 2, total: 3, note: '南门集合，预计每人约 ¥18',
    created, duration: 10, expires: created + 600000
    }));
  }
  localStorage.setItem(seedKey, '1');
  window.dispatchEvent(new Event('ownchange'));
});
function displayOwn(el) {
  const need = ownMatch();
  el.hidden = !need;
  if (!need) { el.replaceChildren(); delete el.dataset.need; return; }
  const count = need.candidate ? 1 : 0;
  const state = `${need.id}:${need.created}:${count}:${Boolean(need.chosen)}`;
  if (el.dataset.need !== state) {
    el.dataset.need = state;
    el.innerHTML = `
      <header><b></b><span class="route-tag"></span></header>
      <h3 class="own-title"></h3>
      <dl class="own-facts"></dl>
      <div class="own-countdown">
        <progress max="1" aria-label="剩余匹配时间"></progress>
        <time></time>
      </div>
      <footer><div class="matched-avatars" aria-label="已匹配成员"></div></footer>`;
    el.querySelector('.route-tag').textContent = need.type;
    el.querySelector('h3').textContent = need.title;
    const matched = Number(need.matched) || 1;
    const total = Number(need.total) || matched + Number(need.seats || 1);
    const destination = need.destination || need.title.split('→').at(-1).trim();
    for (const [label, value] of [['出发时间', new Date(need.start).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })], ['已匹配 / 总数', `${matched} / ${total} 人`], ['目的地', destination]]) {
      const field = document.createElement('div');
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label; dd.textContent = value;
      field.append(dt, dd); el.querySelector('.own-facts').append(field);
    }
    const avatarSources = [
      ['./assets/cover4.webp', '我的头像', '72% 34%'],
      ['./assets/jplenio-ocean-3605547_1920.jpg', '已匹配同学头像', '34% 42%']
    ];
    for (const [src, alt, position] of avatarSources.slice(0, Math.min(matched, avatarSources.length))) {
      const avatar = new Image();
      avatar.src = src; avatar.alt = alt; avatar.style.objectPosition = position;
      el.querySelector('.matched-avatars').append(avatar);
    }
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'own-progress';
    const settledPhase = window.QMSession ? window.QMSession.phaseOf(need) : 'matching';
    action.textContent = settledPhase === 'matching' ? '查看进度 ›' : '查看结果 ›';
    el.querySelector('footer').append(action);
    const phaseLabel = settledPhase === 'matching'
      ? (need.chosen ? '等待对方确认' : count ? '待确认' : '匹配中')
      : settledPhase === 'success' ? '已成局'
        : settledPhase === 'partial' ? '未满员成局'
          : settledPhase === 'canceled' ? '已关闭' : '已结束';
    el.querySelector('header b').textContent = `我的快匹配 · ${phaseLabel}`;
  }
  const liveLeft = need.expires - Date.now();
  const livePhase = window.QMSession ? window.QMSession.phaseOf(need) : 'matching';
  el.querySelector('time').textContent = livePhase === 'matching' && liveLeft > 0
    ? `剩余 ${countdown(liveLeft)}`
    : '本次已结束';
  el.querySelector('progress').value = liveLeft > 0 && need.expires > need.created
    ? liveLeft / (need.expires - need.created)
    : 0;
}

// 本地模拟场次，每轮按周顺延。
const activitySeries = [
  { title: '夕阳下的半场球', place: '东区篮球场', start: '17:30', end: '20:00', photo: 'nearby-basketball', category: '运动', joined: 6, total: 8, host: '阿远', level: 'Lv.5', avatar: 'east' },
  { title: '新手桌游局：第一次玩也能轻松加入', place: '桌游社活动室', start: '19:00', end: '21:30', photo: 'nearby-dinner', category: '娱乐', joined: 4, total: 6, host: '小林', level: 'Lv.3', avatar: 'west' },
  { title: '秋日校园漫步', place: '仙林校区东门', start: '16:00', end: '17:30', photo: 'nearby-road', category: '生活', joined: 3, total: 8, host: '雨桐', level: 'Lv.4', avatar: 'center' },
  { title: '校园图书交流会', place: '大学生活动中心', start: '14:30', end: '16:00', photo: 'recommend', category: '兴趣', joined: 6, total: 8, host: '小许', level: 'Lv.3', avatar: 'pet' },
  { title: '午后自习小组，一起把期末计划写完', place: '校园咖啡馆', start: '13:00', end: '15:30', photo: 'nearby-study', category: '学习', joined: 3, total: 5, host: '青禾', level: 'Lv.4', avatar: 'north' },
  { title: '校园摄影散步', place: '图书馆南门', start: '16:30', end: '18:00', photo: 'hero-campus', category: '兴趣', joined: 5, total: 10, host: '雨桐', level: 'Lv.4', avatar: 'center' }
];
