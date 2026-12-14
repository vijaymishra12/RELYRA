import {readFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
const cluster=process.env.RELYRA_TEST_TARGET==='minikube'
export const baseURL=cluster?'http://127.0.0.1:28765/api/':'http://127.0.0.1:18765/api/'
export const orderURL=cluster?'http://127.0.0.1:28081/order':'http://127.0.0.1:8081/order'
export async function login(username='admin',password=readFileSync(cluster?'.local/cluster.env':'.env','utf8').match(/^ADMIN_KEY=(\S+)/m)[1]){
 for(let i=0;i<60;i++){
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),5000)
  const r=await fetch(baseURL+'login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password}),signal:controller.signal}).catch(()=>null).finally(()=>clearTimeout(timeout))
  if(r?.ok)return (await r.json()).token
  if(r && r.status<500)throw Error('Login '+r.status)
  await sleep(2000)
 }
 throw Error('Controller unavailable')
}
