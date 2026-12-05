(function(){
"use strict";
// Фото из макета: img/hero.jpg (670×760) и img/master.jpg (500×548).
var IMG={hero:"img/hero.jpg",master:"img/master.jpg"};
var S=[["Классическое наращивание","13 000"],["Объём 2D","14 000"],["Объём 3D","15 000"],["Объём 4D","16 000"],["Объём 5D","17 000"],["LED","20 000"],["Mega volume","20 000"],["Чужое снятие ресниц","2000"]];
var $=function(s,r){return(r||document).querySelector(s)},$$=function(s,r){return[].slice.call((r||document).querySelectorAll(s))};
function setImg(id,u){if(u)$(id).style.backgroundImage="url('"+u+"')"}
setImg("#imgHero",IMG.hero);setImg("#imgMaster",IMG.master);
// price rows + select
var rows=$("#rows"),sel=$("select[name=service]");
S.forEach(function(s,i){
  var b=document.createElement("button");b.className="row";b.type="button";b.dataset.i=i;
  b.innerHTML="<span></span><em></em>";$("span",b).textContent=s[0];$("em",b).textContent=s[1];rows.appendChild(b);
  var o=document.createElement("option");o.value=s[0];o.textContent=s[0]+" — "+s[1];sel.appendChild(o);
});
var o0=document.createElement("option");o0.value="Консультация";o0.textContent="Пока не знаю — нужна консультация";sel.insertBefore(o0,sel.firstChild);
rows.addEventListener("click",function(e){var r=e.target.closest(".row");if(r)openM("b",S[r.dataset.i][0])});
// header + nav
var hd=$("#hd");function sc(){hd.classList.toggle("s",scrollY>20)}addEventListener("scroll",sc,{passive:true});sc();
$("#bg").addEventListener("click",function(){var o=hd.classList.toggle("open");$$(".mo")[0].style.display=o?"":"none"});
$$("#mn a").forEach(function(a){a.addEventListener("click",function(){hd.classList.remove("open")})});
$("#up").addEventListener("click",function(){scrollTo({top:0,behavior:"smooth"})});
// reveal
var io="IntersectionObserver"in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}})},{threshold:.12,rootMargin:"0px 0px -6% 0px"}):null;
$$(".rv").forEach(function(el){io?io.observe(el):el.classList.add("in")});
// faq accordion (all open as in design, click to collapse)
$$(".q button").forEach(function(b){b.addEventListener("click",function(){
  var q=b.parentNode,c=q.classList.toggle("c");b.setAttribute("aria-expanded",!c);$("i",b).textContent=c?"+":"−"})});
// modal
var md=$("#md"),fm=$("#fm"),mode="b",last=null;
function openM(m,svc){
  mode=m;last=document.activeElement;show("fm");fm.reset();pick={d:"",t:""};$("#er").textContent="";
  var q=m==="q";$("#me").textContent=q?"Вопрос мастеру":"Запись";$("#mt").textContent=q?"Задать вопрос":"Подчеркнуть свой взгляд";
  $("#ls").hidden=q;$("#lt").hidden=q;if(!q){cal=new Date();cal.setDate(1);renderCal();loadBooked().then(renderCal)}$("#msg").required=q;
  if(svc)sel.value=svc;
  md.classList.add("on");document.body.style.overflow="hidden";setTimeout(function(){$("input[name=name]").focus()},350);
}
function closeM(){md.classList.remove("on");document.body.style.overflow="";if(last&&last.focus)last.focus()}
document.addEventListener("click",function(e){var t=e.target.closest("[data-book]");if(t){e.preventDefault();hd.classList.remove("open");openM(t.dataset.book||"b")}});
$("#mx").onclick=$("#oc").onclick=closeM;md.addEventListener("click",function(e){if(e.target===md)closeM()});
addEventListener("keydown",function(e){if(e.key==="Escape"&&md.classList.contains("on"))closeM()});
var ph=$("input[name=phone]");
ph.addEventListener("input",function(){var d=ph.value.replace(/\D/g,"");if(d[0]==="8")d="7"+d.slice(1);if(d&&d[0]!=="7")d="7"+d;d=d.slice(0,11);
  var r=d?"+7":"";if(d.length>1)r+=" "+d.slice(1,4);if(d.length>4)r+=" "+d.slice(4,7);if(d.length>7)r+=" "+d.slice(7,9);if(d.length>9)r+=" "+d.slice(9,11);ph.value=r});
