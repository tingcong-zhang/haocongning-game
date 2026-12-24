const fs=require('fs'),read=f=>fs.readFileSync('work/'+f,'utf8')
let source=fs.readFileSync('base/dist/base.html','utf8')
const code=read('panel.js'),style=read('panel.css')+read('skin.css')
fs.mkdirSync('outputs',{recursive:true})
source=source.replace("let mode = 'outline';","let mode = 'home';").replace("if (mode === 'read' || mode === 'master') return;","if (mode === 'home' || mode === 'read' || mode === 'master') return;")
source=source.replace('<title>豪聪宁小游戏 1.0</title>','<title>豪聪宁小游戏 2.0 · 山径版</title>').replace('class="version">1.0<','class="version">2.0<').replace("a.download = '豪聪宁小游戏-1.0-'","a.download = '豪聪宁小游戏-2.0-'")
source=source.replace('function setCols(c1, c2) {',`function setCols(c1, c2) {
    const width=arena.clientWidth
    if(width>=660){
      const collapsed=arena.classList.contains('side-collapsed')
      if(innerWidth>=940){
        const total=width-24-300
        if(c1+c2>total){
          const ratio=total/(c1+c2)
          c1=collapsed?46:Math.max(180,Math.min(total-220,c1*ratio))
          c2=total-c1
        }
      }else c1=collapsed?46:Math.min(c1,width-320)
    }`)
.replace('    placeSplits();\n  }\n  function syncSide()', '    setCols(parseFloat(arena.style.getPropertyValue("--c1")),parseFloat(arena.style.getPropertyValue("--c2")));\n  }\n  function syncSide()')
.replace('if (!arena.hidden) placeSplits();','if (!arena.hidden) initCols();')
const i=source.lastIndexOf('</style>'),j=source.lastIndexOf('</script>')
const extra='\n;(()=>{\n'+code+'\n})();\n'+require('./home.cjs')
if(i<0||j<i||extra.includes('</script>'))throw Error('insertion')
const out=source.slice(0,i)+'\n'+style+'\n'+source.slice(i,j)+'\n'+extra+'\n'+source.slice(j)
fs.writeFileSync('outputs/haocongning-game.html',out)
console.log(source.length,out.length)
