function mark(link){
 if(link.picture)return '<img draggable="false" class="picture" alt="" src="'+esc(link.picture)+'">'
 if(link.folder){
  if(!link.folder.length)return icon('folder')
  return '<div class="mosaic">'+link.folder.slice(0,4).map(mark).join('')+'</div>'
 }
 return link.logo?icon(link.logo):'<b>'+esc([...link.name][0])+'</b>'
}

// The shared dialog also hosts forms. Retire the previous flight before
// replacing its contents so a rapid reopen cannot inherit a stale transform.
let folderFlight,folderSource
function preparePanelMotion(source){
 const resume=source&&folderSource===source&&folderFlight?.playState==='running'
 const start=resume?folderFrame():null
 folderFlight?.cancel()
 folderSource=source
 D.classList.toggle('folder-motion',!!source)
 D.removeEventListener('beforetoggle',closeFolder)
 if(source)D.addEventListener('beforetoggle',closeFolder)
 return start
}
function folderFrame(){
 const style=getComputedStyle(D)
 return {transform:style.transform,opacity:style.opacity}
}
function foldedFrame(){
 const r=(folderSource.firstElementChild||folderSource).getBoundingClientRect()
 const x=r.left+r.width/2-innerWidth/2,y=r.top+r.height/2-innerHeight/2
 const visible=folderSource.isConnected&&r.bottom>0&&r.top<innerHeight
 return {transform:visible?'translate('+x+'px,'+y+'px) scale(.16)':'scale(.92)',opacity:0}
}
function closeFolder(e){
 if(e.newState!=='closed'||reduceMotion.matches)return
 const start=folderFrame()
 folderFlight?.cancel()
 folderFlight=D.animate([start,foldedFrame()],{
  duration:215,easing:'cubic-bezier(.36,.02,.55,1)'
 })
}
function openGroup(i){
 const group=p.links[i],anchor=$('[data-a="link:'+i+'"]')
 const items=group.folder.map((x,j)=>btn((edit?'child:':'open:')+i+':'+j,mark(x)+'<span>'+esc(x.name)+'</span>')).join('')
 const start=panel(esc(group.name),'<div class="groupGrid">'+items+'</div>'+
  (!items?'<small>还没有网站，点击下方按钮添加。</small>':'')+
  (edit?'<small>点击网站编辑或移出，拖动调整顺序。</small>':'')+
  row(btn('inside:'+i,'添加网站','plus','fill')+btn('renameFolder:'+i,'管理文件夹','pencil')),null,anchor)
 if(edit)D.querySelectorAll('.groupGrid button').forEach((el,j)=>{
  el.draggable=true
  el.dataset.list='folder'
  el.dataset.i=j
  el.dataset.parent=i
 })
 if(!reduceMotion.matches){
  folderFlight=D.animate([start||foldedFrame(),{transform:'none',opacity:1}],
    {duration:start?235:350,easing:'cubic-bezier(.19,.82,.24,1.025)'})
  if(!start)[...D.querySelectorAll('.groupGrid button')].slice(0,12).forEach((item,j)=>{
   item.animate([{transform:'translateY(7px)',opacity:0},{transform:'none',opacity:1}],
    {duration:190,delay:55+Math.min(j,6)*13,fill:'backwards',easing:easeOut})
  })
 }
}

