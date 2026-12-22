/* Осознанность: время наблюдения, а не измерение длительности желания. */
const urgeHabits=['Покурить','Выпить алкоголь','Съесть сладкое','Залипнуть в телефоне','Другое'];
const urgeTriggers=['Не знаю','Стресс','Скука','Усталость','Тревога','После еды','Привычка','Другое'];
const urgeOutcomes=[['forgot','Забыл про желание'],['gone','Отпустило'],['weaker','Стало слабее'],['still','Всё ещё хочется'],['returned','Отпустило, но снова появилось'],['acted','Всё-таки сделал']];
const urgePractice=['Послушай окружающие звуки, не оценивая их.','Выпей чай или воду без телефона.','Заметь, когда мысленно споришь с отсутствующим человеком.','Прогуляйся и обрати внимание на окружающий мир.','Заметь раздражение в теле, прежде чем ответить.','Побудь рядом с близким человеком, не убегая в мысли.','Заметь одну приятную вещь, которая уже есть.'];
function urgeElapsed(start,end=Date.now()){let n=Math.max(0,Math.floor((end-start)/1000));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':')}
function urgeStamp(t){return new Date(t).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}
function urgeRating(value=''){return lifeSelect([['','Не оценивать'],...Array.from({length:11},(_,i)=>[i,i+' / 10'])],value)}
function urgeStart(){let d=simpleDialog('Меня потянуло…'),habit=lifeField(d,'Чего захотелось?',lifeSelect(urgeHabits.map(x=>[x,x]),urgeHabits[0])),custom=lifeField(d,'Своё название',lifeInput('text','','Например, листать новости')),trigger=lifeField(d,'Что предшествовало?',lifeSelect(urgeTriggers.map(x=>[x,x]),'Не знаю')),before=lifeField(d,'Сила желания (необязательно)',urgeRating());custom.parentElement.hidden=true;habit.onchange=()=>{custom.parentElement.hidden=habit.value!=='Другое'};lifeNote(d,'Заметь ощущение в теле, оцени силу, запусти секундомер и сверни приложение. Посмотри как быстро желание пройдет');let b=lifeBtn('Запустить секундомер',()=>{let name=habit.value==='Другое'?custom.value.trim():habit.value;if(!name)return alert('Напиши название желания');if(life.urgeObservations.some(x=>x.end===null&&lifeNorm(x.habit)===lifeNorm(name)))return alert('За этим желанием уже наблюдаем. Открой его секундомер.');let e={id:lifeId(),habit:name,trigger:trigger.value,before:before.value===''?null:+before.value,start:Date.now(),end:null,after:null,outcome:null,note:'',checkpoints:[]};if(lifeCommit(v=>v.urgeObservations.push(e))){d.close();renderLife()}},'primary');d.append(b,lifeBtn('Отмена',()=>d.close()));d.showModal()}
// Each checkpoint is an explicit observation. Unrated intervals are not measured.
function urgePoints(e){
 let points=[{at:e.start,rating:e.before,outcome:'',note:'',kind:'start'}];
 if(Array.isArray(e.checkpoints))for(let p of e.checkpoints)if(p&&Number.isFinite(p.at)&&p.at>=e.start)points.push(p);
 if(e.end!==null&&!points.some(p=>p.kind==='finish'))points.push({at:e.end,rating:e.after,outcome:e.outcome,note:e.note,kind:'finish'});
 return points.sort((a,b)=>a.at-b.at)
}
function urgeGraph(e){
 let p=lifeNode('div','urge-wave'),points=urgePoints(e),end=Math.max(e.start,...points.map(x=>x.at)),span=Math.max(1000,end-e.start);
 p.append(lifeNode('b','','Волна желания'));
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 150');svg.setAttribute('role','img');svg.setAttribute('aria-label','Оценки силы желания от 0 до 10 во времени');
 const el=(tag,attrs,label)=>{let n=document.createElementNS(ns,tag);for(let [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label!==undefined)n.textContent=label;svg.append(n);return n};
 const X=t=>29+282*(t-e.start)/span,Y=v=>116-10*Math.max(0,Math.min(10,v)),valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
 for(let v of [0,5,10]){el('line',{x1:29,x2:311,y1:Y(v),y2:Y(v),stroke:'#e4e9f0'});el('text',{x:23,y:Y(v)+3,'text-anchor':'end','font-size':10,fill:'#64748b'},v)}
 let prev=null,qualitative=false,pendingDip=false;
 for(let q of points){
  let x=X(q.at);
  if(!valid(q.rating)){el('line',{x1:x,x2:x,y1:15,y2:116,stroke:'#b5bdc9','stroke-dasharray':'2 4'});if(['forgot','returned','gone'].includes(q.outcome))pendingDip=true;continue}
  let y=Y(+q.rating);
  if(prev){let x0=X(prev.at),y0=Y(+prev.rating),dip=pendingDip||['forgot','returned'].includes(q.outcome),mid=(x0+x)/2;
   if(dip&&x-x0>2){qualitative=true;el('path',{d:`M${x0} ${y0} Q${(x0+mid)/2} ${Y(0)} ${mid} ${Y(0)} Q${(mid+x)/2} ${Y(0)} ${x} ${y}`,fill:'none',stroke:'#c18c32','stroke-width':2,'stroke-dasharray':'4 4'})}
   else el('path',{d:`M${x0} ${y0} L${x} ${y}`,fill:'none',stroke:'#568bb0','stroke-width':2,'stroke-dasharray':'4 3'});
  }
  let dot=el('circle',{cx:x,cy:y,r:4,fill:'#245e84',stroke:'#fff','stroke-width':1});let title=document.createElementNS(ns,'title');title.textContent=urgeElapsed(e.start,q.at)+' · '+q.rating+'/10';dot.append(title);
  prev=q;pendingDip=false
 }
 el('text',{x:29,y:139,'font-size':10,fill:'#64748b'},'Старт');
 el('text',{x:311,y:139,'font-size':10,fill:'#64748b','text-anchor':'end'},urgeElapsed(e.start,end));
 p.append(svg);if(!points.some(q=>valid(q.rating)))p.append(lifeNode('div','wave-caption','Пока нет оценок силы желания.'));
 p.append(lifeNode('div','wave-caption','Точки — твои оценки. Пунктир между ними — условная линия, а не непрерывное измерение.'+(qualitative?' Жёлтый спад показывает, что ты забывал о желании или оно на время отпускало; точное время и сила спада неизвестны.':'')));
 let log=lifeNode('div','wave-log');for(let q of points){let label=q.kind==='start'?'Начало наблюдения':q.kind==='finish'?'Завершение':'Что с желанием?';let outcome=urgeOutcomes.find(x=>x[0]===q.outcome)?.[1];let t=urgeElapsed(e.start,q.at)+' · '+label+(valid(q.rating)?' · '+q.rating+'/10':' · без оценки')+(outcome?' · '+outcome:'')+(q.note?' · '+q.note:'');log.append(lifeNode('div','',t))}p.append(log);return p
}
function urgeFinish(e){
 let latest=life.urgeObservations.find(x=>x.id===e.id);if(!latest||latest.end!==null)return;
 let d=simpleDialog(latest.habit),clock=lifeNode('div','urge-clock',urgeElapsed(latest.start));clock.dataset.urgeStart=latest.start;d.append(clock,urgeGraph(latest));
 lifeNote(d,'Прошло с начала наблюдения. Это не обязательно время, пока тебе хотелось.');
 let after=lifeField(d,'Сила желания сейчас (необязательно)',urgeRating()),outcome=lifeField(d,'Что произошло?',lifeSelect([['','Выбери ответ'],...urgeOutcomes],'')),note=lifeField(d,'Что заметил? (необязательно)',lifeNode('textarea'));note.rows=2;outcome.onchange=()=>{note.placeholder=outcome.value==='acted'?'Что реально получил от действия? Совпало ли с ожиданием?':''};
 function save(finish){
  if(finish&&!outcome.value)return alert('Выбери, что произошло');
  if(!finish&&!outcome.value&&after.value===''&&!note.value.trim())return alert('Укажи силу желания, что произошло или заметку');
  let at=Math.max(latest.start,Date.now()),point={at,rating:after.value===''?null:+after.value,outcome:outcome.value,note:note.value.trim(),kind:finish?'finish':'checkpoint'};
  if(lifeCommit(v=>{let x=v.urgeObservations.find(x=>x.id===latest.id);if(x&&x.end===null){if(!Array.isArray(x.checkpoints))x.checkpoints=[];x.checkpoints.push(point);if(finish)Object.assign(x,{end:at,after:point.rating,outcome:point.outcome,note:point.note})}})){d.close();renderLife()}
 }
 d.append(lifeBtn('Продолжить наблюдение',()=>save(false),'primary'),lifeBtn('Завершить наблюдение',()=>save(true)),lifeBtn('Закрыть без записи',()=>d.close()));d.showModal()
}
function quickUrge(){lifeTab='mindful';setSection('life');let active=life.urgeObservations.filter(x=>x.end===null);if(active.length===1)urgeFinish(active[0]);else if(!active.length)urgeStart()}
function urgeDelete(e){if(confirm('Удалить это наблюдение?')&&lifeCommit(v=>v.urgeObservations=v.urgeObservations.filter(x=>x.id!==e.id)))renderLife()}
function lifeMindful(root){let p=lifePane(root,'Осознанность');lifeNote(p,'Желание не приказ. Заметь его и посмотри, что будет дальше.');let start=lifeBtn('Меня потянуло…',urgeStart,'primary urge-main');p.append(start);let active=life.urgeObservations.filter(x=>x.end===null);for(let e of active){let c=lifeNode('div','urge-card');c.append(lifeNode('b','',e.habit));lifeNote(c,'Начало: '+urgeStamp(e.start));let t=lifeNode('div','urge-clock',urgeElapsed(e.start));t.dataset.urgeStart=e.start;c.append(t);lifeNote(c,'Прошло с начала наблюдения. Можно закрыть приложение.');c.append(urgeGraph(e));let r=lifeNode('div','urge-actions');r.append(lifeBtn('Что с желанием?',()=>urgeFinish(e),'primary'),lifeBtn('Удалить',()=>urgeDelete(e)));c.append(r);p.append(c)}let practice=lifePane(root,'Практика дня');lifeNote(practice,urgePractice[Math.floor(Date.parse(dayKey()+'T00:00:00Z')/86400000)%urgePractice.length]);practice.append(lifeBtn('Протри глаза',()=>lifeEditNote(null,true)));let done=life.urgeObservations.filter(x=>x.end!==null).sort((a,b)=>b.end-a.end),h=lifeNode('details','life-year');h.append(lifeNode('summary','','Мои наблюдения ('+done.length+')'));p.append(h);let recent=done.filter(x=>x.end>=Date.now()-30*86400000);if(recent.length){lifeNote(h,'Последние 30 дней: '+recent.length+' наблюдений. Забыл или отпустило: '+recent.filter(x=>['forgot','gone'].includes(x.outcome)).length+'. Это твои ответы, не оценка силы воли.');let groups=new Map();for(let e of recent)groups.set(e.trigger,(groups.get(e.trigger)||0)+1);lifeNote(h,'Частые причины: '+[...groups].sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+' — '+n).join(', '));}for(let e of done){let c=lifeNode('div','urge-card');c.append(lifeNode('b','',e.habit+' · '+(urgeOutcomes.find(x=>x[0]===e.outcome)?.[1]||'Завершено')));lifeNote(c,urgeStamp(e.start)+' · наблюдение '+urgeElapsed(e.start,e.end));if(e.before!==null||e.after!==null)lifeNote(c,'Сила желания: '+(e.before??'—')+' → '+(e.after??'—')+' / 10');lifeNote(c,'Причина: '+e.trigger);if(e.note)lifeNote(c,e.note);c.append(urgeGraph(e));c.append(lifeBtn('Удалить',()=>urgeDelete(e)));h.append(c)}if(!done.length)lifeNote(h,'Здесь появятся завершённые наблюдения.');}
function urgeTick(){if(document.hidden)return;for(let el of document.querySelectorAll('[data-urge-start]'))el.textContent=urgeElapsed(Number(el.dataset.urgeStart))}
setInterval(urgeTick,1000);document.addEventListener('visibilitychange',urgeTick);window.addEventListener('focus',urgeTick);

updateDaySymbols();
