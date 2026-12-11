// Local-only, additive statistics. Existing round and point totals are not migrated
// into invented historical game/day results.
export const GAME_NAMES={
 hangman:'Wortjagd',dictation:'Hör genau',anagram:'Buchstabensalat',
 completion:'Lückenwort',building:'Buchstabenwerk'
};
const GAMES=Object.keys(GAME_NAMES);
const TEXT_GAMES=['dictation','anagram','completion'];
const emptyGame=()=>({rounds:0,solved:0,points:0,firstTry:0,wrongGuesses:0,found:0});
const emptyDay=()=>({rounds:0,solved:0,points:0});
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
export function dayKey(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
function dateBefore(date,days){return new Date(date.getFullYear(),date.getMonth(),date.getDate()-days,12)}
export function createStats(now=new Date()){
 return {version:1,startedOn:dayKey(now),games:Object.fromEntries(GAMES.map(g=>[g,emptyGame()])),days:{},problems:{}}
}
export function ensureStats(progress,now=new Date()){
 const s=progress.stats;
 if(s?.version!==1||typeof s.startedOn!=='string'||!s.games||!s.days||!s.problems)progress.stats=createStats(now);
 else for(const g of GAMES){if(!s.games[g])s.games[g]=emptyGame()}
 return progress.stats
}
export function recordRound(stats,{game,won,points=0,word='',wrongAttempts=0,wrongGuesses=0,found=0},now=new Date()){
 if(!GAMES.includes(game))return;
 const solved=game==='building'?found>0:!!won;
 const g=stats.games[game];g.rounds++;g.solved+=Number(solved);g.points+=count(points);
 if(TEXT_GAMES.includes(game)&&solved&&wrongAttempts===0)g.firstTry++;
 if(game==='hangman')g.wrongGuesses+=count(wrongGuesses);
 if(game==='building')g.found+=count(found);
 const date=dayKey(now),d=stats.days[date]||(stats.days[date]=emptyDay());
 d.rounds++;d.solved+=Number(solved);d.points+=count(points);
 // Wrong letters are a natural part of Wortjagd. Only missed words count
 // there; text games also flag words that required a correction.
 if(word&&game!=='building'&&(!solved||(TEXT_GAMES.includes(game)&&wrongAttempts>0))){
  const id=game+':'+word;
  const entry=stats.problems[id]||(stats.problems[id]={game,word,count:0,lastSeen:date});
  entry.count++;entry.lastSeen=date;
  // Bound storage while keeping the most recent difficult words.
  const keys=Object.keys(stats.problems);
  if(keys.length>1000){
   keys.sort((a,b)=>stats.problems[a].lastSeen.localeCompare(stats.problems[b].lastSeen)||stats.problems[a].count-stats.problems[b].count);
   delete stats.problems[keys[0]]
  }
 }
}
export function summarizeStats(stats,now=new Date()){
 const total=GAMES.reduce((sum,g)=>{
  const x=stats.games[g];sum.rounds+=count(x.rounds);sum.solved+=count(x.solved);sum.points+=count(x.points);return sum
 },emptyDay());
 const today=stats.days[dayKey(now)]||emptyDay();
 let streak=0,offset=today.rounds?0:1;
 while(stats.days[dayKey(dateBefore(now,offset))]?.rounds>0){streak++;offset++}
 const record=Math.max(0,...Object.values(stats.days).map(d=>count(d.rounds)));
 const recent=Array.from({length:7},(_,i)=>{
  const date=dateBefore(now,6-i),d=stats.days[dayKey(date)]||emptyDay();
  return {...d,date:dayKey(date),label:date.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'})}
 });
 const problems=Object.values(stats.problems).filter(p=>GAMES.includes(p.game)).sort((a,b)=>b.count-a.count||b.lastSeen.localeCompare(a.lastSeen)||a.word.localeCompare(b.word,'de')).slice(0,10);
 return {total,today,streak,record,recent,problems}
}
const percent=(n,d)=>d?Math.round(n/d*100):null;
const pct=(n,d)=>d?percent(n,d)+' %':'–';
const fmt=n=>n.toLocaleString('de-DE');
export function renderStatistics(panel,progress,now=new Date()){
 const stats=ensureStats(progress,now),s=summarizeStats(stats,now);
 const el=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e};
 const section=(title)=>{const x=el('section','stat-section');x.append(el('h3','',title));panel.append(x);return x};
 const metric=(label,value)=>{const x=el('div','stat-metric');x.append(el('span','small',label),el('strong','',value));return x};
 const bar=(value,cls='stat-bar')=>{const bg=el('div',cls),fill=el('div','stat-fill');fill.style.width=Math.max(0,Math.min(100,value))+'%';bg.append(fill);bg.setAttribute('aria-hidden','true');return bg};
 panel.replaceChildren(el('h2','','Meine Statistik'),el('p','small stat-intro','Dein persönlicher Fortschritt auf diesem Gerät.'));
 const metrics=el('div','stat-metrics');
 metrics.append(metric('Runden insgesamt',fmt(progress.rounds)),metric('Punkte insgesamt',fmt(progress.points)),
  metric('Erfolgsquote',pct(s.total.solved,s.total.rounds)),metric('Heute',fmt(s.today.rounds)+' Runden'),
  metric('Tagesrekord',fmt(s.record)+' Runden'),metric('Aktuelle Serie',fmt(s.streak)+(s.streak===1?' Tag':' Tage')));
 panel.append(metrics);
 const previous=Math.max(0,progress.rounds-s.total.rounds);
 if(previous)panel.append(el('p','small stat-note',fmt(previous)+' frühere Runden sind nur in Runden und Punkten insgesamt enthalten. Alle Detailwerte werden seit '+stats.startedOn.split('-').reverse().join('.')+' erfasst.'));
 if(!s.total.rounds)panel.append(el('p','small stat-note','Spiele eine Runde, um deine erste Detailstatistik zu sehen.'));
 const games=section('Nach Spiel');
 for(const mode of GAMES){
  const g=stats.games[mode],row=el('div','stat-game'),header=el('div','stat-line');
  header.append(el('strong','',GAME_NAMES[mode]),el('span','stat-value',pct(g.solved,g.rounds)));
  row.append(header,bar(percent(g.solved,g.rounds)||0));
  let detail=fmt(g.rounds)+' Runden · '+fmt(g.points)+' Punkte';
  if(mode==='building')detail+=' · '+fmt(g.found)+' Wörter gebildet';
  else if(mode==='hangman'&&g.rounds)detail+=' · Ø '+(g.wrongGuesses/g.rounds).toLocaleString('de-DE',{maximumFractionDigits:1})+' Fehlversuche';
  else if(TEXT_GAMES.includes(mode)&&g.rounds)detail+=' · '+pct(g.firstTry,g.rounds)+' beim ersten Versuch';
  row.append(el('div','small',detail));games.append(row)
 }
 games.append(el('p','small stat-note','Erfolgreich = Wort gelöst bzw. im Buchstabenwerk mindestens ein Wort gebildet.'));
 const history=section('Letzte 7 Tage');
 const max=Math.max(1,...s.recent.map(d=>d.rounds));
 for(const day of s.recent){
  const row=el('div','stat-day'),header=el('div','stat-line');
  header.append(el('span','',day.label),el('span','small',fmt(day.rounds)+' Runden · '+pct(day.solved,day.rounds)));
  const bg=el('div','stat-bar stat-activity'),played=el('div','stat-played'),solved=el('div','stat-fill');
  played.style.width=(day.rounds/max*100)+'%';solved.style.width=(percent(day.solved,day.rounds)||0)+'%';played.append(solved);bg.append(played);bg.setAttribute('aria-hidden','true');
  row.append(header,bg);history.append(row)
 }
 history.append(el('p','small stat-note','Balken = gespielte Runden; Grün = erfolgreich gelöst.'));
 const problems=section('Meine Problemwörter');
 if(!s.problems.length)problems.append(el('p','small','Noch keine Problemwörter erfasst.'));
 else for(const p of s.problems){
  const row=el('div','stat-problem stat-line'),left=el('div','');
  left.append(el('strong','',p.word),el('div','small',GAME_NAMES[p.game]));
  row.append(left,el('span','small',fmt(p.count)+(p.count===1?' schwierige Runde':' schwierige Runden')));problems.append(row)
 }
 problems.append(el('p','small stat-note','Wörter mit mindestens einem falschen Lösungsversuch oder die du nicht gelöst hast. Bei Wortjagd zählen nur nicht gelöste Runden; Buchstabenwerk hat keine feste Wortlösung.'));
}
