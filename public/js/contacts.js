(() => {
  const cfg = window.DAMELI_SITE_CONFIG || {};
  const contact = cfg.contact || {};
  const location = cfg.location || {};
  const $ = (id) => document.getElementById(id);
  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value || ''; };
  setText('contactMaster', contact.masterName || 'Ваш мастер');
  setText('contactGreeting', contact.greeting || '');
  setText('contactHours', contact.hours || 'По предварительной записи');
  setText('contactAddress', location.address || 'Адрес уточняйте у мастера');

  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    phone: svg('<path d="M6.6 3.5h2.6l1.3 4-2 1.3a12 12 0 0 0 6.7 6.7l1.3-2 4 1.3v2.6a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/>'),
    whatsapp: svg('<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z"/><path d="M9.2 8.6c.3-.6.9-.6 1.2 0l.6 1.5c.1.3 0 .5-.2.7l-.5.5c.5 1 1.4 1.9 2.4 2.4l.5-.5c.2-.2.4-.3.7-.2l1.5.6c.6.3.6.9 0 1.2-.8.6-1.9.8-3 .2a8 8 0 0 1-3.6-3.6c-.6-1.1-.4-2.2.4-2.8Z"/>'),
    instagram: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".5" fill="currentColor"/>'),
    telegram: svg('<path d="M20.5 4.5 3.5 11l5.8 2.1M20.5 4.5l-3 15-6.4-5.1M20.5 4.5 9.3 13.1v5.4l2.6-3.6"/>')
  };
  const list = $('contactList');
  const addContact = (label, value, href, symbol) => {
    if (!list || !value || !href) return;
    const a = document.createElement('a');
    a.className = 'contact-link'; a.href = href; a.target = href.startsWith('http') ? '_blank' : '_self';
    if (href.startsWith('http')) a.rel = 'noopener noreferrer';
    const icon = document.createElement('span'); icon.className = 'contact-link-icon'; icon.setAttribute('aria-hidden', 'true');
    if (ICONS[symbol]) icon.innerHTML = ICONS[symbol]; else icon.textContent = symbol;
    const copy = document.createElement('span'); copy.className = 'contact-link-copy';
    const small = document.createElement('small'); small.textContent = label;
    const strong = document.createElement('b'); strong.textContent = value;
    copy.append(small, strong); const arrow = document.createElement('i'); arrow.textContent = '↗';
    a.append(icon, copy, arrow); list.append(a);
  };
  const phone = String(contact.phone || '').replace(/(?!^\+)\D/g, '');
  if (phone) addContact('ТЕЛЕФОН', contact.phoneDisplay || contact.phone, `tel:${phone}`, 'phone');
  if (contact.whatsapp) addContact('WHATSAPP', 'Написать мастеру', contact.whatsapp, 'whatsapp');
  if (contact.instagram) addContact('INSTAGRAM', 'Профиль мастера', contact.instagram, 'instagram');
  if (contact.telegram) addContact('TELEGRAM', 'Написать в Telegram', contact.telegram, 'telegram');
  const frame = $('mapFrame');
  if (frame && location.twoGisEmbedUrl) {
    try {
      const url = new URL(location.twoGisEmbedUrl);
      if (url.protocol === 'https:' && (url.hostname === 'widgets.2gis.com' || url.hostname.endsWith('.2gis.com') || url.hostname.endsWith('.2gis.kz'))) {
        const iframe = document.createElement('iframe');
        iframe.src = url.href; iframe.title = 'Расположение студии DAMELI GAPPAR на карте 2ГИС';
        iframe.loading = 'lazy'; iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        iframe.allowFullscreen = true; frame.replaceChildren(iframe);
      }
    } catch (_) { /* Некорректная ссылка — оставляем аккуратную заглушку. */ }
  }
  const actions = $('mapActions');
  if (actions && location.twoGisUrl) {
    try {
      const url = new URL(location.twoGisUrl);
      if (url.protocol === 'https:' && (url.hostname === '2gis.kz' || url.hostname.endsWith('.2gis.kz') || url.hostname === '2gis.com' || url.hostname.endsWith('.2gis.com'))) {
        const a = document.createElement('a'); a.className = 'btn f'; a.href = url.href;
        a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Открыть в 2ГИС'; actions.append(a);
        const route = document.createElement('a'); route.className = 'btn o'; route.href = url.href;
        route.target = '_blank'; route.rel = 'noopener noreferrer'; route.textContent = 'Построить маршрут'; actions.append(route);
      }
    } catch (_) {}
  }
})();
