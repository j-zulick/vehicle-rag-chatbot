import {identify} from './identity.mjs'
export const asof='2026-12-13'
export const sales=[19100,21500,23800,24900,26100,27000,29500,21900,25000,18800,14400,20900,25100].map((usd,i)=>({
 id:'S'+(i+1),vehicle:i===5?1:i+1,year:2007,series:'J100',market:'US',region:'Northeast',miles:151000+i*4100,usd,
 outcome:'sold',condition:'stock / clean / documented',basis:'USD before fees',date:'2026-11-'+(10+i),
 ...([,,,,,,{outcome:'asking'},{outcome:'reserve unmet'},{date:'2025-12-01'},{market:'CA'},{condition:'modified'},{miles:291000},{year:2008}][i])
}))
sales[5]={...sales[0],id:"S6"}
export function evaluate(q,rows=sales){
 const id=identify(q.label,q.year,q.market)
 const ok=['UZJ100','J100'].includes(id)
 if(!ok)return {id:id==='exclude'?'exclude':'hold',message:id==='exclude'?'Different vehicle. Remove it from this comparison.':'Confirm the exact US vehicle, year and series. For 100LC, ask the seller for documentation before selecting 100 Series.'}
 const result={id,items:[]},seen=new Set(),values=[]
 if(!Number.isSafeInteger(q.miles)||q.miles<1||q.miles>999999||!Number.isSafeInteger(q.ask)||q.ask<1||q.ask>999999)return {...result,message:'Enter a valid asking price and mileage.'}
 const conflicts=new Set(),known=new Map()
 for(const {id, ...sale} of rows){
 const hash=JSON.stringify(sale,Object.keys(sale).sort())
 if(known.has(sale.vehicle)&&known.get(sale.vehicle)!==hash)conflicts.add(sale.vehicle)
 known.set(sale.vehicle,hash)
 }
 for(const r of rows){
 const age=(Date.parse(asof)-Date.parse(r.date))/86400000
 const reason=conflicts.has(r.vehicle)?'Conflicting reports':r.outcome!=='sold'?'No closed sale':!r.vehicle||!Number.isSafeInteger(r.usd)||r.usd<=0||r.basis!=='USD before fees'?'Incomplete transaction':
 !(age>=0&&age<=90)?'Outside date window':r.year!==q.year||r.series!=='J100'||r.market!=='US'||r.region!==q.region?'Different year or market':
 r.condition!==q.condition||q.condition!=='stock / clean / documented'?'Different or unknown history':
 !(Number.isSafeInteger(r.miles)&&Math.abs(r.miles-q.miles)<=25000)?'Mileage mismatch':seen.has(r.vehicle)?'Duplicate vehicle':'Included'
 if(reason==='Included'){seen.add(r.vehicle);values.push(r.usd)}
 result.items.push({...r,reason})
 }
 result.count=values.length
 if(values.length<5)return {...result,message:'Too few matching sales. Keep the price open.'}
 values.sort((a,b)=>a-b)
 const median=(values[Math.floor(values.length/2)]+values[Math.floor((values.length-1)/2)])/2
 return {...result,median,low:values[0],high:values.at(-1),gap:q.ask-median,message:'Illustration only. Request actual closed sales before negotiating.'}
}
export function refresh(event){
 switch(event){
 case 'base':return 'Example listing active. Choose a change to see what needs a fresh check.'
 case 'rank':return 'Search position moved. Queue a source check. Keep the last verified price and date.'
 case 'price':return 'Seller changed the ask. Save a new listing revision and expire the previous comparison. Closed sales stay unchanged.'
 case 'gone':return 'Fetch failed. Mark availability unknown and retry. Confirm with the seller before traveling.'
 case 'sold':return 'Listing says sold. Remove it from active results. Hold the sale amount until verified.'
 case 'text':return 'Source text changed. Withdraw dependent answers, review the new passage and embed approved changes only.'
 default:return 'Unverified event. Hold for review.'
 }
}