function site(i,folder=false,parent){
 const source=parent===undefined?p.links:p.links[parent].folder
 const original=source[i]
 const item=original||{name:''}
 let picture=item.picture
 const choices=s.pages.map((page,j)=>'<option value="'+j+'">'+esc(page.name)+'</option>').join('')
 const controls=folder?'':field('网址','url',item.url||'')+
  '<div class="row"><div id="iconPreview"></div><label class="choose">选择图片<input type="file" id="picture" accept="image/png,image/jpeg,image/webp,image/avif"></label>'+btn('clearPicture','恢复默认')+'</div>'
 panel(folder?'文件夹':'快捷方式',field('名称','name',item.name)+controls+
  '<label>目标桌面<select name="page">'+choices+'</select></label>'+
  (folder?'':'<label>所在位置<select name="group"></select></label>')+
  (original?btn('erase',folder?'解散文件夹并保留网站':'删除网站','','danger'):''),
  d=>{
   const name=d.name.trim()
   if(!name){alert('请输入名称');return false}
   const dest=s.pages[+d.page].links
   const list=d.group?dest[+d.group].folder:dest
   const updated=folder?{name,folder:item.folder||[]}:{name,url:url(d.url.trim()),picture,logo:item.url===url(d.url.trim())?item.logo:null}
   if(!folder&&!updated.url){alert('请输入有效网址');return false}
   if(original&&source===list)source[i]=updated
   else{
    if(original)source.splice(i,1)
    list.push(updated)
   }
   if(+d.page!==s.page)msg((edit?'完成后移至 ':'已放入 ')+s.pages[+d.page].name)
  })
 const form=D.querySelector('form'),page=form.elements.page
 page.value=s.page
 if(original)form.querySelector('[data-a=erase]').onclick=e=>{
  e.stopPropagation()
  if(!confirm(folder?'解散此文件夹？所有网站将回到桌面。':'确认删除该网站？'))return
  source.splice(i,1,...(item.folder||[]))
  D.close();draw()
 }
 if(folder)return
 const group=form.elements.group
 function options(){
  group.innerHTML='<option value="">桌面根目录</option>'+s.pages[+page.value].links.map((x,j)=>x.folder?'<option value="'+j+'">'+esc(x.name)+'</option>':'').join('')
 }
 page.onchange=options;options()
 if(parent!==undefined)group.value=parent
 const preview=$('#iconPreview'),input=$('#picture'),saveButton=form.querySelector('.sel')
 function refresh(){preview.innerHTML=mark({...item,name:form.elements.name.value||'A',picture})}
 form.elements.name.oninput=refresh
 refresh()
 form.querySelector('[data-a=clearPicture]').onclick=e=>{
  e.stopPropagation();picture=undefined;input.value='';refresh()
 }
 input.onchange=async()=>{
  const file=input.files[0]
  if(!file)return
  saveButton.disabled=input.disabled=form.querySelector('[data-a=clearPicture]').disabled=true
  try{
   const image=await createImageBitmap(file)
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=96
   const scale=96/Math.max(image.width,image.height)
   const w=image.width*scale,h=image.height*scale
   canvas.getContext('2d').drawImage(image,(96-w)/2,(96-h)/2,w,h)
   image.close()
   picture=canvas.toDataURL('image/webp',.9)
   refresh()
  }catch{alert('无法读取图片，请换一张 PNG、JPEG 或 WebP 图片')}
  finally{saveButton.disabled=input.disabled=form.querySelector('[data-a=clearPicture]').disabled=false}
 }
}

