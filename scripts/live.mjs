import {login,baseURL as base,orderURL} from './auth.mjs'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
const token=await login()
async function api(path='status'){
 const res=await fetch(base+path,{headers:{Authorization:'Bearer '+token},method:path==='status'?'GET':'POST',signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error(path+' '+res.status)
 return res.json()
}
for(let n=0;n<90;n++){
 try{await api();break}catch{await sleep(2000)}
}
assert.ok([400,401,403].includes((await fetch(base+'start?id=1',{method:'POST'})).status))
let current=(await api()).events[0]
assert.equal(current.route.weight,0,'Start with stable traffic')
for(const scenario of process.argv.slice(2)){
 const fault=scenario==='approval'?'off':scenario
 const app=scenario==='approval'?'Gate'+Date.now():'Orders'
 if(scenario==='approval'){
 const r=await fetch(base+'apps',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name:app,stable:'v1',candidate:'v2',repository:'',git:'',environment:'staging',migration:'',approval:true})})
 assert.ok(r.ok)
 }
 let approved=false
 for(let retry=0;;retry++){
   try{await api('start?app='+app+'&fault='+fault+'&id='+current.id);break}
   catch(e){
     if(!e.message.endsWith(' 503') || retry>=30)throw e
     await sleep(2500)
   }
 }
 let running=true, seen='', counts={}, deadline=Date.now()+180000
 const workers=Array.from({length:5},async()=>{
 while(running){
 try{
 const r=await fetch(orderURL,{signal:AbortSignal.timeout(6000)})
 const key=r.status+' '+(await r.text()).slice(0,10)
 counts[key]=(counts[key]||0)+1
 }catch{counts.failed=(counts.failed||0)+1}
 await sleep(160)
 }
 })
 try{
 while(Date.now()<deadline){
 await sleep(2000)
 let d=await api()
 current=d.events[0]
 const line=[fault,current.state,current.route.weight,d.message].join(' ')
 if(line!==seen){console.log(line,counts);seen=line}
 if(current.state==='AWAITING_APPROVAL'&&d.message.startsWith('Awaiting approval')&&!approved){
  assert.equal(current.route.weight,50)
  await api('approve?id='+current.id)
  approved=true
 }
 if(['SUCCESS','ROLLED_BACK'].includes(current.state))break
 }
 if(scenario==='approval')assert.ok(approved)
 assert.equal(current.state,fault==='off'?'SUCCESS':'ROLLED_BACK')
 assert.ok(counts['200 v1']>0 && counts[fault==='error'?'503 v2':'200 v2']>0)
 if(fault!=='off')assert.match((await api()).events[1].reason,fault==='error'?/error rate/:/latency/)
 }finally{running=false;await Promise.all(workers)}
 if(current.state==='SUCCESS'){
 await api('rollback?id='+current.id)
 await sleep(5000)
 current=(await api()).events[0]
 }
 assert.equal(current.state,'ROLLED_BACK')
 for(let i=0;i<30;i++)assert.equal(await (await fetch(orderURL)).text(),'v1')
 console.log('Verified stable restoration',fault)
}

