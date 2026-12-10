/* DAMELI GAPPAR — интерактив главной: портфолио из галереи мастера, параллакс, счётчики, нижняя панель записи.
   Запись, календарь и оплата остаются в main.js, просмотр фото — в viewer.js. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var mqReduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduce = function () { return mqReduce.matches; };
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- год в подвале ---------- */
  var yr = $('#yr'); if (yr) yr.textContent = String(new Date().getFullYear());

  /* ---------- шрифты окна записи: грузим, когда страница уже показана ---------- */
  var fontsLoaded = false;
  function loadModalFonts() {
    if (fontsLoaded) return; fontsLoaded = true;
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Cormorant+SC&family=Inter:wght@400;500&family=Forum&family=Marck+Script&family=Montserrat:wght@500;600&display=swap&subset=cyrillic';
    document.head.appendChild(l);
  }
  document.addEventListener('pointerover', function (e) { if (e.target.closest && e.target.closest('[data-book],#myLink')) loadModalFonts(); }, { passive: true });
  document.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('[data-book],#myLink')) loadModalFonts(); });
  addEventListener('load', function () { (window.requestIdleCallback || function (f) { setTimeout(f, 1800); })(loadModalFonts); });

  /* ---------- склонения ---------- */
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many; if (b > 1 && b < 5) return few; if (b === 1) return one; return many;
  }

  /* ---------- параллакс фото и нижняя панель записи (один обработчик прокрутки) ---------- */
  // на телефоне панель записи видна всегда (после появления первого экрана), кроме блока записи и подвала
  var par = $$('[data-par]'), bar = $('#bar'), ticking = false, barBlocked = false, barReady = false;
  function frame() {
    ticking = false;
    var vh = innerHeight;
    if (!reduce()) par.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var k = parseFloat(el.getAttribute('data-par')) || 0, lim = r.height * 0.055;
      var y = Math.max(-lim, Math.min(lim, (r.top + r.height / 2 - vh / 2) * k));
      el.style.setProperty('--py', y.toFixed(1) + 'px');
    });
    if (bar) bar.classList.toggle('on', barReady && !barBlocked);
  }
  function onScroll() { barReady = true; if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  setTimeout(function () { barReady = true; frame(); }, reduce() ? 0 : 1700);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  frame();
  // панель не нужна там, где кнопка записи уже на экране: финальный призыв и подвал
  if (bar && 'IntersectionObserver' in window) {
    var seen = new Set();
    var bio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
      barBlocked = seen.size > 0; frame();
    }, { threshold: 0.15 });
    $$('#booking, .foot').forEach(function (el) { bio.observe(el); });
  }

  /* ---------- счётчики достижений ---------- */
  var counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !reduce()) {
    counters.forEach(function (el) { el.textContent = '0' + (el.getAttribute('data-suffix') || ''); });
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; cio.unobserve(e.target);
        var el = e.target, to = +el.getAttribute('data-count'), suf = el.getAttribute('data-suffix') || '', t0 = performance.now(), dur = 1600;
        (function step(t) {
          var p = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
          el.textContent = v + suf; if (p < 1) requestAnimationFrame(step);
        })(t0);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  /* ---------- переход «Записаться» со страницы портфолио: /#book открывает окно записи ---------- */
  if (location.hash === '#book') {
    var bookNote = '';
    try { bookNote = sessionStorage.getItem('dg-note') || ''; sessionStorage.removeItem('dg-note'); } catch (e) {}
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
    var trig = $('.hero [data-book]');
    if (trig) {
      loadModalFonts();
      if (bookNote) trig.dataset.note = bookNote;
      trig.click();
      delete trig.dataset.note;
    }
  }

  /* ---------- портфолио ---------- */
  var grid = $('#pfGrid'); if (!grid) return;
  var filters = $('#pfFilters'), empty = $('#pfEmpty'), more = $('#pfMore'), moreTxt = $('#pfMoreTxt'), total = $('#pfTotal');
  var allLink = $('#portfolio .sec-side .link-a');
  var MAX = 8, all = [], current = [], active = '';
  // раскладка «как в журнале»: крупный кадр, малые кадры, широкие полосы. Номер = сколько работ показываем.
  var LAYOUT = {
    1: ['F2'], 2: ['H', 'H'], 3: ['L', 'W', 'W'], 4: ['L', 'W', 's', 's'], 5: ['L', 's', 's', 's', 's'],
    6: ['L', 's', 's', 'W', 'W', 'W'], 7: ['L', 's', 's', 'W', 'c4', 'c4', 'c4'], 8: ['L', 's', 's', 'W', 'W', 'L', 's', 's']
  };
  // размеры кадров на компьютере (доля ширины экрана) — для srcset/sizes
  var SIZES = { L: '(max-width: 600px) 100vw, 48vw', H: '(max-width: 600px) 100vw, 48vw', W: '(max-width: 600px) 100vw, 48vw', F2: '100vw', s: '(max-width: 600px) 50vw, 24vw', c4: '(max-width: 600px) 50vw, 32vw' };
  var RATIO = { L: '1:1', H: '1:1', s: '1:1', c4: '4:3', W: '2:1', F2: '2:1' };
  var CLD = /^https:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\//;

  function cld(x, t) {
    var u = x.url || '';
    if (!CLD.test(u)) return u;
    u = u.replace('/upload/', '/upload/' + t + '/');
    return x.type === 'video' ? u.replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg') : u;
  }
  // умная обрезка Cloudinary (g_auto) держит в кадре глаза; если вдруг не сработает — простой вариант
  function src(x, cls, w, smart) {
    var g = x.type === 'video' ? 'so_0,c_fill,g_center' : 'c_fill,' + (smart ? 'g_auto' : 'g_center');
    return cld(x, g + ',ar_' + RATIO[cls] + ',w_' + w + ',q_auto,f_auto');
  }
  function labelOf(x) { return x.metadataSet === true && x.label ? String(x.label).trim() : ''; }

  function tile(x, cls, i, list) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pf-item ' + cls; b.style.setProperty('--i', String(i % 4));
    var lab = labelOf(x), title = (x.title || '').trim();
    b.setAttribute('aria-label', 'Открыть работу ' + (i + 1) + (title ? ': ' + title : lab ? ': ' + lab : ''));
    var im = document.createElement('img');
    im.alt = title || lab || 'Работа мастера Dameli Gappar';
    im.decoding = 'async';
    if (i > 1) im.loading = 'lazy';
    var cloud = CLD.test(x.url || '');
    if (cloud) {
      var ws = cls === 's' || cls === 'c4' ? [360, 540, 760] : [640, 960, 1400];
      im.src = src(x, cls, ws[1], true);
      im.srcset = ws.map(function (w) { return src(x, cls, w, true) + ' ' + w + 'w'; }).join(', ');
      im.sizes = SIZES[cls];
      im.onerror = function () { if (im.dataset.fb) return; im.dataset.fb = '1'; im.removeAttribute('srcset'); im.src = src(x, cls, ws[1], false); };
    } else {
      im.src = x.url;
    }
    b.appendChild(im);
    var num = document.createElement('span'); num.className = 'pf-num'; num.textContent = ('0' + (i + 1)).slice(-2); b.appendChild(num);
    if (x.type === 'video') { var pl = document.createElement('span'); pl.className = 'pf-play'; pl.setAttribute('aria-hidden', 'true'); pl.textContent = '▶'; b.appendChild(pl); }
    if (lab || title) {
      var m = document.createElement('span'); m.className = 'pf-meta';
      if (lab) { var sm = document.createElement('small'); sm.textContent = lab; m.appendChild(sm); }
      if (title) { var bt = document.createElement('b'); bt.textContent = title; m.appendChild(bt); }
      b.appendChild(m);
    }
    b.addEventListener('click', function () { if (window.DG && DG.open) DG.open(list, i, b); });
    return b;
  }

  var tio = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); tio.unobserve(e.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' }) : null;

  function render(list) {
    current = list;
    var shown = list.slice(0, MAX), pat = LAYOUT[shown.length] || LAYOUT[8];
    grid.innerHTML = '';
    shown.forEach(function (x, i) {
      var t = tile(x, pat[i] || 's', i, list);
      grid.appendChild(t);
      if (tio && !reduce()) tio.observe(t); else t.classList.add('in');
    });
    grid.setAttribute('aria-busy', 'false');
    var rest = list.length - shown.length;
    more.hidden = rest <= 0;
    if (rest > 0) {
      moreTxt.textContent = 'Всё портфолио · ' + list.length + ' ' + plural(list.length, 'работа', 'работы', 'работ');
      more.querySelector('a').href = '/gallery.html' + (active ? '?label=' + encodeURIComponent(active) : '');
    }
  }

  function buildFilters() {
    var counts = {}, order = [];
    all.forEach(function (x) { var l = labelOf(x); if (!l) return; if (!counts[l]) { counts[l] = 0; order.push(l); } counts[l]++; });
    if (order.length < 2) { filters.hidden = true; return; }
    order.sort(function (a, b) { return counts[b] - counts[a]; });
    filters.innerHTML = '';
    [''].concat(order).forEach(function (l) {
      var c = document.createElement('button'); c.type = 'button'; c.className = 'chip';
      c.setAttribute('aria-pressed', String(l === active));
      c.dataset.label = l;
      c.appendChild(document.createTextNode(l || 'Все работы'));
      var n = document.createElement('sup'); n.textContent = String(l ? counts[l] : all.length); c.appendChild(n);
      filters.appendChild(c);
    });
    filters.hidden = false;
  }

  filters.addEventListener('click', function (e) {
    var c = e.target.closest('.chip'); if (!c || c.dataset.label === active) return;
    active = c.dataset.label;
    $$('.chip', filters).forEach(function (x) { x.setAttribute('aria-pressed', String(x === c)); });
    var list = active ? all.filter(function (x) { return labelOf(x) === active; }) : all;
    if (reduce()) { render(list); return; }
    grid.classList.add('swap');
    setTimeout(function () { render(list); grid.classList.remove('swap'); }, 320);
  });

  function showEmpty() {
    grid.innerHTML = ''; grid.hidden = true; grid.setAttribute('aria-busy', 'false');
    empty.hidden = false; more.hidden = true; filters.hidden = true;
    if (allLink) allLink.hidden = true;
  }

  fetch('/api/gallery', { headers: { Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error('gallery ' + r.status); return r.json(); })
    .then(function (j) {
      all = (j && j.items || []).filter(function (x) { return x && x.url && (x.type === 'image' || x.type === 'video'); });
      if (!all.length) { showEmpty(); return; }
      if (total) total.textContent = '· ' + all.length;
      buildFilters(); render(all);
    })
    .catch(showEmpty);

  /* курсор «Смотреть» над работами (только мышь) */
  var cur = $('#pfCursor');
  if (cur && fine && !reduce()) {
    var tx = 0, ty = 0, x = 0, y = 0, raf = 0, on = false;
    function loop() {
      x += (tx - x) * 0.2; y += (ty - y) * 0.2;
      cur.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 || on ? requestAnimationFrame(loop) : 0;
    }
    grid.addEventListener('pointermove', function (e) {
      tx = e.clientX; ty = e.clientY;
      var over = !!e.target.closest('.pf-item');
      if (over && !on) { if (!raf) { x = tx; y = ty; } on = true; cur.classList.add('on'); grid.classList.add('cur'); }
      else if (!over && on) { on = false; cur.classList.remove('on'); grid.classList.remove('cur'); }
      if (!raf) raf = requestAnimationFrame(loop);
    });
    grid.addEventListener('pointerleave', function () { on = false; cur.classList.remove('on'); grid.classList.remove('cur'); });
  }

  /* кнопка «Хочу так же» в просмотре: закрываем просмотр, в заявку подставляем работу */
  var vw = $('#viewer'), vBook = $('#vBook');
  if (vw && vBook) {
    vw.addEventListener('dg:show', function (e) {
      var it = e.detail && e.detail.item || {}, name = (it.title || '').trim() || labelOf(it);
      vBook.dataset.note = name ? 'Хочу так же, как на работе из портфолио: «' + name + '»' : 'Хочу так же, как на работе из портфолио';
    });
    vBook.addEventListener('click', function () { if (window.DG && DG.close) DG.close(); }, true);
  }
})();
