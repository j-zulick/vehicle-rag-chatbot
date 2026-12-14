import {evaluate,refresh} from './core.mjs'
const el=id=>document.getElementById(id), set=(id,value)=>el(id).textContent=value
const cash=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0})
const checks=[...document.querySelectorAll('[type=checkbox]')]
function inspect(){
 const left=checks.filter(c=>!c.checked).length
 set('step',left?left+' checks before deciding on travel':'Review the report and total costs')
 set('seller',left?'Ask the seller — “Can you share dated records, underside photos and a time for an independent inspection before I travel?”':'These are your observations. Resolve remaining concerns with your inspector before making an offer.')
}
function answer(){
 const q=Object.fromEntries(new FormData(el('car')))
 const r=evaluate({...q,year:Number(q.year),ask:Number(q.ask),miles:Number(q.miles)})
 const event=el('event').value
 const question=el('question').value
 let reply=r.message
 if(r.items){
 if(question==='price'&&r.median)reply='The example ask is '+cash(Math.abs(r.gap))+(r.gap<0?' below':r.gap>0?' above':' away from')+' the median of '+r.count+' fictional sales. Get real sales with matching equipment and condition.'
 if(question==='trip')reply=checks.every(x=>x.checked)?'Review the inspection estimate and reconfirm availability before making plans.':'Wait for the missing records and an independent inspection before committing to travel.'
 if(question==='code')reply=r.id==='UZJ100'?'The listing explicitly claims UZJ100. Verify the code on the vehicle.':'This label identifies a family only. Ask for a photo of the vehicle identification plate.'
 if(question==='records')reply=(q.year==='2007'?'Check the linked 2007 Toyota schedule and request the timing belt invoice. ':'Request the correct year and market service guide. ')+'Ask for dated records and independent underside photos.'
 if(['price','sold','gone','text'].includes(event)) reply=refresh(event)
 }
 set('reply',reply)
}
function draw(reset=true){
 const q=Object.fromEntries(new FormData(el('car')))
 for(const key of ['year','ask','miles'])q[key]=Number(q[key])
 const r=evaluate(q)
 const event=el('event').value
 const inactive=['price','sold','gone'].includes(event)
 const blocked=!r.items
 if(inactive&&r.items){r.median=null;r.message=refresh(event)}
 set('identity',r.id+' · '+(blocked?'Vehicle unresolved':r.id==='J100'?'Chassis unconfirmed':'Code supplied by shopper'))
 set('answer',blocked?'Pause the comparison':!r.median?'Price on hold':cash(r.median)+' simulated median')
 set('note',r.message)
 set('stats',r.median?cash(q.ask)+' ask · '+cash(Math.abs(r.gap))+(r.gap<0?' below':r.gap>0?' above':' difference from')+' median · Range '+cash(r.low)+'–'+cash(r.high):'')
 el('ppi').hidden=blocked||inactive||event==='text';el('pool').hidden=!r.items?.length;el('guide').hidden=q.year!==2007
 set('count',(r.count||0)+' of '+(r.items?.length||0)+' included · Review records')
 const table=window.document.createElement('table')
 for(const [i,row] of [['ID','Date','Miles','USD','Decision'],...(r.items||[]).map(x=>[x.id,x.date,x.miles,cash(x.usd),x.reason])].entries()){
 const tr=table.insertRow()
 for(const v of row){const cell=window.document.createElement(i?'td':'th');cell.textContent=v;tr.append(cell)}
 }
 el('rows').replaceChildren(table);if(reset)checks.forEach(c=>c.checked=false);inspect();answer()
}
el('car').oninput=draw;el('car').onreset=()=>setTimeout(()=>{el('event').value='base';el('question').value='price';el('event').onchange();draw()},0)
el('car').onsubmit=e=>e.preventDefault()
el('ppi').onchange=()=>{inspect();answer()};el('question').onchange=answer;el('print').onclick=()=>window.print()
el('event').onchange=()=>{set('impact',refresh(el('event').value));draw(false)}
el('event').onchange();draw()
