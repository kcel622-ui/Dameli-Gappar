(function(){'use strict';
var $=function(s){return document.querySelector(s)},items=[];
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var CLD=/^https:\/\/res\.cloudinary\.com\//;
function tr(url,t){url=url||'';return CLD.test(url)&&url.indexOf('/upload/')>0?url.replace('/upload/','/upload/'+t+'/'):url}
function thumb(x){return x.type==='video'?tr(x.url,'so_0,w_480,h_480,c_fill').replace(/\.[a-z0-9]+(\?.*)?$/i,'.jpg'):tr(x.url,'w_480,h_480,c_fill,q_auto,f_auto')}
function plain(x){return x.type==='video'?thumb(x).replace(/w_480,h_480,c_fill/,'w_640,c_limit'):tr(x.url,'w_640,c_limit,q_auto,f_auto')}
function full(x){return tr(x.url,'w_1800,q_auto,f_auto')}
function capOf(x){return {kicker:x.metadataSet===true?(x.label||''):'',title:x.title||'',text:x.description||''}}
/* ---------- полноэкранный просмотр как в «Фото» на iPhone ---------- */
var vw=$('#viewer'),strip=$('#vStrip'),vcap=$('#vCap'),vcount=$('#vCount'),cur=0,lastFocus=null,vopen=false,z={s:1,x:0,y:0},raf=0;
function slide(i){return strip.children[i]}
function fill(i){var sl=slide(i),x=items[i];if(!sl||!x||sl.dataset.ready)return;sl.dataset.ready='1';
 if(x.type==='video'){var v=document.createElement('video');v.src=x.url;v.controls=true;v.playsInline=true;v.preload='metadata';v.setAttribute('aria-label','Видео из портфолио');sl.appendChild(v)}
 else{var im=document.createElement('img');im.src=full(x);im.alt='';im.draggable=false;sl.appendChild(im)}}
function ensure(i){for(var k=i-1;k<=i+1;k++)fill(k)}
function resetZoom(){z={s:1,x:0,y:0};strip.classList.remove('zoomed');var im=strip.querySelectorAll('img');for(var k=0;k<im.length;k++)im[k].style.transform=''}
function applyZoom(){var im=slide(cur)&&slide(cur).querySelector('img');if(!im)return;im.style.transform='translate('+z.x+'px,'+z.y+'px) scale('+z.s+')';strip.classList.toggle('zoomed',z.s>1.01)}
function clampPan(){var w=strip.clientWidth,h=strip.clientHeight,mx=Math.max(0,(z.s-1)*w/2),my=Math.max(0,(z.s-1)*h/2);z.x=Math.max(-mx,Math.min(mx,z.x));z.y=Math.max(-my,Math.min(my,z.y))}
function show(i){cur=i;ensure(i);vcount.textContent=(i+1)+' из '+items.length;
 var c=capOf(items[i]);vcap.innerHTML=(c.kicker?'<span class="v-kick">'+esc(c.kicker)+'</span>':'')+(c.title?'<b>'+esc(c.title)+'</b>':'')+(c.text?'<p>'+esc(c.text)+'</p>':'');vcap.hidden=!(c.kicker||c.title||c.text);
 var vs=strip.querySelectorAll('video');for(var k=0;k<vs.length;k++)if(vs[k].parentNode!==slide(i))vs[k].pause();
 try{vw.dispatchEvent(new CustomEvent('dg:show',{detail:{i:i,item:items[i]}}))}catch(e){}}
function onScroll(){if(raf)return;raf=requestAnimationFrame(function(){raf=0;var w=strip.clientWidth;if(!w)return;var i=Math.round(strip.scrollLeft/w);if(i!==cur&&i>=0&&i<items.length){resetZoom();show(i)}})}
function openViewer(list,i,from){items=list||[];if(!items.length)return;lastFocus=from||document.activeElement;strip.innerHTML='';
 items.forEach(function(){var d=document.createElement('div');d.className='v-slide';strip.appendChild(d)});
 vw.hidden=false;vopen=true;document.documentElement.classList.add('v-open');resetZoom();
 strip.style.scrollBehavior='auto';strip.scrollLeft=i*strip.clientWidth;strip.style.scrollBehavior='';
 show(i);try{history.pushState({v:1},'')}catch(e){}$('#vClose').focus()}
function closeViewer(fromPop){if(!vopen)return;vopen=false;vw.hidden=true;document.documentElement.classList.remove('v-open');
 var vs=strip.querySelectorAll('video');for(var k=0;k<vs.length;k++)vs[k].pause();strip.innerHTML='';
 if(!fromPop&&history.state&&history.state.v){try{history.back()}catch(e){}}
 if(lastFocus&&lastFocus.focus)lastFocus.focus()}
function go(d){var i=cur+d;if(i<0||i>=items.length)return;strip.scrollTo({left:i*strip.clientWidth,behavior:'smooth'})}
strip.addEventListener('scroll',onScroll,{passive:true});
$('#vClose').addEventListener('click',function(){closeViewer(false)});
addEventListener('popstate',function(){if(vopen)closeViewer(true)});
addEventListener('keydown',function(e){if(!vopen)return;if(e.key==='Escape')closeViewer(false);else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1)});
addEventListener('resize',function(){if(vopen){strip.style.scrollBehavior='auto';strip.scrollLeft=cur*strip.clientWidth;strip.style.scrollBehavior=''}});
/* щипок, двойной тап, перетаскивание увеличенного фото, свайп вниз — закрыть */
var t0=null,pinch=null,lastTap=0,drag=null;
function dist(a,b){return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
strip.addEventListener('touchstart',function(e){
 if(e.touches.length===2){pinch={d:dist(e.touches[0],e.touches[1]),s:z.s};t0=null;drag=null;return}
 if(e.touches.length===1){var t=e.touches[0];t0={x:t.clientX,y:t.clientY,t:Date.now()};drag=z.s>1?{x:t.clientX-z.x,y:t.clientY-z.y}:null}
},{passive:true});
strip.addEventListener('touchmove',function(e){
 if(pinch&&e.touches.length===2){e.preventDefault();z.s=Math.max(1,Math.min(4,pinch.s*dist(e.touches[0],e.touches[1])/pinch.d));clampPan();applyZoom();return}
 if(e.touches.length===1&&z.s>1&&drag){e.preventDefault();var t=e.touches[0];z.x=t.clientX-drag.x;z.y=t.clientY-drag.y;clampPan();applyZoom()}
},{passive:false});
strip.addEventListener('touchend',function(e){
 if(pinch){if(e.touches.length<2){pinch=null;if(z.s<1.05){resetZoom()}}return}
 if(!t0||e.changedTouches.length!==1)return;var t=e.changedTouches[0],dx=t.clientX-t0.x,dy=t.clientY-t0.y,moved=Math.abs(dx)+Math.abs(dy);
 if(moved<10&&Date.now()-t0.t<300){var now=Date.now();
  if(now-lastTap<320&&slide(cur)&&slide(cur).querySelector('img')){lastTap=0;if(z.s>1)resetZoom();else{z.s=2.5;var w=strip.clientWidth,h=strip.clientHeight;z.x=(w/2-t.clientX)*1.5;z.y=(h/2-t.clientY)*1.5;clampPan();applyZoom()}}
  else lastTap=now;
 }else if(z.s===1&&dy>110&&Math.abs(dx)<70&&dy>Math.abs(dx)*2){closeViewer(false)}
 t0=null;
},{passive:true});
strip.addEventListener('dblclick',function(e){var im=slide(cur)&&slide(cur).querySelector('img');if(!im)return;if(z.s>1)resetZoom();else{z.s=2.5;z.x=(strip.clientWidth/2-e.clientX)*1.5;z.y=(strip.clientHeight/2-e.clientY)*1.5;clampPan();applyZoom()}});
window.DG={plain:plain,thumb:thumb,full:full,esc:esc,tr:tr,open:openViewer,close:function(){closeViewer(false)}};
})();
