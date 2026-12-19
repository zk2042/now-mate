{
  const feed = document.getElementById('activityFeed');
  const columns = [...feed.children];
  const more = feed.nextElementSibling;
  let cursor = 0;
  const formatDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });

  const PHOTO = {
    出行: 'nearby-road',
    娱乐: 'nearby-dinner',
    运动: 'nearby-basketball',
    学习: 'nearby-study',
    兴趣: 'recommend'
  };

  // 首页「为你推荐」的示例活动与活动详情页数据一一对应；点击卡片直接进入对应详情。
  const ACTIVITY_DETAIL_IDS = {
    '夕阳下的半场球': 'sunset-basketball',
    '新手桌游局：第一次玩也能轻松加入': 'beginner-boardgame',
    '秋日校园漫步': 'autumn-campus-walk',
    '校园图书交流会': 'book-exchange',
    '午后自习小组，一起把期末计划写完': 'afternoon-study',
    '校园摄影散步': 'campus-photo-walk'
  };

  const clockOf = date => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

  function buildCard(item, when, date, startTime) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'feed-item';
    card.innerHTML = `
      <span class="feed-cover"><img alt="" loading="lazy"><span class="feed-category"></span></span>
      <span class="feed-body">
        <strong class="feed-title"></strong>
        <span class="feed-time"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.3"/></svg><time></time></span>
        <span class="feed-place"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 6.4c0 3-4.5 6.5-4.5 6.5s-4.5-3.5-4.5-6.5a4.5 4.5 0 0 1 9 0Z"/><circle cx="8" cy="6.3" r="1.3"/></svg><span></span></span>
        <span class="feed-capacity"><span></span><progress></progress></span>
        <span class="feed-host">
          <span class="feed-avatar" aria-hidden="true"></span><span class="feed-nickname"></span>
          <span class="feed-level level-badge"><i class="iconfont icon-guanfangbanben" aria-hidden="true"></i><span></span></span>
        </span>
      </span>`;
    card.querySelector('img').src = `./assets/${item.photo}.jpg`;
    card.querySelector('.feed-category').textContent = item.category;
    card.querySelector('.feed-title').textContent = item.title;
    const timeNode = card.querySelector('.feed-time time');
    timeNode.textContent = when;
    timeNode.dateTime = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${startTime}`;
    card.querySelector('.feed-place span').textContent = item.place;
    const capacity = `已报名 ${item.joined}/${item.total}`;
    card.querySelector('.feed-capacity span').textContent = capacity;
    const progress = card.querySelector('progress');
    progress.max = item.total;
    progress.value = item.joined;
    progress.setAttribute('aria-label', `${capacity} 人`);
    card.querySelector('.feed-avatar').dataset.portrait = item.avatar;
    card.querySelector('.feed-nickname').textContent = item.host;
    card.querySelector('.feed-level span').textContent = item.level;
    card.addEventListener('click', () => {
      const detailId = ACTIVITY_DETAIL_IDS[item.title];
      if (detailId) location.href = `./activity-detail.html?activity=${encodeURIComponent(detailId)}`;
      else if (item.activityId) location.href = `./matching.html?activity=${encodeURIComponent(item.activityId)}`;
      else feed.dispatchEvent(new CustomEvent('activityselect', { detail: { item, when } }));
    });
    return card;
  }

  function loadActivities() {
    for (let i = 0; i < 4; i++, cursor++) {
      const index = cursor % activitySeries.length;
      const item = activitySeries[index];
      const date = new Date();
      date.setDate(date.getDate() + Math.floor(cursor / activitySeries.length) * 7 + index);
      const day = formatDate.format(date);
      const when = `${day} ${item.start} - ${day} ${item.end}`;
      const card = buildCard(item, when, date, item.start);
      columns[columns[0].offsetHeight <= columns[1].offsetHeight ? 0 : 1].append(card);
    }
  }

  /** 快匹配里「转成活动」的结果也要能在活动流里看到，否则那条路是断头路 */
  function loadConverted() {
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem('jida.qm.converted.v1') || '[]');
      if (!Array.isArray(list)) return;
    } catch {
      list = [];
    }
    for (const activity of list.slice(0, 2)) {
      const date = new Date(Number(activity.start) || Date.now());
      const start = clockOf(date);
      const item = {
        title: activity.title,
        category: activity.type || '生活',
        place: activity.meetPoint || activity.destination || '待定',
        photo: PHOTO[activity.type] || 'recommend',
        joined: Number(activity.joined) || 1,
        total: Number(activity.total) || 2,
        host: '我',
        level: 'Lv.4',
        avatar: 'center'
      };
      item.activityId = activity.id;
      const card = buildCard(item, `${formatDate.format(date)} ${start} 起`, date, start);
      columns[0].prepend(card);
    }
  }

  more.addEventListener('click', loadActivities);
  loadConverted();
  loadActivities();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) loadActivities();
    }, { rootMargin: '120px' }).observe(more);
  }
}
