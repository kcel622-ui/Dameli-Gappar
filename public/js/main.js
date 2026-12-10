(function(){
"use strict";
// Услуги: [название (как в api/_config.js), цена, короткое описание для прайса]
var S=[["LED наращивание (любой объём)","20 000","Классика или объём — на ваш выбор. Эффект, изгиб и длина подбираются под форму глаз."],["Чужое снятие ресниц","2 000","Бережное снятие наращивания, сделанного другим мастером."]];
var $=function(s,r){return(r||document).querySelector(s)},$$=function(s,r){return[].slice.call((r||document).querySelectorAll(s))};
// price rows + select
var rows=$("#rows"),sel=$("select[name=service]");
S.forEach(function(s,i){
  var b=document.createElement("button");b.className="row";b.type="button";b.dataset.i=i;
  b.innerHTML='<u></u><span><span class="rn"></span><small class="rd"></small></span><b></b><em></em><i aria-hidden="true">↗</i>';$("u",b).textContent=("0"+(i+1)).slice(-2);$(".rn",b).textContent=s[0];$(".rd",b).textContent=s[2]||"";$("em",b).innerHTML=s[1]+"<small>₸</small>";b.setAttribute("aria-label","Записаться: "+s[0]+", "+s[1]+" тенге");rows.appendChild(b);
  var o=document.createElement("option");o.value=s[0];o.textContent=s[0]+" — "+s[1];sel.appendChild(o);
});
var o0=document.createElement("option");o0.value="Консультация";o0.textContent="Пока не знаю — нужна консультация";sel.insertBefore(o0,sel.firstChild);
rows.addEventListener("click",function(e){var r=e.target.closest(".row");if(r)openM("b",S[r.dataset.i][0])});
// header + nav
var hd=$("#hd");function sc(){hd.classList.toggle("s",scrollY>20)}addEventListener("scroll",sc,{passive:true});sc();
function menu(o){hd.classList.toggle("open",o);$("#bg").setAttribute("aria-expanded",String(o));$("#bg").setAttribute("aria-label",o?"Закрыть меню":"Меню");document.body.classList.toggle("menu-open",o)}
$("#bg").addEventListener("click",function(){menu(!hd.classList.contains("open"))});
$$("#mn a").forEach(function(a){a.addEventListener("click",function(){menu(false)})});
addEventListener("keydown",function(e){if(e.key==="Escape"&&hd.classList.contains("open")){menu(false);$("#bg").focus()}});
addEventListener("resize",function(){if(innerWidth>1080&&hd.classList.contains("open"))menu(false)});
$("#up").addEventListener("click",function(){scrollTo({top:0,behavior:"smooth"})});
// reveal
var io="IntersectionObserver"in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}})},{threshold:.12,rootMargin:"0px 0px -6% 0px"}):null;
$$(".rv").forEach(function(el){io?io.observe(el):el.classList.add("in")});
// faq accordion (all open as in design, click to collapse)
$$(".q button").forEach(function(b){b.addEventListener("click",function(){
  var q=b.parentNode,c=q.classList.toggle("c");b.setAttribute("aria-expanded",!c);$("i",b).textContent=c?"+":"−"})});
