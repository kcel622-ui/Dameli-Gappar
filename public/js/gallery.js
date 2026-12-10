(function(){'use strict';
var $=function(s){return document.querySelector(s)};
var grid=$('#galleryGrid'),status=$('#galleryStatus'),itemsCache=[],isAdmin=false;
var esc=DG.esc;
var thumb=DG.thumb;
var gf=$('#gFilters'),active='',shown=[];
try{active=new URLSearchParams(location.search).get('label')||''}catch(e){}
function labelOf(x){return x.metadataSet===true&&x.label?String(x.label).trim():''}
function plural(n,a,b,c){var m=n%100,k=m%10;return m>10&&m<20?c:k>1&&k<5?b:k===1?a:c}
function emptyBox(t,p){return '<div class="gallery-empty"><span aria-hidden="true">✦</span><h3>'+t+'</h3><p>'+p+'</p><a class="bt bt-line" href="https://www.instagram.com/dameli_lashmaker" target="_blank" rel="noopener noreferrer">Instagram мастера</a></div>'}
var gio='IntersectionObserver'in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');gio.unobserve(e.target)}})},{rootMargin:'0px 0px -4% 0px'}):null;
function filters(){
 if(!gf)return;var counts={},order=[];
 itemsCache.forEach(function(x){var l=labelOf(x);if(!l)return;if(!counts[l]){counts[l]=0;order.push(l)}counts[l]++});
 if(active&&!counts[active])active='';
 if(order.length<2){gf.hidden=true;gf.innerHTML='';return}
 order.sort(function(a,b){return counts[b]-counts[a]});gf.innerHTML='';
 [''].concat(order).forEach(function(l){var c=document.createElement('button');c.type='button';c.className='chip';c.dataset.label=l;c.setAttribute('aria-pressed',String(l===active));c.appendChild(document.createTextNode(l||'Все работы'));var n=document.createElement('sup');n.textContent=String(l?counts[l]:itemsCache.length);c.appendChild(n);gf.appendChild(c)});
 gf.hidden=false;
}
if(gf)gf.addEventListener('click',function(e){var c=e.target.closest('.chip');if(!c||c.dataset.label===active)return;active=c.dataset.label;
 [].forEach.call(gf.querySelectorAll('.chip'),function(x){x.setAttribute('aria-pressed',String(x===c))});
 try{var u=new URL(location.href);if(active)u.searchParams.set('label',active);else u.searchParams.delete('label');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}catch(err){}
 grid.classList.add('swap');setTimeout(function(){draw();grid.classList.remove('swap')},280)});
function draw(){
 shown=active?itemsCache.filter(function(x){return labelOf(x)===active}):itemsCache.slice();grid.innerHTML='';
 shown.forEach(function(x,i){
  var b=document.createElement('button');b.type='button';b.className='ph mi'+(x.type==='video'?' is-video':'');b.style.setProperty('--i',String(i%3));
  var lab=labelOf(x),title=(x.title||'').trim();
  b.setAttribute('aria-label',(x.type==='video'?'Видео ':'Фото ')+(i+1)+' из '+shown.length+(title?': '+title:lab?': '+lab:''));
  var im=document.createElement('img');im.src=DG.plain(x);im.alt=title||lab||'';im.decoding='async';if(i>5)im.loading='lazy';
  b.appendChild(im);
  if(x.type==='video'){var pl=document.createElement('span');pl.className='ph-play';pl.setAttribute('aria-hidden','true');pl.textContent='▶';b.appendChild(pl)}
  if(lab||title){var m=document.createElement('span');m.className='pf-meta';if(lab){var sm=document.createElement('small');sm.textContent=lab;m.appendChild(sm)}if(title){var bt=document.createElement('b');bt.textContent=title;m.appendChild(bt)}b.appendChild(m)}
  b.addEventListener('click',function(){DG.open(shown,i,b)});
  grid.appendChild(b);if(gio&&!matchMedia('(prefers-reduced-motion: reduce)').matches)gio.observe(b);else b.classList.add('in');
 });
 grid.setAttribute('aria-busy','false');
}
function render(items){
 itemsCache=items||[];
 if(!itemsCache.length){grid.innerHTML=emptyBox('Новые работы скоро появятся здесь','А пока свежие работы мастера можно посмотреть в Instagram.');grid.setAttribute('aria-busy','false');$('#galleryCount').textContent='';if(gf)gf.hidden=true;buildAdmin();return}
 filters();draw();
 var ph=itemsCache.filter(function(x){return x.type!=='video'}).length,vd=itemsCache.length-ph,t=[];
 if(ph)t.push(ph+' фото');if(vd)t.push(vd+' видео');
 $('#galleryCount').textContent=itemsCache.length+' '+plural(itemsCache.length,'работа','работы','работ')+' · '+t.join(', ');
 buildAdmin();
}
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
function load(){return fetch('/api/gallery').then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw j;return j})}).then(function(j){render((j.items||[]).filter(function(x){return x&&x.url}));status.textContent=''}).catch(function(e){grid.setAttribute('aria-busy','false');if(gf)gf.hidden=true;grid.innerHTML=emptyBox('Портфолио скоро обновится',e&&e.error==='gallery_storage_not_configured'?'Работы мастера появятся здесь после подключения хранилища фото.':'Не удалось загрузить работы. Попробуйте обновить страницу чуть позже.')})}
function saveItem(x,editor){var b=editor.querySelector('.save-item'),out=editor.querySelector('.gallery-edit-status');b.disabled=true;out.textContent='Сохраняем…';api('/api/gallery',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({publicId:x.publicId,type:x.type,title:editor.querySelector('.edit-title').value,description:editor.querySelector('.edit-description').value,label:editor.querySelector('.edit-label').value})}).then(function(){out.textContent='Изменения сохранены.';load()}).catch(function(e){out.textContent=e.message||'Не удалось сохранить изменения.'}).finally(function(){b.disabled=false})}
function deleteItem(x,editor){if(!confirm('Удалить эту работу из портфолио? Это действие нельзя отменить.'))return;var b=editor.querySelector('.delete-item'),out=editor.querySelector('.gallery-edit-status');b.disabled=true;out.textContent='Удаляем…';api('/api/gallery',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({publicId:x.publicId,type:x.type})}).then(function(){status.textContent='Материал удалён из портфолио.';load()}).catch(function(e){out.textContent=e.message||'Не удалось удалить материал.';b.disabled=false})}
var hd=$('#hd'),burger=$('#bg');
function menu(o){hd.classList.toggle('open',o);burger.setAttribute('aria-expanded',String(o));burger.setAttribute('aria-label',o?'Закрыть меню':'Меню');document.body.classList.toggle('menu-open',o)}
burger.addEventListener('click',function(){menu(!hd.classList.contains('open'))});
document.querySelectorAll('#mn a').forEach(function(a){a.addEventListener('click',function(){menu(false)})});
addEventListener('keydown',function(e){if(e.key==='Escape'&&hd.classList.contains('open')){menu(false);burger.focus()}});
function sc(){hd.classList.toggle('s',scrollY>20)}addEventListener('scroll',sc,{passive:true});sc();
var yr=$('#yr');if(yr)yr.textContent=String(new Date().getFullYear());
/* нижняя панель записи на телефоне: прячем у финального призыва и подвала */
var bar=$('#bar');if(bar){var seen=new Set(),bOn=function(){bar.classList.toggle('on',!seen.size)};setTimeout(bOn,900);
 if('IntersectionObserver'in window){var bio=new IntersectionObserver(function(es){es.forEach(function(e){e.isIntersecting?seen.add(e.target):seen.delete(e.target)});bOn()},{threshold:.15});document.querySelectorAll('.g-cta,.foot').forEach(function(el){bio.observe(el)})}}
/* «Хочу так же» в просмотре: передаём на главную, какая работа понравилась */
var vw=$('#viewer'),vBook=$('#vBook'),note='';
if(vw&&vBook){vw.addEventListener('dg:show',function(e){var it=e.detail&&e.detail.item||{},n=(it.title||'').trim()||labelOf(it);note=n?'Хочу так же, как на работе из портфолио: «'+n+'»':'Хочу так же, как на работе из портфолио'});
 vBook.addEventListener('click',function(){try{sessionStorage.setItem('dg-note',note)}catch(e){}})}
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
