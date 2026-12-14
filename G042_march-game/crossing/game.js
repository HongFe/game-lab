const $=id=>document.getElementById(id),map=$('map'),ctx=map.getContext('2d'),mini=$('mini').getContext('2d'),face=$('face').getContext('2d'),box=$('box');
const W=1672,H=941,L=503,R=1154,C=829,limit=(a,b,c)=>Math.min(c,Math.max(b,a)),D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),P=(x,y)=>({x,y}),road=x=>451-24*Math.sin(Math.PI*limit((x-L)/(R-L),0,1));
let land,reference,foot,horse,w,h,z,zoom=1,cx=C,cy=H/2,units,sel,time,paused=false,rate=1,drag,hover,tip='',until=0,owner=null,viewMode=false;
const kinds=[
 ['리라','레아','보병 본대',36,76,6,23,19,'대열 정돈','다리에서 2열로 줄이고 건너편에서 원래 대형을 회복합니다.'],
 ['리라','제2대','경보병',24,90,4,22,18,'가벼운 장비','보병 본대보다 빠르며 넓은 대형으로 펼칩니다.'],
 ['오룬','제3대','경기병',18,126,3,46,24,'긴 보폭','평지에서는 빠르지만 다리에서 한 줄로 줄어듭니다.']
];
const imgs=['land','foot','horse','reference'];
async function load(src){let i=new Image();i.src=src;await i.decode();return i}
// Key the sprite backgrounds once at load time. Each frame keeps its own foot anchor.
function sprites(im,n){
 let a=document.createElement('canvas');a.width=im.width;a.height=im.height;let g=a.getContext('2d');g.drawImage(im,0,0);
 let data=g.getImageData(0,0,a.width,a.height),p=data.data;
 for(let i=0;i<p.length;i+=4){let r=p[i],v=p[i+1],b=p[i+2],m=Math.min(r,b)-v;
 if(m>78&&r>115&&b>115)p[i+3]=0;else if(m>35){p[i]=Math.min(r,v+28);p[i+2]=Math.min(b,v+60)}}
 g.putImageData(data,0,0);
 return Array.from({length:n*2},(_,i)=>{
 let x=Math.round(i%n*a.width/n),y=Math.round(Math.floor(i/n)*a.height/2),ww=Math.floor(a.width/n),hh=Math.floor(a.height/2);
 let b=document.createElement('canvas');b.width=ww;b.height=hh;let t=b.getContext('2d');t.drawImage(a,x,y,ww,hh,0,0,ww,hh);
 return b})
}
function unit(id,x,y){
 let [nation,name,type,count,speed,rows,dx,dy,perk,desc]=kinds[id],u={id,nation,name,type,count,speed,rows,dx,dy,perk,desc,compact:false,target:P(x,y),members:[],moving:false,elapsed:0,last:0,distance:0,command:'',march:1};
 for(let i=id===0?-1:0;i<count;i++){
 let m={i,u,head:i<0,dir:id===2?-1:1,step:Math.random()*10,path:[],walk:false,delay:0,dist:0};
 Object.assign(m,slot(u,m,u.target,m.dir));u.members.push(m)
 }return u
}
function slot(u,m,p,dir){
 let rows=u.compact?Math.ceil(u.rows/2):u.rows,cols=Math.ceil(u.count/rows),j=m.i;
 return P(p.x+dir*(m.head?(cols-1)*u.dx/2+42:((cols-1)/2-Math.floor(j/rows))*u.dx),p.y+(m.head?0:(j%rows-(rows-1)/2)*u.dy))
}
function center(u){let a=u.members;return P(a.reduce((s,m)=>s+m.x,0)/a.length,a.reduce((s,m)=>s+m.y,0)/a.length)}
function init(){
 units=[unit(0,337,449),unit(1,180,624),unit(2,1385,370)];time=0;owner=null;sel=units[0];paused=false;rate=1;zoom=1;cx=W/2;cy=H/2;hover=null;camera();select(sel);notify('다리 건너기를 누르고 흰 말 위에서 휠을 올려보세요',6000)
}
function notify(s,ms=2800){tip=s;until=performance.now()+ms}
function select(u){
 sel=u;face.clearRect(0,0,180,180);if(!u.id)face.drawImage(reference,409,731,158,158,0,0,180,180);
 else face.drawImage(u.id===1?foot[0]:horse[3],-24,-4,226,220);
 $('name').textContent=u.name+' · '+u.type;$('stats').textContent=u.nation+'　'+u.count+'명　│　'+u.perk;ui()
}
function clampTarget(u,p){
 let half=Math.ceil(u.count/(u.compact?Math.ceil(u.rows/2):u.rows))*u.dx/2+(!u.id?38:3);
 let l=p.x<C;
 let x=limit(p.x,l?half+8:R+half+12,l?L-half-12:W-half-8);
 return P(x,limit(p.y,l?320:312,l?662:565))
}
function issue(u,p,quiet=false){
 let goal=clampTarget(u,p),a=center(u),dir=goal.x>a.x?1:-1;
 let cross=u.members.some(m=>goal.x<C?m.x>L:m.x<R);
 if(cross&&owner&&owner!==u){notify('다른 부대가 다리를 이용 중입니다');return}
 if(cross){owner=u;dir=goal.x<C?-1:1}
 u.target=goal;u.elapsed=0;u.moving=true;u.distance=0;u.command=cross?'도하':'이동';
 let ordered=[...u.members].sort((m,n)=>dir*(n.x-m.x)||m.y-n.y),laneCount=u.id===2?1:2;
 let free=[0,0],spacing=u.id===2?50:23;
 for(let [rank,m] of ordered.entries()){
 let dest=slot(u,m,goal,dir);m.path=[];m.delay=0;m.dist=0;m.walk=false;
 const enter=dir>0?L:R,exit=dir>0?R:L,inside=m.x>=L&&m.x<=R,needs=dir*(exit-m.x)>0;
 if(cross&&needs){
 let lane=rank%laneCount,dy=laneCount===1?0:(lane?9:-9);
 if(!inside){
 let gate=P(enter-dir*38,451+dy);let t=D(m,gate)/u.speed;
 m.delay=Math.max(0,free[lane]-t);free[lane]=t+m.delay+(m.head?49:spacing)/u.speed;
 m.path.push(gate,P(enter,451+dy))
 }
 for(let i=1;i<=24;i++){
 let x=enter+(exit-enter)*i/24;if(dir*(x-m.x)>0)m.path.push(P(x,road(x)+dy))
 }
 m.path.push(P(exit+dir*30,451+dy))
 }
 m.path.push(dest)
 }
 if(!cross&&owner===u)owner=null;
 if(!quiet)notify(u.name+'　·　'+(cross?'석교 통과 후 재정렬':'이동 명령')+(paused?'　·　스페이스로 재개':''));ui()
}
function stop(u){for(let m of u.members){m.path=[];m.walk=false}u.moving=false;u.command='정지';if(owner===u&&!u.members.some(m=>m.x>L&&m.x<R))owner=null;ui()}
function advance(dt){
 time+=dt;
 for(let u of units)if(u.moving){
 u.elapsed+=dt;
 for(let m of u.members){
 m.walk=false;let partial=Math.max(0,dt*u.march-m.delay);m.delay=Math.max(0,m.delay-dt*u.march);if(!partial)continue;
 let budget=partial*u.speed;
 while(m.path.length&&budget>0){
 let q=m.path[0],d=D(m,q),v=Math.min(d,budget);
 if(d<.001){m.path.shift();continue}
 if(Math.abs(q.x-m.x)>.1)m.dir=Math.sign(q.x-m.x);
 m.up=q.y<m.y-2;m.x+=(q.x-m.x)*v/d;m.y+=(q.y-m.y)*v/d;m.walk=true;m.step+=v/(m.head||u.id===2?14:7);m.dist+=v;budget-=v;
 if(v===d)m.path.shift()
 }}
 if(!u.members.some(m=>m.path.length)){u.moving=false;u.last=u.elapsed;u.distance=Math.round(u.members.reduce((s,m)=>s+m.dist,0)/u.members.length);u.command='도착';u.results??=[];u.results.unshift([u.last,u.distance,u.march,u.compact]);if(owner===u)owner=null;notify(u.name+' 대열 정돈 완료　·　'+u.last.toFixed(1)+'초')}
 }}
