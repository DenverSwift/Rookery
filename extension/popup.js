/* global chrome, browser, RookeryExt */
(function initRookeryPopup() {
  'use strict';

  var ext = typeof RookeryExt !== 'undefined' ? RookeryExt : null;
  if (!ext) return;

  var api = typeof browser !== 'undefined' && browser && browser.tabs ? browser : chrome;
  var locale = ext.getLocaleStrings();

  var subtitleEl = document.getElementById('subtitle');
  var btnCurrent = document.getElementById('btn-current-game');
  var btnCurrentLabel = document.getElementById('btn-current-label');
  var tabHintEl = document.getElementById('tab-hint');
  var pasteLabelEl = document.getElementById('paste-label');
  var pgnInput = document.getElementById('pgn-input');
  var btnAnalyzePgn = document.getElementById('btn-analyze-pgn');
  var targetLabelEl = document.getElementById('target-label');
  var btnProd = document.getElementById('btn-env-prod');
  var btnLocal = document.getElementById('btn-env-local');
  var statusMsgEl = document.getElementById('status-msg');
  var openHubLink = document.getElementById('open-hub-link');

  // Apply localized copy
  subtitleEl.textContent = locale.popupSubtitle;
  btnCurrentLabel.textContent = locale.popupCurrentGame;
  pasteLabelEl.textContent = locale.popupPasteLabel;
  pgnInput.placeholder = locale.popupPastePlaceholder;
  btnAnalyzePgn.textContent = locale.popupAnalyzePgn;
  targetLabelEl.textContent = locale.popupTargetLabel;
  btnProd.textContent = locale.popupProd;
  btnLocal.textContent = locale.popupLocal;
  openHubLink.textContent = locale.popupOpenHub;

  var currentBaseUrl = ext.DEFAULT_ROOKERY_URL;
  var activeTabId = null;
  var activeSite = null;

  function showError(msg) {
    if (!msg) {
      statusMsgEl.classList.add('hidden');
      statusMsgEl.textContent = '';
      return;
    }
    statusMsgEl.textContent = msg;
    statusMsgEl.classList.remove('hidden');
  }

  function applyBaseUrlUi(url) {
    currentBaseUrl = ext.normalizeBaseUrl(url);
    var isLocal = currentBaseUrl.indexOf('localhost') !== -1 || currentBaseUrl.indexOf('127.0.0.1') !== -1;
    btnProd.classList.toggle('active', !isLocal);
    btnLocal.classList.toggle('active', isLocal);
    openHubLink.href = currentBaseUrl + '/review';
  }

  function openTab(url) {
    if (api && api.tabs && api.tabs.create) {
      api.tabs.create({ url: url });
      window.close();
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function queryActiveTab() {
    if (!api || !api.tabs || !api.tabs.query) return Promise.resolve(null);
    return new Promise(function (resolve) {
      try {
        var res = api.tabs.query({ active: true, currentWindow: true }, function (tabs) {
          resolve(Array.isArray(tabs) && tabs[0] ? tabs[0] : null);
        });
        if (res && typeof res.then === 'function') {
          res.then(
            function (tabs) {
              resolve(Array.isArray(tabs) && tabs[0] ? tabs[0] : null);
            },
            function () {
              resolve(null);
            },
          );
        }
      } catch (_err) {
        resolve(null);
      }
    });
  }

  function sendExtractMessage(tabId) {
    return new Promise(function (resolve) {
      try {
        var res = api.tabs.sendMessage(tabId, { type: 'ROOKERY_EXTRACT_GAME' }, function (reply) {
          if (chrome && chrome.runtime && chrome.runtime.lastError) {
            resolve({ ok: false, error: locale.errNoMoves });
            return;
          }
          resolve(reply || { ok: false, error: locale.errNoMoves });
        });
        if (res && typeof res.then === 'function') {
          res.then(
            function (reply) {
              resolve(reply || { ok: false, error: locale.errNoMoves });
            },
            function () {
              resolve({ ok: false, error: locale.errNoMoves });
            },
          );
        }
      } catch (_err) {
        resolve({ ok: false, error: locale.errFetch });
      }
    });
  }

  // Initialize persisted destination URL & active tab state
  ext.getStoredBaseUrl().then(applyBaseUrlUi);

  queryActiveTab().then(function (tab) {
    var url = tab && tab.url ? tab.url : '';
    var isChessCom = Boolean(ext.extractChessComGameInfo(url));
    var isLichess = Boolean(ext.extractLichessGameInfo(url));

    if (tab && (isChessCom || isLichess)) {
      activeTabId = tab.id;
      activeSite = isChessCom ? 'Chess.com' : 'Lichess';
      btnCurrent.disabled = false;
      tabHintEl.textContent = activeSite + ' ✓';
      tabHintEl.classList.remove('hidden');
    } else {
      btnCurrent.disabled = true;
      tabHintEl.textContent = locale.popupNotGameTab;
      tabHintEl.classList.remove('hidden');
    }
  });

  btnCurrent.addEventListener('click', function () {
    if (activeTabId === null) return;
    showError('');
    btnCurrent.disabled = true;
    btnCurrentLabel.textContent = locale.btnLoading;

    sendExtractMessage(activeTabId).then(function (res) {
      btnCurrent.disabled = false;
      btnCurrentLabel.textContent = locale.popupCurrentGame;

      if (!res || !res.ok || !res.pgn) {
        showError((res && res.error) || locale.errNoMoves);
        return;
      }

      var targetUrl = ext.buildRookeryReviewUrl({
        baseUrl: currentBaseUrl,
        pgn: res.pgn,
        source: res.source || 'pgn',
        username: res.username || '',
        side: res.side || '',
      });
      openTab(targetUrl);
    });
  });

  pgnInput.addEventListener('input', function () {
    btnAnalyzePgn.disabled = pgnInput.value.trim().length < 4;
    showError('');
  });

  btnAnalyzePgn.addEventListener('click', function () {
    var raw = pgnInput.value.trim();
    if (!raw) return;
    var targetUrl = ext.buildRookeryReviewUrl({
      baseUrl: currentBaseUrl,
      pgn: raw,
      source: 'pgn',
    });
    openTab(targetUrl);
  });

  btnProd.addEventListener('click', function () {
    ext.setStoredBaseUrl(ext.DEFAULT_ROOKERY_URL).then(applyBaseUrlUi);
  });

  btnLocal.addEventListener('click', function () {
    ext.setStoredBaseUrl(ext.LOCAL_ROOKERY_URL).then(applyBaseUrlUi);
  });
})();
