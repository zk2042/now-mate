/* 即搭 · 可复用页内分享面板（发现页 / 活动详情页 / 快匹配页）
 * 使用约定：
 *   <link rel="stylesheet" href="./css/jida-share.css"> + <script defer src="./js/jida-share.js"></script>
 *   页面包含 #shareSheet（.jida-share-sheet）结构；调用 JidaShare.open({ title, meta, url, fallbackSelector })。
 * 不调用 navigator.share()：部分 Windows / 嵌入式 Chrome 会在系统分享调用时直接杀掉渲染进程
 * （RESULT_CODE_KILLED_BAD_MESSAGE），JS try/catch 无法捕获，因此这里改用页内展示 + 安全复制。
 */
(function () {
  'use strict';

  const sheet = document.getElementById('shareSheet');
  if (!sheet) return;
  const headingEl = document.getElementById('shareTitle');
  const subtitleEl = document.getElementById('shareSubtitle');
  const titleEl = document.getElementById('shareActivityTitle');
  const metaEl = document.getElementById('shareActivityMeta');
  const linkEl = document.getElementById('shareLinkInput');
  const hintEl = document.getElementById('shareHint');
  const copyBtn = document.getElementById('shareCopy');
  let returnFocus = null;
  let fallbackSelector = '';

  function syncScrollLock() {
    document.documentElement.classList.toggle('sheet-open', Boolean(document.querySelector('dialog[open]')));
  }

  function restoreFocus() {
    const previous = returnFocus;
    returnFocus = null;
    const fallback = fallbackSelector ? document.querySelector(fallbackSelector) : null;
    fallbackSelector = '';
    window.setTimeout(() => {
      if (previous && previous.isConnected && previous.getClientRects().length) previous.focus({ preventScroll: true });
      else if (fallback && fallback.isConnected) fallback.focus({ preventScroll: true });
    }, 0);
  }

  async function copyLink() {
    if (!linkEl || !linkEl.value) return;
    const url = linkEl.value;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch (error) { /* 走手动选中复制兜底 */ }
    if (!copied) {
      try {
        linkEl.focus({ preventScroll: true });
        linkEl.select();
        linkEl.setSelectionRange(0, url.length);
        copied = document.execCommand('copy');
      } catch (error) { copied = false; }
    }
    if (copied) {
      copyBtn.textContent = '已复制';
      copyBtn.classList.add('is-copied');
      hintEl.textContent = '链接已复制，可以粘贴分享给搭子了。';
      if (typeof window.JidaToast === 'function') window.JidaToast('链接已复制，可以分享给搭子啦');
      else if (window.showToast) window.showToast('链接已复制，可以分享给搭子啦');
    } else {
      linkEl.focus({ preventScroll: true });
      linkEl.select();
      hintEl.textContent = '自动复制没有成功，请长按或选中链接手动复制。';
    }
  }

  function close() {
    if (!sheet.open) return;
    if (typeof sheet.close === 'function') sheet.close();
    else sheet.removeAttribute('open');
    syncScrollLock();
  }

  function open(payload = {}) {
    returnFocus = payload.returnFocus || (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    fallbackSelector = payload.fallbackSelector || '';
    if (headingEl) headingEl.textContent = payload.heading || '分享活动';
    if (subtitleEl) subtitleEl.textContent = payload.subtitle || '把这场活动发给想一起去的搭子';
    titleEl.textContent = payload.title || '';
    metaEl.textContent = payload.meta || '';
    linkEl.value = payload.url || '';
    hintEl.textContent = payload.hint || '复制后发送给同学即可。';
    copyBtn.textContent = '复制链接';
    copyBtn.classList.remove('is-copied');
    if (typeof sheet.showModal === 'function') {
      if (!sheet.open) sheet.showModal();
    } else {
      sheet.setAttribute('open', '');
    }
    syncScrollLock();
    window.setTimeout(() => { if (copyBtn) copyBtn.focus({ preventScroll: true }); }, 30);
  }

  sheet.addEventListener('click', event => {
    if (event.target === sheet || event.target.closest('#shareClose') || event.target.closest('#shareDone')) {
      close();
      return;
    }
    if (event.target.closest('#shareCopy')) copyLink();
  });
  sheet.addEventListener('close', () => {
    syncScrollLock();
    restoreFocus();
  });
  sheet.addEventListener('cancel', () => { window.setTimeout(syncScrollLock, 0); });
  if (linkEl) linkEl.addEventListener('focus', () => linkEl.select());

  window.JidaShare = { open, close, copy: copyLink };
})();
