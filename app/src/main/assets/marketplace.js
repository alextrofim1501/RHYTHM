/* Marketplace imports append normal expense records. Batch metadata lives on each
   record, and therefore follows the existing backup, editing and deletion paths. */
const MARKET_FORMAT='ritm-marketplace';
const marketNorm=s=>String(s).trim().replace(/\s+/g,' ').toLocaleLowerCase('ru-RU');
function marketDateValid(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s&&s>='1900-01-01';
}
function marketParse(raw){
 if(typeof raw!=='string'||raw.length>2*1024*1024)throw Error('Файл слишком большой (до 2 МБ).');
 let file;try{file=JSON.parse(raw.replace(/^\uFEFF/,'').trim())}catch(_){throw Error('Вставь полный JSON-файл, который подготовил ChatGPT.')}
 if(!file||file.format!==MARKET_FORMAT||file.formatVersion!==1||!Array.isArray(file.purchases)||file.purchases.length>500)throw Error('Нужен файл покупок «ritm-marketplace», до 500 позиций. Это не резервная копия.');
 const counts=new Map(),rows=[];let skipped=0;
 const string=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 for(const [i,r] of file.purchases.entries()){
  const bad=()=>{throw Error('Проверь строку '+(i+1)+': название, сумму, категорию, получателя, источник и дату.')};
  if(!r||typeof r!=='object')bad();
  if(['cancelled','canceled','returned','refunded','unavailable','suggestion'].includes(r.status)){skipped++;continue}
  if(!string(r.source,80)||!string(r.title,2000)||!string(r.category,150)||!string(r.target,100)||typeof r.amount!=='number'||!Number.isFinite(r.amount)||r.amount<=0||r.amount>1e10||Math.abs(r.amount*100-Math.round(r.amount*100))>0.001||!(r.date===null||marketDateValid(r.date))||!['received','paid','unverified'].includes(r.status))bad();
  if(r.category.split(' / ').some(x=>!x.trim()||x.includes('/')))bad();
  const source=marketNorm(r.source)==='озон'?'Ozon':marketNorm(r.source)==='вб'?'Wildberries':r.source.trim();
  // Identical purchases in a single export are distinct. Re-importing the same
  // export does not duplicate them, regardless of changes to the mapped category.
  const base=JSON.stringify([marketNorm(source),r.date,Math.round(r.amount*100),marketNorm(r.title)]);
  const occurrence=(counts.get(base)||0)+1;counts.set(base,occurrence);
  const importKey=string(r.purchaseId,200)?JSON.stringify([marketNorm(source),'id',r.purchaseId.trim()]):JSON.stringify([base,occurrence]);
  if(rows.some(v=>v.importKey===importKey))throw Error('Повторяющийся идентификатор покупки в строке '+(i+1)+'.');
  rows.push({source,title:r.title.trim(),amount:r.amount,category:r.category.trim(),target:r.target.trim(),date:r.date||'',status:r.status,importKey});
 }
 return {label:string(file.label,150)?file.label.trim():'Покупки с маркетплейса',rows,skipped};
}
function marketCategoryPaths(tree=catTree.expense){
 let out=[];function walk(nodes,prefix=[]){for(let n of nodes){let path=[...prefix,n.name];out.push(path.join(' / '));walk(n.children||[],path)}}walk(tree);return out;
}
function marketButton(label,fn,cls=''){let b=makeNode('button','market-btn '+cls,label);b.type='button';b.onclick=fn;return b}
function marketExistingKeys(){return new Set(records().map(r=>r.marketKey).filter(Boolean))}
function marketLocalAppend(entries){
 let old=records(),keys=new Set(old.map(r=>r.marketKey).filter(Boolean)),add=entries.filter(r=>!keys.has(r.marketKey));
 // Recheck before commit; stale previews cannot add duplicate keys.
 if(add.length!==entries.length)return -1;
 quickWriteLocal(old.concat(add));return add.length;
}
function marketLocalUndo(batch){let old=records(),next=old.filter(r=>!(r.type==='expense'&&r.marketBatch===batch));quickWriteLocal(next);return old.length-next.length}
function marketCommit(file,chosen){
 if(!chosen.length)throw Error('Выбери хотя бы одну покупку.');
 const keys=marketExistingKeys();
 for(let r of chosen){
  if(keys.has(r.importKey))throw Error('Некоторые покупки уже импортированы. Открой предпросмотр заново.');
  if(!marketDateValid(r.date)||r.date>dayKey())throw Error('Укажи фактическую дату оплаты или получения: '+r.title);
  if(!Number.isFinite(r.amount)||r.amount<=0||r.amount>1e10||Math.abs(r.amount*100-Math.round(r.amount*100))>0.001)throw Error('Проверь сумму: '+r.title);
 }
 let oldCat=JSON.stringify(catTree),oldTargets=JSON.stringify(expenseTargets);
 let nextCat=JSON.parse(oldCat),nextTargets=JSON.parse(oldTargets),created=new Set();
 function mapCategory(name){
  let nodes=nextCat.expense,parts=[];
  for(let p of name.split(' / ')){let n=nodes.find(n=>marketNorm(n.name)===marketNorm(p));if(!n){n={name:p,children:[]};nodes.push(n);created.add('На что: '+[...parts,p].join(' / '))}parts.push(n.name);nodes=n.children}
  return parts.join(' / ');
 }
 function mapTarget(name){
  let t=nextTargets.find(t=>!t.archived&&marketNorm(t.name)===marketNorm(name))||nextTargets.find(t=>marketNorm(t.name)===marketNorm(name));
  if(!t){t={id:'t-market-'+Date.now()+'-'+Math.random(),name};nextTargets.push(t);created.add('Для кого: '+name)}
  else if(t.archived){t.archived=false;created.add('Вернуть в список: '+t.name)}
  return t.id;
 }
 const batch='market-'+Date.now()+'-'+Math.random().toString(36).slice(2),stamp=new Date().toISOString();
 const entries=chosen.map((r,i)=>{let category=mapCategory(r.category),targetId=mapTarget(r.target);return {id:batch+'-'+i,type:'expense',title:category,category,targetId,amount:Math.round(r.amount*100)/100,comment:r.source+' · '+r.title,expression:'',date:r.date+'T12:00:00',marketBatch:batch,marketKey:r.importKey,marketLabel:file.label,marketImportedAt:stamp,marketSource:r.source}});
 if(created.size&&!confirm('Добавить недостающие категории и получателей?\n\n'+[...created].join('\n')))return 0;
 try{
  if(created.size){catTree=nextCat;expenseTargets=nextTargets;normalizeOther();normalizeTargets();saveCat();saveTargets()}
  const count=window.Android?Number(Android.appendMarketplace(JSON.stringify(entries))):marketLocalAppend(entries);
  if(count!==entries.length)throw Error('Не удалось добавить покупки. Записи не изменены.');
  return count;
 }catch(e){if(created.size){catTree=JSON.parse(oldCat);expenseTargets=JSON.parse(oldTargets);try{saveCat();saveTargets()}catch(_){}}throw e}
}
function marketOpen(){
 const d=simpleDialog('Импорт из маркетплейса');d.classList.add('market-dialog');
 d.append(makeNode('p','soft','Выбери JSON-файл покупок или вставь его содержимое. Старые расходы не заменяются.'));
 let area=makeNode('textarea');area.rows=5;area.placeholder='Вставь сюда JSON с покупками';
 let status=makeNode('div','market-warning');status.setAttribute('role','status');
 function preview(raw){try{let parsed=marketParse(raw);if(!parsed.rows.length)throw Error('Нет покупок для импорта.');d.close();marketPreview(parsed)}catch(e){status.textContent=e.message}}
 const fileInput=makeNode('input');fileInput.type='file';fileInput.accept='.json,.txt,application/json,text/plain';fileInput.hidden=true;
 fileInput.onchange=async()=>{try{let f=fileInput.files[0];if(!f)return;if(f.size>2*1024*1024)throw Error('Файл слишком большой (до 2 МБ).');preview(await f.text())}catch(e){status.textContent=e.message}};
 // Android document picker is separate from the full backup picker.
 const receive=raw=>{if(d.open)preview(raw)};
 window.receiveMarketplace=receive;d.addEventListener('close',()=>{if(window.receiveMarketplace===receive)window.receiveMarketplace=marketReceiveFile});
 d.append(marketButton('Выбрать файл',()=>{if(window.Android&&Android.chooseMarketplaceFile)Android.chooseMarketplaceFile();else fileInput.click()}),fileInput,area,marketButton('Проверить вставленные покупки',()=>preview(area.value),'active'),status,marketButton('История импорта / отмена',()=>{d.close();marketHistory()}),marketButton('Закрыть',()=>d.close()));d.showModal();
}
function marketSelect(values,current){
 const s=makeNode('select'),all=[...values],found=all.find(v=>marketNorm(v)===marketNorm(current));
 if(!found)all.push(current);
 for(let v of [...new Set(all)].sort(financeNameCompare)){const o=makeNode('option','',v+(v===current&&!found?' (новая)':''));o.value=v;s.append(o)}
 s.value=found||current;return s;
}
function marketPreview(file){
 const d=simpleDialog('Проверка покупок');d.classList.add('market-dialog');
 const existing=marketExistingKeys(),cards=makeNode('div'),total=makeNode('b'),info=makeNode('div','market-warning'),selected=[];
 d.append(makeNode('p','soft',file.label+' · '+file.rows.length+' поз.'));
 const unknown=file.rows.filter(r=>r.status==='unverified'||!r.date).length;
 if(unknown)d.append(makeNode('p','market-warning',unknown+' поз. без подтверждённой покупки или даты. Они выключены: проверь цену, дату и отметь нужные.'));
 if(file.skipped)d.append(makeNode('p','soft','Пропущено отменённых/возвращённых: '+file.skipped));
 const categories=marketCategoryPaths(),targets=expenseTargets.filter(t=>!t.archived).map(t=>t.name);
 function update(){let active=selected.filter(c=>c.check.checked);total.textContent=active.length+' поз. · '+moneyFormat(sumMoney(active.map(c=>({amount:Number(c.amount.value)||0}))));save.disabled=!active.length;info.textContent=''}
 for(const r of file.rows){
  let card=makeNode('div','market-preview'),header=makeNode('div','rowv'),check=makeNode('input');check.type='checkbox';check.setAttribute('aria-label','Импортировать '+r.title);let duplicate=existing.has(r.importKey);check.disabled=duplicate;check.checked=!duplicate&&r.status!=='unverified'&&!!r.date&&r.date<=dayKey();
  const title=makeNode('div','grow');title.append(makeNode('b','',r.title),makeNode('div','soft',r.source+(duplicate?' · Уже импортировано':r.status==='unverified'?' · Требуется проверка':'')));header.append(check,title);card.append(header);
  const amount=makeNode('input');amount.type='number';amount.step='0.01';amount.min='0.01';amount.value=String(r.amount);
  const date=makeNode('input');date.type='date';date.max=dayKey();date.value=r.date;
  const category=marketSelect(categories,r.category),target=marketSelect(targets,r.target);
  const grid=makeNode('div','market-grid');
  for(let [label,el] of [['Сумма ₽',amount],['Дата расхода',date],['На что?',category],['Для кого?',target]]){let l=makeNode('label','',label);l.append(el);grid.append(l);el.disabled=duplicate}
  card.append(grid);cards.append(card);selected.push({r,check,amount,date,category,target});
  check.onchange=update;amount.oninput=update;
 }
 const summary=makeNode('div','market-summary');
 const save=marketButton('Добавить выбранные расходы',()=>{try{
   const chosen=selected.filter(c=>c.check.checked).map(c=>({...c.r,amount:Number(c.amount.value),date:c.date.value,category:c.category.value,target:c.target.value}));
   const n=marketCommit(file,chosen);if(!n)return;
   const last=chosen.map(r=>r.date).sort().pop();budgetMonth=new Date(last+'T12:00:00');budgetMonth.setDate(1);analysisExpanded.clear();recentExpanded=false;
   d.close();setSection('budget');alert('Добавлено расходов: '+n+' · '+moneyFormat(sumMoney(chosen)));
 }catch(e){info.textContent=e.message||'Не удалось импортировать.'}},'active');
 summary.append(total,info,save,marketButton('Отмена',()=>d.close()));d.append(cards,summary);update();d.showModal();
}
function marketHistory(){
 const d=simpleDialog('История импорта');d.classList.add('market-dialog');const groups=new Map();
 for(let r of records()){if(r.type!=='expense'||!r.marketBatch)continue;if(!groups.has(r.marketBatch))groups.set(r.marketBatch,[]);groups.get(r.marketBatch).push(r)}
 d.append(makeNode('p','soft','Отмена удалит только оставшиеся расходы из выбранной партии, даже если ты исправлял их вручную. Другие записи и категории сохранятся.'));
 if(!groups.size)d.append(makeNode('p','soft','Нет импортированных покупок.'));
 for(let [id,items] of [...groups].sort((a,b)=>String(b[1][0].marketImportedAt).localeCompare(String(a[1][0].marketImportedAt)))){
  const first=items[0],card=makeNode('div','market-preview');card.append(makeNode('b','',first.marketLabel||'Покупки'),makeNode('div','soft',new Date(first.marketImportedAt).toLocaleString('ru-RU')),makeNode('div','',items.length+' поз. · '+moneyFormat(sumMoney(items))));
  let list=makeNode('details');list.append(makeNode('summary','','Посмотреть записи'));
  for(let r of items)list.append(makeNode('div','soft',String(r.date).slice(0,10)+' · '+moneyFormat(r.amount)+' · '+(r.comment||r.title)));
  card.append(list,marketButton('Отменить этот импорт',()=>{if(!confirm('Удалить все оставшиеся записи этой партии? Другие расходы не пострадают.'))return;try{let n=window.Android?Number(Android.undoMarketplace(id)):marketLocalUndo(id);if(n<0)throw Error();d.close();if(activeSection==='budget')renderBudget();marketHistory()}catch(_){alert('Не удалось отменить импорт.')}},'danger'));d.append(card);
 }
 d.append(marketButton('Назад',()=>{d.close();marketOpen()}),marketButton('Закрыть',()=>d.close()));d.showModal();
}

function marketReceiveFile(raw){try{const file=marketParse(raw);if(!file.rows.length)throw Error('Нет покупок для импорта.');marketPreview(file)}catch(e){alert(e.message)}}
window.receiveMarketplace=marketReceiveFile;
