(function(){
  var r=document.documentElement,K="dg-theme",t=null;
  try{t=localStorage.getItem(K)}catch(e){}
  if(t!=="dark"&&t!=="light")t="light";
  r.dataset.theme=t;
  function meta(){var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute("content",r.dataset.theme==="dark"?"#1c120c":"#f5efe8")}
  document.addEventListener("DOMContentLoaded",function(){
    var b=document.getElementById("themeBtn");meta();if(!b)return;
    function lab(){var d=r.dataset.theme==="dark";b.setAttribute("aria-label",d?"Включить светлую тему":"Включить тёмную тему");b.setAttribute("aria-pressed",d?"true":"false");b.innerHTML=d?"☀":"☾"}
    lab();
    b.addEventListener("click",function(){r.dataset.theme=r.dataset.theme==="dark"?"light":"dark";try{localStorage.setItem(K,r.dataset.theme)}catch(e){}lab();meta()});
  });
})();
