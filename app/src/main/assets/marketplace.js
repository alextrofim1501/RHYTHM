/* Marketplace imports append normal expense records. Batch metadata lives on each
   record, and therefore follows the existing backup, editing and deletion paths. */
const MARKET_FORMAT='ritm-marketplace';
const marketNorm=s=>String(s).trim().replace(/\s+/g,' ').toLocaleLowerCase('ru-RU');
function marketDateValid(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s&&s>='1900-01-01';
}
// Excel CSV and tab-separated clipboard tables. Delimiters and line breaks
// inside quoted cells belong to the field, including escaped double quotes.
function marketTable(raw){
 let s=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+/,'');
 const hint=s.match(/^sep=([;,\t])\s*\n/i);
 if(hint)s=s.slice(hint[0].length);
 const header=s.split('\n',1)[0],sep=hint?.[1]||(header.includes('\t')?'\t':header.includes(';')?';':',');
 const table=[];let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<=s.length;i++){
  const c=i===s.length?'\n':s[i];
  if(quoted){
   if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}
   else cell+=c;
  }else if(c===sep||c==='\n'){
   row.push(cell.trim());cell='';closed=false;
   if(c==='\n'){if(row.some(Boolean))table.push(row);row=[]}
  }else if(c==='"'&&!cell&&!closed)quoted=true;
  else if(closed){if(!/\s/.test(c))throw Error('Проверь кавычки около строки '+(table.length+1))}
  else cell+=c;
 }
 if(quoted)throw Error('В таблице не закрыты кавычки.');
 return table;
}
function marketCSV(raw){
 const table=marketTable(raw);
 if(!table.length)throw Error('Вставь таблицу вместе с заголовками из Excel.');
 const keys={date:['дата','дата покупки','дата расхода','дата получения','date'],source:['магазин','источник','маркетплейс','source'],title:['товар','наименование','название','название товара','title'],amount:['сумма','сумма ₽','сумма, ₽','цена','amount'],category:['на что','категория','category'],target:['для кого','получатель','target'],id:['id','id покупки','идентификатор','идентификатор покупки','purchaseid'],status:['статус','status']};
 const head=table.shift().map(v=>marketNorm(v).replace(/\?$/,''));
 const index={};
 for(const [k,variants] of Object.entries(keys)){
  const cols=head.map((v,i)=>variants.includes(v)?i:-1).filter(i=>i!==-1);
  if(cols.length>1)throw Error('Повторяется столбец «'+variants[0]+'».');
  if(!cols.length&&!['id','status'].includes(k))throw Error('Нужны заголовки таблицы: Дата, Магазин, Товар, Сумма, На что?, Для кого?.');
  index[k]=cols[0];
 }
 const purchases=[];
 for(const [i,row] of table.entries()){
  const fail=msg=>{throw Error('Строка '+(i+2)+'. '+msg)};
  if(row.length!==head.length)fail('Проверь количество столбцов.');
  const get=k=>row[index[k]]||'';
  const state=marketNorm(get('status'));
  if(/^(возврат|возвращ[её]н|отмен|рекомендация|returned|cancelled|canceled|refunded|suggestion|unavailable)/.test(state)){purchases.push({status:'returned'});continue}
  let date=get('date')||null;
  if(date){
   let m=date.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2}|\d{4})$/);
   if(m)date=(m[3].length===2?'20':'')+m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
   if(!marketDateValid(date))fail('Укажи дату в формате ДД.ММ.ГГГГ.');
  }
  const value=get('amount').replace(/\s/g,'').replace(/(₽|руб\.?|р\.)$/i,'').replace(',','.');
  if(!/^\d+(\.\d{1,2})?$/.test(value)||Number(value)<=0)fail('Проверь сумму.');
  const purchaseId=get('id');
  if(purchaseId.length>200)fail('Слишком длинный ID.');
  let status=(!date||!['','получен','получено','оплачен','оплачено','received','paid'].includes(state))?'unverified':'received';
  purchases.push({source:get('source'),date,title:get('title'),amount:Number(value),category:get('category'),target:get('target'),purchaseId,status});
 }
 const names=[...new Set(purchases.map(p=>p.source).filter(Boolean))].join(', ');
 return {format:MARKET_FORMAT,formatVersion:1,label:(names||'Покупки')+' · таблица',purchases};
}
// Stable text identifier for an existing 0.50 key. For edited Excel rows the
// ID stays unchanged, even if title, amount, date and row order have changed.
function marketIdentity(key){
 let parts;try{parts=JSON.parse(key)}catch(_){return key}
 if(parts[1]==='id')return /^rd-[0-9a-f]{16}$/.test(parts[2])?parts[2]:key;
 let a=2166136261,b=5381;
 for(let i=0;i<key.length;i++){const c=key.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c}
 return 'rd-'+[a,b].map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
}
function marketMatches(){
 const map=new Map();for(const r of records())if(r.type==='expense'&&r.marketKey)map.set(marketIdentity(r.marketKey),r);
 return map;
}
function marketDifferent(r,old){
 return !!old&&(r.amount!==Number(old.amount)||r.date!==String(old.date).slice(0,10)||marketNorm(r.category)!==marketNorm(old.category)||marketNorm(r.target)!==marketNorm(targetLabel(old.targetId))||old.comment!==r.source+' · '+r.title);
}

