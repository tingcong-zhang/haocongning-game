let seed=2879
const rand=()=>((seed=seed*16807%2147483647)/2147483647)
function ridge(pts,n=3,s=6){
 let path='M'+pts[0]
 function seg([x,y],[a,b],k,d){
 if(!k){path+=' '+a.toFixed(1)+','+b.toFixed(1);return}
 let mid=[(x+a)/2,(y+b)/2+(rand()-.5)*d];seg([x,y],mid,k-1,d*.65);seg(mid,[a,b],k-1,d*.65)
 }
 for(let i=1;i<pts.length;i++)seg(pts[i-1],pts[i],n,s)
 return path+' V570H'+pts[0][0]+'Z'
}
function forest(x0,x1,base,height,fill){
 let p='',dots=''
 for(let x=x0;x<x1;x+=2.3+rand()*4){
 let y=base(x)+rand()*7,h=(.12+rand()**2*.94)*height(x)
 p+=(p?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)
 dots+='<use href="#fir" transform="translate('+x.toFixed(1)+' '+y.toFixed(1)+') scale('+(h/100).toFixed(3)+')"/>'
 }
 return '<g fill="'+fill+'"><path d="'+p+'V570H'+x0+'Z"/>'+dots+'</g>'
}
function peak(x,y,z,opacity){
return `<g transform="translate(${x} ${y}) scale(${z})" opacity="${opacity}">
<path fill="url(#slope)" d="${ridge([[-445,310],[-348,249],[-324,250],[-301,221],[-279,218],[-221,159],[-192,163],[-139,116],[-118,90],[-94,83],[-65,60],[-54,58],[-36,31],[-20,24],[0,0],[19,9],[37,37],[61,50],[89,97],[120,120],[153,114],[179,143],[193,147],[242,202],[271,207],[328,253],[420,300]],3,9)}"/>
<path fill="url(#shade)" d="M0 0L19 9 37 37 61 50 89 97 120 120 153 114 179 143 193 147 242 202 271 207 328 253 420 300 420 560 170 468 -38 305 -89 273 -37 211 -64 213 -9 146 -29 151 4 97 -9 99 11 69Z"/>
<path fill="#4987ef" opacity=".7" d="M0 0L24 55 37 67 53 105 88 127 33 110 48 139 14 122 -12 153 3 98 13 69ZM66 165L130 209 87 156 150 180 132 157 153 114 181 153 192 151 227 194 201 184 236 225 158 190 195 233Z"/>
<path fill="#e5f8ff" d="M-191 163L-146 121 -120 90 -93 83 -64 59 -54 58 -36 31 -20 24 0 0 19 9 37 37 61 50 89 97 120 120 91 110 67 83 51 79 27 46 21 47 0 0 5 46 -7 40 -22 70 -52 87 -81 130 -71 98 -98 114 -132 167 -125 137 -185 200 -164 164 -191 176 -158 140Z"/>
<path fill="#fff" d="M0 0L-20 28 -33 33 -47 68 -54 62 -89 102 -73 71 -54 58 -36 31 -20 24ZM-67 76L-151 133 -119 91 -94 83 -66 60 -86 85ZM-35 77L-11 52 -28 87 -39 90 -75 148Z"/>
<path fill="#b4deff" d="M-35 45L-55 91 -86 126 -47 69ZM-31 133L-13 110 -27 139 -69 181ZM-92 141L-141 201 -197 240 -122 169ZM-199 164L-239 205 -252 203 -304 240 -278 218 -221 159Z"/>
<path fill="#94cafa" d="M0 0L19 9 37 37 61 50 89 97 51 60 36 51 22 29ZM6 40L24 63 35 96 22 75 20 87ZM113 127L153 114 180 144 144 128 122 147 128 130Z"/>
</g>`
}
module.exports=`<svg viewBox="0 0 1440 560" preserveAspectRatio="none" class="scenery" aria-hidden="true">
<defs>
<linearGradient id="slope" x2=".25" y2="1"><stop stop-color="#88c9ff"/><stop offset=".42" stop-color="#418bfc"/><stop offset=".85" stop-color="#245acc"/></linearGradient>
<linearGradient id="shade" x2=".38" y2=".75"><stop stop-color="#2864d4"/><stop offset=".64" stop-color="#1447ad"/><stop offset="1" stop-color="#11378d"/></linearGradient>
<linearGradient id="cloudlight"><stop stop-color="white" stop-opacity=".1"/><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".32"/></linearGradient>
<linearGradient id="mist"><stop stop-color="#f2f9ff"/><stop offset=".31" stop-color="#eff8ff" stop-opacity=".99"/><stop offset=".62" stop-color="#e2f5ff" stop-opacity="0"/></linearGradient>
<linearGradient id="lay" x2=".85" y2=".35"><stop stop-color="#ddf4ff"/><stop offset=".7" stop-color="#72b7ff"/><stop offset="1" stop-color="#3689f8"/></linearGradient>
<linearGradient id="silk" x2="1" y2=".1"><stop stop-color="#d5f019"/><stop offset=".3" stop-color="#f8ff69"/><stop offset=".7" stop-color="#c2df17"/><stop offset="1" stop-color="#eeff5d"/></linearGradient>
<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#fffde1"/><stop offset="1" stop-color="#fffee3" stop-opacity="0"/></linearGradient>
<path id="fir" d="M0 -100L-7 -68 -3 -70 -12 -48 -6 -51 -16 -25 -9 -29 -21 -2 -2 -6 -2 9 2 9 2 -6 20 -2 10 -28 16 -25 7 -51 12 -48 4 -70 7 -68Z"/>
<path id="cloud" d="M0 32Q68 28 95 24Q110 13 135 16Q176 -15 225 14Q247 10 257 21Q278 17 301 25L410 32Z"/>
</defs>
<circle cx="876" cy="247" r="105" fill="url(#sun)"/>
<g fill="#fff" opacity=".68"><use href="#cloud" transform="translate(486 191) scale(.8 .5)"/><use href="#cloud" transform="translate(1150 146) scale(1.3 1)"/><use href="#cloud" transform="translate(1030 220) scale(.94 .47)"/><use href="#cloud" x="550" y="262"/></g>
<path fill="#b0dbff" d="${ridge([[0,269],[460,300],[569,251],[611,277],[680,221],[718,245],[757,222],[865,286],[1162,252],[1295,191],[1315,204],[1420,144],[1440,150]],4,17)}"/>
<path fill="#8dc7ff" d="${ridge([[0,334],[600,342],[780,272],[837,284],[913,242],[1090,320],[1353,224],[1440,250]],4,23)}"/>
${peak(807,256,.68,.53)}
${peak(1322,235,.76,.66)}
${peak(1052,184,1,1)}
<g fill="url(#cloudlight)" opacity=".85"><use href="#cloud" transform="translate(1098 291) scale(1.11 .48)"/><use href="#cloud" transform="translate(582 324) scale(.85 .44)"/></g>
<path d="M1052 184l-5 -85" stroke="#152d6c" stroke-width="4" stroke-linecap="round"/>
<path fill="url(#silk)" d="M1047 103C1081 79 1101 124 1140 103L1121 127 1144 145C1105 167 1080 121 1050 146Z"/>
<path d="M1067 106L1069 129 1086 119Z" fill="#103579"/>
<g fill="none" stroke="#254988" stroke-width="2.5" stroke-linecap="round"><path d="M694 164q11 -1 17 8 3 -12 15 -15m16 -23q9 1 12 7 4 -9 13 -10m-3 51q6 0 10 6 2 -7 10 -9m407 8q10 -1 14 7 4 -9 13 -10"/></g>
<path fill="url(#lay)" d="M0 338Q191 231 458 375T956 345Q1000 345 1122 399L1470 560H0Z"/>
${forest(1140,1440,x=>402-(x-1140)*.39+Math.sin(x/48)*12,x=>12+(x-1140)*.12,'#1a57bc')}
${forest(230,879,x=>400+Math.cos(x/84)*33,x=>22,'#639ff4')}
<path fill="#357cec" d="M352 526C619 440 821 457 1022 320Q1071 290 1167 339T1440 422V560H352Z"/>
${forest(1100,1440,x=>473-(x-1100)*.42+Math.sin(x/35)*10,x=>27+(x-1100)*.14,'#113d9e')}
<path fill="#1f58cb" d="M485 560Q645 453 848 416T1144 413Q1276 479 1440 395V560Z"/>
<path fill="#dfff4d" d="M1053 186C1043 208 986 238 1016 249S1122 268 1041 297S918 323 943 345S1086 372 1008 409S733 482 817 546L736 546C712 463 954 423 996 399S969 373 940 355S902 331 1034 292S1009 267 1009 246S1040 209 1053 186"/>
<g fill="#fff" stroke="#1742ab" stroke-width="4"><circle cx="1040" cy="294" r="7"/><circle cx="994" cy="406" r="9"/></g>
${forest(1080,1440,x=>534-(x-1080)*.36+Math.sin(x/33)*11,x=>20+(x-1080)*.28,'#0a2a73')}
${forest(100,728,x=>487+Math.sin(x/85)*31,x=>27+Math.abs(x-615)*.06,'#3574df')}
<path fill="url(#mist)" d="M0 0H1440V560H0Z"/>
${forest(0,142,x=>447+x*.56,x=>65-x*.37,'#c1dffa')}
<path fill="#fafdff" opacity=".45" d="M0 459C263 521 469 414 756 486S1221 430 1440 439V560H0Z"/>
<path fill="white" d="M0 470C226 550 364 425 701 495S1221 463 1440 458V567H0Z"/>
</svg>`
