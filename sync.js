// One shared document. Serialize writers and apply only fields changed since
// this tab's last snapshot, including when an editor postponed a remote update.
function createSync(){
 const copy=value=>JSON.parse(JSON.stringify(value))
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 function identify(data){
  delete data._revision
  data.pages.forEach((page,i)=>{
   page.id ||= 'desktop-'+i
   page.tasks.forEach((task,j)=>task.id ||= 'task-'+j)
  })
  return data
 }
 let base=copy(identify(s)),pending=false,frame=0,queued=false,noteTimer=0,replace=false
 function snapshotData(){
  const data=identify(copy(s))
  if(edit)JSON.parse(layouts[0]).forEach((layout,i)=>Object.assign(data.pages[i],layout))
  return data
 }
 function mergeTasks(before,after,remote){
  const old=new Map(before.map(t=>[t.id,t]))
  const mine=new Map(after.map(t=>[t.id,t]))
  const merged=remote.filter(t=>!old.has(t.id)||mine.has(t.id)).map(t=>
   old.has(t.id)&&!equal(old.get(t.id),mine.get(t.id))?mine.get(t.id):t)
  after.forEach((task,i)=>{
   if(!old.has(task.id)&&!merged.some(x=>x.id===task.id))merged.splice(i,0,task)
  })
  return merged
 }
 function patch(before,after,remote,page=false){
  // An expired countdown in a returning tab must not reset a newer session.
  const stale=page&&before.until&&before.until<=Date.now()&&remote.until!==before.until
  for(const field of new Set([...Object.keys(before),...Object.keys(after)])){
   if(stale&&(field==='left'||field==='until'))continue
   if(field==='pages'||field==='__proto__'||equal(before[field],after[field]))continue
   if(page&&field==='tasks'){
    remote.tasks=mergeTasks(before.tasks,after.tasks,remote.tasks)
   }else if(page&&field==='note'&&remote.note!==before.note&&remote.note!==after.note&&remote.note){
    // Preserve both versions when two editors typed into the very same note.
    const suffix='\n\n——\n\n'+before.note
    const other=before.note&&remote.note.endsWith(suffix)?remote.note.slice(0,-suffix.length):remote.note
    remote.note=after.note?other+'\n\n——\n\n'+after.note:other
    msg('另一标签页也修改了便签，已保留两份内容')
   }else if(Object.hasOwn(after,field))remote[field]=after[field]
   else delete remote[field]
  }
 }
 function merge(data,remote){
  patch(base,data,remote)
  for(const page of data.pages){
   const before=base.pages.find(x=>x.id===page.id)
   const target=remote.pages.find(x=>x.id===page.id)
   if(!before&&!target)remote.pages.push(page)
   else if(before&&target)patch(before,page,target,true)
  }
  if(base.page!==data.page)remote.page=remote.pages.findIndex(x=>x.id===data.pages[data.page].id)
  if(!remote.pages[remote.page])remote.page=0
  return remote
 }
 // Storage events can lag a writer in another renderer. Read the preceding
 // snapshot inside a serialized transaction, retaining localStorage for the
 // synchronous first paint and the final pagehide flush.
 let database
 function write(){
  database ||= new Promise((resolve,reject)=>{
   const open=indexedDB.open('sakura-sync',1)
   open.onupgradeneeded=()=>open.result.createObjectStore('state')
   open.onerror=()=>reject(open.error)
   open.onsuccess=()=>resolve(open.result)
  })
  database.then(db=>{
   if(!queued)return
   const tx=db.transaction('state','readwrite')
   const store=tx.objectStore('state')
   const read=store.get(key)
   read.onsuccess=()=>commit(store,read.result)
   tx.onabort=()=>commit()
  }).catch(()=>commit())
 }
 function commit(store,previous){
  if(!queued)return
  queued=false
  try{
   const data=snapshotData()
   if(!replace&&equal(data,base))return
   const cached=JSON.parse(localStorage.getItem(key))
   const remote=cached&&previous&&previous._revision>(cached._revision||0)?previous:cached
   const revision=(remote?._revision||0)+1
   const next=replace||!remote?data:merge(data,identify(remote))
   const record={...next,_revision:revision}
   localStorage.setItem(key,JSON.stringify(record))
   store?.put(record,key)
   base=data
   replace=false
   if(next!==data&&!equal(next,data))request()
  }catch{msg('本地存储写入失败，请检查剩余空间')}
  finally{retry()}
 }
 function save(overwrite=false){
  clearTimeout(noteTimer);noteTimer=0
  if(overwrite)identify(s)
  replace ||= overwrite
  if(queued)return
  queued=true
  write()
 }
 function noteChanged(){
  clearTimeout(noteTimer)
  noteTimer=setTimeout(()=>save(),150)
 }
 function request(){
  pending=true
  if(!document.hidden&&!frame)frame=requestAnimationFrame(receive)
 }
 function receive(){
  frame=0
  if(!pending||document.hidden||queued||noteTimer||edit||D.open||themes.visible()||wallpaper.visible())return
  const raw=localStorage.getItem(key)
  if(!raw){pending=false;return}
  const next=identify(JSON.parse(raw))
  // Page and mode are defaults for new tabs; never navigate an existing tab.
  const index=next.pages.findIndex(x=>x.id===p.id)
  if(index>=0)next.page=index
  next.dash=s.dash
  if(equal(next,base)){pending=false;return}
  const active=document.activeElement
  const local=next.pages[next.page]
  if(active===$('#note')&&local.note!==p.note)return
  const structure=data=>({...data,pages:data.pages.map(({tasks,note,left,until,...layout})=>layout)})
  const rebuild=!equal(structure(next),structure(base))
  if(rebuild&&active.matches('input,textarea,select'))return
  pending=false
  base=copy(next)
  const previous=p
  const tasksChanged=!equal(p.tasks,local.tasks)
  const timerChanged=p.until!==local.until||p.left!==local.left
  // Retain identities used by task drafts and delete/undo callbacks.
  next.pages=next.pages.map(page=>{
   const old=s.pages.find(x=>x.id===page.id)
   if(!old)return page
   for(const k of Object.keys(old))if(!Object.hasOwn(page,k))delete old[k]
   return Object.assign(old,page)
  })
  s=next
  if(rebuild||previous!==s.pages[s.page]){draw(false);return}
  if($('#note')&&$('#note').value!==p.note)$('#note').value=p.note
  if(tasksChanged&&$('.todo'))$('.todo').innerHTML=taskRows(p.tasks)
  if(timerChanged){syncFocus(false);tick()}
 }
 function retry(){if(pending)request()}
 window.addEventListener('storage',e=>{if(e.key===key&&e.newValue)request()})
 document.addEventListener('focusout',retry)
 document.addEventListener('close',retry,true)
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(noteTimer)save()
   cancelAnimationFrame(frame);frame=0
  }else request()
 })
 window.addEventListener('pagehide',()=>{
  if(noteTimer)save()
  commit()
 })
 return {save,noteChanged,retry}
}