function camera(){z=Math.min(w/W,h/H)*zoom;cx=limit(cx,Math.min(W/2,w/2/z),Math.max(W/2,W-w/2/z));cy=limit(cy,Math.min(H/2,h/2/z),Math.max(H/2,H-h/2/z))}
function size(){w=map.clientWidth;h=map.clientHeight;let d=Math.min(devicePixelRatio,2);map.width=w*d;map.height=h*d;camera()}
function mag(v,x=w/2,y=h/2){
 let old=z;zoom=limit(v,1,4.1);let next=Math.min(w/W,h/H)*zoom;cx+=(x-w/2)*(1/old-1/next);cy+=(y-h/2)*(1/old-1/next);camera()
}
function focus(u){let p=center(u);cx=p.x;cy=p.y;zoom=2.35;camera()}
function path(pts,color,width,fill=false){ctx.beginPath();for(let [i,p] of pts.entries())i?ctx.lineTo(...p):ctx.moveTo(...p);if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}}
function oval(x,y,a,b,color,line=false){ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,7);if(line){ctx.strokeStyle=color;ctx.lineWidth=1.25/z;ctx.stroke()}else{ctx.fillStyle=color;ctx.fill()}}
function member(m){
 let u=m.u,red=u.id===2,rider=red||m.head;
 let x=m.x,y=m.y,frame=m.walk?Math.floor(m.step)%(rider?3:4):0;
 let spr=rider?horse[(red?3:0)+frame]:foot[(m.up?4:0)+frame];
 let ht=m.head?68:red?48:u.id===1?45:50,wd=rider?ht*1.19:ht;
 oval(x+4,y,rider?23:11,rider?6:3.8,'#573a2360');
 if(u===sel)oval(x,y,rider?24:11,rider?6:4,'#ffe38f',true);
 ctx.save();ctx.translate(x,y+(m.walk?Math.sin(m.step*3)*.95:0));ctx.scale(m.dir,1);
 ctx.drawImage(spr,-wd/2,-ht*(rider?.91:.94),wd,ht);ctx.restore();
 if(m.head){
 let a=y-ht-5;path([[x,a-8],[x+6,a],[x,a+8],[x-6,a],[x,a-8]],'#492b14',3);path([[x,a-8],[x+6,a],[x,a+8],[x-6,a]],'#ffdc6f',0,true)
 }
}
function banner(u){
 let m=u.members[Math.min(u.members.length-1,Math.floor(u.members.length*.5))],red=u.id===2,dir=red?-1:1;
 ctx.save();ctx.translate(m.x,m.y);let s=limit(1/z,.72,1.5);ctx.scale(dir*s,s);
 path([[0,0],[0,-89]],'#54391c',2);oval(0,-90,2,3,'#d9aa57');
 let b=Math.sin(time*3+u.id)*3;
 let pts=[[0,-86],[-19,-85+b],[-42,-87+b],...(red?[[-31,-72]]:[]),[-42,-58+b],[-20,-57+b],[0,-58],[0,-86]];
 path(pts,red?'#a63022':'#143f75',0,true);path(pts,'#f9d287',1);
 ctx.font='bold 23px serif';ctx.textAlign='center';ctx.fillStyle='#ffe2a3';ctx.fillText(red?'✦':'❂',-18,-64);
 ctx.restore()
}
function paint(){
 ctx.setTransform(map.width/w,0,0,map.height/h,0,0);ctx.fillStyle='#302920';ctx.fillRect(0,0,w,h);
 ctx.translate(w/2-cx*z,h/2-cy*z);ctx.scale(z,z);ctx.drawImage(land,0,0,W,H);
 for(let j=0;j<84;j++){let y=(j*37+time*13)%940;if(y>360&&y<585)continue;let x=839+Math.sin(j*7)*102;path([[x,y],[x+5,y+1],[x+10,y]],'rgba(254,252,211,'+(.22+.2*Math.sin(time*2+j))+')',1.4)}
 if(sel.moving){let m=sel.members.find(v=>v.path.length);if(m){let pts=[[m.x,m.y],...m.path.map(p=>[p.x,p.y])];ctx.setLineDash([7/z,6/z]);path(pts,'#68422596',5/z);path(pts,'#ffe89c',2.8/z);ctx.setLineDash([])}}
 if((hover||sel.moving)&&!drag){
 let p=hover?clampTarget(sel,hover):sel.target;
 if(!hover||((hover.x<L||hover.x>R)&&hover.y>247&&hover.y<720))for(let m of sel.members){let q=slot(sel,m,p,p.x<center(sel).x?-1:1);oval(q.x,q.y,5,3,'#fff2acbb')}
 }
 let all=units.flatMap(u=>u.members).sort((a,b)=>a.y-b.y);
 for(let m of all)member(m);
 for(let u of units)banner(u);
 mini.drawImage(land,0,0,348,196);
 for(let u of units)for(let m of u.members){mini.fillStyle=u.id===2?'#a12e15':'#123885';mini.fillRect(m.x/W*348,m.y/H*196,4,4)}
 mini.lineWidth=3;mini.strokeStyle='#fff2c8';mini.strokeRect((cx-w/2/z)/W*348,(cy-h/2/z)/H*196,w/z/W*348,h/z/H*196)
}
function ui(){
 $('pause').textContent=paused?'▶':'Ⅱ';$('speed').textContent=rate+'×';$('form').textContent=sel.compact?'펼치기':'좁히기';
 $('time').textContent=[Math.floor(time/60),Math.floor(time%60)].map(n=>String(n).padStart(2,'0')).join(':');
 let n=sel.members.filter(m=>m.x>L&&m.x<R&&!m.head).length;
 $('state').textContent=n?'다리 위 '+n+'명 · '+(sel.id===2?1:2)+'열':sel.moving?'이동 중 · '+sel.elapsed.toFixed(1)+'초':sel.command==='도착'?'도착 · '+sel.last.toFixed(1)+'초':(sel.command||'대기')+' · '+(sel.compact?Math.ceil(sel.rows/2):sel.rows)+'열';
 $('tip').textContent=performance.now()<until?tip:paused?'일시 정지　·　스페이스로 진행':'1–3 부대 선택　·　평지 클릭 이동　·　휠 확대　·　드래그 이동'
}
const pos=e=>P(cx+(e.offsetX-w/2)/z,cy+(e.offsetY-h/2)/z);
map.onwheel=e=>{e.preventDefault();mag(zoom*Math.exp(-limit(e.deltaY,-120,120)*.0028),e.offsetX,e.offsetY);hover=null};
map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);drag={x:e.offsetX,y:e.offsetY,cx,cy,move:false}};
map.onpointermove=e=>{if(!drag){hover=pos(e);return}let dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;if(Math.hypot(dx,dy)>5)drag.move=true;if(drag.move){cx=drag.cx-dx/z;cy=drag.cy-dy/z;camera()}};
map.onpointerleave=()=>hover=null;map.onpointercancel=()=>drag=null;
map.onpointerup=e=>{
 if(!drag)return;let moved=drag.move;drag=null;hover=null;if(moved)return;
 let p=pos(e),u=units.find(u=>u.members.some(m=>Math.abs(m.x-p.x)<(m.head?30:14)&&p.y<m.y+6&&p.y>m.y-48));
 if(e.button===0&&u){if(u===sel)focus(u);select(u);return}
 if(p.x>=L&&p.x<=R){if(Math.abs(p.y-road(p.x))<52)cross();else notify('강 위에는 정지할 수 없습니다 · 건너편 평지를 선택하세요');return}
 if(p.y<247||p.y>720||p.x<0||p.x>W){notify('강 양쪽의 열린 평지를 선택하세요');return}
 issue(sel,p)
};
function cross(){let right=center(sel).x<C;issue(sel,P(right?1370:305,right?506:434))}
map.oncontextmenu=e=>e.preventDefault();
$('mini').onclick=e=>{cx=e.offsetX/$('mini').clientWidth*W;cy=e.offsetY/$('mini').clientHeight*H;zoom=Math.max(zoom,2);camera()};
$('plus').onclick=()=>mag(zoom*1.32);$('minus').onclick=()=>mag(zoom/1.32);$('near').onclick=()=>focus(sel);$('full').onclick=()=>mag(1);
$('reset').onclick=init;$('demo').onclick=cross;$('halt').onclick=()=>stop(sel);$('form').onclick=()=>{sel.compact=!sel.compact;issue(sel,sel.moving?sel.target:center(sel))};
$('pause').onclick=()=>{paused=!paused;until=0;ui()};$('speed').onclick=()=>{rate=rate===1?2:rate===2?4:1;ui()};
onkeydown=e=>{if(box.open||e.metaKey||e.ctrlKey)return;
 if(e.code==='Space'){e.preventDefault();$('pause').click()}
 if('123'.includes(e.key)&&e.key.length===1){let u=units[Number(e.key)-1];if(u===sel||zoom>1.6)focus(u);select(u)}
 if(e.code==='KeyS')stop(sel);if(e.code==='KeyF')focus(sel);if(e.code==='KeyG')cross()
};
function popup(title,content){
 box.innerHTML='<div class="row"><h2>'+title+'</h2><button onclick="document.getElementById(\'box\').close()">닫기</button></div>'+content;box.showModal()
}
$('guide').onclick=()=>popup('석교 행군','<p>양측 부대를 모두 조작하는 이동 실험입니다. 전투와 피해 판정은 없습니다.</p><p>1 보병 본대　2 경보병　3 경기병<br>평지 클릭 또는 우클릭으로 이동합니다. 대열 전체가 들어가는 위치로 목적지가 보정됩니다. 다리나 G를 누르면 반대편으로 갑니다.</p><p>휠은 커서 중심 확대, 드래그는 화면 이동입니다. F 또는 같은 부대 재선택으로 근접합니다. 스페이스는 일시 정지, S는 이동을 취소합니다.</p><p>다리에는 한 부대씩 진입합니다. 다리 위에서 멈춘 경우 해당 부대에 다시 이동 명령을 내리세요. 세부에서 행군 속도를 바꿔 마지막 병사까지 도착하는 시간을 비교할 수 있습니다.</p>')
$('details').onclick=()=>{let u=sel;popup(u.type+' · 세부 설정','<p><b>'+u.perk+'</b>　'+u.desc+'</p><p>평지 속도 '+u.speed+' 화면 단위/초 · 간격 '+u.dx+' · 정원 '+u.count+'명<br>기본 '+u.rows+'열 / 좁은 대형 '+Math.ceil(u.rows/2)+'열 / 다리 '+(u.id===2?1:2)+'열</p><label>행군 속도　<select id="pace">'+[.95,1,1.05].map(n=>'<option value="'+n+'" '+(n===u.march?'selected':'')+'>'+Math.round(n*100)+'%</option>').join('')+'</select></label><p>직전 완료 시간　'+(u.last?u.last.toFixed(1)+'초':'기록 없음')+'<br>평균 이동 거리　'+u.distance+' 화면 단위</p><b>최근 5회 · 마지막 병사 도착 기준</b><p>'+(u.results||[]).slice(0,5).map(([time,distance,march,narrow])=>[narrow?'좁게':'기본',Math.round(100*march)+'%',distance+' 단위',time.toFixed(2)+'초'].join('　')).join('<br>')+'</p><small>속도는 실험용 상대값입니다. 정지 상태에서 조절한 다음 같은 경로를 반복해 보세요.</small>');$('pace').onchange=e=>u.march=+e.target.value}
const stories=[
['조선','이순신','수군 재건','1597년 칠천량 패전 이후 다시 삼도수군통제사를 맡아 흩어진 수군을 수습했다.','수군이 정원의 절반 아래일 때 항구에서 재편 시간 15% 단축. 새 함선과 인원은 여전히 필요하다.','한국민족문화대백과사전','https://encykorea.aks.ac.kr/Article/E0044900'],
['촉한','제갈량','산지 수송','목우와 유마는 제갈량의 군량 운반과 관련해 전해지는 장치다. 구체적인 구조는 여기서 가정하지 않는다.','산길을 통과할 수 있는 짐꾼의 적재량 8% 증가. 수레가 다닐 수 없는 길은 그대로 유지된다.','조선왕조실록 주석 17','https://sillok.history.go.kr/id/kma_10502025_001'],
['카르타고','한니발','고개를 넘는 행군','기원전 218년 알프스를 넘어 이탈리아로 진입했다. 정확한 통과 경로에는 여러 견해가 있다.','산길의 추가 피로 12% 감소. 대신 평지보다 많은 식량과 휴식이 필요하다.','알프스 통과 경로 연구','https://onlinelibrary.wiley.com/doi/10.1111/arcm.12231/full'],
['로마 공화정','카이사르','공사 일정 관리','『갈리아 전기』 4권에는 라인강 교량 공사를 열흘 만에 마쳤다는 카이사르 측의 서술이 있다.','해당 지역에 자재가 모두 도착하면 다리 복구 시간 10% 단축. 자재 소모량은 같다.','갈리아 전기 4권 16~19장','https://lectito.app/caesar/gallic-war-4/'],
['그리스 · 아테네','크세노폰','귀환의 기록','그리스 원정군의 어려운 귀환 여정에 참여하고 이를 『아나바시스』에 기록했다.','이미 지나온 길로 복귀할 때 낙오 후 합류 대기 시간 8% 단축. 처음 가는 길에는 적용되지 않는다.','이란 백과사전 · 아나바시스','https://www.iranicaonline.org/articles/anabasis/'],
['몽골 제국','수부타이','장거리 원정','바투와 함께 중부 유럽 원정에 참여했고 헝가리까지 진군했다.','같은 행군 명령을 30초 유지하면 이후 피로 누적 6% 감소. 목적지를 바꾸면 다시 계산한다.','헝가리 연구소 · Kings and Saints','https://mki.gov.hu/assets/pdf/KingsandSaints/MKI_kingsandsaints_B5_006.pdf#page=8']
];
$('codex').onclick=()=>popup('역사 장수록 · 6인','<p>각 시대의 기록에서 장수별 특징을 골랐습니다. 조건과 수치는 게임 설계 제안이며 현재 이동 실험에는 적용되지 않습니다.</p>'+stories.map(([country,n,title,fact,design,label,url],i)=>'<details '+(i?'':'open')+'><summary><b>'+country+'</b>　'+n+'　·　'+title+'</summary><p>'+fact+' <a target="_blank" rel="noopener" href="'+url+'">'+label+' ↗</a></p><p><b>게임 제안</b>　'+design+'</p></details>').join(''))
let last=0,refresh=0;
function loop(t){let dt=Math.min(.1,(t-last)/1000);last=t;if(!paused&&!box.open){let remaining=dt*rate;while(remaining>0){let step=Math.min(1/60,remaining);advance(step);remaining-=step}}if(t-refresh>120){ui();refresh=t}paint();requestAnimationFrame(loop)}
Promise.all(imgs.map(s=>load(s+'.png'))).then(([bg,a,b,ref])=>{land=bg;reference=ref;foot=sprites(a,4);horse=sprites(b,3);size();init();$('loading').remove();onresize=size;requestAnimationFrame(loop)}).catch(e=>$('loading').textContent='그림을 열지 못했습니다. '+e)
