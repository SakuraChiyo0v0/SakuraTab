// Displace the live backdrop, never the content or a copy of the wallpaper.
const lens=(()=>{
 const ns='http://www.w3.org/2000/svg'
 function svg(tag,attrs){
  const el=document.createElementNS(ns,tag)
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
  return el
 }
 const defs=svg('svg',{width:1,height:1,'aria-hidden':'true',style:'position:absolute;pointer-events:none'})
 document.body.append(defs)
 const filters=new Map(),watched=new Set()
 let radius,strength=0,dispersion=0,frame=0,seq=0
 function map(w,h,r){
  // The signed distance to a rounded rectangle gives a continuous surface
  // normal along straight sides and through the corner arcs.
  const c=document.createElement('canvas')
  const scale=Math.min(1,520/w,300/h)
  c.width=Math.round(w*scale);c.height=Math.round(h*scale)
  const width=c.width,height=c.height
  const ctx=c.getContext('2d'),pixels=ctx.createImageData(width,height)
  const rim=Math.min(23,r*.88,h*.32)
  // The center is flat. Compute only a quarter of the rim and mirror
  // the two normal components independently across each symmetry axis.
  const data=pixels.data
  for(let i=0;i<data.length;i+=4){
   data[i]=data[i+1]=128
   data[i+3]=255
  }
  for(let y=0;y<height/2;y++)for(let x=0;x<width/2;x++){
   const dx=r-(x+.5)/width*w,dy=r-(y+.5)/height*h
   if(dx<=0&&dy<=0)break
   let nx=Math.max(0,dx),ny=Math.max(0,dy)
   const length=Math.sqrt(nx*nx+ny*ny)
   if(length){nx/=length;ny/=length}
   else if(dx>dy)nx=1
   else ny=1
   const depth=r-length
   if(depth>=rim)continue
   const t=Math.max(0,Math.min(1,depth/rim))
   const offset=124*(1-t)**2*(1+1.4*t)
   const left=(y*width+x)*4,right=((y+1)*width-x-1)*4
   const bottom=(height-1-2*y)*width*4
   data[left]=data[left+bottom]=128+nx*offset
   data[right]=data[right+bottom]=128-nx*offset
   data[left+1]=data[right+1]=128+ny*offset
   data[left+bottom+1]=data[right+bottom+1]=128-ny*offset
  }
  ctx.putImageData(pixels,0,0)
  return c.toDataURL()
 }
 function make(w,h,r){
  const id='lens-'+(++seq)
  const filter=svg('filter',{id,x:0,y:0,width:'100%',height:'100%','color-interpolation-filters':'sRGB'})
  const image=svg('feImage',{href:map(w,h,r),x:0,y:0,width:w,height:h,preserveAspectRatio:'none',result:'surface'})
  filter.append(image)
  // Each channel follows the same normal. The flat center has zero displacement.
  const channels=dispersion?[-1,0,1]:[0]
  const warps=channels.map((direction,i)=>{
   const node=svg('feDisplacementMap',{in:'SourceGraphic',in2:'surface',xChannelSelector:'R',yChannelSelector:'G'})
   filter.append(node)
   if(dispersion){
    const matrix=Array(20).fill(0)
    matrix[i*6]=1
    matrix[18]=1
    filter.append(svg('feColorMatrix',{type:'matrix',values:matrix.join(' '),result:'band'+i}))
   }
   return {node,direction}
  })
  if(dispersion){
   const add={operator:'arithmetic',k2:1,k3:1}
   filter.append(svg('feComposite',{...add,in:'band0',in2:'band1',result:'rg'}),
                 svg('feComposite',{...add,in:'rg',in2:'band2'}))
  }
  defs.append(filter)
  return {filter,warps,id}
 }
 let dirty=false
 function refresh(){
  frame=0
  if(document.hidden)return
  dirty=false
  const visible=new Set(strength?document.querySelectorAll('#bar,#tiles .tile,nav.glass'):[])
  for(const el of watched)if(!visible.has(el)){
   observer.unobserve(el);watched.delete(el);el.style.removeProperty('--lens')
  }
  const used=new Set()
  // Read every box before changing SVG or inline styles to avoid layout
  // flushes between cards when switching desktops.
  const boxes=[]
  for(const el of visible){
   if(!watched.has(el)){observer.observe(el);watched.add(el)}
   const w=el.offsetWidth,h=el.offsetHeight
   const r=Math.min(w/2,h/2,parseFloat(getComputedStyle(el).borderTopLeftRadius)||0)
   boxes.push({el,w,h,r})
  }
  for(const {el,w,h,r} of boxes){
   if(!w||!h||r<3){el.style.removeProperty('--lens');continue}
   const key=[w,h,r,!!dispersion].join(':')
   if(!filters.has(key))filters.set(key,make(w,h,r))
   const {warps,id}=filters.get(key)
   const amount=strength*.01*Math.min(64,h*.85,r*2.4)
   const spread=Math.min(amount*.22,5)*dispersion/100
   for(const {node,direction} of warps){
    const value=(amount+direction*spread).toFixed(3)
    if(node.getAttribute('scale')!==value)node.setAttribute('scale',value)
   }
   const url='url("#'+id+'")'
   if(el.style.getPropertyValue('--lens')!==url)el.style.setProperty('--lens',url)
   used.add(key)
  }
  for(const [key,item] of filters)if(!used.has(key)&&(!strength||filters.size>12)){
   item.filter.remove();filters.delete(key)
  }
 }
 function queue(){
  dirty=true
  if(!document.hidden&&!frame)frame=requestAnimationFrame(refresh)
 }
 let resize
 const observer=new ResizeObserver(()=>{
  if(document.hidden){dirty=true;return}
  clearTimeout(resize);resize=setTimeout(()=>{resize=0;queue()},90)
 })
 new MutationObserver(changes=>{
  if(active&&!active.isConnected)leave()
  // Shortcut-only replacements do not invalidate any glass geometry.
  if(strength&&changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>n.id==='tiles'||n.id==='search')))queue()
 }).observe(document.querySelector('main'),{childList:true})
 // Pointer movement never rebuilds the displacement maps or runs an idle loop.
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let enabled=false,active=null,queued=0,x=0,y=0
 function leave(){
  cancelAnimationFrame(queued);queued=0
  active?.classList.remove('lit')
  active=null
 }
 function illuminate(){
  queued=0
  if(!active?.isConnected)return leave()
  const rect=active.getBoundingClientRect()
  if(!rect.width||!rect.height||x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return leave()
  const u=(x-rect.left)/rect.width,v=(y-rect.top)/rect.height
  // Only the search bar and cards paint a radial highlight. The other
  // surfaces use the edge angle alone.
  if(active.matches('#bar,.tile')){
   active.style.setProperty('--sx',(u*100).toFixed(1)+'%')
   active.style.setProperty('--sy',(v*100).toFixed(1)+'%')
  }
  if(Math.hypot(u-.5,v-.5)>.08)
   active.style.setProperty('--ray',Math.round(Math.atan2(v-.5,u-.5)*180/Math.PI+90)+'deg')
  active.classList.add('lit')
 }
 document.addEventListener('pointermove',e=>{
  if(!enabled||reduced.matches||e.pointerType==='touch'||document.hidden)return
  const el=e.target.closest('#bar,#tiles .tile,nav.glass,dialog[open]')
  if(el!==active){leave();active=el}
  if(!active)return
  x=e.clientX;y=e.clientY
  if(!queued)queued=requestAnimationFrame(illuminate)
 },{passive:true})
 document.documentElement.addEventListener('pointerleave',leave)
 window.addEventListener('blur',leave)
 document.addEventListener('visibilitychange',()=>{
  leave()
  if(!document.hidden){if(dirty)queue();return}
  if(resize){clearTimeout(resize);resize=0;dirty=true}
  cancelAnimationFrame(frame);frame=0
  // Keep live lenses for immediate redisplay, release cached sizes from
  // previous layouts without querying computed styles in a background tab.
  const live=new Set()
  for(const el of watched){
   if(el.isConnected)live.add(el.style.getPropertyValue('--lens'))
   else{observer.unobserve(el);watched.delete(el)}
  }
  for(const [key,{id,filter}] of filters)if(!live.has('url("#'+id+'")')){
   filter.remove()
   filters.delete(key)
  }
 })
 document.addEventListener('dragstart',leave)
 document.addEventListener('close',leave,true)
 reduced.addEventListener('change',leave)
 return (value,split=0,shine=0,nextRadius=radius)=>{
  enabled=shine>0
  if(!enabled)leave()
  const previousSplit=dispersion
  dispersion=split
  const next=CSS.supports('backdrop-filter','url("#lens")')?value:0
  if(next===strength&&previousSplit===split&&radius===nextRadius)return
  radius=nextRadius
  strength=next
  document.body.classList.toggle('refracting',!!strength)
  queue()
 }
})()
