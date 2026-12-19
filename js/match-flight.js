(() => {
  'use strict';

  const canvas = document.getElementById('matchFlight');
  if (!canvas) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const interrupted = () => document.hidden || motion.matches || location.hash || location.search || document.querySelector('dialog[open]');
  if (interrupted() || window.scrollY > 1 || document.documentElement.classList.contains('motion-lite')) return canvas.remove();

  const ctx = canvas.getContext('2d');
  const { top, width, height } = canvas.getBoundingClientRect();
  const viewportHeight = top + height;
  if (!ctx || !width || !height) return canvas.remove();
  try {
    const key = 'jida.match.flight.seen';
    if (sessionStorage.getItem(key)) return canvas.remove();
    sessionStorage.setItem(key, '1');
  } catch { return canvas.remove(); }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.scale(canvas.width / width, canvas.height / height);
  const styles = getComputedStyle(canvas);
  const [lime, pearl, ink] = ['--lime', '--paper', '--ink'].map(token => styles.getPropertyValue(token).trim());
  const fore = new Path2D('M .6 -3 C 5 -10 17 -21 23 -22 C 25 -15 22 -6 18 -1 C 13 3 7 2 1 0 Z');
  const hind = new Path2D('M 1 -1 C 8 -2 17 -4 19 2 C 20 7 15 12 12 11 C 10 15 7 13 6 12 C 3 11 1 6 1 2 Z');
  const veins = new Path2D('M 1 -2 Q 12 -8 23 -21 M 9 -7 Q 18 -9 22 -14 M 8 -6 Q 14 -4 18 -2 M 1 1 Q 11 2 17 5 M 4 3 Q 8 7 11 11');
  const antennae = new Path2D('M -.6 -5 Q -1 -10 -4 -11 M .6 -5 Q 2 -11 4 -11.5');
  const silk = ctx.createLinearGradient(1, 6, 22, -19);
  silk.addColorStop(0, ink);
  silk.addColorStop(.28, lime);
  silk.addColorStop(.67, pearl);
  silk.addColorStop(.88, lime);
  silk.addColorStop(1, ink);

  function butterfly(beat) {
    for (const side of [-1, 1]) {
      const open = .5 + .5 * Math.sin(beat + side * .16);
      ctx.save();
      ctx.transform(side * (.26 + .74 * open), -.19 * (1 - open), 0, 1, 0, 0);
      ctx.fillStyle = silk;
      ctx.fill(hind);
      ctx.fill(fore);
      ctx.globalAlpha *= .54;
      ctx.lineWidth = .72;
      ctx.strokeStyle = ink;
      ctx.stroke(veins);
      ctx.strokeStyle = pearl;
      ctx.stroke(fore);
      ctx.stroke(hind);
      ctx.restore();
    }
    ctx.strokeStyle = pearl;
    ctx.lineWidth = .7;
    ctx.stroke(antennae);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(0, 1, 1.25, 7, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -5.8, 1.6, 0, 2 * Math.PI);
    ctx.fill();
  }

  function point(t) {
    const u = 1 - t;
    // 用视口坐标计算进场和下探，再换算到画布坐标。
    const y = viewportHeight * (.68 * u ** 3 + 3 * .81 * u ** 2 * t + 3 * .82 * u * t ** 2 + .155 * t ** 3);
    return {
      x: width * (-.075 + 1.18 * t + .026 * Math.sin(t * Math.PI * 2)),
      y: y - top
    };
  }

  function wake(t, opacity) {
    const left = [], right = [];
    for (let i = 0; i <= 22; i++) {
      const s = i / 22;
      const age = (1 - s) * Math.min(.22, t);
      const p = point(t - age);
      const spread = s * (1 - .65 * s) * 2.7;
      const y = p.y + 6 * (1 - s) * Math.sin(35 * (t - age));
      left.push([p.x, y - spread]);
      right.push([p.x, y + spread]);
      if (i && i % 4 === 0) {
        ctx.globalAlpha = opacity * s * .64;
        ctx.fillStyle = pearl;
        ctx.beginPath();
        ctx.arc(p.x, y + (1 - s) * 10 * Math.cos(i), .55 + .55 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = opacity * .48;
    ctx.fillStyle = lime;
    ctx.shadowColor = lime;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(...left[0]);
    for (const p of left) ctx.lineTo(...p);
    for (const p of right.reverse()) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  const listeners = new AbortController();
  let frame;
  function finish() {
    cancelAnimationFrame(frame);
    listeners.abort();
    canvas.remove();
  }
  const passive = { capture: true, passive: true, signal: listeners.signal };
  for (const event of ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll', 'click', 'pagehide', 'hashchange', 'resize']) {
    window.addEventListener(event, finish, passive);
  }
  motion.addEventListener('change', finish, passive);
  document.addEventListener('visibilitychange', finish, passive);
  let started;
  function draw(now) {
    if (started === undefined) started = now;
    const t = (now - started) / 3000;
    if (t >= 1 || interrupted()) return finish();
    ctx.clearRect(0, 0, width, height);
    const opacity = Math.min(1, t * 16, (1 - t) * 10);
    wake(t, opacity);
    const p = point(t), next = point(t + .001);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(next.y - p.y, next.x - p.x) + Math.PI / 2 - .2);
    const scale = .58 + .48 * Math.sin(Math.PI * t);
    ctx.scale(scale, scale);
    butterfly(33 * t + .7 * Math.sin(9 * t));
    ctx.restore();
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
})();
