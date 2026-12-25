document.fonts.load('335 80px Manrope').catch(()=>{})
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
const easeOut='cubic-bezier(.2,.78,.22,1)'

// Never wait for wallpaper decoding or an animation to enable typing.
function enterDesktop(){
 if(reduceMotion.matches||document.hidden)return
 for(const [selector,y,opacity] of [['.date',4,.84],['#links',8,.76]]){
  document.querySelector(selector).animate([
   {transform:'translateY('+y+'px)',opacity},{transform:'none',opacity:1}
  ],{id:'layout',duration:180+y*9,easing:easeOut})
 }
}

// Measure the shared controls only. Their vertical position can change when
// the destination has a different number of rows, especially in narrow windows.
function desktopTransition(direction,reuse){
 if(reduceMotion.matches||document.hidden)return
 const fixed=['#clock','.date','#search'].map(selector=>document.querySelector(selector))
 const tops=fixed.map(el=>el.getBoundingClientRect().top)
 for(const el of fixed)for(const a of el.getAnimations())if(a.id==='layout')a.cancel()
 return ()=>{
  const delta=fixed.map((el,i)=>tops[i]-el.getBoundingClientRect().top)
  const timing={id:'layout',duration:255,easing:easeOut}
  fixed.forEach((el,i)=>{
   if(Math.abs(delta[i])>.5)el.animate([
    {transform:'translateY('+delta[i]+'px)'},{transform:'none'}
   ],timing)
  })
  const links=document.querySelector('#links')
  for(const a of links.getAnimations())if(a.id==='layout')a.cancel()
  links.animate([
   {transform:'translateX('+direction*20+'px)',opacity:.62},{transform:'none',opacity:1}
  ],timing)
  if(reuse)return
  for(const el of document.querySelectorAll('#tiles .tile')){
   el.animate([{transform:'translateX('+direction*12+'px)'},{transform:'none'}],timing)
  }
 }
}

function renderClock(hours,minutes){
 const clock=document.querySelector('#clock')
 const value=hours+':'+minutes
 if(clock.getAttribute('aria-label')===value)return
 const initial=!clock.children.length
 if(initial)clock.innerHTML='<span></span><span></span><i>:</i><span></span><span></span>'
 clock.setAttribute('aria-label',value)
 for(const [i,digit] of [...clock.children].entries()){
  if(digit.textContent===value[i])continue
  digit.textContent=value[i]
  if(!initial&&!reduceMotion.matches&&!document.hidden)
   digit.animate([{transform:'translateY(.09em)',opacity:.45},{transform:'none',opacity:1}],{duration:310,easing:easeOut})
 }
}

