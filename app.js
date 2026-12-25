const $=q=>document.querySelector(q), D=$('dialog')
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const icon=n=>'<img alt="" src="icons/'+n+'.svg">'
const btn=(a,t,i='',c='')=>'<button type="button" class="'+c+'" data-a="'+a+'">'+(i?icon(i):'')+t+'</button>'
const row=s=>'<div class="row">'+s+'</div>',gap='<div class="fill"></div>'
const labels={count:'下班倒计时',focus:'专注',tasks:'今日待办',note:'便签',day:'日历'}
const glyph={count:'clock-3',focus:'timer',tasks:'list-checks',note:'notebook-pen',day:'calendar'}
const brands='GitHub 哔哩哔哩 YouTube Figma Notion Pinterest Vercel StackOverflow Steam Twitch Dribbble'.split(' ')
function desk(name,ids=[]){return {name,links:ids.map(i=>{let b=brands[i],host=i===1?'bilibili':b.toLowerCase();return {name:b,url:'https://'+(i===8?'store.steampowered':host)+'.'+(i===4?'so':'com'),logo:host}}),tiles:['count','focus','tasks','note'],tasks:[],note:'',end:'19:00',left:1500}}
s||={pages:[desk('主页',[0,1,2,3,4,5]),desk('开发',[0,6,7,4]),desk('娱乐',[1,2,8])],page:0,shade:14,engine:'Bing'}
let p,edit=false,toastTimer
function msg(t,undo){
 const el=$('output')
 clearTimeout(toastTimer)
 el.hidden=false
 el.textContent=t
 if(undo){
  const button=document.createElement('button')
  button.type='button'
  button.textContent='撤销删除'
  button.onclick=()=>{el.hidden=true;undo()}
  el.append(button)
 }
 toastTimer=setTimeout(()=>el.hidden=true,undo?6500:2200)
}
// Only layout changes are staged. Notes, tasks and timers still save immediately.
let layouts=[],cursor=0
function snapshot(){
 return JSON.stringify(s.pages.map(({links,tiles,widths={}})=>({links,tiles,widths})))
}
function applyLayouts(raw){
 JSON.parse(raw).forEach((layout,i)=>Object.assign(s.pages[i],layout))
}
function remember(){
 const next=snapshot()
 if(next===layouts[cursor])return
 layouts.splice(++cursor,Infinity,next)
 if(layouts.length>51){layouts.splice(1,1);cursor--}
}
function rewind(index){
 if(!layouts[index])return
 cursor=index
 applyLayouts(layouts[index])
 draw(false)
}
function editBar(){
 const step=(action,title,disabled)=>'<button type="button" data-a="'+action+'" '+(disabled?'disabled':'')+'>'+title+'</button>'
 return '<div class="editbar glass">'+step('undo','撤销',cursor===0)+step('redo','重做',cursor===layouts.length-1)+btn('folder','文件夹','folder')+btn('widgets','组件','grid-2x2')+btn('cancel','取消')+btn('edit','完成','check','sel')+'</div>'
}
const shared=createSync()
const save=shared.save
const drafts=new WeakMap()
function saveDraft(){
 if(p && $('#task'))drafts.set(p,$('#task').value)
}
function bindTiles(){
 const note=$('#note'),task=$('#task')
 if(note)note.oninput=()=>{p.note=note.value;shared.noteChanged()}
 if(task){
  task.value=drafts.get(p)||''
  task.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)addTask()}
 }
}
function switchMode(dash){
 if(edit){s.dash=dash;draw();return}
 if(!!s.dash===dash)return
 saveDraft()
 const finish=captureLayout(true)
 s.dash=dash
 document.body.classList.toggle('dash',dash)
 for(const b of $('nav').children)b.classList.toggle('sel',b.dataset.a===(dash?'dash':'min'))
 launchpad.close()
 if(dash){
  $('#links').insertAdjacentHTML('beforebegin',tileGrid())
  bindTiles()
  tick()
 }else{$('#tiles')?.remove();scheduleClock()}
 finish?.()
 save()
}
function tileGrid(){return '<div id="tiles">'+p.tiles.map((k,i)=>tile(k,i)).join('')+'</div>'}
function desktopContent(includeTiles=s.dash){
 return (includeTiles?tileGrid():'')+
 '<div id="links">'+p.links.map((l,i)=>'<button draggable="'+edit+'" data-list="links" data-i="'+i+'" data-a="link:'+i+'">'+mark(l)+'<span>'+esc(l.name)+'</span></button>').join('')+btn('new','<span>添加</span>','plus')+'</div>'
}

