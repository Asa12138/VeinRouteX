// Bundled only into the offline Xiaohongshu build. The account is configured in 创服.
(function () {
  'use strict';
  var prompted = false;
  var avatar = '<img src="./asa.jpg" alt="" width="40" height="40">';
  var name = 'Asa的AI Lab';
  var heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C8 17 2 13 2 7.8A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 10 1.8C22 13 16 17 12 21Z"/></svg>';

  // A missing key can reject on some hosts. A failed read alone is not a first visit.
  async function isNew(tool, key) {
    try {
      var result = await tool.getStorage({key: key});
      if (result && result.data != null && result.data !== '') return false;
      if (result && result.data === null && !result.errCode) return true;
    } catch (error) { /* Check the key list below. */ }
    if (!tool.getStorageInfo) return false;
    var info = await tool.getStorageInfo();
    return !info.errCode && Array.isArray(info.keys) && info.keys.indexOf(key) < 0;
  }

  window.mountCreator = function (top, bottom, options) {
    var tool = window.xhs && window.xhs.miniTool;
    var key = options.key;
    var sheet = document.createElement('dialog');
    sheet.className = 'asa-sheet';
    sheet.setAttribute('aria-labelledby', 'asa-title');
    sheet.setAttribute('aria-modal', 'true');
    sheet.innerHTML =
      '<section tabindex="-1"><button class="asa-close" aria-label="关闭">×</button>' +
      '<div class="asa-bio">' + avatar + '<div><strong>' + name + '</strong><small>科普小游戏作者</small></div></div>' +
      '<h2 id="asa-title">关注我，一起玩转人体</h2>' +
      '<p>点右上角的 <b>···</b>，再点我昵称旁的 <em>关注</em>。</p>' +
      '<div class="asa-actions"><button class="asa-share" hidden>分享游戏</button>' +
      '<button class="asa-done">继续游戏</button></div></section>';
    document.body.appendChild(sheet);
    var chip = document.createElement('button');
    chip.className = 'asa-chip';
    chip.innerHTML = avatar + '<span>关注作者</span>';
    chip.setAttribute('aria-haspopup', 'dialog');
    top.appendChild(chip);
    var bar = document.createElement('div');
    bar.className = 'asa-bar';
    bar.innerHTML = '<button class="asa-bio" aria-haspopup="dialog">' + avatar +
      '<span><strong>' + name + '</strong><small>科普小游戏作者</small></span></button>' +
      '<button class="asa-tip" hidden>' + heart + '赞赏</button>' +
      '<button class="asa-follow" aria-haspopup="dialog">＋ 关注</button>';
    bottom.appendChild(bar);
    var tip = bar.querySelector('.asa-tip');
    var share = sheet.querySelector('.asa-share');
    var message = document.createElement('div');
    message.className = 'asa-message';
    message.setAttribute('role', 'status');
    bar.appendChild(message);
    var timer, active = true, touched = false, client = 0, recorded = false;
    function cancelAuto() { touched = true; }
    document.addEventListener('pointerdown', cancelAuto, true);
    document.addEventListener('keydown', cancelAuto, true);
    function stopListening() {
      document.removeEventListener('pointerdown', cancelAuto, true);
      document.removeEventListener('keydown', cancelAuto, true);
    }
    function close() {
      if (sheet.close) sheet.close();
      else sheet.removeAttribute('open');
    }
    function open() {
      if (!active || sheet.hasAttribute('open')) return;
      if (sheet.showModal) sheet.showModal();
      else sheet.setAttribute('open', '');
      sheet.querySelector('section').focus();
      prompted = true;
      stopListening();
      if (!recorded && client >= 9460 && tool && tool.setStorage) {
        recorded = true;
        Promise.resolve().then(function () { return tool.setStorage({key: key, data: '1'}); }).catch(function () { recorded = false; });
      }
    }
    chip.onclick = bar.querySelector('.asa-bio').onclick = bar.querySelector('.asa-follow').onclick = open;
    sheet.querySelector('.asa-close').onclick = sheet.querySelector('.asa-done').onclick = close;
    sheet.onclick = function (event) { if (event.target === sheet) close(); };
    sheet.onkeydown = function (event) { event.stopPropagation(); };
    function notify(text) {
      clearTimeout(timer);
      message.textContent = text;
      timer = setTimeout(function () { message.textContent = ''; }, 3000);
    }
    async function action(button, invoke, failure) {
      if (button.disabled) return;
      button.disabled = true;
      var timeout;
      try {
        await Promise.race([invoke(), new Promise(function (_, reject) { timeout = setTimeout(reject, 120000); })]);
      } catch (err) {
        if (active) notify(err && err.errCode === 15503 && button === share ? '今日分享次数已用完' : failure);
      } finally {
        clearTimeout(timeout);
        button.disabled = false;
      }
    }
    tip.onclick = function () {
      action(tip, function () { return tool.rewardAuthor(); }, '暂时无法打开赞赏，请稍后再试');
    };
    share.onclick = function () {
      close();
      action(share, function () { return tool.share({type: 'card'}); }, '请在小红书全屏打开后分享');
    };
    async function init() {
      client = await options.version;
      if (!active || !tool) return;
      tip.hidden = !(options.rewardEnabled && client >= 9533 && typeof tool.rewardAuthor === 'function');
      share.hidden = !(client >= 9530 && typeof tool.share === 'function');
      if (prompted || client < 9460 || !tool.getStorage || !tool.setStorage) return;
      if (await isNew(tool, key) && !prompted && active && !touched && !document.hidden &&
          chip.offsetWidth && options.atHome()) open();
    }
    init().then(stopListening, stopListening);
    return function () {
      active = false;
      stopListening();
      clearTimeout(timer);
      sheet.remove();
      chip.remove();
      bar.remove();
    };
  };
}());