// ---- расписание, занятые слоты, «Моя запись» ----
var SLOTS=["10:00","12:00","14:00","16:00","18:00"],AHEAD=90,TZ=5; // должно совпадать с api/_config.js
var booked={},pick={d:"",t:""},cal=new Date(),mine=[];
var pad=function(n){return("0"+n).slice(-2)},iso=function(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())};
var fmtD=function(d){return d.split("-").reverse().join(".")};
function nowA(){return new Date(Date.now()+TZ*36e5)}
function today(){return nowA().toISOString().slice(0,10)}
function isoPlus(n){return new Date(nowA().getTime()+n*864e5).toISOString().slice(0,10)}
function readMine(){var a=[];try{a=JSON.parse(localStorage.getItem("dg_my")||"[]")}catch(e){}return a.filter(function(m){return m.d>=today()})}
function writeMine(a){mine=a;try{localStorage.setItem("dg_my",JSON.stringify(a))}catch(e){}$("#myLink").hidden=!a.length}
writeMine(readMine());
function taken(d,t){if(booked[d+"T"+t])return true;return d===today()&&+t.slice(0,2)<=nowA().getUTCHours()}
function dayFree(d){return d>=today()&&d<=isoPlus(AHEAD)&&SLOTS.some(function(t){return!taken(d,t)})}
function loadBooked(){booked={};readMine().forEach(function(m){if(m.local)booked[m.d+"T"+m.t]=1});
  return fetch("/api/slots").then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){(j.booked||[]).forEach(function(k){booked[k]=1})}).catch(function(){})}
function renderCal(){
  var y=cal.getFullYear(),m=cal.getMonth(),first=(new Date(y,m,1).getDay()+6)%7,n=new Date(y,m+1,0).getDate(),t0=today();
  var cur=new Date(+t0.slice(0,4),+t0.slice(5,7)-1,1),lim=new Date(+isoPlus(AHEAD).slice(0,4),+isoPlus(AHEAD).slice(5,7)-1,1);
  var s='<div class="ch"><button type="button" data-m="-1" aria-label="Назад"'+(cal<=cur?" disabled":"")+'>←</button><span>'+new Intl.DateTimeFormat("ru",{month:"long",year:"numeric"}).format(cal)+'</span><button type="button" data-m="1" aria-label="Вперёд"'+(cal>=lim?" disabled":"")+'>→</button></div><div class="cg">';
  ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].forEach(function(w){s+="<span>"+w+"</span>"});
  for(var i=0;i<first;i++)s+="<i></i>";
  for(var d=1;d<=n;d++){var k=y+"-"+pad(m+1)+"-"+pad(d);s+='<button type="button" data-d="'+k+'"'+(dayFree(k)?"":" disabled")+(k===pick.d?' class="sel"':"")+(dayFree(k)?"":' title="Нет свободного времени"')+">"+d+"</button>"}
  $("#cal").innerHTML=s+"</div>";
  var ts=pick.d?SLOTS.map(function(t){var x=taken(pick.d,t);return'<button type="button" data-t="'+t+'"'+(x?' disabled title="Занято"':"")+(t===pick.t?' class="sel"':"")+">"+t+"</button>"}).join(""):"<p>Сначала выберите дату</p>";
  $("#ts").innerHTML=ts;
}
$("#lt").addEventListener("click",function(e){
  var b=e.target.closest("button");if(!b||b.disabled)return;
  if(b.dataset.m){cal=new Date(cal.getFullYear(),cal.getMonth()+ +b.dataset.m,1)}
  else if(b.dataset.d){pick={d:b.dataset.d,t:""}}
  else if(b.dataset.t){pick.t=b.dataset.t}
  renderCal();
});
function show(v){["fm","ok","mg"].forEach(function(id){$("#"+id).hidden=id!==v})}
function openMg(){last=document.activeElement;$("#mge").textContent="";renderMg();show("mg");md.classList.add("on");document.body.style.overflow="hidden"}
function renderMg(){
  var box=$("#mgl");box.innerHTML="";
  if(!mine.length){box.innerHTML='<p style="color:var(--mut);font-size:14px">Активных записей нет.</p>';return}
  mine.forEach(function(m){
    var d=document.createElement("div");d.className="it";d.innerHTML="<b></b><span></span><button class=\"btn o\" type=\"button\">Отменить запись <i>×</i></button>";
    $("b",d).textContent=m.service;$("span",d).textContent=fmtD(m.d)+", "+m.t;
    var bt=$("button",d),armed=false;
    bt.addEventListener("click",function(){
      if(!armed){armed=true;bt.firstChild.nodeValue="Подтвердить отмену ";return}
      bt.disabled=true;cancelBk(m).then(function(ok){if(ok){writeMine(mine.filter(function(x){return x.id!==m.id}));renderMg();$("#mge").textContent="Запись отменена, время снова доступно."}else{bt.disabled=false;armed=false;bt.firstChild.nodeValue="Отменить запись ";$("#mge").textContent="Не удалось отменить. Попробуйте ещё раз."}});
    });
    box.appendChild(d);
  });
}
function cancelBk(m){if(m.local)return Promise.resolve(true);
  return fetch("/api/booking?id="+encodeURIComponent(m.id)+"&token="+encodeURIComponent(m.token),{method:"DELETE"}).then(function(r){return r.ok}).catch(function(){return false})}
