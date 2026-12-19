/* ============================================================================
   JIDA · 活动房间（room.html）
   成局后的落地页，属于「已经落地」：纸面上一张可对账的凭据 + 一条对话流。
   逻辑沿用原实现（入口守卫 / 改集合点 / 我到了 / 本地消息），版式推翻重做。
   ========================================================================== */
(() => {
  'use strict';

  const view = window.MatchView;
  const QM = { ...window.QMSession, read: view.read, write: view.write };

  /* ---------- 入口守卫 ---------------------------------------------------- */

  let need = QM.read();
  if (!need) {
    location.replace('./match.html');
    return;
  }

  const phase = QM.phaseOf(need);
  if (phase !== 'success' && phase !== 'partial' && phase !== 'room') {
    location.replace(`./result.html${view.query}`);
    return;
  }

  // 进房只补 roomId，绝不改 phase：结果页与房间都靠 phase 判断去向
  if (!need.roomId) {
    need = { ...need, roomId: `room-${String(need.id).slice(-6)}`, roomEnteredAt: Date.now() };
    QM.write(need);
  }

  const $ = selector => document.querySelector(selector);
  const log = $('#roomChat');

  /* ---------- 数据 -------------------------------------------------------- */

  const PHOTO = {
    出行: 'nearby-road',
    娱乐: 'nearby-dinner',
    运动: 'nearby-basketball',
    学习: 'nearby-study',
    兴趣: 'recommend'
  };

  // 封面契约保留：纸面房间不再放大图，只在缺头像时兜底与顶栏小徽记使用
  const cover = need.cover || `./assets/${PHOTO[need.type] || 'nearby-road'}.jpg`;

  function myAvatar() {
    const seed = String(need.id || 'me');
    let hash = 0;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) % 997;
    return QM.AVATARS[hash % QM.AVATARS.length];
  }

  const members = [{ name: '你', host: true, avatar: myAvatar() }];
  for (const [index, person] of (need.candidates || []).entries()) {
    members.push({
      name: person.name || '同行同学',
      host: false,
      avatar: person.avatar || QM.AVATARS[(index + 1) % QM.AVATARS.length] || cover
    });
  }

  const total = Math.min(QM.MAX, Math.max(members.length, Number(need.total) || members.length));
  const gap = Math.max(0, total - members.length);
  const peer = members[1];

  /* ---------- 顶栏 -------------------------------------------------------- */

  function paintTop() {
    $('#roomTitle').textContent = need.title || '活动房间';
    const crest = $('#roomCrest');
    crest.src = cover;
    crest.alt = '';
  }

  /* ---------- 成员 -------------------------------------------------------- */

  function paintCrew() {
    const list = $('#roomPeople');
    list.replaceChildren();

    for (const person of members) {
      const item = document.createElement('li');
      item.className = 'room-crew__person' + (person.host ? ' is-host' : '');

      const frame = document.createElement('span');
      frame.className = 'room-crew__avatar';
      const image = document.createElement('img');
      image.src = person.avatar;
      image.alt = '';
      image.width = 44;
      image.height = 44;
      image.decoding = 'async';
      frame.append(image);

      const meta = document.createElement('span');
      meta.className = 'room-crew__meta';
      const name = document.createElement('b');
      name.textContent = person.name;
      meta.append(name);
      if (person.host) {
        const tag = document.createElement('em');
        tag.textContent = '发起';
        meta.append(tag);
      }

      item.append(frame, meta);
      list.append(item);
    }

    const count = $('#roomCount');
    const spoken = document.createElement('span');
    spoken.className = 'qm-visually-hidden';
    spoken.textContent = `已加入 ${members.length} 人，满员 ${total} 人`;
    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    const mine = document.createElement('b');
    mine.textContent = String(members.length);
    const slash = document.createElement('span');
    slash.textContent = ' / ';
    const capacity = document.createElement('b');
    capacity.textContent = String(total);
    const unit = document.createElement('span');
    unit.textContent = ' 人';
    visual.append(mine, slash, capacity, unit);
    count.replaceChildren(spoken, visual);

    const faces = $('#roomFaces');
    faces.replaceChildren();
    for (const person of members.slice(0, QM.MAX)) {
      const item = document.createElement('li');
      const image = document.createElement('img');
      image.src = person.avatar;
      image.alt = '';
      image.width = 20;
      image.height = 20;
      image.decoding = 'async';
      item.append(image);
      faces.append(item);
    }
    faces.setAttribute('aria-hidden', 'true');

    const seats = $('#roomSeats');
    seats.textContent = gap > 0 ? `${members.length} 人 · 差 ${gap} 位` : `${members.length} 人`;
    seats.classList.toggle('is-gap', gap > 0);
  }

  /* ---------- 凭据 -------------------------------------------------------- */

  const meetButton = $('#roomChange');
  const meetText = $('#roomMeet');

  function syncMeetLabel() {
    meetButton.setAttribute('aria-label', `集合点：${need.meetPoint || '还没定'}，点按可以修改`);
  }

  function paintLedger() {
    const formatted = QM.formatStart(need.start);
    const parts = /^(.*?)\s(\d{2}:\d{2})$/.exec(formatted);
    $('#roomDay').textContent = parts ? parts[1] : '待定';
    $('#roomClock').textContent = parts ? parts[2] : '--:--';
    $('#roomDest').textContent = need.destination || '未填写';
    $('#roomFee').textContent = need.fee ? String(need.fee) : 'AA 未定';
    meetText.textContent = need.meetPoint || '还没定';
    syncMeetLabel();
  }

  function paintArrive() {
    const button = $('#roomArrive');
    const done = Boolean(need.arrivedAt);
    button.textContent = done ? '已上报到场' : '我到了';
    button.disabled = done;
  }

  /* ---------- 消息 -------------------------------------------------------- */

  const messages = [];
  {
    const now = Date.now();
    messages.push({ who: 'system', text: '房间已开好，集合安排已同步', at: now - 720000 });
    // 还没有同行者时留空，让「先打个招呼」的空态真的出现
    if (peer) {
      messages.push({
        who: 'other',
        name: peer.name,
        text: `我先到${need.meetPoint || '集合点'}了，你们到了喊我一声`,
        at: now - 300000
      });
      messages.push({ who: 'me', text: '我在路上，大概十分钟到', at: now - 240000 });
      const third = members[2];
      if (third) {
        messages.push({ who: 'other', name: third.name, text: '我直接从宿舍过去，不用等我', at: now - 180000 });
      }
      messages.push({ who: 'me', text: '好，到了报一声', at: now - 60000 });
    }
  }

  function clockOf(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = number => String(number).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function messageNode(message, fresh) {
    if (message.who === 'system') {
      const line = document.createElement('p');
      line.className = 'room-sys' + (fresh ? ' is-new' : '');
      line.textContent = message.text;
      return line;
    }

    const box = document.createElement('div');
    box.className = 'room-msg' + (message.who === 'me' ? ' is-me' : '') + (fresh ? ' is-new' : '');

    if (message.who !== 'me') {
      const who = document.createElement('p');
      who.className = 'room-msg__who';
      who.textContent = message.name || '同行同学';
      box.append(who);
    }

    const bubble = document.createElement('p');
    bubble.className = 'room-msg__bubble';
    bubble.textContent = message.text;
    box.append(bubble);

    const at = document.createElement('p');
    at.className = 'room-msg__time';
    at.textContent = clockOf(message.at);
    box.append(at);

    return box;
  }

  let frame = 0;

  function scrollToLatest() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      log.scrollTop = log.scrollHeight;
    });
  }

  function paintChat() {
    log.replaceChildren();
    for (const message of messages) log.append(messageNode(message, false));
    if (!messages.some(message => message.who !== 'system')) {
      const empty = document.createElement('p');
      empty.className = 'room-empty';
      empty.textContent = '还没有人说话，先打个招呼';
      log.append(empty);
    }
    scrollToLatest();
  }

  function appendMessage(message) {
    messages.push(message);
    const empty = log.querySelector('.room-empty');
    if (empty) empty.remove();
    log.append(messageNode(message, true));
    scrollToLatest();
  }

  /* ---------- 发消息 ------------------------------------------------------ */

  const form = $('#roomForm');
  const input = $('#roomInput');
  const send = $('#roomSend');

  function syncSend() {
    send.disabled = !input.value.trim();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    syncSend();
    appendMessage({ who: 'me', text, at: Date.now() });
    input.focus({ preventScroll: true });
  });

  input.addEventListener('input', syncSend);

  /* ---------- 改集合点 ---------------------------------------------------- */

  meetButton.addEventListener('click', () => {
    if (document.getElementById('roomMeetInput')) return;

    const field = document.createElement('input');
    field.id = 'roomMeetInput';
    field.className = 'room-meet__field';
    field.type = 'text';
    field.value = need.meetPoint || '';
    field.placeholder = '校内集合点';
    field.maxLength = 40;
    field.autocomplete = 'off';
    field.enterKeyHint = 'done';
    field.setAttribute('aria-label', '新的集合点');

    meetButton.hidden = true;
    meetButton.after(field);
    field.focus();
    field.select();

    let settled = false;

    const close = (commit, refocus) => {
      if (settled) return;
      settled = true;
      const value = commit ? field.value.trim() : '';
      field.remove();
      meetButton.hidden = false;
      if (commit && value && value !== need.meetPoint) {
        need = { ...need, meetPoint: value };
        QM.write(need);
        meetText.textContent = value;
        syncMeetLabel();
        appendMessage({ who: 'system', text: `集合点改为 ${value}` });
        QM.toast('集合点已更新，成员会收到通知');
      }
      if (refocus) meetButton.focus({ preventScroll: true });
    };

    field.addEventListener('blur', () => close(true, false));
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        close(true, true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close(false, true);
      }
    });
  });

  /* ---------- 我到了 ------------------------------------------------------ */

  $('#roomArrive').addEventListener('click', () => {
    if (need.arrivedAt) return;
    need = { ...need, arrivedAt: Date.now() };
    QM.write(need);
    paintArrive();
    appendMessage({ who: 'system', text: '你上报了到场' });
    QM.toast('已上报到场，其他人会看到');
  });

  /* ---------- 房间说明 / 返回 --------------------------------------------- */

  $('#roomMore').addEventListener('click', () => {
    QM.sheet({
      kicker: '房间规则',
      title: '这间房怎么用',
      sub: '房间只对成员开放，集合点在房内更新，改动会留一条记录。',
      note: '成局不等于到场；到场后可以互评。<b>评价需要双方都提交后才互相可见</b>，未到场不能评价。',
      actions: [{ label: '知道了', tone: 'line' }]
    });
  });

  $('#roomBack').addEventListener('click', () => {
    if (history.length > 1) history.back();
    else location.replace('./match.html');
  });

  window.addEventListener('resize', scrollToLatest);

  /* ---------- 起笔 -------------------------------------------------------- */

  paintTop();
  paintCrew();
  paintLedger();
  paintArrive();
  paintChat();
  syncSend();
})();
