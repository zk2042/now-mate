/* 即搭 · 底部导航交互（首页 / 快匹配 / 活动发现共用）
 * 对应 DSH Design Studio「tabbar-bounce」：仅保留选中项图标弹跳（最大跳起 5px）；
 * 页面载入时当前 active 项弹一次，点击当前项再弹一次；不加胶囊/浅色背景、无水波、无按压缩放。
 * 链接保持默认直接导航；低动态 / motion-lite 下不播放弹跳，保留静态选中色。
 */
(function () {
  'use strict';

  var nav = document.querySelector('.jida-nav');
  if (!nav) return;

  function isLite() {
    if (window.JidaMotionEnv && typeof window.JidaMotionEnv.isLite === 'function') return window.JidaMotionEnv.isLite();
    return document.documentElement.classList.contains('motion-lite');
  }

  var tabs = Array.prototype.slice.call(nav.querySelectorAll(':scope > .tab'));
  if (!tabs.length) return;

  if (!isLite()) {
    nav.classList.add('is-settling');
    window.setTimeout(function () { nav.classList.remove('is-settling'); }, 820);
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      if (isLite() || !tab.classList.contains('active')) return;
      // 当前项再次点击：图标重新弹一次；非当前项保持原生导航/提示，无额外局部特效
      tab.classList.remove('is-hopping');
      void tab.offsetWidth;
      tab.classList.add('is-hopping');
      window.setTimeout(function () { tab.classList.remove('is-hopping'); }, 690);
    });
  });
})();