// Keep hit testing in the original, unanimated grid. Moving icons never move
// the target under the pointer. Only the final drop changes the saved order.
;(()=>{
 const selector='[data-list="links"],[data-list="folder"]'
 let drag,blockClick=false
 const shift=(el,x,y)=>{el.style.translate=x+'px '+y+'px'}
 function preview(d,to){
  if(to===d.preview)return
  d.preview=to
  d.items.forEach((el,i)=>{
   if(i===d.from)return
   const slot=i>d.from&&i<=to?i-1:i<d.from&&i>=to?i+1:i
   shift(el,d.slots[slot].x-d.slots[i].x,d.slots[slot].y-d.slots[i].y)
  })
 }
 function clearHover(d){
  clearTimeout(d.hold)
  d.page?.classList.remove('over')
  d.merge?.classList.remove('merging')
  d.el.classList.remove('folding','merge-wait')
  d.page=d.merge=null
 }
 function aim(d,x,y){
  const page=d.links&&document.elementFromPoint(x,y)?.closest('footer [data-a^="page:"]:not(.sel)')||null
  const r=d.grid.getBoundingClientRect()
  const px=x-r.left+d.grid.scrollLeft,py=y-r.top+d.grid.scrollTop
  const to=page?-1:d.slots.findIndex(b=>Math.abs(px-b.x)<=b.w/2+d.gapX&&Math.abs(py-b.y)<=b.h/2+d.gapY)
  const b=d.slots[to]
  const center=!!b&&to!==d.from&&d.links&&!p.links[d.from].folder&&
    Math.abs(px-b.x)<b.w*.32&&Math.abs(py-b.y)<b.h*.34
  if(to===d.to&&center===d.center&&page===d.page)return
  clearHover(d)
  d.to=to;d.center=center;d.page=page
  page?.classList.add('over')
  preview(d,to<0?d.from:to)
  if(!center)return
  d.el.classList.add('merge-wait')
  d.hold=setTimeout(()=>{
   preview(d,d.from)
   d.merge=d.items[to]
   d.merge.classList.add('merging')
   d.el.classList.add('folding')
  },360)
 }
 function frame(){
  const d=drag
  d.frame=0
  if(!d.el.isConnected||!edit)return end(false)
  const box=d.links?{top:0,bottom:innerHeight}:d.grid.getBoundingClientRect()
  const scroller=d.links?document.scrollingElement:d.grid
  const edge=Math.max(0,d.y-box.bottom+42)-Math.max(0,box.top+42-d.y)
  if(edge&&!d.page){
   const old=scroller.scrollTop
   scroller.scrollTop=Math.min(d.maxScroll,old+Math.sign(edge)*Math.min(14,Math.ceil(Math.abs(edge)/3)))
   if(old!==scroller.scrollTop)d.frame=requestAnimationFrame(frame)
  }
  const dx=d.x-d.startX+d.offsetX,dy=d.y-d.startY+d.offsetY+scrollY-d.scroll+d.grid.scrollTop-d.top
  aim(d,d.x,d.y)
  shift(d.el,dx,dy)
 }
 function lift(d){
  d.active=true
  d.items=[...d.grid.querySelectorAll(selector)]
  const style=getComputedStyle(d.grid)
  d.gapX=parseFloat(style.columnGap)/2||0
  d.gapY=parseFloat(style.rowGap)/2||0
  const visible=d.el.getBoundingClientRect()
  for(const a of d.el.getAnimations())if(a.id==='settle'||a.id==='layout')a.cancel()
  const base=d.el.getBoundingClientRect()
  d.offsetX=visible.left-base.left+(visible.width-base.width)/2
  d.offsetY=visible.top-base.top+(visible.height-base.height)/2
  d.slots=d.items.map(el=>({x:el.offsetLeft+el.offsetWidth/2,y:el.offsetTop+el.offsetHeight/2,w:el.offsetWidth,h:el.offsetHeight}))
  d.scroll=scrollY;d.top=d.grid.scrollTop
  const scroller=d.links?document.scrollingElement:d.grid
  d.maxScroll=scroller.scrollHeight-scroller.clientHeight
  d.el.setPointerCapture(d.id)
  d.grid.classList.add('sorting')
  d.el.classList.add('picked')
  if(d.links)document.body.classList.add('moving')
 }
 function end(commit){
  const d=drag
  drag=null
  if(!d?.active)return
  cancelAnimationFrame(d.frame)
  blockClick=true
  const {el,grid,from,to,merge,page}=d
  const valid=commit&&edit&&el.isConnected&&d.owner===p
  const rects=d.items.map(item=>item.getBoundingClientRect())
  clearHover(d)
  document.body.classList.remove('moving')
  grid.classList.remove('sorting')
  el.classList.remove('picked')
  for(const item of d.items)item.style.removeProperty('translate')
  if(el.hasPointerCapture(d.id))el.releasePointerCapture(d.id)
  if(valid&&page){
   const dest=s.pages[+page.dataset.a.split(':')[1]]
   dest.links.push(...p.links.splice(from,1))
   msg('完成后移至 '+dest.name)
   return draw()
  }
  if(valid&&merge){
   const dest=p.links[to],source=p.links[from]
   if(dest.folder)dest.folder.push(source)
   else p.links[to]={name:'新文件夹',folder:[dest,source]}
   p.links.splice(from,1)
   return draw()
  }
  if(valid&&to>=0&&to!==from){
   const arr=d.links?p.links:p.links[el.dataset.parent].folder
   arr.splice(to,0,...arr.splice(from,1))
   const other=d.items[to]
   if(from<to)other.after(el)
   else other.before(el)
   grid.querySelectorAll(selector).forEach((item,i)=>{
    item.dataset.i=i
    item.dataset.a=d.links?'link:'+i:'child:'+el.dataset.parent+':'+i
   })
   if(!d.links){
    const parent=el.dataset.parent
    const link=$('[data-a="link:'+parent+'"]')
    link.firstElementChild.outerHTML=mark(p.links[parent])
   }
   remember()
   $('[data-a=undo]').disabled=false
   $('[data-a=redo]').disabled=true
  }
  if(reduceMotion.matches)return
  el.animate([{scale:1.1},{scale:1}],{duration:190,easing:easeOut})
  const final=d.items.map(item=>item.getBoundingClientRect())
  d.items.forEach((item,i)=>{
   const a=rects[i],b=final[i]
   const dx=a.left-b.left+(a.width-b.width)/2,dy=a.top-b.top+(a.height-b.height)/2
   if(item!==el&&Math.abs(dx)+Math.abs(dy)<1)return
   item.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],
     {id:'settle',duration:235,easing:'cubic-bezier(.2,.82,.24,1.05)'})
  })
 }
 document.addEventListener('dragstart',e=>{if(edit&&e.target.closest(selector))e.preventDefault()})
 document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return
  blockClick=false
  const el=e.target.closest(selector)
  if(!edit||!el||e.button!==0||drag)return
  drag={el,grid:el.parentElement,owner:p,links:el.dataset.list==='links',from:+el.dataset.i,
   id:e.pointerId,startX:e.clientX,startY:e.clientY}
 })
 document.addEventListener('pointermove',e=>{
  const d=drag
  if(!d||e.pointerId!==d.id)return
  d.x=e.clientX;d.y=e.clientY
  if(!d.active){
   if(Math.hypot(d.x-d.startX,d.y-d.startY)<5)return
   lift(d)
  }
  if(!d.frame)d.frame=requestAnimationFrame(frame)
 })
 document.addEventListener('pointerup',e=>{
  if(e.pointerId!==drag?.id)return
  if(drag.active)aim(drag,e.clientX,e.clientY)
  end(true)
 })
 for(const type of ['pointercancel','lostpointercapture'])document.addEventListener(type,e=>{
  if(e.pointerId===drag?.id)end(false)
 })
 for(const type of ['blur','resize'])window.addEventListener(type,()=>end(false))
 document.addEventListener('keydown',e=>{
  if(!drag?.active)return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.key==='Escape')end(false)
 },true)
 document.addEventListener('click',e=>{
  if(!blockClick||!e.detail)return
  blockClick=false;e.preventDefault();e.stopImmediatePropagation()
 },true)
})()
