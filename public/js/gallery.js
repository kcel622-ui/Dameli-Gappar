(function(){'use strict';
var $=function(s){return document.querySelector(s)};
var grid=$('#galleryGrid'),status=$('#galleryStatus'),itemsCache=[],isAdmin=false;
var esc=DG.esc;
var thumb=DG.thumb;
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
function openViewer(i,from){DG.open(itemsCache,i,from)}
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
