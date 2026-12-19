(() => {
  const qm = window.QMSession;
  const id = qm.params.get('activity');
  const query = id ? `?activity=${encodeURIComponent(id)}` : '';
  const home = id ? './index.html#recommend' : './match.html';
  const photos = { 出行: 'nearby-road', 娱乐: 'nearby-dinner', 运动: 'nearby-basketball', 学习: 'nearby-study', 兴趣: 'recommend' };

  // 活动和限时匹配各自保存，打开活动房间不能覆盖正在进行的急寻。
  function read() {
    if (!id) return qm.read();
    const activity = qm.convertedActivities().find(item => item.id === id);
    if (!activity) return null;
    const matched = activity.joined;
    const phase = activity.phase === 'open' ? (matched > 1 ? 'success' : 'matching') : activity.phase;
    return { ...activity, matched, phase, candidates: activity.candidates || [] };
  }

  function write(need) {
    if (!id) return qm.write(need);
    const list = qm.convertedActivities();
    const index = list.findIndex(item => item.id === id);
    if (index < 0) return false;
    list[index] = { ...need, joined: need.matched, phase: need.phase === 'canceled' ? 'canceled' : 'open' };
    try {
      localStorage.setItem(qm.ACTIVITY_KEY, JSON.stringify(list));
      return true;
    } catch { return false; }
  }

  function members(need) {
    let hash = 0;
    for (const char of String(need.id)) hash = (hash * 31 + char.charCodeAt(0)) % 997;
    return [{ name: '我', avatar: qm.AVATARS[hash % qm.AVATARS.length] }, ...(need.candidates || [])];
  }

  // 成员资料优先使用真实字段；缺失项仅用于本地演示，并在界面标明未核验。
  function profile(person, index = 0) {
    const reviews = [
      '守时，集合前会提前确认位置，沟通清楚。',
      '第一次参加也愿意主动交流，行程安排比较灵活。',
      '回复及时，出发前会把时间变化同步给大家。'
    ];
    const photos = person.realPhotos || person.photos || (person.realPhoto ? [person.realPhoto] : []);
    const verifiedSource = person.verified ?? person.studentVerified;
    return {
      ...person,
      level: String(person.level || `Lv.${2 + index % 4}`).replace(/^lv\.?\s*/i, 'Lv.'),
      levelDemo: !person.level,
      school: person.school || '仙林校区木叶沁学院',
      schoolDemo: !person.school,
      verified: verifiedSource ?? true,
      verifiedDemo: verifiedSource == null,
      review: person.review || reviews[index % reviews.length],
      reviewDemo: !person.review,
      realPhotos: Array.isArray(photos) ? photos.filter(Boolean) : []
    };
  }

  function face(person) {
    const image = new Image();
    image.src = person.avatar || qm.AVATARS[0];
    image.alt = person.name;
    return image;
  }

  function cover(image, need) {
    const fallback = `./assets/${photos[need.type] || 'nearby-road'}.jpg`;
    image.addEventListener('error', () => { image.src = fallback; }, { once: true });
    image.src = need.cover || fallback;
  }

  window.MatchView = { slow: Boolean(id), home, query, read, write, members, profile, face, cover };
})();