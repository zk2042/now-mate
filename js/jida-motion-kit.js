/* 即搭 · 首页指针动效小工具（原生无依赖，目前仅首页加载）
 * bindSpotlight：改写自 DSH Design Studio「magic-card」/ Magic UI Magic Card（MIT）；
 *   指针位置经 rAF 指数逼近，只写 --mc-x / --mc-y / --mc-o，离开只降亮度。
 * bindMagnetic：改写自 DSH Design Studio「magnetic-button」/ Motion Primitives Magnetic（MIT）；
 *   指针靠近元素时元素与内部内容分层跟随，离开后回弹到静止位。
 * 仅由 fine pointer 调用；触摸端不初始化，低动态环境由调用方跳过。
 */
(function () {
  'use strict';

  function isLite() {
    if (window.JidaMotionEnv && typeof window.JidaMotionEnv.isLite === 'function') return window.JidaMotionEnv.isLite();
    return document.documentElement.classList.contains('motion-lite');
  }

  function bindSpotlight(el, options) {
    if (!el || isLite()) return;
    options = options || {};
    var radius = Number(options.radius) || 190;
    var S = { x: -radius, y: -radius, o: 0 };
    var T = { x: -radius, y: -radius, o: 0 };
    var raf = 0;
    var last = 0;

    function paint() {
      el.style.setProperty('--mc-x', S.x.toFixed(1) + 'px');
      el.style.setProperty('--mc-y', S.y.toFixed(1) + 'px');
      el.style.setProperty('--mc-o', S.o.toFixed(3));
    }

    function tick(time) {
      var dt = Math.min(0.05, (time - (last || time)) / 1000) || 0.016;
      last = time;
      var moving = false;
      ['x', 'y', 'o'].forEach(function (key) {
        var rate = key === 'o' ? 7 : 14;
        S[key] += (T[key] - S[key]) * (1 - Math.exp(-dt * rate));
        if (Math.abs(T[key] - S[key]) > (key === 'o' ? 0.002 : 0.2)) moving = true;
        else S[key] = T[key];
      });
      paint();
      raf = moving ? window.requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    }

    function kick() {
      if (isLite()) { Object.assign(S, T); paint(); return; }
      if (!raf) raf = window.requestAnimationFrame(tick);
    }

    function aim(x, y) {
      if (!S.o) { S.x = x; S.y = y; }
      T.x = x; T.y = y; T.o = 1;
      kick();
    }

    function off() { T.o = 0; kick(); }

    function move(event) {
      if (isLite() || event.pointerType === 'touch') return;
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      aim(event.clientX - rect.left, event.clientY - rect.top);
    }

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', move);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerup', function (event) { if (event.pointerType !== 'mouse') off(); });
    paint();
  }

  function bindMagnetic(el, options) {
    if (!el || isLite()) return;
    options = options || {};
    var root = options.root || el;
    var range = Number(options.range) || 96;
    var strength = typeof options.strength === 'number' ? options.strength : 0.24;
    var S = { x: 0, y: 0, n: 0 };
    var T = { x: 0, y: 0, n: 0 };
    var raf = 0;
    var last = 0;

    function paint() {
      el.style.setProperty('--mg-x', S.x.toFixed(2) + 'px');
      el.style.setProperty('--mg-y', S.y.toFixed(2) + 'px');
      el.style.setProperty('--mg-near', S.n.toFixed(3));
    }

    function tick(time) {
      var dt = Math.min(0.05, (time - (last || time)) / 1000) || 0.016;
      last = time;
      var moving = false;
      ['x', 'y', 'n'].forEach(function (key) {
        var rate = key === 'n' ? 9 : 15;
        S[key] += (T[key] - S[key]) * (1 - Math.exp(-dt * rate));
        if (Math.abs(T[key] - S[key]) > (key === 'n' ? 0.002 : 0.12)) moving = true;
        else S[key] = T[key];
      });
      paint();
      raf = moving ? window.requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    }

    function kick() {
      if (isLite()) { Object.assign(S, T); paint(); return; }
      if (!raf) raf = window.requestAnimationFrame(tick);
    }

    function rest() { T.x = 0; T.y = 0; T.n = 0; kick(); }

    root.addEventListener('pointermove', function (event) {
      if (isLite()) return;
      if (event.pointerType === 'touch') { rest(); return; }
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var dx = event.clientX - (rect.left + rect.width / 2);
      var dy = event.clientY - (rect.top + rect.height / 2);
      var dist = Math.hypot(dx, dy);
      var active = dist <= range;
      T.x = active ? dx * strength : 0;
      T.y = active ? dy * strength : 0;
      T.n = Math.max(0, Math.min(1, (range * 1.55 - dist) / (range * 0.65)));
      kick();
    });
    root.addEventListener('pointerleave', rest);
    root.addEventListener('pointercancel', rest);
    root.addEventListener('pointerup', function (event) { if (event.pointerType !== 'mouse') rest(); });
    paint();
  }

  window.JidaMotionKit = {
    bindSpotlight: bindSpotlight,
    bindMagnetic: bindMagnetic
  };
})();
