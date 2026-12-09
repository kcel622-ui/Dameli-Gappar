// Панель мастера. Ключ не хранится в браузере: после входа сервер выдаёт защищённую cookie (HttpOnly) на 8 часов.
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); }, items = [], filter = "up", armed = null;
  var SERVICES = ["LED наращивание (любой объём)", "Чужое снятие ресниц", "Консультация"];
  var ERR = { unauthorized: "Неверный ключ доступа.", too_many_attempts: "Слишком много попыток. Подождите 15 минут.", admin_not_configured: "На сервере не задан ADMIN_KEY.",
    taken: "Это время уже занято.", invalid: "Проверьте имя, процедуру, дату и время.", bad_slot: "Неверная дата или время.", cancelled: "Запись уже отменена.", not_claimed: "Клиент ещё не нажал «Я оплатил» или запись недоступна.", too_many: "Слишком много запросов, подождите минуту." };
  function api(action, method, data) {
    var o = { method: method || "POST", headers: { "x-requested-with": "dg" }, credentials: "same-origin" };
    if (data) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(data); }
    return fetch("/api/admin?action=" + action, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); });
  }
  function msg(t, bad) { var m = $("#pmsg"); m.textContent = t || ""; m.className = "pmsg" + (bad ? " bad" : ""); }
  function view(on) { $("#login").hidden = on; $("#app").hidden = !on; $("#logout").hidden = !on; }
  var almaty = function () { return new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10); };
  var nowMin = function () { var d = new Date(Date.now() + 5 * 36e5); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  var mins = function (t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); };
  function isPast(b) { var t = almaty(); return b.date < t || (b.date === t && mins(b.time) + 120 <= nowMin()); }
  var WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  function dayName(d) { var x = new Date(d + "T00:00:00Z"); return +d.slice(8) + " " + MON[x.getUTCMonth()] + " " + x.getUTCFullYear(); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function load() {
    return api("list", "GET").then(function (r) {
      if (r.s === 401) { view(false); return; }
      if (!r.j.ok) { msg("Не удалось загрузить записи.", true); return; }
      view(true); items = (r.j.items || []).concat((r.j.external || []).map(function (e) { return { id: e.id, name: e.title, phone: "", service: "", date: e.date, time: e.time, message: "", status: "active", external: true, endTime: e.endTime }; })); draw();
    }).catch(function () { msg("Нет связи с сервером.", true); });
  }
  function groups() {
    var up = [], past = [], cx = [];
    items.forEach(function (b) { (b.status === "cancelled" ? cx : isPast(b) ? past : up).push(b); });
    var asc = function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); };
    up.sort(asc); past.sort(function (a, b) { return asc(b, a); }); cx.sort(function (a, b) { return asc(b, a); });
    return { up: up, past: past, cx: cx };
  }
  function draw() {
    var g = groups(); $("#cUp").textContent = g.up.length; $("#cPast").textContent = g.past.length; $("#cCx").textContent = g.cx.length;
    var pend = items.filter(function (b) { return b.pay && b.pay.state === "review" && b.status !== "cancelled"; }), box = $("#payBox"); box.innerHTML = "";
    if (pend.length) { box.hidden = false; box.appendChild(el("h2", "", "Ждут проверки оплаты · " + pend.length)); box.appendChild(el("p", "paynote", "Проверьте поступление 5 000 ₸ в Kaspi и подтвердите. Пока вы не подтвердили, запись считается неоплаченной."));
      pend.sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).forEach(function (b) { box.appendChild(card(b)); }); } else box.hidden = true;
    var list = $("#list"); list.innerHTML = ""; var arr = g[filter], last = "";
    if (!arr.length) { list.appendChild(el("div", "empty", filter === "up" ? "Предстоящих записей пока нет." : filter === "past" ? "Прошедших записей нет." : "Отменённых записей нет.")); return; }
    var perDay = {}; arr.forEach(function (b) { perDay[b.date] = (perDay[b.date] || 0) + 1; });
    arr.forEach(function (b) {
      if (b.date !== last) { last = b.date; var h = el("div", "day", dayName(b.date)); h.appendChild(el("small", "", WD[new Date(b.date + "T00:00:00Z").getUTCDay()] + " · записей: " + perDay[b.date])); list.appendChild(h); }
      list.appendChild(card(b));
    });
  }
  function card(b) {
    var c = el("div", "bk" + (b.status === "cancelled" ? " cx" : "")), i = el("div", "bi");
    c.appendChild(el("div", "bt", b.time));
    var n = el("b", "", b.name); if (b.external) n.appendChild(el("span", "tag", "из календаря")); if (b.manual) n.appendChild(el("span", "tag", "с руки")); if (b.pay) n.appendChild(el("span", "tag " + (b.pay.state === "paid" ? "ok" : "warn"), b.pay.state === "paid" ? "Оплачено / Запись подтверждена" : "Ожидает проверки оплаты")); i.appendChild(n);
    if (b.external) i.appendChild(el("span", "", "до " + b.endTime + " · изменить можно в Google Календаре")); else i.appendChild(el("span", "", b.service));
    if (b.phone) { var s = el("span"), a = el("a", "", b.phone); a.href = "tel:" + b.phone.replace(/[^\d+]/g, ""); s.appendChild(a); i.appendChild(s); }
    if (b.message) i.appendChild(el("span", "", "«" + b.message + "»"));
    c.appendChild(i);
    if (b.status !== "cancelled" && !b.external) {
      var acts = el("div", "acts"), mv = el("button", "", "Перенести"), del = el("button", "del", "Отменить");
      mv.type = del.type = "button";
      mv.onclick = function () { editor(c, b); };
      del.onclick = function () {
        if (armed !== b.id) { armed = b.id; del.textContent = "Точно отменить?"; del.className = "del arm"; setTimeout(function () { if (armed === b.id) { armed = null; del.textContent = "Отменить"; del.className = "del"; } }, 4000); return; }
        armed = null; del.disabled = true;
        api("cancel", "POST", { id: b.id }).then(function (r) { r.j.ok ? (msg("Запись отменена, время освобождено."), load()) : (del.disabled = false, msg(ERR[r.j.error] || "Не удалось отменить.", true)); });
      };
      if (b.pay && b.pay.state === "review") {
        var pay = el("button", "pay", "Подтвердить 5 000 ₸"), parm = false; pay.type = "button";
        pay.onclick = function () {
          if (!parm) { parm = true; pay.textContent = "Деньги поступили? Нажмите ещё раз"; pay.className = "pay arm"; setTimeout(function () { parm = false; pay.textContent = "Подтвердить 5 000 ₸"; pay.className = "pay"; }, 5000); return; }
          pay.disabled = true;
          api("confirmpay", "POST", { id: b.id }).then(function (r) { r.j.ok ? (msg("Предоплата подтверждена, запись подтверждена."), load()) : (pay.disabled = false, msg(ERR[r.j.error] || "Не удалось подтвердить.", true)); });
        };
        acts.appendChild(pay);
      }
      acts.appendChild(mv); acts.appendChild(del); c.appendChild(acts);
    }
    return c;
  }
  function editor(c, b) {
    var old = c.querySelector(".edit"); if (old) { old.remove(); return; }
    var e = el("div", "edit"), l1 = el("label", "", "Новая дата"), l2 = el("label", "", "Новое время"), d = el("input"), t = el("input"), ok = el("button", "btn f", "Сохранить");
    d.type = "date"; d.value = b.date; t.type = "time"; t.step = 900; t.value = b.time; ok.type = "button";
    l1.appendChild(d); l2.appendChild(t); e.appendChild(l1); e.appendChild(l2); e.appendChild(ok); c.appendChild(e);
    ok.onclick = function () { ok.disabled = true; api("move", "POST", { id: b.id, date: d.value, time: t.value }).then(function (r) { ok.disabled = false; r.j.ok ? (msg("Запись перенесена."), load()) : msg(ERR[r.j.error] || "Не удалось перенести.", true); }); };
  }

  $("#go").onclick = function () {
    $("#lerr").textContent = ""; var k = $("#key").value.trim(); if (!k) return;
    api("login", "POST", { key: k }).then(function (r) { $("#key").value = ""; if (r.j.ok) { msg(""); load(); } else $("#lerr").textContent = ERR[r.j.error] || "Не удалось войти."; });
  };
  $("#key").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#go").onclick(); });
  $("#logout").onclick = function () { api("logout").then(function () { items = []; view(false); }); };
  document.querySelectorAll(".tabs button").forEach(function (b) { b.onclick = function () { document.querySelectorAll(".tabs button").forEach(function (x) { x.classList.remove("on"); }); b.classList.add("on"); filter = b.dataset.f; draw(); }; });
  var dl = $("#svcs"); SERVICES.forEach(function (s) { var o = document.createElement("option"); o.value = s; dl.appendChild(o); });
  $("#addBtn").onclick = function () { var f = $("#addForm"); f.hidden = !f.hidden; if (!f.hidden) { f.date.min = ""; f.date.value = almaty(); f.name.focus(); } };
  $("#addCancel").onclick = function () { $("#addForm").hidden = true; };
  $("#addForm").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = {}; ["name", "phone", "service", "date", "time", "message"].forEach(function (k) { data[k] = f[k].value; });
    api("add", "POST", data).then(function (r) { if (r.j.ok) { f.reset(); f.hidden = true; msg("Запись добавлена. Время закрыто на сайте и попало в календарь."); load(); } else msg(ERR[r.j.error] || "Не удалось сохранить.", true); });
  });
  load();
})();
