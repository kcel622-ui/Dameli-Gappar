process.env.NODE_ENV="test";
// Запуск: npm test — проверка уведомлений Telegram (подменяет Telegram и хранилище, сеть не нужна)
const fs=require("fs"),path=require("path"),os=require("os"),ROOT=path.join(__dirname,"..");const DF=path.join(os.tmpdir(),"dg_tg_test.json");process.env.DATA_FILE=DF;fs.rmSync(DF,{force:true});
const TOKEN="123456:SECRET-TOKEN-XYZ",CHAT="555000";
// подмена хранилища с возможностью внедрить сбой
const store=require(ROOT+"/api/_store.js");const orig=store.cmd;let fail=null;
store.cmd=async a=>{if(fail&&fail(a))throw new Error("injected");return orig(a)};
// подмена fetch (Telegram)
let calls=[],mode="ok",tgSeq=null;
global.fetch=async(u,o)=>{calls.push({u:String(u),b:o&&o.body&&JSON.parse(o.body)});
  if(mode==="throw")throw Object.assign(new Error("net"),{name:"TypeError"});
  const seq=tgSeq?tgSeq.shift():null;
  if(seq)return{ok:seq.ok,status:seq.status,json:async()=>seq.j};
  if(mode==="403")return{ok:false,status:403,json:async()=>({ok:false,error_code:403,description:"Forbidden: bot can't initiate conversation"})};
  return{ok:true,status:200,json:async()=>({ok:true})}};
