import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
test('upload and download original bytes',async({page})=>{
await page.goto('/');await page.getByText('Create account').click()
await page.getByLabel('Full name').fill('Rowan')
await page.getByLabel('Email').fill(crypto.randomUUID()+'@example.test')
await page.getByLabel('Password').fill(crypto.randomUUID())
await page.getByText('Register',{exact:true}).click()
page.once('dialog',d=>d.accept('Private'))
await page.getByText('Personal drive').click()
const file=Buffer.from('Read this in April.')
await page.locator('input[type=file]').first().setInputFiles({name:'Letter.txt',mimeType:'text/plain',buffer:file})
await expect(page.getByText('Letter.txt').first()).toBeVisible()
await page.reload()
const event=page.waitForEvent('download')
await page.getByText('Letter.txt').click()
const result=await event
expect(await readFile(await result.path())).toEqual(file)
})
