import {setTimeout as sleep} from 'node:timers/promises'
import {orderURL} from './auth.mjs'
const end=Date.now()+1000*Number(process.argv[2]||100)
const counts={}
await Promise.all(Array.from({length:6},async()=>{
 while(Date.now()<end){
 const response=await fetch(orderURL,{signal:AbortSignal.timeout(6000)})
 const key=response.status+' '+(await response.text()).slice(0,30)
 counts[key]=(counts[key]||0)+1
 await sleep(160)
 }
}))
console.log(counts)
