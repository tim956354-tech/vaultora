import {useState} from 'react'
import {api,refresh,type User} from './api'
import {useSpaces} from './spaces'
import {useQuery} from '@tanstack/react-query'
type Entry={id:number;name:string;kind:string}
export default function Workspace({me}:{me:User}){const {space,start}=useSpaces(me)
const {data}=useQuery({queryKey:['library',space?.id],enabled:!!space,queryFn:()=>api<{items:Entry[]}>('library/'+space!.id)})
const [folder,go]=useState<number>()
if(!space)return start
return <main><h1>{space.name}</h1><label>Upload<input type="file" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const form=new FormData();form.set('spaceId',String(space.id));if(folder)form.set('parent',String(folder));form.set('file',f);await api('items',form);await refresh()}}/></label>{data?.items.map(i=>i.kind==='folder'?<button key={i.id} onClick={()=>go(i.id)}>{i.name}</button>:<a key={i.id} href={'/api/download/'+i.id} download>{i.name}</a>)}</main>}
