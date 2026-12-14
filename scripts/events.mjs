import {baseURL,login} from './auth.mjs'
import assert from 'node:assert/strict'
const jwt=await login()
const controller=new AbortController()
const timer=setTimeout(()=>controller.abort(),12000)
try{
 const res=await fetch(baseURL+'events',{headers:{Authorization:'Bearer '+jwt},signal:controller.signal})
 assert.equal(res.status,200)
 assert.match(res.headers.get('content-type'),/text\/event-stream/)
 const stream=res.body.pipeThrough(new TextDecoderStream()).getReader()
 let frame=''
 while(!frame.includes('\n\n')){
  const {value,done}=await stream.read()
  if(done)break
  frame+=value
 }
 assert.match(frame,/event:journal/)
 assert.match(frame,/revision/)
 console.log('Authenticated event stream passed')
}finally{controller.abort();clearTimeout(timer)}
