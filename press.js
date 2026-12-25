// A rapid tap can end between paints. Enter also fires click without :active.
;(()=>{
 const pulses=new WeakMap()
 const button=e=>e.target.closest('button:enabled:not(.edit [data-list])')
 let down
 function start(e){
  const el=button(e)
  pulses.get(el)?.cancel()
  down=el?{el,time:e.timeStamp}:null
 }
 document.addEventListener('pointerdown',start,true)
 document.addEventListener('keydown',e=>{
  if(!e.repeat&&(e.key===' '||e.key==='Enter'))start(e)
 },true)
 document.addEventListener('click',e=>{
  const el=button(e),press=down
  down=null
  if(!el||reduceMotion.matches||document.hidden)return
  if(press?.el===el&&e.timeStamp-press.time>48)return
  if(!press&&e.detail)return
  pulses.get(el)?.cancel()
  const pulse=el.animate([
   {scale:1,easing:'ease-out'},
   {scale:'var(--press-scale)',offset:.22,easing:'cubic-bezier(.2,.9,.26,1.28)'},
   {scale:1}
  ],{duration:260,id:'tap'})
  pulses.set(el,pulse)
 },true)
})()
