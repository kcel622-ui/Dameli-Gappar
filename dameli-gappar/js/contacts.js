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

  const list = $('contactList');
  const addContact = (label, value, href, symbol) => {
    if (!list || !value || !href) return;
    const a = document.createElement('a');
    a.className = 'contact-link'; a.href = href; a.target = href.startsWith('http') ? '_blank' : '_self';
    if (href.startsWith('http')) a.rel = 'noopener noreferrer';
    const icon = document.createElement('span'); icon.className = 'contact-link-icon'; icon.textContent = symbol;
    const copy = document.createElement('span'); copy.className = 'contact-link-copy';
    const small = document.createElement('small'); small.textContent = label;
    const strong = document.createElement('b'); strong.textContent = value;
    copy.append(small, strong); const arrow = document.createElement('i'); arrow.textContent = '↗';
    a.append(icon, copy, arrow); list.append(a);
  };
  const phone = String(contact.phone || '').replace(/(?!^\+)\D/g, '');
  if (phone) addContact('ТЕЛЕФОН', contact.phoneDisplay || contact.phone, `tel:${phone}`, '✆');
  if (contact.whatsapp) addContact('WHATSAPP', 'Написать мастеру', contact.whatsapp, '◉');
  if (contact.instagram) addContact('INSTAGRAM', 'Профиль мастера', contact.instagram, '◎');
  if (contact.telegram) addContact('TELEGRAM', 'Написать в Telegram', contact.telegram, '➤');
  if (!list || !list.children.length) {
    const hint = document.createElement('p'); hint.className = 'contact-config-hint';
    hint.textContent = 'Контакты мастера появятся здесь после заполнения js/site-config.js.';
    list?.append(hint);
  }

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
        a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Открыть в 2ГИС ↗'; actions.append(a);
        const route = document.createElement('a'); route.className = 'btn o'; route.href = url.href;
        route.target = '_blank'; route.rel = 'noopener noreferrer'; route.textContent = 'Построить маршрут ↗'; actions.append(route);
      }
    } catch (_) {}
  }
  if (actions && !actions.children.length) {
    const hint = document.createElement('span'); hint.className = 'contact-config-hint';
    hint.textContent = 'Добавьте ссылку на карточку салона в 2ГИС в js/site-config.js.'; actions.append(hint);
  }
})();
