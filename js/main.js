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
  mode=m;last=document.activeElement;fm.hidden=false;$("#ok").hidden=true;fm.reset();$("#er").textContent="";
  var q=m==="q";$("#me").textContent=q?"Вопрос мастеру":"Запись";$("#mt").textContent=q?"Задать вопрос":"Подчеркнуть свой взгляд";
  $("#ls").hidden=q;$("#lt").hidden=q;$("#msg").required=q;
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
var dt=$("input[name=date]");dt.min=new Date().toISOString().slice(0,10);
// Заявки отправляются в serverless-функцию /api/booking (см. api/booking.js); если сервер недоступен — сохраняются в браузере.
function save(rec){
  return fetch("/api/booking",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(rec)})
    .then(function(r){if(!r.ok)throw 0;return"server"})
    .catch(function(){
      try{var a=JSON.parse(localStorage.getItem("bookings")||"[]");a.push(rec);localStorage.setItem("bookings",JSON.stringify(a))}catch(e){}
      return"local";
    });
}
fm.addEventListener("submit",function(e){
  e.preventDefault();var f=new FormData(fm),n=(f.get("name")||"").trim(),p=(f.get("phone")||"").replace(/\D/g,""),er=$("#er");
  if(n.length<2){er.textContent="Пожалуйста, укажите имя.";return}
  if(p.length<11){er.textContent="Введите телефон полностью.";return}
  if(mode==="q"&&!(f.get("msg")||"").trim()){er.textContent="Напишите ваш вопрос.";return}
  er.textContent="";var sb=$("#sb");sb.disabled=true;
  var rec={type:mode==="q"?"question":"booking",name:n,phone:"+"+p,service:mode==="q"?"":f.get("service"),date:mode==="q"?"":f.get("date")||"",time:mode==="q"?"":f.get("time")||"",message:(f.get("msg")||"").trim(),status:"new",createdAt:new Date().toISOString()};
  save(rec).then(function(){sb.disabled=false;fm.hidden=true;$("#ok").hidden=false;
    $("#okt").textContent="Спасибо, "+n+"!";$("#okp").textContent="Заявка сохранена. Чтобы мастер увидел её сразу, отправьте её в WhatsApp — текст уже готов.";
    var L=[mode==="q"?"Вопрос с сайта DAMELI GAPPAR":"Новая запись на сайте DAMELI GAPPAR","Имя: "+rec.name,"Телефон: "+rec.phone];
    if(mode!=="q"){L.push("Процедура: "+rec.service);if(rec.date)L.push("Дата: "+rec.date.split("-").reverse().join("."));if(rec.time)L.push("Время: "+rec.time)}
    if(rec.message)L.push((mode==="q"?"Вопрос: ":"Комментарий: ")+rec.message);
    $("#wa").href="https://wa.me/77713665888?text="+encodeURIComponent(L.join("\n"))});
});
})();
