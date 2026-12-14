import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const config=JSON.parse(readFileSync('ops/relyra.json','utf8'))
const password=readFileSync('.env','utf8').match(/^GRAFANA_PASSWORD=(\S+)/m)[1]
for(let i=0;i<45;i++){
 const response=await fetch('http://127.0.0.1:13000/api/dashboards/uid/relyra',{headers:{Authorization:'Basic '+Buffer.from('admin:'+password).toString('base64')}}).catch(()=>null)
 if(response?.ok){
  assert.equal((await response.json()).dashboard.panels.length,8)
  console.log('Grafana dashboard provisioned')
  break
 }
 if(i===44)throw Error('Grafana not ready')
 await sleep(2000)
}
async function query(q){
 const r=await fetch('http://127.0.0.1:9090/api/v1/query?query='+encodeURIComponent(q))
 const data=await r.json()
 assert.equal(data.status,'success')
 return data.data.result
}
assert.equal((await query('up{job="demo"} == 1')).length,2)
for(const panel of config.panels){
 const values=await query(panel.targets[0].expr)
 console.log(panel.title,values.map(v=>v.value[1]))
 if(!panel.title.startsWith('Errors'))assert.ok(values.length)
}