$("#myLink").addEventListener("click",function(e){e.preventDefault();hd.classList.remove("open");openMg()});
$("#cx").onclick=openMg;$("#mgc").onclick=closeM;
// Заявки отправляются в serverless-функцию /api/booking (см. api/booking.js); если сервер недоступен — сохраняются в браузере.
function save(rec){
  return fetch("/api/booking",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(rec)})
    .then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(r.status===409)return{s:"taken"};if(!r.ok)throw 0;return{s:"ok",id:j.id,token:j.token}})})
    .catch(function(){return{s:"local",id:"l"+Date.now().toString(36)}});
}
fm.addEventListener("submit",function(e){
  e.preventDefault();var f=new FormData(fm),n=(f.get("name")||"").trim(),p=(f.get("phone")||"").replace(/\D/g,""),er=$("#er");
  if(n.length<2){er.textContent="Пожалуйста, укажите имя.";return}
  if(p.length<11){er.textContent="Введите телефон полностью.";return}
  if(mode==="q"&&!(f.get("msg")||"").trim()){er.textContent="Напишите ваш вопрос.";return}
  if(mode!=="q"&&(!pick.d||!pick.t)){er.textContent="Выберите дату и время.";return}
  er.textContent="";var sb=$("#sb");sb.disabled=true;
  var rec={type:mode==="q"?"question":"booking",name:n,phone:"+"+p,service:mode==="q"?"":f.get("service"),date:mode==="q"?"":pick.d,time:mode==="q"?"":pick.t,message:(f.get("msg")||"").trim(),status:"new",createdAt:new Date().toISOString()};
  save(rec).then(function(r){
    sb.disabled=false;
    if(r.s==="taken"){er.textContent="Это время только что заняли. Выберите другое.";pick.t="";loadBooked().then(renderCal);return}
    if(mode!=="q"){writeMine(mine.concat([{id:r.id,token:r.token||"",d:rec.date,t:rec.time,service:rec.service,local:r.s==="local"}]))}
    show("ok");$("#cx").hidden=mode==="q";
    $("#okt").textContent="Спасибо, "+n+"!";
    $("#okp").textContent="Заявка сохранена. Чтобы мастер увидел её сразу, отправьте её в WhatsApp — текст уже готов.";
    var L=[mode==="q"?"Вопрос с сайта DAMELI GAPPAR":"Новая запись на сайте DAMELI GAPPAR","Имя: "+rec.name,"Телефон: "+rec.phone];
    if(mode!=="q"){L.push("Процедура: "+rec.service,"Дата: "+fmtD(rec.date),"Время: "+rec.time)}
    if(rec.message)L.push((mode==="q"?"Вопрос: ":"Комментарий: ")+rec.message);
    $("#wa").href="https://wa.me/77713665888?text="+encodeURIComponent(L.join("\n"));
  });
});
})();
