// Daily totals in kopecks. Empty future days do not extend either line.
function dailyFlow(month,ops,today=new Date()){
 const length=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const days=Array.from({length},(_,i)=>({day:i+1,income:0,expense:0}));
 let end=monthKey(month)===monthKey(today)?today.getDate():length;
 for(const r of ops){
  if(String(r.date).slice(0,7)!==monthKey(month)||!['expense','income'].includes(r.type))continue;
  const day=+String(r.date).slice(8,10);
  if(!days[day-1]||!Number.isFinite(+r.amount))continue;
  days[day-1][r.type]+=Math.round(+r.amount*100);end=Math.max(end,day);
 }
 return {days,end};
}
function drawMoneyDays(month,ops){
 const host=$('moneyDays'),info=$('moneyDayDetails'),{days,end}=dailyFlow(month,ops);
 host.replaceChildren();info.replaceChildren();info.hidden=true;
 const top=Math.max(0,...days.map(d=>Math.max(d.income,d.expense)))/100;
 const unit=10**Math.floor(Math.log10(top||1)),max=Math.ceil((top||1)/unit)*unit;
 const compact=n=>{let [f,label]=n>=1e9?[1e9,' млрд']:n>=1e6?[1e6,' млн']:n>=1000?[1000,' тыс.']:[1,''];return (n/f).toLocaleString('ru-RU',{maximumFractionDigits:3})+label};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const width=Math.max(250,host.clientWidth||320),left=55,right=width-11,base=64;
 svg.setAttribute('viewBox','0 0 '+width+' 83');svg.setAttribute('preserveAspectRatio','none');
 const add=(tag,attrs,text)=>{let el=document.createElementNS(svg.namespaceURI,tag);for(let [key,value] of Object.entries(attrs))el.setAttribute(key,value);if(text!==undefined)el.textContent=text;svg.append(el);return el};
 const x=i=>left+(right-left)*i/(days.length-1),y=cents=>base-55*cents/(max*100);
 const label=(v,a,b,anchor='middle')=>add('text',{x:a,y:b,'font-size':10,fill:'#586b82','text-anchor':anchor},v);
 for(const v of [0,max/2,max]){
  let yy=y(v*100);add('line',{x1:left,x2:right,y1:yy,y2:yy,stroke:'#dce4ef','stroke-width':1});
  label(v?compact(v):'0 ₽',left-6,yy+3,'end');
 }
 days.forEach((d,i)=>{
  add('line',{x1:x(i),x2:x(i),y1:65,y2:68,stroke:'#adbccf'});
  if(d.day===1||d.day===days.length||d.day%5===0&&days.length-d.day>=3)label(d.day,x(i),80);
 });
 const colors={income:'#148347',expense:'#d33740'};
 for(const k of ['income','expense']){
  const visible=days.slice(0,end);
  add('polyline',{points:visible.map((d,i)=>x(i)+','+y(d[k])).join(' '),stroke:colors[k],fill:'none','stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round',...(k==='expense'&&visible.every(d=>d.expense===d.income)?{'stroke-dasharray':'4 4'}:{})});
  visible.forEach((d,i)=>{if(d[k]||end===1)add('circle',{cx:x(i),cy:y(d[k]),r:2.3,fill:colors[k]})});
 }
 if(!top)label('Пока нет операций',(left+right)/2,26);
 const mark=add('line',{y1:5,y2:67,stroke:'#596c84','stroke-dasharray':'3 2',visibility:'hidden'});
 host.append(svg);
 let selected=-1;
 function select(i){
  i=Math.min(end-1,Math.max(0,i));selected=i;
  let d=days[i];mark.setAttribute('x1',x(i));mark.setAttribute('x2',x(i));mark.setAttribute('visibility','visible');
  info.hidden=false;info.replaceChildren(makeNode('b','',new Date(month.getFullYear(),month.getMonth(),i+1).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})),makeNode('span','money-income','Доходы '+moneyFormat(d.income/100)),makeNode('span','money-expense','Расходы '+moneyFormat(d.expense/100)));
 }
 const point=e=>{const box=svg.getBoundingClientRect();let i=Math.round(((e.clientX-box.left)*width/box.width-left)/(right-left)*(days.length-1));if(i>=end)return;select(i)};
 host.onpointerdown=point;host.onpointermove=e=>{if(e.buttons===1)point(e)};
 host.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)){e.preventDefault();select(selected<0?0:selected+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0))}};
 host.onblur=()=>{info.hidden=true;mark.setAttribute('visibility','hidden');selected=-1};
}
window.addEventListener('resize',()=>{if(activeSection==='budget')drawMoneyDays(budgetMonth,records())});
