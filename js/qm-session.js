/* ============================================================================
   JIDA · 快匹配会话（Quick Match Session）
   单一本地状态：沿用 campus-data.js 的 ownKey，使首页「我的快匹配」卡片无需改动。

   状态机（与产品文档 6.2 / AC-02 / AC-03 对齐）：
     matching ──满员(且满员发生在窗口内)──→ success ──→ room
        │
        ├─窗口耗尽 & 只有发起者────────→ fail ──→ 重新发起 / 转为活动
        ├─窗口耗尽 & 2 人以上未满──────→ partial ──→ 进房 / 转为活动 / 取消
        └─主动取消或转活动────────────→ canceled
     异常（无记录 / 字段非法）────────→ missing（绝不能渲染成 fail）

   不变量：expires 在 matching 期间只读；刷新、切后台、切换浏览模式、
   响应、撤回都不会重算，只有「重新发起」会得到新的 id 与新窗口。
   ========================================================================== */
(() => {
  'use strict';

  const KEY = ownKey;                       // jida.demo.student.active.v1
  const ACTIVITY_KEY = 'jida.qm.converted.v1';
  const INTEREST_KEY = 'jida.qm.interest.v1';
  const MAX = maxMatchPeople;               // 4
  const PHASES = ['matching', 'success', 'partial', 'fail', 'canceled', 'room'];
  const TERMINAL = ['success', 'partial', 'fail', 'canceled', 'room'];

  /* 相似判定：阈值 6，意味着「同项目」或「同目的地」这类强命中才算相似，
     仅同分类（4 分）不足以劝阻用户自己发一条。 */
  const SIMILAR_RULES = {
    threshold: 6,
    weights: { project: 6, destination: 6, destinationPartial: 4, type: 4, timeNear: 3, radius: 2, keyword: 2, keywordCap: 6 }
  };

  const AVATARS = [
    './assets/nearby-dinner.jpg',
    './assets/nearby-basketball.jpg',
    './assets/nearby-study.jpg',
    './assets/nearby-road.jpg',
    './assets/hero-campus.jpg'
  ];

  const CANDIDATE_NAMES = ['知夏', '思齐', '一帆', '阿澄', '若竹', '嘉树'];

  /* ---------- 基础读写 ---------------------------------------------------- */

  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      return value && typeof value === 'object' ? value : null;
    } catch {
      return null;
    }
  }

  function write(need) {
    try {
      localStorage.setItem(KEY, JSON.stringify(need));
      window.dispatchEvent(new Event('ownchange'));
      return true;
    } catch {
      return false;
    }
  }

  function clear() {
    try {
      localStorage.removeItem(KEY);
      window.dispatchEvent(new Event('ownchange'));
    } catch { /* storage may be blocked */ }
  }

  /** 兼容旧数据：publish.js 早先只写 status，没有 phase */
  function phaseOf(need) {
    if (!need || typeof need !== 'object' || !need.id) return 'missing';
    if (need.phase) return PHASES.includes(need.phase) ? need.phase : 'missing';
    if (need.status === 'room') return 'room';
    if (need.status === 'canceled') return 'canceled';
    return 'matching';
  }

  const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || min));

  function shape(need) {
    const total = clamp(need.total, 2, MAX);
    const matched = Math.min(total, clamp(need.matched, 1, MAX));
    return { ...need, total, seats: total - 1, matched };
  }

  function draft(data) {
    const created = Date.now();
    const start = data.start && data.start > created ? data.start : created;
    const duration = [5, 10, 20].includes(Number(data.duration)) ? Number(data.duration) : 10;
    return {
      id: `local-${created}-${Math.random().toString(36).slice(2, 7)}`,
      type: data.type || '其他',
      project: data.project || '',
      title: data.title || data.project || '快匹配',
      description: data.description || '',
      cover: data.cover || null,
      destination: data.destination || '未填写',
      meetPoint: data.meetPoint || '',
      total: clamp(data.total, 2, MAX),
      seats: clamp(data.total, 2, MAX) - 1,
      matched: 1,
      start,
      created,
      duration,
      expires: created + duration * 60000,
      radius: Number(data.radius) || 1,
      gender: data.gender || '不限',
      phase: 'matching',
      candidates: [],
      lastJoinAt: 0
    };
  }

  /* ---------- 结算 -------------------------------------------------------- */

  /**
   * 结算并落库。判定顺序：终态幂等 → 窗口内满员(成功) → 未到期(继续) → 到期分叉。
   * 返回 { need, state }，state 可能是 'matching' | 'success' | 'partial' | 'fail' | 'missing' | 终态。
   */
  function settle(need, now = Date.now()) {
    if (!need) return { need: null, state: 'missing' };
    const current = shape(need);
    const phase = phaseOf(current);
    if (phase === 'missing') return { need: current, state: 'missing' };
    if (TERMINAL.includes(phase)) return { need: current, state: phase };

    const expires = Number(current.expires) || 0;
    const lastJoinAt = Number(current.lastJoinAt) || Number(current.created) || 0;

    // 1) 窗口内满员才算成功；过期后再补进来的人不构成成局
    if (current.matched >= 2 && current.matched >= current.total && lastJoinAt <= expires) {
      const next = { ...current, phase: 'success', endedAt: now };
      write(next);
      return { need: next, state: 'success' };
    }

    // 2) 还在窗口内，继续匹配（即使人数已满但迟到，也不在这里判成功）
    if (now < expires) return { need: current, state: 'matching' };

    // 3) 窗口耗尽：只有发起者 → 失败；2 人及以上但未满 → 部分成行
    const state = current.matched >= 2 ? 'partial' : 'fail';
    const next = { ...current, phase: state, endedAt: now };
    write(next);
    return { need: next, state };
  }

  function remaining(need, now = Date.now()) {
    return Math.max(0, Number(need?.expires || 0) - now);
  }

  function isActive(phase) {
    return phase === 'matching';
  }

  /* ---------- 演示用推进 -------------------------------------------------- */

  /** 有人响应：仅在 matching 且窗口内、未满员时生效 */
  function addCandidate(need, name) {
    const current = need || read();
    if (!current) return null;
    const now = Date.now();
    const next = shape(current);
    if (phaseOf(next) !== 'matching') return next;
    if (now >= Number(next.expires || 0)) return next;
    if (next.matched >= next.total) return next;

    const list = Array.isArray(next.candidates) ? next.candidates.slice() : [];
    const index = list.length;
    list.push({
      name: name || CANDIDATE_NAMES[index % CANDIDATE_NAMES.length],
      at: now,
      avatar: AVATARS[index % AVATARS.length],
      demoProfile: true
    });

    const updated = { ...next, matched: next.matched + 1, lastJoinAt: now, candidates: list };
    write(updated);
    return updated;
  }

  /** 主动结束（取消 / 进入房间），非法状态一律拒绝 */
  function finish(state, need) {
    const current = need || read();
    if (!current || !PHASES.includes(state) || state === 'matching') return null;
    const next = { ...shape(current), phase: state, endedAt: Date.now() };
    write(next);
    return next;
  }

  /**
   * 窗口结束时的结算：只判状态，绝不再改写 expires。
   * 用于「自然到点」与「演示：时间到」两条路径，保证窗口用时/剩余数据不失真。
   */
  function expire(need) {
    if (!need) return { need: null, state: 'missing' };
    const current = shape(need);
    const phase = phaseOf(current);
    if (phase === 'missing') return { need: current, state: 'missing' };
    if (TERMINAL.includes(phase)) return { need: current, state: phase };
    if (current.matched >= 2 && current.matched >= current.total) {
      const next = { ...current, phase: 'success', endedAt: Date.now() };
      write(next);
      return { need: next, state: 'success' };
    }
    const state = current.matched >= 2 ? 'partial' : 'fail';
    const next = { ...current, phase: state, endedAt: Date.now() };
    write(next);
    return { need: next, state };
  }

  /* ---------- 相似急寻 / 活动 --------------------------------------------- */

  function liveNeeds(now = Date.now()) {
    return urgentMatches.map(item => ({
      id: item.id,
      type: item.type,
      project: item.project || '',
      title: item.title,
      place: item.place,
      destination: item.destination,
      matched: item.matched,
      total: item.total,
      photo: item.photo,
      start: item.start,
      gender: item.gender || '不限',
      deadline: demoDeadline(item, now),
      kind: 'need'
    }));
  }

  function scoreOf(item, query, hits) {
    const w = SIMILAR_RULES.weights;
    let total = 0;
    const hit = (label, value) => {
      if (!value) return;
      total += value;
      hits?.push(`${label}+${value}`);
    };
    const text = `${item.title} ${item.destination || ''} ${item.place || ''} ${item.project || ''}`.toLocaleLowerCase();

    if (query.project && item.project && query.project === item.project) hit('项目', w.project);
    if (query.destination && item.destination) {
      if (item.destination === query.destination) hit('目的地', w.destination);
      else if (item.destination.includes(query.destination) || query.destination.includes(item.destination)) hit('同向', w.destinationPartial);
    }
    if (query.type && item.type === query.type) hit('分类', w.type);
    if (query.start && item.start && query.start === item.start) hit('同时间段', w.timeNear);

    let keywordScore = 0;
    for (const word of (query.keywords || []).filter(Boolean)) {
      if (!text.includes(String(word).toLocaleLowerCase())) continue;
      if (keywordScore >= w.keywordCap) break;
      keywordScore += w.keyword;
    }
    if (keywordScore) hit('关键词', keywordScore);

    return total;
  }

  /**
   * 返回 { needs, activities }，只包含达到阈值的对象。
   * query: { type, project, destination, start, keywords[] }
   */
  function similar(query = {}, limit = 3, now = Date.now()) {
    const own = read();
    const needs = liveNeeds(now)
      .filter(item => item.deadline > now && item.matched < item.total)
      .filter(item => !own || own.id !== item.id)
      .filter(item => !query.exclude || item.id !== query.exclude)
      .map(item => {
        const hits = [];
        return { ...item, score: scoreOf(item, query, hits), hits };
      })
      .filter(item => item.score >= SIMILAR_RULES.threshold)
      .sort((a, b) => b.score - a.score || a.deadline - b.deadline)
      .slice(0, limit);

    const activities = activitySeries
      .map(item => {
        const hits = [];
        const candidate = {
          id: item.title, type: item.category, project: '', title: item.title,
          place: item.place, destination: item.place, matched: item.joined,
          total: item.total, photo: item.photo, start: item.start, kind: 'activity'
        };
        return { ...candidate, score: scoreOf(candidate, query, hits), hits };
      })
      .filter(item => item.score >= SIMILAR_RULES.threshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    return { needs, activities };
  }

  /* ---------- 转慢匹配（活动） -------------------------------------------- */

  /** 先写活动、再关急寻；任一步失败都回滚，避免出现「活动建了但急寻还在跑」。 */
  function convertToActivity(need) {
    const current = need || read();
    if (!current) return null;
    const activity = {
      id: `act-${Date.now()}`,
      from: current.id,
      title: current.title,
      type: current.type,
      project: current.project,
      cover: current.cover,
      destination: current.destination,
      meetPoint: current.meetPoint,
      total: current.total,
      joined: 1,
      start: current.start,
      created: Date.now(),
      phase: 'open'
    };
    let list;
    try {
      list = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]');
      list.unshift(activity);
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(list.slice(0, 20)));
    } catch {
      return null;
    }
    const closed = { ...shape(current), phase: 'canceled', reason: 'converted', convertedTo: activity.id, endedAt: Date.now() };
    if (!write(closed)) {
      try {
        localStorage.setItem(ACTIVITY_KEY, JSON.stringify(list.filter(item => item.id !== activity.id)));
      } catch { /* ignore */ }
      return null;
    }
    return activity;
  }

  function convertedActivities() {
    try {
      return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]');
    } catch {
      return [];
    }
  }

  /* ---------- 兴趣标记（给「发起前先看看」排序用） ------------------------ */

  function rememberInterest(value) {
    try {
      if (!value) return;
      const payload = typeof value === 'string' ? { type: value } : value;
      sessionStorage.setItem(INTEREST_KEY, JSON.stringify(payload));
    } catch { /* ignore */ }
  }

  /** 返回 { type, destination, project, id? }；兼容早期只存类型字符串的写法 */
  function interest() {
    try {
      const raw = sessionStorage.getItem(INTEREST_KEY);
      if (!raw) return {};
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : { type: raw };
      } catch {
        return { type: raw };
      }
    } catch {
      return {};
    }
  }

  /* ---------- 格式化 ------------------------------------------------------ */

  const pad = n => String(n).padStart(2, '0');

  function time(minutes) {
    const ms = Math.max(0, Number(minutes) || 0);
    const seconds = Math.ceil(ms / 1000);
    return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
  }

  function durationText(ms) {
    const seconds = Math.max(0, Math.round(ms / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    return `${Math.floor(seconds / 60)} 分 ${pad(seconds % 60)} 秒`;
  }

  function formatStart(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '待定';
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400000);
    const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    if (date.toDateString() === now.toDateString()) return `今天 ${clock}`;
    if (date.toDateString() === tomorrow.toDateString()) return `明天 ${clock}`;
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${clock}`;
  }

  function formatFull(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '待定';
    return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
    ));
  }

  /* ---------- 共用底部弹层 ------------------------------------------------ */

  let sheetLayer;
  let sheetLastFocus;
  let sheetCloseTimer;

  function hideSheet() {
    if (!sheetLayer || !sheetLayer.classList.contains('is-open')) return;
    sheetLayer.classList.add('is-closing');
    clearTimeout(sheetCloseTimer);
    sheetCloseTimer = setTimeout(() => {
      sheetLayer.classList.remove('is-open', 'is-closing');
      sheetLayer.hidden = true;
      if (sheetLastFocus?.isConnected) sheetLastFocus.focus({ preventScroll: true });
    }, 180);
  }

  /**
   * sheet({ kicker, title, sub, note, actions: [{label, tone, run, href}] })
   * tone: lime | ink | line | ghost | coral
   */
  function sheet(options) {
    if (!sheetLayer) {
      sheetLayer = document.createElement('div');
      sheetLayer.className = 'qm-sheet-layer qm';
      sheetLayer.hidden = true;
      document.body.append(sheetLayer);
      sheetLayer.addEventListener('click', event => {
        if (event.target === sheetLayer || event.target.closest('[data-close]')) hideSheet();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && sheetLayer.classList.contains('is-open')) hideSheet();
      });
    }

    const actions = options.actions || [];
    sheetLayer.innerHTML = `
      <div class="qm-sheet" role="dialog" aria-modal="true" aria-labelledby="qmSheetTitle">
        <div class="qm-sheet__grab" aria-hidden="true"></div>
        <div class="qm-sheet__head">
          <div>
            <p class="qm-kicker"><span class="qm-dot" aria-hidden="true"></span>${esc(options.kicker || '快匹配')}</p>
            <h2 class="qm-sheet__title" id="qmSheetTitle" tabindex="-1">${esc(options.title || '')}</h2>
          </div>
          <button class="qm-sheet__close" type="button" data-close aria-label="关闭">×</button>
        </div>
        <p class="qm-sheet__sub">${esc(options.sub || '')}</p>
        ${options.note ? `<p class="qm-note qm-note--safe" style="margin-top:12px">${options.note}</p>` : ''}
        <div class="qm-sheet__actions" data-actions></div>
      </div>`;

    const box = sheetLayer.querySelector('[data-actions]');
    for (const action of actions) {
      const control = document.createElement(action.href ? 'a' : 'button');
      control.className = `qm-btn qm-btn--${action.tone || 'ghost'} qm-btn--block`;
      control.textContent = action.label;
      if (action.href) {
        control.href = action.href;
      } else {
        control.type = 'button';
      }
      control.addEventListener('click', () => {
        hideSheet();
        action.run?.();
      });
      box.append(control);
    }

    sheetLastFocus = document.activeElement;
    clearTimeout(sheetCloseTimer);
    sheetLayer.hidden = false;
    sheetLayer.classList.remove('is-closing');
    sheetLayer.classList.add('is-open');
    sheetLayer.querySelector('#qmSheetTitle').focus({ preventScroll: true });
  }

  /* ---------- 轻提示 ------------------------------------------------------ */

  let toastTimer;
  function toast(message) {
    let node = document.querySelector('.qm-toast');
    if (!node) {
      node = document.createElement('div');
      node.className = 'qm-toast';
      node.setAttribute('role', 'status');
      document.body.append(node);
    }
    node.textContent = message;
    node.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('is-on'), 2200);
  }

  /* ---------- 演示重置 ---------------------------------------------------- */

  function reset() {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(ACTIVITY_KEY);
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('jida.qm.response.v1:') || key.startsWith('jida.match.favorite.v1:')) {
          localStorage.removeItem(key);
        }
      }
      sessionStorage.removeItem('jida.qm.handoff');
      window.dispatchEvent(new Event('ownchange'));
    } catch { /* ignore */ }
  }

  /* ---------- 低端机降级 ------------------------------------------------ */

  function markDevice() {
    try {
      const memory = Number(navigator.deviceMemory) || 8;
      const cores = Number(navigator.hardwareConcurrency) || 8;
      const saveData = navigator.connection?.saveData === true;
      if (saveData || memory <= 4 || cores <= 4) document.body.classList.add('qm-lite');
    } catch { /* ignore */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', markDevice, { once: true });
  } else {
    markDevice();
  }

  const params = new URLSearchParams(location.search);

  window.QMSession = {
    KEY, ACTIVITY_KEY, AVATARS, CANDIDATE_NAMES, MAX, PHASES, SIMILAR_RULES,
    read, write, clear, reset, phaseOf, shape, draft, settle, remaining, isActive,
    addCandidate, finish, expire, liveNeeds, similar, convertToActivity, convertedActivities,
    rememberInterest, interest,
    time, durationText, formatStart, formatFull, esc, toast, sheet, hideSheet,
    params,
    /** 演示：直接把当前会话结算成某个终态并打开结果页 */
    demoResult(state) {
      const need = read();
      if (need) write({ ...shape(need), phase: state, endedAt: Date.now() });
      location.href = `./result.html?state=${state}`;
    }
  };
})();
