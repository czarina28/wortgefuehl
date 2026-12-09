const $=s=>document.querySelector(s);
const touchLayout=()=>matchMedia('(max-width:760px), (pointer:coarse)').matches;
function configureInput(input){
 input.setAttribute('autocorrect','off');input.setAttribute('autocapitalize','none');
 input.setAttribute('enterkeyhint','done');input.inputMode='text';
}
const ALPHABET='abcdefghijklmnopqrstuvwxyzäöüß';
const labels={
 hangman:['Wortjagd','Errate das verborgene Wort. Sieben Fehlversuche sind erlaubt.'],
 dictation:['Hör genau','Höre das Wort und schreibe es auf.'],
 anagram:['Buchstabensalat','Ordne die Buchstaben neu.'],
 completion:['Lückenwort','Schreibe nur die fehlenden Buchstaben in ihrer Reihenfolge.'],
 building:['Buchstabenwerk','Bilde so viele kürzere Wörter wie möglich.']
};
let words=[],accepted=new Set(),game='hangman',round=null,lastKey='';
const seenWords=new Set();
const STATE='wortgefuehl-v1';
let progress;try{progress=JSON.parse(localStorage.getItem(STATE))}catch{}
if(!progress||!Number.isInteger(progress.rounds)||!Number.isInteger(progress.points))progress={rounds:0,points:0};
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
function setup(){const panel=$('#game-panel');panel.replaceChildren();const heading=element('div','panel-heading');const h=element('h2','',labels[game][0]);const hint=element('div','panel-note',labels[game][1]);heading.append(h,hint);const area=element('div','puzzle-area');area.id='area';const message=element('div','feedback');message.id='feedback';panel.append(heading,area,message);return area}
function done(win,why,bonus=10){if(round.done)return;round.done=true;progress.rounds++;if(win)progress.points+=bonus;renderScore();feedback(why,win?'good':'bad');$('#area').querySelectorAll('input,button').forEach(x=>x.disabled=true);const next=button(touchLayout()?'Nächstes Wort →':'Nächstes Wort → (Leertaste)','primary next-word',newRound);$('#game-panel').append(next);next.focus({preventScroll:true});if(touchLayout())next.scrollIntoView({block:'nearest'})}
function surrender(area){area.append(button('Auflösen','secondary',()=>done(false,'Die Lösung: '+display()+'.')))}
function characterBar(input){
 const bar=element('div','character-bar');
 bar.setAttribute('role','group');bar.setAttribute('aria-label','Deutsche Sonderzeichen');
 for(const ch of ['ä','ö','ü','ß','Ä','Ö','Ü','ẞ']){
  const b=button(ch,'key',()=>{
   if(input.disabled)return;
   const start=input.selectionStart??input.value.length;
   const end=input.selectionEnd??start;
   input.setRangeText(ch,start,end,'end');
   input.focus({preventScroll:true});
   input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  b.setAttribute('aria-label','Zeichen '+ch+' einfügen');
  b.addEventListener('mousedown',e=>e.preventDefault());
  bar.append(b);
 }
 return bar;
}
function textAnswer(area,answer,question){const form=element('form','actions');const input=element('input','answer');input.id='answer';input.required=true;input.autocomplete='off';input.spellcheck=false;configureInput(input);input.setAttribute('aria-label',question);const submit=element('button','primary','Prüfen');submit.type='submit';form.append(input,submit);form.addEventListener('submit',e=>{e.preventDefault();if(round.done)return;if(normalize(input.value)===normalize(answer)){done(true,'Richtig: '+display()+'!')}else{feedback('Noch nicht. Versuch es erneut.','bad');input.select()}});form.insertBefore(characterBar(input),submit);area.append(form);surrender(area);if(!touchLayout())input.focus();return form}
function renderHangman(area){round.used=new Set();round.errors=0;const status=element('div','small');const tiles=element('div','tiles');const keyboard=element('div','keyboard');const refresh=()=>{status.textContent='Noch '+(7-round.errors)+' Fehlversuche';tiles.replaceChildren(...chars(round.word.key).map(ch=>element('span','tile '+(round.used.has(ch)?'revealed':'missing'),round.used.has(ch)?(ch==='ß'?'ẞ':(ch==='ß'?'ẞ':ch.toLocaleUpperCase('de-DE'))):'·')))};area.append(status,tiles,keyboard);for(const ch of 'qwertzuiopüasdfghjklöäyxcvbnmß'){const b=button((ch==='ß'?'ẞ':ch.toLocaleUpperCase('de-DE')),'key',()=>{if(round.done)return;round.used.add(ch);b.disabled=true;if(!round.word.key.includes(ch))round.errors++;refresh();if(chars(round.word.key).every(c=>round.used.has(c)))done(true,'Gefunden: '+display()+'!');else if(round.errors===7)done(false,'Leider nicht: '+display()+'.')});b.dataset.letter=ch;b.setAttribute('aria-label','Buchstabe '+ch);keyboard.append(b)}refresh();surrender(area)}
function speak(){if(!('speechSynthesis' in window)){feedback('Sprachausgabe wird von diesem Browser nicht unterstützt.','bad');return}const sound=new SpeechSynthesisUtterance(display());sound.lang='de-DE';sound.rate=.8;sound.onerror=()=>feedback('Sprachausgabe konnte nicht gestartet werden.','bad');speechSynthesis.cancel();speechSynthesis.speak(sound)}
function renderDictation(area){area.append(button('▶ Wort anhören','secondary',speak));textAnswer(area,round.word.key,'Gehörtes Wort');}
function shuffle(word){const a=chars(word);for(let z=0;z<12;z++){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}if(a.join('')!==word)break}return a.join('')}
function renderAnagram(area){area.append(element('div','scramble',shuffle(round.word.key).toLocaleUpperCase('de-DE')));textAnswer(area,round.word.key,'Entschlüsseltes Wort')}
function renderCompletion(area){const letters=chars(round.word.key);const hidden=new Set();const count=Math.max(1,Math.floor(letters.length*.38));while(hidden.size<count)hidden.add(Math.floor(Math.random()*letters.length));const tiles=element('div','tiles');letters.forEach((ch,i)=>tiles.append(element('span','tile',hidden.has(i)?'·':(ch==='ß'?'ẞ':ch.toLocaleUpperCase('de-DE')))));const missing=[...hidden].sort((a,b)=>a-b).map(i=>letters[i]).join('');area.append(tiles);textAnswer(area,missing,'Fehlende Buchstaben')}
function canBuild(word,source){const inventory=new Map();for(const c of chars(source))inventory.set(c,(inventory.get(c)||0)+1);for(const c of chars(word)){const n=inventory.get(c)||0;if(!n)return false;inventory.set(c,n-1)}return true}
function renderBuilding(area){round.found=new Set();area.append(element('div','small','Deine Buchstaben:'),element('div','scramble',chars(round.word.key).join(' · ').toLocaleUpperCase('de-DE')));const counter=element('div','small','0 Wörter gefunden');const found=element('div','found-list');const form=element('form','actions');const field=element('input','answer');field.required=true;field.autocomplete='off';field.spellcheck=false;configureInput(field);field.setAttribute('aria-label','Wort bilden');const submit=element('button','primary','Eintragen');submit.type='submit';form.append(field,submit);form.insertBefore(characterBar(field),submit);area.append(counter,form,found);form.addEventListener('submit',e=>{e.preventDefault();if(round.done)return;const w=normalize(field.value);field.value='';if(w.length<3){feedback('Mindestens drei Buchstaben.','bad');return}if(w===round.word.key){feedback('Versuche ein kürzeres Wort.','bad');return}if(round.found.has(w)){feedback('Schon gefunden.','bad');return}if(!canBuild(w,round.word.key)){feedback('Nicht genug passende Buchstaben.','bad');return}if(!accepted.has(w)){feedback('Dieses Wort steht nicht im Wörterbuch.','bad');return}round.found.add(w);counter.textContent=round.found.size+' Wörter gefunden';found.textContent=[...round.found].sort().join(' · ');feedback('Gefunden!','good')});area.append(button('Runde beenden','secondary',()=>done(true,round.found.size+' Wörter gefunden.',Math.min(10,round.found.size)*2)));if(!touchLayout())field.focus()}
function newRound(){if(!words.length)return;if('speechSynthesis'in window)speechSynthesis.cancel();round={word:game==='building'?pick(6,9):pick(4,10),done:false};const area=setup();if(game==='hangman')renderHangman(area);if(game==='dictation')renderDictation(area);if(game==='anagram')renderAnagram(area);if(game==='completion')renderCompletion(area);if(game==='building')renderBuilding(area)}
async function load(){let data;try{const response=await fetch('data/words.json',{cache:'no-store'});if(!response.ok)throw Error('not installed');data=await response.json()}catch{try{const response=await fetch('data/sample.json');if(!response.ok)throw Error('fixture absent');data=await response.json()}catch{$('#game-panel').textContent='Kein Wörterbuch gefunden. Siehe README.md.';return}}if(!data||data.schema_version!==1||!Array.isArray(data.accepted)||!Array.isArray(data.solutions)){$('#game-panel').textContent='Ungültiges Wörterbuch.';return}accepted=new Set(data.accepted);words=data.solutions.filter(w=>accepted.has(w.key)&&w.key.length>=3&&w.spellings?.length);if(!words.length){$('#game-panel').textContent='Keine gültigen Wörter gefunden.';return}const note=element('p',data.fixture?'small dictionary-demo':'small dictionary-info',data.fixture?'Demo-Wörterbuch: '+words.length+' Lösungswörter. Echte Wortkern-Daten installieren (README.md).':'Wortkern · '+words.length.toLocaleString('de-DE')+' Lösungswörter · '+accepted.size.toLocaleString('de-DE')+' gültige Eingabewörter');$('footer').append(note);if(data.fixture)$('.overview').after(note);newRound()}
document.querySelectorAll('[data-game]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-game]').forEach(x=>x.classList.toggle('active',x===b));game=b.dataset.game;newRound()}));
$('#reset').addEventListener('click',()=>{if(!confirm('Fortschritt wirklich löschen?'))return;progress={rounds:0,points:0};renderScore();newRound()});renderScore();load();

document.addEventListener('keydown',e=>{
 if(!round||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
 if(round.done&&(e.code==='Space'||e.key===' ')){e.preventDefault();newRound();return}
 if(round.done||game!=='hangman'||e.target.matches('input,textarea,[contenteditable=true]'))return;
 const ch=normalize(e.key);
 if(ch.length!==1||!ALPHABET.includes(ch))return;
 e.preventDefault();
 const key=[...document.querySelectorAll('.key')].find(b=>b.dataset.letter===ch);
 if(key&&!key.disabled)key.click();
});
