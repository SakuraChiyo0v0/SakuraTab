// This script runs first so the selected background can paint while the
// remaining scripts load. Reuse the same parsed state when building the UI.
const key='sakura1'
let s=JSON.parse(localStorage.getItem(key))
const wallpaper=(()=>{
 const studio=document.querySelector('#studio'),wall=document.querySelector('#wall')
 const find=q=>studio.querySelector(q)
 const db=new Promise((resolve,reject)=>{
  const req=indexedDB.open('sakura',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('media')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>resolve(req.result)
 })
 // Keep original blobs separate from the lightweight thumbnail index.
 async function transaction(mode,run){
  const connection=await db
  return new Promise((resolve,reject)=>{
   const tx=connection.transaction('media',mode)
   tx.onabort=()=>reject(tx.error)
   const result=run(tx.objectStore('media'))
   tx.oncomplete=()=>resolve(result?.result)
  })
 }
 const read=id=>transaction('readonly',o=>o.get(id))
 const fileKey=id=>id==='legacy'?1:'file:'+id
 const index=()=>transaction('readonly',o=>o.getAll(IDBKeyRange.bound('info:','info;')))
 function dispose(el){
  if(!el)return
  el.remove()
  const src=el.src
  if(el.tagName==='VIDEO'){el.pause();el.removeAttribute('src');el.load()}
  if(src?.startsWith('blob:'))URL.revokeObjectURL(src)
 }
 async function decode(file,signal,resumeTime=0){
  const video=file?.type.startsWith('video/')
  const el=document.createElement(video?'video':'img')
  try{
   if(video){
    el.loop=el.muted=el.playsInline=true
    el.preload='auto'
    await new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('视频加载超时')),15000)
     signal?.addEventListener('abort',()=>{clearTimeout(timeout);reject(Error('取消预览'))},{once:true})
     el.onloadeddata=()=>{
      if(resumeTime>0&&resumeTime<el.duration){
       el.onseeked=()=>{clearTimeout(timeout);resolve()}
       el.currentTime=resumeTime
      }else{clearTimeout(timeout);resolve()}
     }
     el.onerror=()=>{clearTimeout(timeout);reject(Error('视频无法解码'))}
     el.src=URL.createObjectURL(file)
    })
    el.onerror=el.onloadeddata=el.onseeked=null
   }else{
    el.src=file?URL.createObjectURL(file):'lake.png'
    await el.decode()
   }
   return el
  }catch(e){dispose(el);throw e}
 }
 async function add(file,legacy=false){
  if(!/^(image|video)\//.test(file.type))throw Error('格式不支持')
  const el=await decode(file)
  try{
   const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight
   const canvas=document.createElement('canvas')
   canvas.width=320;canvas.height=180
   const scale=Math.max(320/w,180/h)
   canvas.getContext('2d').drawImage(el,(320-w*scale)/2,(180-h*scale)/2,w*scale,h*scale)
   const id=legacy?'legacy':crypto.randomUUID()
   const info={id,name:file.name||'原有壁纸',video:!!el.videoWidth,thumb:canvas.toDataURL('image/webp',.8),created:Date.now(),size:file.size}
   await transaction('readwrite',o=>{
    if(!legacy)o.put(file,fileKey(id))
    o.put(info,'info:'+id)
   })
   return info
  }finally{dispose(el)}
 }
 let pendingDecode,parkTimer
 let legacy=false,ready=false,current=null,loading='',version=0,paused=false
 let previousPause=false,previousId,previewVideo=null,fade=null
 // Hold only the original paused video during previews, so Esc can restore its exact frame.
 function retire(old){
  if(old===previewVideo?.el)old.remove()
  else dispose(old)
 }
 function finishFade(){
  if(!fade)return
  const {animation,old}=fade
  fade=null
  animation.onfinish=animation.oncancel=null
  animation.cancel()
  retire(old.el)
 }
 // A quick tab switch keeps the live frame. After a longer absence release
 // the media pipeline and leave a small still until the seek has completed.
 function parkVideo(){
  const video=current?.el
  if(!document.hidden||visible()||video?.tagName!=='VIDEO'||!video.videoWidth)return
  const still=document.createElement('canvas')
  const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight))
  still.width=Math.max(1,Math.round(video.videoWidth*scale))
  still.height=Math.max(1,Math.round(video.videoHeight*scale))
  const ctx=still.getContext('2d',{alpha:false})
  if(!ctx)return
  ctx.drawImage(video,0,0,still.width,still.height)
  still.style.cssText=video.style.cssText
  video.replaceWith(still)
  current={id:current.id,el:still,time:video.currentTime}
  dispose(video)
 }
 let draft,scope,filter,library=[],busy=false,timer,configKey='',shuffleId,session=0
 const visible=()=>studio.open
 const globalConfig=()=>s.wallpaper||{id:legacy?'legacy':'lake',shade:s.shade??14}
 const config=()=>p.wallpaper||globalConfig()
 const chosen=()=>visible()?draft:{...config(),id:shuffleId||config().id}
 function effect(c){
  wall.style.setProperty('--shade',Math.min(100,Math.max(0,Number(c.shade)||0))/100)
  if(!current)return
  // Keep the video on its native composition path when blur is disabled.
  const blur=Math.min(30,Math.max(0,Number(c.blur)||0))
  current.el.style.filter=blur?'blur('+blur+'px)':''
  current.el.style.transform=blur?'scale('+(1+blur/400)+')':''
 }
 const initial=s?.pages?.[s.page]?.wallpaper||s?.wallpaper||{id:'lake',shade:s?.shade??14}
 if(!document.hidden&&initial.id==='lake'){
  const el=new Image()
  el.fetchPriority='high'
  el.alt=''
  el.src='lake.png'
  current={id:'lake',el}
  wall.append(el)
  effect(initial)
 }
 function playback(){
  const video=current?.el.tagName==='VIDEO'?current.el:null
  const button=$('[data-a=video]')
  button.style.display=video?'flex':'none'
  if(!video)return
  const title=paused?'继续播放':'暂停视频'
  if(button.title!==title){
   button.innerHTML=icon(paused?'play':'pause')
   button.title=title
   button.setAttribute('aria-label',title)
  }
  if(document.hidden||paused)video.pause()
  else if(video.paused)video.play().catch(e=>{if(e.name!=='AbortError'&&video===current?.el){paused=true;playback()}})
 }
 async function display(c){
  const id=c.id||'lake'
  if(document.hidden)return
  if(loading===id)return
  pendingDecode?.abort()
  pendingDecode=null
  const token=++version
  loading=''
  const resuming=current?.id===id&&current.el.tagName==='CANVAS'
  if(current?.id===id&&!resuming){effect(c);return}
  // Reverse the live blend in place. Reopening the file here would briefly
  // expose the destination at full opacity before the return trip starts.
  if(fade?.old.id===id){
   const back=fade.old
   fade.old=current
   current.el.pause?.()
   if(visible()&&current.el.tagName==='VIDEO'&&current.id===previousId)previewVideo=current
   current=back
   if(current===previewVideo)previewVideo=null
   paused=id===previousId&&previousPause
   if(!visible())previousId=null
   effect(c)
   fade.animation.reverse()
   playback()
   return
  }
  loading=id
  try{
   let el=previewVideo?.id===id?previewVideo.el:null
   if(!el){
    const file=id==='lake'?null:await read(fileKey(id))
    if(token!==version)return
    if(!file&&id!=='lake')throw Error('壁纸不存在')
    pendingDecode=new AbortController()
    el=await decode(file,pendingDecode.signal,resuming?current.time:0)
    if(token!==version){dispose(el);return}
   }
   finishFade()
   if(el===previewVideo?.el)previewVideo=null
   const old=current
   old?.el.pause?.()
   if(visible()&&old?.el.tagName==='VIDEO'&&old.id===previousId)previewVideo=old
   wall.append(el)
   current={el,id}
   effect(chosen())
   if(!resuming)paused=id===previousId&&previousPause
   if(!visible())previousId=null
   playback()
   if(old){
    if(reduceMotion.matches||document.hidden||old.el.tagName==='CANVAS')retire(old.el)
    else{
     const animation=el.animate([{opacity:0},{opacity:1}],{duration:320,easing:easeOut,fill:'both'})
     fade={animation,old}
     animation.onfinish=()=>{if(animation.playState==='finished')finishFade()}
     animation.oncancel=finishFade
    }
   }
  }catch{
   if(token!==version)return
   if(visible())status('无法打开该壁纸，请重新选择')
   else if(id!=='lake'){msg('壁纸不可用，已显示湖景');display({...c,id:'lake'})}
  }finally{if(token===version){loading='';pendingDecode=null}}
 }
 function randomId(c,items){
  const candidates=items.filter(x=>!c.favorites||x.star)
  const other=candidates.filter(x=>x.id!==c.id)
  return other.length?other[Math.floor(Math.random()*other.length)].id:candidates[0]?.id
 }
 function schedule(){
  clearTimeout(timer)
  const delay=Number(config().minutes)
  if(![1,5,15,60].includes(delay)||document.hidden||visible())return
  timer=setTimeout(async()=>{
   const key=configKey
   const next=await index().then(items=>randomId(chosen(),items)).catch(()=>null)
   if(key!==configKey||document.hidden||visible())return
   if(next){shuffleId=next;display(chosen())}
   schedule()
  },delay*60000)
 }
 function sync(){
  if(visible())return
  const key=JSON.stringify([s.page,config()])
  if(key!==configKey){configKey=key;shuffleId=null;schedule()}
  display(chosen())
  playback()
 }
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(parkTimer)
  if(document.hidden){
   clearTimeout(timer)
   finishFade()
   current?.el.pause?.()
   if(loading){
    version++;loading=''
    pendingDecode?.abort()
    pendingDecode=null
   }
   if(current?.el.tagName==='VIDEO'&&!visible())parkTimer=setTimeout(parkVideo,30000)
  }else if(ready){
   display(chosen())
   playback()
   schedule()
  }
 })
 async function init(){
  try{
   legacy=!!(await transaction('readonly',o=>o.count(1)))
   if(legacy&&!await read('info:legacy'))await add(await read(1),true)
  }catch{msg('本地素材库读取失败，请检查浏览器存储')}
  ready=true;sync()
 }
 const status=t=>{if(find('.status'))find('.status').textContent=t}
 const matchesFilter=x=>filter==='all'||(filter==='star'?x.star:filter==='video'?x.video:!x.video)
 function cards(){
  const grid=find('.gallery')
  const all=[{id:'lake',thumb:'lake.png',name:'静谧湖畔'},...library]
  const items=all.filter(matchesFilter)
  grid.innerHTML=items.map(x=>'<div class="asset '+(draft.id===x.id?'picked':'')+'"><button class="pick" data-id="'+x.id+'"><img loading="lazy" alt="" src="'+x.thumb+'"><span>'+esc(x.name)+'</span></button>'+
   (x.video?'<small>▶ 视频</small>':'')+
   (x.id==='lake'?'':'<button aria-label="收藏" aria-pressed="'+!!x.star+'" data-star="'+x.id+'">'+(x.star?'★':'☆')+'</button><button aria-label="删除" data-delete="'+x.id+'">'+icon('trash-2')+'</button>')+'</div>').join('')||'<small>这里还没有素材</small>'
  for(const b of studio.querySelectorAll('[data-filter]')){
   b.classList.toggle('sel',filter===b.dataset.filter)
   b.setAttribute('aria-pressed',filter===b.dataset.filter)
  }
  for(const b of grid.querySelectorAll('[data-id]'))b.setAttribute('aria-pressed',draft.id===b.dataset.id)
 }
 function refresh(){
  for(const name of ['shade','blur','minutes'])find('#'+name).value=draft[name]||0
  find('#favorites').checked=!!draft.favorites
  find('#scope').value=scope
  find('#inherit').hidden=!p.wallpaper
  sliders();cards()
 }
 function sliders(){
  for(const name of ['shade','blur']){
   draft[name]=+find('#'+name).value
   find('[for='+name+'] span').textContent=draft[name]+(name==='shade'?'%':' px')
  }
  effect(draft)
 }
 function select(id){
  status("预览中 · 点击应用壁纸保存，Esc 还原")
  draft.id=id
  for(const b of studio.querySelectorAll('[data-id]')){
   b.parentElement.classList.toggle('picked',b.dataset.id===id)
   b.setAttribute('aria-pressed',b.dataset.id===id)
   if(b.dataset.id===id)b.scrollIntoView({block:'nearest',container:'nearest'})
  }
  display(draft)
 }

 async function open(){
  if(!ready)return msg('正在加载本地素材库')
  const token=++session
  clearTimeout(timer)
  scope=p.wallpaper?'page':'all';filter='all'
  previousPause=paused;previousId=current?.id
  draft=chosen()
  studio.innerHTML='<div class="row"><h2>壁纸中心</h2>'+gap+'<button id="peek">预览桌面</button><button id="exit" aria-label="关闭">'+icon('x')+'</button></div>'+
  '<div class="library"><label class="upload">'+icon('plus')+' 导入图片或视频<input id="media" type="file" accept="image/*,video/*" multiple></label>'+
  '<div class="filters">'+['全部','图片','视频','收藏'].map((t,i)=>'<button data-filter="'+['all','image','video','star'][i]+'">'+t+'</button>').join('')+gap+'<button id="random">随机一张</button></div>'+
  '<div class="gallery"></div><div class="status" role="status"></div>'+
  '<label for="shade">暗色遮罩<input type="range" id="shade" max="100"><span></span></label>'+
  '<label for="blur">背景模糊<input type="range" id="blur" max="24"><span></span></label>'+
  '<div class="row">随机轮换<select id="minutes"><option value="0">关闭</option>'+[1,5,15,60].map(m=>'<option value="'+m+'">每 '+m+' 分钟</option>').join('')+'</select><label class="row"><input type="checkbox" id="favorites">仅收藏</label></div>'+
  '<div class="row"><select id="scope"><option value="all">全局默认</option><option value="page">仅此桌面 · '+esc(p.name)+'</option></select><button id="inherit">跟随全局</button>'+gap+'<button class="sel" id="apply">应用壁纸</button></div></div>'
  studio.classList.remove('peek')
  studio.showModal()
  refresh()
  find('#media').onchange=e=>importFiles([...e.target.files])
  find('#shade').oninput=find('#blur').oninput=sliders
  find('#minutes').onchange=e=>draft.minutes=+e.target.value
  find('#favorites').onchange=e=>draft.favorites=e.target.checked
  find('#scope').onchange=e=>{scope=e.target.value;status(scope==='page'?'仅修改当前桌面':'当前桌面和所有跟随全局的桌面将使用此壁纸')}
  try{
   const list=await index()
   if(token!==session)return
   library=list.sort((a,b)=>b.created-a.created);cards()
   status('可拖入多份文件 · 素材只保存在本机')
  }catch{status('无法加载本地素材库')}
 }
 async function importFiles(files){
  if(busy||!files.length)return
  busy=true
  const token=session
  let first,failed=0,done=0
  for(const file of files){
   if(token!==session)break
   status('正在导入 '+(++done)+' / '+files.length)
   try{
    const item=await add(file)
    if(token!==session)break
    library.unshift(item);first??=item
   }catch{failed++}
  }
  busy=false
  if(token!==session)return
  find('#media').value=''
  if(first){filter='all';cards();select(first.id)}
  status('已导入 '+(done-failed)+' 个素材'+(failed?' · '+failed+' 个失败，请检查格式或空间':'，点击应用壁纸保存选择'))
 }
 function close(){
  if(current?.id===previousId){paused=previousPause;previousId=null}
  session++
  studio.close()
  sync();schedule()
  if(previewVideo){
   if(previewVideo!==fade?.old)dispose(previewVideo.el)
   previewVideo=null
  }
 }
 function apply(inherit=false){
  if(busy||loading)return status('素材处理中，请稍候再应用')
  if(inherit)delete p.wallpaper
  else{
   if(current?.id!==draft.id)return status('请选择有效素材')
   if(scope==='page')p.wallpaper=draft
   else{s.wallpaper=draft;delete p.wallpaper}
  }
  shuffleId=null
  save();close()
 }
 studio.oncancel=e=>{
  e.preventDefault()
  if(studio.classList.contains('peek'))find('#peek').click()
  else close()
 }
 studio.ondragover=e=>e.preventDefault()
 studio.ondrop=e=>{e.preventDefault();e.stopPropagation();importFiles([...e.dataTransfer.files])}
 studio.onclick=async e=>{
  e.stopPropagation()
  const b=e.target.closest('button')
  if(!b){
   if(e.target===studio){const r=studio.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}
   return
  }
  const {id,star,filter:tab,delete:del}=b.dataset
  if(b.id==='exit')return close()
  if(b.id==='peek'){
   const peek=studio.classList.toggle('peek')
   b.textContent=peek?'返回素材库':'预览桌面';return
  }
  if(b.id==='apply')return apply()
  if(b.id==='inherit')return apply(true)
  if(tab){filter=tab;cards();return}
  if(id)return select(id)
  try{
   if(b.id==='random'){
    const next=randomId(draft,library.filter(matchesFilter))
    if(!next)return status('没有符合条件的导入素材')
    select(next);return
   }
   const item=library.find(x=>x.id===(star||del))
   if(!item)return
   const token=session
   const position=[...studio.querySelectorAll('.asset')].indexOf(b.closest('.asset'))
   if(star){
    const updated={...item,star:!item.star}
    await transaction('readwrite',o=>o.put(updated,'info:'+star))
    if(token!==session)return
    Object.assign(item,updated)
    if(matchesFilter(item)){
     b.setAttribute('aria-pressed',item.star)
     b.textContent=item.star?'★':'☆'
     return
    }
   }else{
    if(globalConfig().id===del||s.pages.some(page=>page.wallpaper?.id===del))return status('桌面正在使用，先应用其他壁纸再删除')
    if(!confirm('从本地素材库删除「'+item.name+'」？不会更改原始文件。'))return
    await transaction('readwrite',o=>{o.delete(fileKey(del));o.delete('info:'+del)})
    if(token!==session)return
    library=library.filter(x=>x.id!==del)
    if(shuffleId===del)shuffleId=null
    if(draft.id===del)select(config().id)
   }
   const focused=document.activeElement===b
   cards()
   if(focused){
    const picks=studio.querySelectorAll('.pick')
    const target=picks[Math.min(position,picks.length-1)]||find('[data-filter].sel')
    target.focus()
   }
  }catch{status('本地操作失败，请重试')}
 }
 document.addEventListener("DOMContentLoaded",init,{once:true})
 return {open,sync,visible,toggle(){paused=!paused;playback()}}
})()
