// Keep the real card under the pointer. CSS order previews the grid without
// mutating desktop data or recording intermediate steps in edit history.
;(()=>{
 const selector='.edit #tiles [data-list="tiles"]'
 let drag
 function position(el){
  const box=el.getBoundingClientRect()
  return {x:box.left+scrollX,y:box.top+scrollY,w:box.width,h:box.height}
 }
 function preview(index){
  const {cards,card,from}=drag
  const before=cards.map(position)
  const order=cards.slice()
  order.splice(index,0,...order.splice(from,1))
  for(const el of cards){
   for(const a of el.getAnimations())if(a.id==='tile-shift')a.cancel()
   el.style.order=index===from?'':order.indexOf(el)
  }
  card.style.translate=''
  const after=cards.map(position)
  drag.base=after[from]
  drag.index=index
  if(reduceMotion.matches)return
  cards.forEach((el,i)=>{
   if(el===card)return
   const x=before[i].x-after[i].x,y=before[i].y-after[i].y
   if(Math.abs(x)+Math.abs(y)>.5)
    el.animate([{translate:x+'px '+y+'px'},{translate:'0 0'}],
     {id:'tile-shift',duration:245,easing:easeOut})
  })
 }
 function update(dropping=false){
  const d=drag
  d.frame=0
  if(!d.card.isConnected)return finish(false)
  const x=d.x+scrollX,y=d.y+scrollY
  // Original slots remain stable even when a wide card changes row.
  const slot=d.slots.findIndex(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)
  if(slot!==-1&&slot!==d.index)preview(slot)
  d.card.style.translate=(x-d.offsetX-d.base.x)+'px '+(y-d.offsetY-d.base.y)+'px'
  if(dropping)return slot!==-1
  const edge=d.y<40?d.y-40:Math.max(0,d.y-innerHeight+40)
  if(edge){
   const step=Math.sign(edge)*Math.min(16,Math.ceil(Math.abs(edge)/3))
   window.scrollTo({top:Math.min(d.maxScroll,scrollY+step),behavior:'instant'})
  }
 }
 function queue(){
  if(drag?.active&&!drag.frame)drag.frame=requestAnimationFrame(()=>update())
 }
 function finish(commit){
  const d=drag
  if(!d)return
  cancelAnimationFrame(d.frame)
  const valid=commit&&d.active&&update(true)
  if(!drag)return
  drag=null
  const {card,index,from}=d
  if(card.hasPointerCapture(d.id))card.releasePointerCapture(d.id)
  if(!d.active||!card.isConnected)return
  if(valid&&edit&&index!==from){
   p.tiles.splice(index,0,...p.tiles.splice(from,1))
   draw(false)
   return
  }
  const settle=captureLayout(true)
  for(const el of d.cards){
   for(const a of el.getAnimations())if(a.id==='tile-shift'||a.id==='tile-lift')a.cancel()
   el.style.order=''
  }
  for(const name of ['translate','z-index','cursor','scale'])card.style.removeProperty(name)
  settle?.()
 }
 document.addEventListener('dragstart',e=>{
  if(e.target.closest(selector))e.preventDefault()
 })
 document.addEventListener('pointerdown',e=>{
  const card=e.target.closest(selector)
  if(!card||drag||e.button!==0||!e.isPrimary||e.target.closest('button,a,input,textarea,select,label,[contenteditable]'))return
  if(e.pointerType==='touch'&&!e.target.closest('.tile>.row:first-child'))return
  e.preventDefault()
  card.setPointerCapture(e.pointerId)
  drag={card,id:e.pointerId,x:e.clientX,y:e.clientY}
 })
 document.addEventListener('pointermove',e=>{
  const d=drag
  if(!d||d.id!==e.pointerId)return
  if(!d.active){
   if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return
   const cards=[...document.querySelectorAll(selector)]
   for(const el of cards)for(const a of el.getAnimations())
    if(a.id==='layout'||a.id==='tile-shift')a.cancel()
   const slots=cards.map(position),from=cards.indexOf(d.card),base=slots[from]
   if(!base)return finish(false)
   Object.assign(d,{active:true,cards,slots,base,from,index:from,maxScroll:document.documentElement.scrollHeight-innerHeight,
    offsetX:d.x+scrollX-base.x,offsetY:d.y+scrollY-base.y})
   Object.assign(d.card.style,{zIndex:5,cursor:'grabbing'})
   if(!reduceMotion.matches){
    d.card.style.scale='1.025'
    d.card.animate([{scale:1},{scale:1.025}],{id:'tile-lift',duration:145,easing:easeOut})
   }
  }
  d.x=e.clientX;d.y=e.clientY
  queue()
 })
 document.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  drag.x=e.clientX;drag.y=e.clientY
  finish(true)
 })
 for(const name of ['pointercancel','lostpointercapture'])
  document.addEventListener(name,e=>{if(drag?.id===e.pointerId)finish(false)})
 for(const name of ['resize','blur'])window.addEventListener(name,()=>finish(false))
 window.addEventListener('scroll',queue)
 document.addEventListener('keydown',e=>{
  if(!drag)return
  if(e.key==='Escape')e.preventDefault()
  e.stopImmediatePropagation()
  if(e.key==='Escape')finish(false)
 },true)
})()
