/* global chrome, browser, RookeryExt */
(function initLichessContent() {
  'use strict';

  var ext = typeof RookeryExt !== 'undefined' ? RookeryExt : null;
  if (!ext) return;

  var WRAPPER_ID = 'rookery-lichess-cta-wrap';
  var locale = ext.getLocaleStrings();
  var scheduled = false;

  function getRuntimeApi() {
    if (typeof browser !== 'undefined' && browser && browser.runtime) return browser.runtime;
    if (typeof chrome !== 'undefined' && chrome && chrome.runtime) return chrome.runtime;
    return null;
  }

  function detectLoggedInUsername() {
    var tag = document.getElementById('user_tag');
    if (tag && tag.textContent) {
      return tag.textContent.trim();
    }
    return '';
  }

  function detectBoardSide(urlSide) {
    if (urlSide === 'white' || urlSide === 'black') return urlSide;
    if (document.querySelector('.cg-wrap.orientation-black')) return 'black';
    return 'white';
  }

  function extractPgnFromDom() {
    var pgnTextarea = document.querySelector('.pgn textarea, textarea.copyable');
    if (pgnTextarea && pgnTextarea.value && pgnTextarea.value.indexOf('1.') !== -1) {
      return pgnTextarea.value.trim();
    }

    var moveNodes = document.querySelectorAll('l4x kwdb, rm6 kwdb, .tview2 move san, .moves kwdb');
    var tokens = [];
    for (var i = 0; i < moveNodes.length; i++) {
      var txt = (moveNodes[i].textContent || '').trim();
      if (txt) tokens.push(txt);
    }
    if (tokens.length < 2) return '';

    var whiteEl = document.querySelector('.game__meta__players .player.white a.user-link, .ruser-bottom a.user-link');
    var blackEl = document.querySelector('.game__meta__players .player.black a.user-link, .ruser-top a.user-link');

    return ext.buildPgnFromMoveTokens(tokens, {
      Event: 'Lichess Game',
      Site: 'https://lichess.org',
      White: whiteEl ? (whiteEl.textContent || '').trim() : 'White',
      Black: blackEl ? (blackEl.textContent || '').trim() : 'Black',
      Result: '*',
    });
  }

  async function fetchOfficialLichessPgn(gameId) {
    if (!gameId) return '';
    try {
      var url =
        'https://lichess.org/game/export/' +
        encodeURIComponent(gameId) +
        '?clocks=false&evals=false&opening=true';
      var res = await fetch(url, {
        headers: { Accept: 'application/x-chess-pgn' },
      });
      if (!res.ok) return '';
      var text = (await res.text()).trim();
      if (text.indexOf('1.') !== -1) return text;
    } catch (_err) {
      // Fallback to DOM
    }
    return '';
  }

  async function extractCurrentGamePayload() {
    var gameInfo = ext.extractLichessGameInfo(window.location.href);
    var loggedUser = detectLoggedInUsername();
    var side = detectBoardSide(gameInfo ? gameInfo.side : null);

    var pgn = '';
    if (gameInfo && gameInfo.gameId) {
      pgn = await fetchOfficialLichessPgn(gameInfo.gameId);
    }
    if (!pgn) {
      pgn = extractPgnFromDom();
    }
    if (!pgn) {
      return { ok: false, error: locale.errNoMoves };
    }

    return {
      ok: true,
      pgn: pgn,
      source: 'lichess',
      username: loggedUser,
      side: side,
    };
  }

  async function handleButtonClick(btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    var labelEl = btn.querySelector('.rookery-ext-label');
    if (labelEl) labelEl.textContent = locale.btnLoading;

    try {
      var res = await extractCurrentGamePayload();
      if (!res.ok) {
        ext.showToast(res.error || locale.errNoMoves);
        return;
      }
      var baseUrl = await ext.getStoredBaseUrl();
      var reviewUrl = ext.buildRookeryReviewUrl({
        baseUrl: baseUrl,
        pgn: res.pgn,
        source: res.source,
        username: res.username,
        side: res.side,
      });
      window.open(reviewUrl, '_blank', 'noopener,noreferrer');
    } catch (_err) {
      ext.showToast(locale.errFetch);
    } finally {
      btn.disabled = false;
      if (labelEl) labelEl.textContent = locale.btnLabel;
    }
  }

  function findInlineMountContainer() {
    var selectors = [
      '.analyse__tools',
      '.rcontrols',
      '.game__meta',
      '.round__underboard',
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function createCtaWrapper(floating) {
    var wrap = document.createElement('div');
    wrap.id = WRAPPER_ID;
    wrap.className = floating ? 'rookery-ext-wrap rookery-ext-wrap--floating' : 'rookery-ext-wrap';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rookery-ext-btn';
    btn.innerHTML =
      ext.createRookSvgMarkup() +
      '<span class="rookery-ext-label">' +
      locale.btnLabel +
      '</span>';
    btn.addEventListener('click', function () {
      void handleButtonClick(btn);
    });

    wrap.appendChild(btn);
    return wrap;
  }

  function syncInjectedButton() {
    scheduled = false;
    var gameInfo = ext.extractLichessGameInfo(window.location.href);
    var existing = document.getElementById(WRAPPER_ID);

    if (!gameInfo) {
      if (existing) existing.remove();
      return;
    }

    var mountTarget = findInlineMountContainer();
    if (mountTarget) {
      if (existing && existing.parentNode === mountTarget) return;
      if (existing) existing.remove();
      mountTarget.appendChild(createCtaWrapper(false));
      return;
    }

    if (!existing) {
      document.body.appendChild(createCtaWrapper(true));
    }
  }

  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(syncInjectedButton, 350);
  }

  var runtime = getRuntimeApi();
  if (runtime && runtime.onMessage) {
    runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
      if (!msg || msg.type !== 'ROOKERY_EXTRACT_GAME') return false;
      extractCurrentGamePayload().then(sendResponse, function () {
        sendResponse({ ok: false, error: locale.errFetch });
      });
      return true;
    });
  }

  var observer = new MutationObserver(scheduleSync);
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  window.addEventListener('popstate', scheduleSync);
  setInterval(syncInjectedButton, 2500);
  syncInjectedButton();
})();
