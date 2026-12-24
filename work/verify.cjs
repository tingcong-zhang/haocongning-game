const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url')
const file='outputs/haocongning-game.html'
const orig=fs.readFileSync('base/dist/base.html','utf8'),newfile=fs.readFileSync(file,'utf8')
for(const id of ['case-data','outline-data']){const a='<script id="'+id+'"'; const part=s=>s.slice(s.indexOf(a),s.indexOf('</script>',s.indexOf(a)));assert.equal(part(orig)===part(newfile),true)}
fs.writeFileSync('work/sample.mp4',Buffer.from(JSON.parse(orig.match(/<script id="case-data"[^>]*>(.*?)<\/script>/s)[1]).media[0].video,'base64'))
;(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true})
let errors=[]
try{
const p=await browser.newPage({viewport:{width:1386,height:834},acceptDownloads:true})
p.on('pageerror',e=>errors.push(e.message))
p.on('dialog',d=>{if(d.type()==='alert')errors.push(d.message());d.accept()})
p.setDefaultTimeout(3000)
const click=s=>p.locator(s).first().click(),box=s=>p.locator(s).first().boundingBox(),shot=async name=>p.screenshot({path:'work/test'+name+'.png'})
const drag=async(s,x,y,tx=.5,ty=.5)=>{
 const b=await box(s),a=b.x+b.width*tx,c=b.y+b.height*ty
 await p.mouse.move(a,c);await p.mouse.down();await p.mouse.move(a+x,c+y,{steps:10});await p.mouse.up()
}
const download=async(s,name)=>{
 const d=p.waitForEvent('download');await click(s);const f=await d;await f.saveAs('work/'+name);assert(fs.statSync('work/'+name).size>500)
}
const open=async s=>click('#tabs [data-go="'+s+'"]')
const home=()=>click('.bar h1')
const panel=k=>'#feedback [data-panel="'+k+'"]'
const upload=async(s,f)=>{const choose=p.waitForEvent('filechooser');await click(s);await (await choose).setFiles(f)}
const text='本地测试，固定镜头。'
await p.goto(pathToFileURL(file).href)
await shot('home')
await click('#tc-admin');assert(await p.isVisible('#access-dialog'))
await click('#admin-form .primary');assert(await p.locator('body.admin').count())
await click('#tc-admin');assert.equal(await p.locator('body.admin').count(),0)
await click('#trail-home .route [data-open="outline"]')
assert((await p.innerText('#lesson')).length>40)
await home();await click('#trail-home .history button:nth-child(2)');await p.waitForFunction(()=>document.querySelector('#movie').duration>25)
await click('#play');await p.waitForFunction(()=>document.querySelector('#movie').currentTime>.1)
await click('#play');await click('#choose button:first-child');await p.waitForFunction(()=>document.querySelector('#movie').duration<16)
console.log('data intact, admin dialog, rules, case switching, playback OK')
await open('arena')
await p.locator('#workbook textarea').first().fill(text)
await download('#export-word','demo.docx');await download('#report','report.docx')
await click('#reset-work');await p.setInputFiles('#word-input','work/demo.docx')
await p.waitForFunction(t=>document.querySelector('#workbook textarea').value.includes(t),text)
await p.setInputFiles('#video-input','work/sample.mp4')
await p.waitForFunction(()=>document.querySelector('#practice-video').duration>12)
await open('master')
assert((await p.innerText('#a-copy')).includes(text))
await click('#mv-pip');assert(await p.isVisible('#pip video'));await click('#pip-close')
await upload('#import-b','work/demo.docx');await p.locator('#b-copy').getByText(text,{exact:false}).first().waitFor()
const mark=await box('#a-copy .hw-text')
await p.mouse.move(mark.x+2,mark.y+14);await p.mouse.down();await p.mouse.move(mark.x+60,mark.y+14,{steps:10});await p.mouse.up()
await click('#custom-review');await p.fill('#review-dialog textarea','测试批注');await click('#review-dialog .primary')
await download('#hw-export','annotated.docx')
await upload('#import-b','work/annotated.docx');await p.locator('#feedback-notes').getByText('测试批注',{exact:false}).first().waitFor()
console.log('Word roundtrip, report, video, PiP, homework sync, B doc, comments export OK')
let b=await box(panel('video'))
await drag('#feedback>.mb-x',100,0);let b2=await box(panel('video'));assert(b2.width-b.width>93)
await drag('#feedback>.mb-y',0,-45);let b3=await box(panel('video'));assert(b2.height-b3.height>41)
await drag('#feedback>.mb-corner',-53,-35)
let b4=await box(panel('video'));assert(b3.width-b4.width>48)
await p.locator('#feedback>.mb-corner').first().dblclick()
let source=await box(panel('video')+' .mb-grab'),dest=await box(panel('doc'))
await drag(panel('video')+' .mb-grab',dest.x+dest.width/2-source.x,dest.y+dest.height/2-source.y)
assert((await box(panel('video'))).x>500)
assert(await p.isVisible('#mv-dock video'))
await click('.mb-add');await p.fill('.mb-dialog input','自定义测试');await click('.mb-dialog .primary');await p.fill('.mb-note','笔记样本')
await shot('move')
console.log('column,row,corner,swap,new panel OK')
await home();assert((await p.innerText('#trail-home .progress b')).includes('1 / 5'))
await p.reload();await click('#trail-home nav [data-open="master"]');assert.equal(await p.inputValue('.mb-note'),'笔记样本')
assert((await box(panel('video'))).x>500)
await click('#feedback .mb-delete');await click('.mb-danger');assert.equal(await p.locator('.mb-note').count(),0)
await click('.mb-actions button:last-child');await click('.mb-line button');assert(!await p.isVisible(panel('video')));await click('.mb-line button');assert(await p.isVisible(panel('video')))
await click('.mb-reset')
assert(Math.abs((await box(panel('video'))).width-b.width)<3)
await click('#analysis-tab')
await drag('#studio>.mb-x',45,0)
await upload('#studio [data-pick-doc]','work/demo.docx')
await p.locator('#studio .study-raw').getByText(text,{exact:false}).first().waitFor()
await click('.mb-add');await click('.mb-dialog .primary');await p.fill('#studio .mb-note','案例便签')
await click('#feedback-tab');assert(!await p.isVisible('.mb-note'))
console.log('progress, save, delete, hide, restore, reset, studio import and independence OK')
await open('arena');assert.equal(await p.locator('#arena #practice-video').count(),1);await p.setInputFiles('#video-input','work/sample.mp4');await p.locator('#arena #practice-video').waitFor()
await home()
for(const w of [390,768,1024,1366,1920]){
 await p.setViewportSize({width:w,height:850})
 const stats=[]
 for(const mode of ['home','master','studio','arena','read','outline']){
  if(mode==='master')await click('#trail-home nav [data-open="master"]')
  else if(mode==='studio')await click('#analysis-tab')
  else if(mode!=='home')await open(mode)
  stats.push(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth))
  if(w===390||w===1024)await shot(mode+w)
 }
 console.log(w,'overflow',stats.join(','))
 await home()
}
assert.deepEqual(errors,[])
}finally{console.log(errors);await browser.close()}
})()


