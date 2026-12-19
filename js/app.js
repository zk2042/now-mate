const toast = document.getElementById('toast');
const backdrop = document.getElementById('sheetBackdrop');
const title = document.getElementById('sheetTitle');
const copy = document.getElementById('sheetText');
const topbar = document.querySelector('.topbar');
let toastTimer;

function syncTopbarSurface() {
  const stickyTop = parseFloat(getComputedStyle(topbar).top);
  topbar.classList.toggle('is-stuck', window.scrollY > 0 && topbar.getBoundingClientRect().top <= stickyTop + 0.5);
}
window.addEventListener('scroll', syncTopbarSurface, { passive: true });
window.addEventListener('resize', syncTopbarSurface);
window.addEventListener('pageshow', syncTopbarSurface);
syncTopbarSurface();

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2100);
}
function openSheet(heading, description, action = '我知道了') {
  title.textContent = heading;
  copy.textContent = description;
  document.getElementById('sheetAction').textContent = action;
  backdrop.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeSheet() { backdrop.classList.remove('open'); document.body.style.overflow = ''; }
document.getElementById('closeSheet').addEventListener('click', closeSheet);
document.getElementById('sheetAction').addEventListener('click', () => { closeSheet(); showToast('已收到，继续逛逛吧') });
backdrop.addEventListener('click', event => { if (event.target === backdrop) closeSheet() });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeSheet() });

function urgentUrl(item) {
  return `./need.html?id=${encodeURIComponent(item.id)}`;
}
const nearby = document.getElementById('nearby');
const ownNeed = document.getElementById('ownNeed');
document.getElementById('activityFeed').addEventListener('activityselect', ({detail: {item, when}}) => {
  openSheet(item.title, `${when} · ${item.place} · 已报名 ${item.joined} / ${item.total} 人`, '申请加入');
});
ownNeed.addEventListener('click', event => {
  if (!event.target.closest('.own-progress')) return;
  let phase = 'matching';
  try {
    phase = JSON.parse(localStorage.getItem(ownKey) || 'null')?.phase || 'matching';
  } catch {
    // 读不到本地记录时按「匹配中」处理，页面会自己回落到浏览页。
  }
  window.location.assign(phase === 'matching' ? './matching.html' : './result.html');
});
const template = document.getElementById('urgentTemplate');
const nearbyClocks = [];
for (const item of urgentMatches) {
  const card = template.content.firstElementChild.cloneNode(true);
  const start = departure(item.start);
  card.querySelector('img').src = `./assets/${item.photo}.jpg`;
  card.querySelector('strong').textContent = item.title;
  nearbyClocks.push([item, card.querySelector('.route-clock')]);
  card.querySelector('.route-tag').textContent = item.type;
  card.querySelector('.route-by').textContent = item.author;
  card.querySelector('.route-level span').textContent = item.level;
  const details = card.querySelector('.route-details');
  details.setAttribute('aria-label', `查看急寻：${item.title}`);
  details.href = urgentUrl(item);
  for (const [label,value] of [['出发时间',start],['已匹配 / 总数',`${item.matched} / ${item.total} 人`],['目的地',item.destination]]) {
    const field = document.createElement('div');
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label; dd.textContent = value;
    field.append(dt,dd); card.querySelector('dl').append(field);
  }
  template.parentElement.append(card);
}
nearby.querySelector('#noNearby').hidden = nearbyClocks.length > 0;
function refreshNeeds() {
  displayOwn(ownNeed);
  const now = Date.now();
  for (const [item,clock] of nearbyClocks) {
    clock.textContent = `限时响应　${countdown(demoDeadline(item,now) - now)}`;
  }
}
refreshNeeds();
setInterval(refreshNeeds,1000);
window.addEventListener('pageshow',refreshNeeds);
window.addEventListener('ownchange',refreshNeeds);
window.addEventListener('storage',refreshNeeds);
document.querySelectorAll('.tabbar [data-tab]').forEach(tab => tab.addEventListener('click', () => {
  const name = tab.dataset.tab;
  if (name === '首页') return window.scrollTo({ top: 0 });
  if (name === '活动') return document.getElementById('recommend').scrollIntoView();
  showToast(`${name}功能待开发，敬请期待`);
}));
