/* 即搭活动详情 · 数据渲染与业务交互（完整 H5 页面）
 * 字段来源：发起活动页 activity.html 的 category/project/title/description/cover/capacity/startAt/endAt/
 * destination/meetPoint/gender/minCredit/note，以及 discover-data.js 中已报名人数、发起人、标签等演示数据。
 * 收藏与报名复用发现页 localStorage：jida.discover.saved.v1 / jida.discover.joined.v1。
 */
(function () {
  'use strict';

  const data = window.JIDA_DISCOVER;
  if (!data || !Array.isArray(data.activities)) return;

  const { activities } = data;
  const $ = (selector, root = document) => root.querySelector(selector);
  const DAY_MS = 86400000;
  const SAVED_KEY = 'jida.discover.saved.v1';
  const JOINED_KEY = 'jida.discover.joined.v1';
  const CREDIT_KEY = 'jida.user.credit.v1';
  const CREDIT_PENALTY = 2;
  const JOIN_CUTOFF_MS = 3 * 60 * 60 * 1000;
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const STATUS_LABEL = { matching: '匹配中', talking: '可候补', ongoing: '进行中', ended: '已结束' };
  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get('activity') || params.get('id') || data.featuredIds[0] || activities[0].id;
  const raw = activities.find(activity => activity.id === requestedId);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sleep = ms => new Promise(resolve => window.setTimeout(resolve, ms));

  function readStored(key, fallback) {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored == null) return fallback;
      const parsed = JSON.parse(stored);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (error) {
      return fallback;
    }
  }
  function writeStored(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* 仅保留当前会话 */ }
  }
  const escapeHTML = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const saved = new Set();
  const initialSaved = readStored(SAVED_KEY, []);
  if (Array.isArray(initialSaved)) initialSaved.forEach(id => { if (activities.some(item => item.id === id)) saved.add(id); });
  const storedJoined = readStored(JOINED_KEY, {});
  const applications = {};
  if (storedJoined && !Array.isArray(storedJoined)) {
    activities.forEach(item => {
      if (storedJoined[item.id] === 'registered' || storedJoined[item.id] === 'waitlisted') applications[item.id] = storedJoined[item.id];
    });
  }
  const storedCredit = readStored(CREDIT_KEY, { score: 100 });
  let creditScore = Math.max(0, Math.min(100, Number.isFinite(Number(storedCredit?.score)) ? Math.round(Number(storedCredit.score)) : 100));
  function saveCreditScore(next) {
    creditScore = Math.max(0, Math.min(100, Math.round(next)));
    writeStored(CREDIT_KEY, { score: creditScore });
    return creditScore;
  }

  function effective(item, now = Date.now()) {
    let reg = applications[item.id] === 'registered' || applications[item.id] === 'waitlisted' ? applications[item.id] : '';
    const base = typeof item.baseJoined === 'number' ? item.baseJoined : item.joined;
    // 候补成功：原本候补的活动若重新开放名额（已不在满员/待确认状态），候补自动转为已报名，之后与直接报名遵循同一套取消规则。
    if (reg === 'waitlisted' && now < item.startTimestamp && item.status !== 'talking' && item.status !== 'ongoing' && item.status !== 'ended' && base < item.total) {
      reg = 'registered';
      applications[item.id] = 'registered';
      writeStored(JOINED_KEY, applications);
    }
    const joined = Math.min(item.total, base + (reg === 'registered' ? 1 : 0));
    const full = joined >= item.total;
    let status = item.status || 'matching';
    if (status !== 'ended' && now >= item.endTimestamp) status = 'ended';
    else if (status !== 'ended' && now >= item.startTimestamp) status = 'ongoing';
    else if (status === 'matching' && full) status = 'talking';
    const cutoffTime = item.startTimestamp - JOIN_CUTOFF_MS;
    const joinOpen = now < cutoffTime && status !== 'ongoing' && status !== 'ended';
    const canCancel = Boolean(reg) && now < item.startTimestamp && status !== 'ended';
    const lateCancel = now >= cutoffTime;
    return { ...item, reg, joined, full, status, cutoffTime, joinOpen, canCancel, lateCancel, started: now >= item.startTimestamp };
  }

  function joinMeta(item) {
    if (item.status === 'ended') return { label: '活动已结束', kind: 'is-disabled', disabled: true, action: 'none' };
    if (item.status === 'ongoing') return { label: '活动进行中', kind: 'is-disabled', disabled: true, action: 'none' };
    if (item.reg === 'registered') {
      if (item.canCancel) return { label: '取消报名', kind: 'is-cancelable', disabled: false, action: 'cancel' };
      return { label: '已报名', kind: 'is-done', disabled: true, action: 'none' };
    }
    if (item.reg === 'waitlisted') {
      if (item.canCancel) return { label: '取消候补', kind: 'is-cancelable', disabled: false, action: 'cancel-waitlist' };
      return { label: '候补中', kind: 'is-done is-wait', disabled: true, action: 'none' };
    }
    if (!item.joinOpen) return {
      label: item.status === 'talking' || item.full ? '候补已截止' : '报名已截止',
      kind: 'is-disabled is-closed',
      disabled: true,
      action: 'none'
    };
    if (item.status === 'talking' || item.full) return { label: '申请候补', kind: 'is-wait', disabled: false, action: 'waitlist' };
    return { label: '立即报名', kind: '', disabled: false, action: 'register' };
  }

  function schoolName(host) {
    return host.sameSchool ? '仙林校区木叶沁学院' : '仙林大学城 · 外校同学';
  }
  function dateText(date) {
    return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
  }
  function durationText(start, end) {
    const minutes = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000));
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const rest = minutes % 60;
    if (days > 0) return `跨天 · ${days} 天${hours ? ' ' + hours + ' 小时' : ''}`;
    if (hours > 0) return `约 ${hours} 小时${rest ? ' ' + rest + ' 分钟' : ''}`;
    return `约 ${rest} 分钟`;
  }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

  const toastEl = $('#adToast');
  let toastTimer = 0;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
  window.JidaToast = showToast;

  /* ---------- 空态：无效活动 ID ---------- */
  if (!raw) {
    document.title = '活动不存在 · 即搭';
    const content = $('#adContent');
    const actionbar = $('#adActionbar');
    const state = $('#adState');
    const shareBtn = $('#adShare');
    if (content) content.hidden = true;
    if (actionbar) actionbar.hidden = true;
    if (state) state.hidden = false;
    if (shareBtn) shareBtn.hidden = true;
    const topbar = $('#adTopbar');
    if (topbar) topbar.classList.add('is-missing-topbar');
    document.body.classList.add('is-missing');
    return;
  }

  /* ---------- 静态内容一次性渲染 ---------- */
  function renderContent() {
    const item = effective(raw);
    const title = item.title;
    document.title = `${title} · 活动详情 · 即搭`;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', `即搭活动详情：${title}，${item.whenShort}，${item.dest}。`);

    const heroImg = $('#adHeroImg');
    if (heroImg) {
      heroImg.src = item.imageMobile || item.image;
      heroImg.alt = item.imageAlt || `${title} 活动封面`;
      heroImg.style.objectPosition = item.imagePosition || '50% 46%';
    }
    const category = $('#adCategory'); if (category) category.textContent = item.categoryLabel;
    const titleEl = $('#adTitle'); if (titleEl) titleEl.textContent = title;
    const host = item.host;
    const hostAvatar = $('#adHostAvatar'); if (hostAvatar) { hostAvatar.src = host.avatar; hostAvatar.alt = `${host.name} 头像`; }
    const hostName = $('#adHostName'); if (hostName) hostName.textContent = host.name;
    const hostLevel = $('#adHostLevel'); if (hostLevel) hostLevel.textContent = host.level;
    const hostSchool = $('#adHostSchool'); if (hostSchool) hostSchool.textContent = schoolName(host);

    const start = item.startDate; const end = item.endDate;
    const same = sameDay(start, end);
    const ticketDate = $('#adTicketDate');
    if (ticketDate) ticketDate.textContent = same
      ? `${start.getMonth() + 1}月${start.getDate()}日 · ${WEEKDAYS[start.getDay()]}`
      : `${start.getMonth() + 1}月${start.getDate()}日 ${WEEKDAYS[start.getDay()]} → ${end.getMonth() + 1}月${end.getDate()}日 ${WEEKDAYS[end.getDay()]}`;
    const startEl = $('#adStart'); if (startEl) startEl.textContent = item.start;
    const endEl = $('#adEnd'); if (endEl) endEl.textContent = item.end;
    const startDateEl = $('#adStartDate'); if (startDateEl) startDateEl.textContent = dateText(start);
    const endDateEl = $('#adEndDate'); if (endDateEl) endDateEl.textContent = same ? '当天结束' : dateText(end);
    const durationEl = $('#adDuration'); if (durationEl) durationEl.textContent = durationText(start, end);
    const meetEl = $('#adMeet'); if (meetEl) meetEl.textContent = item.place || '集合点待确认';
    const destEl = $('#adDest'); if (destEl) destEl.textContent = item.dest || item.place || '目的地待确认';

    const descriptionEl = $('#adDescription'); if (descriptionEl) descriptionEl.textContent = item.description || item.summary || '';
    const tagsEl = $('#adTags');
    if (tagsEl) {
      const tags = Array.isArray(item.tags) ? item.tags : [];
      tagsEl.replaceChildren(...tags.map(tag => {
        const span = document.createElement('span');
        span.textContent = tag;
        return span;
      }));
      tagsEl.hidden = !tags.length;
    }

    const genderEl = $('#adGender'); if (genderEl) genderEl.textContent = item.gender === '不限' || !item.gender ? '不限' : `限${item.gender}`;
    const creditEl = $('#adCredit'); if (creditEl) creditEl.textContent = item.minCredit > 0 ? `不低于 ${item.minCredit} 分` : '不限';
    const remarkBox = $('#adRemarkBox'); const remarkEl = $('#adRemark');
    if (remarkEl) remarkEl.textContent = item.note || '';
    if (remarkBox) remarkBox.hidden = !item.note;

    const save = $('#adSave');
    if (save) {
      save.checked = saved.has(item.id);
      save.setAttribute('aria-label', `收藏活动：${title}`);
    }

    renderRelated(item);
  }

  /* ---------- 随报名状态变化的区域 ---------- */
  function renderState() {
    const item = effective(raw);
    const statusEl = $('#adStatus');
    if (statusEl) {
      statusEl.textContent = STATUS_LABEL[item.status] || '匹配中';
      statusEl.className = `ad-status is-${item.status}`;
    }

    const seatCount = $('#adSeatCount');
    if (seatCount) seatCount.innerHTML = '已报名 <b>' + item.joined + '</b>/<span>' + item.total + '</span> 人';
    const seatRest = $('#adSeatRest');
    if (seatRest) {
      let rest = '';
      let restCls = '';
      if (item.status === 'ended') { rest = '活动已结束'; restCls = 'is-muted'; }
      else if (item.status === 'ongoing') { rest = '活动进行中'; restCls = 'is-muted'; }
      else if (item.reg === 'registered') {
        if (item.canCancel && item.lateCancel) {
          const penalty = Math.min(CREDIT_PENALTY, creditScore);
          rest = penalty > 0 ? '取消将扣 ' + penalty + ' 信用分' : '信用分已为 0';
          restCls = 'is-full';
        } else rest = '已报名';
      }
      else if (item.reg === 'waitlisted') rest = '候补中';
      else if (!item.joinOpen) { rest = item.full || item.status === 'talking' ? '候补已截止' : '报名已截止'; restCls = 'is-muted'; }
      else if (item.full || item.status === 'talking') { rest = '已满员 · 可候补'; restCls = 'is-full'; }
      else { rest = '还差 ' + (item.total - item.joined) + ' 人'; }
      seatRest.textContent = rest;
      seatRest.className = 'ad-seat-rest' + (restCls ? ' ' + restCls : '');
    }

    const avatars = $('#adAvatars');
    if (avatars) {
      const hostAvatar = item.host.avatar;
      const pool = [
        './assets/discover/avatar-east.webp',
        './assets/discover/avatar-west.webp',
        './assets/discover/avatar-north.webp',
        './assets/discover/avatar-pet.webp',
        './assets/discover/avatar-center.webp'
      ];
      const fillers = pool.filter(src => src !== hostAvatar);
      if (fillers.length < 4) fillers.push('./assets/avatar.jpg');
      const shown = Math.min(item.joined, 5);
      let mark = '';
      for (let i = 0; i < shown; i++) {
        const src = i === 0 ? hostAvatar : fillers[(i - 1) % fillers.length];
        mark += '<img src="' + src + '" alt="" width="28" height="28" loading="lazy" decoding="async">';
      }
      if (item.joined > 5) mark += '<span class="ad-more">+' + (item.joined - 5) + '</span>';
      avatars.innerHTML = mark;
      avatars.setAttribute('aria-label', `已报名 ${item.joined} 人`);
    }

    const companionsEl = $('#adCompanions');
    const companionsCount = $('#adCompanionsCount');
    if (companionsEl) {
      const host = item.host || {};
      const pool = [
        './assets/discover/avatar-east.webp',
        './assets/discover/avatar-west.webp',
        './assets/discover/avatar-north.webp',
        './assets/discover/avatar-pet.webp',
        './assets/discover/avatar-center.webp',
        './assets/discover/avatar-friend-1.webp',
        './assets/discover/avatar-friend-2.webp',
        './assets/discover/avatar-friend-3.webp'
      ];
      const fillers = pool.filter(src => src !== host.avatar);
      const totalJoined = Math.max(1, Number(item.joined) || 1);
      // 只展示小头像：按当前内容宽度计算一行可容纳的数量，最多两行；超出两行时末位用省略号占位
      const avatarSize = 32;
      const gap = 8;
      const width = companionsEl.clientWidth || 350;
      const columns = Math.max(1, Math.floor((width + gap) / (avatarSize + gap)));
      const capacity = columns * 2;
      const overflow = totalJoined > capacity;
      const shown = overflow ? Math.max(1, capacity - 1) : Math.min(totalJoined, capacity);
      let mark = '';
      for (let i = 0; i < shown; i++) {
        const src = i === 0 ? (host.avatar || pool[0]) : fillers[(i - 1) % fillers.length];
        mark += '<span class="ad-companion" role="listitem"><img src="' + escapeHTML(src) + '" alt="" width="32" height="32" loading="lazy" decoding="async"></span>';
      }
      if (overflow) {
        const more = totalJoined - shown;
        mark += '<span class="ad-companion ad-companion--more" role="listitem" aria-label="还有 ' + more + ' 位同行伙伴" title="还有 ' + more + ' 位同行伙伴">…</span>';
      }
      companionsEl.innerHTML = mark;
      companionsEl.setAttribute('aria-label', `已报名同行伙伴，共 ${totalJoined} 人`);
      if (companionsCount) companionsCount.textContent = `已报名 ${totalJoined} 人`;
    }

    const meter = $('#adMeter');
    if (meter) {
      const total = Math.max(1, Number(item.total) || 1);
      const joined = Math.max(0, Math.min(total, Number(item.joined) || 0));
      const percent = Math.min(100, Math.max(0, (joined / total) * 100));
      let fill = meter.querySelector('i');
      if (!fill) {
        fill = document.createElement('i');
        meter.replaceChildren(fill);
      }
      fill.style.setProperty('--ad-meter-fill', percent.toFixed(2) + '%');
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(total));
      meter.setAttribute('aria-valuenow', String(joined));
      meter.setAttribute('aria-valuetext', `已报名 ${joined}/${total} 人`);
      meter.setAttribute('aria-label', `报名进度：已报名 ${item.joined} / ${item.total} 人`);
    }

    const save = $('#adSave'); if (save) save.checked = saved.has(item.id);
    const applyBtn = $('#adApply'); const label = $('#adApplyLabel');
    if (applyBtn && label) {
      const join = joinMeta(item);
      applyBtn.className = 'ad-primary' + (join.kind ? ' ' + join.kind : '');
      applyBtn.disabled = join.disabled;
      applyBtn.setAttribute('aria-label', join.label + '：' + item.title);
      label.textContent = join.label;
      applyBtn.dataset.state = join.disabled ? 'done' : (join.action || (item.status === 'talking' || item.full ? 'wait' : 'open'));
    }
  }

  /* ---------- 相关活动：沿用快匹配详情的相似度与阈值 ---------- */
  const SIMILAR_THRESHOLD = 6;
  function scoreSimilar(query, other) {
    let score = 0;
    const project = other.project || other.subLabel || '';
    if (query.project && project && query.project === project) score += 6;
    if (query.destination && other.dest) {
      if (other.dest === query.destination) score += 6;
      else if (other.dest.includes(query.destination) || query.destination.includes(other.dest)) score += 4;
    }
    if (query.type && other.categoryLabel === query.type) score += 4;
    if (query.start && other.start && query.start === other.start) score += 3;
    if (query.keywords && query.keywords.length) {
      const text = `${other.title || ''} ${other.dest || ''} ${other.place || ''} ${project} ${(other.tags || []).join(' ')}`.toLowerCase();
      let bonus = 0;
      for (const word of query.keywords) {
        if (bonus >= 6) break;
        if (word && text.includes(String(word).toLowerCase())) bonus += 2;
      }
      score += bonus;
    }
    return score;
  }

  function pickSimilarActivities(current, limit = 2) {
    const query = {
      type: current.categoryLabel,
      project: current.project || current.subLabel || '',
      destination: current.dest || '',
      start: current.start || '',
      keywords: Array.isArray(current.tags) ? current.tags : []
    };
    return activities
      .filter(other => other.id !== current.id && other.status !== 'ongoing' && other.status !== 'ended' && other.joined < other.total)
      .map(other => ({ item: other, score: scoreSimilar(query, other) }))
      .filter(entry => entry.score >= SIMILAR_THRESHOLD)
      .sort((a, b) => b.score - a.score || a.item.startTimestamp - b.item.startTimestamp)
      .slice(0, limit)
      .map(entry => entry.item);
  }

  /* ---------- 相关活动：与首页「为你推荐」同一套卡片 ---------- */
  function renderRelated(item) {
    const related = $('#adRelated');
    if (!related) return;
    const section = related.closest('.ad-related');
    const picks = pickSimilarActivities(item, 2);
    if (section) section.hidden = picks.length === 0;
    if (!picks.length) {
      related.replaceChildren();
      return;
    }
    related.innerHTML = picks.map(other => {
      const joined = Math.max(0, Number(other.joined) || 0);
      const total = Math.max(1, Number(other.total) || 1);
      const capacity = `已报名 ${joined}/${total}`;
      const host = other.host || {};
      const avatar = host.avatar || './assets/discover/avatar-center.webp';
      const when = other.whenShort || `${other.start || ''}-${other.end || ''}`;
      const place = other.place || other.dest || '地点待定';
      return '<a class="feed-item ad-rec-card" href="./activity-detail.html?activity=' + encodeURIComponent(other.id) + '" aria-label="查看活动：' + escapeHTML(other.title) + '">' +
        '<span class="feed-cover">' +
          '<img src="' + (other.imageSmall || other.image) + '" alt="' + escapeHTML(other.imageAlt || other.title + ' 活动封面') + '" width="720" height="450" loading="lazy" decoding="async">' +
          '<span class="feed-category">' + escapeHTML(other.categoryLabel) + '</span>' +
        '</span>' +
        '<span class="feed-body">' +
          '<strong class="feed-title">' + escapeHTML(other.title) + '</strong>' +
          '<span class="feed-time"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.3"/></svg><time datetime="' + escapeHTML(other.dayKey + 'T' + other.start) + '">' + escapeHTML(when) + '</time></span>' +
          '<span class="feed-place"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 6.4c0 3-4.5 6.5-4.5 6.5s-4.5-3.5-4.5-6.5a4.5 4.5 0 0 1 9 0Z"/><circle cx="8" cy="6.3" r="1.3"/></svg><span>' + escapeHTML(place) + '</span></span>' +
          '<span class="feed-capacity"><span>' + escapeHTML(capacity) + '</span><progress max="' + total + '" value="' + joined + '" aria-label="' + escapeHTML(capacity) + ' 人"></progress></span>' +
          '<span class="feed-host">' +
            '<img class="feed-avatar" src="' + escapeHTML(avatar) + '" alt="" width="24" height="24" loading="lazy" decoding="async">' +
            '<span class="feed-nickname">' + escapeHTML(host.name || '同校同学') + '</span>' +
            '<span class="feed-level level-badge"><i class="iconfont icon-guanfangbanben" aria-hidden="true"></i><span>' + escapeHTML(host.level || 'Lv.1') + '</span></span>' +
          '</span>' +
        '</span>' +
      '</a>';
    }).join('');
  }

  /* ---------- 票根镂空位置（根据实际排版定位） ---------- */
  function positionNotches() {
    const wrap = $('.ad-ticket-wrap'); const ticket = $('#adTicket'); const route = $('#adRoute');
    if (!wrap || !ticket || !route) return;
    const y = route.getBoundingClientRect().top - ticket.getBoundingClientRect().top;
    wrap.querySelectorAll('.ad-notch').forEach(notch => notch.style.setProperty('--ad-notch-y', Math.max(0, Math.round(y)) + 'px'));
  }

  /* ---------- 分享、大图、返回 ---------- */
  const canonicalUrl = (() => {
    const url = new URL('./activity-detail.html', window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('activity', raw.id);
    return url.href;
  })();

  const shareBtn = $('#adShare');
  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      if (!window.JidaShare) return;
      const item = effective(raw);
      window.JidaShare.open({
        title: item.title,
        meta: item.categoryLabel + ' · ' + item.whenShort,
        url: canonicalUrl,
        fallbackSelector: '#adShare'
      });
    });
  }

  const back = $('#adBack');
  if (back) {
    back.addEventListener('click', event => {
      if (!document.referrer) return;
      try {
        const ref = new URL(document.referrer);
        if (ref.origin === window.location.origin && history.length > 1) {
          event.preventDefault();
          history.back();
        }
      } catch (error) { /* 使用链接默认地址 */ }
    });
  }

  const photoDialog = $('#photoDialog');
  const photoClose = $('#photoClose');
  const photoFull = $('#photoFull');
  const photoCaption = $('#photoCaption');
  const zoomBtn = $('#adZoom');
  const heroImgEl = $('#adHeroImg');
  function openPhoto() {
    if (!photoDialog || !photoFull) return;
    photoFull.src = raw.imageMobile || raw.image;
    photoFull.alt = raw.imageAlt || `${raw.title} 活动封面`;
    if (photoCaption) photoCaption.textContent = `${raw.title} · ${raw.categoryLabel}`;
    if (typeof photoDialog.showModal === 'function') {
      if (!photoDialog.open) photoDialog.showModal();
    } else {
      photoDialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('ad-photo-open');
  }
  function closePhoto() {
    if (!photoDialog) return;
    if (typeof photoDialog.close === 'function' && photoDialog.open) photoDialog.close();
    else photoDialog.removeAttribute('open');
    document.documentElement.classList.remove('ad-photo-open');
  }
  if (zoomBtn) zoomBtn.addEventListener('click', openPhoto);
  if (heroImgEl) heroImgEl.addEventListener('click', openPhoto);
  if (photoDialog) {
    photoDialog.addEventListener('click', event => {
      if (event.target === photoDialog || (photoClose && event.target.closest('#photoClose'))) closePhoto();
    });
    photoDialog.addEventListener('close', () => document.documentElement.classList.remove('ad-photo-open'));
  }

  /* ---------- 收藏、报名、候补、取消 ---------- */
  const actionbar = $('#adActionbar');
  const applyBtn = $('#adApply');
  const applyLabel = $('#adApplyLabel');
  const saveInput = $('#adSave');
  const stamp = $('#adStamp');
  const cancelDialog = $('#adCancelDialog');
  const cancelKicker = $('#adCancelKicker');
  const cancelTitle = $('#adCancelTitle');
  const cancelDesc = $('#adCancelDesc');
  const cancelCredit = $('#adCancelCredit');
  const cancelKeep = $('#adCancelKeep');
  const cancelConfirm = $('#adCancelConfirm');
  let applying = false;
  let stampTimer = 0;
  let shineTimer = 0;
  let cancelIntent = '';

  function playShine() {
    if (!applyBtn) return;
    applyBtn.classList.remove('is-shining');
    void applyBtn.offsetWidth;
    applyBtn.classList.add('is-shining');
    window.clearTimeout(shineTimer);
    shineTimer = window.setTimeout(() => applyBtn.classList.remove('is-shining'), 760);
  }
  if (applyBtn) {
    applyBtn.addEventListener('pointerdown', () => { if (!applyBtn.disabled) playShine(); });
  }

  function stampFeedback(label, wait) {
    if (!stamp) return;
    window.clearTimeout(stampTimer);
    stamp.textContent = label;
    stamp.classList.toggle('is-wait', Boolean(wait));
    stamp.classList.remove('is-on');
    void stamp.offsetWidth;
    if (reduceMotion.matches) {
      stamp.remove();
      return;
    }
    stamp.classList.add('is-on');
    stampTimer = window.setTimeout(() => stamp.classList.remove('is-on'), 2300);
  }

  if (saveInput) {
    saveInput.addEventListener('change', () => {
      const item = effective(raw);
      if (saveInput.checked) saved.add(item.id); else saved.delete(item.id);
      writeStored(SAVED_KEY, Array.from(saved));
      showToast(saveInput.checked ? '已收藏这场活动' : '已取消收藏');
    });
  }

  function openCancelDialog(action) {
    if (!cancelDialog) return;
    const item = effective(raw);
    const valid = item.canCancel
      && ((action === 'cancel' && item.reg === 'registered') || (action === 'cancel-waitlist' && item.reg === 'waitlisted'));
    if (!valid) {
      renderState();
      showToast(item.started || item.status === 'ended' ? '活动已开始或已结束，无法取消' : '当前没有可取消的报名或候补');
      return;
    }
    cancelIntent = action === 'cancel-waitlist' ? 'waitlisted' : 'registered';
    const isWait = cancelIntent === 'waitlisted';
    const late = !isWait && item.lateCancel;
    const penalty = Math.min(CREDIT_PENALTY, creditScore);
    if (cancelKicker) cancelKicker.textContent = isWait ? '取消候补' : '取消报名';
    if (cancelTitle) cancelTitle.textContent = isWait ? '确认取消候补？' : '确认取消报名？';
    if (cancelDesc) {
      if (isWait) cancelDesc.textContent = '取消后将从候补队列中移除，不再为你留意新的名额。取消候补不扣信用分。';
      else if (late) cancelDesc.textContent = penalty > 0
        ? '距离活动开始已不足 3 小时，此时取消将扣除信用分。'
        : '距离活动开始已不足 3 小时，你的信用分已为 0，本次取消不再扣减。';
      else cancelDesc.textContent = '取消后名额将释放给其他同学。当前距活动开始超过 3 小时，取消不扣信用分。';
    }
    if (cancelCredit) {
      cancelCredit.hidden = !late;
      cancelCredit.textContent = late
        ? (penalty > 0
          ? `将扣除 ${penalty} 信用分：当前 ${creditScore} 分 → 取消后 ${creditScore - penalty} 分`
          : '当前信用分：0 分')
        : '';
    }
    if (cancelConfirm) {
      cancelConfirm.textContent = isWait ? '确认取消候补' : (late && penalty > 0 ? `扣除 ${penalty} 分并取消` : '确认取消');
      cancelConfirm.classList.toggle('is-penalty', late && penalty > 0);
    }
    if (typeof cancelDialog.showModal === 'function') {
      if (!cancelDialog.open) cancelDialog.showModal();
    } else {
      cancelDialog.setAttribute('open', '');
    }
    window.setTimeout(() => { if (cancelKeep && cancelKeep.isConnected) cancelKeep.focus({ preventScroll: true }); }, 40);
  }

  function confirmCancel() {
    if (applying || !cancelIntent) return;
    const now = Date.now();
    const item = effective(raw, now);
    const isWait = cancelIntent === 'waitlisted';
    if (!item.canCancel || (isWait && item.reg !== 'waitlisted') || (!isWait && item.reg !== 'registered')) {
      if (cancelDialog && cancelDialog.open) cancelDialog.close();
      cancelIntent = '';
      renderState();
      showToast(item.started || item.status === 'ended' ? '活动已开始或已结束，无法取消' : '当前状态已变化，请刷新后再试');
      return;
    }
    applying = true;
    if (cancelConfirm) cancelConfirm.disabled = true;
    if (cancelKeep) cancelKeep.disabled = true;
    let deducted = 0;
    const wasLate = !isWait && item.lateCancel;
    if (!isWait && wasLate) deducted = Math.min(CREDIT_PENALTY, creditScore);
    delete applications[raw.id];
    writeStored(JOINED_KEY, applications);
    if (deducted > 0) saveCreditScore(creditScore - deducted);
    applying = false;
    if (cancelConfirm) cancelConfirm.disabled = false;
    if (cancelKeep) cancelKeep.disabled = false;
    if (cancelDialog && cancelDialog.open) {
      if (typeof cancelDialog.close === 'function') cancelDialog.close();
      else cancelDialog.removeAttribute('open');
    }
    cancelIntent = '';
    renderState();
    const updated = effective(raw);
    window.dispatchEvent(new CustomEvent('jida:activity-canceled', {
      detail: { id: raw.id, was: isWait ? 'waitlisted' : 'registered', deducted, creditScore, item: updated }
    }));
    stampFeedback('已取消', false);
    if (isWait) showToast('已取消候补，不再保留候补名额');
    else if (deducted > 0) showToast(`已取消报名，扣除 ${deducted} 信用分，当前信用分 ${creditScore} 分`);
    else if (wasLate) showToast('已取消报名，本次未扣减信用分');
    else showToast('已取消报名，未扣信用分');
    window.setTimeout(() => {
      if (applyBtn && applyBtn.isConnected && !applyBtn.disabled) applyBtn.focus({ preventScroll: true });
    }, 60);
  }

  if (cancelKeep) cancelKeep.addEventListener('click', () => { if (cancelDialog) cancelDialog.close(); });
  if (cancelConfirm) cancelConfirm.addEventListener('click', confirmCancel);
  if (cancelDialog) {
    cancelDialog.addEventListener('click', event => { if (event.target === cancelDialog) cancelDialog.close(); });
    cancelDialog.addEventListener('cancel', () => { cancelIntent = ''; });
    cancelDialog.addEventListener('close', () => { cancelIntent = ''; });
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', async () => {
      if (applying) return;
      const current = effective(raw);
      const join = joinMeta(current);
      if (join.disabled) return;
      if (join.action === 'cancel' || join.action === 'cancel-waitlist') {
        openCancelDialog(join.action);
        return;
      }
      applying = true;
      const goingWait = join.action === 'waitlist';
      applyBtn.classList.add('is-loading');
      applyBtn.disabled = true;
      if (applyLabel) applyLabel.textContent = goingWait ? '正在加入候补…' : '正在确认名额…';
      await sleep(reduceMotion.matches ? 80 : 560);
      const latest = effective(raw);
      if (!latest.joinOpen || latest.reg) {
        applying = false;
        renderState();
        showToast('报名或候补已截止，未能提交');
        return;
      }
      const next = latest.status === 'talking' || latest.full ? 'waitlisted' : 'registered';
      applications[raw.id] = next;
      writeStored(JOINED_KEY, applications);
      applying = false;
      renderState();
      playShine();
      const updated = effective(raw);
      window.dispatchEvent(new CustomEvent('jida:activity-applied', { detail: { id: raw.id, status: next, item: updated } }));
      stampFeedback(next === 'waitlisted' ? '候补中' : '已报名', next === 'waitlisted');
      showToast(next === 'waitlisted'
        ? '已加入候补队列，有空位会按顺序联系你'
        : '报名成功！已为你保留名额');
      if (reduceMotion.matches) {
        const statusEl = $('#adStatus');
        if (statusEl) statusEl.focus && statusEl.focus({ preventScroll: true });
      }
    });
  }

  /* ---------- 初始化 ---------- */
  renderContent();
  renderState();
  positionNotches();
  window.requestAnimationFrame(positionNotches);
  window.addEventListener('resize', positionNotches, { passive: true });
  let companionResizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(companionResizeTimer);
    companionResizeTimer = window.setTimeout(() => {
      if (!applying && !(cancelDialog && cancelDialog.open)) renderState();
    }, 140);
  }, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(positionNotches).catch(() => {});
  // 页面停留时跨过“开始前 3 小时”或活动开始时刻，自动刷新按钮与报名状态
  window.setInterval(() => {
    if (applying || (cancelDialog && cancelDialog.open)) return;
    renderState();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !applying) renderState();
  });
  // 当页面从其他详情页/发现页返回时，重新读取存储状态
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const latestSaved = readStored(SAVED_KEY, []);
    saved.clear();
    if (Array.isArray(latestSaved)) latestSaved.filter(id => activities.some(a => a.id === id)).forEach(id => saved.add(id));
    Object.keys(applications).forEach(key => delete applications[key]);
    const latestJoined = readStored(JOINED_KEY, {});
    if (latestJoined && !Array.isArray(latestJoined)) activities.forEach(item => {
      if (latestJoined[item.id] === 'registered' || latestJoined[item.id] === 'waitlisted') applications[item.id] = latestJoined[item.id];
    });
    const latestCredit = readStored(CREDIT_KEY, { score: creditScore });
    if (latestCredit && Number.isFinite(Number(latestCredit.score))) creditScore = Math.max(0, Math.min(100, Math.round(Number(latestCredit.score))));
    renderState();
    positionNotches();
  });
})();
