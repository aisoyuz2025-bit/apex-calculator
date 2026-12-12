const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const src=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function load(edit){const m={exports:{}};let s=src;if(edit)s=edit(s);vm.runInNewContext(s,{module:m,Math,Float64Array});return m.exports;}
const A=load();

function assert(cond, msg){ if(!cond){ console.error('FAIL:', msg); process.exitCode=1; } else console.log('ok:', msg); }

const day=A.getPeriod('day'), week=A.getPeriod('week'), month=A.getPeriod('month');
console.log('day', JSON.stringify(day));
console.log('week', JSON.stringify(week));
console.log('month', JSON.stringify(month));

assert(day && day.trades===4 && day.wins===4 && day.winRate===1 && day.turnover===1386 && day.profit===1259.12 && day.minTrade===100 && day.maxTrade===786 && day.maxProfit===723.12, 'day = latest entry 11.12.2026');
assert(day.from==='11.12.2026' && day.to==='11.12.2026' && day.days===1, 'day range is 11.12.2026');
assert(week && week.trades===4 && week.from==='11.12.2026', 'week (hidden) = 11.12 only; Nov entries >7 days before');
assert(week.winRate===1 && week.turnover===1386, 'week winRate/turnover');
// month = December 2026 snapshot
assert(month.trades===172 && month.wins===131, 'month = December snapshot 172 trades / 131 wins');
assert(month.winRate===0.76, 'month winRate override 0.76 (displays 76%)');
assert(month.turnover===77736 && Math.abs(month.profit-29890.12)<1e-9, 'month turnover/profit from December');
assert(month.minTrade===100 && month.maxTrade===1200 && month.maxProfit===723.12, 'month min/max/maxProfit');
assert(month.from==='01.12.2026' && month.to==='12.12.2026' && month.days===12, 'month range 01.12-12.12.2026');
assert(month.payout===0.92, 'month payout 0.92');
assert(month.pairs.length===12 && month.pairs[0]==='AUDCHF_otc' && month.topPair==='AUDCHF_otc', 'month pairs list, AUDCHF_otc first');
assert(day.trades===4 && month.trades===172, 'December trades NOT dumped into day');
assert(A.dailyIsOlderThanSnapshot()===false, '11.12 is inside December -> no stale note on day');
assert(A.dailyIsOlderThanSnapshot(A.DAILY_LOG.slice(0,2))===true, 'Nov-only log -> stale note');
// 11.12 lies inside snapshot 01.12-12.12 -> NOT double counted
assert(month.trades===172 && month.turnover===77736 && Math.abs(month.profit-29890.12)<1e-9 && month.to==='12.12.2026', '11.12 daily entry not double-counted into month snapshot');
assert(A.DAILY_LOG.length===3 && A.DAILY_LOG[2].date==='11.12.2026', 'DAILY_LOG has 3 entries incl. 11.12.2026');
// UI: two tabs, no week, default day, storage key bumped
assert(!/data-period="week"/.test(html) && !/Неделя/.test(html.replace(/\/\*[\s\S]*?\*\//g,'')), 'no week tab in UI');
assert((html.match(/role="tab"/g)||[]).length===2, 'exactly two tabs');
assert(/data-period="day" aria-selected="true"/.test(html), 'day tab marked selected by default');
assert(/var period = 'day';/.test(html) && /apexCalc\.v2/.test(html), "default period 'day', storage key v2");
assert(/grid-template-columns:repeat\(2,1fr\)/.test(html), '2-column tab bar');
// future daily entry after snapshot end is added to month, and becomes the day tab
const fut=A.DAILY_LOG.concat([{ date:'14.12.2026', trades:10, wins:7, turnover:1000, profit:200, minTrade:50, maxTrade:200, maxProfit:90 }]);
const mf=A.getPeriod('month', fut);
assert(mf.trades===182 && mf.wins===138 && mf.to==='14.12.2026' && Math.abs(mf.turnover-78736)<1e-9, 'daily entry after 12.12 added to month snapshot');
assert(Math.abs(mf.winRate-138/182)<1e-12, 'month winRate recomputed from wins after new daily entries');
assert(A.getPeriod('day', fut).trades===10 && A.getPeriod('day', fut).from==='14.12.2026', 'new daily entry becomes day tab');
assert(A.dailyIsOlderThanSnapshot(fut)===false, 'no stale note once a December daily entry exists');
// window logic of the log still works when snapshot is disabled
const fb=A.getPeriod('month', undefined, null);
assert(fb.trades===77 && fb.days===3, 'without snapshot, month falls back to 30-day log sum');
assert(day.payout===0.92 && week.payout===0.92, 'payout applied to periods');

// duplicate date: later entry replaces earlier
const dup=A.normalizeLog([
  { date:'23.11.2026', trades:1, wins:0, turnover:10, profit:-10, minTrade:10, maxTrade:10, maxProfit:0 },
  { date:'23.11.2026', trades:4, wins:4, turnover:200, profit:183, minTrade:50, maxTrade:50, maxProfit:46 }
]);
assert(dup.length===1 && dup[0].trades===4 && dup[0].wins===4, 'later same-date entry replaces earlier');

// window: entry 8 days before latest excluded from week, included in month
const extra=[
  { date:'15.11.2026', trades:10, wins:5, turnover:100, profit:10, minTrade:1, maxTrade:20, maxProfit:5 },
  { date:'21.11.2026', trades:69, wins:52, turnover:5199.38, profit:836.70, minTrade:1, maxTrade:1000, maxProfit:817.88 },
  { date:'23.11.2026', trades:4, wins:4, turnover:200, profit:183, minTrade:50, maxTrade:50, maxProfit:46 }
];
const w2=A.getPeriod('week', extra), m2=A.getPeriod('month', extra, null), d2=A.getPeriod('day', extra);
assert(d2.trades===4, 'day still latest with extra log');
assert(w2.trades===73 && w2.days===2, '15.11 is 8 days before 23.11, excluded from week');
assert(m2.trades===83 && m2.days===3 && m2.wins===61, '15.11 included in month');

// entry 31 days before latest excluded from month
const old=[
  { date:'23.10.2026', trades:8, wins:4, turnover:80, profit:4, minTrade:1, maxTrade:20, maxProfit:5 },
  { date:'23.11.2026', trades:4, wins:4, turnover:200, profit:183, minTrade:50, maxTrade:50, maxProfit:46 }
];
assert(A.getPeriod('month', old, null).trades===4 && A.getPeriod('month', old, null).days===1, '31 days earlier excluded from month');
assert(A.getPeriod('week', old).trades===4, 'old October entry excluded from week');
assert(A.getPeriod('day', old).trades===4, 'day ignores old October entry');

// empty log
assert(A.getPeriod('month', [], null)===null, 'empty log -> null period');

for (const name of ['day','week','month']){
  const S=A.getPeriod(name);
  const start=100, stake=A.defaultStake(start), trades=30;
  const r=A.simulate(start, stake, trades, S);
  console.log(`TAB ${name} start ${start} stake ${stake} EV/trade ${r.ev.toFixed(3)} expected ${(start+30*r.ev).toFixed(2)} | p10 ${Math.round(r.p10)} median ${Math.round(r.median)} p90 ${Math.round(r.p90)} bust ${(r.bust*100).toFixed(2)}%`);
}

// default simulate uses month
const rDef=A.simulate(100, 2, 30);
const rMonth=A.simulate(100, 2, 30, month);
assert(JSON.stringify(rDef)===JSON.stringify(rMonth), 'simulate() without S uses month');

console.log('deterministic', JSON.stringify(A.simulate(20,1,30,week))===JSON.stringify(A.simulate(20,1,30,week)));
assert(JSON.stringify(A.simulate(20,1,30,week))===JSON.stringify(A.simulate(20,1,30,week)), 'deterministic');

let r=A.simulate(20,20,30,week);console.log('all-in stake20 bust%',(r.bust*100).toFixed(1),'median',r.median);
r=A.simulate(20,5,300,week);console.log('stake5 300 trades bust%',(r.bust*100).toFixed(1));

r=A.simulate(100,2,30,{winRate:0.50,payout:0.92});console.log('winRate .50 -> EV',r.ev.toFixed(3),'median',Math.round(r.median),'bust',(r.bust*100).toFixed(1));
assert(Math.abs(r.ev - 100*0.02*(0.50*0.92-0.50))<1e-9, 'EV formula at 50% wr');

r=A.simulate(100,2,30,{winRate:0.75,payout:0.80});console.log('payout .80 wr .75 -> EV',r.ev.toFixed(3),'median',Math.round(r.median));

// 100% win rate: zero bust, tight projections
r=A.simulate(100,2,30,day);
const exact=100+30*2*0.92;
console.log('day 100% wr exact', exact, 'median', r.median, 'p10', r.p10, 'p90', r.p90, 'bust', r.bust);
assert(r.bust===0, '100% wr -> 0% bust');
assert(Math.abs(r.median-exact)<1e-9 && Math.abs(r.p10-exact)<1e-9 && Math.abs(r.p90-exact)<1e-9, '100% wr projections are exact');

let t=Date.now();A.simulate(1000,20,300,month);console.log('ms for 5000x300',Date.now()-t);

// copy: motivational focus note instead of old small-sample warning
assert(!html.includes('Мало сделок'), 'old small-sample warning text removed everywhere');
assert(html.includes('Фокус на качестве, а не на количестве сделок. Полную картину смотри во вкладке «Месяц»'), 'new focus note present');
assert(/\.sample-note\{[^}]*color:#8FE3C4/.test(html) && !/\.sample-note\{[^}]*#F5D27A/.test(html), 'sample-note styled mint, not yellow');
assert(html.includes('Прошлые результаты не гарантируют будущих, торговля может привести к потере всего депозита.'), 'risk disclaimer kept');

// promo block
assert(html.includes('id="promoCode">APEXAI<'), 'promo code APEXAI present');
assert(html.includes('+60% к депозиту'), 'promo bonus +60% present');
assert(html.includes('Мин. депозит $50 · Мин. оборот $1,500'), 'promo terms present');
assert(html.indexOf('id="promo"') > html.indexOf('id="basis"') && html.indexOf('id="promo"') < html.indexOf('<nav class="cta">'), 'promo placed between basis and CTA buttons');
assert(html.includes('navigator.clipboard.writeText') && html.includes("execCommand('copy')") && html.includes('Скопировано ✓'), 'copy button with clipboard API and fallback');
assert(!/обратн(ый|ого) отсч|таймер|countdown/i.test(html), 'no countdown/urgency');

// result card simplified
for (const t of ['Плохая серия','Хорошая серия','В среднем<','Шанс потерять депозит','id="p10"','id="p50"','id="p90"','id="bust"']) assert(!html.includes(t), 'removed from UI: ' + t);
assert(!/\$\('(p10|p50|p90|bust)'\)/.test(html), 'no DOM updates to removed elements');
assert(html.includes('Чистая прибыль') && html.includes('5000 симуляций') && html.includes('Прошлые результаты не гарантируют будущих'), 'median caption, profit line and disclaimer kept');
{ const rr=A.simulate(100,2,30,A.getPeriod('month')); assert(['p10','median','p90','bust'].every(k=>typeof rr[k]==='number'), 'simulate() still returns p10/median/p90/bust'); }
if(process.exitCode) console.error('SOME TESTS FAILED'); else console.log('ALL TESTS PASSED');