let errs=[],logs=[];const ce=console.error,cl=console.log;console.error=(...a)=>errs.push(a.join(" "));console.log=(...a)=>logs.push(a.join(" "));
require(ROOT+"/api/_config.js").PREPAY.service="(в этом тесте предоплата отключена)"; // эти тесты проверяют обычную запись; предоплата — в tests/prepay.test.js
const h=require(ROOT+"/api/booking.js");
const R=()=>({s:0,setHeader(){},status(c){this.s=c;return this},json(o){this.o=o}});
const post=async b=>{const r=R();await h({method:"POST",body:b},r);return r};
const del=async(id,t)=>{const r=R();await h({method:"DELETE",query:{id,token:t}},r);return r};
const B=(d,t,x={})=>({type:"booking",name:"Айгерим",phone:"+77001234567",service:"LED наращивание (любой объём)",date:d,time:t,message:"",...x});
const nextWd=n=>{const d=new Date(Date.now()+5*36e5+864e5);let k=0;while(true){const w=d.getUTCDay();if(w>0&&w<6){if(k===n)return d.toISOString().slice(0,10);k++}d.setUTCDate(d.getUTCDate()+1)}};
const D=[0,1,2,3,4,5].map(nextWd);const SAT=(()=>{const d=new Date(Date.now()+5*36e5+864e5);while(d.getUTCDay()!==6)d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)})();
let pass=0,total=0;const ok=(c,m)=>{total++;if(c)pass++;cl(c?"PASS":"FAIL",m)};
const tgCalls=()=>calls.filter(c=>c.u.includes("api.telegram.org"));
(async()=>{
 // 1 токен не настроен
 let r=await post(B(D[0],"10:30"));ok(r.s===200&&calls.length===0,"1. без переменных окружения: запись создана (200), запросов в Telegram нет");
 await del(r.o.id,r.o.token);
 process.env.TELEGRAM_BOT_TOKEN=TOKEN;process.env.TELEGRAM_CHAT_ID=CHAT;calls=[];
 // 2 успешная запись
 r=await post(B(D[0],"13:00",{message:"Хочу натуральный эффект"}));const b1=r.o;const t=tgCalls();
 ok(r.s===200&&t.length===1,"2. успешная запись -> ровно 1 уведомление");
 const txt=t[0]&&t[0].b.text||"";console.log("---\n"+txt+"\n---");
 ok(t[0].b.chat_id===CHAT&&t[0].u===`https://api.telegram.org/bot${TOKEN}/sendMessage`,"   chat_id и токен взяты из переменных окружения");
 ok(["Айгерим","+7 700 123 45 67","LED наращивание (любой объём)",D[0].split("-").reverse().join("."),"13:00"].every(s=>txt.includes(s)),"   в тексте: имя, телефон, услуга, дата, время");
 ok(r.o.notified===true&&!JSON.stringify(r.o).includes(TOKEN),"   ответ клиенту не содержит токен Telegram");
 // 3 дубль слота
 calls=[];r=await post(B(D[0],"13:00",{name:"Другой"}));ok(r.s===409&&tgCalls().length===0,"3. занятый слот -> 409, уведомления нет");
 // 4 невалидные
 calls=[];let rs=[await post(B(SAT,"13:00")),await post(B(D[1],"10:00")),await post(B(D[1],"13:00",{phone:"123"})),await post(B(D[1],"13:00",{service:""}))];
 ok(rs.every(x=>x.s===400)&&tgCalls().length===0,"4. выходной / не то время / плохой телефон / нет услуги -> 400, уведомлений нет");
 // 5 чужой токен
 calls=[];r=await del(b1.id,"bad");ok(r.s===403&&tgCalls().length===0,"5. отмена с неверным ключом -> 403, уведомления нет");
 // 6 параллельные отмены
 calls=[];const [c1,c2,c3]=await Promise.all([del(b1.id,b1.token),del(b1.id,b1.token),del(b1.id,b1.token)]);
 ok([c1,c2,c3].every(x=>x.s===200)&&tgCalls().length===1,"6. три одновременные отмены -> ровно 1 уведомление");
 const ct=tgCalls()[0].b.text;console.log("---\n"+ct+"\n---");
 ok(ct.includes("отменена")&&["Айгерим","+7 700 123 45 67","LED наращивание (любой объём)",D[0].split("-").reverse().join("."),"13:00"].every(s=>ct.includes(s)),"   в тексте отмены все 5 полей");
 // 7 повторная отмена: запись остаётся в базе со статусом cancelled, второго уведомления нет
 calls=[];r=await del(b1.id,b1.token);ok(r.s===200&&r.o.already&&tgCalls().length===0,"7. повторная отмена -> без уведомления");
 const kept=JSON.parse(await orig(["HGET","bookings",b1.id]));ok(kept.status==="cancelled"&&kept.name==="Айгерим","   запись сохранена в базе со статусом cancelled (история не удаляется)");
 // слот освободился
 calls=[];r=await post(B(D[0],"13:00"));ok(r.s===200,"   после отмены слот снова свободен");await del(r.o.id,r.o.token);
 // 8 Telegram 403
 calls=[];errs=[];mode="403";r=await post(B(D[2],"15:00"));
 ok(r.s===200&&r.o.ok&&r.o.notified===false&&tgCalls().length===1,"8. Telegram ответил 403 -> запись сохранена (200), повторов нет (1 запрос)");
 ok(errs.some(e=>e.includes("403"))&&!errs.join(" ").includes(TOKEN),"   ошибка залогирована без токена");
 const slotsAfter=await orig(["HGETALL","slots"]);ok(slotsAfter.includes(D[2]+"T15:00"),"   запись осталась в хранилище");
 // 9 429 -> повтор
 calls=[];mode="ok";tgSeq=[{ok:false,status:429,j:{ok:false,error_code:429,parameters:{retry_after:0}}},{ok:true,status:200,j:{ok:true}}];
 r=await post(B(D[3],"15:00"));ok(r.s===200&&tgCalls().length===2&&r.o.notified===true,"9. Telegram 429 -> один повтор, затем доставлено (1 сообщение)");tgSeq=null;
 // 10 сетевая ошибка
 calls=[];errs=[];mode="throw";r=await post(B(D[4],"15:00"));
 ok(r.s===200&&tgCalls().length===1&&r.o.notified===false,"10. сетевая ошибка -> запись 200, без повтора (защита от дубля)");
 ok(!errs.join(" ").includes(TOKEN),"    токен не попал в логи");
 mode="ok";
 // 11 сбой сохранения записи
 calls=[];fail=a=>a[0]==="HSET"&&a[1]==="bookings";r=await post(B(D[5],"17:00"));fail=null;
 const sl=await orig(["HGETALL","slots"]);
 ok(r.s===500&&tgCalls().length===0&&!sl.includes(D[5]+"T17:00"),"11. сбой сохранения -> 500, слот освобождён, уведомления нет");
 // 12 сбой освобождения слота при отмене
 r=await post(B(D[5],"17:00"));const bb=r.o;calls=[];fail=a=>a[0]==="HDEL"&&a[1]==="slots";let d=await del(bb.id,bb.token);fail=null;
 ok(d.s===500&&tgCalls().length===0&&(await orig(["HGET","bookings",bb.id]))!==null,"12. сбой при отмене -> 500, запись восстановлена, уведомления нет");
 d=await del(bb.id,bb.token);ok(d.s===200&&tgCalls().length===1,"    повторная отмена проходит -> 1 уведомление");
 // 13 вопрос
 calls=[];r=await post({type:"question",name:"Дана",phone:"+77001112233",message:"Сколько держится?"});ok(r.s===200&&tgCalls().length===1,"13. вопрос с сайта -> 1 уведомление");
 // 14 токен не во frontend
 const fe=["public/index.html","public/js/main.js","public/css/modal.css"].map(f=>fs.readFileSync(path.join(ROOT,f),"utf8")).join("");
 ok(!/TELEGRAM|api\.telegram|bot\d{5,}:/i.test(fe),"14. во frontend (HTML/JS/CSS) нет токена, chat id и обращений к Telegram");
 console.log=cl;console.error=ce;console.log(`\nИтого: ${pass}/${total}`);process.exit(pass===total?0:1);
})();
