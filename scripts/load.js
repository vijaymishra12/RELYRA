import http from 'k6/http'
import {sleep,check} from 'k6'
export const options={vus:6,duration:'100s'}
export default function(){
 const response=http.get('http://127.0.0.1:8081/order')
 check(response,{'demo version':r=>['v1','v2'].includes(r.body)})
 sleep(0.16)
}
