// Compare calendar dates as stored on the phone, without converting them to UTC.
function spendingPeriods(month, records, today = new Date()) {
 const y = month.getFullYear(), m = month.getMonth();
 const current = monthKey(month) === monthKey(today);
 function period(offset) {
  const last = new Date(y, m + offset + 1, 0);
  const end = current ? Math.min(today.getDate(), last.getDate()) : last.getDate();
  return {key:monthKey(last), end, label:(end === 1 ? '' : '1–') +
   new Date(y, m + offset, end).toLocaleDateString('ru-RU', {day:'numeric', month:'long'}),
   income:0, expense:0, count:0};
 }
 const selected = period(0), previous = period(-1);
 for (const r of records) {
  if (r.type !== 'income' && r.type !== 'expense') continue;
  const date = String(r.date || ''), key = date.slice(0,7);
  const p = key === selected.key ? selected : key === previous.key ? previous : null;
  if (!p) continue;
  const day = Number(date.slice(8,10));
  if (!Number.isInteger(day) || day < 1 || day > p.end || r.amount == null || !Number.isFinite(+r.amount)) continue;
  p[r.type] += Math.round(+r.amount * 100);
  p.count++;
 }
 return [selected,previous];
}

function spendingPercent(cents, income) {
 const pct = cents * 100 / income;
 // Rounding must not hide a small overspend or suggest all income was spent.
 if (pct > 0 && pct < 0.1) return '<0,1%';
 if (pct > 99.9 && pct < 100) return '>99,9%';
 if (pct > 100 && pct < 100.1) return '>100%';
 return pct.toLocaleString('ru-RU',{maximumFractionDigits:1}) + '%';
}

function drawSpendingComparison(month, records) {
 const host = $('spendingComparison');
 const [selected,previous] = spendingPeriods(month,records);
 host.replaceChildren(makeNode('div','share-title','Сколько дохода потратили'));
 for (const p of [selected,previous]) {
  const known = p.income > 0, over = p.expense > p.income;
  const row = makeNode('div','share-row' + (p === previous ? ' prior' : '') +
   (over ? ' overspent' : '') + (!known ? ' unknown' : ''));
  const head = makeNode('div','share-head');
  const amount = moneyFormat(p.expense/100);
  head.append(makeNode('b','',p.label),makeNode('span','',known ?
   amount + ' из ' + moneyFormat(p.income/100) : p.count ? 'Расходы ' + amount : 'Нет операций'));
  const line = makeNode('div','share-line'), track = makeNode('div','share-track');
  track.setAttribute('aria-hidden','true');
  if (known) {
   const fill = makeNode('div','share-fill');
   fill.style.width = Math.min(100, Math.max(0, 100 * p.expense / p.income)) + '%';
   track.append(fill);
  }
  line.append(track,makeNode('b','share-value',known ? spendingPercent(p.expense,p.income) :
   p.count ? 'Нет доходов' : '—'));
  row.append(head,line);
  host.append(row);
 }
 const remainder = p => spendingPercent(p.income - p.expense,p.income);
 let note = '', style = '';
 if (selected.expense > selected.income) {
  note = 'Расходы выше доходов на ' + moneyFormat((selected.expense-selected.income)/100);
  style = ' negative';
 } else if (selected.income > 0) {
  note = selected.expense === selected.income ? 'Потратили весь доход' :
   'Осталось ' + remainder(selected) + ' дохода';
  if (previous.income > 0) {
   note += previous.expense > previous.income ? ' · ранее был перерасход' :
    ' · месяц назад ' + remainder(previous);
  }
  if (selected.expense < selected.income) style = ' positive';
 }
 if (note) host.append(makeNode('div','share-note'+style,note));
}
