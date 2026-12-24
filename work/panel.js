/* 仅在看板上改变现有节点的几何位置，视频和编批事件保持挂载。 */
const get=id=>document.getElementById(id), master=get('master'), gap=12
function el(tag,cls='',txt=''){
 const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n
}
function btn(text,fn,cls=''){
 const n=el('button',cls,text);n.type='button';n.onclick=fn;return n
}
const warning=el('div');warning.id='mb-warning';warning.hidden=true;warning.setAttribute('role','alert');document.body.append(warning)
const dlg=el('dialog','small-dialog mb-dialog');document.body.append(dlg)
function modal(title,desc){
 dlg.setAttribute('aria-label',title);dlg.replaceChildren(el('h2','',title),el('p','mb-desc',desc))
 if(!dlg.open)dlg.showModal()
}
function ask(title,desc,action,run){
 modal(title,desc)
 const foot=el('footer')
 foot.append(btn('取消',()=>dlg.close()),btn(action,()=>{dlg.close();run()},'primary mb-danger'))
 dlg.append(foot);foot.firstChild.focus()
}
const split=(dir,a,b,r=.5)=>a&&b?{dir,a,b,r}:a||b
const ids=t=>!t?[]:typeof t==='string'?[t]:[...ids(t.a),...ids(t.b)]
function change(t,id,rep){
 if(!t||typeof t==='string')return t===id?rep:t
 return split(t.dir,change(t.a,id,rep),change(t.b,id,rep),t.r)
}
function exchange(t,x,y){
 if(typeof t==='string')return t===x?y:t===y?x:t
 return split(t.dir,exchange(t.a,x,y),exchange(t.b,x,y),t.r)
}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const position=(n,x,y,w,h)=>Object.assign(n.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
function drag(e,move,finish,cancel){
 if(e.button!==0||!e.isPrimary)return
 e.preventDefault();e.stopPropagation()
 const h=e.currentTarget,id=e.pointerId
 h.setPointerCapture(id)
 const sel=document.body.style.userSelect;document.body.style.userSelect='none'
 function update(ev){if(ev.pointerId===id)move(ev.clientX-e.clientX,ev.clientY-e.clientY,ev)}
 function end(ev){
  if(ev.pointerId!==id)return
  h.removeEventListener('pointermove',update);h.removeEventListener('pointerup',end);h.removeEventListener('lostpointercapture',end)
  document.body.style.userSelect=sel
  if(ev.type==='pointerup')finish();else cancel()
 }
 h.addEventListener('pointermove',update);h.addEventListener('pointerup',end);h.addEventListener('lostpointercapture',end)
}
function divider(dir,title){
 const bar=el('div','mb-divider mb-'+dir)
 bar.setAttribute('role','separator');bar.tabIndex=0;bar.title=title;bar.setAttribute('aria-label',title)
 bar.setAttribute('aria-orientation',dir==='x'?'vertical':'horizontal')
 return bar
}
function board(root,base,initial){
 const storage='hcn-layout-v1:'+location.pathname+':'+root.id
 let state={tree:initial(),notes:[],limits:{},record:.56,mobile:{}}
 try{
  const d=JSON.parse(localStorage.getItem(storage))
  if(d&&d.notes&&ids(d.tree).every(k=>base.includes(k)||d.notes.some(n=>n.id===k)))state=d
 }catch{}
 const save=()=>{try{localStorage.setItem(storage,JSON.stringify(state));warning.hidden=true}catch{warning.hidden=false;warning.textContent='本机存储空间不足或不可用，布局和便签暂未保存，请先复制内容。'}}
 root.classList.add('mb-board')
 const panels=new Map(),bars=[],boxes=new Map(),corners=new Map()
 const ghost=el('div','mb-outline'),badge=el('span'),empty=el('div','mb-empty','当前没有板块，点击「管理布局」恢复内置板块，或添加新板块。')
 ghost.append(badge);ghost.hidden=true;empty.hidden=true
 function title(id){return panels.get(id).querySelector('h2').textContent}
 function bind(id,node){
  panels.set(id,node);node.dataset.panel=id
  const head=node.querySelector('.m-head'),grip=el('span','mb-grab')
  grip.setAttribute('aria-hidden','true');head.prepend(grip);head.title='拖动标题栏换位，拖到边缘重新分栏'
  head.onpointerdown=e=>{
   if(e.target.closest('button,input,select,a')||e.button!==0)return
   let dest,side
   function clear(){ghost.hidden=true;node.classList.remove('mb-source')}
   drag(e,(dx,dy,ev)=>{
    if(Math.hypot(dx,dy)<6)return
    node.classList.add('mb-source');dest=null;ghost.hidden=true
    const rect=root.getBoundingClientRect(),x=ev.clientX-rect.left+root.scrollLeft,y=ev.clientY-rect.top+root.scrollTop
    for(const [key,b] of boxes){
     if(key===id||x<b.x||x>b.x+b.w||y<b.y||y>b.y+b.h)continue
     const u=(x-b.x)/b.w,v=(y-b.y)/b.h
     dest=key
     const margin=Math.min(.22,u,1-u,v,1-v)
     side=narrow||margin===.22?'swap':margin===u?'left':margin===1-u?'right':margin===v?'top':'bottom'
     const w=side==='left'||side==='right'?b.w/2:b.w,h=side==='top'||side==='bottom'?b.h/2:b.h
     position(ghost,b.x+(side==='right'?w:0),b.y+(side==='bottom'?h:0),w,h)
     badge.textContent={swap:'交换位置',left:'放到左侧',right:'放到右侧',top:'放到上方',bottom:'放到下方'}[side]
     ghost.hidden=false;break
    }
   },()=>{
    clear();if(!dest)return
    if(side==='swap')state.tree=exchange(state.tree,id,dest)
    else{
     const dir=['left','right'].includes(side)?'x':'y',first=['left','top'].includes(side)
     state.tree=change(change(state.tree,id,null),dest,split(dir,first?id:dest,first?dest:id))
    }
    delete state.limits[id];delete state.limits[dest];save();layout()
   },clear)
  }
  const corner=el('div','mb-corner');corner.title='拖动单独缩放，双击填满分区'
  corner.ondblclick=()=>{delete state.limits[id];delete state.mobile[id];save();layout()}
  corner.onpointerdown=e=>{
   const b=boxes.get(id),old={...state.limits[id]},prev=state.mobile[id],w=node.offsetWidth,h=node.offsetHeight
   drag(e,(dx,dy)=>{
    if(narrow)state.mobile[id]=clamp(h+dy,195,1600)
    else state.limits[id]={w:clamp(w+dx,Math.min(285,b.w),b.w)/b.w,h:clamp(h+dy,176,b.h)/b.h}
    layout()
   },save,()=>{state.limits[id]=old;state.mobile[id]=prev;layout()})
  }
  root.append(corner);corners.set(id,corner)
 }
 function edit(item){
  modal(item?'修改板块名称':'添加板块','自建板块可记录文字，内容保存在当前浏览器。')
  const form=el('form'),label=el('label','','板块名称'),input=el('input'),foot=el('footer'),yes=el('button','primary',item?'保存':'添加')
  input.value=item?item.title:'便签 '+(state.notes.length+1);input.maxLength=40;input.required=true
  label.append(input);foot.append(btn('取消',()=>dlg.close()),yes);form.append(label,foot);dlg.append(form)
  input.focus();input.select()
  form.onsubmit=e=>{
   e.preventDefault()
   if(!input.value.trim()){input.focus();return}
   dlg.close()
   if(item){item.title=input.value.trim();panels.get(item.id).querySelector('h2').textContent=item.title;save();layout()}
   else{
    const obj={id:'n'+Date.now(),title:input.value.trim(),text:''};state.notes.push(obj);makeNote(obj);insert(obj.id)
    panels.get(obj.id).querySelector('textarea').focus({preventScroll:true})
   }
  }
 }
 function remove(id){
  ask('删除板块','将删除「'+title(id)+'」及其中的文字。其他板块和作业不受影响。','确认删除',()=>{
   state.tree=change(state.tree,id,null);state.notes=state.notes.filter(n=>n.id!==id)
   panels.get(id).remove();panels.delete(id);corners.get(id).remove();corners.delete(id);delete state.limits[id];delete state.mobile[id];save();layout()
  })
 }
 function makeNote(item){
  const n=el('section','m-panel'),head=el('div','m-head'),t=el('textarea','mb-note')
  head.append(el('h2','',item.title),btn('改名',()=>edit(item)),btn('删除',()=>remove(item.id),'mb-delete'))
  t.value=item.text;t.placeholder='在这里输入内容，自动保存到本机…';t.setAttribute('aria-label','自定义板块内容')
  t.oninput=()=>{item.text=t.value;save()}
  n.append(head,t);root.append(n);bind(item.id,n)
 }
 function insert(id){
  const [target,b]=[...boxes].sort((a,b)=>b[1].h*b[1].w-a[1].h*a[1].w)[0]||[]
  if(!target)state.tree=id
  else state.tree=change(state.tree,target,split(b.w>=615&&b.w>b.h*1.18?'x':'y',target,id))
  save();layout();panels.get(id).scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function manage(){
  modal('管理布局','拖标题栏至另一块中间可交换位置，拖到边缘可重新分栏。拖分隔线调整相邻区域，拖右下角可单独缩小，双击角标填满。')
  for(const id of panels.keys()){
   const row=el('div','mb-line');row.append(el('span','',title(id)))
   if(base.includes(id)){
    const visible=ids(state.tree).includes(id)
    row.append(btn(visible?'隐藏':'恢复',()=>{
     if(visible){
      state.tree=change(state.tree,id,null)
      panels.get(id).querySelectorAll('video').forEach(v=>v.pause())
      save();layout()
     }else insert(id)
     manage()
    }))
   }else row.append(btn('改名',()=>edit(state.notes.find(n=>n.id===id))),btn('删除',()=>remove(id),'mb-delete'))
   dlg.append(row)
  }
  const foot=el('footer')
  foot.append(btn('恢复默认布局',()=>{
   dlg.close();state.tree=initial();state.limits={};state.mobile={};state.record=.56;layout()
   for(const item of state.notes)insert(item.id)
   save();root.scrollTo(0,0);layout()
  },'mb-reset'),btn('完成',()=>dlg.close(),'primary'))
  dlg.append(foot);foot.lastChild.focus()
 }
 const original=[...root.children]
 base.forEach((id,i)=>bind(id,original[i]))
 state.notes.forEach(makeNote);root.append(ghost,empty)
 let narrow=false,rec
 if(root.id==='feedback'){
  rec=divider('y','拖动调整书写架构和点评记录的高度');rec.classList.add('mb-record')
  get('feedback-notes').before(rec)
  rec.onpointerdown=e=>{
   const old=state.record,h=get('feedback-tree').offsetHeight+get('feedback-notes').offsetHeight
   drag(e,(_,dy)=>{state.record=clamp(old+dy/h,.15,.85);layout()},save,()=>{state.record=old;layout()})
  }
  rec.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown'].includes(e.key))return
   e.preventDefault();state.record=clamp(state.record+(e.key==='ArrowDown'?.05:-.05),.15,.85);save();layout()
  }
 }
 function line(i,t,x,y,w,h,total,mn,mx){
  let bar=bars[i]
  if(!bar){bar=divider(t.dir,'拖动调整相邻板块大小，双击均分');bars.push(bar);root.append(bar)}
  bar.hidden=false;bar.className='mb-divider mb-'+t.dir+(bar.classList.contains('mb-moving')?' mb-moving':'')
  const horizontal=t.dir==='x'
  bar.setAttribute('aria-orientation',horizontal?'vertical':'horizontal')
  bar.setAttribute('aria-valuenow',Math.round(t.r*100))
  position(bar,x,y,w,h)
  const resize=r=>{
   t.r=clamp(r,mn/total,mx/total);ids(t).forEach(id=>delete state.limits[id]);layout()
  }
  bar.onpointerdown=e=>{
   if(e.button!==0)return
   const old=t.r,start=clamp(old*total,mn,mx)
   bar.classList.add('mb-moving')
   drag(e,(dx,dy)=>resize((start+(horizontal?dx:dy))/total),()=>{bar.classList.remove('mb-moving');save()},()=>{bar.classList.remove('mb-moving');resize(old)})
  }
  bar.ondblclick=()=>{resize(.5);save()}
  bar.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
   e.preventDefault();resize(t.r+(['ArrowLeft','ArrowUp'].includes(e.key)?-16:16)/total);save()
  }
 }
 function min(t,d){
  if(typeof t==='string')return d==='x'?294:190
  const a=min(t.a,d),b=min(t.b,d)
  return t.dir===d?a+b+gap:Math.max(a,b)
 }
 function layout(){
  if(!root.clientWidth)return
  narrow=root.clientWidth<665
  const keys=ids(state.tree);boxes.clear();empty.hidden=!!keys.length
  for(const [id,n] of panels){n.hidden=corners.get(id).hidden=!keys.includes(id)}
  let index=0
  function place(t,x,y,w,h){
   if(typeof t==='string'){
    const n=panels.get(t),limit=narrow?{}:state.limits[t]||{}
    boxes.set(t,{x,y,w,h})
    const width=Math.min(w,Math.max(285,Math.round(w*(limit.w||1)))),height=Math.min(h,Math.max(176,Math.round(h*(limit.h||1))))
    position(n,x,y,width,height);n.classList.toggle('mb-small',width<385)
    position(corners.get(t),x+width-20,y+height-19,17,17)
    return
   }
   const across=t.dir==='x',total=(across?w:h)-gap,low=min(t.a,t.dir),high=total-min(t.b,t.dir),p=clamp(Math.round(total*t.r),low,high)
   if(across){
    line(index++,t,x+p,y,gap,h,total,low,high)
    place(t.a,x,y,p,h);place(t.b,x+p+gap,y,total-p,h)
   }else{
    line(index++,t,x,y+p,w,gap,total,low,high)
    place(t.a,x,y,w,p);place(t.b,x,y+p+gap,w,total-p)
   }
  }
  if(narrow){
   let y=0
   for(const k of keys){let h=state.mobile[k]||Math.max(340,root.clientHeight*.69);place(k,0,y,root.clientWidth,h);y+=h+gap}
  }else if(state.tree)place(state.tree,0,0,Math.max(root.clientWidth,min(state.tree,'x')),Math.max(root.clientHeight,min(state.tree,'y')))
  for(let j=index;j<bars.length;j++)bars[j].hidden=true
  if(rec){
   get('feedback-tree').style.flex=state.record+' 1 0px'
   get('feedback-notes').style.flex=(1-state.record)+' 1 0px'
   rec.setAttribute('aria-valuenow',Math.round(state.record*100))
  }
 }
 new ResizeObserver(layout).observe(root)
 return {manage,add:()=>edit(),layout}
}
const feedback=board(get('feedback'),['video','work','doc','rules'],()=>split('x',split('y','video','work',.6),split('y','rules','doc',.6)))
const studioBoard=board(get('studio'),['clips','map','raw'],()=>split('x','clips',split('x','map','raw',.365),.29))
const current=()=>get('feedback').hidden?studioBoard:feedback
const tools=el('div','mb-actions')
tools.append(el('span','mb-tip','拖动标题栏换位，拖分隔线调大小'),btn('＋ 添加板块',()=>current().add(),'m-button mb-add'),btn('管理布局',()=>current().manage(),'m-button'))
master.querySelector('.master-bar').append(tools)
new MutationObserver(()=>current().layout()).observe(get('feedback'),{attributes:true,attributeFilter:['hidden']})

