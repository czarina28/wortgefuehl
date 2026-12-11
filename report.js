const reasons=[
 ['wrong_solution','Lösung oder Bewertung falsch'],
 ['missing_word','Gültiges Wort fehlt'],
 ['spelling','Schreibweise oder Wort fehlerhaft'],
 ['audio','Aussprache oder Ton'],
 ['gameplay','Technisches Problem'],
 ['other','Sonstiges']
];
export async function submitExerciseReport(payload,fetcher=fetch){
 const controller=typeof AbortController==='function'?new AbortController():null;
 const timer=controller?setTimeout(()=>controller.abort(),12000):null;
 try{
  const response=await fetcher('report.php',{
   method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
   body:JSON.stringify(payload),credentials:'omit',signal:controller?.signal
  });
  const result=await response.json();
  if(!response.ok||result?.ok!==true)throw Error(response.status===429?'rate-limit':'report-failed');
  return result
 }finally{if(timer!==null)clearTimeout(timer)}
}
export function createReportPanel(getContext){
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
 const details=el('details','report-panel');
 details.append(el('summary','','Fehler melden'));
 const form=el('form','report-form');
 form.append(el('p','small','Die aktuelle Aufgabe und deine Eingaben werden mitgesendet. Bitte gib keine persönlichen Daten an.'));
 const reasonLabel=el('label','','Was stimmt nicht?');
 const reason=el('select');reason.required=true;reason.name='reason';
 const placeholder=el('option','','Bitte auswählen');placeholder.value='';placeholder.disabled=true;placeholder.selected=true;reason.append(placeholder);
 for(const [value,label] of reasons){const option=el('option','',label);option.value=value;reason.append(option)}
 reasonLabel.append(reason);
 const commentLabel=el('label','','Kommentar (optional)');const comment=el('textarea');
 comment.name='comment';comment.maxLength=500;comment.rows=3;comment.placeholder='Was ist dir aufgefallen?';commentLabel.append(comment);
 const button=el('button','primary','Meldung senden');button.type='submit';
 const status=el('div','report-status small');status.setAttribute('role','status');
 form.append(reasonLabel,commentLabel,button,status);
 let sending=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(sending||!reason.value)return;
  sending=true;button.disabled=true;status.className='report-status small';status.textContent='Meldung wird gesendet …';
  try{
   await submitExerciseReport({...getContext(),reason:reason.value,comment:comment.value.trim()});
   reason.value='';comment.value='';status.className='report-status small good';status.textContent='Danke! Deine Meldung wurde gespeichert.';
  }catch(error){
   status.className='report-status small bad';status.textContent=error.message==='rate-limit'?'Zu viele Meldungen. Bitte versuche es später erneut.':'Meldung konnte nicht gespeichert werden. Bitte versuche es erneut.';
  }finally{sending=false;button.disabled=false}
 });
 details.append(form);return details
}
