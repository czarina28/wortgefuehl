import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpeechPlayer} from '../speech.js';

function fixture({voices=[],supported=true,throwSpeak=false,throwVoices=false}={}){
 let now=0,id=0;
 const timers=new Map(),events=[],utterances=[],listeners={};
 const calls={cancel:0,resume:0};
 const synth={
  voices, speaking:false,pending:false,paused:false,
  getVoices(){if(throwVoices)throw Error('getVoices');return this.voices},
  addEventListener(event,fn){listeners[event]=fn},
  cancel(){calls.cancel++;this.speaking=false;this.pending=false;utterances.at(-1)?.onerror?.({error:'canceled'})},
  resume(){calls.resume++;this.paused=false},
  speak(u){if(throwSpeak)throw new Error('speak');utterances.push(u)}
 };
 class Utterance{constructor(text){this.text=text}}
 const player=createSpeechPlayer({synth:supported?synth:undefined,Utterance:supported?Utterance:undefined,
  setTimer(fn,ms){const n=++id;timers.set(n,{fn,at:now+ms});return n},
  clearTimer(n){timers.delete(n)}
 });
 function advance(ms){
  const end=now+ms;
  for(;;){
   const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!next||next[1].at>end)break;
   now=next[1].at;timers.delete(next[0]);next[1].fn()
  }now=end
 }
 function play(useDefault=false){player.play('Überraschung',{useDefault,onStatus:(...args)=>events.push(args)});return utterances.at(-1)}
 return {synth,player,calls,events,utterances,play,advance,listeners,timers}
}
const de={name:'Deutsch',lang:'de-DE',localService:true};
const en={name:'English',lang:'en-US',default:true};
test('selects a German voice and retains requested German language and rate',()=>{
 const f=fixture({voices:[en,{name:'Austria',lang:'de-AT',localService:true},de]});
 const u=f.play();
 assert.equal(u.voice,de);assert.equal(u.lang,'de-DE');assert.equal(u.text,'Überraschung');assert.equal(u.rate,.8);
 assert.equal(f.calls.cancel,0);assert.deepEqual(f.events,[['starting','Wiedergabe angefordert']]);
 u.onstart();u.onend();f.advance(30000);
 assert.equal(f.events.at(-1)[0],'ended');assert.equal(f.timers.size,0)
});
test('empty, delayed, or inaccessible voice lists do not block a click',()=>{
 const f=fixture();const a=f.play();assert.equal(a.voice,undefined);a.onend();
 f.synth.voices=[en,de];f.listeners.voiceschanged();const b=f.play();assert.equal(b.voice,de);
 assert.equal(fixture({throwVoices:true}).play().lang,'de-DE')
});
test('explicit fallback uses automatic voice selection',()=>{
 const f=fixture({voices:[de]});const a=f.play();a.onerror({error:'voice-unavailable'});
 assert.equal(f.events.at(-1)[1],'voice-unavailable');
 const b=f.play(true);assert.equal(b.voice,undefined);assert.equal(b.lang,'de-DE')
});
test('missing start and hanging playback produce bounded errors',()=>{
 const f=fixture();const a=f.play();f.advance(5000);
 assert.equal(f.events.at(-1)[0],'error');assert.match(f.events.at(-1)[1],/Kein Startsignal/);assert.equal(f.calls.cancel,1);
 a.onend();assert.equal(f.events.at(-1)[0],'error');
 const b=f.play();b.onstart();f.advance(12000);assert.match(f.events.at(-1)[1],/Zeitlimit/);assert.equal(f.timers.size,0)
});
test('old utterance events cannot update a newer attempt or another game',()=>{
 const f=fixture();const a=f.play();const b=f.play();const count=f.events.length;
 a.onstart();a.onend();a.onerror({error:'interrupted'});assert.equal(f.events.length,count);
 f.player.stop();b.onend();f.advance(30000);assert.equal(f.events.length,count);assert.equal(f.timers.size,0)
});
test('recovers a paused or queued engine, without cancelling an idle one',()=>{
 const f=fixture();f.synth.paused=true;f.synth.pending=true;f.play();
 assert.equal(f.calls.cancel,1);assert.equal(f.calls.resume,1)
});
test('unsupported API and exceptions report errors instead of breaking the game',()=>{
 const a=fixture({supported:false});a.play();assert.deepEqual(a.events,[['error','nicht unterstützt']]);
 const b=fixture({throwSpeak:true});b.play();assert.equal(b.events.at(-1)[0],'error');assert.equal(b.timers.size,0)
});
test('diagnostic data describes voices and outcome without including the puzzle word',()=>{
 const f=fixture({voices:[de,en]});const u=f.play();u.onerror({error:'not-allowed'});
 const d=f.player.diagnostics();assert.equal(d.voiceCount,2);assert.deepEqual(d.germanVoices,['Deutsch (de-DE)']);
 assert.equal(d.lastResult,'not-allowed');assert.ok(!JSON.stringify(d).includes('Überraschung'))
});
