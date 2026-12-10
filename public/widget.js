/**
 * BotByToma — embeddable agent (zero deps, Shadow DOM).
 * <script src="https://assistant.codebytoma.fr/widget.js" defer></script>
 * Options: data-lang="fr|en", data-position="br|bl"
 */
(function () {
  'use strict';

  var SCRIPT = document.currentScript;
  var API_BASE = (function () {
    try {
      return new URL(SCRIPT.src).origin;
    } catch (_) {
      return 'https://assistant.codebytoma.fr';
    }
  })();

  var langAttr = (SCRIPT && SCRIPT.getAttribute('data-lang')) || '';
  var position = (SCRIPT && SCRIPT.getAttribute('data-position')) || 'br';
  var locale =
    langAttr === 'en' || langAttr === 'fr'
      ? langAttr
      : (navigator.language || 'fr').toLowerCase().indexOf('en') === 0
        ? 'en'
        : 'fr';

  var copy = {
    fr: {
      open: 'Ouvrir BotByToma',
      close: 'Fermer',
      title: 'BotByToma',
      status: 'En ligne',
      placeholder: 'Demandez à BotByToma…',
      send: 'Envoyer',
      privacy:
        'Évitez les données personnelles. Messages traités par un fournisseur d’IA et un outil de suivi.',
      typing: 'BotByToma réfléchit…',
      errorNetwork: 'Réseau indisponible.',
      errorRate: 'Trop de requêtes. Réessayez plus tard.',
      errorGeneric: 'Erreur. Réessayez ou contact@codebytoma.fr',
    },
    en: {
      open: 'Open BotByToma',
      close: 'Close',
      title: 'BotByToma',
      status: 'Online',
      placeholder: 'Ask BotByToma…',
      send: 'Send',
      privacy:
        'Avoid personal data. Messages are processed by an AI provider and a monitoring tool.',
      typing: 'BotByToma is thinking…',
      errorNetwork: 'Network unavailable.',
      errorRate: 'Too many requests. Try later.',
      errorGeneric: 'Error. Retry or contact@codebytoma.fr',
    },
  };

  function t() {
    return copy[locale];
  }

  function uuidv4() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function conversationId() {
    var key = 'cbt_assistant_conversation_id';
    var id = sessionStorage.getItem(key);
    if (!id) {
      id = uuidv4();
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  var host = document.createElement('div');
  host.id = 'codebytoma-assistant-widget';
  document.body.appendChild(host);
  var shadow = host.attachShadow({ mode: 'open' });

  var side = position === 'bl' ? 'left' : 'right';
  var style = document.createElement('style');
  // Mobile-first: nearly full-screen sheet, then floating panel from 480px up.
  style.textContent =
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:Segoe UI,system-ui,sans-serif;-webkit-tap-highlight-color:transparent}' +
    '.wrap{position:fixed;z-index:2147483000;' +
    side +
    ':max(10px,env(safe-area-inset-' +
    side +
    '));bottom:max(10px,env(safe-area-inset-bottom));' +
    'display:flex;flex-direction:column;align-items:' +
    (position === 'bl' ? 'flex-start' : 'flex-end') +
    ';max-width:100vw}' +
    '.bubble{width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;touch-action:manipulation;' +
    'background:radial-gradient(circle at 35% 30%,#ffe9a0,#FFD43B 55%,#e6bd2a);' +
    'color:#161514;box-shadow:0 10px 28px rgba(22,21,20,.2),0 0 0 4px rgba(255,212,59,.22);' +
    'position:relative;flex:0 0 auto}' +
    '.bubble::after{content:"";position:absolute;inset:15px;border-radius:50%;' +
    'border:1px dashed rgba(22,21,20,.25);animation:spin 10s linear infinite}' +
    '@keyframes spin{to{transform:rotate(360deg)}}' +
    '.bubble:focus-visible{outline:3px solid #161514;outline-offset:3px}' +
    '.panel{display:none;flex-direction:column;' +
    'width:calc(100vw - 20px);height:calc(100dvh - 88px - env(safe-area-inset-bottom,0px));' +
    'max-height:calc(100dvh - 88px);background:rgba(243,238,227,.98);color:#161514;' +
    'border:1px solid rgba(22,21,20,.1);border-radius:18px 18px 16px 16px;overflow:hidden;' +
    'box-shadow:0 18px 40px rgba(22,21,20,.22);margin-bottom:10px;backdrop-filter:blur(12px)}' +
    '.panel.open{display:flex}' +
    '.head{display:flex;align-items:center;justify-content:space-between;' +
    'padding:12px 12px 10px;background:#fffcf6;border-bottom:1px solid rgba(22,21,20,.08);' +
    'padding-top:max(12px,env(safe-area-inset-top))}' +
    '.id{display:flex;align-items:center;gap:10px;min-width:0}' +
    '.core{width:28px;height:28px;border-radius:50%;flex:0 0 auto;' +
    'background:radial-gradient(circle at 35% 30%,#ffe9a0,#FFD43B 55%,#e6bd2a);' +
    'box-shadow:0 0 0 3px rgba(255,212,59,.25)}' +
    '.meta{min-width:0}' +
    '.meta strong{display:block;font-size:14px;letter-spacing:-.02em}' +
    '.meta span{font-size:11px;color:#6a6560}' +
    '.head button{border:0;background:transparent;cursor:pointer;font-size:22px;color:#161514;' +
    'line-height:1;width:40px;height:40px;border-radius:10px;touch-action:manipulation}' +
    '.msgs{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;' +
    'padding:12px;display:flex;flex-direction:column;gap:10px;min-height:0}' +
    '.m{max-width:92%;padding:10px 12px;border-radius:16px;font-size:14px;line-height:1.45;' +
    'white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}' +
    '.m.user{align-self:flex-end;background:#FFD43B;border-bottom-right-radius:5px}' +
    '.m.bot{align-self:flex-start;background:#fffcf6;border:1px solid rgba(22,21,20,.08);border-bottom-left-radius:5px}' +
    '.m.err{align-self:stretch;background:#fff5f4;color:#b42318;border:1px solid #f0c2bd}' +
    '.foot{padding:10px 12px calc(12px + env(safe-area-inset-bottom,0px));background:#fffcf6;' +
    'border-top:1px solid rgba(22,21,20,.08)}' +
    '.foot form{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end}' +
    '.foot textarea{resize:none;min-height:44px;border:1px solid rgba(22,21,20,.1);border-radius:14px;' +
    'padding:10px 12px;font:inherit;font-size:16px;background:#fff;width:100%}' +
    '.foot button{width:44px;height:44px;border:0;border-radius:14px;background:#FFD43B;' +
    'cursor:pointer;font-weight:700;touch-action:manipulation}' +
    '.priv{font-size:11px;color:#6a6560;margin:8px 2px 0;line-height:1.35}' +
    '@media (min-width:480px){' +
    '.wrap{' +
    side +
    ':max(16px,env(safe-area-inset-' +
    side +
    '));bottom:max(16px,env(safe-area-inset-bottom))}' +
    '.panel{width:min(380px,calc(100vw - 32px));height:min(560px,calc(100dvh - 100px));' +
    'border-radius:22px;margin-bottom:12px}' +
    '.head{padding:14px 14px 12px;padding-top:14px}' +
    '.m{font-size:13px;max-width:90%}' +
    '.foot{padding:10px 12px 12px}' +
    '.foot textarea{font-size:14px;min-height:42px}' +
    '.foot button{width:42px;height:42px}' +
    '}' +
    '@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important}}';

  shadow.appendChild(style);

  var wrap = document.createElement('div');
  wrap.className = 'wrap';
  wrap.innerHTML =
    '<div class="panel" id="panel" role="dialog" aria-modal="true" aria-label="BotByToma">' +
    '<div class="head"><div class="id"><div class="core" aria-hidden="true"></div>' +
    '<div class="meta"><strong id="title"></strong><span id="status"></span></div></div>' +
    '<button type="button" id="close" aria-label="Close">×</button></div>' +
    '<div class="msgs" id="msgs" role="log" aria-live="polite"></div>' +
    '<div class="foot">' +
    '<form id="form"><textarea id="q" maxlength="500" rows="2" required></textarea>' +
    '<button type="submit" id="send" aria-label="Send">→</button></form>' +
    '<p class="priv" id="priv"></p></div></div>' +
    '<button type="button" class="bubble" id="toggle" aria-expanded="false" aria-label="Open BotByToma"></button>';

  shadow.appendChild(wrap);

  var panel = shadow.getElementById('panel');
  var toggle = shadow.getElementById('toggle');
  var closeBtn = shadow.getElementById('close');
  var msgs = shadow.getElementById('msgs');
  var form = shadow.getElementById('form');
  var q = shadow.getElementById('q');
  var send = shadow.getElementById('send');
  var history = [];

  function applyCopy() {
    shadow.getElementById('title').textContent = t().title;
    shadow.getElementById('status').textContent = t().status;
    shadow.getElementById('priv').textContent = t().privacy;
    q.placeholder = t().placeholder;
    send.setAttribute('aria-label', t().send);
    toggle.setAttribute('aria-label', t().open);
    closeBtn.setAttribute('aria-label', t().close);
  }

  function addMsg(cls, text) {
    var d = document.createElement('div');
    d.className = 'm ' + cls;
    d.textContent = text;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  }

  function setOpen(open) {
    if (open) panel.classList.add('open');
    else panel.classList.remove('open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) q.focus();
  }

  toggle.addEventListener('click', function () {
    setOpen(!panel.classList.contains('open'));
  });
  closeBtn.addEventListener('click', function () {
    setOpen(false);
    toggle.focus();
  });
  panel.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      setOpen(false);
      toggle.focus();
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var message = (q.value || '').trim().slice(0, 500);
    if (!message) return;
    addMsg('user', message);
    q.value = '';
    send.disabled = true;
    var typing = addMsg('bot', t().typing);

    fetch(API_BASE + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: message,
        history: history.slice(-8),
        conversationId: conversationId(),
        locale: locale,
      }),
    })
      .then(function (res) {
        typing.remove();
        if (res.status === 429) {
          addMsg('err', t().errorRate);
          return null;
        }
        if (!res.ok) {
          addMsg('err', t().errorGeneric);
          return null;
        }
        return res.json();
      })
      .then(function (data) {
        if (!data) return;
        addMsg('bot', data.answer);
        history.push({ role: 'user', content: message });
        history.push({ role: 'assistant', content: data.answer });
        if (history.length > 8) history = history.slice(-8);
      })
      .catch(function () {
        typing.remove();
        addMsg('err', t().errorNetwork);
      })
      .then(function () {
        send.disabled = false;
        q.focus();
      });
  });

  applyCopy();
})();