// Keep the two most recently visited shortcut rows, including decoded icons.
// A full draw (editing, restore, storage updates) invalidates both.
const recentRows=new Map()
function switchDesktop(index){
 if(D.open)D.close()
 if(index===s.page||!s.pages[index])return
 saveDraft()
 const previous=p,next=s.pages[index]
 const reuse=s.dash&&previous.tiles.length===next.tiles.length&&previous.tiles.every((k,i)=>
  next.tiles[i]===k&&previous.widths?.[k]===next.widths?.[k])
 const finish=desktopTransition(Math.sign(index-s.page),reuse)
 s.page=index
 p=s.pages[index]
 const title=$('header>button')
 if(title.childNodes[1]?.nodeType===Node.TEXT_NODE)title.childNodes[1].data=p.name
 else title.innerHTML=icon('flower-2')+esc(p.name)+icon('chevron-down')
 for(const button of document.querySelectorAll('footer [data-a^="page:"]')){
  const current=button.dataset.a==='page:'+index
  button.classList.toggle('sel',current)
  button.setAttribute('aria-pressed',String(current))
 }
 if(reuse){
  const note=$('#note'),tasks=$('#tiles .todo')
  if(note){note.value=p.note;note.scrollTop=0;note.style.removeProperty('height')}
  if(tasks){tasks.innerHTML=taskRows(p.tasks);tasks.scrollTop=0}
  if(p.end!==previous.end&&$('#count'))$('[data-a=end]').innerHTML=icon('pencil')+'下班时间 '+p.end
  if(!!p.until!==!!previous.until)syncFocus(false)
 }else $('#tiles')?.remove()
 const links=$('#links'),cached=recentRows.get(p)
 recentRows.delete(p)
 recentRows.set(previous,links)
 if(recentRows.size>2)recentRows.delete(recentRows.keys().next().value)
 if(cached){
  if(s.dash&&!reuse)links.insertAdjacentHTML('beforebegin',tileGrid())
  links.replaceWith(cached)
 }else links.outerHTML=desktopContent(s.dash&&!reuse)
 if(s.dash)bindTiles()
 wallpaper.sync()
 tick()
 finish?.()
 save()
}

