/*
 * 发布急寻 · JIDA 品牌微交互（渐进增强，不影响 publish.js 的表单与提交逻辑）
 * 时间滚轮反馈参考 DSH Design Studio · assets/motion/m-wheel.html 的居中吸附手感。
 */
(() => {
  const app = document.querySelector('.publish-app');
  if (!app) return;

  app.classList.add('pub-motion-ready');
  const form = document.querySelector('#publishForm');
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 柔和的品牌色纸屑：无描边、少量、瞬时 ---------- */
  function getFxLayer() {
    let layer = app.querySelector('.pub-fx-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'pub-fx-layer';
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = 'position:fixed;inset:0;z-index:1200;overflow:hidden;pointer-events:none';
      document.body.append(layer);
    }
    return layer;
  }

  function bloom(origin, count = 6, spread = 42) {
    if (reduced() || !origin || typeof origin.animate !== 'function') return;
    const rect = origin.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const layer = getFxLayer();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const colors = ['var(--lime)', 'var(--coral)', 'color-mix(in srgb, var(--lime) 58%, var(--paper))'];
    for (let i = 0; i < count; i += 1) {
      const bit = document.createElement('span');
      const size = 3.6 + Math.random() * 3.8;
      const petal = i % 3 === 0;
      bit.style.cssText = [
        'position:fixed',
        `left:${(cx - size / 2).toFixed(1)}px`,
        `top:${(cy - size / 2).toFixed(1)}px`,
        `width:${size.toFixed(1)}px`,
        `height:${(petal ? size * 1.15 : size).toFixed(1)}px`,
        `border-radius:${petal ? '58% 42% 55% 45% / 48% 55% 45% 52%' : '50%'}`,
        `background:${colors[i % colors.length]}`,
        'box-shadow:0 2px 5px rgb(25 28 26 / .10)',
        'pointer-events:none',
        'will-change:transform,opacity'
      ].join(';');
      layer.append(bit);
      const angle = (Math.PI * 2 * i) / count + (Math.random() - .5) * .7;
      const distance = spread * (.58 + Math.random() * .58);
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance - 8;
      const rotation = (Math.random() * 2 - 1) * 120;
      const animation = bit.animate([
        { transform: 'translate(0, 0) rotate(0deg) scale(.55)', opacity: 1 },
        { transform: `translate(${(dx * .72).toFixed(1)}px, ${(dy * .72).toFixed(1)}px) rotate(${(rotation * .65).toFixed(1)}deg) scale(1)`, opacity: 1, offset: .58 },
        { transform: `translate(${(dx * 1.06).toFixed(1)}px, ${(dy + 18).toFixed(1)}px) rotate(${rotation.toFixed(1)}deg) scale(.8)`, opacity: 0 }
      ], { duration: 460 + Math.random() * 170, easing: 'cubic-bezier(.16,.84,.32,1)' });
      const cleanup = () => bit.remove();
      animation.onfinish = cleanup;
      animation.oncancel = cleanup;
    }
  }

  function pulse(element, frames, options = {}) {
    if (reduced() || !element || typeof element.animate !== 'function') return null;
    return element.animate(frames, {
      duration: 280,
      easing: 'cubic-bezier(.22,1,.36,1)',
      ...options
    });
  }

  /* ---------- 分类：轻弹 + 青柠辉光 ---------- */
  const categoryOptions = document.querySelector('#categoryOptions');
  categoryOptions?.addEventListener('change', event => {
    if (!(event.target instanceof HTMLInputElement) || event.target.name !== 'type' || !event.isTrusted) return;
    const face = event.target.nextElementSibling;
    if (!face) return;
    pulse(face, [
      { transform: 'scale(.95)', boxShadow: '0 0 0 0 rgb(201 243 106 / .42)' },
      { transform: 'scale(1.02)', boxShadow: '0 0 0 9px rgb(201 243 106 / 0)', offset: .62 },
      { transform: 'scale(1)', boxShadow: '0 0 0 0 rgb(201 243 106 / 0)' }
    ], { duration: 360 });
    bloom(face, 5, 32);
  });

  /* ---------- 具体项目：选中时飞出一小簇纸屑 ---------- */
  const projectChoices = document.querySelector('#projectChoices');
  projectChoices?.addEventListener('click', event => {
    const choice = event.target.closest('button');
    if (!choice || !event.isTrusted) return;
    pulse(choice, [
      { transform: 'scale(.95)' },
      { transform: 'scale(1.03)' },
      { transform: 'scale(1)' }
    ], { duration: 220 });
    bloom(choice, 4, 28);
  }, true);

  /* ---------- 分段选择：选中项轻弹 ---------- */
  form?.addEventListener('change', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'radio' || !event.isTrusted) return;
    if (!input.closest('[data-seg]')) return;
    const face = input.nextElementSibling;
    if (face) {
      pulse(face, [
        { transform: 'scale(.94)' },
        { transform: 'scale(1.035)' },
        { transform: 'scale(1)' }
      ], { duration: 240 });
    }
  });

  /* ---------- 封面：拖入时轻抬，解码完成后软冲印 ---------- */
  const coverStage = document.querySelector('#coverStage');

  function revealCover() {
    if (!coverStage || coverStage.dataset.empty !== 'false') return;
    pulse(coverStage, [
      { opacity: .55, transform: 'scale(.985)' },
      { opacity: 1, transform: 'scale(1.008)' },
      { opacity: 1, transform: 'scale(1)' }
    ], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    bloom(coverStage, 6, 46);
  }

  if (coverStage) {
    ['dragenter', 'dragover'].forEach(type => {
      coverStage.addEventListener(type, () => coverStage.classList.add('is-dragging'));
    });
    ['dragleave', 'drop'].forEach(type => {
      coverStage.addEventListener(type, () => coverStage.classList.remove('is-dragging'));
    });
    coverStage.addEventListener('drop', () => setTimeout(revealCover, 60));
    new MutationObserver(() => {
      if (coverStage.dataset.empty === 'false') revealCover();
    }).observe(coverStage, { attributes: true, attributeFilter: ['data-empty'] });
  }

  /* ---------- 时间滚轮：停止滚动后选中格轻轻回弹（只做视觉，不改取值） ---------- */
  const wheelColumns = [...document.querySelectorAll('.publish-wheel-col')];
  wheelColumns.forEach(column => {
    let settleTimer;
    column.addEventListener('scroll', () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const selected = column.querySelector('button[aria-pressed="true"]');
        if (!selected) return;
        pulse(selected, [
          { transform: 'scale(1)' },
          { transform: 'scale(1.09)' },
          { transform: 'scale(1)' }
        ], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }, 90);
    }, { passive: true });
  });

  /* ---------- 开始匹配：校验通过时给一点轻庆祝 ---------- */
  form?.addEventListener('submit', () => {
    requestAnimationFrame(() => {
      const prompt = document.querySelector('#publishToast');
      if (!prompt || (prompt.classList.contains('show') && prompt.dataset.kind === 'error')) return;
      const submit = document.querySelector('#publishSubmit');
      if (!submit) return;
      bloom(submit, 10, 82);
      const icon = submit.querySelector('i');
      pulse(icon, [
        { transform: 'rotate(0deg) scale(1)' },
        { transform: 'rotate(-10deg) scale(1.12)' },
        { transform: 'rotate(0deg) scale(1)' }
      ], { duration: 340 });
    });
  });
})();
