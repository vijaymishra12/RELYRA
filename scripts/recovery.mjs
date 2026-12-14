import {login} from './auth.mjs'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
const token=await login()
const compose=(...args)=>execFileSync('docker',['compose',...args],{stdio:'inherit'})
async function call(path='status'){
 const response=await fetch('http://127.0.0.1:18765/api/'+path,{method:path==='status'?'GET':'POST',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)})
 assert.equal(response.status,200)
 return response.json()
}
async function wait(predicate){
 for(let i=0;i<45;i++){
  try{
   const d=await call()
   if(predicate(d))return d.events[0]
  }catch{}
  await sleep(1500)
 }
 throw Error('State not observed')
}
const initial=(await call()).events[0]
assert.equal(initial.route.weight,0)
await call('start?id='+initial.id)
try{
 const before=await wait(d=>d.message==='HOLD insufficient samples')
 console.log('Insufficient traffic held at',before.route.weight)
 compose('restart','control')
 const recovered=await wait(d=>d.events[0].state==='WATCHING')
 assert.deepEqual(recovered,before)
 console.log('Recovered journal checkpoint',before.id)
 try{
  compose('stop','prometheus')
  await wait(d=>d.message==='HOLD missing metrics')
  console.log('Missing metrics hold confirmed')
 }finally{compose('start','prometheus')}
 const paused=await call('pause?id='+before.id)
 assert.equal(paused.state,'PAUSED')
 const resumed=await call('resume?id='+paused.id)
 assert.ok(resumed.route.revision>before.route.revision)
 await wait(d=>d.events[0].state==='WATCHING')
 console.log('Pause and resume verified')
}finally{
 const last=(await call()).events[0]
 if(last.route.weight)await call('rollback?id='+last.id)
 await wait(d=>d.events[0].state==='ROLLED_BACK')
 console.log('Restored stable traffic')
}
