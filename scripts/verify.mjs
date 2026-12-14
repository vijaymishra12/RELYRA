import {login,baseURL} from './auth.mjs'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const token=await login()
async function call(path,body,jwt=token){
 return fetch(baseURL+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
}
assert.equal((await call('status',null,token+'invalid')).status,401)
const status=await (await call('status')).json()
assert.equal(status.events[0].route.weight,0)
const app={name:'Review'+Date.now(),environment:'staging',repository:'',git:'',stable:'v1',candidate:'v2',migration:'DROP TABLE orders',approval:true}
const password=randomBytes(24).toString('hex')
const username='reader'+Date.now()
assert.ok((await call('members',{username,password,role:'OBSERVER'})).ok)
const reader=await login(username,password)
assert.ok((await call('status',null,reader)).ok)
for(const path of ['members','apps','start?id='+status.events[0].id,'approve?id=1'])assert.equal((await call(path,{},reader)).status,403)
console.log('JWT, observer reads and backend mutation denial passed')
assert.equal((await (await call('analyze',app)).json()).blocked,true)
app.migration='ALTER TABLE orders ADD COLUMN note text'
assert.equal((await (await call('apps',app)).json()).blocked,false)
assert.equal((await call('apps',app)).status,409)
assert.ok((await call('resources')).ok)
assert.ok((await call('audit')).ok)
assert.ok((await call('history')).ok)
console.log('Migration checks, registration, resources and audit passed')
if(status.release){
 const id=status.release
 const passport=await (await call('passport?release='+id)).json()
 assert.ok(passport.events.length>0)
 const pdf=await call('report.pdf?release='+id)
 assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),'%PDF')
 assert.match(await (await call('report.csv?release='+id)).text(),/^time,revision/)
 console.log('Passport, PDF and CSV passed')
}