function draw(persist=true){
 recentRows.clear()
 saveDraft()
 const transition = captureLayout()
 const enteringEdit=edit&&!$('.editbar')
 const query = $('#q')?.value || ''
 const resumeSearch=document.activeElement===$('#q')&&!D.open


 p=s.pages[s.page];if(edit)remember();if(persist)save()
 document.body.className=(s.dash?'dash ':'')+(edit?'edit':'')

 themes.sync()
 const nav=$('nav')
 if(!nav){
 $('header').innerHTML=btn('pages',esc(p.name)+icon('chevron-down'),'flower-2')+'<nav class="glass">'+btn('min','极简','',s.dash?'':'sel')+btn('dash','组件','',s.dash?'sel':'')+'</nav>'+row(btn('edit',edit?'完成':'编辑',edit?'check':'pencil',edit?'sel':'')+btn('settings','设置','settings-2'))
 }else{
  $('header>button').innerHTML=icon('flower-2')+esc(p.name)+icon('chevron-down')
  for(const b of nav.children)b.classList.toggle('sel',b.dataset.a===(s.dash?'dash':'min'))
  const toggle=$('[data-a=edit]')
  toggle.classList.toggle('sel',edit)
  toggle.innerHTML=edit?icon('check')+'完成':icon('pencil')+'编辑'
 }
 $('main').innerHTML='<div><div id="clock"></div><div class="date"></div></div><div id="search"><div id="bar">'+icon('search')+'<input id="q" placeholder="搜索网站、桌面或命令" maxlength="1024" aria-label="全局搜索" role="combobox" aria-autocomplete="list" aria-controls="choices" aria-expanded="false" autocomplete="off"><kbd class="focusKey">/</kbd>'+btn('engine',s.engine+icon('chevron-down'))+'</div><div id="results"></div></div>'+
 desktopContent()+
 (edit?'<small class="moveHint">拖动排序 · 停在图标中央合并 · 拖到底部桌面移动</small>'+editBar():'')
 if(enteringEdit)$('.editbar').classList.add('enter')
 $('footer').innerHTML=row(btn('wall','壁纸','image')+btn('video','','pause'))+row(s.pages.map((v,i)=>btn('page:'+i,esc(v.name),'',i===s.page?'sel':'')).join('')+btn('addpage','','plus'))+btn('widgets','组件库','grid-2x2')
 wallpaper.sync()
 launchpad.bind()
 if(s.dash)bindTiles()
 $('#q').value=query
 if(resumeSearch)$('#q').focus({preventScroll:true})
 tick()
 transition?.()
 shared.retry()
}
function tile(k,i,data=p){
 let body={count:'<strong id="count"></strong>'+btn('end','下班时间 '+data.end,'pencil'),focus:'<strong id="timer"></strong>'+row(btn('start',data.until?'暂停':'开始',data.until?'pause':'play')+btn('reset','重置','rotate-ccw')),note:'<textarea id="note" placeholder="随手记点什么…">'+esc(data.note)+'</textarea>',day:'<strong id="day"></strong><div id="weekday"></div>',tasks:'<div class="todo">'+taskRows(data.tasks)+'</div>'+row('<input id="task" placeholder="添加待办">'+'<button type="button" data-a="task" aria-label="添加待办">'+icon('plus')+'</button>')}
 const wide=data.widths?.[k]===2
 return '<article class="tile'+(wide?' wide':'')+'" data-component="'+k+'" draggable="'+edit+'" data-list="tiles" data-i="'+i+'">'+row(icon(glyph[k])+labels[k]+gap+(edit?btn('width:'+k,wide?'收窄':'加宽')+btn('widget:'+k,'','x'):'') )+body[k]+'</article>'
}
function taskRows(tasks){return tasks.map((v,j)=>row('<label><input type="checkbox" data-a="toggle:'+j+'" '+(v.done?'checked':'')+'> '+esc(v.t)+'</label>'+'<button type="button" data-a="remove:'+j+'" aria-label="删除待办 '+esc(v.t)+'" title="删除待办">'+icon('x')+'</button>')).join('')}
function removeTask(index){
 const owner=p
 const [removed]=owner.tasks.splice(index,1)
 if(!removed)return
 refreshTasks()
 const focusNext=()=>($('.todo [data-a="remove:'+index+'"]')||$('#task'))?.focus({preventScroll:true})
 focusNext()
 msg('已删除待办',()=>{
  if(!s.pages.includes(owner))return msg('桌面已更新，无法撤销')
  owner.tasks.splice(index,0,removed)
  if(owner===p&&$('.todo')){
   refreshTasks()
   $('.todo [data-a="toggle:'+index+'"]')?.focus()
  }else save()
 })
}
function refreshTasks(added=false){
 const list=$('#tiles .todo')
 const top=list.scrollTop
 list.innerHTML=taskRows(p.tasks)
 list.scrollTop=added?list.scrollHeight:top
 if(added&&!reduceMotion.matches)list.lastElementChild.animate(
  [{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
  {duration:180,easing:easeOut})
 save()
}
function addTask(){
 const input=$('#task'),t=input.value.trim()
 if(!t)return
 p.tasks.push({id:crypto.randomUUID(),t})
 input.value=''
 drafts.delete(p)
 refreshTasks(true)
 input.focus()
}
function syncFocus(persist=true){
 const button=$('#tiles [data-a=start]')
 if(button){
  button.innerHTML=p.until?icon('pause')+'暂停':icon('play')+'开始'
  $('#timer').textContent=time(p.left)
 }
 if(persist){save();scheduleClock()}
}
const pad=n=>('0'+n).slice(-2),time=n=>pad(Math.floor(n/60))+':'+pad(n%60)
const dateFormat=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'})
function tick(){
 let d=new Date(),date=dateFormat.format(d)
 renderClock(pad(d.getHours()),pad(d.getMinutes()))
 if($('.date').textContent!==date)$('.date').textContent=date
 if($('#day')){$('#day').textContent=d.getDate();$('#weekday').textContent=date}
 let left=Number(p.end.slice(0,2))*3600+Number(p.end.slice(3))*60-d.getHours()*3600-d.getMinutes()*60-d.getSeconds()
 if($('#count'))$('#count').textContent=left>0?pad(Math.floor(left/3600))+':'+time(left%3600):'下班啦'
 const now=Date.now(),finished=[]
 for(const page of s.pages){
  if(!page.until)continue
  if(page.until>now)continue
  page.until=0
  page.left=1500
  finished.push(page)
 }
 if(finished.length){
  if(finished.includes(p))syncFocus(false)
  save()
  const prefix=finished.length===1&&finished[0]===p?'':finished.map(x=>x.name).join('、')+' · '
  msg(prefix+'专注结束，休息一下吧')
 }
 const timer=$('#timer')
 const remaining=p.until?Math.ceil((p.until-now)/1000):p.left
 if(timer&&timer.textContent!==time(remaining))timer.textContent=time(remaining)
 scheduleClock()
}
const engines={Bing:'https://www.bing.com/search?q=',Google:'https://www.google.com/search?q=',百度:'https://www.baidu.com/s?wd=',GitHub:'https://github.com/search?q='}
function url(t){try{let u=new URL(/^https?:\/\//i.test(t)?t:'https://'+t);if(u.hostname.includes('.')||u.hostname==='localhost')return u.href}catch{}}
function panel(title,html,submit,folderSource=null){
 const replacing=D.open
 const oldBox=replacing&&submit&&!reduceMotion.matches?D.getBoundingClientRect():null
 const activeAction=replacing&&document.activeElement.dataset.a
 const start=preparePanelMotion(folderSource)
 D.innerHTML=row('<h2>'+title+'</h2>'+gap+btn('close','','x'))+(submit?'<form>'+html+'<button class="sel">保存</button></form>':'<section>'+html+'</section>')
 D.querySelector('h2').id='panelTitle'
 D.setAttribute('aria-labelledby','panelTitle')
 D.querySelector('[data-a=close]').setAttribute('aria-label','关闭')
 if(submit)D.querySelector('form').onsubmit=e=>{e.preventDefault();if(submit(Object.fromEntries(new FormData(e.target)))!==false){D.close();draw()}}
 D.showModal()
 if(submit){
  const input=D.querySelector('form input:not([type=hidden])')
  input?.focus({preventScroll:true})
  if(input?.type==='text')input.select()
 }else if(replacing){
  const previous=[...D.querySelectorAll('button')].find(b=>b.dataset.a===activeAction)
  ;(previous||D.querySelector('[data-a=close]')).focus({preventScroll:true})
 }
 if(oldBox){
  const next=D.getBoundingClientRect()
  const offset=Math.max(-32,Math.min(32,oldBox.top-next.top))
  D.animate([{transform:'translateY('+offset+'px) scale(.965)'},{transform:'none'}],
    {duration:245,easing:easeOut})
  D.querySelector('form').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],
    {duration:185,easing:easeOut})
 }
 return start
}
const field=(title,n,v='',type='text')=>'<label>'+title+'<input required name="'+n+'" type="'+type+'" value="'+esc(v)+'"></label>'
function widgets(){panel('组件库','<small>点击添加或隐藏，隐藏后仍保留数据</small>'+Object.keys(labels).map(k=>btn('widget:'+k,labels[k]+gap+(p.tiles.includes(k)?'已添加':'＋ 添加'),glyph[k],'line')).join(''))}
function action(a){
 let [k,n,m]=a.split(':'),l=p.links[n]
 if(edit&&['page','pages','addpage','settings'].includes(k))return msg('请先完成或取消桌面编辑')
 switch(k){
 case 'close':return D.close()
 case 'pages':return panel('我的桌面',s.pages.map((v,i)=>row(btn('page:'+i,esc(v.name),'','fill')+btn('rename:'+i,'','pencil'))).join('')+btn('addpage','新建桌面','plus'))
 case 'rename':case 'addpage':return panel('桌面设置',field('桌面名称','name',s.pages[n]?.name||''),d=>{if(n)s.pages[n].name=d.name;else s.page=s.pages.push({...desk(d.name),id:crypto.randomUUID()})-1})
 case 'page':return switchDesktop(+n)
 case 'min':case 'dash':return switchMode(k==='dash')
 case 'edit':
  edit=!edit
  layouts=edit?[snapshot()]:[]
  cursor=0
  break
 case 'undo':return rewind(cursor-1)
 case 'redo':return rewind(cursor+1)
 case 'cancel':
  applyLayouts(layouts[0])
  layouts=[];edit=false;break
 case 'width':
  if(!edit)return
  p.widths={...p.widths,[n]:p.widths?.[n]===2?1:2}
  break
 case 'new':return site()
 case 'folder':return site(undefined,true)
 case 'link':
  if(l.folder)return openGroup(+n)
  if(edit)return site(+n)
  return location.assign(l.url)
 case 'renameFolder':return site(+n,true)
 case 'inside':return site(undefined,false,+n)
 case 'child':return site(+m,false,+n)
 case 'open':return location.assign(l.folder[m].url)
 case 'engine':return panel('搜索引擎',Object.keys(engines).map(v=>btn('set:'+v,v,v===s.engine?'check':'')).join(''))
 case 'set':s.engine=n;D.close();draw();$('#q').focus();return
 case 'task':return addTask()
 case 'toggle':p.tasks[n].done=!p.tasks[n].done;return save()
 case 'remove':return removeTask(+n)
 case 'start':
  if(p.until){p.left=Math.max(1,Math.ceil((p.until-Date.now())/1000));p.until=0}
  else p.until=Date.now()+p.left*1000
  return syncFocus()
 case 'reset':p.until=0;p.left=1500;return syncFocus()
 case 'end':return panel('下班倒计时',field('每天的下班时间','end',p.end,'time'),d=>p.end=d.end)
 case 'widgets':return widgets()
 case 'widget':s.dash=true;p.tiles=p.tiles.includes(n)?p.tiles.filter(v=>v!==n):p.tiles.concat(n);if(D.open){draw();return widgets()}break
 case 'settings':return panel('外观与设置',btn('wall','壁纸与明暗','image')+btn('theme','主题中心','flower-2')+btn('style','自定义 CSS','pencil')+btn('backup','导出桌面配置','arrow-up-right')+'<label>恢复配置<input id="restore" type="file" accept=".json"></label><small>配置包括桌面和便签，不含壁纸文件。按 / 搜索，Esc 退出，Alt + 0 禁用 CSS。</small>')
 case 'theme':case 'style':D.close();return themes.open(k==='style')
 case 'backup':{let b=document.createElement('a');b.href=URL.createObjectURL(new Blob([JSON.stringify(s)]));b.download='Sakura.json';b.click();return}
 case 'smoke':themes.toggle();break
 case 'wall':D.close();return wallpaper.open()
 case 'video':return wallpaper.toggle()
 }
 D.close();draw()
}
D.addEventListener('click',e=>{
 if(e.target!==D||!D.querySelector('.groupGrid'))return
 const r=D.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)D.close()
})
document.onclick=e=>{let b=e.target.closest('[data-a]');if(b)action(b.dataset.a);else if(!e.target.closest('#search'))launchpad.close()}
document.onkeydown=e=>{if(themes.visible()||wallpaper.visible()||e.defaultPrevented||e.isComposing||e.keyCode===229)return;if(e.altKey&&e.key==='0'){s.css='';themes.sync();save();msg('已禁用自定义样式')}
 if(D.open||launchpad.shortcut(e))return
 if(edit&&e.key==='Escape')return action('cancel')
 if(edit&&(e.ctrlKey||e.metaKey)&&!e.target.matches('input,textarea')&&['z','y'].includes(e.key.toLowerCase())){
  e.preventDefault()
  return action(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo')
 }
}
document.onchange=async e=>{
 let f=e.target.files?.[0];if(!f)return
 if(e.target.id==='restore')try{
 let v=JSON.parse(await f.text())
 function valid(l){if(l.picture&&!/^data:image\/(webp|png);base64,[a-z0-9+/=]+$/i.test(l.picture))return false;if(typeof l.name!=='string'||!l.name||l.logo&&!/^[a-z]+$/.test(l.logo))return false;return l.folder?l.folder.every(x=>!x.folder&&valid(x)):url(l.url)===l.url}
 if(!Object.keys(engines).includes(v.engine)||!Number.isInteger(v.page)||!v.pages[v.page]||!v.pages.every(x=>typeof x.name==='string'&&x.links.every(valid)&&x.tiles.every(k=>Object.keys(labels).includes(k))&&x.tasks.every(t=>typeof t.t==='string')&&typeof x.note==='string'&&typeof x.end==='string'&&/^\d\d:\d\d$/.test(x.end)&&Number.isFinite(x.left)))throw Error()
 if(confirm('将覆盖当前配置，不导入 CSS。继续？')){v.css='';s=v;D.close();save(true);draw(false)}
 }catch{alert('配置文件无效')}
}
// Only an on-screen countdown needs a one-second heartbeat.
let clockTimer
function scheduleClock(){
 clearTimeout(clockTimer)
 if(document.hidden)return
 const now=Date.now()
 const unit=$('#count')?1000:60000
 let delay=unit-now%unit
 if($('#timer')&&p.until>now)delay=Math.min(delay,(p.until-now)%1000||1000)
 for(const page of s.pages)if(page.until>now)delay=Math.min(delay,page.until-now)
 clockTimer=setTimeout(tick,delay+10)
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)clearTimeout(clockTimer)
 else tick()
})
draw(false)
enterDesktop()
prepareGlass()
