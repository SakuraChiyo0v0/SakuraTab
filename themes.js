const themes=(()=>{
 const panel=document.querySelector('#themes')
 const get=selector=>panel.querySelector(selector)
 const presets=[
  ['静谧湖光','Quiet','#ffffff',10,21,26,25,335,'Manrope'],
  ['液态琉璃','Liquid','#a3deff',18,4,32,68,390,'Manrope'],
  ['暗夜烟晶','Smoke','#081421',60,23,19,32,370,'Manrope'],
  ['樱花薄雾','Sakura','#fa9abc',22,30,31,48,345,'Manrope'],
  ['青瓷','Jade','#56dcc1',19,18,22,41,370,'Manrope'],
  ['暖砂','Sand','#edb985',24,26,15,18,400,'Georgia']
 ]
 const ranges=[
  ['opacity','玻璃浓度',0,85,'%'],['blur','背景模糊',0,36,'px'],
  ['refraction','液态折射',0,100,'%'],['radius','卡片圆角',6,42,'px'],['light','边缘高光',0,100,'%'],
  ['dispersion','边缘色散',0,100,'%'],['shine','跟随光泽',0,100,'%'],
  ['weight','数字字重',200,700,''],['size','时钟大小',70,125,'%'],
  ['icons','网站图标',20,44,'px']
 ]
 function preset(i){
  const [,,tint,opacity,blur,radius,light,weight,font]=presets[i]
  return {dispersion:i===1?48:0,shine:i===1?72:0,refraction:i===1?75:0,tint,opacity,blur,radius,light,weight,font,size:100,icons:29}
 }
 function valid(t){
  return t&&/^#[a-f0-9]{6}$/i.test(t.tint)&&['Manrope','Georgia','Arial'].includes(t.font)&&
   ranges.every(([k,,min,max])=>["refraction","dispersion","shine"].includes(k)&&t[k]===undefined||Number.isInteger(t[k])&&t[k]>=min&&t[k]<=max)
 }
 function clean(t){
  const out=preset(t.refraction?1:0)
  for(const k of Object.keys(out))out[k]=t[k]??out[k]
  return out
 }
 const saved=()=>valid(s.theme)?clean(s.theme):preset(s.smoke?2:0)
 let draft,frame,last='',conflict=false
 function paint(t){
  lens(t.refraction,t.dispersion,t.shine,t.radius)
  const split=get('#theme-dispersion')
  if(split){
   split.disabled=!t.refraction
   split.closest('label').title=t.refraction?'':'请先开启液态折射'
  }
  const style=document.body.style
  const hex=v=>Math.round(255*v/100).toString(16).padStart(2,'0')
  const vars={'panel-tint':t.tint+hex(14+t.opacity*.42),'panel-blur':(14+t.blur*.55)+'px',
   'panel-fill':'#091220'+hex(62+t.opacity*.25),'shine':t.shine/100,glass:t.tint+hex(t.opacity),'glass-tint':t.tint,'glass-blur':t.blur+'px','widget-radius':t.radius+'px',
   'glass-edge':'#ffffff'+hex(t.light),'glint':'#ffffff'+hex(t.light*.42),
   'clock-font':t.font,'clock-weight':t.weight,'clock-scale':t.size/100,'icon-size':t.icons+'px'}
  for(const [name,value] of Object.entries(vars))style.setProperty('--'+name,value)
 }
 function validate(text){
  const raw=text.replace(/\/\*[\s\S]*?\*\//g,'').trim()
  if(!raw)return ''
  if(/@|url\s*\(|image-set\s*\(|\\/i.test(raw))return '请移除外部资源、转义字符和 @ 规则'
  const sheet=new CSSStyleSheet()
  let rest=raw
  while(rest){
   const match=rest.match(/^([^{}]+)\{([^{}]*)\}/)
   if(!match)return '请检查花括号，仅支持单层规则'
   const selector=match[1].trim()
   if(!/^main(?:$|[.#:\[\s])/.test(selector)||/[,~+]/.test(selector))return '请使用以 main 开头的单个选择器'
   try{
    const rule=sheet.cssRules[sheet.insertRule(match[0])]
    if(!rule.style.length&&match[2].trim())return '请检查 '+selector+' 的样式属性'
   }catch{return '无法解析 '+selector}
   rest=rest.slice(match[0].length).trim()
  }
  return ''
 }
 function sync(){
  if(panel.open)return
  const t=saved(),code=s.css||'',key=JSON.stringify([t,code])
  if(last===key)return
  paint(t)
  $('#custom').textContent=validate(code)?'':code
  last=key
 }
 function preview(){
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{if(panel.open)paint(draft)})
 }
 function update(){
  get('#tint').value=draft.tint
  get('#font').value=draft.font
  for(const [k,,,,unit] of ranges){
   get('#theme-'+k).value=draft[k]
   get('[data-value='+k+']').textContent=draft[k]+unit
  }
  for(const b of panel.querySelectorAll('[data-preset]')){
   const t=preset(+b.dataset.preset)
   b.setAttribute('aria-pressed',Object.keys(t).every(k=>draft[k]===t[k]))
  }
  preview()
 }
 const notice=text=>get('.themeNotice').textContent=text
 function cssPreview(){
  const code=get('#themeCode').value
  const error=validate(code)
  notice(error)
  if(!error)$('#custom').textContent=code
  return !error
 }
 function close(){
  cancelAnimationFrame(frame)
  panel.close()
  last='';sync()
 }
 function apply(){
  if(conflict)return notice('其他标签页已修改配置，请先导出主题，再刷新页面')
  if(!cssPreview())return
  s.theme={...draft};s.css=get('#themeCode').value
  save();close()
 }
 function exportTheme(){
  if(!cssPreview())return
  const data={format:'sakura-theme',version:1,visual:draft,css:get('#themeCode').value}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download='Sakura.theme.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 async function importTheme(file){
  if(!file)return
  const editor=get('#themeCode')
  try{
   if(file.size>160000)throw Error()
   const data=JSON.parse(await file.text())
   if(!panel.open||get('#themeCode')!==editor)return
   if(data.format!=='sakura-theme'||data.version!==1||!valid(data.visual)||typeof data.css!=='string'||data.css.length>32000||validate(data.css))throw Error()
   draft=clean(data.visual)
   editor.value=data.css
   update()
   $('#custom').textContent=''
   get('#details').open=!!data.css
   notice(data.css?'已载入样式源码，确认可信后点击试用 CSS 或应用':'已导入预览，应用后生效')
  }catch{notice('导入失败，请选择有效的 Sakura 主题 JSON 文件')}
 }
 function open(codeOnly=false){
  conflict=false
  draft=saved()
  panel.classList.remove('compact')
  panel.innerHTML='<div class="row"><h2>主题中心</h2>'+gap+'<button id="collapse">预览桌面</button><button id="exitTheme" aria-label="取消">'+icon('x')+'</button></div>'+
   '<div class="themeScroll"><div class="swatches">'+presets.map(([title,name,color],i)=>
   '<button data-preset="'+i+'" style="--sample:'+color+'"><span>'+title+'</span><small>'+name+'</small></button>').join('')+
   '</div><div class="row"><label class="row">玻璃染色<input type="color" id="tint"></label>'+gap+
   '<label class="row">时钟字体<select id="font"><option>Manrope</option><option>Georgia</option><option>Arial</option></select></label></div>'+
   ranges.map(([k,label,min,max])=>'<label class="adjust">'+label+'<input id="theme-'+k+'" data-key="'+k+'" type="range" min="'+min+'" max="'+max+'"><span data-value="'+k+'"></span></label>').join('')+
   '<details id="details"><summary>自定义 CSS</summary><small>限 main 内的样式。Alt + 0 可在桌面清空 CSS。</small>'+
   '<textarea spellcheck="false" maxlength="32000" id="themeCode" rows="6" placeholder="main #clock { color: var(--glass-tint); }"></textarea>'+
   '<div class="row"><button id="example">插入示例</button><button id="tryCss">试用 CSS</button><button id="clearCss">清空</button></div></details>'+
   '<div class="row"><button id="readTheme">导入主题</button><input type="file" hidden id="themeFile" accept=".json"><button id="writeTheme">导出主题</button>'+gap+'<button id="resetTheme">恢复默认</button></div></div>'+
   '<div class="themeNotice" role="status"></div><div class="row themeActions"><small>全局外观 · 保留壁纸和布局</small>'+gap+'<button id="discard">取消</button><button id="applyTheme" class="sel">应用</button></div>'
  panel.showModal()
  get('#themeCode').value=s.css||''
  update()
  get('#details').open=codeOnly
  if(codeOnly)get('#themeCode').focus()
  get('#themeFile').onchange=e=>{importTheme(e.target.files[0]);e.target.value=''}
  get('#themeCode').oninput=cssPreview
  get('#themeCode').onkeydown=e=>{
   if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const el=e.target;el.setRangeText('  ',el.selectionStart,el.selectionEnd,'end');cssPreview()}
  }
  for(const input of panel.querySelectorAll('[data-key]'))input.oninput=()=>{
   draft[input.dataset.key]=+input.value;update()
  }
  get('#tint').oninput=e=>{draft.tint=e.target.value;update()}
  get('#font').onchange=e=>{draft.font=e.target.value;update()}
 }
 panel.onclick=e=>{
  e.stopPropagation()
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.preset){draft=preset(+b.dataset.preset);update();return}
  const editor=get('#themeCode')
  switch(b.id){
   case 'collapse':b.textContent=panel.classList.toggle('compact')?'返回主题':'预览桌面';break
   case 'discard':case 'exitTheme':close();break
   case 'applyTheme':apply();break
   case 'readTheme':get('#themeFile').click();break
   case 'writeTheme':exportTheme();break
   case 'resetTheme':draft=preset(0);update();editor.value='';cssPreview();break
   case 'clearCss':editor.value='';cssPreview();break
   case 'example':editor.value+='\nmain #clock { color: #ffe1ec; }\nmain .date { letter-spacing: .28em; }';cssPreview();break
   case 'tryCss':cssPreview();break
  }
 }
 panel.oncancel=e=>{
  e.preventDefault()
  if(!panel.classList.contains('compact'))return close()
  const back=get('#collapse')
  back.click()
  back.focus({preventScroll:true})
 }
 panel.onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();apply()}
 }
 window.addEventListener('storage',e=>{
  if(!panel.open||e.key!==key)return
  const appearance=raw=>{
   const data=JSON.parse(raw)||{}
   return JSON.stringify([data.theme,data.css||'',!!data.smoke])
  }
  if(appearance(e.oldValue)!==appearance(e.newValue))conflict=true
 })
 function toggle(){
  const t=saved()
  s.theme={...t,...(t.opacity>=50?{tint:'#ffffff',opacity:10}:{tint:'#081421',opacity:60})}
 }
 return {open,sync,toggle,visible:()=>panel.open}
})()
