import test from 'node:test';
import assert from 'node:assert/strict';
import {submitExerciseReport,createReportPanel} from '../report.js';

test('POSTs JSON to the local endpoint with the exercise context',async()=>{
 const payload={game:'building',word:'laufen',last_input:'lauf',reason:'missing_word',comment:'Lauf ist ein Wort'};
 let called=false;
 const result=await submitExerciseReport(payload,async(url,options)=>{
  called=true;assert.equal(url,'report.php');assert.equal(options.method,'POST');
  assert.equal(options.headers['Content-Type'],'application/json');
  assert.deepEqual(JSON.parse(options.body),payload);
  return {ok:true,json:async()=>({ok:true})}
 });
 assert(called);assert.equal(result.ok,true)
});
test('HTTP error, malformed response, and network failures never claim success',async()=>{
 for(const fetcher of [
  async()=>({ok:false,status:503,json:async()=>({ok:false})}),
  async()=>({ok:true,json:async()=>({ok:false})}),
  async()=>({ok:true,json:async()=>{throw Error('HTML not JSON')}}),
  async()=>{throw Error('network')}
 ])await assert.rejects(submitExerciseReport({},fetcher));
 await assert.rejects(submitExerciseReport({},async()=>({ok:false,status:429,json:async()=>({ok:false})})),/rate-limit/)
});
class El{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.value='';this.disabled=false;this.textContent=''}
 append(...children){this.children.push(...children)}
 setAttribute(){}
 addEventListener(name,fn){this.events[name]=fn}
 find(tag){return this.children.flatMap(x=>[...(x.tag===tag?[x]:[]),...x.find(tag)])}
}
test('form submits only a selected reason, retains input on failure, allows another report',async()=>{
 const originalDocument=globalThis.document,originalFetch=globalThis.fetch;
 const requests=[];
 globalThis.document={createElement:tag=>new El(tag)};
 let shouldFail=true;
 globalThis.fetch=async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:!shouldFail,status:shouldFail?503:201,json:async()=>({ok:!shouldFail})}};
 try{
  const panel=createReportPanel(()=>({game:'anagram',word:'haus',puzzle:'USAH'}));
  const form=panel.find('form')[0],select=panel.find('select')[0],comment=panel.find('textarea')[0],button=panel.find('button')[0],status=panel.find('div')[0];
  const submit=()=>form.events.submit({preventDefault(){}});
  await submit();assert.equal(requests.length,0);
  select.value='spelling';comment.value='  Beispiel  ';
  await submit();assert.equal(requests.length,1);assert.match(status.textContent,/nicht gespeichert/);assert.equal(comment.value,'  Beispiel  ');assert.equal(button.disabled,false);
  shouldFail=false;await submit();assert.equal(requests.length,2);assert.equal(requests[1].comment,'Beispiel');assert.equal(requests[1].puzzle,'USAH');
  assert.match(status.textContent,/gespeichert/);assert.equal(select.value,'');assert.equal(comment.value,'');assert.equal(button.disabled,false)
 }finally{globalThis.document=originalDocument;globalThis.fetch=originalFetch}
});
