import {createSpeechPlayer} from './speech.js?v=1';
import {createReportPanel} from './report.js?v=1';
import {ensureStats,recordRound,renderStatistics} from './stats.js?v=1';
let speechOptions={};
try{speechOptions={synth:window.speechSynthesis,Utterance:window.SpeechSynthesisUtterance}}catch{}
const speech=createSpeechPlayer(speechOptions);
const $=s=>document.querySelector(s);
function configureInput(input,enterKey='go'){
 input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocorrect','off');
 input.setAttribute('autocapitalize','none');input.setAttribute('enterkeyhint',enterKey);input.inputMode='text';
}
const ALPHABET='abcdefghijklmnopqrstuvwxyzäöüß';
const labels={
 hangman:['Wortjagd','Tippe auf einen Buchstaben, um das versteckte Wort zu erraten. Richtige Buchstaben werden überall im Wort angezeigt. Du hast sieben Fehlversuche.'],
 dictation:['Hör genau','Tippe auf „Wort anhören“ und schreibe das ganze Wort so, wie du es gehört hast.'],
 anagram:['Buchstabensalat','Bringe alle angezeigten Buchstaben in die richtige Reihenfolge und schreibe das gesuchte Wort.'],
 completion:['Lückenwort','Schreibe nur die fehlenden Buchstaben von links nach rechts, nicht das ganze Wort.','Beispiel: H · U · → AS (HAUS).'],
 building:['Buchstabenwerk','Fülle die Wortfelder mit gültigen Wörtern der passenden Länge. Weitere gültige Wörter zählen als Bonuswörter. Jedes Wort muss mindestens drei Buchstaben haben. Du darfst jeden Buchstaben beliebig oft verwenden.']
};
let words=[],accepted=new Set(),game='hangman',round=null,lastKey='';
const seenWords=new Set();
const STATE='wortgefuehl-v1';
let view='play';
let progress;try{progress=JSON.parse(localStorage.getItem(STATE))}catch{}
if(!progress||!Number.isInteger(progress.rounds)||!Number.isInteger(progress.points))progress={rounds:0,points:0};
ensureStats(progress);
function normalize(s){return s.normalize('NFC').trim().toLocaleLowerCase('de-DE')}
function chars(s){return Array.from(normalize(s))}
function renderScore(){localStorage.setItem(STATE,JSON.stringify(progress));$('#rounds').textContent=progress.rounds+' Runden gespielt';$('#score').textContent=progress.points+' Punkte'}
function pick(min=4,max=10){
 let eligible=words.filter(w=>w.key.length>=min&&w.key.length<=max);
 if(!eligible.length)eligible=words;
 let pool=eligible.filter(w=>!seenWords.has(w.key));
 if(!pool.length){for(const w of eligible)seenWords.delete(w.key);pool=eligible.filter(w=>w.key!==lastKey);if(!pool.length)pool=eligible}
 const w=pool[Math.floor(Math.random()*pool.length)];seenWords.add(w.key);lastKey=w.key;return w
}
function display(){return round.word.spellings[0]||round.word.key}
function feedback(message,cls=''){const el=$('#feedback');el.textContent=message;el.className='feedback '+cls}
function element(tag,klass,content){const e=document.createElement(tag);if(klass)e.className=klass;if(content!==undefined)e.textContent=content;return e}
function button(label,klass,click){const b=element('button',klass,label);b.type='button';b.addEventListener('click',click);return b}
function setup(){const panel=$('#game-panel');panel.replaceChildren();const heading=element('div','panel-heading');const h=element('h2','',labels[game][0]);const hint=element('div','panel-note',labels[game][1]);heading.append(h,hint);if(labels[game][2])heading.append(element('p','example',labels[game][2]));const area=element('div','puzzle-area');area.id='area';const message=element('div','feedback');message.id='feedback';message.setAttribute('role','status');panel.append(heading,area,message);return area}
function done(win,why,bonus=10){if(round.done)return;round.done=true;speech.stop();if(round.audioStatus)round.audioStatus.textContent='';progress.rounds++;if(win)progress.points+=bonus;recordRound(ensureStats(progress),{game,won:win,points:win?bonus:0,word:display(),wrongAttempts:round.wrongAttempts||0,wrongGuesses:round.errors||0,found:round.found?.size||0});renderScore();feedback(why,win?'good':'bad');$('#area').querySelectorAll('input,button').forEach(x=>x.disabled=true);const next=button('Nächstes Wort →','primary next-word',()=>{newRound();$('#area input')?.focus()});$('#game-panel').insertBefore(next,$('.report-panel'));next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'})}
function surrender(area){area.append(button('Auflösen','secondary',()=>done(false,'Die Lösung: '+display()+'.')))}
function textAnswer(area,answer,question){
 const form=element('form','actions');const input=element('input','answer');
 input.id='answer';input.required=true;configureInput(input,'done');input.setAttribute('aria-label',question);input.placeholder=question;
 const submit=element('button','primary','Prüfen');submit.type='submit';form.append(input,submit);
 form.addEventListener('submit',e=>{
  e.preventDefault();if(round.done)return;
  round.lastInput=input.value;
  if(normalize(input.value)===normalize(answer))done(true,'Richtig: '+display()+'!');
  else{round.wrongAttempts=(round.wrongAttempts||0)+1;feedback('Noch nicht. Versuch es erneut.','bad');input.focus();input.select()}
 });
 area.append(form);surrender(area);return form
}
function renderHangman(area){
 round.used=new Set();round.errors=0;
 const owner=round,letters=chars(owner.word.key);
 const status=element('div','small attempts');const tiles=element('div','tiles');
 const keyboard=element('div','keyboard');keyboard.setAttribute('role','group');keyboard.setAttribute('aria-label','Buchstaben raten');
 const refresh=()=>{
  status.textContent='Noch '+(7-owner.errors)+' Fehlversuche';
  tiles.replaceChildren(...letters.map(ch=>element('span','tile '+(owner.used.has(ch)?'revealed':'missing'),owner.used.has(ch)?(ch==='ß'?'ẞ':ch.toLocaleUpperCase('de-DE')):'·')));
  tiles.setAttribute('aria-label',letters.map(ch=>owner.used.has(ch)?ch:'unbekannt').join(', '));
  owner.puzzle=[...tiles.children].map(t=>t.textContent).join(' ');
 };
 for(const layout of ['ß','qwertzuiopü','asdfghjklöä','yxcvbnm']){
  const row=element('div','key-row');
  keyboard.append(row);
  if(layout==='ß')row.append(status);
  for(const ch of layout){
   const letter=ch==='ß'?'ẞ':ch.toLocaleUpperCase('de-DE');
   const key=button(letter,'key',()=>{
    if(round!==owner||owner.done||owner.used.has(ch))return;
    owner.lastInput=ch;owner.used.add(ch);
    const hit=letters.includes(ch);if(!hit)owner.errors++;
    key.disabled=true;key.classList.add(hit?'correct':'incorrect');
    key.setAttribute('aria-label',letter+(hit?' – richtig':' – falsch'));
    refresh();
    if(letters.every(c=>owner.used.has(c)))done(true,'Gefunden: '+display()+'!');
    else if(owner.errors===7)done(false,'Leider nicht: '+display()+'.');
   });
  key.dataset.letter=ch;key.setAttribute('aria-label','Buchstabe '+letter);row.append(key);
  }
 }
 area.append(tiles,keyboard);refresh();surrender(area)
}
function renderDictation(area){
 const owner=round;
 const status=element('div','audio-status small');status.setAttribute('role','status');owner.audioStatus=status;
 const help=element('details','audio-help');
 help.append(element('summary','','Kein Ton? Audio-Hilfe'));
 help.append(element('p','','Versuche es mit der automatischen Stimmwahl. Wenn du Wortgefühl über WhatsApp geöffnet hast, kopiere den Link und öffne ihn direkt in Safari oder Chrome. Prüfe auch den Lautlosmodus und verbundene Bluetooth-Geräte.'));
 const info=element('div','audio-diagnostics');
 function updateDiagnostics(){
  const d=speech.diagnostics();
  info.textContent=[
   'Technische Informationen (nur auf diesem Gerät):',
   'Browser: '+navigator.userAgent,
   'Sprachausgabe: '+(d.available?'verfügbar':'nicht verfügbar'),
   'Stimmen: '+d.voiceCount+'; Deutsch: '+(d.germanVoices.join(', ')||'keine gemeldet'),
   'Letzte Stimme: '+d.lastVoice,
   'Letzter Status: '+d.lastResult
  ].join('\n')
 }
 let retryDefault=false;
 function listen(useDefault=false){
  if(round!==owner||round.done)return;
  speech.play(display(),{useDefault,onStatus:(state,code)=>{
   if(round!==owner||round.done)return;
   owner.audioLastResult=code;
   status.className='audio-status small'+(state==='error'?' bad':'');
   if(state==='starting')status.textContent='Sprachausgabe wird gestartet …';
   if(state==='speaking')status.textContent='Wiedergabe läuft …';
   if(state==='ended'){status.textContent='Wiedergabe beendet.';retryDefault=false}
   if(state==='error'){
    status.textContent='Sprachausgabe nicht möglich. Tippe erneut oder öffne Wortgefühl direkt in Safari oder Chrome.';
    retryDefault=!useDefault;
   }
   if(help.open)updateDiagnostics()
  }})
 }
 help.append(button('Automatische Stimme versuchen','secondary',()=>listen(true)),info);
 help.addEventListener('toggle',()=>{if(help.open)updateDiagnostics()});
 area.append(button('▶ Wort anhören','secondary',()=>listen(retryDefault)),status);
 textAnswer(area,round.word.key,'Gehörtes Wort');
 area.append(help)
}
function shuffle(word){const a=chars(word);for(let z=0;z<12;z++){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}if(a.join('')!==word)break}return a.join('')}
function renderAnagram(area){round.puzzle=shuffle(round.word.key).toLocaleUpperCase('de-DE');area.append(element('div','scramble',round.puzzle));textAnswer(area,round.word.key,'Entschlüsseltes Wort')}
function renderCompletion(area){const letters=chars(round.word.key);const hidden=new Set();const count=Math.max(1,Math.floor(letters.length*.38));while(hidden.size<count)hidden.add(Math.floor(Math.random()*letters.length));const tiles=element('div','tiles');letters.forEach((ch,i)=>tiles.append(element('span','tile',hidden.has(i)?'·':(ch==='ß'?'ẞ':ch.toLocaleUpperCase('de-DE')))));const missing=[...hidden].sort((a,b)=>a-b).map(i=>letters[i]).join('');round.puzzle=[...tiles.children].map(t=>t.textContent).join(' ');round.expected=missing;area.append(tiles);textAnswer(area,missing,'Fehlende Buchstaben')}
function canBuild(word,source){const available=new Set(chars(source));return chars(word).every(c=>available.has(c))}
function buildingTargets(source){
 const available=new Set(chars(source)), groups=new Map();
 for(const w of words){
  const n=chars(w.key).length;
  if(w.key===source||n<3||n>9||!chars(w.key).every(c=>available.has(c)))continue;
  if(!groups.has(n))groups.set(n,[]);
  groups.get(n).push(w);
 }
 const targets=[], quotas={3:5,4:4,5:4,6:2};
 for(const [n,pool] of groups){
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
 }
 for(const [n,q] of Object.entries(quotas))targets.push(...(groups.get(Number(n))||[]).splice(0,q));
 for(const n of [...groups.keys()].sort((a,b)=>a-b)){
  if(targets.length>=15)break;
  targets.push(...groups.get(n).splice(0,15-targets.length));
 }
 return targets.sort((a,b)=>chars(a.key).length-chars(b.key).length||a.key.localeCompare(b.key,'de'));
}
function renderBuilding(area){
 round.found=new Set();
 round.targets=buildingTargets(round.word.key);
 const quotas=new Map();
 for(const w of round.targets){const n=chars(w.key).length;quotas.set(n,(quotas.get(n)||0)+1)}
 const filled=new Map(), bonusWords=new Set();
 round.puzzle=chars(shuffle([...new Set(chars(round.word.key))].join(''))).map(c=>c==='ß'?'ẞ':c.toLocaleUpperCase('de-DE')).join(' · ');
 const letterDisplay=element('div','scramble',round.puzzle);
 area.append(element('div','small','Deine Buchstaben:'),letterDisplay,button('⇄ Buchstaben mischen','secondary',()=>{
  if(round.done)return;
  const current=round.puzzle.split(' · ').join('').toLocaleLowerCase('de-DE');
  round.puzzle=chars(shuffle(current)).map(c=>c==='ß'?'ẞ':c.toLocaleUpperCase('de-DE')).join(' · ');
  letterDisplay.textContent=round.puzzle;
 }));
 const counter=element('div','small'), board=element('div','building-targets'), found=element('div','found-list');
 const form=element('form','actions'), field=element('input','answer');
 field.id='answer';field.required=true;configureInput(field);field.setAttribute('aria-label','Wort bilden');field.placeholder='Dein Wort';
 const submit=element('button','primary','Eintragen');submit.type='submit';form.append(field,submit);
 function refresh(reveal=false){
  const hits=[...filled.values()].reduce((sum,list)=>sum+list.length,0);
  const bonus=[...bonusWords].sort((a,b)=>a.localeCompare(b,'de'));
  counter.textContent=hits+' von '+round.targets.length+' Wortzielen · '+bonus.length+' Bonuswörter';
  board.replaceChildren();
  for(const [n,count] of quotas){
   const label=element('div','small',n+' Buchstaben');label.style.marginTop='8px';board.append(label);
   const row=element('div','target-row');Object.assign(row.style,{display:'flex',flexWrap:'wrap',gap:'6px',marginTop:'5px'});
   const list=filled.get(n)||[];
   const suggestions=round.targets.filter(w=>chars(w.key).length===n&&!round.found.has(w.key));
   for(let i=0;i<count;i++){
    const hit=i<list.length, suggestion=reveal&&!hit?suggestions[i-list.length]:null;
    const tile=element('span','target-word',hit?list[i]:suggestion?(suggestion.spellings[0]||suggestion.key):Array(n).fill('·').join(' '));
    Object.assign(tile.style,{border:'1px solid currentColor',borderRadius:'5px',padding:'5px 8px',color:hit?'#d4f65b':suggestion?'#f0a080':'inherit',opacity:hit||suggestion?'1':'.65',fontVariantNumeric:'tabular-nums'});
    tile.setAttribute('aria-label',hit?'Gefunden: '+tile.textContent:suggestion?'Mögliches Wort: '+tile.textContent:n+' Buchstaben, noch offen');row.append(tile);
   }
   board.append(row);
  }
  found.textContent=bonus.length?'Bonuswörter: '+bonus.join(' · '):'';
  return hits;
 }
 area.append(counter,board,form,found);
 form.addEventListener('submit',e=>{
  e.preventDefault();if(round.done)return;round.lastInput=field.value;const w=normalize(field.value);field.value='';field.focus();
  if(chars(w).length<3){feedback('Mindestens drei Buchstaben.','bad');return}
  if(w===round.word.key){feedback('Versuche ein anderes Wort.','bad');return}
  if(round.found.has(w)){feedback('Schon gefunden.','bad');return}
  if(!canBuild(w,round.word.key)){feedback('Verwende nur die vorgegebenen Buchstaben.','bad');return}
  if(!accepted.has(w)){feedback('Dieses Wort steht nicht im Wörterbuch.','bad');return}
  round.found.add(w);
  const n=chars(w).length,list=filled.get(n)||[],isGoal=list.length<(quotas.get(n)||0);
  if(isGoal){list.push(words.find(item=>item.key===w)?.spellings[0]||w);filled.set(n,list)}else bonusWords.add(w);
  const hits=refresh();
  feedback(round.targets.length&&hits===round.targets.length?'Alle Wortziele erreicht! Du kannst weitere Bonuswörter sammeln.':isGoal?'Wortziel erreicht!':'Bonuswort gefunden!','good');
 });
 area.append(button('Runde beenden','secondary',()=>{refresh(true);done(true,round.found.size+' Wörter gefunden.',Math.min(10,round.found.size)*2)}));
 refresh();
}
function reportContext(owner,mode){
 const clip=(value,max=200)=>Array.from(String(value??'')).slice(0,max).join('');
 const context=mode==='hangman'?'Geratene Buchstaben: '+[...owner.used].join(' ')+'; Fehlversuche: '+owner.errors
 :mode==='building'?'Gefundene Wörter: '+[...owner.found].join(', ')
 :mode==='dictation'?'Audio: '+(owner.audioLastResult||owner.audioStatus?.textContent||''):'';
 return {game:mode,word:clip(owner.word.key,100),solution:clip(owner.word.spellings[0]||owner.word.key,100),
  puzzle:clip(owner.puzzle||'',200),expected:clip(owner.expected??(mode==='building'?'':owner.word.key),100),
  last_input:clip(owner.lastInput,100),current_input:clip($('#answer')?.value,100),
  feedback:clip($('#feedback')?.textContent,300),context:clip(context,500),completed:owner.done};
}
function newRound(){if(!words.length)return;speech.stop();round={word:game==='building'?pick(6,9):pick(4,10),done:false};const area=setup();if(game==='hangman')renderHangman(area);if(game==='dictation')renderDictation(area);if(game==='anagram')renderAnagram(area);if(game==='completion')renderCompletion(area);if(game==='building')renderBuilding(area);const form=area.querySelector('form');if(form)form.after($('#feedback'));const owner=round,mode=game;$('#game-panel').append(createReportPanel(()=>reportContext(owner,mode)))}
async function load(){let data;try{const response=await fetch('data/words.json',{cache:'no-store'});if(!response.ok)throw Error('not installed');data=await response.json()}catch{try{const response=await fetch('data/sample.json');if(!response.ok)throw Error('fixture absent');data=await response.json()}catch{$('#game-panel').textContent='Kein Wörterbuch gefunden. Siehe README.md.';return}}if(!data||data.schema_version!==1||!Array.isArray(data.accepted)||!Array.isArray(data.solutions)){$('#game-panel').textContent='Ungültiges Wörterbuch.';return}accepted=new Set(data.accepted);words=data.solutions.filter(w=>accepted.has(w.key)&&w.key.length>=3&&w.spellings?.length);if(!words.length){$('#game-panel').textContent='Keine gültigen Wörter gefunden.';return}const note=element('p',data.fixture?'small dictionary-demo':'small dictionary-info',data.fixture?'Demo-Wörterbuch: '+words.length+' Lösungswörter. Echte Wortkern-Daten installieren (README.md).':'Wortkern · '+words.length.toLocaleString('de-DE')+' Lösungswörter · '+accepted.size.toLocaleString('de-DE')+' gültige Eingabewörter');$('footer').append(note);if(data.fixture)$('.overview').after(note);newRound()}
function switchView(next){
 view=next;const isStats=view==='stats';
 if(isStats){speech.stop();if(round?.audioStatus)round.audioStatus.textContent='';renderStatistics($('#stats-panel'),progress)}
 $('#game-panel').hidden=isStats;$('.game-selector').hidden=isStats;$('#stats-panel').hidden=!isStats;
 $('#view-play').setAttribute('aria-pressed',String(!isStats));$('#view-stats').setAttribute('aria-pressed',String(isStats));
}
$('#view-play').addEventListener('click',()=>switchView('play'));
$('#view-stats').addEventListener('click',()=>switchView('stats'));
$('#game-choice').addEventListener('change',e=>{game=e.target.value;newRound()});
$('#reset').addEventListener('click',()=>{if(!confirm('Fortschritt und Statistik wirklich löschen?'))return;progress={rounds:0,points:0};ensureStats(progress);renderScore();newRound();if(view==='stats')renderStatistics($('#stats-panel'),progress)});renderScore();load();

// Physical keys are optional; phones use the game's one-tap letter grid.
document.addEventListener('keydown',e=>{
 if(view!=='play'||!round||round.done||game!=='hangman'||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.target?.closest?.('input,textarea,select,[contenteditable],.report-panel'))return;
 const ch=normalize(e.key);
 if(ch.length!==1||!ALPHABET.includes(ch))return;
 const key=[...document.querySelectorAll('.keyboard .key')].find(b=>b.dataset.letter===ch);
 if(key&&!key.disabled){e.preventDefault();key.click()}
});