// modal
var md=$("#md"),fm=$("#fm"),mode="b",last=null,PAY_SVC=S[0][0]; // услуга с предоплатой (должна совпадать с PREPAY.service в api/_config.js; сумму и ссылку сервер присылает сам)
function syncPay(){var on=mode==="b"&&sel.value===PAY_SVC;$("#pn").hidden=!on;$("#sb").firstChild.nodeValue=mode==="r"?"Перенести запись ":on?"Перейти к оплате ":"Отправить заявку "}
sel.addEventListener("change",syncPay);
function openM(m,svc){
  mode=m;last=document.activeElement;show("fm");fm.reset();pick={d:"",t:""};$("#er").textContent="";
  var q=m==="q",r=m==="r";$("#me").textContent=q?"Вопрос мастеру":r?"Перенос записи":"Запись";var mt=$("#mt");if(q||r){mt.className="mt plain";mt.textContent=q?"Задать вопрос":"Новое время записи"}else{mt.className="mt";mt.innerHTML='<span class="a">Свободные</span><span class="b">окошки</span>'}
  $("#ls").hidden=q;$("#lt").hidden=q;if(!q){var t=today();cal=new Date(+t.slice(0,4),+t.slice(5,7)-1,1);renderCal();loadBooked().then(renderCal)}$("#msg").required=q;$("#fields").hidden=r;$("#sb").firstChild.nodeValue=r?"Перенести запись ":"Отправить заявку ";
  if(svc)sel.value=svc;syncPay();
  md.classList.add("on");document.body.style.overflow="hidden";if(innerWidth>820&&!r)setTimeout(function(){$("input[name=name]").focus()},350);
}
function closeM(){md.classList.remove("on");document.body.style.overflow="";if(last&&last.focus)last.focus()}
document.addEventListener("click",function(e){var t=e.target.closest("[data-book]");if(t){e.preventDefault();menu(false);openM(t.dataset.book||"b",t.dataset.svc);if(t.dataset.note)$("#msg").value=t.dataset.note}});
$("#mx").onclick=$("#oc").onclick=closeM;md.addEventListener("click",function(e){if(e.target===md)closeM()});
addEventListener("keydown",function(e){if(e.key==="Escape"&&md.classList.contains("on"))closeM()});
var ph=$("input[name=phone]");
ph.addEventListener("input",function(){var d=ph.value.replace(/\D/g,"");if(d[0]==="8")d="7"+d.slice(1);if(d&&d[0]!=="7")d="7"+d;d=d.slice(0,11);
  var r=d?"+7":"";if(d.length>1)r+=" "+d.slice(1,4);if(d.length>4)r+=" "+d.slice(4,7);if(d.length>7)r+=" "+d.slice(7,9);if(d.length>9)r+=" "+d.slice(9,11);ph.value=r});
// ---- расписание, занятые слоты, «Моя запись» ----
var SLOTS=["10:30","13:00","15:00","17:00"],OFF=[0,6],AHEAD=90,TZ=5; // должно совпадать с api/_config.js (OFF: 0 = вс, 6 = сб)
var booked={},pick={d:"",t:""},cal=new Date(),mine=[];
var pad=function(n){return("0"+n).slice(-2)},iso=function(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())};
var fmtD=function(d){return d.split("-").reverse().join(".")};
function nowA(){return new Date(Date.now()+TZ*36e5)}
function today(){return nowA().toISOString().slice(0,10)}
function isoPlus(n){return new Date(nowA().getTime()+n*864e5).toISOString().slice(0,10)}
function readMine(){var a=[];try{a=JSON.parse(localStorage.getItem("dg_my")||"[]")}catch(e){}return a.filter(function(m){return m.d>=today()&&!(m.pay==="hold"&&m.until&&m.until+60000<Date.now())})}
function writeMine(a){mine=a;try{localStorage.setItem("dg_my",JSON.stringify(a))}catch(e){}$("#myLink").hidden=!a.length}
writeMine(readMine());
function isOff(d){return OFF.indexOf(new Date(d+"T00:00:00Z").getUTCDay())>-1}
function mins(t){return+t.slice(0,2)*60+ +t.slice(3,5)}
function past(d,t){var n=nowA();return d===today()&&mins(t)<=n.getUTCHours()*60+n.getUTCMinutes()}
function taken(d,t){return!!booked[d+"T"+t]||past(d,t)}
function dayFree(d){return!isOff(d)&&d>=today()&&d<=isoPlus(AHEAD)&&SLOTS.some(function(t){return!taken(d,t)})}
function loadBooked(){booked={};readMine().forEach(function(m){if(m.local)booked[m.d+"T"+m.t]=1});
  return fetch("/api/slots").then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){(j.booked||[]).forEach(function(k){booked[k]=1})}).catch(function(){})}
