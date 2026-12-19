(() => {
  const projects = {
    '运动': ['篮球', '羽毛球', '跑步', '健身', '乒乓球', '足球'],
    '吃饭': ['食堂约饭', '校外聚餐', '奶茶甜品', '夜宵'],
    '学习': ['自习', '考前复习', '小组讨论', '语言练习'],
    '娱乐': ['桌游', '电影', 'K 歌', '电竞'],
    '出行': ['拼车', '骑行', '校园散步', '周边出游'],
    '兴趣': ['摄影', '读书交流', '音乐', '手作'],
    '生活': ['逛超市', '取快递', '二手交换', '校园办事']
  };
  const categoryIcons = ['shandian', 'chuju', 'bianji', 'fangjian', 'location', 'shoucang', 'huodong'];
  // 校园地点库：接入高德 PlaceSearch 后替换 searchPlaces 即可
  const campusPlaces = [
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
  const params = new URLSearchParams(location.search);
  if (params.get('from') === 'home') document.querySelector('#publishBack').href = './index.html';

  const app = document.querySelector('.publish-app');
  const form = document.querySelector('#publishForm');
  const options = document.querySelector('#categoryOptions');
  const categoryToggle = document.querySelector('#categoryToggle');
  const categoryToggleText = categoryToggle.querySelector('span');
  const extraCategories = document.querySelector('#extraCategories');
  const project = form.elements.project;
  const projectField = document.querySelector('#projectField');
  const projectTrigger = document.querySelector('#projectTrigger');
  const projectValue = document.querySelector('#projectValue');
  const projectChoices = document.querySelector('#projectChoices');
  const cover = form.elements.cover;
  const stage = document.querySelector('#coverStage');
  const preview = document.querySelector('#coverPreview');
  const coverAction = document.querySelector('#coverAction');
  const coverRemove = document.querySelector('#coverRemove');
  const coverHint = document.querySelector('#coverHint');
  const titleInput = document.querySelector('#urgentTitle');
  const titleCounter = document.querySelector('#titleCounter');
  const descInput = document.querySelector('#urgentDesc');
  const descCounter = document.querySelector('#descCounter');
  const totalInput = form.elements.total;
  const defaultTotal = Number(totalInput.value);
  const peopleValue = document.querySelector('#peopleValue');
  const peopleNumber = peopleValue.firstChild;
  const fewerPeople = document.querySelector('#fewerPeople');
  const morePeople = document.querySelector('#morePeople');
  const time = form.elements.time;
  const timeTrigger = document.querySelector('#timeTrigger');
  const timeLabel = document.querySelector('#timeLabel');
  const timeSheetValue = document.querySelector('#timeSheetValue');
  const timeSheet = document.querySelector('#timeSheet');
  const timeSheetClose = document.querySelector('#timeSheetClose');
  const timeSheetCancel = document.querySelector('#timeSheetCancel');
  const timeQuick = document.querySelector('#timeQuick');
  const timeConfirm = document.querySelector('#timeConfirm');
  const wheelHour = document.querySelector('[data-wheel="hour"]');
  const wheelMinute = document.querySelector('[data-wheel="minute"]');
  const destination = form.elements.destination;
  const suggest = document.querySelector('#destinationSuggest');
  const status = document.querySelector('#publishStatus');
  const toast = document.querySelector('#publishToast');
  const clearButton = document.querySelector('#clearPublish');
  const backLink = document.querySelector('#publishBack');
  const confirmDialog = document.querySelector('#publishConfirmDialog');
  const confirmTitle = document.querySelector('#publishConfirmTitle');
  const confirmDesc = document.querySelector('#publishConfirmDesc');
  const confirmCancel = document.querySelector('#publishConfirmCancel');
  const confirmOk = document.querySelector('#publishConfirmOk');
  const submit = document.querySelector('#publishSubmit');
  const summary = document.querySelector('#durationSummary');
  const COVER_ZOOM = 1.15;
// 全站内容封面统一 16:10（活动轮播与首页首屏除外），与全局 CSS 变量 --cover-ratio 保持一致
const COVER_RATIO = 16 / 10;
  const coverState = { has: false, url: '', image: null, x: 50, y: 50, ratio: COVER_RATIO };
  let processingCover = false;
  let pendingSubmit = null;
  let toastTimer;
  let confirmAction = null;
  let allowLeave = false;
  let destinationVerified = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new WeakMap();

  function stopAnimation(element) {
    animations.get(element)?.cancel();
    animations.delete(element);
  }

  function animateFeedback(element, keyframes) {
    stopAnimation(element);
    if (reducedMotion.matches || !element.animate) return;
    const style = getComputedStyle(app);
    const motion = style.getPropertyValue('--publish-motion').trim();
    const duration = motion ? parseFloat(motion) * (motion.endsWith('ms') ? 1 : 1000) : 260;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const easing = style.getPropertyValue('--publish-ease').trim() || 'ease-out';
    const animation = element.animate(keyframes, { duration, easing });
    animations.set(element, animation);
    animation.onfinish = () => {
      if (animations.get(element) === animation) animations.delete(element);
    };
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toast.classList.remove('show');
  }

  function showToast(message, kind = 'info') {
    hideToast();
    toast.textContent = message;
    toast.dataset.kind = kind;
    toast.classList.add('show');
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
  }

  Object.keys(projects).forEach((type, index) => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'type';
    radio.value = type;
    radio.required = true;
    const face = document.createElement('span');
    face.className = 'publish-category-face';
    const icon = document.createElement('i');
    icon.className = `iconfont icon-${categoryIcons[index]}`;
    icon.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = type;
    face.append(icon, text);
    label.append(radio, face);
    options.append(label);
  });

  // 七个分类一次展示完，折叠入口不再使用
  categoryToggle.hidden = true;
  extraCategories.hidden = true;

  function clearError() {
    form.querySelectorAll('[aria-invalid]').forEach(control => control.removeAttribute('aria-invalid'));
    hideToast();
    status.textContent = '';
  }

  function showError(message, control) {
    showToast(message, 'error');
    if (!control) return;
    control.setAttribute('aria-invalid', 'true');
    const target = control.closest('.publish-cover, label') || control;
    control.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function setCategoriesOpen(open) {
    if (!open && extraCategories.contains(document.activeElement)) categoryToggle.focus();
    extraCategories.hidden = !open;
    extraCategories.inert = !open;
    categoryToggle.setAttribute('aria-expanded', String(open));
    const selected = extraCategories.querySelector('input:checked');
    categoryToggleText.textContent = open ? '收起' : selected?.value || '更多';
    if (!open && selected) categoryToggle.setAttribute('aria-label', `${selected.value}（当前分类），展开更多分类`);
    else categoryToggle.removeAttribute('aria-label');
  }

  function setProjectsOpen(open, returnFocus = false) {
    projectChoices.hidden = !open;
    projectChoices.inert = !open;
    projectTrigger.setAttribute('aria-expanded', String(open));
    if (!open && returnFocus) projectTrigger.focus();
  }

  function updateProjects() {
    const type = form.elements.type.value;
    // 选完分类只准备好具体项目，不自动展开下拉；用户需要时再点开。
    setProjectsOpen(false);
    project.value = '';
    projectTrigger.disabled = false;
    projectTrigger.dataset.locked = String(!type);
    projectValue.textContent = type ? '选择具体项目' : '请先选择分类';
    projectChoices.replaceChildren();
    for (const name of projects[type] || []) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = name;
      choice.setAttribute('aria-pressed', 'false');
      choice.addEventListener('click', () => {
        clearError();
        pickProject(name);
        setProjectsOpen(false, true);
      });
      projectChoices.append(choice);
    }
  }

  function setPeople(value, focusFrom) {
    const total = Math.max(2, Math.min(4, value));
    const direction = Math.sign(total - Number(totalInput.value));
    totalInput.value = total;
    peopleNumber.data = String(total);
    if (focusFrom && direction) {
      animateFeedback(peopleValue, [
        { transform: `translateY(${direction * 6}px)`, opacity: .45 },
        { transform: 'translateY(0)', opacity: 1 }
      ]);
    } else {
      stopAnimation(peopleValue);
    }
    fewerPeople.disabled = total === 2;
    morePeople.disabled = total === 4;
    if (focusFrom?.disabled) (focusFrom === fewerPeople ? morePeople : fewerPeople).focus();
  }

  function updateSummary() {
    summary.textContent = `${form.elements.duration.value} 分钟`;
  }

  function updateSubmitState() {
    submit.disabled = processingCover || Boolean(pendingSubmit);
  }

  function updateCounter(input, counter) {
    counter.textContent = `${input.value.length}/${input.maxLength}`;
  }

  /* ---------- 分段切换 ---------- */
  function syncSeg(seg) {
    const inputs = [...seg.querySelectorAll('input')];
    const index = inputs.findIndex(input => input.checked);
    seg.style.setProperty('--seg-count', inputs.length);
    seg.style.setProperty('--segment-index', index < 0 ? 0 : index);
  }
  const segs = [...document.querySelectorAll('[data-seg]')];
  segs.forEach(seg => {
    syncSeg(seg);
    seg.addEventListener('change', () => syncSeg(seg));
  });

  /* ---------- 封面 ---------- */
  function renderCover() {
    stage.style.setProperty('--cover-x', `${coverState.x}%`);
    stage.style.setProperty('--cover-y', `${coverState.y}%`);
  }

  function resetCover() {
    if (coverState.url) URL.revokeObjectURL(coverState.url);
    coverState.has = false;
    coverState.url = '';
    coverState.image = null;
    coverState.x = 50;
    coverState.y = 50;
    processingCover = false;
    preview.removeAttribute('src');
    stage.dataset.empty = 'true';
    stage.style.aspectRatio = '';
    coverAction.textContent = '上传';
    coverRemove.hidden = true;
    coverHint.hidden = true;
    renderCover();
    updateSubmitState();
  }

  function buildCoverData() {
    const { image, ratio, x, y } = coverState;
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const imageRatio = width / height;
    let sw;
    let sh;
    let sx;
    let sy;
    if (imageRatio > ratio) {
      sh = height;
      sw = height * ratio;
      sx = (width - sw) * x / 100;
      sy = 0;
    } else {
      sw = width;
      sh = width / ratio;
      sx = 0;
      sy = (height - sh) * y / 100;
    }
    const zoom = COVER_ZOOM;
    const cropW = sw / zoom;
    const cropH = sh / zoom;
    const cropX = sx + (x / 100) * (1 - 1 / zoom) * sw;
    const cropY = sy + (y / 100) * (1 - 1 / zoom) * sh;
    const scale = Math.min(1, 1000 / Math.max(cropW, cropH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(cropW * scale));
    canvas.height = Math.max(1, Math.round(cropH * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = getComputedStyle(form).getPropertyValue('--card').trim();
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .82);
  }

  async function updateCover() {
    const file = cover.files[0];
    resetCover();
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      cover.value = '';
      showError('请选择 10 MB 以内的图片', cover);
      return;
    }
    processingCover = true;
    updateSubmitState();
    coverAction.textContent = '处理中';
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const ratio = COVER_RATIO;
      coverState.has = true;
      coverState.url = url;
      coverState.image = image;
      coverState.ratio = ratio;
      stage.style.aspectRatio = String(ratio);
      stage.dataset.empty = 'false';
      preview.src = url;
      coverAction.textContent = '更换';
      coverRemove.hidden = false;
      coverHint.hidden = false;
      renderCover();
      animateFeedback(preview, [{ opacity: 0 }, { opacity: 1 }]);
    } catch {
      URL.revokeObjectURL(url);
      cover.value = '';
      resetCover();
      showError('无法读取这张图片，请换一张重试', cover);
      return;
    } finally {
      processingCover = false;
      updateSubmitState();
    }
  }

  let dragStart = null;
  stage.addEventListener('pointerdown', event => {
    if (!coverState.has || event.target.closest('label, button')) return;
    dragStart = { x: event.clientX, y: event.clientY, posX: coverState.x, posY: coverState.y };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (!dragStart) return;
    const rect = stage.getBoundingClientRect();
    const clamp = value => Math.min(100, Math.max(0, value));
    coverState.x = clamp(dragStart.posX - (event.clientX - dragStart.x) / rect.width * 100);
    coverState.y = clamp(dragStart.posY - (event.clientY - dragStart.y) / rect.height * 100);
    renderCover();
  });
  const endDrag = () => { dragStart = null; };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  coverRemove.addEventListener('click', () => {
    cover.value = '';
    resetCover();
    clearError();
  });

  /* ---------- 出发时间 ---------- */
  const quickButtons = [...timeQuick.querySelectorAll('button')];
  let timeDraft = '';
  let confirmedTimeDay = '';
  let wheelTime = '';
  let clockTimer;

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function localTime(date) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function quickTarget(now, quick) {
    const target = new Date(now.getTime() + Number(quick) * 60000);
    return target.toDateString() === now.toDateString() ? localTime(target) : '';
  }

  function syncQuick(now) {
    for (const button of quickButtons) {
      const value = quickTarget(now, button.dataset.quick);
      button.disabled = !value;
      button.setAttribute('aria-pressed', String(!button.disabled && value === timeDraft));
    }
  }

  function renderTime(now = new Date()) {
    const local = localTime(now);
    timeLabel.textContent = time.value || `现在 ${local}`;
    if (timeSheetValue) timeSheetValue.textContent = timeDraft || local;
    syncQuick(now);
  }

  function refreshClock() {
    clearTimeout(clockTimer);
    const now = new Date();
    renderTime(now);
    clockTimer = setTimeout(refreshClock, 60000 - now.getTime() % 60000);
  }

  function setTimeValue(value) {
    const now = new Date();
    time.value = value;
    confirmedTimeDay = value ? now.toDateString() : '';
    renderTime(now);
  }

  function buildWheel(column, count) {
    column.replaceChildren(...Array.from({ length: count }, (_, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = pad(index);
      item.tabIndex = -1;
      return item;
    }));
  }

  function wheelOffset(column, item) {
    return item.offsetTop + (item.offsetHeight - column.clientHeight) / 2;
  }

  function wheelIndex(column) {
    const first = column.firstElementChild;
    const index = Math.round((column.scrollTop - wheelOffset(column, first)) / first.offsetHeight);
    return Math.max(0, Math.min(column.children.length - 1, index));
  }

  function scrollWheel(column, index) {
    column.scrollTop = wheelOffset(column, column.children[index]);
  }

  function syncWheel(column, index) {
    const item = column.children[index];
    const previous = column.querySelector('[aria-pressed="true"]');
    if (previous === item) return item;
    if (previous) {
      previous.tabIndex = -1;
      previous.removeAttribute('aria-pressed');
    }
    item.tabIndex = 0;
    item.setAttribute('aria-pressed', 'true');
    return item;
  }

  function applyWheel(force = false) {
    if (!timeSheet.classList.contains('open')) return;
    const hour = syncWheel(wheelHour, wheelIndex(wheelHour));
    const minute = syncWheel(wheelMinute, wheelIndex(wheelMinute));
    const value = `${hour.textContent}:${minute.textContent}`;
    if (!force && value === wheelTime) return;
    wheelTime = timeDraft = value;
    if (timeSheetValue) timeSheetValue.textContent = value;
    syncQuick(new Date());
  }

  function alignWheels(value) {
    const [hour, minute] = value.split(':').map(Number);
    scrollWheel(wheelHour, hour);
    scrollWheel(wheelMinute, minute);
    syncWheel(wheelHour, hour);
    syncWheel(wheelMinute, minute);
    wheelTime = value;
  }

  function openTimeSheet() {
    const now = new Date();
    timeDraft = time.value;
    timeSheet.classList.add('open');
    timeSheet.setAttribute('aria-hidden', 'false');
    timeTrigger.setAttribute('aria-expanded', 'true');
    alignWheels(timeDraft || localTime(now));
    renderTime(now);
  }

  function closeTimeSheet() {
    timeSheet.classList.remove('open');
    timeSheet.setAttribute('aria-hidden', 'true');
    timeTrigger.setAttribute('aria-expanded', 'false');
    timeTrigger.focus();
  }

  buildWheel(wheelHour, 24);
  buildWheel(wheelMinute, 60);
  [wheelHour, wheelMinute].forEach(column => {
    column.addEventListener('scroll', () => applyWheel());
    column.addEventListener('click', event => {
      const item = event.target.closest('button');
      if (!item) return;
      scrollWheel(column, [...column.children].indexOf(item));
      applyWheel(true);
    });
    column.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      const index = wheelIndex(column) + (event.key === 'ArrowUp' ? -1 : 1);
      if (index < 0 || index >= column.children.length) return;
      scrollWheel(column, index);
      applyWheel(true);
      column.children[index].focus({ preventScroll: true });
    });
  });
  timeQuick.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const now = new Date();
    const value = quickTarget(now, button.dataset.quick);
    if (!value) return syncQuick(now);
    timeDraft = value;
    alignWheels(value);
    renderTime(now);
  });
  timeTrigger.addEventListener('click', openTimeSheet);
  timeSheetClose.addEventListener('click', closeTimeSheet);
  timeSheetCancel?.addEventListener('click', closeTimeSheet);
  timeConfirm.addEventListener('click', () => {
    applyWheel();
    setTimeValue(timeDraft);
    closeTimeSheet();
    clearError();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshClock();
  });
  refreshClock();
  timeSheet.addEventListener('click', event => {
    if (event.target === timeSheet) closeTimeSheet();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && timeSheet.classList.contains('open')) closeTimeSheet();
    if (event.key === 'Escape' && !projectChoices.hidden) setProjectsOpen(false, true);
  });

  /* ---------- 目的地（模糊匹配，结构预留高德接入） ---------- */
  function searchPlaces(keyword) {
    const query = keyword.trim();
    if (!query) return [];
    return campusPlaces.filter(place => place.name.includes(query) || place.address.includes(query)).slice(0, 8);
  }

  function renderSuggest(list) {
    suggest.replaceChildren();
    if (!list.length) {
      const empty = document.createElement('li');
      empty.className = 'publish-suggest-empty';
      empty.textContent = '未找到匹配地点，换个关键词试试';
      suggest.append(empty);
    } else {
      for (const place of list) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        const name = document.createElement('strong');
        name.textContent = place.name;
        const address = document.createElement('small');
        address.textContent = place.address;
        button.append(name, address);
        button.addEventListener('click', () => {
          destination.value = place.name;
          destinationVerified = true;
          suggest.hidden = true;
          clearError();
        });
        item.append(button);
        suggest.append(item);
      }
    }
    suggest.hidden = false;
  }

  destination.addEventListener('input', () => {
    destinationVerified = false;
    const list = searchPlaces(destination.value);
    if (!destination.value.trim()) {
      suggest.hidden = true;
      return;
    }
    renderSuggest(list);
  });
  destination.addEventListener('focus', () => {
    if (destination.value.trim()) renderSuggest(searchPlaces(destination.value));
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.publish-place')) suggest.hidden = true;
    if (!event.target.closest('.publish-select, #categories')) setProjectsOpen(false);
  });

  /* ---------- 表单事件 ---------- */
  form.addEventListener('input', event => {
    clearError();
    if (event.target === titleInput) updateCounter(titleInput, titleCounter);
    if (event.target === descInput) updateCounter(descInput, descCounter);
  });
  form.addEventListener('change', event => {
    if (event.target.name === 'type') {
      setCategoriesOpen(!extraCategories.hidden);
      updateProjects();
    }
    if (event.target === cover) updateCover();
    if (event.target.name === 'duration') updateSummary();
  });
  categoryToggle.addEventListener('click', () => setCategoriesOpen(extraCategories.hidden));
  let categoryNudgeTimer;
  function nudgeCategorySelection() {
    showToast('先选一个活动分类，再挑具体项目');
    const categories = document.querySelector('#categories');
    if (categories) {
      categories.classList.remove('is-nudging');
      void categories.offsetWidth;
      categories.classList.add('is-nudging');
      clearTimeout(categoryNudgeTimer);
      categoryNudgeTimer = setTimeout(() => categories.classList.remove('is-nudging'), 520);
    }
    options.querySelector('input')?.focus({ preventScroll: true });
  }
  projectTrigger.addEventListener('click', () => {
    if (!form.elements.type.value) {
      nudgeCategorySelection();
      return;
    }
    setProjectsOpen(projectChoices.hidden, true);
  });
  for (const [button, delta] of [[fewerPeople, -1], [morePeople, 1]]) {
    button.addEventListener('click', () => {
      clearError();
      setPeople(Number(totalInput.value) + delta, button);
    });
  }
  function resetPublishForm() {
    pendingSubmit = null;
    form.reset();
    resetCover();
    setCategoriesOpen(false);
    updateProjects();
    setPeople(defaultTotal);
    setTimeValue('');
    updateSummary();
    segs.forEach(syncSeg);
    updateCounter(titleInput, titleCounter);
    updateCounter(descInput, descCounter);
    destinationVerified = false;
    suggest.hidden = true;
    clearError();
    status.textContent = '表单已清空，已恢复默认设置';
    showToast('已清空');
  }

  /* ---------- 离开 / 清空二次确认（与发起活动一致） ---------- */
  function isPublishDirty() {
    const data = new FormData(form);
    return Boolean(
      data.get('type') ||
      data.get('project') ||
      coverState.has ||
      (data.get('title') || '').trim() ||
      (data.get('description') || '').trim() ||
      data.get('time') ||
      destination.value.trim() ||
      (data.get('meetPoint') || '').trim() ||
      Number(data.get('total')) !== defaultTotal ||
      data.get('duration') !== '10' ||
      data.get('radius') !== '1' ||
      data.get('gender') !== '不限'
    );
  }

  function openPublishConfirm({ title, desc, okText, cancelText, onConfirm }) {
    if (!confirmDialog?.showModal) return;
    confirmTitle.textContent = title;
    confirmDesc.textContent = desc;
    confirmOk.textContent = okText;
    confirmCancel.textContent = cancelText;
    confirmAction = onConfirm;
    confirmDialog.showModal();
    confirmCancel.focus({ preventScroll: true });
  }

  function closePublishConfirm(execute = false) {
    const action = confirmAction;
    confirmAction = null;
    if (confirmDialog?.open) confirmDialog.close();
    if (execute) action?.();
  }

  backLink.addEventListener('click', event => {
    if (allowLeave || !isPublishDirty()) return;
    event.preventDefault();
    openPublishConfirm({
      title: '先不发了？',
      desc: '当前填写的内容还没有提交，离开后不会保存。',
      okText: '离开页面',
      cancelText: '继续填写',
      onConfirm: () => {
        allowLeave = true;
        window.location.href = backLink.href;
      }
    });
  });

  clearButton.addEventListener('click', () => {
    if (!isPublishDirty()) {
      resetPublishForm();
      return;
    }
    openPublishConfirm({
      title: '清空所有内容？',
      desc: '已选的封面和填写的内容都会被移除，这个操作无法撤销。',
      okText: '清空重填',
      cancelText: '继续编辑',
      onConfirm: resetPublishForm
    });
  });
  confirmCancel?.addEventListener('click', () => closePublishConfirm(false));
  confirmOk?.addEventListener('click', () => closePublishConfirm(true));
  confirmDialog?.addEventListener('click', event => {
    if (event.target === confirmDialog) closePublishConfirm(false);
  });
  confirmDialog?.addEventListener('close', () => { confirmAction = null; });

  /* ---------- 提交前确认相似急寻 ---------- */
  const similarSheet = document.querySelector('#similarSheet');
  const similarList = document.querySelector('#similarList');
  const similarItem = document.querySelector('#similarItem');
  const similarClose = document.querySelector('#similarClose');
  const similarCancel = document.querySelector('#similarCancel');
  const similarContinue = document.querySelector('#similarContinue');

  function canRecommend(item) {
    if (!item.id || !(item.deadline > Date.now() && item.matched < item.total)) return false;
    try {
      const response = JSON.parse(localStorage.getItem(`jida.qm.response.v1:${item.id}`));
      return response?.phase !== 'waiting';
    } catch {
      return true;
    }
  }

  function findSimilar(query) {
    if (!similarSheet?.showModal || !similarList || !similarItem || !similarClose || !similarContinue) return [];
    try {
      const result = window.QMSession?.similar(query, 3);
      return result?.needs.filter(canRecommend).slice(0, 3) || [];
    } catch {
      return [];
    }
  }

  const demoAvatars = [
    'avatar.jpg', 'nearby-basketball.jpg', 'nearby-dinner.jpg', 'nearby-study.jpg',
    'hero-campus.jpg', 'nearby-road.jpg', 'recommend.jpg'
  ];

  function similarCard(item) {
    const card = similarItem.content.querySelector('a.similar-card').cloneNode(true);
    card.href = `./need.html?id=${encodeURIComponent(item.id)}`;
    const fill = (selector, value) => {
      const field = card.querySelector(selector);
      if (!field) return;
      field.textContent = value || '';
      field.hidden = !value;
    };
    const index = urgentMatches.findIndex(need => need.id === item.id);
    const source = index >= 0 ? urgentMatches[index] : null;
    fill('.similar-type', item.type || source?.type);
    fill('.similar-card__title', item.title);
    fill('.similar-host', item.author || source?.author);
    fill('.similar-time', item.start ? `${item.start} 出发` : '');
    fill('.similar-place', item.destination || item.place);
    fill('.similar-spots', `还差 ${Math.max(0, Number(item.total) - Number(item.matched))} 人`);
    fill('.similar-count', `${item.matched} / ${item.total} 人`);
    const separator = card.querySelector('.similar-sep');
    if (separator) separator.hidden = !item.start;
    const progress = card.querySelector('progress');
    progress.max = item.total;
    progress.value = item.matched;
    const cover = card.querySelector('.similar-cover');
    cover.hidden = !item.photo;
    if (item.photo) {
      cover.addEventListener('error', () => { cover.hidden = true; }, { once: true });
      cover.src = `./assets/${encodeURIComponent(item.photo)}.jpg`;
    }
    const avatar = card.querySelector('.similar-avatar');
    if (avatar) {
      const avatarIndex = index >= 0 ? index : 0;
      avatar.src = `./assets/${demoAvatars[avatarIndex % demoAvatars.length]}`;
      avatar.alt = '';
    }
    return card;
  }

  similarClose?.addEventListener('click', event => {
    event.preventDefault();
    similarSheet.close();
  });
  similarContinue?.addEventListener('click', event => {
    event.preventDefault();
    if (similarSheet.open) similarSheet.close('continue');
  });
  similarCancel?.addEventListener('click', event => {
    event.preventDefault();
    if (similarSheet.open) similarSheet.close();
  });
  similarSheet?.addEventListener('click', event => {
    if (event.target !== similarSheet) return;
    const { left, right, top, bottom } = similarSheet.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      similarSheet.close();
    }
  });

  function confirmSimilar(needs, context = {}) {
    const summary = document.querySelector('#similarSummary');
    const count = document.querySelector('#similarCount');
    const duration = document.querySelector('#similarDuration');
    if (summary) {
      const what = context.type && context.project ? `「${context.type} · ${context.project}」` : '这条需求';
      summary.textContent = `你填的${what}，附近正好有 ${needs.length} 条相似急寻。`;
    }
    if (count) count.textContent = `${needs.length} 条相似`;
    if (duration) duration.textContent = `${context.duration || 10} 分钟`;
    similarList.replaceChildren(...needs.map(similarCard));
    similarSheet.returnValue = '';
    similarSheet.showModal();
    document.querySelector('#similarHeading')?.focus({ preventScroll: true });
    return new Promise(resolve => {
      similarSheet.addEventListener('close', () => resolve(similarSheet.returnValue === 'continue'), { once: true });
    });
  }

  /* ---------- A. 带入上次内容（结果页「改一下再发」→ ?from=retry） -------- */
  const RETRY_KEY = 'jida.qm.retry';

  function readRetry() {
    try {
      const raw = sessionStorage.getItem(RETRY_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return data && typeof data === 'object' ? data : null;
    } catch {
      return null;
    }
  }

  function dropRetry() {
    try {
      sessionStorage.removeItem(RETRY_KEY);
    } catch { /* storage may be blocked */ }
  }

  function pickRadio(name, value) {
    if (value == null || value === '') return null;
    const input = [...form.querySelectorAll(`input[name="${name}"]`)].find(item => item.value === String(value));
    if (!input) return null;
    input.checked = true;
    return input;
  }

  function pickProject(name) {
    const choice = [...projectChoices.querySelectorAll('button')].find(button => button.textContent === name);
    if (!choice) return false;
    project.value = name;
    setProjectsOpen(false);
    projectValue.textContent = name;
    projectChoices.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    choice.setAttribute('aria-pressed', 'true');
    return true;
  }

  /** dataURL 不解码成 objectURL：直接 new Image() 解码后填 coverState */
  function restoreCoverData(dataUrl) {
    return new Promise(resolve => {
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return resolve(null);
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = dataUrl;
    }).then(image => {
      if (!image || !image.naturalWidth || !image.naturalHeight) return false;
      const ratio = COVER_RATIO;
      coverState.has = true;
      coverState.url = '';
      coverState.image = image;
      coverState.x = 50;
      coverState.y = 50;
      coverState.ratio = ratio;
      stage.style.aspectRatio = String(ratio);
      stage.dataset.empty = 'false';
      preview.src = dataUrl;
      coverAction.textContent = '更换';
      coverRemove.hidden = false;
      coverHint.hidden = false;
      cover.required = false;
      renderCover();
      return true;
    });
  }

  function notifyRestored(message) {
    if (window.QMSession?.toast) window.QMSession.toast(message);
    else showToast(message);
  }

  async function restoreRetry() {
    if (params.get('from') !== 'retry') return;
    const data = readRetry();
    if (!data) return;
    const guard = run => {
      try {
        run();
      } catch { /* 单步失败静默降级，不影响其它字段 */ }
    };

    // 1) 分类：勾选后 dispatch change，让 updateProjects 照原逻辑重算；在「更多」里则先展开
    guard(() => {
      const radio = pickRadio('type', data.type);
      if (!radio) return;
      if (extraCategories.contains(radio)) setCategoriesOpen(true);
      radio.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // 2) 具体项目
    guard(() => {
      if (data.project) pickProject(String(data.project));
    });

    // 3) 标题 / 描述（同时刷新计数器）
    guard(() => {
      if (typeof data.title === 'string') {
        titleInput.value = data.title.slice(0, titleInput.maxLength);
        updateCounter(titleInput, titleCounter);
      }
      if (typeof data.description === 'string') {
        descInput.value = data.description.slice(0, descInput.maxLength);
        updateCounter(descInput, descCounter);
      }
    });

    // 4) 人数 / 目的地 / 集合地
    guard(() => {
      const total = Number(data.total);
      if (Number.isFinite(total)) setPeople(total);
    });
    guard(() => {
      if (typeof data.destination !== 'string' || !data.destination.trim()) return;
      destination.value = data.destination.trim();
      destinationVerified = true;
      suggest.hidden = true;
    });
    guard(() => {
      if (typeof data.meetPoint === 'string') form.elements.meetPoint.value = data.meetPoint;
    });

    // 5) 时长 / 范围 / 性别
    guard(() => {
      pickRadio('duration', data.duration);
      pickRadio('radius', data.radius);
      pickRadio('gender', data.gender);
      segs.forEach(syncSeg);
      updateSummary();
    });

    // 6) 封面（失败可接受，但要提示）
    let coverOk;
    if (typeof data.cover === 'string' && data.cover.startsWith('data:image/')) {
      try {
        coverOk = await restoreCoverData(data.cover);
      } catch {
        coverOk = false;
      }
    } else {
      coverOk = true;
    }

    dropRetry();
    notifyRestored(coverOk ? '已带入上次填写的内容' : '已带入上次填写的内容，封面请重新上传');
  }

  updateProjects();
  updateCounter(titleInput, titleCounter);
  updateCounter(descInput, descCounter);
  restoreRetry().catch(() => { /* 带入失败一律静默降级 */ });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || processingCover) return;
    clearError();
    const data = new FormData(form);
    const type = data.get('type');
    const activity = data.get('project');
    const place = destination.value.trim();
    if (!type) return showError('请选择活动分类', options.querySelector('input'));
    if (!projects[type]?.includes(activity)) return showError('请选择具体项目', projectTrigger);
    if (!coverState.has) return showError('请上传活动封面图', cover);
    if (!place) return showError('请输入目的地', destination);
    if (!destinationVerified) return showError('请从下拉列表中选择目的地', destination);

    const attempt = {
      photo: buildCoverData(),
      departure: data.get('time'),
      departureDay: confirmedTimeDay,
      title: (data.get('title') || '').trim(),
      description: (data.get('description') || '').trim(),
      meetPoint: (data.get('meetPoint') || '').trim()
    };
    pendingSubmit = attempt;
    updateSubmitState();
    try {
      const publish = checkSimilar => withOwnLock(() => {
        // Clearing the form invalidates a submission still waiting for the lock.
        if (pendingSubmit !== attempt) return;
        const current = window.QMSession ? window.QMSession.read() : ownMatch();
        const phase = window.QMSession ? window.QMSession.phaseOf(current) : (current?.status || 'matching');
        if (current && phase === 'matching') {
          clearButton.disabled = true;
          return 'progress';
        }
        const created = Date.now();
        const today = new Date(created);
        let start = created;
        if (attempt.departure) {
          if (attempt.departureDay !== today.toDateString()) return 'past';
          if (attempt.departure !== localTime(today)) {
            const [hours, minutes] = attempt.departure.split(':').map(Number);
            const departure = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hours, minutes);
            if (localTime(departure) !== attempt.departure || departure.getTime() < created) return 'past';
            start = departure.getTime();
          }
        }
        if (checkSimilar) {
          const needs = findSimilar({ type, project: activity, destination: place, keywords: [attempt.title].filter(Boolean) });
          if (needs.length) return { needs };
        }
        const total = Number(data.get('total'));
        const duration = Number(data.get('duration'));
        const need = {
          id: `local-${created}-${Math.random().toString(36).slice(2)}`,
          type, project: activity, title: attempt.title || activity, description: attempt.description,
          cover: attempt.photo, destination: place, meetPoint: attempt.meetPoint,
          total, seats: total - 1, matched: 1, start, created, duration,
          expires: created + duration * 60000, radius: Number(data.get('radius')), gender: data.get('gender'),
          phase: 'matching', candidates: [], lastJoinAt: 0
        };
        localStorage.setItem(ownKey, JSON.stringify(need));
        clearButton.disabled = true;
        return 'progress';
      });
      let result = await publish(true);
      if (pendingSubmit !== attempt) return;
      if (result?.needs) {
        // 等待选择时释放锁，继续时重新校验会话和时间，跳过推荐。
        if (!await confirmSimilar(result.needs, { type, project: activity, duration: data.get('duration') }) || pendingSubmit !== attempt) return;
        result = await publish(false);
        if (pendingSubmit !== attempt) return;
      }
      if (result === 'past') return showError('请选择今天尚未过去的时间，或使用「现在」', timeTrigger);
      location.replace('./matching.html');
    } catch {
      if (pendingSubmit === attempt) {
        clearButton.disabled = false;
        showError('无法保存急寻，请检查浏览器存储权限后重试');
      }
    } finally {
      if (pendingSubmit === attempt && !clearButton.disabled) {
        pendingSubmit = null;
        updateSubmitState();
      }
    }
  });
})();
