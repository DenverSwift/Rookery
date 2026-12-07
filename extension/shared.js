/* global chrome, browser */
(function initRookeryShared(root) {
  'use strict';

  var DEFAULT_ROOKERY_URL = 'https://denverswift.github.io/Rookery';
  var LOCAL_ROOKERY_URL = 'http://localhost:5173';
  var STORAGE_KEY_BASE_URL = 'rookeryBaseUrl';

  var FIGURINE_MAP = {
    '♔': 'K',
    '♕': 'Q',
    '♖': 'R',
    '♗': 'B',
    '♘': 'N',
    '♙': '',
    '♚': 'K',
    '♛': 'Q',
    '♜': 'R',
    '♝': 'B',
    '♞': 'N',
    '♟': '',
  };

  var LICHESS_RESERVED_PATHS = new Set([
    'training',
    'tv',
    'study',
    'inbox',
    'tournament',
    'swiss',
    'broadcast',
    'editor',
    'analysis',
    'paste',
    'import',
    'player',
    'team',
    'forum',
    'login',
    'signup',
    'account',
    'preferences',
    'learn',
    'practice',
    'coordinate',
    'streak',
    'storm',
    'racer',
    'video',
    'streamer',
    'blog',
    'faq',
    'about',
    'contact',
    'patron',
    'donate',
    'mobile',
    'features',
    'api',
    'oauth',
    'timeline',
    'games',
    'lobby',
    'setup',
    'insights',
    'coach',
    'class',
    'simul',
  ]);

  function getExtApi() {
    if (typeof browser !== 'undefined' && browser && browser.storage) return browser;
    if (typeof chrome !== 'undefined' && chrome && chrome.storage) return chrome;
    return null;
  }

  function normalizeBaseUrl(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) return DEFAULT_ROOKERY_URL;
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return DEFAULT_ROOKERY_URL;
      }
      return (parsed.origin + parsed.pathname).replace(/\/+$/, '');
    } catch (_err) {
      return DEFAULT_ROOKERY_URL;
    }
  }

  /**
   * UTF-8 safe base64url encoder matching src/engine/gameReviewEngine.ts:decodePgnFromUrl.
   */
  function encodePgnBase64Url(pgn) {
    var text = String(pgn || '').trim();
    if (!text) return '';
    var bytes = new TextEncoder().encode(text);
    var binary = '';
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    var b64 = btoa(binary);
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  /**
   * Build the Rookery /review URL carrying PGN safely in the URL hash (#pgn=...)
   * so long games never exceed HTTP query length limits on static hosts.
   */
  function buildRookeryReviewUrl(opts) {
    var base = normalizeBaseUrl(opts && opts.baseUrl);
    var pgn = opts && opts.pgn ? String(opts.pgn).trim() : '';
    var source = opts && opts.source ? String(opts.source) : 'pgn';
    var username = opts && opts.username ? String(opts.username).trim() : '';
    var side = opts && (opts.side === 'white' || opts.side === 'black') ? opts.side : '';

    var params = new URLSearchParams();
    if (source === 'chesscom' || source === 'lichess') {
      params.set('source', source);
    }
    if (username) {
      params.set('user', username);
    }
    if (side) {
      params.set('side', side);
    }

    var query = params.toString();
    var hash = pgn ? '#pgn=' + encodePgnBase64Url(pgn) : '';
    return base + '/review' + (query ? '?' + query : '') + hash;
  }

  /**
   * Parse Chess.com game URLs:
   * - /game/live/123456789
   * - /game/daily/123456789
   * - /analysis/game/live/123456789/review
   * - /live/game/123456789
   * - /daily/game/123456789
   * - /game/123456789
   */
  function extractChessComGameInfo(urlString) {
    try {
      var url = new URL(urlString);
      if (!/(^|\.)chess\.com$/i.test(url.hostname)) return null;
      var path = url.pathname;

      var matchTyped = path.match(/\/(?:analysis\/)?game\/(live|daily)\/(\d+)/i);
      if (matchTyped) {
        return {
          gameType: matchTyped[1].toLowerCase(),
          gameId: matchTyped[2],
        };
      }

      var matchLegacy = path.match(/\/(live|daily)\/game\/(\d+)/i);
      if (matchLegacy) {
        return {
          gameType: matchLegacy[1].toLowerCase(),
          gameId: matchLegacy[2],
        };
      }

      var matchGeneric = path.match(/\/game\/(\d+)/i);
      if (matchGeneric) {
        return {
          gameType: 'live',
          gameId: matchGeneric[1],
        };
      }

      return null;
    } catch (_err) {
      return null;
    }
  }

  /**
   * Parse Lichess game URLs:
   * - https://lichess.org/AbCdEf12
   * - https://lichess.org/AbCdEf12/black#44
   * - https://lichess.org/AbCdEf12xxxx (12-char player URL -> canonical 8-char ID)
   * - https://lichess.org/analysis/pgn/... -> null (handled via DOM if needed)
   */
  function extractLichessGameInfo(urlString) {
    try {
      var url = new URL(urlString);
      if (!/(^|\.)lichess\.org$/i.test(url.hostname)) return null;

      var segments = url.pathname.split('/').filter(Boolean);
      if (segments.length === 0) return null;

      var first = segments[0];
      if (LICHESS_RESERVED_PATHS.has(first.toLowerCase())) {
        return null;
      }

      if (!/^[a-zA-Z0-9]{8}([a-zA-Z0-9]{4})?$/.test(first)) {
        return null;
      }

      var side = null;
      if (segments[1] === 'white' || segments[1] === 'black') {
        side = segments[1];
      }

      return {
        gameId: first.slice(0, 8),
        side: side,
      };
    } catch (_err) {
      return null;
    }
  }

  function sanitizeSanToken(raw) {
    if (!raw) return '';
    var cleaned = String(raw).trim();
    cleaned = cleaned.replace(/[♔♕♖♗♘♙♚♛♜♝♞♟]/g, function (ch) {
      return FIGURINE_MAP[ch] !== undefined ? FIGURINE_MAP[ch] : '';
    });
    cleaned = cleaned.replace(/^\d+\.+\s*/, '');
    cleaned = cleaned.replace(/[!?]+$/, '');
    cleaned = cleaned.replace(/\s+/g, '');

    if (
      !cleaned ||
      cleaned === '1-0' ||
      cleaned === '0-1' ||
      cleaned === '1/2-1/2' ||
      cleaned === '*'
    ) {
      return '';
    }

    if (!/^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/.test(cleaned)) {
      return '';
    }

    return cleaned;
  }

  /**
   * Build a clean, valid PGN string from a list of raw SAN move tokens + optional metadata headers.
   */
  function buildPgnFromMoveTokens(rawMoves, headers) {
    var sanList = [];
    for (var i = 0; i < (rawMoves || []).length; i++) {
      var san = sanitizeSanToken(rawMoves[i]);
      if (san) sanList.push(san);
    }
    if (sanList.length < 2) return '';

    var h = headers || {};
    var safe = function (val, fallback) {
      var s = String(val || fallback || '').replace(/[\r\n"]+/g, ' ').trim();
      return s || fallback;
    };

    var result = safe(h.Result, '*');
    var headerLines = [
      '[Event "' + safe(h.Event, 'Online Game') + '"]',
      '[Site "' + safe(h.Site, 'Online') + '"]',
      '[White "' + safe(h.White, 'White') + '"]',
      '[Black "' + safe(h.Black, 'Black') + '"]',
      '[Result "' + result + '"]',
    ];
    if (h.WhiteElo) headerLines.push('[WhiteElo "' + safe(h.WhiteElo, '') + '"]');
    if (h.BlackElo) headerLines.push('[BlackElo "' + safe(h.BlackElo, '') + '"]');

    var parts = [];
    for (var p = 0; p < sanList.length; p++) {
      if (p % 2 === 0) {
        parts.push(Math.floor(p / 2) + 1 + '. ' + sanList[p]);
      } else {
        parts.push(sanList[p]);
      }
    }
    if (result !== '*') {
      parts.push(result);
    }

    return headerLines.join('\n') + '\n\n' + parts.join(' ');
  }

  function getLocaleStrings(navLang) {
    var code = String(navLang || (typeof navigator !== 'undefined' ? navigator.language : 'en') || 'en')
      .toLowerCase();
    if (code.indexOf('uk') === 0) {
      return {
        lang: 'uk',
        btnLabel: 'Розібрати в Rookery',
        btnLoading: 'Завантажую PGN...',
        errNoMoves: 'Не знайдено ходів партії. Зачекай завершення або відкрий список ходів.',
        errFetch: 'Не вдалося завантажити PGN цієї партії.',
        popupSubtitle: 'Безкоштовний розбір зі Stockfish 19',
        popupCurrentGame: 'Розібрати поточну партію',
        popupNotGameTab: 'Відкрий партію на Chess.com або Lichess',
        popupPasteLabel: 'Або встав PGN вручну',
        popupPastePlaceholder: '1. e4 e5 2. Nf3 Nc6...',
        popupAnalyzePgn: 'Розібрати PGN у Rookery',
        popupTargetLabel: 'Куди відкривати Rookery',
        popupProd: 'Сайт (Production)',
        popupLocal: 'Localhost (5173)',
        popupOpenHub: 'Відкрити Rookery →',
      };
    }
    if (code.indexOf('ru') === 0) {
      return {
        lang: 'ru',
        btnLabel: 'Разобрать в Rookery',
        btnLoading: 'Загружаю PGN...',
        errNoMoves: 'Ходы партии не найдены. Открой партию со списком ходов и попробуй снова.',
        errFetch: 'Не удалось получить PGN этой партии.',
        popupSubtitle: 'Бесплатный разбор со Stockfish 19',
        popupCurrentGame: 'Разобрать текущую партию',
        popupNotGameTab: 'Открой партию на Chess.com или Lichess',
        popupPasteLabel: 'Или вставь PGN вручную',
        popupPastePlaceholder: '1. e4 e5 2. Nf3 Nc6...',
        popupAnalyzePgn: 'Разобрать PGN в Rookery',
        popupTargetLabel: 'Куда открывать Rookery',
        popupProd: 'Сайт (Production)',
        popupLocal: 'Localhost (5173)',
        popupOpenHub: 'Открыть Rookery →',
      };
    }
    return {
      lang: 'en',
      btnLabel: 'Review in Rookery',
      btnLoading: 'Loading PGN...',
      errNoMoves: 'Could not find moves for this game. Open the move list and try again.',
      errFetch: 'Failed to load PGN for this game.',
      popupSubtitle: 'Free unlimited Stockfish 19 Game Review',
      popupCurrentGame: 'Review current game',
      popupNotGameTab: 'Open a Chess.com or Lichess game first',
      popupPasteLabel: 'Or paste PGN directly',
      popupPastePlaceholder: '1. e4 e5 2. Nf3 Nc6...',
      popupAnalyzePgn: 'Analyze PGN in Rookery',
      popupTargetLabel: 'Rookery destination',
      popupProd: 'Live Site (Production)',
      popupLocal: 'Localhost (5173)',
      popupOpenHub: 'Open Rookery →',
    };
  }

  function getStoredBaseUrl() {
    var api = getExtApi();
    if (!api || !api.storage || !api.storage.local) {
      return Promise.resolve(DEFAULT_ROOKERY_URL);
    }
    return new Promise(function (resolve) {
      try {
        var res = api.storage.local.get([STORAGE_KEY_BASE_URL], function (items) {
          var val = items && items[STORAGE_KEY_BASE_URL];
          resolve(normalizeBaseUrl(val));
        });
        if (res && typeof res.then === 'function') {
          res.then(
            function (items) {
              resolve(normalizeBaseUrl(items && items[STORAGE_KEY_BASE_URL]));
            },
            function () {
              resolve(DEFAULT_ROOKERY_URL);
            },
          );
        }
      } catch (_err) {
        resolve(DEFAULT_ROOKERY_URL);
      }
    });
  }

  function setStoredBaseUrl(url) {
    var normalized = normalizeBaseUrl(url);
    var api = getExtApi();
    if (!api || !api.storage || !api.storage.local) {
      return Promise.resolve(normalized);
    }
    var payload = {};
    payload[STORAGE_KEY_BASE_URL] = normalized;
    return new Promise(function (resolve) {
      try {
        var res = api.storage.local.set(payload, function () {
          resolve(normalized);
        });
        if (res && typeof res.then === 'function') {
          res.then(
            function () {
              resolve(normalized);
            },
            function () {
              resolve(normalized);
            },
          );
        }
      } catch (_err) {
        resolve(normalized);
      }
    });
  }

  function createRookSvgMarkup() {
    return (
      '<svg class="rookery-ext-icon" viewBox="0 0 64 64" width="16" height="16" aria-hidden="true">' +
      '<path d="M17 48h30v-6H17v6zm4-9h22l-2-15H23l-2 15zm-2-18h26v-9h-6v4h-4v-4h-6v4h-4v-4h-6v9z" fill="currentColor"/>' +
      '</svg>'
    );
  }

  function showToast(message) {
    if (typeof document === 'undefined') return;
    var existing = document.getElementById('rookery-ext-toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.id = 'rookery-ext-toast';
    toast.className = 'rookery-ext-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(function () {
      if (toast.parentNode) toast.remove();
    }, 3600);
  }

  var exported = {
    DEFAULT_ROOKERY_URL: DEFAULT_ROOKERY_URL,
    LOCAL_ROOKERY_URL: LOCAL_ROOKERY_URL,
    STORAGE_KEY_BASE_URL: STORAGE_KEY_BASE_URL,
    normalizeBaseUrl: normalizeBaseUrl,
    encodePgnBase64Url: encodePgnBase64Url,
    buildRookeryReviewUrl: buildRookeryReviewUrl,
    extractChessComGameInfo: extractChessComGameInfo,
    extractLichessGameInfo: extractLichessGameInfo,
    sanitizeSanToken: sanitizeSanToken,
    buildPgnFromMoveTokens: buildPgnFromMoveTokens,
    getLocaleStrings: getLocaleStrings,
    getStoredBaseUrl: getStoredBaseUrl,
    setStoredBaseUrl: setStoredBaseUrl,
    createRookSvgMarkup: createRookSvgMarkup,
    showToast: showToast,
  };

  root.RookeryExt = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
