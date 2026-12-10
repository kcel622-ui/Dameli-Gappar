/* Тема сайта: тёмная («Noir») по умолчанию, светлая («Ivory») по кнопке. Подключается в <head> без defer, чтобы не было вспышки. */
(function () {
  'use strict';
  var KEY = 'dg-theme', root = document.documentElement;
  var COLORS = { dark: '#0d0b09', light: '#f4efe7' };
  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', COLORS[t]);
    var b = document.getElementById('themeBtn');
    if (b) {
      b.setAttribute('aria-pressed', String(t === 'light'));
      b.setAttribute('aria-label', t === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
    }
  }
  var saved = read();
  apply(saved === 'light' || saved === 'dark' ? saved : 'dark');
  document.addEventListener('DOMContentLoaded', function () {
    apply(root.getAttribute('data-theme'));
    var b = document.getElementById('themeBtn');
    if (!b) return;
    b.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.classList.add('theme-anim');
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
      setTimeout(function () { root.classList.remove('theme-anim'); }, 700);
    });
  });
})();