// Measure the currently visible position, including any interrupted transition.
function positions(groupLinks){
 const nodes=document.querySelectorAll('#clock,.date,#search,footer .sel,#tiles .tile,'+(groupLinks?'#links':'#links button'))
 const seen=new Map()
 return new Map([...nodes].map(el=>{
  let key=el.id||el.dataset.component||el.dataset.a?.startsWith('link:')&&'link:'+el.textContent||
   (el.matches('.sel')?el.parentElement.tagName:el.dataset.a||el.className)
  const occurrence=seen.get(key)||0
  seen.set(key,occurrence+1)
  if(occurrence)key+=':'+occurrence
  return [key,{el,rect:el.getBoundingClientRect(),opacity:el.matches('.tile')?getComputedStyle(el).opacity:1}]
 }))
}
function captureLayout(groupLinks=false){
 if(reduceMotion.matches||document.hidden||!document.querySelector('#clock'))return
 const before=positions(groupLinks),previous=p
 const exits=document.querySelectorAll('body > .tile[inert]')
 for(const el of exits){
  if(!before.has(el.dataset.component))
   before.set(el.dataset.component,{el,rect:el.getBoundingClientRect(),opacity:getComputedStyle(el).opacity})
 }
 for(const {el} of before.values()){
  for(const a of el.getAnimations())if(a.id==='layout')a.cancel()
 }
 exits.forEach(el=>el.remove())
 const wasDashboard=document.body.classList.contains('dash')
 return ()=>{
  const after=positions(groupLinks)
  let order=0
  for(const [key,{el,rect}] of after){
   const source=before.get(key),old=source?.rect
   if(!old||(previous!==p&&el.matches('.tile,#links button'))){
    el.animate([{opacity:.01,transform:'translateY(12px)'},{opacity:1,transform:'none'}],
      {id:'layout',duration:275,delay:Math.min(order++,5)*18,easing:easeOut,fill:'backwards'})
    continue
   }
   const card=el.matches('.tile')
   const dx=old.left-rect.left+(old.width-rect.width)/2
   const dy=old.top-rect.top+(old.height-rect.height)/2
   const sy=(card||key==='clock')&&rect.height?old.height/rect.height:1
   const sx=card&&rect.width?old.width/rect.width:sy
   const timing={id:'layout',duration:wasDashboard!==!!s.dash?350:285,easing:easeOut}
   const fading=card&&Number(source.opacity)<1
   if(Math.abs(dx)+Math.abs(dy)>.5||sx!==1||sy!==1||fading){
    const start={transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')'}
    if(fading)start.opacity=source.opacity
    const layout=el.animate([start,{transform:'none',...(fading?{opacity:1}:{})}],timing)
    // Counter-scale the contents without reflowing the grid on each frame.
    if(card&&sx>0&&sy>0&&(Math.abs(sx-1)>.08||Math.abs(sy-1)>.08)){
     const frames=Array.from({length:13},(_,i)=>({
      scale:1/(sx+(1-sx)*i/12)+' '+1/(sy+(1-sy)*i/12),
      transformOrigin:'left center'
     }))
     const centered=frames.map(({scale})=>({scale}))
     for(const child of el.children)child.animate(child.matches('button')?centered:frames,timing)
     if(sx<1||sy<1){
      el.style.overflow='clip'
      layout.onfinish=layout.oncancel=()=>el.style.removeProperty('overflow')
     }
    }
   }
  }
  for(const [key,{el,rect}] of before){
   if(after.has(key)||!el.matches('.tile')||el.inert)continue
   const opacity=before.get(key).opacity
   el.getAnimations().forEach(a=>a.cancel())
   el.inert=true
   el.removeAttribute('id')
   el.querySelectorAll('[id]').forEach(child=>child.removeAttribute('id'))
   Object.assign(el.style,{position:'fixed',pointerEvents:'none',top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',height:rect.height+'px'})
   document.body.append(el)
   const exit=el.animate([{opacity},{opacity:0,transform:'scale(.96) translateY(6px)'}],{duration:145,fill:'forwards'})
   exit.oncancel=exit.onfinish=()=>el.remove()
  }
 }
}





// Prime the glass and form-control raster paths once, without painting personal data.
function prepareGlass(){
 if(s.dash||document.hidden||!window.requestIdleCallback)return
 requestAnimationFrame(()=>requestIdleCallback(()=>{
  if(s.dash||document.hidden||edit||D.open||document.activeElement!==document.body)return
  const sample=document.createElement('div')
  sample.inert=true
  sample.style.cssText='position:fixed;top:40%;left:20%;width:460px;display:flex;opacity:.002;pointer-events:none'
  const blank=desk('')
  sample.innerHTML=['focus','note'].map((k,i)=>tile(k,i,blank)).join('')
  sample.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'))
  document.body.append(sample)
  // Hidden tabs suspend animation frames. Do not retain the raster sample
  // until the tab is next opened.
  function release(){
   document.removeEventListener('visibilitychange',release)
   sample.remove()
  }
  document.addEventListener('visibilitychange',release)
  requestAnimationFrame(()=>requestAnimationFrame(release))
 }))
}
