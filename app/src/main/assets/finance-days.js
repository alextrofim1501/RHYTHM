// Month totals are kept in kopecks. No dates are parsed as UTC.
const monthNames55=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
let chartKind='balance';
function chartPeriods(month,n,annual=false,today=new Date()){
 const partial=monthKey(month)===monthKey(today);
 return Array.from({length:n},(_,i)=>{
  const d=new Date(month.getFullYear()-(annual?n-1-i:0),month.getMonth()-(annual?0:n-1-i),1);
  const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  return {key:monthKey(d),month:d.getMonth(),year:d.getFullYear(),end:partial?Math.min(today.getDate(),last):last};
 });
}
function yearlyFlow(month,records,today=new Date()){
 return chartPeriods(month,2,true,today).map(p=>{
  const points=Array.from({length:p.month+1},()=>({income:0,expense:0,count:0}));
  for(const r of records){
   if(!['expense','income'].includes(r.type)||r.amount==null||!Number.isFinite(+r.amount))continue;
   const date=String(r.date),i=+date.slice(5,7)-1,day=+date.slice(8,10);
   if(+date.slice(0,4)!==p.year||!points[i]||!day||(i===p.month&&day>p.end))continue;
   points[i][r.type]+=Math.round(r.amount*100);points[i].count++;
  }
  let income=0,expense=0,count=0;
  return {...p,points:points.map(v=>{
   income+=v.income;expense+=v.expense;count+=v.count;
   return count?{income,expense,balance:income-expense}:null;
  })};
 });
}
function drawSpendingComparison(month,all){
 const host=$('spendingComparison'),series=yearlyFlow(month,all),kind=chartKind;
 const names={income:'Доходы',expense:'Расходы',balance:'Разница'};
 const last=month.getMonth(),colors=['#8796aa',kind==='expense'?'#d33740':kind==='income'?'#10804a':'#2363bc'];
 const title=makeNode('div','chart-heading',names[kind]+' с начала года');
 const legend=makeNode('div','year-legend');
 const values=[0];
 for(const [i,s] of series.entries()){
  for(const pt of s.points)if(pt)values.push(pt[kind]);
  const item=makeNode('span','',s.year+(s.points.some(Boolean)?'':' · нет данных'));
  item.style.color=colors[i];legend.append(item);
 }
 host.replaceChildren(title,legend);
 for(const key of Object.keys(names)){
  const b=$('chart-'+key);b.setAttribute('aria-pressed',String(key===kind));
  b.onclick=()=>{chartKind=key;drawSpendingComparison(budgetMonth,records())};
 }
 if(values.length===1){host.append(makeNode('div','soft','За выбранные периоды нет операций'));return}
 const width=Math.max(240,host.clientWidth||320),x=i=>51+i*(width-66)/11;
 const low=Math.min(...values),high=Math.max(...values),span=(high-low)||100;
 const y=n=>10+(high-n)*88/span;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 '+width+' 124');svg.setAttribute('preserveAspectRatio','none');
 const add=(tag,attrs,text)=>{
  const el=document.createElementNS(svg.namespaceURI,tag);
  for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
  if(text!==undefined)el.textContent=text;
  svg.append(el);return el;
 };
 function moneyLabel(n){
  const v=n/100,a=Math.abs(v);
  const [scale,suffix]=a>=1e9?[1e9,' млрд']:a>=1e6?[1e6,' млн']:a>=1000?[1000,' т.']:[1,''];
  return (v/scale).toLocaleString('ru-RU',{maximumFractionDigits:scale===1?2:1})+suffix;
 }
 const ticks=[0];
 for(const v of [high,low,high/2,low/2])if(ticks.every(t=>Math.abs(y(t)-y(v))>=17))ticks.push(v);
 for(const v of ticks){
  add('line',{x1:50,x2:width-9,y1:y(v),y2:y(v),stroke:v?'#e3e9f0':'#97a9be'});
  add('text',{x:46,y:y(v)+3,'font-size':10,fill:'#52657d','text-anchor':'end'},moneyLabel(v));
 }
 for(let i=0;i<12;i++){
  if(width<310&&i%2&&i!==last||width<310&&last%2&&i===last-1)continue;
  add('text',{x:x(i),y:117,'font-size':10,'text-anchor':'middle',fill:i===last?'#144d9d':i>last?'#99a6b7':'#52657d','font-weight':i===last?700:400},monthNames55[i]);
 }
 const mark=add('line',{y1:4,y2:103,stroke:'#a2b2c5','stroke-dasharray':'3 3'});
 for(const [i,s] of series.entries()){
  const points=[];
  s.points.forEach((pt,j)=>{if(pt)points.push([x(j),y(pt[kind])])});
  if(!points.length)continue;
  add('polyline',{points:points.map(p=>p.join(',')).join(' '),stroke:colors[i],fill:'none','stroke-width':i?2.6:2,'stroke-linejoin':'round','stroke-dasharray':i?'none':'4 3'});
  for(const [cx,cy] of points)add('circle',{cx,cy,r:i?3:2.1,fill:colors[i]});
 }
 const info=makeNode('div','year-info');
 function select(j){
  mark.setAttribute('x1',x(j));mark.setAttribute('x2',x(j));
  info.replaceChildren(makeNode('b','',monthNames55[j]));
  for(const i of [1,0]){
   const pt=series[i].points[j],item=makeNode('span','',series[i].year+' · '+(pt?moneyFormat(pt[kind]/100):'—'));
   item.style.color=colors[i];info.append(item);
  }
 }
 function point(e){
  const box=svg.getBoundingClientRect();
  const j=Math.round(((e.clientX-box.left)*width/box.width-51)*11/(width-66));
  if(j>=0&&j<=last)select(j);
 }
 svg.onpointerdown=point;svg.onpointermove=e=>{if(e.buttons===1)point(e)};
 host.append(svg,info);select(last);
}
window.addEventListener('resize',()=>{if(activeSection==='budget')drawSpendingComparison(budgetMonth,records())});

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
 const delta=vals[5]-vals[4],color=delta===0?'#52657d':(delta>0)===income?'#087948':'#c62d38';
 const text=data.has[4]?(delta?(delta>0?'↑ +':'↓ −')+moneyFormat(Math.abs(delta)/100):'Без изменений'):'Нет данных';
 for(let i=0;i<6;i++){
  const bar=makeNode('i','');bar.style.height=(vals[i]?Math.max(3,vals[i]*22/max):2)+'px';
  bar.style.background=!data.has[i]?'#e2e7ee':i===5?'#3266bf':i===4?'#7c91ac':'#c5d1e2';
  bars.append(bar);
 }
 const prev=makeNode('span','',monthNames55[data.periods[4].month]+' · '+(data.has[4]?moneyFormat(vals[4]/100):'—'));
 const diff=makeNode('b','',text);diff.style.color=data.has[4]?color:'#65748a';
 box.append(bars,prev,diff);return box;
}
