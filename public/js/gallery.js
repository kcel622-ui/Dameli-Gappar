(function(){'use strict';
var $=function(s){return document.querySelector(s)};
var grid=$('#galleryGrid'),status=$('#galleryStatus'),itemsCache=[],isAdmin=false;
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function defaultTitle(x){return x.type==='video'?'Момент признания':'Награды и достижения'}
function defaultDescription(x){return x.type==='video'?'Особенный момент вручения кубков — результат труда и стремления к совершенству.':'Памятные награды как символ профессионального роста, мастерства и преданности своему делу.'}
function render(items){
 itemsCache=items||[];grid.innerHTML='';
 if(!itemsCache.length){grid.innerHTML='<div class="gallery-empty"><span>✧</span><h3>История достижений пополняется</h3><p>Здесь появятся награды, кубки и важные моменты профессионального пути мастера.</p></div>';return}
 itemsCache.forEach(function(x,i){
  var card=document.createElement('article');card.className='gallery-item'+(x.type==='video'?' is-video':'');card.style.setProperty('--delay',Math.min(i,10)*.08+'s');
  var media=document.createElement('div');media.className='gallery-media';
  var seal=document.createElement('span');seal.className='gallery-media-seal';seal.setAttribute('aria-hidden','true');seal.textContent='✦';media.appendChild(seal);
  if(x.type==='video'){var v=document.createElement('video');v.src=x.url;v.controls=true;v.playsInline=true;v.preload='metadata';v.setAttribute('aria-label','Видео из портфолио мастера');media.appendChild(v)}
  else{var a=document.createElement('a');a.href=/^https:\/\/res\.cloudinary\.com\//.test(x.url||'')?x.url:'#';a.target='_blank';a.rel='noopener';a.setAttribute('aria-label','Открыть фотографию в полном размере');var im=document.createElement('img');im.src=x.url;im.alt=esc(x.title||'Достижение мастера DAMELI GAPPAR');im.loading='lazy';a.appendChild(im);media.appendChild(a)}
  card.appendChild(media);
  var hasCustom=x.metadataSet===true, title=hasCustom?(x.title||''):(x.title||defaultTitle(x)),description=hasCustom?(x.description||''):(x.description||defaultDescription(x)),label=hasCustom?(x.label||''):'ЗАСЛУГИ МАСТЕРА';
  var cap=document.createElement('div');cap.className='gallery-item-caption';
  cap.innerHTML='<div class="achievement-copy">'+(label?'<span class="achievement-kicker"><i>✧</i> '+esc(label)+'</span>':'')+(title?'<h3>'+esc(title)+'</h3>':'')+(description?'<p>'+esc(description)+'</p>':'')+'<small>'+(x.type==='video'?'ВИДЕО':'ФОТО')+'</small></div><span class="achievement-star" aria-hidden="true">✦</span>';
  card.appendChild(cap);
  if(isAdmin){
   var editor=document.createElement('div');editor.className='gallery-admin-editor';
   editor.innerHTML='<label>Заголовок работы (необязательно)<input class="edit-title" maxlength="100" value="'+esc(title)+'" placeholder="Оставьте пустым, чтобы скрыть"></label><label>Описание работы (необязательно)<textarea class="edit-description" maxlength="500" rows="3" placeholder="Можно оставить пустым">'+esc(description)+'</textarea></label><label>Жёлтая надпись снизу (необязательно)<input class="edit-label" maxlength="80" value="'+esc(label)+'" placeholder="Например: ЗАСЛУГИ МАСТЕРА"></label><div class="gallery-admin-actions"><button class="btn f save-item" type="button">Сохранить изменения</button><button class="btn o delete-item" type="button">Удалить работу</button></div><p class="gallery-edit-status" role="status"></p>';
   editor.querySelector('.save-item').addEventListener('click',function(){saveItem(x,editor)});
   editor.querySelector('.delete-item').addEventListener('click',function(){deleteItem(x,editor)});
   card.appendChild(editor);
  }
  grid.appendChild(card);
 });
}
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
