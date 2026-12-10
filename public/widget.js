/**
 * CodeByToma assistant embeddable widget — zero deps, Shadow DOM.
 * Usage: <script src="https://assistant.codebytoma.fr/widget.js" defer></script>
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
      open: 'Ouvrir l’assistant CodeByToma',
      close: 'Fermer',
      title: 'Assistant CodeByToma',
      placeholder: 'Votre question…',
      send: 'Envoyer',
      privacy:
        'Évitez de saisir des données personnelles. Vos messages sont traités par un fournisseur d’IA et un outil de suivi technique.',
      typing: 'Rédaction…',
      errorNetwork: 'Réseau indisponible.',
      errorRate: 'Trop de requêtes. Réessayez plus tard.',
      errorGeneric: 'Erreur. Réessayez ou contact@codebytoma.fr',
    },
    en: {
      open: 'Open CodeByToma assistant',
      close: 'Close',
      title: 'CodeByToma Assistant',
      placeholder: 'Your question…',
      send: 'Send',
      privacy:
        'Avoid entering personal data. Your messages are processed by an AI provider and a technical monitoring tool.',
      typing: 'Typing…',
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

  var style = document.createElement('style');
  style.textContent =
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:Segoe UI,system-ui,sans-serif}' +
    '.wrap{position:fixed;z-index:2147483000;' +
    (position === 'bl' ? 'left:16px;' : 'right:16px;') +
    'bottom:16px}' +
    '.bubble{width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;' +
    'background:#FFD43B;color:#161514;font-weight:700;font-size:18px;' +
    'box-shadow:0 8px 24px rgba(22,21,20,.18)}' +
    '.bubble:focus-visible{outline:3px solid #161514;outline-offset:2px}' +
    '.panel{display:none;flex-direction:column;width:min(360px,calc(100vw - 32px));' +
    'height:min(520px,calc(100dvh - 96px));background:#F3EEE3;color:#161514;' +
    'border:1px solid #e4ddd0;border-radius:16px;overflow:hidden;' +
    'box-shadow:0 16px 40px rgba(22,21,20,.2);margin-bottom:12px}' +
    '.panel.open{display:flex}' +
    '.head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;' +
    'background:#fff;border-bottom:1px solid #e4ddd0}' +
    '.head strong{font-size:14px}' +
    '.head button{border:0;background:transparent;cursor:pointer;font-size:18px;color:#161514}' +
    '.msgs{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px}' +
    '.m{max-width:90%;padding:8px 10px;border-radius:12px;font-size:13px;line-height:1.4;white-space:pre-wrap}' +
    '.m.user{align-self:flex-end;background:#FFD43B}' +
    '.m.bot{align-self:flex-start;background:#fff;border:1px solid #e4ddd0}' +
    '.m.err{align-self:stretch;background:#fff5f4;color:#b42318;border:1px solid #f0c2bd}' +
    '.foot{padding:10px;background:#fff;border-top:1px solid #e4ddd0}' +
    '.foot form{display:grid;grid-template-columns:1fr auto;gap:6px}' +
    '.foot textarea{resize:none;min-height:40px;border:1px solid #e4ddd0;border-radius:10px;padding:8px;font:inherit}' +
    '.foot button{border:0;border-radius:10px;background:#FFD43B;padding:0 12px;font-weight:600;cursor:pointer}' +
    '.priv{font-size:11px;color:#5c5854;margin:8px 0 0;line-height:1.35}';

  shadow.appendChild(style);

  var wrap = document.createElement('div');
  wrap.className = 'wrap';
  wrap.innerHTML =
    '<div class="panel" id="panel" role="dialog" aria-modal="true" aria-label="CodeByToma assistant">' +
    '<div class="head"><strong id="title"></strong><button type="button" id="close" aria-label="Close">×</button></div>' +
    '<div class="msgs" id="msgs" role="log" aria-live="polite"></div>' +
    '<div class="foot">' +
    '<form id="form"><label class="sr" for="q"></label>' +
    '<textarea id="q" maxlength="500" rows="2" required></textarea>' +
    '<button type="submit" id="send"></button></form>' +
    '<p class="priv" id="priv"></p></div></div>' +
    '<button type="button" class="bubble" id="toggle" aria-expanded="false">?</button>';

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
    shadow.getElementById('priv').textContent = t().privacy;
    q.placeholder = t().placeholder;
    send.textContent = t().send;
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

  toggle.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setOpen(false);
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
