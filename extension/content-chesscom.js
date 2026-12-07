/* global chrome, browser, RookeryExt */
(function initChessComContent() {
  'use strict';

  var ext = typeof RookeryExt !== 'undefined' ? RookeryExt : null;
  if (!ext) return;

  var WRAPPER_ID = 'rookery-chesscom-cta-wrap';
  var locale = ext.getLocaleStrings();
  var scheduled = false;

  function getRuntimeApi() {
    if (typeof browser !== 'undefined' && browser && browser.runtime) return browser.runtime;
    if (typeof chrome !== 'undefined' && chrome && chrome.runtime) return chrome.runtime;
    return null;
  }

  function detectBoardSide() {
    var board =
      document.querySelector('wc-chess-board') ||
      document.querySelector('chess-board') ||
      document.querySelector('.board');
    if (board && board.classList.contains('flipped')) return 'black';
    return 'white';
  }

  function detectLoggedInUsername() {
    var selectors = [
      '[data-test-element="user-popover-trigger"]',
      '.nav-user-popover .username',
      'a.nav-link-component[href*="/member/"]',
      '.home-user-info a[href*="/member/"]',
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (!el) continue;
      var href = el.getAttribute && el.getAttribute('href');
      if (href && href.indexOf('/member/') !== -1) {
        var part = href.split('/member/')[1].split(/[/?#]/)[0];
        if (part) return part.trim();
      }
      var txt = (el.textContent || '').trim();
      if (txt && txt.length >= 2 && txt.length <= 32 && !/\s/.test(txt)) {
        return txt;
      }
    }
    return '';
  }

  function extractBoardPlayers() {
    var names = [];
    var elos = [];
    var nodes = document.querySelectorAll('.player-component, .player-row-component, .board-layout-player');
    for (var i = 0; i < nodes.length; i++) {
      var nameEl = nodes[i].querySelector(
        '.user-username-component, [data-test-element="user-tagline-username"], a[href*="/member/"]',
      );
      var eloEl = nodes[i].querySelector('.user-tagline-rating, [data-test-element="user-tagline-rating"]');
      var name = nameEl ? (nameEl.textContent || '').trim() : '';
      var eloRaw = eloEl ? (eloEl.textContent || '').replace(/[^\d]/g, '') : '';
      if (name) {
        names.push(name);
        elos.push(eloRaw);
      }
    }

    var flipped = detectBoardSide() === 'black';
    if (names.length >= 2) {
      // Top player is index 0, bottom player is index 1
      return flipped
        ? { white: names[0], whiteElo: elos[0], black: names[1], blackElo: elos[1] }
        : { white: names[1], whiteElo: elos[1], black: names[0], blackElo: elos[0] };
    }
    return { white: 'White', whiteElo: '', black: 'Black', blackElo: '' };
  }

  function readMoveNodeText(el) {
    if (!el) return '';
    var out = '';
    var walk = function (node) {
      if (node.nodeType === 3) {
        out += node.nodeValue || '';
        return;
      }
      if (node.nodeType !== 1) return;
      var fig = node.getAttribute('data-figurine');
      if (fig) {
        out += fig;
        return;
      }
      if (node.classList && node.classList.contains('move-time-component')) {
        return;
      }
      var children = node.childNodes;
      for (var c = 0; c < children.length; c++) {
        walk(children[c]);
      }
    };
    walk(el);
    return out.trim();
  }

  function extractPgnFromDom(players) {
    // 1. If user opened Chess.com's Share PGN textarea, grab it directly
    var pgnTextarea = document.querySelector(
      'textarea.share-menu-tab-pgn-textarea, textarea[name="pgn"]',
    );
    if (pgnTextarea && pgnTextarea.value && pgnTextarea.value.indexOf('1.') !== -1) {
      return pgnTextarea.value.trim();
    }

    // 2. Read move-list nodes in document order
    var selectors = [
      'wc-simple-move-list [data-node]',
      '.move-list [data-node]',
      '.main-line-ply',
      '.move-text-component .node',
      '[data-ply] .node',
      '[data-whole-move-number] .node',
    ];

    var tokens = [];
    for (var s = 0; s < selectors.length; s++) {
      var found = document.querySelectorAll(selectors[s]);
      if (found.length >= 2) {
        for (var i = 0; i < found.length; i++) {
          var txt = readMoveNodeText(found[i]);
          if (txt) tokens.push(txt);
        }
        if (tokens.length >= 2) break;
        tokens = [];
      }
    }

    if (tokens.length < 2) return '';

    return ext.buildPgnFromMoveTokens(tokens, {
      Event: 'Chess.com Game',
      Site: 'Chess.com',
      White: players.white,
      Black: players.black,
      WhiteElo: players.whiteElo,
      BlackElo: players.blackElo,
      Result: '*',
    });
  }

  async function fetchOfficialPgnFromPublicApi(gameInfo, candidateUsers) {
    if (!gameInfo || !gameInfo.gameId) return '';
    var seen = new Set();
    for (var i = 0; i < candidateUsers.length; i++) {
      var user = String(candidateUsers[i] || '').trim().toLowerCase();
      if (!user || user === 'white' || user === 'black' || seen.has(user)) continue;
      seen.add(user);

      try {
        var archRes = await fetch(
          'https://api.chess.com/pub/player/' + encodeURIComponent(user) + '/games/archives',
        );
        if (!archRes.ok) continue;
        var archJson = await archRes.json();
        var archives = Array.isArray(archJson && archJson.archives) ? archJson.archives : [];
        if (archives.length === 0) continue;

        // Check up to 2 most recent monthly archives
        var toCheck = archives.slice(-2).reverse();
        for (var a = 0; a < toCheck.length; a++) {
          var mRes = await fetch(toCheck[a]);
          if (!mRes.ok) continue;
          var mJson = await mRes.json();
          var games = Array.isArray(mJson && mJson.games) ? mJson.games : [];
          for (var g = games.length - 1; g >= 0; g--) {
            var item = games[g];
            if (
              item &&
              typeof item.url === 'string' &&
              item.url.indexOf('/' + gameInfo.gameId) !== -1 &&
              typeof item.pgn === 'string' &&
              item.pgn.trim().length > 10
            ) {
              return item.pgn.trim();
            }
          }
        }
      } catch (_err) {
        // Silent fallback to DOM extraction
      }
    }
    return '';
  }

  async function extractCurrentGamePayload() {
    var gameInfo = ext.extractChessComGameInfo(window.location.href);
    var players = extractBoardPlayers();
    var loggedUser = detectLoggedInUsername();
    var side = detectBoardSide();

    // Instant DOM extraction first (works immediately even on ongoing/just-ended games)
    var domPgn = extractPgnFromDom(players);

    // Prefer official full PGN from Chess.com public API when available (has ECO, Result, exact Elo)
    var apiPgn = '';
    if (gameInfo) {
      apiPgn = await fetchOfficialPgnFromPublicApi(gameInfo, [loggedUser, players.white, players.black]);
    }

    var finalPgn = apiPgn || domPgn;
    if (!finalPgn) {
      return { ok: false, error: locale.errNoMoves };
    }

    return {
      ok: true,
      pgn: finalPgn,
      source: 'chesscom',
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
      '.game-review-buttons-component',
      '.game-over-modal-buttons',
      '.game-over-buttons-component',
      '.sidebar-tab-content-component',
      '.game-controls-controller-component',
      '.board-layout-sidebar .sidebar-view-content',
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
    var gameInfo = ext.extractChessComGameInfo(window.location.href);
    var existing = document.getElementById(WRAPPER_ID);

    if (!gameInfo) {
      if (existing) existing.remove();
      return;
    }

    var mountTarget = findInlineMountContainer();
    if (mountTarget) {
      if (existing && existing.parentNode === mountTarget) return;
      if (existing) existing.remove();
      var inlineWrap = createCtaWrapper(false);
      mountTarget.insertBefore(inlineWrap, mountTarget.firstChild);
      return;
    }

    // Clean floating pill fallback if Chess.com sidebar container isn't rendered yet
    if (!existing) {
      document.body.appendChild(createCtaWrapper(true));
    }
  }

  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(syncInjectedButton, 350);
  }

  // Listen to popup requests ("Review current game")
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

  // Handle Chess.com SPA navigations + dynamic DOM renders
  var observer = new MutationObserver(scheduleSync);
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  window.addEventListener('popstate', scheduleSync);
  setInterval(syncInjectedButton, 2500);
  syncInjectedButton();
})();
