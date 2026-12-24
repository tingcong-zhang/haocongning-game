const fs=require('fs'),read=f=>fs.readFileSync('work/'+f,'utf8')
let css=(read('style.css').split('body.working')[0]+read('mobile.css')).replace(':root',':host').replace('body{',':host{')+
'.tools button{white-space:nowrap;font-size:14px;font-weight:600}.tools{gap:8px}.progress{cursor:default;display:flex;align-items:center}.brand{letter-spacing:0}.progress span{background:#dfebff;overflow:hidden}.progress span:before{content:"";display:block;width:var(--pct,0%);background:linear-gradient(90deg,#2359ef,#50adff);height:100%;border-radius:12px}.route small{text-align:center}.recent{padding-bottom:45px}.node em{display:none}.history{gap:5%}.lesson{cursor:pointer}.lesson b{font-size:15px}@media(max-width:1000px){nav{gap:15px}.brand{font-size:20px}.tools button{font-size:13px}}@media(max-width:480px){.lesson b{font-size:12px}.progress{font-size:12px}.progress b{font-size:14px}.progress span{width:50px}}'
let body=read('index.html').split('<body>')[1].split('<main id="work-screen"')[0]
.replace('@@icons',read('icons.svg')).replace('@@art',require('./art.cjs'))
.replace(/<div class="tools">.*?<\/div>/,'<div class="tools"><button id="tc-admin">进入创世神模式</button></div>')
.replace('~logo豪聪宁','~logo豪聪宁小游戏')
.replaceAll('大师看板','大师的看板')
.replaceAll('data-screen="home"','data-open="home"').replaceAll('data-screen="work"','data-open="arena"')
.replaceAll('data-info="rules"','data-open="outline"').replaceAll('data-info="library"','data-open="read"').replaceAll('data-info="review"','data-open="master"')
.replace('~mount 第 01 阶段 <i></i> 规范入门','~mount 视频标注训练')
.replace('继续训练','<span id="tc-go">开始闯关</span>')
.replace(/<button class="lesson".*?<\/button>/,'<button class="lesson" data-open="read"><b>浏览案例 ~chev</b><small>葵花宝典 · 逐段回放</small></button>')
.replace(/<button class="progress".*?<\/button>/,'<div class="progress">作业填写 <span></span><b></b></div>')
.replace(/<section class="wrap recent">[^]*?<\/section>/,'<section class="wrap recent"><h2>内置案例</h2><div class="history"></div></section>')
.replace(/~(\w+)/g,(_,id)=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>')
module.exports=`
;(()=>{
const shell=document.createElement('div');shell.id='trail-home';document.querySelector('header').after(shell)
const page=shell.attachShadow({mode:'open'})
page.innerHTML=${JSON.stringify('<style>'+css+'</style>'+body)}
const $h=s=>page.querySelector(s)
const logo=document.querySelector('.bar h1')
logo.prepend(document.createRange().createContextualFragment(${JSON.stringify('<svg viewBox="0 0 56 46" aria-hidden="true">'+read('icons.svg').match(/<symbol id="logo"[^>]*>(.*?)<\/symbol>/s)[1]+'</svg>')}))
logo.tabIndex=0;logo.title='返回首页';logo.setAttribute('role','button');logo.setAttribute('aria-label','豪聪宁小游戏，返回首页')
logo.onclick=()=>showMode('home')
logo.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();showMode('home')}}
$h('#tc-admin').onclick=()=>adminButton.click()
for(const b of page.querySelectorAll('[data-open]'))b.onclick=()=>{
 const target=b.dataset.open
 if(target==='home')return window.scrollTo(0,0)
 document.querySelector('#tabs [data-go="'+target+'"]').click()
}
cases.forEach((item,i)=>{
 const b=document.createElement('button')
 b.innerHTML='<img alt=""><span><b></b><small></small></span><svg class="icon" aria-hidden="true"><use href="#chev"/></svg>'
 b.querySelector('img').src=media[i].frames[0]
 b.querySelector('b').textContent=item.title
 b.querySelector('small').textContent=item.dur+' 秒 · '+item.names.length+' 个片段'
 b.onclick=()=>{
  showMode('read')
  const picker=document.querySelector('#case-shelf select')
  if(picker&&!picker.closest('[hidden]')){picker.value=String(i);picker.dispatchEvent(new Event('change'))}
  else document.querySelector('#choose [data-go="case:'+i+'"]').click()
 }
 $h('.history').append(b)
})
function refresh(){
 if(mode!=='home')return
 const sections=reviewUI.api.sections(),filled=sections.filter(s=>s.text.trim()).length
 $h('.progress b').textContent=filled+' / '+sections.length+' 节'
 $h('.progress span').style.setProperty('--pct',100*filled/Math.max(1,sections.length)+'%')
 $h('#tc-go').textContent=filled?'继续训练':'开始闯关'
 $h('#tc-admin').textContent=adminButton.textContent
}
new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-view']})
refresh()
})();
`

