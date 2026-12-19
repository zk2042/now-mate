/*
 * JIDA · 活动发起页核心逻辑
 * 版式与组件对齐快匹配发布页；人数使用单值进度滑杆；时间区间使用 DSH Design Studio m-wheel 滚轮选择器。
 * 覆盖：分类联动、内容输入、封面读取/拖动、人数滑杆、起止时间（可跨天）、地点建议、更多要求、校验、回执与本地演示存储。
 */
(() => {
  const app = document.getElementById('activityApp');
  if (!app) return;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const pad = value => String(value).padStart(2, '0');
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedQuery.matches;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STORE_KEY = 'jida.activity.latest.v1';
  const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const DEFAULT_INVITE_TITLE = '把想做的事，<br>约成一场见面。';
const COVER_RATIO = 16 / 10;
  const COVER_ZOOM = 1.15;
  const COVER_LIMIT = 10 * 1024 * 1024;
  const CAP_MIN = 2;
  const CAP_MAX = 200;
  const CAP_DEFAULT = 10;
  const CREDIT_RE = /^(?:0|[1-9][0-9]?|100)$/;
  const DIGITS_RE = /^\d+$/;
  const MINUTE_STEP = 5;
  const WHEEL_H = 36;
  const params = new URLSearchParams(location.search);

  /* ---------- 数据 ---------- */
  const CATEGORIES = [
    { name: '运动', icon: 'icon-shandian', projects: ['篮球', '羽毛球', '跑步', '健身', '乒乓球', '足球'] },
    { name: '吃饭', icon: 'icon-chuju', projects: ['食堂约饭', '校外聚餐', '奶茶甜品', '夜宵', '咖啡小聚'] },
    { name: '学习', icon: 'icon-bianji', projects: ['自习', '考前复习', '小组讨论', '语言练习', '读书分享'] },
    { name: '娱乐', icon: 'icon-fangjian', projects: ['桌游', '电影', 'K 歌', '电竞', '剧本杀'] },
    { name: '出行', icon: 'icon-location', projects: ['拼车', '骑行', '校园散步', '周边出游', '看展'] },
    { name: '兴趣', icon: 'icon-shoucang', projects: ['摄影', '读书交流', '音乐', '手作', '看展'] },
    { name: '生活', icon: 'icon-huodong', projects: ['逛超市', '取快递', '二手交换', '校园办事', '野餐'] }
  ];

  // 与发起急寻页 publish.js 中 campusPlaces 完全一致
  const CAMPUS_PLACES = [
    { name: '东区篮球场', address: '东区体育中心' },
    { name: '西区篮球场', address: '西区运动场旁' },
    { name: '东区足球场', address: '东区体育中心' },
    { name: '综合体育馆', address: '校园中轴线' },
    { name: '游泳馆', address: '东区体育中心' },
    { name: '第一食堂', address: '东区生活区' },
    { name: '第二食堂', address: '西区生活区' },
    { name: '第三食堂', address: '南区生活区' },
    { name: '图书馆', address: '校园中轴线' },
    { name: '图书馆自习室', address: '图书馆 3 层' },
    { name: '第一教学楼', address: '教学区 A 座' },
    { name: '第二教学楼', address: '教学区 B 座' },
    { name: '实验楼', address: '教学区 C 座' },
    { name: '学生活动中心', address: '校园中轴线' },
    { name: '大学生活动中心', address: '南区' },
    { name: '咖啡角', address: '图书馆 1 层' },
    { name: '校园超市', address: '东区生活区' },
    { name: '菜鸟驿站', address: '西区生活区' },
    { name: '校医院', address: '校园南门' },
    { name: '南门', address: '校园南门' },
    { name: '北门', address: '校园北门' },
    { name: '东门', address: '校园东门' },
    { name: '中心湖', address: '校园景观区' },
    { name: '樱花大道', address: '校园景观区' },
    { name: '网球场', address: '西区运动场' },
    { name: '健身房', address: '综合体育馆 2 层' },
    { name: '创业园', address: '南区' },
    { name: '研究生公寓', address: '南区生活区' }
  ];

  /* ---------- DOM ---------- */
  const bar = $('.act-bar');
  const form = $('#activityForm');
  const formScroll = $('#formScroll');
  const backLink = $('#activityBack');
  const clearButton = $('#clearActivity');
  const invitePoster = $('#invitePoster');
  const posterCover = $('#posterCover');
  const posterKicker = $('#posterKicker');
  const posterTitle = $('#posterTitle');
  const posterWhen = $('#posterWhen');
  const posterWhere = $('#posterWhere');
  const posterCapacity = $('#posterCapacity');
  const categoryFieldset = $('#categoryFieldset');
  const categoryOptions = $('#categoryOptions');
  const categoryError = $('#categoryError');
  const projectBox = $('#projectBox');
  const projectTrigger = $('#projectTrigger');
  const projectValue = $('#projectValue');
  const projectChoices = $('#projectChoices');
  const projectHidden = $('#project');
  const projectError = $('#projectError');
  const titleInput = $('#activityTitle');
  const titleCounter = $('#titleCounter');
  const titleError = $('#titleError');
  const descInput = $('#activityDesc');
  const descCounter = $('#descCounter');
  const descError = $('#descError');
  const coverStage = $('#coverStage');
  const coverInput = $('#coverInput');
  const coverPick = $('#coverPick');
  const coverReplace = $('#coverReplace');
  const coverRemove = $('#coverRemove');
  const coverPreview = $('#coverPreview');
  const coverToolbar = $('#coverToolbar');
  const coverDragHint = $('#coverDragHint');
  const coverError = $('#coverError');
  const capacityBox = $('#capacityBox');
  const capacityInput = $('#capacity');
  const peopleValue = $('#peopleValue');
  const whenBox = $('#whenBox');
  const startTrigger = $('#startTrigger');
  const endTrigger = $('#endTrigger');
  const startValue = $('#startValue');
  const endValue = $('#endValue');
  const durationBadge = $('#durationBadge');
  const durationText = $('#durationText');
  const timeError = $('#timeError');
  const startHidden = $('#startAt');
  const endHidden = $('#endAt');
  const timeDialog = $('#timeDialog');
  const timeDialogTitle = $('#timeDialogTitle');
  const timeDialogDesc = $('#timeDialogDesc');
  const timeClose = $('#timeClose');
  const timeCancel = $('#timeCancel');
  const timeConfirm = $('#timeConfirm');
  const sheetTimeError = $('#sheetTimeError');
  const timeWheel = $('#timeWheel');
  const wheelCap = $('#wheelCap');
  const destination = $('#destination');
  const destinationSuggest = $('#destinationSuggest');
  const meetPoint = $('#meetPoint');
  const moreToggle = $('#moreToggle');
  const morePanel = $('#morePanel');
  const moreSummary = $('#moreSummary');
  const genderSeg = $('#genderSeg');
  const minCredit = $('#minCredit');
  const creditError = $('#creditError');
  const noteInput = $('#note');
  const noteCounter = $('#noteCounter');
  const submitButton = $('#submitActivity');
  const submitLabel = $('#submitLabel');
  const submitMeta = $('#submitMeta');
  const toast = $('#activityToast');
  const confirmDialog = $('#confirmDialog');
  const confirmTitle = $('#confirmTitle');
  const confirmDesc = $('#confirmDesc');
  const confirmCancel = $('#confirmCancel');
  const confirmOk = $('#confirmOk');
  const successDialog = $('#successDialog');
  const successClose = $('#successClose');
  const successAgain = $('#successAgain');
  const successTitle = $('#successTitle');
  const successNote = $('.act-success__note');
  const receiptCover = $('#receiptCover');
  const receiptTag = $('#receiptTag');
  const receiptTitle = $('#receiptTitle');
  const receiptWhen = $('#receiptWhen');
  const receiptWhere = $('#receiptWhere');
  const receiptMeet = $('#receiptMeet');
  const receiptTags = $('#receiptTags');

  const state = {
    cover: null,
    coverX: 50,
    coverY: 50,
    coverToken: 0,
    processingCover: false,
    submitted: false,
    submitting: false,
    completed: null,
    allowLeave: false,
    confirmAction: null,
    toastTimer: 0,
    time: { start: null, end: null },
    destinationVerified: false,
    pickerMode: 'start',
    pickerDraft: null,
    wheel: null
  };

  /* ---------- 通用 ---------- */
  function emit(type, origin, detail = {}) {
    document.dispatchEvent(new CustomEvent('act:fx', { detail: { type, origin, ...detail } }));
  }

  function showToast(message, kind = 'info') {
    toast.textContent = message;
    toast.dataset.kind = kind;
    toast.classList.add('show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2300);
  }

  function hideToast() {
    window.clearTimeout(state.toastTimer);
    toast.classList.remove('show');
  }

  function dismissErrorToast() {
    if (toast.dataset.kind === 'error') hideToast();
  }

  function setTextNode(element, text) {
    if (element.textContent !== text) {
      element.textContent = text;
      return true;
    }
    return false;
  }

  function setFieldError(errorEl, controls, message) {
    errorEl.textContent = message || '';
    controls.forEach(control => {
      if (!control) return;
      if (message) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    });
  }

  function clearAllErrors() {
    $$('.act-error', form).forEach(node => {
      node.textContent = '';
    });
    $$('[aria-invalid]', form).forEach(node => node.removeAttribute('aria-invalid'));
    categoryFieldset.classList.remove('has-error');
    coverStage.classList.remove('has-error');
    whenBox.classList.remove('has-error');
  }

  function getCategory() {
    return form.querySelector('input[name="type"]:checked')?.value || '';
  }

  function getGender() {
    return form.querySelector('input[name="gender"]:checked')?.value || '不限';
  }

  function projectsOf(category) {
    return CATEGORIES.find(item => item.name === category)?.projects || [];
  }

  /* ---------- 分类与具体项目 ---------- */
  function renderCategories() {
    CATEGORIES.forEach(category => {
      const label = document.createElement('label');
      label.className = 'act-cat';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'type';
      input.value = category.name;
      input.required = true;
      const face = document.createElement('span');
      face.className = 'act-cat__face';
      const icon = document.createElement('i');
      icon.className = `iconfont ${category.icon}`;
      icon.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.textContent = category.name;
      face.append(icon, text);
      label.append(input, face);
      categoryOptions.append(label);
    });
  }

  function setProjectMenu(open, returnFocus = false) {
    if (open && !getCategory()) return;
    projectChoices.hidden = !open;
    projectTrigger.setAttribute('aria-expanded', String(open));
    if (open) {
      const selected = projectChoices.querySelector('[aria-pressed="true"]');
      const first = selected || projectChoices.querySelector('button');
      first?.focus({ preventScroll: true });
    } else if (returnFocus) {
      projectTrigger.focus({ preventScroll: true });
    }
  }

  function updateProjects(clearSelection = true) {
    const type = getCategory();
    if (clearSelection) projectHidden.value = '';
    projectTrigger.disabled = !type;
    projectTrigger.dataset.selected = 'false';
    projectTrigger.removeAttribute('aria-invalid');
    projectValue.textContent = type ? '选择具体项目' : '请先选择分类';
    projectChoices.replaceChildren();
    projectsOf(type).forEach(name => {
      const option = document.createElement('button');
      option.type = 'button';
      option.setAttribute('aria-pressed', 'false');
      option.textContent = name;
      option.addEventListener('click', () => selectProject(name));
      projectChoices.append(option);
    });
    setProjectMenu(false);
  }

  function selectProject(name) {
    const type = getCategory();
    if (!type || !projectsOf(type).includes(name)) return;
    projectHidden.value = name;
    projectTrigger.dataset.selected = 'true';
    projectValue.textContent = name;
    $$('button', projectChoices).forEach(option => {
      option.setAttribute('aria-pressed', String(option.textContent === name));
    });
    setFieldError(projectError, [projectTrigger], '');
    setProjectMenu(false, true);
    emit('project', projectTrigger);
    refreshLive();
  }

  function validateCategory(showErrors = true) {
    const ok = Boolean(getCategory());
    categoryFieldset.classList.toggle('has-error', !ok && showErrors);
    categoryError.textContent = ok || !showErrors ? '' : '请选择活动分类';
    return ok;
  }

  function validateProject(showErrors = true) {
    const type = getCategory();
    if (!type) {
      setFieldError(projectError, [projectTrigger], '');
      return false;
    }
    const ok = Boolean(projectHidden.value) && projectsOf(type).includes(projectHidden.value);
    setFieldError(projectError, [projectTrigger], ok || !showErrors ? '' : '请选择具体项目');
    return ok;
  }

  /* ---------- 封面：上传、预览与取景（对齐快匹配发布页） ---------- */
  function setCoverError(message) {
    coverError.textContent = message || '';
    coverStage.classList.toggle('has-error', Boolean(message));
  }

  function setCoverLoading(loading) {
    state.processingCover = loading;
    coverInput.disabled = loading;
    coverPick.disabled = loading;
    coverReplace.disabled = loading;
    coverRemove.disabled = loading;
    coverPick.classList.toggle('is-loading', loading);
  }

  function renderCoverPosition() {
    coverStage.style.setProperty('--cover-x', `${state.coverX}%`);
    coverStage.style.setProperty('--cover-y', `${state.coverY}%`);
    invitePoster.style.setProperty('--poster-x', `${state.coverX}%`);
    invitePoster.style.setProperty('--poster-y', `${state.coverY}%`);
  }

  function applyCover({ animate = true } = {}) {
    const cover = state.cover;
    if (!cover) return;
    coverStage.dataset.empty = 'false';
    coverPreview.src = cover.src;
    coverPreview.alt = `活动封面预览：${cover.alt || cover.name || '活动封面'}`;
    coverToolbar.hidden = false;
    coverDragHint.hidden = false;
    posterCover.src = cover.src;
    invitePoster.dataset.hasCover = 'true';
    renderCoverPosition();
    setCoverError('');
    refreshLive({ animate: false });
    if (animate) emit('cover', coverStage, { poster: invitePoster });
  }

  function resetCover() {
    state.coverToken += 1;
    setCoverLoading(false);
    if (state.cover?.url) URL.revokeObjectURL(state.cover.url);
    state.cover = null;
    state.coverX = 50;
    state.coverY = 50;
    coverStage.dataset.empty = 'true';
    coverStage.classList.remove('is-dragging', 'is-dragging-file');
    coverPreview.src = BLANK_IMG;
    coverPreview.alt = '';
    posterCover.src = BLANK_IMG;
    invitePoster.dataset.hasCover = 'false';
    coverToolbar.hidden = true;
    coverDragHint.hidden = true;
    coverInput.value = '';
    coverStage.style.removeProperty('--cover-x');
    coverStage.style.removeProperty('--cover-y');
    invitePoster.style.removeProperty('--poster-x');
    invitePoster.style.removeProperty('--poster-y');
    setCoverError('');
    refreshLive({ animate: false });
  }

  async function handleCoverFile(file) {
    if (!file) return;
    setCoverError('');
    if (!file.type.startsWith('image/')) {
      coverInput.value = '';
      setCoverError('请选择 JPG、PNG、WebP 或 GIF 图片');
      showToast('这个文件不是图片，换一张试试', 'error');
      return;
    }
    if (file.size > COVER_LIMIT) {
      coverInput.value = '';
      setCoverError('这张图片超过 10 MB，请压缩后再上传');
      showToast('图片超过 10 MB，请压缩后再上传', 'error');
      return;
    }
    const token = ++state.coverToken;
    setCoverLoading(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (token !== state.coverToken) {
        URL.revokeObjectURL(url);
        return;
      }
      if (state.cover?.url) URL.revokeObjectURL(state.cover.url);
      state.cover = {
        kind: 'upload',
        src: url,
        url,
        image,
        alt: `上传的封面 ${file.name}`,
        name: file.name
      };
      state.coverX = 50;
      state.coverY = 50;
      state.coverToken += 1;
      setCoverLoading(false);
      applyCover();
    } catch (error) {
      URL.revokeObjectURL(url);
      if (token === state.coverToken) {
        setCoverLoading(false);
        coverInput.value = '';
        setCoverError('无法读取这张图片，请换一张重试');
        showToast('无法读取这张图片，请换一张重试', 'error');
      }
    }
  }

  function buildCoverData() {
    const cover = state.cover;
    if (!cover) return BLANK_IMG;
    if (cover.kind !== 'upload' || !cover.image) return cover.src;
    try {
      const image = cover.image;
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      const imageRatio = width / height;
      let sw;
      let sh;
      let sx;
      let sy;
      if (imageRatio > COVER_RATIO) {
        sh = height;
        sw = height * COVER_RATIO;
        sx = (width - sw) * (state.coverX / 100);
        sy = 0;
      } else {
        sw = width;
        sh = width / COVER_RATIO;
        sx = 0;
        sy = (height - sh) * (state.coverY / 100);
      }
      const cropW = sw / COVER_ZOOM;
      const cropH = sh / COVER_ZOOM;
      const cropX = sx + (state.coverX / 100) * (1 - 1 / COVER_ZOOM) * sw;
      const cropY = sy + (state.coverY / 100) * (1 - 1 / COVER_ZOOM) * sh;
      const scale = Math.min(1, 1000 / Math.max(cropW, cropH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(cropW * scale));
      canvas.height = Math.max(1, Math.round(cropH * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) return cover.src;
      context.fillStyle = '#20241f';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.82);
    } catch (error) {
      return cover.src;
    }
  }

  function bindCoverInteractions() {
    coverPick.addEventListener('click', () => {
      if (!state.processingCover) coverInput.click();
    });
    coverReplace.addEventListener('click', event => {
      event.stopPropagation();
      if (!state.processingCover) coverInput.click();
    });
    coverRemove.addEventListener('click', event => {
      event.stopPropagation();
      resetCover();
    });

    let drag = null;
    coverStage.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !state.cover || state.processingCover || event.target.closest('button')) return;
      const rect = coverStage.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: state.coverX,
        originY: state.coverY,
        width: rect.width,
        height: rect.height
      };
      try {
        coverStage.setPointerCapture(event.pointerId);
      } catch (error) {
        /* 指针捕获不可用时保持普通拖动 */
      }
      coverStage.classList.add('is-dragging');
      event.preventDefault();
    });
    coverStage.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const clamp = value => Math.min(100, Math.max(0, value));
      state.coverX = clamp(drag.originX - ((event.clientX - drag.startX) / drag.width) * 160);
      state.coverY = clamp(drag.originY - ((event.clientY - drag.startY) / drag.height) * 160);
      renderCoverPosition();
    });
    const endDrag = event => {
      if (!drag || (event && event.pointerId !== drag.id)) return;
      drag = null;
      coverStage.classList.remove('is-dragging');
    };
    coverStage.addEventListener('pointerup', endDrag);
    coverStage.addEventListener('pointercancel', endDrag);
    coverStage.addEventListener('lostpointercapture', endDrag);

    ['dragenter', 'dragover'].forEach(type => {
      coverStage.addEventListener(type, event => {
        if (!event.dataTransfer?.types?.includes('Files')) return;
        event.preventDefault();
        coverStage.classList.add('is-dragging-file');
      });
    });
    coverStage.addEventListener('dragleave', event => {
      if (!coverStage.contains(event.relatedTarget)) coverStage.classList.remove('is-dragging-file');
    });
    coverStage.addEventListener('drop', event => {
      event.preventDefault();
      coverStage.classList.remove('is-dragging-file');
      const file = event.dataTransfer?.files?.[0];
      if (file) handleCoverFile(file);
    });
  }

  function validateCover(showErrors = true) {
    if (state.cover) {
      if (showErrors) setCoverError('');
      return true;
    }
    if (showErrors) setCoverError('请上传活动封面图');
    return false;
  }

  /* ---------- 文本字段 ---------- */
  function updateCounter(input, counter) {
    const length = input.value.length;
    counter.textContent = `${length}/${input.maxLength}`;
    counter.dataset.full = String(length >= input.maxLength && length > 0);
  }

  function updateAllCounters() {
    updateCounter(titleInput, titleCounter);
    updateCounter(descInput, descCounter);
    updateCounter(noteInput, noteCounter);
  }

  function validateTitle(showErrors = true) {
    const ok = titleInput.value.trim().length > 0;
    setFieldError(titleError, [titleInput], ok || !showErrors ? '' : '请填写活动标题');
    return ok;
  }

  function validateDesc(showErrors = true) {
    const ok = descInput.value.trim().length > 0;
    setFieldError(descError, [descInput], ok || !showErrors ? '' : '请写一段活动描述，帮大家了解这场活动');
    return ok;
  }

  function refreshTitleLiveError() {
    if (titleInput.value.trim()) setFieldError(titleError, [titleInput], '');
    else validateTitle(state.submitted);
  }

  function refreshDescLiveError() {
    if (descInput.value.trim()) setFieldError(descError, [descInput], '');
    else validateDesc(state.submitted);
  }

  /* ---------- 人数：进度条拉取（DSH dual-range 规范的单值适配） ---------- */
  function getCapacityValue() {
    const value = Math.round(Number(capacityInput.value));
    if (!Number.isFinite(value)) return CAP_DEFAULT;
    return Math.max(CAP_MIN, Math.min(CAP_MAX, value));
  }

  function syncCapacity() {
    const value = getCapacityValue();
    capacityInput.value = String(value);
    const percent = ((value - CAP_MIN) / (CAP_MAX - CAP_MIN)) * 100;
    capacityBox.style.setProperty('--cap-pct', `${percent}%`);
    if (peopleValue.firstChild) peopleValue.firstChild.nodeValue = String(value);
    capacityInput.setAttribute('aria-valuetext', `${value} 人，最多 200 人`);
  }

  /* ---------- 时间区间：DSH Design Studio m-wheel 滚轮选择器 ---------- */
  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function isoDateLocal(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function formatStamp(date) {
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatRange(start, end) {
    return start && end ? `${formatStamp(start)} - ${formatStamp(end)}` : '';
  }

  function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours && rest) return `共 ${hours} 小时 ${rest} 分钟`;
    if (hours) return `共 ${hours} 小时`;
    return `共 ${rest} 分钟`;
  }

  function durationMinutes(start, end) {
    return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  }

  const dateBase = startOfDay(new Date());
  // 活动日期只开放最近一个月：从今天到次月同日（次月没有该日时取月末），两端都包含。
  const dateMax = (() => {
    const nextMonthFirst = new Date(dateBase.getFullYear(), dateBase.getMonth() + 1, 1);
    const lastDayOfNextMonth = new Date(nextMonthFirst.getFullYear(), nextMonthFirst.getMonth() + 1, 0).getDate();
    return new Date(nextMonthFirst.getFullYear(), nextMonthFirst.getMonth(), Math.min(dateBase.getDate(), lastDayOfNextMonth));
  })();
  const rangeDays = Math.round((Date.UTC(dateMax.getFullYear(), dateMax.getMonth(), dateMax.getDate()) - Date.UTC(dateBase.getFullYear(), dateBase.getMonth(), dateBase.getDate())) / 86400000);
  const rangeEnd = new Date(dateMax.getFullYear(), dateMax.getMonth(), dateMax.getDate(), 23, 55, 0, 0);
  const dateOptions = Array.from({ length: rangeDays + 1 }, (_, index) => {
    const date = new Date(dateBase.getFullYear(), dateBase.getMonth(), dateBase.getDate() + index);
    return {
      date,
      value: isoDateLocal(date),
      label: `${pad(date.getMonth() + 1)}-${pad(date.getDate())} 周${'日一二三四五六'[date.getDay()]}`
    };
  });
  const hourOptions = Array.from({ length: 24 }, (_, index) => pad(index));
  const minuteOptions = Array.from({ length: 60 / MINUTE_STEP }, (_, index) => pad(index * MINUTE_STEP));

  function dateIndexFor(date) {
    const base = dateBase;
    const diff = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(base.getFullYear(), base.getMonth(), base.getDate())) / 86400000);
    return Math.max(0, Math.min(dateOptions.length - 1, diff));
  }

  function wheelDate(wheel) {
    const day = dateOptions[wheel.cols[0].idx]?.date || dateBase;
    const hour = Number(hourOptions[wheel.cols[1].idx] || 0);
    const minute = Number(minuteOptions[wheel.cols[2].idx] || 0);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
  }

  function defaultTimeRange() {
    const reference = new Date(Date.now() + 30 * 60000);
    reference.setSeconds(0, 0);
    reference.setMinutes(0, 0, 0);
    reference.setHours(reference.getHours() + 1);
    const start = reference;
    return { start, end: new Date(start.getTime() + 90 * 60000) };
  }

  function timeErrorText() {
    const { start, end } = state.time;
    if (!start && !end) return '请选择开始时间和结束时间';
    if (!start) return '请选择开始时间';
    if (!end) return '请选择结束时间';
    if (start.getTime() <= Date.now()) return '开始时间需要晚于当前时间';
    if (end.getTime() <= start.getTime()) return '结束时间需要晚于开始时间';
    return '';
  }

  function pickerError() {
    const date = state.pickerDraft;
    if (!date) return '请选择时间';
    if (date.getTime() > rangeEnd.getTime()) return '活动日期只能选择最近一个月内的时间';
    if (state.pickerMode === 'start') {
      if (date.getTime() <= Date.now()) return '开始时间需要晚于当前时间';
      if (state.time.end && date.getTime() >= state.time.end.getTime()) return '开始时间需要早于结束时间';
    } else {
      if (!state.time.start && date.getTime() <= Date.now()) return '结束时间需要晚于当前时间';
      if (state.time.start && date.getTime() <= state.time.start.getTime()) return '结束时间需要晚于开始时间';
    }
    return '';
  }

  function updatePickerOutput() {
    const wheel = state.wheel;
    if (!wheel) return;
    const text = state.pickerDraft ? formatStamp(state.pickerDraft) : '--';
    wheel.out.textContent = text;
    wheel.el.dataset.val = text;
  }

  function updateSheetError() {
    const error = pickerError();
    sheetTimeError.textContent = error;
    return error;
  }

  function updatePickerTexts() {
    const isStart = state.pickerMode === 'start';
    timeDialogTitle.textContent = isStart ? '选择开始时间' : '选择结束时间';
    timeDialogDesc.textContent = isStart
      ? '选择活动开始的日期与时间，可跨天。'
      : '选择活动结束的日期与时间，需晚于开始时间，可跨天。';
    wheelCap.textContent = isStart ? '开始' : '结束';
    timeWheel.dataset.mode = state.pickerMode;
  }

  function syncTimeTrigger() {
    const { start, end } = state.time;
    if (start) {
      startValue.textContent = formatStamp(start);
      startValue.dataset.empty = 'false';
      startHidden.value = start.toISOString();
      startTrigger.setAttribute('aria-label', `开始时间 ${formatStamp(start)}，点击修改`);
    } else {
      startValue.textContent = '选择开始时间';
      startValue.dataset.empty = 'true';
      startHidden.value = '';
      startTrigger.setAttribute('aria-label', '选择开始时间');
    }
    if (end) {
      endValue.textContent = formatStamp(end);
      endValue.dataset.empty = 'false';
      endHidden.value = end.toISOString();
      endTrigger.setAttribute('aria-label', `结束时间 ${formatStamp(end)}，点击修改`);
    } else {
      endValue.textContent = '选择结束时间';
      endValue.dataset.empty = 'true';
      endHidden.value = '';
      endTrigger.setAttribute('aria-label', '选择结束时间');
    }
    const valid = Boolean(start && end && end.getTime() > start.getTime());
    durationBadge.hidden = !valid;
    if (valid) durationText.textContent = formatDuration(durationMinutes(start, end));
  }

  function clearTimeError() {
    timeError.textContent = '';
    whenBox.classList.remove('has-error');
    startTrigger.removeAttribute('aria-invalid');
    endTrigger.removeAttribute('aria-invalid');
  }

  function setTimeRange(start, end, { animate = true } = {}) {
    state.time = { start: new Date(start), end: new Date(end) };
    syncTimeTrigger();
    clearTimeError();
    refreshLive();
    if (animate) emit('time', endTrigger);
  }

  function validateTime(showErrors = true) {
    const error = timeErrorText();
    if (showErrors) {
      const { start, end } = state.time;
      let startInvalid = false;
      let endInvalid = false;
      if (error) {
        if (!start || start.getTime() <= Date.now()) startInvalid = true;
        if (!end || (start && end.getTime() <= start.getTime())) endInvalid = true;
        if (!start && !end) {
          startInvalid = true;
          endInvalid = true;
        }
      }
      timeError.textContent = error;
      whenBox.classList.toggle('has-error', Boolean(error));
      if (startInvalid) startTrigger.setAttribute('aria-invalid', 'true');
      else startTrigger.removeAttribute('aria-invalid');
      if (endInvalid) endTrigger.setAttribute('aria-invalid', 'true');
      else endTrigger.removeAttribute('aria-invalid');
    }
    return !error;
  }

  /**
   * 滚轮物理与交互改写自 DSH Design Studio · m-wheel（WeUI picker，MIT）。
   * 一次只选择一个端点；每列独立拖拽、越界橡皮筋、松手速度投射、弹簧吸附与键盘操作。
   */
  function createWheel(el) {
    if (!el) return null;
    const K = 165;
    const C = 22;
    const colEls = $$('.wh-col', el);
    const definitions = [
      { items: dateOptions, getLabel: item => item.label },
      { items: hourOptions, getLabel: item => item },
      { items: minuteOptions, getLabel: item => item }
    ];
    const wheel = {
      el,
      out: $('.wh-out', el),
      cols: [],
      suppress: false,
      releaseTimer: 0
    };

    wheel.cols = colEls.map((col, ci) => {
      const definition = definitions[ci];
      const list = $('.wh-list', col);
      const nodes = definition.items.map((item, index) => {
        const node = document.createElement('div');
        node.className = 'wh-item';
        node.dataset.i = String(index);
        node.textContent = definition.getLabel(item);
        return node;
      });
      list.replaceChildren(...nodes);
      col.dataset.idx = '0';
      col.setAttribute('aria-valuemin', '0');
      col.setAttribute('aria-valuemax', String(definition.items.length - 1));
      col.setAttribute('aria-valuenow', '0');
      col.setAttribute('aria-valuetext', definition.getLabel(definition.items[0]));
      return {
        col,
        list,
        nodes,
        items: definition.items,
        labels: definition.items.map(definition.getLabel),
        hi: (definition.items.length - 1) * WHEEL_H,
        idx: 0,
        pos: 0,
        goal: 0,
        vel: 0,
        raf: 0,
        last: 0,
        drag: null
      };
    });

    const clamp = (w, x) => Math.max(0, Math.min(w.hi, x));
    const snap = (w, x) => Math.round(clamp(w, x) / WHEEL_H) * WHEEL_H;

    function tick(w) {
      return t => {
        const dt = Math.min(.032, (t - (w.last || t)) / 1000) || .016;
        w.last = t;
        for (let s = 0, n = Math.ceil(dt / .002), h = dt / n; s < n; s += 1) {
          w.vel += (-K * (w.pos - w.goal) - C * w.vel) * h;
          w.pos += w.vel * h;
        }
        if (Math.abs(w.pos - w.goal) < .05 && Math.abs(w.vel) < 2) {
          w.pos = w.goal;
          w.vel = 0;
          w.raf = 0;
          w.last = 0;
        } else {
          w.raf = requestAnimationFrame(tick(w));
        }
        paintWheel(wheel, w);
      };
    }

    function run(w) {
      if (reduced()) {
        cancelWheelAnimation(w);
        w.pos = w.goal;
        w.vel = 0;
        paintWheel(wheel, w);
      } else if (!w.raf) {
        w.raf = requestAnimationFrame(tick(w));
      }
    }

    function fling(w, velocity) {
      w.vel = velocity;
      w.goal = snap(w, w.pos + velocity * .2);
      run(w);
    }

    function pull(w, x) {
      const clamped = clamp(w, x);
      w.pos = clamped + (x - clamped) * .3;
      paintWheel(wheel, w);
    }

    wheel.cols.forEach(w => {
      w.col.addEventListener('pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        clearTimeout(wheel.releaseTimer);
        wheel.suppress = false;
        cancelWheelAnimation(w);
        if (w.col.setPointerCapture) {
          try {
            w.col.setPointerCapture(event.pointerId);
          } catch (error) {
            /* 无指针捕获时退化为普通拖动 */
          }
        }
        w.col.classList.add('is-drag');
        const rect = el.getBoundingClientRect();
        w.drag = {
          y: event.clientY,
          p: w.pos,
          k: rect.height / el.offsetHeight || 1,
          moved: false,
          item: event.target.closest('.wh-item'),
          samples: [[event.timeStamp, w.pos]]
        };
      });
      w.col.addEventListener('pointermove', event => {
        if (!w.drag) return;
        const dy = (event.clientY - w.drag.y) / w.drag.k;
        if (Math.abs(dy) > 3) w.drag.moved = true;
        const raw = w.drag.p - dy;
        pull(w, raw);
        w.drag.samples.push([event.timeStamp, raw]);
        while (w.drag.samples.length > 2 && event.timeStamp - w.drag.samples[0][0] > 80) w.drag.samples.shift();
      });
      const end = event => {
        if (!w.drag) return;
        const drag = w.drag;
        w.drag = null;
        w.col.classList.remove('is-drag');
        if (!drag.moved) {
          if (drag.item) {
            w.goal = clamp(w, Number(drag.item.dataset.i) * WHEEL_H);
            w.vel = 0;
            run(w);
            w.col.focus({ preventScroll: true });
          }
          return;
        }
        const samples = drag.samples;
        const a = samples[0];
        const b = samples[samples.length - 1];
        const velocity = b[0] - a[0] > 8 && event.timeStamp - b[0] < 70 ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0;
        fling(w, Math.max(-2200, Math.min(2200, velocity)));
      };
      w.col.addEventListener('pointerup', end);
      w.col.addEventListener('pointercancel', end);
      w.col.addEventListener('lostpointercapture', end);
      w.col.addEventListener('keydown', event => {
        const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        const page = event.key === 'PageDown' ? 4 : event.key === 'PageUp' ? -4 : 0;
        if (step || page) {
          event.preventDefault();
          clearTimeout(wheel.releaseTimer);
          wheel.suppress = false;
          w.goal = snap(w, w.goal + (step || page) * WHEEL_H);
          w.vel = 0;
          run(w);
        }
      });
    });

    return wheel;
  }

  function cancelWheelAnimation(w) {
    if (w.raf) cancelAnimationFrame(w.raf);
    w.raf = 0;
    w.last = 0;
  }

  function setWheelDate(date, { silent = true } = {}) {
    const wheel = state.wheel;
    if (!wheel) return;
    const indexes = [
      dateIndexFor(date),
      date.getHours(),
      Math.max(0, Math.min(minuteOptions.length - 1, Math.round(date.getMinutes() / MINUTE_STEP)))
    ];
    clearTimeout(wheel.releaseTimer);
    wheel.suppress = silent;
    wheel.cols.forEach((w, ci) => {
      cancelWheelAnimation(w);
      w.vel = 0;
      w.last = 0;
      w.pos = w.goal = Math.max(0, Math.min(w.hi, indexes[ci] * WHEEL_H));
      paintWheel(wheel, w);
    });
    wheel.suppress = false;
  }

  function paintWheel(wheel, w) {
    w.list.style.transform = `translateY(${(-w.pos).toFixed(2)}px)`;
    const index = Math.max(0, Math.min(w.items.length - 1, Math.round(w.pos / WHEEL_H)));
    let changed = false;
    if (index !== w.idx) {
      w.idx = index;
      w.col.dataset.idx = String(index);
      w.col.setAttribute('aria-valuenow', String(index));
      w.col.setAttribute('aria-valuetext', w.labels[index]);
      changed = true;
    }
    w.nodes.forEach((node, j) => {
      const distance = Math.abs(j * WHEEL_H - w.pos) / WHEEL_H;
      node.classList.toggle('on', j === w.idx);
      node.style.opacity = distance >= 1.55 ? '0' : (1 - Math.max(0, distance - .45) * .55).toFixed(2);
    });
    if (changed && !wheel.suppress) handleWheelChange();
  }

  function handleWheelChange() {
    const wheel = state.wheel;
    if (!wheel) return;
    const date = wheelDate(wheel);
    state.pickerDraft = date;
    updatePickerOutput();
    updateSheetError();
    emit('wheel', wheel.el, { date });
  }

  function openTimePicker(mode) {
    if (state.submitting) return;
    const defaults = defaultTimeRange();
    let initial;
    if (mode === 'start') {
      initial = state.time.start ? new Date(state.time.start) : defaults.start;
    } else if (state.time.end) {
      initial = new Date(state.time.end);
    } else if (state.time.start) {
      initial = new Date(state.time.start.getTime() + 2 * 3600 * 1000);
    } else {
      initial = defaults.end;
    }
    if (initial.getTime() > rangeEnd.getTime()) initial = new Date(rangeEnd);
    state.pickerMode = mode;
    state.pickerDraft = initial;
    updatePickerTexts();
    setWheelDate(initial);
    updatePickerOutput();
    sheetTimeError.textContent = pickerError();
    timeDialog.showModal();
    syncDialogLock();
    startTrigger.setAttribute('aria-expanded', String(mode === 'start'));
    endTrigger.setAttribute('aria-expanded', String(mode === 'end'));
    window.requestAnimationFrame(() => {
      timeWheel?.querySelector('.wh-col')?.focus({ preventScroll: true });
    });
    emit('time-open', timeDialog, { mode });
  }

  function closeTimePicker() {
    if (timeDialog.open) timeDialog.close();
    startTrigger.setAttribute('aria-expanded', 'false');
    endTrigger.setAttribute('aria-expanded', 'false');
    syncDialogLock();
  }

  function confirmTimePicker() {
    const error = updateSheetError();
    if (error) {
      timeWheel?.querySelector('.wh-col')?.focus({ preventScroll: true });
      emit('time-error', timeWheel, { message: error });
      return;
    }
    const mode = state.pickerMode;
    state.time[mode] = new Date(state.pickerDraft);
    const targetTrigger = mode === 'start' ? startTrigger : endTrigger;
    timeDialog.close();
    startTrigger.setAttribute('aria-expanded', 'false');
    endTrigger.setAttribute('aria-expanded', 'false');
    syncDialogLock();
    syncTimeTrigger();
    if (state.time.start && state.time.end) validateTime(true);
    else clearTimeError();
    refreshLive();
    emit('time', targetTrigger);
  }

  function bindTimeDialog() {
    startTrigger.addEventListener('click', () => openTimePicker('start'));
    endTrigger.addEventListener('click', () => openTimePicker('end'));
    timeClose.addEventListener('click', closeTimePicker);
    timeCancel.addEventListener('click', closeTimePicker);
    timeConfirm.addEventListener('click', confirmTimePicker);
    timeDialog.addEventListener('close', () => {
      startTrigger.setAttribute('aria-expanded', 'false');
      endTrigger.setAttribute('aria-expanded', 'false');
      syncDialogLock();
    });
    timeDialog.addEventListener('click', event => {
      if (event.target === timeDialog) closeTimePicker();
    });
  }

  /* ---------- 地点：与发起急寻页一致，仅目的地提供校园地点联想并要求选中 ---------- */
  function destinationErrorText() {
    const raw = destination.value.trim();
    if (!raw) return '请输入目的地';
    if (!state.destinationVerified) return '请从下拉列表中选择目的地';
    return '';
  }

  function validateDestination(showErrors = true) {
    const message = destinationErrorText();
    if (showErrors) {
      if (message) destination.setAttribute('aria-invalid', 'true');
      else destination.removeAttribute('aria-invalid');
    }
    return !message;
  }

  function searchPlaces(keyword) {
    const query = keyword.trim();
    if (!query) return [];
    return CAMPUS_PLACES.filter(place => place.name.includes(query) || place.address.includes(query)).slice(0, 8);
  }

  function setupSuggest(input, panel) {
    const wrap = input.closest('.publish-place');
    let justChose = false;

    function choose(name) {
      justChose = true;
      input.value = name;
      state.destinationVerified = true;
      panel.hidden = true;
      input.removeAttribute('aria-invalid');
      hideToast();
      refreshLive();
      emit('place', input);
      input.focus({ preventScroll: true });
      justChose = false;
    }

    function render() {
      const list = searchPlaces(input.value);
      panel.replaceChildren();
      if (!list.length) {
        const empty = document.createElement('li');
        empty.className = 'publish-suggest-empty';
        empty.textContent = '未找到匹配地点，换个关键词试试';
        panel.append(empty);
      } else {
        list.forEach(place => {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('role', 'option');
          const strong = document.createElement('strong');
          strong.textContent = place.name;
          const small = document.createElement('small');
          small.textContent = place.address;
          button.append(strong, small);
          button.addEventListener('click', () => choose(place.name));
          item.append(button);
          panel.append(item);
        });
      }
      panel.hidden = false;
    }

    input.addEventListener('focus', () => {
      if (!justChose && input.value.trim()) render();
    });
    input.addEventListener('input', () => {
      state.destinationVerified = false;
      if (input.value.trim()) render();
      else panel.hidden = true;
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') {
        if (!input.value.trim()) return;
        event.preventDefault();
        if (panel.hidden) render();
        panel.querySelector('button')?.focus();
      } else if (event.key === 'Escape') {
        panel.hidden = true;
      }
    });
    panel.addEventListener('keydown', event => {
      const options = $$('button', panel);
      const current = options.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        event.preventDefault();
        panel.hidden = true;
        input.focus({ preventScroll: true });
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!options.length) return;
        const next = event.key === 'ArrowDown' ? Math.min(options.length - 1, current + 1) : Math.max(0, current - 1);
        options[next]?.focus();
      } else if (event.key === 'Tab' && !event.shiftKey && current === options.length - 1) {
        panel.hidden = true;
      }
    });
    input.addEventListener('blur', () => {
      window.setTimeout(() => {
        if (!wrap.contains(document.activeElement)) panel.hidden = true;
      }, 0);
    });
    document.addEventListener('pointerdown', event => {
      if (panel.hidden) return;
      if (!wrap.contains(event.target)) panel.hidden = true;
    });
  }

  /* ---------- 更多要求（选填） ---------- */
  function setMoreOpen(open) {
    moreToggle.setAttribute('aria-expanded', String(open));
    morePanel.dataset.open = String(open);
    morePanel.hidden = !open;
    morePanel.toggleAttribute('inert', !open);
    morePanel.setAttribute('aria-hidden', String(!open));
    if (open) emit('more-open', moreToggle);
  }

  function syncGenderSeg() {
    const inputs = $$('input', genderSeg);
    const index = inputs.findIndex(input => input.checked);
    genderSeg.style.setProperty('--seg-index', index < 0 ? 0 : index);
  }

  function validateCredit({ allowEmpty = true } = {}) {
    const raw = minCredit.value.trim();
    if (!raw) {
      setFieldError(creditError, [minCredit], '');
      return allowEmpty;
    }
    const ok = CREDIT_RE.test(raw);
    let message = '';
    if (!ok) {
      if (!DIGITS_RE.test(raw)) message = '信誉积分只能填写数字，请输入 0–100 的整数';
      else if (Number(raw) > 100) message = '信誉积分最高为 100 分';
      else message = '请输入 0–100 的整数，或留空表示不限';
    }
    setFieldError(creditError, [minCredit], message);
    return ok;
  }

  function updateMoreSummary() {
    const gender = getGender();
    const creditRaw = minCredit.value.trim();
    const creditOk = CREDIT_RE.test(creditRaw);
    const note = noteInput.value.trim();
    const parts = [];
    parts.push(gender === '不限' ? '性别不限' : `限${gender}`);
    if (creditRaw && creditOk) parts.push(`信誉 ≥ ${creditRaw} 分`);
    else if (creditRaw) parts.push('信誉要求待完善');
    else parts.push('信誉不限');
    parts.push(note ? '已填备注' : '无备注');
    moreSummary.textContent = parts.join(' · ');
  }

  /* 邀请函标题只有一行时收紧卡片高度，避免标题与时间地点之间出现过大留白 */
  function syncInviteTitleLayout() {
    const single = posterTitle.scrollHeight > 0 && posterTitle.scrollHeight <= 44;
    invitePoster.classList.toggle('is-single-line', single);
  }

  /* ---------- 实时邀请函 ---------- */
  function refreshLive({ animate = true } = {}) {
    const category = getCategory();
    const projectName = projectHidden.value;
    const hasProject = Boolean(projectName) && projectsOf(category).includes(projectName);
    const title = titleInput.value.trim();
    const description = descInput.value.trim();
    const capacity = getCapacityValue();
    const destinationText = destination.value.trim();
    const { start, end } = state.time;
    const timeText = formatRange(start, end);

    setTextNode(posterKicker, category ? (hasProject ? `${category} · ${projectName}` : category) : '活动邀请函');

    if (title) {
      if (setTextNode(posterTitle, title)) {
        posterTitle.dataset.empty = 'false';
        posterTitle.classList.toggle('is-long', title.length > 16);
      }
    } else if (posterTitle.dataset.empty !== 'true') {
      posterTitle.innerHTML = DEFAULT_INVITE_TITLE;
      posterTitle.dataset.empty = 'true';
      posterTitle.classList.remove('is-long');
    }
    syncInviteTitleLayout();

    setTextNode(posterWhen, timeText || '时间待定');
    setTextNode(posterWhere, destinationText || '地点待定');
    setTextNode(posterCapacity, `${capacity} 人`);

    invitePoster.setAttribute(
      'aria-label',
      `活动邀请函实时预览：${title || '把想做的事，约成一场见面'}；${timeText || '时间待定'}；${destinationText || '地点待定'}；${capacity} 人`
    );

    const checks = [
      Boolean(category),
      hasProject,
      Boolean(title),
      Boolean(description),
      Boolean(state.cover),
      true,
      Boolean(start && end && end.getTime() > start.getTime() && start.getTime() > Date.now()),
      Boolean(destinationText) && state.destinationVerified
    ];
    const done = checks.filter(Boolean).length;
    const complete = done === checks.length;
    submitButton.dataset.ready = String(complete);
    submitMeta.textContent = complete ? '可以发起' : `还差 ${checks.length - done} 项`;

    if (state.completed === false && complete && animate) emit('complete', invitePoster);
    state.completed = complete;
  }

  /* ---------- 全部校验与提交 ---------- */
  function validateAll() {
    state.submitted = true;
    let first = null;
    const record = (ok, element, field, scrollTarget) => {
      if (!ok && !first) first = { element, field, scrollTarget };
      return ok;
    };

    const categoryOk = validateCategory(true);
    const categoryInput = categoryOptions.querySelector('input');
    record(categoryOk, categoryInput, 'category', categoryFieldset);
    record(validateProject(true), projectTrigger, 'project', projectBox);
    record(validateTitle(true), titleInput, 'title', titleInput.closest('.act-field'));
    record(validateDesc(true), descInput, 'desc', descInput.closest('.act-field'));
    record(validateCover(true), coverPick, 'cover', coverStage);
    const timeOk = validateTime(true);
    const startBad = !state.time.start || state.time.start.getTime() <= Date.now();
    record(timeOk, startBad ? startTrigger : endTrigger, 'time', whenBox);
    record(validateDestination(true), destination, 'destination', destination.closest('.publish-row'));
    record(validateCredit({ allowEmpty: true }), minCredit, 'credit', minCredit.closest('.act-more-item') || minCredit);

    if (!first) return true;

    if (first.field === 'credit') setMoreOpen(true);
    const messages = {
      category: categoryError.textContent.trim(),
      project: projectError.textContent.trim(),
      title: titleError.textContent.trim(),
      desc: descError.textContent.trim(),
      cover: coverError.textContent.trim(),
      time: timeError.textContent.trim(),
      destination: destinationErrorText(),
      credit: creditError.textContent.trim()
    };
    showToast(messages[first.field] || '请检查填写内容', 'error');
    const { element, scrollTarget } = first;
    window.requestAnimationFrame(() => {
      try {
        element?.focus({ preventScroll: true });
      } catch (error) {
        /* 隐藏控件无法聚焦时仅滚动到错误位置 */
      }
      const target = scrollTarget || element?.closest('.act-field, .publish-row') || element;
      target?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    });
    return false;
  }

  function buildRecord() {
    const creditRaw = minCredit.value.trim();
    const start = new Date(state.time.start);
    const end = new Date(state.time.end);
    return {
      id: `local-act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      status: 'pending_review',
      category: getCategory(),
      project: projectHidden.value,
      title: titleInput.value.trim(),
      description: descInput.value.trim(),
      cover: state.cover
        ? { src: buildCoverData(), alt: state.cover.alt || '', kind: state.cover.kind || 'upload' }
        : null,
      capacity: getCapacityValue(),
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      timeText: formatRange(start, end),
      destination: destination.value.trim(),
      meetPoint: meetPoint.value.trim(),
      gender: getGender(),
      minCredit: creditRaw && CREDIT_RE.test(creditRaw) ? Number(creditRaw) : null,
      note: noteInput.value.trim()
    };
  }

  function fillReceipt(record) {
    receiptCover.src = state.cover?.src || BLANK_IMG;
    receiptCover.alt = `活动封面：${state.cover?.alt || record.title}`;
    receiptTag.textContent = `${record.category} · ${record.project}`;
    receiptTitle.textContent = record.title;
    receiptWhen.textContent = record.timeText;
    receiptWhere.textContent = record.destination;
    const meetRow = receiptMeet.closest('p');
    receiptMeet.textContent = record.meetPoint ? `集合：${record.meetPoint}` : '';
    if (meetRow) meetRow.hidden = !record.meetPoint;
    receiptTags.replaceChildren();
    const tags = [`限 ${record.capacity} 人`];
    if (record.gender !== '不限') tags.push(`限${record.gender}`);
    if (record.minCredit !== null) tags.push(`信誉 ≥ ${record.minCredit} 分`);
    if (tags.length === 1) tags.push('含发起人');
    tags.forEach(tag => {
      const item = document.createElement('span');
      item.textContent = tag;
      receiptTags.append(item);
    });
  }

  function setSubmitLoading(loading) {
    state.submitting = loading;
    submitButton.classList.toggle('is-loading', loading);
    if (loading) {
      submitButton.setAttribute('aria-busy', 'true');
      submitButton.setAttribute('aria-disabled', 'true');
      submitLabel.textContent = '正在准备邀请…';
      submitMeta.textContent = '请稍候';
    } else {
      submitButton.removeAttribute('aria-busy');
      submitButton.removeAttribute('aria-disabled');
      submitLabel.textContent = '发起活动';
      refreshLive({ animate: false });
    }
  }

  function syncDialogLock() {
    document.documentElement.classList.toggle(
      'act-dialog-open',
      confirmDialog.open || successDialog.open || timeDialog.open
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.submitting) return;
    if (state.processingCover) {
      showToast('封面正在读取中，请稍候再发起');
      return;
    }
    if (!validateAll()) return;

    setSubmitLoading(true);
    emit('submit', submitButton);
    const isPreview = params.get('preview') === 'success';
    await new Promise(resolve => window.setTimeout(resolve, isPreview ? 0 : reduced() ? 160 : 720));

    const record = buildRecord();
    fillReceipt(record);
    let saved = true;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(record));
    } catch (error) {
      saved = false;
    }
    successNote.textContent = saved
      ? '活动已提交，审核通过后会展示在活动列表中。'
      : '提交成功，审核结果会通过站内消息通知你。';
    setSubmitLoading(false);
    successDialog.showModal();
    syncDialogLock();
    emit('success', successDialog);
    window.requestAnimationFrame(() => successTitle.focus({ preventScroll: true }));
  }

  function openConfirm({ title, desc, okText, cancelText, danger = true, onConfirm }) {
    confirmTitle.textContent = title;
    confirmDesc.textContent = desc;
    confirmOk.textContent = okText;
    confirmCancel.textContent = cancelText;
    confirmOk.className = `act-btn ${danger ? 'act-btn--danger' : 'act-btn--primary'}`;
    state.confirmAction = onConfirm;
    confirmDialog.showModal();
    syncDialogLock();
    confirmCancel.focus({ preventScroll: true });
  }

  function closeConfirm(execute = false) {
    const action = state.confirmAction;
    state.confirmAction = null;
    confirmDialog.close();
    syncDialogLock();
    if (execute) action?.();
  }

  /* ---------- 清空与重置 ---------- */
  function isDirty() {
    return Boolean(
      getCategory() ||
      projectHidden.value ||
      titleInput.value.trim() ||
      descInput.value.trim() ||
      state.cover ||
      getCapacityValue() !== CAP_DEFAULT ||
      state.time.start ||
      destination.value.trim() ||
      meetPoint.value.trim() ||
      getGender() !== '不限' ||
      minCredit.value.trim() ||
      noteInput.value.trim()
    );
  }

  function resetAll() {
    if (timeDialog.open) timeDialog.close();
    state.coverToken += 1;
    state.submitted = false;
    state.submitting = false;
    state.completed = null;
    state.time = { start: null, end: null };
    state.destinationVerified = false;
    state.pickerDraft = null;
    sheetTimeError.textContent = '';
    $$('.publish-suggest', form).forEach(panel => {
      panel.hidden = true;
      panel.replaceChildren();
    });
    form.reset();
    $$('input[name="type"]', form).forEach(input => {
      input.checked = false;
    });
    resetCover();
    setProjectMenu(false);
    projectHidden.value = '';
    updateProjects(true);
    setMoreOpen(false);
    syncGenderSeg();
    clearAllErrors();
    clearTimeError();
    capacityInput.value = String(CAP_DEFAULT);
    syncCapacity();
    syncTimeTrigger();
    updateAllCounters();
    updateMoreSummary();
    setSubmitLoading(false);
    refreshLive({ animate: false });
  }

  function scrollToTop() {
    const behavior = reduced() ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });
    formScroll.scrollTo({ top: 0, behavior });
  }

  /* ---------- 事件绑定 ---------- */
  function bindFormEvents() {
    form.addEventListener('submit', handleSubmit);
    projectTrigger.setAttribute('aria-describedby', 'projectError');

    form.addEventListener('change', event => {
      const target = event.target;
      dismissErrorToast();
      if (target === coverInput) {
        handleCoverFile(target.files?.[0]);
      } else if (target instanceof HTMLInputElement && target.name === 'type') {
        categoryFieldset.classList.remove('has-error');
        categoryError.textContent = '';
        updateProjects(true);
        setFieldError(projectError, [projectTrigger], '');
        emit('category', target.nextElementSibling, { value: target.value });
        refreshLive();
      } else if (target instanceof HTMLInputElement && target.name === 'gender') {
        syncGenderSeg();
        updateMoreSummary();
        emit('gender', target.nextElementSibling);
      }
    });

    form.addEventListener('input', event => {
      const target = event.target;
      dismissErrorToast();
      if (target === titleInput) {
        updateCounter(titleInput, titleCounter);
        refreshTitleLiveError();
        refreshLive();
      } else if (target === descInput) {
        updateCounter(descInput, descCounter);
        refreshDescLiveError();
        refreshLive();
      } else if (target === destination) {
        destination.removeAttribute('aria-invalid');
        refreshLive();
      } else if (target === meetPoint) {
        refreshLive();
      } else if (target === capacityInput) {
        syncCapacity();
        refreshLive();
        emit('capacity', capacityBox, { value: getCapacityValue() });
      } else if (target === minCredit) {
        setFieldError(creditError, [minCredit], '');
        updateMoreSummary();
      } else if (target === noteInput) {
        updateCounter(noteInput, noteCounter);
        updateMoreSummary();
      }
    });

    projectTrigger.addEventListener('click', () => {
      if (projectTrigger.disabled) return;
      setProjectMenu(projectChoices.hidden);
    });
    projectTrigger.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' && !projectTrigger.disabled) {
        event.preventDefault();
        setProjectMenu(true);
      } else if (event.key === 'Escape') {
        setProjectMenu(false);
      }
    });
    projectChoices.addEventListener('keydown', event => {
      const options = $$('button', projectChoices);
      const index = options.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = event.key === 'ArrowDown' ? (index + 1) % options.length : (index - 1 + options.length) % options.length;
        options[next]?.focus();
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        options[event.key === 'Home' ? 0 : options.length - 1]?.focus();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setProjectMenu(false, true);
      }
    });
    document.addEventListener('pointerdown', event => {
      if (!projectChoices.hidden && !event.target.closest('#projectBox')) setProjectMenu(false);
    });
    projectBox.addEventListener('focusout', () => {
      window.setTimeout(() => {
        if (!projectChoices.hidden && !projectBox.contains(document.activeElement)) setProjectMenu(false);
      }, 0);
    });

    moreToggle.addEventListener('click', () => {
      setMoreOpen(moreToggle.getAttribute('aria-expanded') !== 'true');
    });

    clearButton.addEventListener('click', () => {
      if (!isDirty()) {
      showToast('还没有填写内容，先选个活动主题吧');
        return;
      }
      openConfirm({
        title: '清空所有内容？',
        desc: '已选的封面和填写的内容都会被移除，这个操作无法撤销。',
        okText: '清空重填',
        cancelText: '继续编辑',
        danger: true,
        onConfirm: () => {
          resetAll();
          scrollToTop();
        showToast('已清空，可以重新开始了');
        }
      });
    });

    backLink.addEventListener('click', event => {
      if (state.allowLeave || !isDirty()) return;
      event.preventDefault();
      openConfirm({
        title: '先不发了？',
        desc: '当前填写的内容还没有提交，离开后不会保存。',
        okText: '离开页面',
        cancelText: '继续填写',
        danger: false,
        onConfirm: () => {
          state.allowLeave = true;
          window.location.href = backLink.href;
        }
      });
    });

    confirmCancel.addEventListener('click', () => closeConfirm(false));
    confirmOk.addEventListener('click', () => closeConfirm(true));
    confirmDialog.addEventListener('click', event => {
      if (event.target === confirmDialog) closeConfirm(false);
    });
    confirmDialog.addEventListener('cancel', () => {
      state.confirmAction = null;
    });
    confirmDialog.addEventListener('close', syncDialogLock);

    successClose.addEventListener('click', () => successDialog.close());
    successDialog.addEventListener('click', event => {
      if (event.target === successDialog) successDialog.close();
    });
    successDialog.addEventListener('close', syncDialogLock);
    successAgain.addEventListener('click', () => {
      successDialog.close();
      syncDialogLock();
      resetAll();
      scrollToTop();
      emit('reset', app);
      showToast('表单已清空，可以再发起一场了');
      window.setTimeout(() => {
        categoryOptions.querySelector('input')?.focus({ preventScroll: true });
      }, reduced() ? 0 : 220);
    });
  }

  function bindTopbarState() {
    if (!('IntersectionObserver' in window)) return;
    const sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'position:absolute;top:calc(var(--act-bar-h) + 1px);left:0;width:1px;height:1px;pointer-events:none;';
    app.prepend(sentinel);
    const observer = new IntersectionObserver(entries => {
      bar.classList.toggle('is-scrolled', !entries[0].isIntersecting);
    }, { rootMargin: '-1px 0px 0px 0px', threshold: 0 });
    observer.observe(sentinel);
  }

  /* ---------- 设计预览状态（仅 ?preview= 使用） ---------- */
  function nextWeekdayDate(targetDay = 6, hour = 14, minute = 30) {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
    let diff = (targetDay - date.getDay() + 7) % 7;
    date.setDate(date.getDate() + diff);
    if (date.getTime() <= now.getTime()) date.setDate(date.getDate() + 7);
    return date;
  }

  function setNativeValue(input, value) {
    const prototype = Object.getPrototypeOf(input);
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    if (setter) setter.call(input, value);
    else input.value = value;
  }

  function applyPreviewState() {
    const preview = params.get('preview');
    if (!preview || !['filled', 'more', 'errors', 'success', 'empty'].includes(preview) || preview === 'empty') return;

    const categoryInput = $$('input[name="type"]', categoryOptions).find(input => input.value === '兴趣');
    if (categoryInput) {
      categoryInput.checked = true;
      categoryInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    selectProject('摄影');
    setNativeValue(titleInput, '傍晚散步，去拍一组落日');
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    setNativeValue(descInput, '周末下午沿着校园慢慢走，一起收集落日前的金色光影。手机或相机都可以，结束后在图书馆南门附近喝杯咖啡。');
    descInput.dispatchEvent(new Event('input', { bubbles: true }));
    setNativeValue(capacityInput, '12');
    capacityInput.dispatchEvent(new Event('input', { bubbles: true }));

    const start = nextWeekdayDate(6, 14, 30);
    const end = new Date(start.getTime() + 150 * 60000);
    setTimeRange(start, end, { animate: false });

    setNativeValue(destination, '中心湖');
    destination.dispatchEvent(new Event('input', { bubbles: true }));
    state.destinationVerified = true;
    setNativeValue(meetPoint, '图书馆南门');
    meetPoint.dispatchEvent(new Event('input', { bubbles: true }));

    state.cover = {
      kind: 'preview',
      src: './assets/nearby-road.jpg',
      url: '',
      image: null,
      alt: '秋日阳光下的金色校园大道',
      name: '校园摄影'
    };
    applyCover({ animate: false });

    if (preview === 'more' || preview === 'errors') {
      setMoreOpen(true);
      const genderInput = form.querySelector('input[name="gender"][value="女生"]');
      if (genderInput) {
        genderInput.checked = true;
        genderInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      setNativeValue(minCredit, preview === 'errors' ? '120' : '80');
      minCredit.dispatchEvent(new Event('input', { bubbles: true }));
      setNativeValue(noteInput, '自带水，穿舒适的鞋；费用 AA，现场不代收。');
      noteInput.dispatchEvent(new Event('input', { bubbles: true }));
    }

    $$('.publish-suggest', form).forEach(panel => {
      panel.hidden = true;
      panel.replaceChildren();
    });
    refreshLive({ animate: false });

    if (preview === 'errors') form.requestSubmit();
    if (preview === 'success') form.requestSubmit();
  }

  /* ---------- 初始化 ---------- */
  function init() {
    backLink.href = params.get('from') === 'match' ? './match.html' : './index.html';

    renderCategories();
    updateProjects(true);
    syncGenderSeg();
    updateMoreSummary();
    updateAllCounters();
    syncCapacity();
    syncTimeTrigger();

    state.wheel = createWheel(timeWheel);

    bindCoverInteractions();
    bindFormEvents();
    bindTimeDialog();
    setupSuggest(destination, destinationSuggest);
    bindTopbarState();
    window.addEventListener('resize', syncInviteTitleLayout, { passive: true });

    refreshLive({ animate: false });
    applyPreviewState();
  }

  init();
})();
