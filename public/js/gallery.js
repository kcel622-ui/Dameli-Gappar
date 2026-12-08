(function(){'use strict';
var $=function(s){return document.querySelector(s)};
var grid=$('#galleryGrid'),status=$('#galleryStatus'),itemsCache=[],isAdmin=false;
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var CLD=/^https:\/\/res\.cloudinary\.com\//;
function tr(url,t){url=url||'';return CLD.test(url)&&url.indexOf('/upload/')>0?url.replace('/upload/','/upload/'+t+'/'):url}
function thumb(x){return x.type==='video'?tr(x.url,'so_0,w_480,h_480,c_fill').replace(/\.[a-z0-9]+(\?.*)?$/i,'.jpg'):tr(x.url,'w_480,h_480,c_fill,q_auto,f_auto')}
function full(x){return tr(x.url,'w_1800,q_auto,f_auto')}
function capOf(x){return {kicker:x.metadataSet===true?(x.label||''):'',title:x.title||'',text:x.description||''}}
function render(items){
 itemsCache=items||[];grid.innerHTML='';
 if(!itemsCache.length){grid.innerHTML='<div class="gallery-empty"><span>✧</span><h3>История достижений пополняется</h3><p>Здесь появятся награды, кубки и важные моменты профессионального пути мастера.</p></div>';$('#galleryCount').textContent='';buildAdmin();return}
 itemsCache.forEach(function(x,i){
  var b=document.createElement('button');b.type='button';b.className='ph'+(x.type==='video'?' is-video':'');b.setAttribute('aria-label',(x.type==='video'?'Видео ':'Фото ')+(i+1)+' из '+itemsCache.length);
  var im=document.createElement('img');im.src=thumb(x);im.alt='';im.decoding='async';im.width=240;im.height=240;if(i>11)im.loading='lazy';else im.setAttribute('fetchpriority',i<6?'high':'auto');
  b.appendChild(im);
  if(x.type==='video'){var pl=document.createElement('span');pl.className='ph-play';pl.setAttribute('aria-hidden','true');pl.textContent='▶';b.appendChild(pl)}
  b.addEventListener('click',function(){openViewer(i,b)});
  grid.appendChild(b);
 });
 var ph=itemsCache.filter(function(x){return x.type!=='video'}).length,vd=itemsCache.length-ph,t=[];
 if(ph)t.push(ph+' '+(ph%10===1&&ph%100!==11?'фото':'фото'));if(vd)t.push(vd+' '+(vd%10===1&&vd%100!==11?'видео':'видео'));
 $('#galleryCount').textContent=t.join(', ');
 buildAdmin();
}
/* ---------- полноэкранный просмотр как в «Фото» на iPhone ---------- */
var vw=$('#viewer'),strip=$('#vStrip'),vcap=$('#vCap'),vcount=$('#vCount'),cur=0,lastFocus=null,vopen=false,z={s:1,x:0,y:0},raf=0;
function slide(i){return strip.children[i]}
function fill(i){var sl=slide(i),x=itemsCache[i];if(!sl||!x||sl.dataset.ready)return;sl.dataset.ready='1';
 if(x.type==='video'){var v=document.createElement('video');v.src=x.url;v.controls=true;v.playsInline=true;v.preload='metadata';v.setAttribute('aria-label','Видео из портфолио');sl.appendChild(v)}
 else{var im=document.createElement('img');im.src=full(x);im.alt='';im.draggable=false;sl.appendChild(im)}}
function ensure(i){for(var k=i-1;k<=i+1;k++)fill(k)}
function resetZoom(){z={s:1,x:0,y:0};strip.classList.remove('zoomed');var im=strip.querySelectorAll('img');for(var k=0;k<im.length;k++)im[k].style.transform=''}
function applyZoom(){var im=slide(cur)&&slide(cur).querySelector('img');if(!im)return;im.style.transform='translate('+z.x+'px,'+z.y+'px) scale('+z.s+')';strip.classList.toggle('zoomed',z.s>1.01)}
function clampPan(){var w=strip.clientWidth,h=strip.clientHeight,mx=Math.max(0,(z.s-1)*w/2),my=Math.max(0,(z.s-1)*h/2);z.x=Math.max(-mx,Math.min(mx,z.x));z.y=Math.max(-my,Math.min(my,z.y))}
function show(i){cur=i;ensure(i);vcount.textContent=(i+1)+' из '+itemsCache.length;
 var c=capOf(itemsCache[i]);vcap.innerHTML=(c.kicker?'<span class="v-kick">'+esc(c.kicker)+'</span>':'')+(c.title?'<b>'+esc(c.title)+'</b>':'')+(c.text?'<p>'+esc(c.text)+'</p>':'');vcap.hidden=!(c.kicker||c.title||c.text);
 var vs=strip.querySelectorAll('video');for(var k=0;k<vs.length;k++)if(vs[k].parentNode!==slide(i))vs[k].pause()}
function onScroll(){if(raf)return;raf=requestAnimationFrame(function(){raf=0;var w=strip.clientWidth;if(!w)return;var i=Math.round(strip.scrollLeft/w);if(i!==cur&&i>=0&&i<itemsCache.length){resetZoom();show(i)}})}
function openViewer(i,from){if(!itemsCache.length)return;lastFocus=from||document.activeElement;strip.innerHTML='';
 itemsCache.forEach(function(){var d=document.createElement('div');d.className='v-slide';strip.appendChild(d)});
 vw.hidden=false;vopen=true;document.documentElement.classList.add('v-open');resetZoom();
 strip.style.scrollBehavior='auto';strip.scrollLeft=i*strip.clientWidth;strip.style.scrollBehavior='';
 show(i);try{history.pushState({v:1},'')}catch(e){}$('#vClose').focus()}
function closeViewer(fromPop){if(!vopen)return;vopen=false;vw.hidden=true;document.documentElement.classList.remove('v-open');
 var vs=strip.querySelectorAll('video');for(var k=0;k<vs.length;k++)vs[k].pause();strip.innerHTML='';
 if(!fromPop&&history.state&&history.state.v){try{history.back()}catch(e){}}
 if(lastFocus&&lastFocus.focus)lastFocus.focus()}
function go(d){var i=cur+d;if(i<0||i>=itemsCache.length)return;strip.scrollTo({left:i*strip.clientWidth,behavior:'smooth'})}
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
/* ---------- управление работами (только мастер) ---------- */
function buildAdmin(){var box=$('#adminList');if(!box)return;box.innerHTML='';if(!isAdmin)return;
 itemsCache.forEach(function(x){
  var row=document.createElement('div');row.className='admin-row';
  var th=document.createElement('img');th.className='admin-thumb';th.src=thumb(x);th.alt='';row.appendChild(th);
  var hasCustom=x.metadataSet===true,title=hasCustom?(x.title||''):(x.title||''),description=hasCustom?(x.description||''):(x.description||''),label=hasCustom?(x.label||''):'';
  var editor=document.createElement('div');editor.className='gallery-admin-editor';
  editor.innerHTML='<label>Заголовок (необязательно)<input class="edit-title" maxlength="100" value="'+esc(title)+'" placeholder="Можно оставить пустым"></label><label>Описание (необязательно)<textarea class="edit-description" maxlength="500" rows="2" placeholder="Можно оставить пустым">'+esc(description)+'</textarea></label><label>Короткая надпись (необязательно)<input class="edit-label" maxlength="80" value="'+esc(label)+'" placeholder="Например: ЗАСЛУГИ МАСТЕРА"></label><div class="gallery-admin-actions"><button class="btn f save-item" type="button">Сохранить</button><button class="btn o delete-item" type="button">Удалить</button></div><p class="gallery-edit-status" role="status"></p>';
  editor.querySelector('.save-item').addEventListener('click',function(){saveItem(x,editor)});
  editor.querySelector('.delete-item').addEventListener('click',function(){deleteItem(x,editor)});
  row.appendChild(editor);box.appendChild(row)})}
function api(url,options){options=options||{};options.credentials='same-origin';options.headers=Object.assign({},options.headers||{},{'x-requested-with':'dg'});return fetch(url,options).then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw new Error(r.status===401?'Ключ доступа истёк. Войдите снова.':(j.error||'Ошибка сервера.'));return j})})}
function load(){return fetch('/api/gallery').then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})}).then(function(j){render(j.items||[]);status.textContent=''}).catch(function(e){grid.innerHTML='<div class="gallery-empty"><span>✧</span><h3>Раздел портфолио временно недоступен</h3><p>'+(e&&e.error==='gallery_storage_not_configured'?'Для публикации фото и видео нужно подключить хранилище Cloudinary.':'Не удалось загрузить материалы. Попробуйте обновить страницу позже.')+'</p></div>'})}
function saveItem(x,editor){var b=editor.querySelector('.save-item'),out=editor.querySelector('.gallery-edit-status');b.disabled=true;out.textContent='Сохраняем…';api('/api/gallery',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({publicId:x.publicId,type:x.type,title:editor.querySelector('.edit-title').value,description:editor.querySelector('.edit-description').value,label:editor.querySelector('.edit-label').value})}).then(function(){out.textContent='Изменения сохранены.';load()}).catch(function(e){out.textContent=e.message||'Не удалось сохранить изменения.'}).finally(function(){b.disabled=false})}
function deleteItem(x,editor){if(!confirm('Удалить эту работу из портфолио? Это действие нельзя отменить.'))return;var b=editor.querySelector('.delete-item'),out=editor.querySelector('.gallery-edit-status');b.disabled=true;out.textContent='Удаляем…';api('/api/gallery',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({publicId:x.publicId,type:x.type})}).then(function(){status.textContent='Материал удалён из портфолио.';load()}).catch(function(e){out.textContent=e.message||'Не удалось удалить материал.';b.disabled=false})}
var hd=$('#hd'),burger=$('#bg');burger.addEventListener('click',function(){var on=hd.classList.toggle('open');burger.setAttribute('aria-expanded',String(on))});document.querySelectorAll('#mn a').forEach(function(a){a.addEventListener('click',function(){hd.classList.remove('open');burger.setAttribute('aria-expanded','false')})});addEventListener('scroll',function(){hd.classList.toggle('s',scrollY>20)},{passive:true});
function unlock(){isAdmin=true;$('#uploadLogin').hidden=true;$('#uploadPanel').hidden=false;$('#galleryAdminHint').hidden=false;render(itemsCache)}
function checkSession(){return fetch('/api/google/status',{credentials:'same-origin',headers:{'x-requested-with':'dg'}}).then(function(r){if(!r.ok)throw new Error(r.status===503?'На сервере не настроен ADMIN_KEY.':r.status===429?'Слишком много попыток. Подождите 15 минут.':'Неверный ключ доступа.');unlock()})}
function validateKey(k){return fetch('/api/admin?action=login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','x-requested-with':'dg'},body:JSON.stringify({key:k})}).then(function(r){if(!r.ok)throw new Error(r.status===503?'На сервере не настроен ADMIN_KEY.':r.status===429?'Слишком много попыток. Подождите 15 минут.':'Неверный ключ доступа.');return checkSession()})}
checkSession().catch(function(){$('#uploadLogin').hidden=false;$('#uploadPanel').hidden=true});
$('#galleryLogin').addEventListener('click',function(){var k=$('#galleryKey').value.trim();if(!k){$('#uploadError').textContent='Введите ключ администратора.';return}$('#uploadError').textContent='Проверяем ключ…';validateKey(k).catch(function(e){$('#uploadError').textContent=e.message||'Не удалось проверить ключ.'})});
var input=$('#mediaFiles'),files=[];input.addEventListener('change',function(){files=Array.prototype.slice.call(input.files||[]);$('#selectedFiles').textContent=files.map(function(f){return f.name+' · '+(f.size/1024/1024).toFixed(1)+' МБ'}).join('\n');$('#uploadButton').disabled=!files.length});
$('#uploadButton').addEventListener('click',async function(){var btn=this;btn.disabled=true;var out=$('#uploadStatus');out.textContent='Подготовка загрузки…';var ok=0;
try{for(var i=0;i<files.length;i++){var f=files[i];if(f.size>50*1024*1024)throw new Error(f.name+': размер больше 50 МБ.');if(!/^image\/(jpeg|png|webp)$|^video\/(mp4|quicktime)$/.test(f.type))throw new Error(f.name+': неподдерживаемый формат.');
var sig=await api('/api/gallery',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});var fd=new FormData();fd.append('file',f);fd.append('api_key',sig.apiKey);fd.append('timestamp',sig.timestamp);fd.append('folder',sig.folder);fd.append('signature',sig.signature);
var type=f.type.indexOf('video/')===0?'video':'image';var up=await fetch('https://api.cloudinary.com/v1_1/'+encodeURIComponent(sig.cloud)+'/'+type+'/upload',{method:'POST',body:fd});var uj=await up.json();if(!up.ok)throw new Error('Не удалось загрузить '+f.name+'.');ok++;out.textContent='Загружено: '+ok+' из '+files.length;}
files=[];input.value='';$('#selectedFiles').textContent='';await load();out.textContent='Готово! Материалы опубликованы. Теперь можно изменить их заголовки и описания ниже.';
}catch(e){out.textContent=e.message||'Ошибка загрузки.'}finally{btn.disabled=!files.length;}});
load();
})();
