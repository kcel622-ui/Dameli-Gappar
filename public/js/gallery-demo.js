(function(){'use strict';
var $=function(s){return document.querySelector(s)};
var stage=$('#demo'),items=[],mode=(location.hash||'').slice(1)||'mosaic',album=null;
var esc=DG.esc;
function mk(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e}
function plain(x){return DG.thumb(x).replace(/w_480,h_480,c_fill/,'w_640,c_limit')}
function cell(x,i,list,cls){var b=mk('button',cls);b.type='button';b.setAttribute('aria-label',(x.type==='video'?'Видео ':'Фото ')+(i+1));
 var im=document.createElement('img');im.src=cls==='mi'?plain(x):DG.thumb(x);im.alt='';im.decoding='async';if(i>7)im.loading='lazy';b.appendChild(im);
 if(x.type==='video')b.appendChild(mk('span','ph-play','▶'));
 b.addEventListener('click',function(){DG.open(list,i,b)});return b}
/* 1. мозаика */
function mosaic(list,root){var m=mk('div','mosaic');list.forEach(function(x,i){m.appendChild(cell(x,i,list,'mi'))});root.appendChild(m)}
/* 2. один кадр на экран */
function story(list,root){
 var box=mk('div','story'),strip=mk('div','story-strip'),bars=mk('div','story-bars'),cap=mk('div','story-cap'),cur=0;
 list.forEach(function(x,i){var s=mk('div','story-slide');strip.appendChild(s);bars.appendChild(mk('i'))});
 function fill(i){var s=strip.children[i],x=list[i];if(!s||!x||s.dataset.r)return;s.dataset.r=1;
  if(x.type==='video'){var v=document.createElement('video');v.src=x.url;v.controls=true;v.playsInline=true;v.preload='metadata';s.appendChild(v)}
  else{var im=document.createElement('img');im.src=DG.full(x);im.alt='';s.appendChild(im)}}
 function show(i){cur=i;fill(i-1);fill(i);fill(i+1);for(var k=0;k<bars.children.length;k++)bars.children[k].className=k<=i?'on':'';
  var x=list[i],t=x.title||'',d=x.description||'';cap.innerHTML=(t?'<b>'+esc(t)+'</b>':'')+'<span>'+(i+1)+' из '+list.length+(d?' · '+esc(d):'')+'</span>'}
 function go(d){var i=cur+d;if(i<0||i>=list.length)return;strip.scrollTo({left:i*strip.clientWidth,behavior:'smooth'})}
 strip.addEventListener('scroll',function(){var w=strip.clientWidth;if(!w)return;var i=Math.round(strip.scrollLeft/w);if(i!==cur&&i>=0&&i<list.length)show(i)},{passive:true});
 var l=mk('button','story-tap l');l.type='button';l.setAttribute('aria-label','Назад');l.onclick=function(){go(-1)};
 var r=mk('button','story-tap r');r.type='button';r.setAttribute('aria-label','Вперёд');r.onclick=function(){go(1)};
 box.appendChild(strip);box.appendChild(bars);box.appendChild(l);box.appendChild(r);box.appendChild(cap);root.appendChild(box);show(0)}
/* 3. альбомы */
function albumsOf(){var all=items.slice(),a=[],photos=items.filter(function(x){return x.type!=='video'}),vids=items.filter(function(x){return x.type==='video'});
 a.push({name:'Недавние',list:all.slice(0,24)});
 var byLabel={};items.forEach(function(x){var l=x.metadataSet===true&&x.label?x.label.trim():'';if(l){(byLabel[l]=byLabel[l]||[]).push(x)}});
 Object.keys(byLabel).forEach(function(k){a.push({name:k,list:byLabel[k]})});
 if(photos.length)a.push({name:'Фото',list:photos});if(vids.length)a.push({name:'Видео',list:vids});
 var months={};items.forEach(function(x){var d=(x.createdAt||'').slice(0,7);if(d)(months[d]=months[d]||[]).push(x)});
 var names=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
 Object.keys(months).sort().reverse().forEach(function(k){a.push({name:names[+k.slice(5)-1].replace(/^./,function(c){return c.toUpperCase()})+' '+k.slice(0,4),list:months[k]})});
 return a}
function albums(root){
 if(album){var al=album;var h=mk('div','alb-head');var bk=mk('button','alb-back','‹ Альбомы');bk.type='button';bk.onclick=function(){album=null;draw()};h.appendChild(bk);h.appendChild(mk('h2',null,esc(al.name)));root.appendChild(h);
  var g=mk('div','ph-grid');al.list.forEach(function(x,i){var c=cell(x,i,al.list,'ph');g.appendChild(c)});root.appendChild(g);return}
 var wrap=mk('div','albums');
 albumsOf().forEach(function(al){var b=mk('button','alb');b.type='button';
  b.innerHTML='<span class="alb-cover"><img alt="" decoding="async" src="'+DG.thumb(al.list[0])+'"></span><b>'+esc(al.name)+'</b><small>'+al.list.length+'</small>';
  b.onclick=function(){album=al;draw();scrollTo(0,0)};wrap.appendChild(b)});
 root.appendChild(wrap);
 root.appendChild(mk('p','demo-note','Названия альбомов мастер сможет задавать сама — в поле «Короткая надпись» у каждой работы. Работы с одинаковой надписью (например «Награды») соберутся в один альбом. Остальные альбомы — «Недавние», «Фото», «Видео» и по месяцам — создаются сами.'))}
function draw(){stage.innerHTML='';if(!items.length){stage.innerHTML='<div class="gallery-empty"><h3>Пока нет фото</h3><p>Загрузите работы в портфолио — они появятся здесь.</p></div>';return}
 if(mode==='story')story(items,stage);else if(mode==='albums')albums(stage);else mosaic(items,stage);
 var tabs=document.querySelectorAll('.seg button');for(var i=0;i<tabs.length;i++)tabs[i].setAttribute('aria-selected',String(tabs[i].dataset.m===mode))}
document.querySelectorAll('.seg button').forEach(function(b){b.addEventListener('click',function(){mode=b.dataset.m;album=null;history.replaceState(null,'','#'+mode);draw();scrollTo(0,0)})});
if(['mosaic','story','albums'].indexOf(mode)<0)mode='mosaic';
fetch('/api/gallery').then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})}).then(function(j){items=j.items||[];draw()}).catch(function(){stage.innerHTML='<div class="gallery-empty"><h3>Не удалось загрузить фото</h3><p>Обновите страницу позже.</p></div>'});
/* меню */
var hd=$('#hd'),bg=$('#bg');bg.addEventListener('click',function(){var on=hd.classList.toggle('open');bg.setAttribute('aria-expanded',String(on))});
addEventListener('scroll',function(){hd.classList.toggle('s',scrollY>20)},{passive:true});
})();
