/* 即搭 · 动效环境探测（首页 / 快匹配 / 活动发现共用）
 * 尽早给 <html> 加上 motion-lite，CSS 可以首帧就关闭位移、错峰与旋转；
 * 降低动态 / 省流量 / 2G·3G / 低核数·低内存设备保持功能与静态选中态不变。
 */
(function () {
  'use strict';

  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var connection = navigator.connection || {};
  var lowEnd = Boolean(connection.saveData)
    || /(^|-)2g$|(^|-)3g$/i.test(String(connection.effectiveType || ''))
    || (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2)
    || (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2);

  function sync() {
    document.documentElement.classList.toggle('motion-lite', Boolean(reduce.matches || lowEnd));
  }

  sync();
  if (reduce.addEventListener) reduce.addEventListener('change', sync);
  else if (reduce.addListener) reduce.addListener(sync);

  window.JidaMotionEnv = {
    reduced: function () { return Boolean(reduce.matches); },
    lowEnd: lowEnd,
    isLite: function () { return document.documentElement.classList.contains('motion-lite'); }
  };
})();
