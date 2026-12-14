import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'

test.use({channel:'msedge'})
test('public signup, restricted access and returning login',async({page,request})=>{
 const email='test-'+randomUUID()+'@example.invalid'
 const password=randomUUID()
 const url='http://127.0.0.1:18765'
 await page.goto(url)
 await page.getByText('Local Live',{exact:true}).click()
 await page.getByText('Create a free account').click()
 await page.getByLabel('Full name').fill('Registration Test')
 await page.getByLabel('Email').fill(email)
 await page.getByLabel('Password').fill(password)
 await page.getByRole('button',{name:'Create account',exact:true}).click()
 await expect(page.getByText(/LIVE \/ OBSERVER/)).toBeVisible()
 await expect(page.getByText('Start at 10%')).toHaveCount(0)
 await page.getByText('Disconnect').click()
 const duplicate=await request.post(url+'/api/signup',{data:{email,name:'Test',password:randomUUID(),role:'ADMIN'}})
 expect(duplicate.status()).toBe(409)
 await page.getByLabel('Email or username').fill(email.toUpperCase())
 await page.getByLabel('Password').fill(password)
 const response=page.waitForResponse(url+'/api/login')
 await page.getByRole('button',{name:'Sign in',exact:true}).click()
 const session=await (await response).json()
 expect(session.role).toBe('OBSERVER')
 const denied=await request.post(url+'/api/start?id=1',{headers:{Authorization:'Bearer '+session.token}})
 expect(denied.status()).toBe(403)
})

test('Grafana offers a separate registration page',async({page})=>{
 await page.goto('http://127.0.0.1:13000/login')
 await page.getByRole('link',{name:/sign up/i}).click()
 await expect(page.locator('input[type=email],input[name=email]').first()).toBeVisible()
})