function renderCal(){
  if(pick.d&&pick.t&&taken(pick.d,pick.t))pick.t=""; // выбранное время успели занять — снимаем выбор
  var y=cal.getFullYear(),m=cal.getMonth(),first=(new Date(y,m,1).getDay()+6)%7,n=new Date(y,m+1,0).getDate(),t0=today(),a=isoPlus(AHEAD);
  var cur=new Date(+t0.slice(0,4),+t0.slice(5,7)-1,1),lim=new Date(+a.slice(0,4),+a.slice(5,7)-1,1);
  var mn=new Intl.DateTimeFormat("ru",{month:"long"}).format(cal);mn=mn.charAt(0).toUpperCase()+mn.slice(1);
  var s='<div class="ch"><button type="button" data-m="-1" aria-label="Предыдущий месяц"'+(cal<=cur?" disabled":"")+'>‹</button><button type="button" data-m="1" aria-label="Следующий месяц"'+(cal>=lim?" disabled":"")+'>›</button><span class="mo">'+mn+'<small>'+y+'</small></span></div><div class="cg">';
  ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].forEach(function(w,i){s+="<span"+(OFF.indexOf((i+1)%7)>-1?' class="we"':"")+">"+w+"</span>"});
  for(var i=0;i<first;i++)s+="<i></i>";
  for(var d=1;d<=n;d++){var k=y+"-"+pad(m+1)+"-"+pad(d),fr=dayFree(k),wk=isOff(k);s+='<button type="button" data-d="'+k+'"'+(fr?"":' disabled title="'+(wk?"Выходной":"Нет свободного времени")+'"')+(wk?' class="wk"':k===pick.d?' class="sel"':"")+">"+d+"</button>"}
  $("#cal").innerHTML=s+'</div><p class="cf"><span>свободные даты</span><em>выходные: сб, вс</em></p>';
  $("#ts").innerHTML=pick.d?SLOTS.map(function(t){var x=taken(pick.d,t);return'<button type="button" data-t="'+t+'"'+(x?' disabled title="Занято"':"")+(t===pick.t?' class="sel"':"")+">"+t+"</button>"}).join(""):"<p>Выберите дату в календаре или ближайшее окошко</p>";
  renderNx();
}
function renderNx(){
  // Показываем ближайшие рабочие дни. Занятое время остаётся в списке, но зачёркнуто и недоступно для выбора.
  var h="",free=0,rows=0;
  for(var i=0;i<=AHEAD&&free<4&&rows<8;i++){
    var k=isoPlus(i);if(isOff(k))continue;
    var list=SLOTS.filter(function(t){return!past(k,t)});if(!list.length)continue;
    if(list.some(function(t){return!booked[k+"T"+t]}))free++;
    rows++;
    h+='<div class="nr"><span class="nd">'+k.slice(8)+"."+k.slice(5,7)+'</span><span class="nt">'+list.map(function(t){
      return booked[k+"T"+t]?'<button type="button" class="bk" disabled aria-disabled="true" title="Это время уже занято">'+t+'</button>'
        :'<button type="button" data-nd="'+k+'" data-t="'+t+'"'+(k===pick.d&&t===pick.t?' class="sel"':"")+">"+t+"</button>"}).join("")+"</span></div>"}
  $("#nx").innerHTML=h;
}
// Пока открыто окно записи, занятое время обновляется само — чтобы клиент не выбрал то, что только что заняли другие.
function refreshBooked(){if(md.classList.contains("on")&&!fm.hidden&&mode!=="q")loadBooked().then(renderCal).catch(function(){})}
setInterval(refreshBooked,15000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)refreshBooked()});
$("#lt").addEventListener("click",function(e){
  var b=e.target.closest("button");if(!b||b.disabled)return;
  if(b.dataset.m){cal=new Date(cal.getFullYear(),cal.getMonth()+ +b.dataset.m,1)}
  else if(b.dataset.nd){pick={d:b.dataset.nd,t:b.dataset.t};cal=new Date(+pick.d.slice(0,4),+pick.d.slice(5,7)-1,1)}
  else if(b.dataset.d){pick={d:b.dataset.d,t:""}}
  else if(b.dataset.t){pick.t=b.dataset.t}
  renderCal();
});
function show(v){["fm","ok","mg","py"].forEach(function(id){$("#"+id).hidden=id!==v})}
var resM=null;
function openMg(){last=document.activeElement;$("#mge").textContent="";renderMg();show("mg");md.classList.add("on");document.body.style.overflow="hidden"}
function renderMg(){
  var box=$("#mgl");box.innerHTML="";
  if(!mine.length){box.innerHTML='<p style="color:var(--mut);font-size:14px">Активных записей нет.</p>';return}
  mine.forEach(function(m){
    var d=document.createElement("div");d.className="it";d.innerHTML="<b></b><span></span><button class=\"btn mv\" type=\"button\">Перенести запись <i>↗</i></button><button class=\"btn o cn\" type=\"button\">Отменить запись <i>×</i></button>";
    $("b",d).textContent=m.service;$("span",d).textContent=fmtD(m.d)+", "+m.t;
    var bt=$(".cn",d),armed=false,mvb=$(".mv",d);
    if(m.pay==="hold"){$("span",d).textContent+=" · ожидает предоплаты";mvb.firstChild.nodeValue="Продолжить оплату ";mvb.addEventListener("click",function(){openPay(m)})}
    else{if(m.pay==="review")$("span",d).textContent+=" · ждёт проверки оплаты";mvb.addEventListener("click",function(){resM=m;openM("r")})}
    bt.addEventListener("click",function(){
      if(!armed){armed=true;bt.firstChild.nodeValue="Подтвердить отмену ";return}
      bt.disabled=true;cancelBk(m).then(function(ok){if(ok){writeMine(mine.filter(function(x){return x.id!==m.id}));renderMg();$("#mge").textContent="Запись отменена, время снова доступно."}else{bt.disabled=false;armed=false;bt.firstChild.nodeValue="Отменить запись ";$("#mge").textContent="Не удалось отменить. Попробуйте ещё раз."}});
    });
    box.appendChild(d);
  });
}
function cancelBk(m){
  if(m.local)return Promise.resolve(true);
  var url="/api/booking?id="+encodeURIComponent(m.id)+"&token="+encodeURIComponent(m.token);
  // Повторяем только сетевые/временные ошибки. Успешный ответ сервера идемпотентен.
  function attempt(n){
    return fetch(url,{method:"DELETE",headers:{"Accept":"application/json"}}).then(function(r){
      return r.json().catch(function(){return{}}).then(function(j){
        if(r.ok)return true;
        if((r.status===429||r.status>=500)&&n<3)return new Promise(function(resolve){setTimeout(resolve,500*n)}).then(function(){return attempt(n+1)});
        return false;
      });
    }).catch(function(){
      if(n>=3)return false;
      return new Promise(function(resolve){setTimeout(resolve,500*n)}).then(function(){return attempt(n+1)});
    });
  }
  return attempt(1);
}
$("#myLink").addEventListener("click",function(e){e.preventDefault();menu(false);openMg()});
$("#cx").onclick=openMg;$("#mgc").onclick=closeM;
// Заявки отправляются в serverless-функцию /api/booking (см. api/booking.js); если сервер недоступен — сохраняются в браузере.
function save(rec){
  return fetch("/api/booking",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(rec)})
    .then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(r.status===409)return{s:"taken"};if(r.status===429)return{s:"limit",e:j.error};if(!r.ok)throw 0;return{s:"ok",id:j.id,token:j.token,pay:j.prepay}})})
    .catch(function(){return{s:"local",id:"l"+Date.now().toString(36)}});
}
function resched(er){
  if(!pick.d||!pick.t){er.textContent="Выберите новую дату и время.";return}
  if(taken(pick.d,pick.t)){er.textContent="Это время уже занято. Выберите другое.";pick.t="";renderCal();return}
  var m=resM;if(!m)return;er.textContent="";var sb=$("#sb");sb.disabled=true;
  function done(){m.d=pick.d;m.t=pick.t;writeMine(mine.slice());sb.disabled=false;show("ok");$("#cx").hidden=false;$("#wa").hidden=true;
    $("#okt").textContent="Запись перенесена";$("#okp").textContent="Новое время: "+fmtD(m.d)+", "+m.t+". Мастер получил уведомление."}
  if(m.local){done();return}
  fetch("/api/booking?id="+encodeURIComponent(m.id)+"&token="+encodeURIComponent(m.token),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({date:pick.d,time:pick.t})})
    .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
      if(r.ok){done();return}sb.disabled=false;
      if(r.status===409&&j.error==="taken"){er.textContent="Это время только что заняли. Выберите другое.";pick.t="";loadBooked().then(renderCal);return}
      if(r.status===409||r.status===403){er.textContent="Запись не найдена или уже отменена.";writeMine(mine.filter(function(x){return x.id!==m.id}));return}
      er.textContent="Не удалось перенести запись. Попробуйте ещё раз."})})
    .catch(function(){sb.disabled=false;er.textContent="Нет связи с сервером. Попробуйте ещё раз."});
}
// ---- предоплата через Kaspi Pay (обычная ссылка, без API): оплату подтверждает владелец вручную ----
var payM=null,KASPI=/^https:\/\/pay\.kaspi\.kz\//;
function hhmm(ms){return new Date(ms+TZ*36e5).toISOString().slice(11,16)}
function openPay(m){
  payM=m;last=last||document.activeElement;show("py");md.classList.add("on");document.body.style.overflow="hidden";
  if(m.url&&KASPI.test(m.url))$("#kp").href=m.url;
  $("#pyd").textContent=fmtD(m.d)+", "+m.t+(m.until?" · время закреплено за вами до "+hhmm(m.until):"");
  $("#pye").textContent="";$("#pdn").disabled=false;
}
$("#pdn").addEventListener("click",function(){
  var m=payM,er=$("#pye"),b=$("#pdn");if(!m)return;er.textContent="";b.disabled=true;
  fetch("/api/booking?action=paid&id="+encodeURIComponent(m.id)+"&token="+encodeURIComponent(m.token),{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"})
    .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
      if(r.ok){m.pay="review";writeMine(mine.slice());show("ok");$("#cx").hidden=false;$("#wa").hidden=true;
        $("#okt").textContent="Спасибо!";$("#okp").textContent="Мы получили информацию об оплате. Владелец проверит поступление средств и подтвердит вашу запись.";return}
      b.disabled=false;
      if(r.status===409&&j.error==="taken"){writeMine(mine.filter(function(x){return x.id!==m.id}));show("ok");$("#cx").hidden=true;$("#wa").hidden=false;
        $("#okt").textContent="Это время уже занято";$("#okp").textContent="Время закреплено за вами на ограниченный срок и успело освободиться. Если вы уже оплатили, напишите мастеру в WhatsApp — вернём предоплату или подберём другое время.";
        $("#wa").href="https://wa.me/77713665888?text="+encodeURIComponent("Здравствуйте! Я оплатил предоплату 5 000 ₸ на сайте за запись "+fmtD(m.d)+" "+m.t+", но время оказалось занято. Помогите, пожалуйста.");return}
      if(r.status===403||r.status===409){writeMine(mine.filter(function(x){return x.id!==m.id}));er.textContent="Запись не найдена или уже отменена. Выберите время заново.";return}
      er.textContent="Не удалось отправить. Попробуйте ещё раз."})})
    .catch(function(){b.disabled=false;er.textContent="Нет связи с сервером. Попробуйте ещё раз."});
});
$("#pbk").addEventListener("click",function(){
  var m=payM;if(!m)return;$("#pbk").disabled=true;
  cancelBk(m).then(function(ok){$("#pbk").disabled=false;if(ok){writeMine(mine.filter(function(x){return x.id!==m.id}));closeM()}else $("#pye").textContent="Не удалось отказаться. Попробуйте ещё раз."});
});
fm.addEventListener("submit",function(e){
  e.preventDefault();if(mode==="r"){resched($("#er"));return}var f=new FormData(fm),n=(f.get("name")||"").trim(),p=(f.get("phone")||"").replace(/\D/g,""),er=$("#er");
  if(n.length<2){er.textContent="Пожалуйста, укажите имя.";return}
  if(p.length<11){er.textContent="Введите телефон полностью.";return}
  if(mode==="q"&&!(f.get("msg")||"").trim()){er.textContent="Напишите ваш вопрос.";return}
  if(mode!=="q"&&(!pick.d||!pick.t)){er.textContent="Выберите дату и время.";return}
  if(mode!=="q"&&taken(pick.d,pick.t)){er.textContent="Это время уже занято. Выберите другое.";pick.t="";renderCal();return}
  er.textContent="";var sb=$("#sb");sb.disabled=true;
  var rec={type:mode==="q"?"question":"booking",name:n,phone:"+"+p,service:mode==="q"?"":f.get("service"),date:mode==="q"?"":pick.d,time:mode==="q"?"":pick.t,message:(f.get("msg")||"").trim(),website:f.get("website")||"",status:"new",createdAt:new Date().toISOString()};
  save(rec).then(function(r){
    sb.disabled=false;
    if(r.s==="limit"){er.textContent=r.e==="too_many_active"?"На этот номер уже оформлено максимальное число записей. Позвоните мастеру, чтобы записаться ещё.":"Слишком много попыток. Попробуйте позже или позвоните мастеру.";return}
    if(r.s==="taken"){er.textContent="Это время только что заняли. Выберите другое.";pick.t="";loadBooked().then(renderCal);return}
    if(mode!=="q"&&rec.service===PAY_SVC){ // услуга с предоплатой: сначала оплата, запись попадёт к мастеру после «Я оплатил»
      if(r.s==="local"||!r.pay){er.textContent="Нет связи с сервером. Попробуйте ещё раз.";return}
      var pm={id:r.id,token:r.token,d:rec.date,t:rec.time,service:rec.service,local:false,pay:"hold",until:Date.parse(r.pay.until),url:r.pay.url};
      writeMine(mine.concat([pm]));openPay(pm);return}
    if(mode!=="q"){writeMine(mine.concat([{id:r.id,token:r.token||"",d:rec.date,t:rec.time,service:rec.service,local:r.s==="local"}]))}
    show("ok");$("#cx").hidden=mode==="q";$("#wa").hidden=false;
    $("#okt").textContent="Спасибо, "+n+"!";
    $("#okp").textContent="Заявка сохранена. Чтобы мастер увидел её сразу, отправьте её в WhatsApp — текст уже готов.";
    var L=[mode==="q"?"Вопрос с сайта DAMELI GAPPAR":"Новая запись на сайте DAMELI GAPPAR","Имя: "+rec.name,"Телефон: "+rec.phone];
    if(mode!=="q"){L.push("Процедура: "+rec.service,"Дата: "+fmtD(rec.date),"Время: "+rec.time)}
    if(rec.message)L.push((mode==="q"?"Вопрос: ":"Комментарий: ")+rec.message);
    $("#wa").href="https://wa.me/77713665888?text="+encodeURIComponent(L.join("\n"));
  });
});
})();
