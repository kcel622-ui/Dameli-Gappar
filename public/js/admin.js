// Страница подключения Google Календаря. Вход общий для панели, портфолио и этой страницы: защищённая cookie на 8 часов, ключ в браузере не хранится.
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  function api(a, method) {
    return fetch("/api/google/" + a, { method: method || "POST", credentials: "same-origin", headers: { "x-requested-with": "dg" } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); });
  }
  function msg(t, bad) { var m = $("#msg"); m.textContent = t || ""; m.className = bad ? "bad" : "good"; }
  function view(on) { $("#login").hidden = on; $("#panel").hidden = !on; }
  var ERR = { no_storage: "К сайту не подключена база данных Upstash Redis (Vercel → Storage). Без неё доступ к календарю не сохраняется.", access_denied: "Доступ не был предоставлен (вы отменили согласие).", bad_state: "Ссылка подключения устарела. Нажмите «Подключить» ещё раз.", invalid_grant: "Google отклонил код. Попробуйте подключить ещё раз.", no_refresh_token: "Google не выдал постоянный доступ. Удалите доступ сайта на myaccount.google.com/permissions и подключите заново.", not_configured: "На сервере не заданы GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET." };
  var fmtDate = function (iso) { try { return new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", dateStyle: "long", timeStyle: "short" }); } catch (e) { return iso; } };
  var armed = false;

  function render(j) {
    var c = j.connection || {}, st = $("#state");
    st.innerHTML = ""; var dot = document.createElement("span"); dot.className = "dot " + (c.state === "connected" ? "ok" : "bad"); st.appendChild(dot);
    st.appendChild(document.createTextNode(c.state === "connected" ? "Подключён" : c.state === "reauth" ? "Нужно переподключить" : "Не подключён"));
    $("#since").textContent = c.state === "connected" ? "Подключён: " + fmtDate(c.connectedAt) : c.state === "reauth" ? "Доступ перестал действовать. Новые записи ждут в очереди и добавятся после переподключения." : j.configured ? "Нажмите кнопку ниже и войдите в Google-аккаунт мастера." : "";
    $("#connect").firstChild.nodeValue = c.state === "connected" ? "Переподключить " : (c.state === "reauth" ? "Переподключить Google Календарь " : "Подключить Google Календарь ");
    $("#connect").disabled = !j.configured; $("#test").disabled = c.state !== "connected"; $("#sync").disabled = !j.configured; $("#disc").disabled = c.state === "not_connected";
    if (!j.configured) msg("На сервере не заданы GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (см. README).", true);
    if (j.weakKey) msg("Ключ ADMIN_KEY слишком короткий (меньше 16 знаков). Замените его на длинный случайный в Vercel → Environment Variables.", true);
    if (j.storage === false) msg(ERR.no_storage, true);
    $("#uri").textContent = "Redirect URI для Google Cloud: " + j.redirectUri;
    var s = j.stats, box = $("#stats"); box.innerHTML = "";
    if (s) [["Будущих записей с сайта", s.upcoming], ["Событий из календаря", j.external || 0], ["В календаре", s.synced], ["Ожидают", s.pending], ["С ошибкой", s.failed], ["Отменённых (история)", s.cancelled]].forEach(function (p) {
      var d = document.createElement("div"), b = document.createElement("b"); b.textContent = p[1]; d.appendChild(b); d.appendChild(document.createTextNode(p[0])); box.appendChild(d); });
    var pr = $("#problems"); pr.innerHTML = "";
    ((s && s.problems) || []).forEach(function (p) { var d = document.createElement("div"); d.className = "prob"; var b = document.createElement("b"); b.textContent = p.name + " — " + p.date.split("-").reverse().join(".") + " " + p.time;
      d.appendChild(b); d.appendChild(document.createTextNode(": " + p.error)); pr.appendChild(d); });
  }
  function load() {
    return api("status", "GET").then(function (r) {
      if (r.s === 401) { view(false); return; }
      if (r.s === 429) { view(false); $("#lerr").textContent = "Слишком много попыток. Подождите 15 минут."; return; }
      if (r.s === 503) { view(false); $("#lerr").textContent = "На сервере не задана переменная ADMIN_KEY."; return; }
      if (!r.j.ok) { msg("Ошибка сервера. Попробуйте ещё раз.", true); return; }
      view(true); render(r.j);
    }).catch(function () { msg("Нет связи с сервером.", true); });
  }
  $("#go").onclick = function () {
    $("#lerr").textContent = ""; var k = $("#key").value.trim(); if (!k) return;
    fetch("/api/admin?action=login", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "x-requested-with": "dg" }, body: JSON.stringify({ key: k }) })
      .then(function (r) { $("#key").value = ""; if (r.ok) return load(); $("#lerr").textContent = r.status === 503 ? "На сервере не задана переменная ADMIN_KEY." : r.status === 429 ? "Слишком много попыток. Подождите 15 минут." : "Неверный ключ доступа."; })
      .catch(function () { $("#lerr").textContent = "Нет связи с сервером."; });
  };
  $("#key").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#go").onclick(); });
  $("#connect").onclick = function () { msg(""); api("connect").then(function (r) { if (r.j.url) location.href = r.j.url; else msg("Не удалось начать подключение.", true); }); };
  $("#test").onclick = function () { msg(""); api("test").then(function (r) { r.j.ok ? msg("Подключение работает: календарь отвечает.") : msg("Календарь не отвечает: " + (r.j.error || "ошибка"), true); }); };
  $("#sync").onclick = function () {
    msg(""); $("#syncmsg").textContent = "Синхронизация…"; $("#sync").disabled = true;
    api("sync").then(function (r) { $("#sync").disabled = false;
      if (!r.j.ok) { $("#syncmsg").textContent = ""; return msg(r.j.error === "not_configured" ? ERR.not_configured : "Ошибка синхронизации.", true); }
      var j = r.j; $("#syncmsg").textContent = "Обработано: " + j.processed + ". Добавлено/обновлено: " + j.synced + ", удалено: " + j.removed + ", ошибок: " + j.failed + ", ждут подключения: " + j.pending + (j.remaining ? ". Осталось: " + j.remaining + " — нажмите ещё раз." : ".");
      load(); });
  };
  $("#disc").onclick = function () {
    var b = $("#disc"); if (!armed) { armed = true; b.firstChild.nodeValue = "Точно отключить? "; setTimeout(function () { armed = false; b.firstChild.nodeValue = "Отключить "; }, 4000); return; }
    armed = false; b.firstChild.nodeValue = "Отключить "; api("disconnect").then(function () { msg("Календарь отключён. Новые записи будут ждать подключения."); load(); });
  };
  var q = new URLSearchParams(location.search);
  if (q.get("connected")) msg("Готово! Google Календарь подключён. Нажмите «Синхронизировать», чтобы добавить уже существующие записи.");
  else if (q.get("error")) msg("Не удалось подключить: " + (ERR[q.get("error")] || q.get("error")), true);
  if (q.has("connected") || q.has("error")) history.replaceState(null, "", location.pathname);
  load();
})();