function marketParse(raw){
 if(typeof raw!=='string'||raw.length>2*1024*1024)throw Error('Файл слишком большой (до 2 МБ).');
 const text=raw.trim();
 let file;
 if(/^[{\[]/.test(text)){try{file=JSON.parse(text)}catch(_){throw Error('Не удалось прочитать JSON. Проверь содержимое файла.')}}else file=marketCSV(raw);
 if(!file||file.format!==MARKET_FORMAT||file.formatVersion!==1||!Array.isArray(file.purchases)||file.purchases.length>500)throw Error('Подойдут CSV и JSON с покупками, до 500 позиций. Для резервной копии выбери «Импорт всех данных».');
 const counts=new Map(),seenKeys=new Set(),rows=[];let skipped=0;
 const string=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 for(const [i,r] of file.purchases.entries()){
  const bad=()=>{throw Error('Проверь строку '+(i+1)+': название, сумму, категорию, получателя, источник и дату.')};
  if(!r||typeof r!=='object')bad();
  if(['cancelled','canceled','returned','refunded','unavailable','suggestion'].includes(r.status)){skipped++;continue}
  if(!string(r.source,80)||!string(r.title,2000)||!string(r.category,150)||!string(r.target,100)||typeof r.amount!=='number'||!Number.isFinite(r.amount)||r.amount<=0||r.amount>1e10||Math.abs(r.amount*100-Math.round(r.amount*100))>0.001||!(r.date===null||marketDateValid(r.date))||!['received','paid','unverified'].includes(r.status))bad();
  if(r.category.split(' / ').some(x=>!x.trim()||x.includes('/')))bad();
  const source=marketNorm(r.source)==='озон'?'Ozon':['вб','wb','вайлдберриз'].includes(marketNorm(r.source))?'Wildberries':r.source.trim();
  // Identical purchases in a single export are distinct. Re-importing the same
  // export does not duplicate them, regardless of changes to the mapped category.
  const base=JSON.stringify([marketNorm(source),r.date,Math.round(r.amount*100),marketNorm(r.title)]);
  const occurrence=(counts.get(base)||0)+1;counts.set(base,occurrence);
  const importKey=string(r.purchaseId,200)?JSON.stringify([marketNorm(source),'id',r.purchaseId.trim()]):JSON.stringify([base,occurrence]);
  const identity=marketIdentity(importKey);if(seenKeys.has(identity))throw Error('Повторяющийся идентификатор покупки в строке '+(i+1)+'.');
  seenKeys.add(identity);rows.push({source,title:r.title.trim(),amount:r.amount,category:r.category.trim(),target:r.target.trim(),date:r.date||'',status:r.status,importKey});
 }
 return {label:string(file.label,150)?file.label.trim():'Покупки с маркетплейса',rows,skipped};
}
function marketCategoryPaths(tree=catTree.expense){
 let out=[];function walk(nodes,prefix=[]){for(let n of nodes){let path=[...prefix,n.name];out.push(path.join(' / '));walk(n.children||[],path)}}walk(tree);return out;
}
function marketButton(label,fn,cls=''){let b=makeNode('button','market-btn '+cls,label);b.type='button';b.onclick=fn;return b}
function marketLocalAppend(entries){
 const result=records().slice();
 for(const r of entries){
  let i=result.findIndex(v=>v.marketKey===r.marketKey);
  if(r.replaceMarketId){
   if(i<0||result[i].id!==r.replaceMarketId||result[i].marketBatch!==r.replaceMarketBatch)return -1;
   const old=result[i],next={...r,id:old.id,marketPrevious:old};delete next.replaceMarketId;delete next.replaceMarketBatch;result[i]=next;
  }else if(i>=0)return -1;
  else result.push(r);
 }
 quickWriteLocal(result);return entries.length;
}
function marketLocalUndo(batch){
 let n=0,rows=[];for(let r of records()){
  if(r.type==='expense'&&r.marketBatch===batch){n++;if(r.marketPrevious)rows.push(r.marketPrevious)}
  else rows.push(r);
 }
 quickWriteLocal(rows);return n;
}
function marketCommit(file,chosen){
 if(!chosen.length)throw Error('Выбери хотя бы одну покупку.');
 const matches=marketMatches();
 for(let r of chosen){
  const old=matches.get(marketIdentity(r.importKey));
  if(old?(!r.replaceMarketId||r.replaceMarketId!==old.id||r.replaceMarketBatch!==old.marketBatch):r.replaceMarketId)throw Error('Некоторые покупки уже импортированы. Открой предпросмотр заново.');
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
 const entries=chosen.map((r,i)=>{let category=mapCategory(r.category),targetId=mapTarget(r.target);return {id:batch+'-'+i,type:'expense',title:category,category,targetId,amount:Math.round(r.amount*100)/100,comment:r.source+' · '+r.title,expression:'',date:r.date+'T12:00:00',marketBatch:batch,marketKey:matches.get(marketIdentity(r.importKey))?.marketKey||r.importKey,replaceMarketId:r.replaceMarketId,replaceMarketBatch:r.replaceMarketBatch,marketLabel:file.label,marketImportedAt:stamp,marketSource:r.source}});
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
 d.append(makeNode('p','soft','Выбери CSV или JSON. Можно вставить таблицу из Excel вместе с заголовками. Сохраняй ID при исправлениях, чтобы обновлять покупки без дублей.'));
 let area=makeNode('textarea');area.rows=5;area.placeholder='Дата, Магазин, Товар, Сумма, На что?, Для кого?, ID (необязательно)';
 let status=makeNode('div','market-warning');status.setAttribute('role','status');
 function preview(raw){try{let parsed=marketParse(raw);if(!parsed.rows.length)throw Error('Нет покупок для импорта.');d.close();marketPreview(parsed)}catch(e){status.textContent=e.message}}
 const fileInput=makeNode('input');fileInput.type='file';fileInput.accept='.csv,.tsv,.json,.txt,text/csv,text/tab-separated-values,application/json,text/plain';fileInput.hidden=true;
 fileInput.onchange=async()=>{try{let f=fileInput.files[0];if(!f)return;if(f.size>2*1024*1024)throw Error('Файл слишком большой (до 2 МБ).');let bytes=new Uint8Array(await f.arrayBuffer()),text=new TextDecoder().decode(bytes);if(bytes[0]===255&&bytes[1]===254)text=new TextDecoder('utf-16le').decode(bytes);else if(text.includes('\uFFFD'))text=new TextDecoder('windows-1251').decode(bytes);preview(text)}catch(e){status.textContent=e.message}};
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
 const existing=marketMatches(),cards=makeNode('div'),total=makeNode('b'),info=makeNode('div','market-warning'),selected=[];
 d.append(makeNode('p','soft',file.label+' · '+file.rows.length+' поз.'));
 const unknown=file.rows.filter(r=>r.status==='unverified'||!r.date).length;
 if(unknown)d.append(makeNode('p','market-warning',unknown+' поз. без подтверждённой покупки или даты. Они выключены: проверь цену, дату и отметь нужные.'));
 if(file.skipped)d.append(makeNode('p','soft','Пропущено отменённых/возвращённых: '+file.skipped));
 const categories=marketCategoryPaths(),targets=expenseTargets.filter(t=>!t.archived).map(t=>t.name);
 const matched=file.rows.filter(r=>existing.has(marketIdentity(r.importKey)));
 const changed=matched.filter(r=>marketDifferent(r,existing.get(marketIdentity(r.importKey))));
 let editing=false;
 if(matched.length)d.append(makeNode('p','soft','Уже в расходах — '+matched.length+'. Отличаются от сохранённых — '+changed.length+'.'));
 if(changed.length){
  const mode=marketButton('Обновить отличающиеся ('+changed.length+')',()=>{
   editing=!editing;
   for(const c of selected)if(c.changed){
    c.card.hidden=!editing;c.check.checked=editing&&c.r.status!=='unverified'&&!!c.r.date&&c.r.date<=dayKey();
   }
   mode.textContent=editing?'Пропустить существующие':'Обновить отличающиеся ('+changed.length+')';
   update();
  });d.append(mode);
 }
 function update(){
  const active=selected.filter(c=>c.check.checked),updates=active.filter(c=>c.old).length;
  total.textContent='Новых '+(active.length-updates)+' · Обновить '+updates+' · '+moneyFormat(sumMoney(active.map(c=>({amount:Number(c.amount.value)||0}))));
  save.disabled=!active.length;save.hidden=!active.length;save.textContent=updates?'Сохранить выбранные изменения':'Добавить выбранные расходы';info.textContent='';
 }
 for(const r of file.rows){
  let card=makeNode('div','market-preview'),header=makeNode('div','rowv'),check=makeNode('input');check.type='checkbox';check.setAttribute('aria-label','Импортировать '+r.title);const old=existing.get(marketIdentity(r.importKey)),changed=marketDifferent(r,old);
  if(old&&!changed)continue;
  card.hidden=!!old;check.checked=!old&&r.status!=='unverified'&&!!r.date&&r.date<=dayKey();
  const title=makeNode('div','grow');title.append(makeNode('b','',r.title),makeNode('div','soft',r.source+(old?' · Будет обновлено':r.status==='unverified'?' · Требуется проверка':'')));header.append(check,title);card.append(header);
  if(old)card.append(makeNode('div','market-warning','Сейчас в истории: '+String(old.date).slice(0,10)+' · '+moneyFormat(old.amount)+' · '+old.category+' / '+targetLabel(old.targetId)+' · '+old.comment));
  const amount=makeNode('input');amount.type='number';amount.step='0.01';amount.min='0.01';amount.value=String(r.amount);
  const date=makeNode('input');date.type='date';date.max=dayKey();date.value=r.date;
  const category=marketSelect(categories,r.category),target=marketSelect(targets,r.target);
  const grid=makeNode('div','market-grid');
  for(let [label,el] of [['Сумма ₽',amount],['Дата расхода',date],['На что?',category],['Для кого?',target]]){let l=makeNode('label','',label);l.append(el);grid.append(l)}
  card.append(grid);cards.append(card);selected.push({r,check,amount,date,category,target,card,old,changed});
  check.onchange=update;amount.oninput=update;
 }
 const summary=makeNode('div','market-summary');
 const save=marketButton('Добавить выбранные расходы',()=>{try{
   const chosen=selected.filter(c=>c.check.checked).map(c=>({...c.r,replaceMarketId:c.old?.id,replaceMarketBatch:c.old?.marketBatch,amount:Number(c.amount.value),date:c.date.value,category:c.category.value,target:c.target.value}));
   const updates=chosen.filter(r=>r.replaceMarketId).length;
   if(updates&&!confirm('Обновить '+updates+' ранее записанных покупок? Значения из таблицы заменят в них сумму, дату, категории и комментарий. Отменить можно в истории импорта.'))return;
   const n=marketCommit(file,chosen);if(!n)return;
   const last=chosen.map(r=>r.date).sort().pop();budgetMonth=new Date(last+'T12:00:00');budgetMonth.setDate(1);analysisExpanded.clear();recentExpanded=false;
   d.close();setSection('budget');alert('Добавлено: '+(n-updates)+'. Обновлено: '+updates+'.');
 }catch(e){info.textContent=e.message||'Не удалось импортировать.'}},'active');
 summary.append(total,info,save,marketButton('Отмена',()=>d.close()));d.append(cards,summary);update();d.showModal();
}
function marketHistory(){
 const d=simpleDialog('История импорта');d.classList.add('market-dialog');const groups=new Map();
 for(let r of records()){if(r.type!=='expense'||!r.marketBatch)continue;if(!groups.has(r.marketBatch))groups.set(r.marketBatch,[]);groups.get(r.marketBatch).push(r)}
 d.append(makeNode('p','soft','Отмена удалит добавленные расходы и вернёт прежние значения обновлённых. Ручные правки этих строк тоже отменятся. Если покупку обновляли несколько раз, отменяй с последнего импорта.'));
 if(!groups.size)d.append(makeNode('p','soft','Нет импортированных покупок.'));
 for(let [id,items] of [...groups].sort((a,b)=>String(b[1][0].marketImportedAt).localeCompare(String(a[1][0].marketImportedAt)))){
  const first=items[0],card=makeNode('div','market-preview');card.append(makeNode('b','',first.marketLabel||'Покупки'),makeNode('div','soft',new Date(first.marketImportedAt).toLocaleString('ru-RU')),makeNode('div','',items.length+' поз. · '+moneyFormat(sumMoney(items))));
  let list=makeNode('details');list.append(makeNode('summary','','Посмотреть записи'));
  for(let r of items)list.append(makeNode('div','soft',(r.marketPrevious?'Обновлено · ':'')+String(r.date).slice(0,10)+' · '+moneyFormat(r.amount)+' · '+(r.comment||r.title)));
  card.append(list,marketButton('Отменить этот импорт',()=>{if(!confirm('Отменить эту партию? Новые записи удалятся, обновлённые вернутся к прежним значениям.'))return;try{let n=window.Android?Number(Android.undoMarketplace(id)):marketLocalUndo(id);if(n<0)throw Error();d.close();if(activeSection==='budget')renderBudget();marketHistory()}catch(_){alert('Не удалось отменить импорт.')}},'danger'));d.append(card);
 }
 d.append(marketButton('Назад',()=>{d.close();marketOpen()}),marketButton('Закрыть',()=>d.close()));d.showModal();
}

function marketReceiveFile(raw){try{const file=marketParse(raw);if(!file.rows.length)throw Error('Нет покупок для импорта.');marketPreview(file)}catch(e){alert(e.message)}}
window.receiveMarketplace=marketReceiveFile;
