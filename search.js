const launchpad=(()=>{
 const scopes={'>':'快捷命令','@':'桌面','#':'网站与文件夹','=':'计算器'}
 const providers={g:['Google','https://www.google.com/search?q='],gh:['GitHub','https://github.com/search?q='],b:['哔哩哔哩','https://search.bilibili.com/all?keyword='],yt:['YouTube','https://www.youtube.com/results?search_query=']}
 const commands=[
  ['wall','壁纸中心','image','wallpaper 背景 视频'],
  ['settings','外观与设置','settings-2','settings 偏好'],
  ['min','极简模式','clock-3','minimal'],
  ['dash','组件模式','grid-2x2','dashboard'],
  ['widgets','组件库','plus','widgets 添加组件'],
  ['new','添加网站','plus','add 快捷方式'],
  ['folder','新建文件夹','folder','folder'],
  ['addpage','新建桌面','plus','desktop'],
  ['edit','编辑桌面','pencil','edit 排序'],
  ['theme','主题中心','flower-2','theme 字体 配色 液态玻璃'],
  ['style','自定义 CSS','pencil','样式'],
  ['engine','切换搜索引擎','search','engine'],
  ['smoke','切换玻璃材质','image','透明 烟色']
 ]
 let q,box,rows=[],active=-1,items=[],composing=false,lastText
 const norm=t=>t.normalize('NFKC').toLowerCase()
 function library(){
  const list=[]
  s.pages.forEach((page,i)=>{
   const add=(group,title,kind,extra,run,href,logo)=>{
    list.push({group,title,kind,run,href,logo,primary:norm(title),extra:norm(extra),local:i===s.page})
   }
   const change=()=>{if(i!==s.page)action('page:'+i)}
   add('@',page.name,'grid-2x2','',change,null,null)
   page.links.forEach((link,j)=>{
    const addSite=(site,path)=>add('#',site.name,'arrow-up-right',site.url,null,site.url,{site,path})
    if(link.folder){
     add('#',link.name,'folder','',()=>{change();openGroup(j)},null,{path:page.name})
     link.folder.forEach(x=>addSite(x,page.name+' / '+link.name))
    }else addSite(link,page.name)
   })
  })
  for(const [id,title,kind,aliases] of commands){
   if(edit&&['edit','settings','addpage'].includes(id))continue
   list.push({group:'>',title,kind,extra:norm(aliases),primary:norm(title),run:()=>action(id)})
  }
  return list
 }

 // A small arithmetic parser keeps typed expressions separate from JavaScript.
 function calculate(source){
  const text=source.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').trim()
  if(text.length>150)throw Error()
  const tokens=text.match(/\d+\.?\d*|\.\d+|\S/g)||[]
  let n=0
  function atom(){
   const v=tokens[n++]
   if(v==='('){const x=sum();if(tokens[n++]!==')')throw Error();return x}
   if(v==='-'||v==='+')return (v==='-'?-1:1)*atom()
   if(!Number.isFinite(Number(v)))throw Error()
   return Number(v)
  }
  function product(){
   let x=atom()
   while(['*','/'].includes(tokens[n]))x=tokens[n++]==='*'?x*atom():x/atom()
   return x
  }
  function sum(){
   let x=product()
   while(['+','-'].includes(tokens[n]))x=tokens[n++]==='+'?x+product():x-product()
   return x
  }
  const x=sum()
  if(n!==tokens.length||!Number.isFinite(x))throw Error()
  return String(Number(x.toPrecision(14)))
 }
 function resolve(text){
  const prefix=norm(text[0]||'')
  const scope=scopes[prefix]?prefix:''
  const term=text.slice(scope?1:0).trim()
  if(!text)return Object.entries(scopes).map(([key,title])=>({
   title,kind:({'>':'settings-2','@':'grid-2x2','#':'folder','=':'plus'})[key],
   hint:key,run:()=>focus(key)
  }))
  if(scope==='='){
   try{
    const title=calculate(norm(term))
    return [{title,hint:'复制结果',kind:'check',run:async()=>{
     try{await navigator.clipboard.writeText(title);msg('结果已复制')}
     catch{focus('='+title);q.setSelectionRange(1,q.value.length);msg('按 Ctrl+C 复制')}
    }}]
   }catch{return []}
  }
  const direct=text.match(/^(gh|g|b|yt)\s+(.+)$/i)
  if(direct){
   const [provider,base]=providers[direct[1].toLowerCase()]
   return [{title:direct[2],hint:provider+' 搜索',kind:'search',href:base+encodeURIComponent(direct[2])}]
  }
  const needle=norm(term),found=[]
  for(const x of items){
   if(scope&&scope!==x.group)continue
   let rank=!needle?0:x.primary===needle?0:x.primary.startsWith(needle)?1:x.primary.includes(needle)?2:x.extra.includes(needle)?3:4
   if(rank===4)continue
   found.push({...x,rank:rank*10+(x.local?0:1),hint:x.logo?.path||scopes[x.group]})
  }
  found.sort((a,b)=>a.rank-b.rank)
  if(scope)return found
  const address=/^(https?:\/\/|localhost(:\d+)?(\/|$)|[^\s/:]+\.[^\s/:]+)/i.test(term)?url(term):null
  const web={title:term,kind:address?'arrow-up-right':'search',hint:address?'访问网址':s.engine+' 搜索',href:address||engines[s.engine]+encodeURIComponent(term),web:true}
  const exact=found.findIndex(r=>r.primary===needle&&r.group!=='>' )
  found.splice(exact>=0&&!address?exact+1:0,0,web)
  return found.slice(0,12)
 }
 function close(){
  window.removeEventListener('resize',fitResults)
  box.replaceChildren()
  q.setAttribute('aria-expanded','false')
  q.removeAttribute('aria-activedescendant')
  rows=[];active=-1;lastText=undefined
 }
 function focus(value){
  if(value!==undefined)q.value=value
  if(document.activeElement!==q)q.focus()
  else{items=library();render(true)}
  if(value===undefined)q.select()
  else q.setSelectionRange(q.value.length,q.value.length)
 }
 // Render only the visible range plus a small buffer for large libraries.
 const rowHeight=46
 function fitResults(){
  const bar=q.parentElement.getBoundingClientRect()
  const below=innerHeight-bar.bottom,above=bar.top
  const flip=below<rowHeight*3+40&&above>below
  box.classList.toggle('above',flip)
  box.style.setProperty('--result-room',Math.max(70,Math.floor((flip?above:below)-23))+'px')
  if(active>=0)choose(active)
 }
 let start=-1
 function paint(menu,first){
  first=Math.max(0,Math.min(first,rows.length-32))
  if(first===start)return
  start=first
  const subset=rows.slice(first,first+32)
  const space=n=>'<div aria-hidden="true" class="spacer" style="height:'+n*rowHeight+'px"></div>'
  menu.innerHTML=space(first)+subset.map((r,j)=>{
   const i=first+j
   return '<div role="option" id="choice-'+i+'" data-index="'+i+'" aria-selected="'+(i===active)+'" aria-posinset="'+(i+1)+'" aria-setsize="'+rows.length+'">'+
    (r.logo?.site?mark(r.logo.site):icon(r.kind))+'<span>'+esc(r.title)+'</span><small>'+esc(r.hint)+'</small></div>'
  }).join('')+space(rows.length-first-subset.length)
 }
 function choose(index,scroll=true){
  const menu=box.firstElementChild
  if(!menu||!rows.length)return
  const next=(index+rows.length)%rows.length
  // Read the viewport before changing selection. Virtual rows have a fixed height.
  if(scroll){
   const top=next*rowHeight,bottom=top+rowHeight
   const offset=menu.scrollTop,height=menu.clientHeight
   if(top<offset)menu.scrollTop=top
   else if(bottom>offset+height)menu.scrollTop=bottom-height
  }
  if(active===next&&next>=start&&next<start+32)return
  menu.querySelector('#choice-'+active)?.setAttribute('aria-selected','false')
  active=next
  if(active<start||active>=start+32)paint(menu,active-10)
  const el=menu.querySelector('#choice-'+active)
  el.setAttribute('aria-selected','true')
  q.setAttribute('aria-activedescendant',el.id)
 }
 function render(force=false){
  const text=q.value.trim()
  if(!force&&text===lastText)return
  lastText=text
  rows=resolve(text);active=-1
  q.removeAttribute('aria-activedescendant')
  q.setAttribute('aria-expanded','true')
  const empty=norm(text[0]||'')==='='?'输入算式，例如 =(125 + 25) × 8':'没有匹配项，试试其他关键词'
  const help=text?'↑ ↓ 选择　Enter 执行　'+(rows.some(r=>r.href)?'Shift + Enter 新标签页　':'')+'Esc 退出':'输入前缀筛选　·　g / gh / b / yt + 空格切换搜索'
  box.innerHTML='<div id="choices" role="listbox" aria-label="搜索结果">'+(rows.length?'':'<div class="empty">'+empty+'</div>')+'</div><div class="hints">'+help+'</div>'
  start=-1
  if(rows.length){
   const menu=box.firstElementChild
   paint(menu,0)
   menu.onscroll=()=>{
    if(menu!==box.firstElementChild)return
    const first=Math.floor(menu.scrollTop/rowHeight)
    if(first<start+4||first>start+16)paint(menu,first-8)
   }
   choose(0,false)
  }
 }
 function run(row,newTab=false){
  if(!row)return
  if(edit&&(row.group==='@'||(row.kind==='folder'&&row.group==='#'&&!row.local))){
   msg('请先完成或取消桌面编辑');return
  }
  if(row.href&&edit&&!newTab){msg('编辑中，请按 Shift + Enter 在新标签页打开');return}
  if(row.href&&newTab){window.open(row.href,'_blank','noopener,noreferrer');return}
  q.value=''
  q.blur();close()
  if(row.href)location.assign(row.href)
  else row.run()
 }
 function bind(){
  q=$('#q');box=$('#results');composing=false
  q.onfocus=()=>{
   fitResults()
   window.addEventListener('resize',fitResults)
   items=library();render(true)
  }
  q.onblur=close
  q.addEventListener('compositionstart',()=>composing=true)
  q.addEventListener('compositionend',()=>{composing=false;if(document.activeElement===q)render()})
  q.oninput=()=>{if(!composing)render()}
  q.onkeydown=e=>{
   if(composing||e.isComposing||e.keyCode===229){e.stopPropagation();return}
   if(e.key==='ArrowUp'||e.key==='ArrowDown'){
    e.preventDefault();choose(active+(e.key==='ArrowUp'?-1:1))
   }else if((e.key==='PageUp'||e.key==='PageDown')&&rows.length){
    e.preventDefault()
    const step=Math.max(1,Math.floor(box.firstElementChild.clientHeight/rowHeight))
    choose(Math.max(0,Math.min(rows.length-1,active+(e.key==='PageUp'?-step:step))))
   }else if(e.key==='Enter'){
    e.preventDefault()
    if(!e.repeat)run(rows[active],e.shiftKey||e.ctrlKey||e.metaKey)
   }else if(e.key==='Escape'){
    e.preventDefault();q.value='';q.blur()
   }
  }
  box.onmousedown=e=>e.preventDefault()
  box.onclick=e=>{
   e.stopPropagation()
   const el=e.target.closest('[data-index]')
   if(el)run(rows[+el.dataset.index],e.shiftKey||e.ctrlKey||e.metaKey)
  }
  box.onpointermove=e=>{
   const el=e.target.closest('[data-index]')
   if(el&&(e.movementX||e.movementY)&&active!==+el.dataset.index)choose(+el.dataset.index,false)
  }
 }
 function shortcut(e){
  if(e.target!==q&&(e.target.matches('input,textarea,select')||e.target.isContentEditable))return false
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
   e.preventDefault();focus(e.shiftKey?'>':undefined);return true
  }
  if(e.target===q||e.altKey||e.metaKey||e.ctrlKey)return false
  if(e.key==='/'||Object.hasOwn(scopes,e.key)){
   e.preventDefault();focus(e.key==='/'?undefined:e.key);return true
  }
  return false
 }
 return {bind,close,shortcut}
})()
