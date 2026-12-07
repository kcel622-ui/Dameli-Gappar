// Первый экран: лёгкий параллакс при прокрутке и движение карточки с глазом за курсором. Без внешних библиотек.
(function(){"use strict";
if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
var els=[].slice.call(document.querySelectorAll(".px")),card=document.querySelector(".eyecard"),stage=document.querySelector(".stage");
var sy=0,mx=0,my=0,tick=false;
function paint(){tick=false;var y=Math.min(sy,800);els.forEach(function(el){var k=+el.dataset.k||0;el.style.setProperty("--y",(y*k/100+(el===card?my*-8:0))+"px")});}
function req(){if(!tick){tick=true;requestAnimationFrame(paint)}}
addEventListener("scroll",function(){sy=window.scrollY;req()},{passive:true});
if(stage&&matchMedia("(pointer:fine)").matches)stage.addEventListener("pointermove",function(e){var r=stage.getBoundingClientRect();mx=(e.clientX-r.left)/r.width-.5;my=(e.clientY-r.top)/r.height-.5;req()});
})();
