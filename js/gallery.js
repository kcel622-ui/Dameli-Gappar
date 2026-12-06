(function(){'use strict';
var $=function(s){return document.querySelector(s)}, keyName='dg_admin_key';
var grid=$('#galleryGrid'),status=$('#galleryStatus'),key=sessionStorage.getItem(keyName)||'';
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function render(items){
 grid.innerHTML='';
 if(!items.length){grid.innerHTML='<div class="gallery-empty"><span>✧</span><h3>История достижений пополняется</h3><p>Здесь появятся награды, кубки и важные моменты профессионального пути мастера.</p></div>';return}
 items.forEach(function(x,i){
  var card=document.createElement('article');card.className='gallery-item'+(x.type==='video'?' is-video':'');card.style.setProperty('--delay',Math.min(i,10)*.08+'s');
  var media=document.createElement('div');media.className='gallery-media';
  var seal=document.createElement('span');seal.className='gallery-media-seal';seal.setAttribute('aria-hidden','true');seal.textContent='✦';media.appendChild(seal);
  if(x.type==='video'){
   var v=document.createElement('video');v.src=x.url;v.controls=true;v.playsInline=true;v.preload='metadata';v.setAttribute('aria-label','Видео вручения награды мастеру');media.appendChild(v);
  }else{
   var a=document.createElement('a');a.href=x.url;a.target='_blank';a.rel='noopener';a.setAttribute('aria-label','Открыть фотографию награды в полном размере');
   var im=document.createElement('img');im.src=x.url;im.alt='Профессиональная награда мастера DAMELI GAPPAR';im.loading='lazy';a.appendChild(im);media.appendChild(a);
  }
  card.appendChild(media);
  var cap=document.createElement('div');cap.className='gallery-item-caption';
  var type=x.type==='video'?'ВИДЕО · МОМЕНТ НАГРАЖДЕНИЯ':'ФОТО · ПРОФЕССИОНАЛЬНОЕ ПРИЗНАНИЕ';
  cap.innerHTML='<div class="achievement-copy"><span class="achievement-kicker"><i>✧</i> ЗАСЛУГИ МАСТЕРА</span><h3>'+(x.type==='video'?'Момент признания':'Награды и достижения')+'</h3><p>'+(x.type==='video'?'Особенный момент вручения кубков — результат труда и стремления к совершенству.':'Памятные награды как символ профессионального роста, мастерства и преданности своему делу.')+'</p><small>'+type+'</small></div><span class="achievement-star" aria-hidden="true">✦</span>';
  card.appendChild(cap);grid.appendChild(card);
 });
}
function load(){fetch('/api/gallery').then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})}).then(function(j){render(j.items||[]);status.textContent=''}).catch(function(e){grid.innerHTML='<div class="gallery-empty"><span>✧</span><h3>Раздел достижений временно недоступен</h3><p>'+(e&&e.error==='gallery_storage_not_configured'?'Для публикации фото и видео нужно подключить хранилище Cloudinary.':'Не удалось загрузить материалы. Попробуйте обновить страницу позже.')+'</p></div>'})}
var hd=$('#hd'),burger=$('#bg');burger.addEventListener('click',function(){var on=hd.classList.toggle('open');burger.setAttribute('aria-expanded',String(on))});document.querySelectorAll('#mn a').forEach(function(a){a.addEventListener('click',function(){hd.classList.remove('open');burger.setAttribute('aria-expanded','false')})});addEventListener('scroll',function(){hd.classList.toggle('s',scrollY>20)},{passive:true});
if(key){$('#galleryKey').value=key;unlock(false)}
function unlock(showError){$('#uploadLogin').hidden=true;$('#uploadPanel').hidden=false; if(showError)$('#uploadError').textContent='';}
$('#galleryLogin').addEventListener('click',function(){var k=$('#galleryKey').value.trim();if(!k){$('#uploadError').textContent='Введите ключ администратора.';return}sessionStorage.setItem(keyName,k);key=k;fetch('/api/google/status',{headers:{'x-admin-key':key}}).then(function(r){if(r.ok){unlock(true)}else{sessionStorage.removeItem(keyName);key='';$('#uploadError').textContent=r.status===503?'На сервере не настроен ADMIN_KEY.':'Неверный ключ доступа.'}}).catch(function(){$('#uploadError').textContent='Нет связи с сервером.'})});
var input=$('#mediaFiles'),files=[];input.addEventListener('change',function(){files=Array.prototype.slice.call(input.files||[]);$('#selectedFiles').textContent=files.map(function(f){return f.name+' · '+(f.size/1024/1024).toFixed(1)+' МБ'}).join('\n');$('#uploadButton').disabled=!files.length});
$('#uploadButton').addEventListener('click',async function(){var btn=this;btn.disabled=true;var out=$('#uploadStatus');out.textContent='Подготовка загрузки…';var ok=0;
try{for(var i=0;i<files.length;i++){var f=files[i];if(f.size>50*1024*1024)throw new Error(f.name+': размер больше 50 МБ.');if(!/^image\/(jpeg|png|webp)$|^video\/(mp4|quicktime)$/.test(f.type))throw new Error(f.name+': неподдерживаемый формат.');
var sr=await fetch('/api/gallery',{method:'POST',headers:{'x-admin-key':key,'Content-Type':'application/json'},body:'{}'});var sig=await sr.json();if(!sr.ok)throw new Error(sr.status===401?'Ключ доступа истёк. Введите его снова.':'Не удалось подготовить загрузку.');
var fd=new FormData();fd.append('file',f);fd.append('api_key',sig.apiKey);fd.append('timestamp',sig.timestamp);fd.append('folder',sig.folder);fd.append('signature',sig.signature);
var type=f.type.indexOf('video/')===0?'video':'image';var up=await fetch('https://api.cloudinary.com/v1_1/'+encodeURIComponent(sig.cloud)+'/'+type+'/upload',{method:'POST',body:fd});var uj=await up.json();if(!up.ok)throw new Error('Не удалось загрузить '+f.name+'.');ok++;out.textContent='Загружено: '+ok+' из '+files.length;}
files=[];input.value='';$('#selectedFiles').textContent='';load();out.textContent='Готово! Материалы опубликованы.';
}catch(e){out.textContent=e.message||'Ошибка загрузки.'}finally{btn.disabled=!files.length;}});
load();
})();
