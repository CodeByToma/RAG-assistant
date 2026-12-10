(() => {
  const i18n = {
    fr: {
      title: 'Assistant CodeByToma',
      subtitle:
        'Réponses à partir des pages publiques — sans inventer de prix. Posez une question sur les offres, l’audit ou le contact.',
      send: 'Envoyer',
      placeholder: 'Ex. Combien coûte un site vitrine ?',
      messageLabel: 'Votre message',
      privacy:
        'Évitez de saisir des données personnelles. Vos messages sont traités par un fournisseur d’IA et un outil de suivi technique.',
      privacyPage: 'Confidentialité',
      traceLink: 'Voir comment c’est tracé',
      typing: 'L’assistant écrit',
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
      title: 'CodeByToma Assistant',
      subtitle:
        'Answers from public pages only — never invents prices. Ask about offers, the free diagnostic, or contact.',
      send: 'Send',
      placeholder: 'e.g. How much is a showcase website?',
      messageLabel: 'Your message',
      privacy:
        'Avoid entering personal data. Your messages are processed by an AI provider and a technical monitoring tool.',
      privacyPage: 'Privacy',
      traceLink: 'See how it is traced',
      typing: 'Assistant is typing',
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
  const form = document.getElementById('form');
  const input = document.getElementById('message');
  const sendBtn = document.getElementById('send');
  const examplesEl = document.getElementById('examples');
  const langToggle = document.getElementById('lang-toggle');

  let locale = (navigator.language || 'fr').toLowerCase().startsWith('en') ? 'en' : 'fr';
  /** @type {{role: string, content: string}[]} */
  let history = [];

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
        input.focus();
        form.requestSubmit();
      });
      examplesEl.appendChild(btn);
    });
  }

  function appendMessage(role, content, sources) {
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = content;
    if (sources && sources.length) {
      const s = document.createElement('div');
      s.className = 'sources';
      s.innerHTML = sources
        .map(
          (x) =>
            `<a href="${encodeURI(x.url)}" target="_blank" rel="noopener">${escapeHtml(x.title)}</a>`,
        )
        .join(' · ');
      div.appendChild(s);
    }
    chatEl.appendChild(div);
    chatEl.scrollTop = chatEl.scrollHeight;
    return div;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function sendMessage(text) {
    const message = text.trim().slice(0, 500);
    if (!message) return;

    appendMessage('user', message);
    input.value = '';
    sendBtn.disabled = true;

    const typing = appendMessage('assistant', t().typing);
    typing.classList.add('typing');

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
      input.focus();
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  langToggle.addEventListener('click', () => {
    locale = locale === 'fr' ? 'en' : 'fr';
    applyI18n();
  });

  applyI18n();
})();
