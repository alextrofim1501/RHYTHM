// Month totals are kept in kopecks. No dates are parsed as UTC.
const monthNames55=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
let chartKind='expense';
function chartPeriods(month,n,annual=false,today=new Date()){
 const partial=monthKey(month)===monthKey(today);
 return Array.from({length:n},(_,i)=>{
  const d=new Date(month.getFullYear()-(annual?n-1-i:0),month.getMonth()-(annual?0:n-1-i),1);
  const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  return {key:monthKey(d),month:d.getMonth(),year:d.getFullYear(),end:partial?Math.min(today.getDate(),last):last};
 });
}
function monthNumber(d){return d.getFullYear()*12+d.getMonth()}
function monthDate(i){return new Date(Math.floor(i/12),i%12,1)}
function flowWindow(center,all,today=new Date()){
 const totals=new Map(),now=monthNumber(today);
 for(const r of all){
  if(!['income','expense'].includes(r.type)||!Number.isFinite(+r.amount)||r.amount==null)continue;
  const s=String(r.date),m=+s.slice(0,4)*12+ +s.slice(5,7)-1,day=+s.slice(8,10);
  if(!day||!Number.isInteger(m)||m>now||m<center-18||m>center+6)continue;
  if((m===now||m===now-12)&&day>today.getDate()&&now>=center-6&&now<=center+6)continue;
  const item=totals.get(m)||{income:0,expense:0};
  item[r.type]+=Math.round(+r.amount*100);totals.set(m,item);
 }
 return [12,0].map(offset=>{
  let income=0,expense=0,seen=false;
  return Array.from({length:13},(_,i)=>{
   const m=center-6+i;
   if(m>now)return null;
   const t=totals.get(m-offset);
   if(t){income+=t.income;expense+=t.expense;seen=true}
   return seen?{income,expense,balance:income-expense}:null;
  });
 });
}
function drawSpendingComparison(month,all){
 const host=$('spendingComparison'),kind=chartKind,center=monthNumber(month),now=monthNumber(new Date());
 const names={income:'Доходы',expense:'Расходы',balance:'Разница'};
 const colors=['#8897ad',kind==='expense'?'#ce3644':kind==='income'?'#10804a':'#2363bc'];
 const title=makeNode('div','chart-heading'),legend=makeNode('div','year-legend');
 for(const [i,name] of ['Годом ранее','Выбранный период'].entries()){
  const item=makeNode('span','',name);item.style.color=colors[i];legend.append(item);
 }
 host.replaceChildren(title,legend);
 for(const key of Object.keys(names)){
  const b=$('chart-'+key);b.setAttribute('aria-pressed',String(key===kind));
  b.onclick=()=>{chartKind=key;drawSpendingComparison(budgetMonth,records())};
 }
 const width=Math.max(240,host.clientWidth||320),step=(width-70)/12,x=i=>56+i*step;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 '+width+' 124');svg.setAttribute('preserveAspectRatio','none');
 svg.setAttribute('tabindex','0');svg.setAttribute('aria-label','Листайте по месяцам или нажмите на месяц');
 host.append(svg);
 const add=(tag,attrs,text)=>{
  const el=document.createElementNS(svg.namespaceURI,tag);
  for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
  if(text!==undefined)el.textContent=text;
  svg.append(el);return el;
 };
 function label(m){return monthNames55[m%12]+' '+Math.floor(m/12)}
 function paint(mid){
  const series=flowWindow(mid,all);
  title.textContent=names[kind]+' нарастающим итогом с '+label(mid-6)+'  ↔';
  svg.replaceChildren();
  const vals=[0];for(const row of series)for(const p of row)if(p)vals.push(p[kind]);
  const low=Math.min(...vals),high=Math.max(...vals),span=high-low||100;
  const y=v=>87-(v-low)*76/span;
  add('rect',{x:x(6)-step/2,y:1,width:step,height:122,fill:'#e5efff',rx:5});
  const ticks=[0];
  for(const v of [high,low,high/2,low/2])if(ticks.every(t=>Math.abs(y(t)-y(v))>=17))ticks.push(v);
  for(const v of ticks){
   add('line',{x1:46,x2:width,y1:y(v),y2:y(v),stroke:v?'#e6ebf1':'#bac6d6'});
   const a=Math.abs(v/100),k=a>=1e9?1e9:a>=1e6?1e6:a>=1e3?1e3:1;
   add('text',{x:44,y:y(v)+3,'text-anchor':'end',fill:'#50647a','font-size':10},
    +(v/100/k).toFixed(k===1?2:1)+({1:'',1000:'т',1000000:'м',1000000000:'млрд'}[k]||''));
  }
  for(let i=0;i<13;i++){
   const m=mid-6+i;
   if(m%12===0)add('line',{x1:x(i)-step/2,x2:x(i)-step/2,y1:1,y2:89,stroke:'#b3c0d1','stroke-dasharray':'3 3'});
   if(step<13&&i%2)continue;
   add('text',{x:x(i),y:101+(i%2&&step<24?12:0),'text-anchor':'middle','font-size':10,'font-weight':i===6?700:400,fill:m>now?'#8996a7':'#334c6b'},monthNames55[m%12]);
   if(i===6)add('text',{x:x(i),y:121,'font-size':10,fill:'#234877','text-anchor':'middle'},Math.floor(m/12));
  }
  series.forEach((row,j)=>{
   const pts=[];row.forEach((p,i)=>{if(p)pts.push([x(i),y(p[kind])])});
   if(!pts.length)return;
   add('polyline',{points:pts.map(t=>t.join(',')).join(' '),stroke:colors[j],'stroke-width':j?2.4:1.6,'stroke-linejoin':'round','stroke-dasharray':j?'none':'4 3',fill:'none'});
   for(const [cx,cy] of pts)add('circle',{cx,cy,r:j?3:2,fill:colors[j]});
  });
  if(vals.length===1)add('text',{x:width/2+20,y:45,fill:'#63748a','text-anchor':'middle','font-size':12},'Нет операций');
 }
 paint(center);
 let start=null,shown=center;
 const limit=m=>Math.max(1900*12,Math.min(Math.max(now,center),m));
 function select(m){
  m=limit(m);
  if(m===center){if(shown!==center)paint(center);shown=center;return}
  budgetMonth=monthDate(m);analysisExpanded.clear();recentExpanded=false;renderBudget();
 }
 svg.onpointerdown=e=>{
  if(start||e.button!==0)return;
  start={id:e.pointerId,x:e.clientX,y:e.clientY};svg.setPointerCapture?.(e.pointerId);
 };
 svg.onpointermove=e=>{
  if(!start||start.id!==e.pointerId)return;
  const dx=e.clientX-start.x;
  if(Math.abs(dx)<Math.abs(e.clientY-start.y))return;
  const next=limit(center-Math.round(dx/step));
  if(shown!==next){shown=next;paint(shown)}
 };
 svg.onpointercancel=()=>{start=null;shown=center;paint(center)};
 svg.onpointerup=e=>{
  if(!start||start.id!==e.pointerId)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
  if(Math.abs(dy)>Math.max(8,Math.abs(dx)))return select(center);
  if(Math.abs(dx)>8)return select(center-Math.sign(dx)*Math.max(1,Math.round(Math.abs(dx)/step)));
  const pos=e.clientX-svg.getBoundingClientRect().left;
  select(pos<46?center:center+Math.round((pos-x(6))/step));
 };
 svg.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(center+(e.key==='ArrowLeft'?-1:1))}};
}
// Six comparable intervals. Preserve the same category/recipient nesting as the report.
function monthlyGroups(month,all,kind,group,filter,today=new Date()){
 const periods=chartPeriods(month,6,false,today);
 const offsets=new Map(periods.map((p,i)=>[p.key,i]));
 const groups=new Map(),has=Array(6).fill(false),prior=new Map();
 for(const r of all){
  const dt=String(r.date),i=offsets.get(dt.slice(0,7)),day=+dt.slice(8,10);
  if(i===undefined||!day||day>periods[i].end||r.amount==null||!Number.isFinite(+r.amount)||!['expense','income'].includes(r.type))continue;
  has[i]=true;
  if(r.type!==kind)continue;
  const path=categoryOf(r),target=r.targetId||'';
  if(filter&&(group==='category'?'t:'+target!==filter:path!==filter.slice(2)&&!path.startsWith(filter.slice(2)+' / ')))continue;
  if(i===4){
   const byTarget=group==='target'&&kind==='expense';
   const id=byTarget?'root:t:'+target:'root:c:'+path.split(' / ')[0];
   prior.set(id,byTarget?targetLabel(target):path.split(' / ')[0]);
  }
  const keys=path.split(' / ').map(v=>'c:'+v);
  if(kind==='expense')group==='category'?keys.push('t:'+target):keys.unshift('t:'+target);
  let key='root';
  for(const part of ['',...keys]){
   if(part)key+=':'+part;
   if(!groups.has(key))groups.set(key,Array(6).fill(0));
   groups.get(key)[i]+=Math.round(r.amount*100);
  }
 }
 return {periods,groups,has,prior};
}
function miniTrend(data,key,income){
 const vals=data.groups.get(key)||Array(6).fill(0),max=Math.max(1,...vals);
 const box=makeNode('div','mini-trend'),bars=makeNode('div','trend-bars');
 for(let i=0;i<6;i++){
  const bar=makeNode('i','');bar.style.height=(vals[i]?Math.max(3,vals[i]*22/max):2)+'px';
  bar.style.background=!data.has[i]?'#e2e7ee':i===5?'#3266bf':i===4?'#7c91ac':'#c5d1e2';
  bars.append(bar);
 }
 const prev=makeNode('span','',monthNames55[data.periods[4].month]+' · '+(data.has[4]?moneyFormat(vals[4]/100):'—'));
 box.append(bars,prev);return box;
}

window.addEventListener('resize',()=>{if(activeSection==='budget')drawSpendingComparison(budgetMonth,records())});
