(function(root) {
'use strict';
const counties=['Nairobi','Machakos','Garissa'];
const programmes=['Cash assistance','Livelihoods','Community outreach'];
const fieldLabels={recordId:'Field record ID',date:'Activity date',county:'County',programme:'Programme',households:'Households reached',participants:'Participants',sourceRef:'Source reference'};
const clone=v=>JSON.parse(JSON.stringify(v));
const storageKey='fieldtrace-demo-v1';
function seed(){
 const rows=[];
 for(let month=10;month<=12;month++) for(let i=0;i<8;i++){
  const n=rows.length+1, d='2026-'+String(month).padStart(2,'0')+'-'+String(3+i*3).padStart(2,'0'), county=counties[i%3],programme=programmes[(i+month)%3],households=12+(n*7)%31,participants=households+8+(n*3)%24;
  const original={recordId:'FT-'+String(n).padStart(3,'0'),date:d,county,programme,households:String(households),participants:String(participants),sourceRef:'SYN-FR-'+String(n).padStart(3,'0')};
  rows.push({uid:'row-'+n,original:clone(original),current:clone(original),verified:n%7!==0,excluded:false});
 }
 rows[17].original.participants=rows[17].current.participants='';
 rows[20].original.recordId=rows[20].current.recordId=rows[19].current.recordId;
 rows[22].original.participants=rows[22].current.participants='6';
 rows[23].verified=false;
 return {records:rows,audit:[],seq:25,feedback:[
  {id:'FB-001',date:'2026-12-03',county:'Nairobi',category:'Information request',channel:'Help desk',status:'Resolved',summary:'Requested clarification on eligibility and next steps',due:'2026-12-08'},
  {id:'FB-002',date:'2026-12-07',county:'Garissa',category:'Service access',channel:'Community meeting',status:'In progress',summary:'Reported difficulty accessing the fictional service point',due:'2026-12-18'},
  {id:'FB-003',date:'2026-12-14',county:'Machakos',category:'Programme feedback',channel:'Suggestion box',status:'Open',summary:'Suggested changing outreach session timing',due:'2026-12-28'},
  {id:'FB-004',date:'2026-12-16',county:'Nairobi',category:'Information request',channel:'Help desk',status:'Resolved',summary:'Asked where to obtain the fictional activity schedule',due:'2026-12-22'},
  {id:'FB-005',date:'2026-11-19',county:'Garissa',category:'Programme feedback',channel:'Community meeting',status:'Resolved',summary:'Requested more time for community consultation',due:'2026-11-30'}
 ],fseq:6};
}
function integer(s){return typeof s!=='undefined'&&String(s).trim()!==''&&/^\d+$/.test(String(s))&&Number.isSafeInteger(Number(s));}
function structuralIssues(r,records){
 const c=r.current, out=[];
 if(!String(c.recordId).trim())out.push('Missing field record ID');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(c.date)||Number.isNaN(Date.parse(c.date))||new Date(c.date).toISOString().slice(0,10)!==c.date)out.push('Invalid activity date');
 if(!counties.includes(c.county))out.push('Missing or unknown county');
 if(!programmes.includes(c.programme))out.push('Missing or unknown programme');
 if(!String(c.sourceRef).trim())out.push('Missing source reference');
 if(!integer(c.households))out.push('Missing or invalid household count');
 if(!integer(c.participants))out.push('Missing or invalid participant count');
 if(integer(c.households)&&integer(c.participants)&&Number(c.participants)<Number(c.households))out.push('Participants below households');
 const key=String(c.recordId).trim().toUpperCase();
 if(key&&!r.excluded&&records.some(other=>other.uid!==r.uid&&!other.excluded&&String(other.current.recordId).trim().toUpperCase()===key))out.push('Duplicate field record ID');
 return out;
}
function status(r,state){
 if(r.excluded)return {code:'Excluded',issues:['Excluded with audit reason']};
 const issues=structuralIssues(r,state.records);
 if(!r.verified)issues.push('Awaiting verification');
 return {code:issues.length?'Review':'Ready',issues};
}
function filtered(state,month,county){
 return state.records.filter(r=>(!month||r.current.date.startsWith(month))&&(!county||r.current.county===county));
}
function metrics(state,month,county){
 const records=filtered(state,month,county), ready=records.filter(r=>status(r,state).code==='Ready');
 return {total:records.length,ready:ready.length,review:records.filter(r=>status(r,state).code==='Review').length,excluded:records.filter(r=>r.excluded).length,
 households:ready.reduce((s,r)=>s+Number(r.current.households),0),participants:ready.reduce((s,r)=>s+Number(r.current.participants),0),readyRows:ready};
}
function audit(state, entry){state.audit.push({time:new Date().toISOString(),...entry});}
function addRecord(state,fields){
 const uid='row-'+state.seq++;
 state.records.push({uid,original:clone(fields),current:clone(fields),verified:false,excluded:false});
 audit(state,{kind:'Intake',ref:uid,recordId:fields.recordId,before:'—',after:'Source copy captured',reason:'Synthetic field submission'});
 return uid;
}
function updateRecord(state,uid,fields,verified,excluded,reason){
 const r=state.records.find(x=>x.uid===uid); if(!r)throw Error('Record not found');
 if(!String(reason).trim())throw Error('Enter a correction or review reason.');
 const before={...r.current,verified:r.verified,excluded:r.excluded},after={...fields,verified,excluded};
 if(JSON.stringify(before)===JSON.stringify(after))throw Error('No changes detected.');
 if(verified&&!excluded&&structuralIssues({...r,current:fields,excluded},state.records).length)throw Error('Resolve all structural flags before marking verified.');
 r.current=clone(fields);r.verified=verified;r.excluded=excluded;
 const changes=Object.keys(after).filter(k=>String(before[k])!==String(after[k]));
 changes.forEach(k=>audit(state,{kind:'Review',ref:uid,recordId:fields.recordId,before:String(before[k]),after:String(after[k]),field:fieldLabels[k]||k,reason:String(reason).trim()}));
 return changes.length;
}
function updateFeedback(state,id,next,reason){
 const f=state.feedback.find(x=>x.id===id);
 if(!f||!['Open','In progress','Resolved'].includes(next))throw Error('Invalid feedback status.');
 if(!String(reason).trim())throw Error('Enter a follow-up note.');
 if(f.status===next)throw Error('Choose a different status.');
 audit(state,{kind:'Feedback',ref:id,recordId:id,field:'Status',before:f.status,after:next,reason:String(reason).trim()});
 f.status=next;
}
function csv(rows){return '\uFEFF'+rows.map(row=>row.map(v=>{let t=String(v??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';}).join(',')).join('\r\n');}
const api={counties,programmes,fieldLabels,storageKey,seed,clone,structuralIssues,status,filtered,metrics,addRecord,updateRecord,updateFeedback,csv};
if(typeof module!=='undefined')module.exports=api;else root.FieldTrace=api;
})(typeof window!=='undefined'?window:globalThis);
