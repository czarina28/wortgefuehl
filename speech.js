// Keep speech engine calls inside a real tap/click, including retries on iOS.
export function createSpeechPlayer({synth,Utterance,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let active=null,voices=[],lastResult='Noch kein Versuch',lastVoice='–';
 const available=!!(synth&&typeof synth.speak==='function'&&typeof Utterance==='function');
 function refreshVoices(){
  try{voices=Array.from(synth?.getVoices?.()||[])}catch{voices=[]}
  return voices
 }
 function germanVoices(){return voices.filter(v=>/^de(?:[-_]|$)/i.test(v.lang||''))}
 function preferredVoice(){
  const score=v=>(/^de[-_]DE$/i.test(v.lang)?4:0)+(v.localService?2:0)+(v.default?1:0);
  return germanVoices().sort((a,b)=>score(b)-score(a))[0]
 }
 function safeCancel(){try{synth?.cancel?.()}catch{}}
 function stop(){
  const attempt=active;active=null;
  if(attempt){clearTimer(attempt.timer);safeCancel()}
 }
 function play(word,{useDefault=false,onStatus=()=>{}}={}){
  stop();refreshVoices();
  lastVoice='Automatische Stimmwahl (de-DE)';
  if(!available){lastResult='nicht unterstützt';onStatus('error',lastResult);return}
  // Keep the utterance alive until it ends, and ignore events from old attempts.
  const attempt={utterance:null,timer:null};active=attempt;
  const current=()=>active===attempt;
  function finish(state,code,cancel=false){
   if(!current())return;
   active=null;clearTimer(attempt.timer);lastResult=code;
   if(cancel)safeCancel();
   onStatus(state,code)
  }
  function arm(ms,code){
   clearTimer(attempt.timer);
   attempt.timer=setTimer(()=>finish('error',code,true),ms)
  }
  try{
   const utterance=new Utterance(word);attempt.utterance=utterance;
   utterance.lang='de-DE';utterance.rate=.8;utterance.volume=1;
   const voice=useDefault?null:preferredVoice();
   if(voice){utterance.voice=voice;lastVoice=voice.name+' ('+voice.lang+')'}
   utterance.onstart=()=>{if(!current())return;lastResult='gestartet';arm(12000,'Zeitlimit während der Wiedergabe');onStatus('speaking',lastResult)};
   utterance.onend=()=>finish('ended','beendet');
   utterance.onerror=e=>finish('error',e?.error||'unbekannter Fehler');
   // Cancelling an empty queue on every tap is unnecessary and can disturb
   // some engines. Reset only when there is queued/running speech.
   if(synth.speaking||synth.pending)safeCancel();
   if(synth.paused)synth.resume?.();
   lastResult='Wiedergabe angefordert';onStatus('starting',lastResult);
   arm(5000,'Kein Startsignal innerhalb von 5 Sekunden');
   synth.speak(utterance)
  }catch(e){finish('error',e?.name||'Ausnahme',true)}
 }
 function diagnostics(){
  refreshVoices();
  return {available,voiceCount:voices.length,germanVoices:germanVoices().map(v=>v.name+' ('+v.lang+')'),lastVoice,lastResult}
 }
 // The list may arrive after page load. Never wait for it inside a click.
 if(available){refreshVoices();try{synth.addEventListener?.('voiceschanged',refreshVoices)}catch{}}
 return {play,stop,diagnostics}
}
