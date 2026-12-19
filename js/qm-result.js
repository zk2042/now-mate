(() => {
  const qm = window.QMSession;
  const view = window.MatchView;
  const { slow, home, query } = view;
  const el = id => document.getElementById(id);
  const need = view.read();
  const state = slow ? need?.phase || 'missing' : qm.settle(need).state;
  if (state === 'matching') return location.replace(`./matching.html${query}`);
  if (state === 'room') return location.replace(`./room.html${query}`);
  const partial = state === 'partial';
  const converted = need?.reason === 'converted';
  const active = partial || state === 'success';
  el('resultShell').dataset.state = state;
  el('resultClose').href = home;

  function heading(title, sub) {
    document.title = `${title} · 即搭`;
    el('resultTitle').textContent = title;
    el('resultSub').textContent = sub;
    el('recentMatch').textContent = need ? `${need.title} · ${title}` : '暂无匹配记录';
  }

  function celebrate() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const party = new Image();
    party.alt = '';
    party.className = 'party';
    party.onload = () => el('resultShell').append(party);
    party.onanimationend = () => party.remove();
    party.src = './assets/updates/烟花礼花彩带鞭炮.gif';
  }

  function levelBadge(person) {
    const badge = document.createElement('span');
    badge.className = 'level-badge';
    const icon = document.createElement('i');
    icon.className = 'iconfont icon-guanfangbanben';
    icon.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = person.level;
    badge.append(icon, text);
    return badge;
  }

  function verifiedIcon(person) {
    if (person.verified === false) return null;
    const icon = document.createElement('i');
    icon.className = 'iconfont icon-shidirenzheng';
    icon.title = '已通过学生认证';
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', icon.title);
    return icon;
  }

  // 主结果展示全部已匹配成员，包含发起人。
  function memberItem(person, index) {
    const profile = view.profile(person, index);
    const item = document.createElement('li');
    const photo = view.face(profile);
    photo.alt = '';
    const name = document.createElement('strong');
    name.textContent = profile.name;
    name.className = 'member-name';
    const certification = verifiedIcon(profile);
    if (certification) name.append(certification);
    item.append(photo, name);
    return item;
  }

  const drawer = el('memberDrawer');
  const dossier = window.MemberDossier;
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };

  function memberProfile(person, index) {
    const profile = view.profile(person, index);
    // 产品当前所有候选人资料都按模拟数据展示；真实传进来的字段仍优先，缺失项用 demoData 补齐。
    const demoData = dossier ? dossier.demoData(index, profile.name, person.completedMatches) : null;
    const hasActivities = Array.isArray(person.activities) && person.activities.length > 0;
    const hasReviews = Array.isArray(person.reviews) && person.reviews.length > 0;
    const hasOwnPhotos = (Array.isArray(person.realPhotos) || Array.isArray(person.photos) || Boolean(person.realPhoto))
      && profile.realPhotos.length > 0;
    const usedMock = Boolean(demoData) && (
      person.demoProfile === true || !hasActivities || !hasReviews || !hasOwnPhotos ||
      person.completedMatches == null || person.punctualityRate == null || person.creditScore == null
    );
    const demo = person.demoProfile === true || usedMock;
    const count = person.completedMatches ?? demoData?.completedMatches ?? null;
    const activities = hasActivities ? person.activities : demoData?.activities ?? [];
    const reviews = hasReviews ? person.reviews : demoData?.reviews ?? [];
    const realPhotos = hasOwnPhotos ? profile.realPhotos : demoData?.realPhotos ?? [];
    return {
      ...profile, demo, count, activities, reviews, realPhotos,
      mode: view.slow ? 'slow' : 'fast',
      aiSummary: person.aiSummary || '',
      metrics: [
        ['准时率', person.punctualityRate ?? demoData?.punctualityRate ?? null, '%'],
        ['历史成局', count, '次'],
        ['信用分', person.creditScore ?? demoData?.creditScore ?? null, '分']
      ]
    };
  }

  function memberHead(profile) {
    const head = node('div', 'member-card__head');
    const photo = view.face(profile);
    photo.alt = '';
    const copy = node('div', 'member-card__copy');
    const name = node('strong', 'member-name');
    name.append(node('span', '', profile.name));
    const certification = verifiedIcon(profile);
    if (certification && (!profile.verifiedDemo || profile.demo)) name.append(certification);
    const school = node('span', 'member-card__school');
    school.append(node('span', '', profile.schoolDemo && !profile.demo ? '暂未填写学校' : profile.school));
    copy.append(name);
    if (!profile.levelDemo || profile.demo) copy.append(levelBadge(profile));
    copy.append(school);
    head.append(photo, copy);
    return head;
  }

  function memberMetrics(profile) {
    const list = node('dl', 'member-metrics');
    for (const [label, value, unit] of profile.metrics) {
      const cell = node('div');
      const number = node('dd', '', value == null ? '—' : String(value).replace(/%$/, ''));
      if (value != null) number.append(node('span', '', unit));
      else number.setAttribute('aria-label', '暂无记录');
      cell.append(node('dt', '', label), number);
      list.append(cell);
    }
    return list;
  }

  // 同行凭据只展示加入的成员，不包含发起人。
  function memberCard(person, index) {
    const profile = memberProfile(person, index);
    const card = node('li', 'member-card');
    const footer = node('div', 'member-card__footer');
    const more = node('button', 'member-card__more');
    more.type = 'button';
    more.setAttribute('aria-label', `查看更多：${profile.name}的搭子档案`);
    more.setAttribute('aria-haspopup', 'dialog');
    more.setAttribute('aria-controls', drawer.id);
    more.setAttribute('aria-expanded', 'false');
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('class', 'ic member-card__chevron');
    arrow.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-chevron-right');
    arrow.append(use);
    more.append('查看更多', arrow);
    more.onclick = () => dossier?.open(profile, more);
    footer.append(more);
    // 卡片只保留身份与三项指标；AI 总结和完整同行评价都在「搭子档案」里。
    card.append(memberHead(profile), memberMetrics(profile), footer);
    return card;
  }

  function renderTicket() {
    const count = need.matched;
    const gap = need.total - count;
    if (partial) heading(`还差 ${gap} 人`, `匹配时间已到，已加入的 ${count} 人可以先进入房间。`);
    else if (gap) heading('找到搭子了！', `${count} 人已加入，还可继续招募 ${gap} 人。`);
    else heading('匹配成功！', `${count} 人已匹配，进房间聊聊集合安排吧。`);
    el('matchResult').hidden = false;
    el('successMembers').replaceChildren(...view.members(need).map(memberItem));
    el('successTitle').textContent = need.title;
    el('successStart').textContent = qm.formatStart(need.start);
    el('successMeet').textContent = need.meetPoint || '校内集合点';
    el('successTo').textContent = need.destination || '待定';
    const joined = need.candidates || [];
    el('successPeopleList').replaceChildren(...joined.map(memberCard));
    el('successPeopleEmpty').hidden = joined.length > 0;
    el('enterRoom').hidden = el('viewTicket').hidden = false;
    if (partial) el('closedConvert').hidden = el('partialCancel').hidden = false;
    if (slow) {
      el('moreMatches').textContent = '返回活动';
    }
    if (!partial) celebrate();
  }

  function renderClosed() {
    const primary = el('closedPrimary');
    primary.hidden = el('closedBrowse').hidden = false;
    if (state === 'missing') {
      heading('找不到这次匹配', '记录可能已过期或被清理。');
      primary.textContent = '发起新匹配';
      primary.dataset.act = 'publish';
      return;
    }
    document.querySelector('.closed').hidden = false;
    if (converted) {
      heading('已转为活动', '原来的时间、地点和人数已保留。');
      primary.textContent = '查看报名进度';
      primary.dataset.act = 'activity';
      el('closedBrowse').textContent = '再发一条急寻';
      el('closedBrowse').dataset.act = 'retry';
      el('closedWhy').textContent = '同学点击报名即可加入，人数凑齐后就可以进入房间商量集合安排。';
    } else {
      const canceled = state === 'canceled';
      heading(canceled ? '已取消匹配' : '这次没匹配到', need.title);
      el('closedWhy').textContent = canceled ? '这次取消不影响信用分。重新发起后，匹配将重新计时。' : '附近暂时没有人响应。可以调整时间再发，也可以转为活动，给同学更多报名时间。';
      el('closedConvert').hidden = el('closedEdit').hidden = false;
    }
    const metrics = [['响应人数', `${need.matched - 1} 人`], ['匹配用时', qm.time(Math.min(need.endedAt || Date.now(), need.expires) - need.created)], ['附近范围', `${need.radius || 1} km`]];
    for (const [label, value] of metrics) {
      const cell = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      cell.append(dt, dd);
      el('closedMetrics').append(cell);
    }
  }

  if (active) renderTicket();
  else renderClosed();
  el('viewTicket').onclick = () => {
    const sheet = el('resultSheet');
    sheet.hidden = false;
    el('viewTicket').setAttribute('aria-expanded', 'true');
    sheet.scrollIntoView({ block: 'start' });
    sheet.focus({ preventScroll: true });
  };
  el('enterRoom').dataset.act = 'room';
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-act]')?.dataset.act;
    switch (action) {
      case 'room': location.href = `./room.html${query}`; break;
      case 'activity': location.href = `./matching.html?activity=${encodeURIComponent(need.convertedTo)}`; break;
      case 'browse': location.replace(home); break;
      case 'publish': location.href = './publish.html?from=result'; break;
      case 'retry':
        if (!qm.write(qm.draft({ ...need, start: Date.now() }))) return qm.toast('保存失败，请重试');
        location.replace('./matching.html');
        break;
      case 'edit': {
        const { type, project, title, description, destination, meetPoint, total, duration, radius, gender, cover } = need;
        try { sessionStorage.setItem('jida.qm.retry', JSON.stringify({ type, project, title, description, destination, meetPoint, total, duration, radius, gender, cover })); }
        catch { return qm.toast('保存失败，请重试'); }
        location.href = './publish.html?from=retry';
        break;
      }
      case 'convert':
      case 'cancel': {
        const convert = action === 'convert';
        qm.sheet({
          kicker: '匹配结果', title: convert ? '转为活动招募？' : '确定结束这次匹配？',
          sub: convert ? '保留活动信息，改为活动报名。原匹配将关闭，已响应的同学会收到提醒。' : '已响应的同学会收到结束提醒，不影响信用分。',
          actions: [{
            label: convert ? '确认转为活动' : '确认结束', tone: 'lime', run() {
              if (convert) {
                if (!qm.convertToActivity(need)) return qm.toast('保存失败，请重试');
                location.replace('./result.html');
              } else {
                qm.finish('canceled', need);
                location.replace(home);
              }
            }
          }, { label: '再想想', tone: 'line' }]
        });
        break;
      }
    }
  });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
})();
