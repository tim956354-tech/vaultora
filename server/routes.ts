import {db,id,api,fail,label} from './core.ts'
import {member} from './spaces.ts'
import {upload,inspect} from './files.ts'
import {put,read,remove} from './store.ts'
import {z} from 'zod'
import type {Response} from 'express'

async function rights(spaceId:number,s:Response,write=false){
const m=await member(spaceId,s.locals.user.id);if(write&&m.role==='Viewer')fail()
return m}
async function item(key:unknown,s:Response,write=false){
const value=await db.item.findUniqueOrThrow({where:{id:id.parse(key)}})
await rights(value.spaceId,s,write)
return value}
function record(spaceId:number,s:Response,action:string){return db.activity.create({data:{spaceId,actor:s.locals.user.name,action}})}
const versions={orderBy:{id:'desc' as const},select:{size:true,time:true,id:true,mime:true}}
api.get('/library/:space',async(r,s)=>{
const spaceId=id.parse(r.params.space)
await rights(spaceId,s)
const [items,log]=await Promise.all([db.item.findMany({where:{spaceId},include:{versions,stars:{where:{userId:s.locals.user.id}}},orderBy:[{kind:'desc'},{updated:'desc'}]}),db.activity.findMany({where:{spaceId},orderBy:{id:'desc'},take:50})])
s.json({items,log})})
async function checkParent(spaceId:number,parent?:number|null){
if(parent&&!await db.item.count({where:{id:parent,spaceId,kind:'folder',trashed:false}}))fail(400,'Choose an active folder')}
api.post('/items',upload,async(r,s)=>{
const {spaceId,parent,name,url,replace}=z.object({spaceId:id,parent:id.optional(),name:label.optional(),url:z.url({protocol:/^https?$/}).max(2000).optional(),replace:id.optional()}).parse(r.body)
await rights(spaceId,s,true);await checkParent(spaceId,parent)
if(replace) {const old=await item(replace,s,true);if(old.spaceId!==spaceId||old.trashed||old.kind!=='file'||!r.file)fail()}
const f=r.file&&await inspect(r.file)
const title=f?.name||label.parse(name)
const version=f&&await put(f.bytes,f.mime)
try{
const saved=replace?await db.item.update({where:{id:replace},data:{versions:{create:version},updated:new Date()}}):await db.item.create({data:{spaceId,parent,name:title,kind:f?'file':url?'link':'folder',url:f?null:url,versions:version?{create:version}:undefined}})
s.json(saved)
void record(spaceId,s,(replace?'Version uploaded for ':'Created ')+saved.name).catch(()=>console.warn('Audit unavailable'))
}catch(e){if(version)await remove(version.object);throw e}})
async function download(s:Response,itemId:number,version?:number,preview=false){
const i=await db.item.findFirstOrThrow({where:{id:itemId,trashed:false,kind:'file'}})
const v=await db.version.findFirstOrThrow({where:{itemId,id:version},orderBy:{id:'desc'}})
s.set('Content-Disposition',(preview?'inline':'attachment')+'; filename="'+i.name.replace(/[^\w .-]/g,'_')+'"').type(v.mime).send(await read(v.object))}
api.get('/download/:key',async(r,s)=>{const i=await item(r.params.key,s);await download(s,i.id,id.optional().parse(r.query.version),r.query.preview==='1')})
