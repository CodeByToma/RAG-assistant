(() => {
  const i18n = {
    fr: {
      title: 'Posez votre question.',
      subtitle: 'BotByToma répond à partir des pages CodeByToma.',
      status: 'En ligne',
      send: 'Envoyer',
      placeholder: 'Demandez à BotByToma…',
      messageLabel: 'Votre message',
      privacy:
        'Évitez les données personnelles. Messages traités par un fournisseur d’IA et un outil de suivi.',
      privacyPage: 'Confidentialité',
      traceLink: 'Traces',
      typing: 'BotByToma réfléchit',
      errorNetwork: 'Réseau indisponible. Réessayez.',
      errorRate: 'Trop de requêtes. Réessayez dans un moment.',
      errorGeneric: 'Une erreur est survenue.',
      langBtn: 'EN',
      examples: [
        'Combien coûte un site vitrine ?',
        'Que se passe-t-il si j’arrête après 6 mois ?',
        'Faites-vous des chatbots pour mon restaurant ?',
        'Comment réserver l’audit gratuit ?',
      ],
    },
    en: {
      title: 'Ask anything.',
      subtitle: 'BotByToma answers from CodeByToma’s pages.',
      status: 'Online',
      send: 'Send',
      placeholder: 'Ask BotByToma…',
      messageLabel: 'Your message',
      privacy:
        'Avoid personal data. Messages are processed by an AI provider and a monitoring tool.',
      privacyPage: 'Privacy',
      traceLink: 'Traces',
      typing: 'BotByToma is thinking',
      errorNetwork: 'Network unavailable. Please retry.',
      errorRate: 'Too many requests. Please try again shortly.',
      errorGeneric: 'Something went wrong.',
      langBtn: 'FR',
      examples: [
        'How much does a showcase website cost?',
        'What happens if I stop after 6 months?',
        'Do you build chatbots for restaurants?',
        'How do I book the free diagnostic?',
      ],
    },
  };

  const chatEl = document.getElementById('chat');
  const welcomeEl = document.getElementById('welcome');
  const form = document.getElementById('form');
  const input = document.getElementById('message');
  const sendBtn = document.getElementById('send');
  const examplesEl = document.getElementById('examples');
  const langToggle = document.getElementById('lang-toggle');
  const panel = document.querySelector('.agent-panel');

  let locale = (navigator.language || 'fr').toLowerCase().startsWith('en') ? 'en' : 'fr';
  /** @type {{role: string, content: string}[]} */
  let history = [];
  let started = false;

  function uuidv4() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getConversationId() {
    const key = 'cbt_assistant_conversation_id';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = uuidv4();
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  function t() {
    return i18n[locale];
  }

  function applyI18n() {
    document.documentElement.lang = locale;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && t()[key]) el.textContent = t()[key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key && t()[key]) el.setAttribute('placeholder', t()[key]);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      if (key && t()[key]) el.setAttribute('aria-label', t()[key]);
    });
    langToggle.textContent = t().langBtn;
    langToggle.setAttribute('aria-pressed', locale === 'en' ? 'true' : 'false');
    examplesEl.innerHTML = '';
    t().examples.forEach((q) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = q;
      btn.setAttribute('role', 'listitem');
      btn.addEventListener('click', () => {
        input.value = q;
        autosize();
        input.focus();
        form.requestSubmit();
      });
      examplesEl.appendChild(btn);
    });
  }

  function hideWelcome() {
    if (started) return;
    started = true;
    if (welcomeEl) welcomeEl.remove();
  }

  function appendMessage(role, content, sources) {
    hideWelcome();
    const row = document.createElement('div');
    row.className = `msg-row ${role}`;

    if (role === 'assistant' || role === 'error') {
      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.setAttribute('aria-hidden', 'true');
      row.appendChild(avatar);
    }

    const div = document.createElement('div');
    div.className = `msg ${role === 'error' ? 'error' : role}`;

    if (role === 'assistant' && content === '__typing__') {
      div.setAttribute('aria-label', t().typing);
      div.innerHTML = '<span class="typing-bubble"><i></i><i></i><i></i></span>';
    } else {
      div.textContent = content;
    }

    if (sources && sources.length) {
      const s = document.createElement('div');
      s.className = 'sources';
      for (const x of sources) {
        if (!x || typeof x.url !== 'string' || typeof x.title !== 'string') continue;
        let safeUrl;
        try {
          const u = new URL(x.url);
          if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
          safeUrl = u.toString();
        } catch {
          continue;
        }
        const a = document.createElement('a');
        a.href = safeUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = x.title;
        s.appendChild(a);
      }
      if (s.childNodes.length) div.appendChild(s);
    }

    row.appendChild(div);
    chatEl.appendChild(row);
    chatEl.scrollTop = chatEl.scrollHeight;
    return row;
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }

  async function sendMessage(text) {
    const message = text.trim().slice(0, 500);
    if (!message) return;

    appendMessage('user', message);
    input.value = '';
    autosize();
    sendBtn.disabled = true;
    panel?.classList.add('thinking');

    const typing = appendMessage('assistant', '__typing__');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history: history.slice(-8),
          conversationId: getConversationId(),
          locale,
        }),
      });

      typing.remove();

      if (res.status === 429) {
        appendMessage('error', t().errorRate);
        return;
      }
      if (!res.ok) {
        appendMessage('error', t().errorGeneric);
        return;
      }

      const data = await res.json();
      appendMessage('assistant', data.answer, data.sources || []);
      history.push({ role: 'user', content: message });
      history.push({ role: 'assistant', content: data.answer });
      if (history.length > 8) history = history.slice(-8);
    } catch {
      typing.remove();
      appendMessage('error', t().errorNetwork);
    } finally {
      sendBtn.disabled = false;
      panel?.classList.remove('thinking');
      input.focus();
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  langToggle.addEventListener('click', () => {
    locale = locale === 'fr' ? 'en' : 'fr';
    applyI18n();
  });

  applyI18n();
})();
