import test from 'node:test';
import assert from 'node:assert/strict';
import {createStats,ensureStats,recordRound,summarizeStats,renderStatistics,dayKey,GAME_NAMES} from '../stats.js';
const date=(day)=>new Date(2026,11,day,12);
const make=(stats,game,won,other={},when=date(11))=>recordRound(stats,{game,won,points:won?10:0,word:'Haus',...other},when);

test('legacy totals survive migration; detailed history is not fabricated',()=>{
 const progress={rounds:169,points:1156};const s=ensureStats(progress,date(11));
 assert.equal(progress.rounds,169);assert.equal(progress.points,1156);
 assert.equal(s.startedOn,'2026-12-11');assert.equal(summarizeStats(s,date(11)).total.rounds,0);
 make(s,'dictation',true);assert.equal(ensureStats(progress,date(12)),s);assert.equal(s.games.dictation.rounds,1)
});
test('all five modes contribute rounds, points and meaningful success',()=>{
 const s=createStats(date(11));make(s,'hangman',true,{wrongGuesses:3});make(s,'dictation',true);
 make(s,'anagram',true,{wrongAttempts:1});make(s,'completion',false);
 make(s,'building',true,{found:0,points:0});make(s,'building',true,{found:3,points:6});
 assert.deepEqual(summarizeStats(s,date(11)).total,{rounds:6,solved:4,points:36});
 assert.equal(s.games.hangman.wrongGuesses,3);assert.equal(s.games.dictation.firstTry,1);assert.equal(s.games.anagram.firstTry,0);
 assert.equal(s.games.building.found,3);assert.equal(s.games.building.solved,1);
 assert.equal(s.days['2026-12-11'].rounds,6)
});
test('difficult words distinguish corrections, missed words, and ordinary hangman guesses',()=>{
 const s=createStats(date(11));make(s,'hangman',true,{wrongGuesses:6});make(s,'hangman',false);
 make(s,'dictation',true,{wrongAttempts:2,word:'Ärger'});make(s,'dictation',false,{word:'Ärger'},date(12));
 make(s,'completion',true,{word:'Buch'});make(s,'building',true,{found:0,points:0});
 const p=summarizeStats(s,date(12)).problems;
 assert.equal(p.length,2);assert.equal(p[0].word,'Ärger');assert.equal(p[0].count,2);assert.equal(p[0].lastSeen,'2026-12-12');
 assert.equal(p[1].game,'hangman')
});
test('seven-day summary shows inactive days, today, daily record and ongoing streak',()=>{
 const s=createStats(date(8));make(s,'hangman',true,{},date(8));make(s,'hangman',true,{},date(10));
 for(let i=0;i<3;i++)make(s,'dictation',true,{},date(11));
 const t=summarizeStats(s,date(11));assert.equal(t.today.rounds,3);assert.equal(t.record,3);assert.equal(t.streak,2);
 assert.equal(t.recent.length,7);assert.equal(t.recent[0].date,'2026-12-05');assert.equal(t.recent[0].rounds,0);
 assert.equal(summarizeStats(s,date(12)).streak,2);assert.equal(summarizeStats(s,date(13)).streak,0)
});
test('calendar dates cross month/year boundaries and persisted statistics survive JSON',()=>{
 const s=createStats(new Date(2026,11,31,12));make(s,'completion',true,{},new Date(2026,11,31,12));make(s,'completion',true,{},new Date(2027,0,1,12));
 const restored=JSON.parse(JSON.stringify(s));assert.equal(dayKey(new Date(2027,0,1,12)),'2027-01-01');
 assert.equal(summarizeStats(restored,new Date(2027,0,1,12)).streak,2)
});
class El{
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.style={}}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children}
 setAttribute(){}
 allText(){return [this.textContent,...this.children.map(x=>x.allText())].join(' ')}
}
test('stats UI clearly separates historical totals and real detail; displays all games',()=>{
 const original=globalThis.document;globalThis.document={createElement:tag=>new El(tag)};
 try{
  const p={rounds:169,points:1156};const s=ensureStats(p,date(11));const panel=new El('section');
  renderStatistics(panel,p,date(11));let text=panel.allText();
  assert.match(text,/169 frühere Runden/);assert.match(text,/Erfolgsquote –/);assert.match(text,/Spiele eine Runde/);
  make(s,'dictation',true,{wrongAttempts:1,word:'Ärger'});p.rounds++;p.points+=10;
  renderStatistics(panel,p,date(11));text=panel.allText();
  assert.match(text,/Erfolgsquote 100 %/);assert.match(text,/Ärger/);assert.match(text,/169 frühere Runden/);
  for(const name of Object.values(GAME_NAMES))assert(text.includes(name));
 }finally{globalThis.document=original}
});
