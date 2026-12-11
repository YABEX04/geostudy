// 音と演出。音はプログラムで作っている（あとで素材ファイルに差し替えるときは SFX の中身を入れ替える）
(function(){
let ctx=null,master=null,muted=false;
try{muted=localStorage.getItem("kuniate-mute")==="1"}catch(e){}
function ac(){
  if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;ctx=new A();master=ctx.createGain();master.gain.value=muted?0:0.55;master.connect(ctx.destination)}
  if(ctx.state==="suspended")ctx.resume();
  return ctx;
}
// 画面をさわったときに音の準備をする（スマホは最初のタップまで音を出せないため）
addEventListener("pointerdown",()=>ac(),{once:false,passive:true});
function tone(f,d,{type="square",vol=.2,at=0,slide=0}={}){
  const c=ac();if(!c||muted)return;const t=c.currentTime+at;
  const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f*slide),t+d);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.02);
}
function noise(d,{vol=.25,at=0,from=3000,to=300,q=1}={}){
  const c=ac();if(!c||muted)return;const t=c.currentTime+at;
  const b=c.createBuffer(1,Math.ceil(c.sampleRate*d),c.sampleRate),ch=b.getChannelData(0);
  for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1;
  const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;f.type="bandpass";f.Q.value=q;
  f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+d);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+d);
  s.connect(f);f.connect(g);g.connect(master);s.start(t);s.stop(t+d);
}
const SFX={
  tap:()=>tone(880,.05,{type:"triangle",vol:.12}),
  correct:(lv=0)=>{const b=523*Math.pow(1.06,Math.min(lv,8));[0,4,7,12].forEach((s,i)=>tone(b*Math.pow(2,s/12),.16,{type:"square",vol:.13,at:i*.06}))},
  wrong:()=>{tone(180,.28,{type:"sawtooth",vol:.16,slide:.6});tone(120,.3,{type:"square",vol:.08,at:.02})},
  attack:()=>noise(.35,{vol:.3,from:600,to:5000,q:.8}),
  hit:()=>{noise(.22,{vol:.35,from:2500,to:200,q:.7});tone(90,.25,{type:"sine",vol:.45,slide:.5})},
  ko:()=>{[0,-3,-7,-12].forEach((s,i)=>tone(392*Math.pow(2,s/12),.22,{type:"square",vol:.14,at:i*.13}));noise(.6,{vol:.25,from:800,to:100,at:.4})},
  win:()=>{[0,4,7,12,7,12,16].forEach((s,i)=>tone(523*Math.pow(2,s/12),.18,{type:"square",vol:.13,at:i*.11}))},
  beep:(hi)=>tone(hi?1320:880,.09,{type:"square",vol:.13}),
  combo:(lv)=>tone(660*Math.pow(1.12,lv),.12,{type:"triangle",vol:.15})
};
// BGM：対戦中だけ流す短いループ
let bgmT=null,bgmStep=0,bgmNext=0;
const BASS=[45,45,48,43,45,45,50,48],ARP=[0,7,12,7,3,7,15,7];
function bgmTick(){
  const c=ac();if(!c)return;
  while(bgmNext<c.currentTime+.25){
    const i=bgmStep%32,bar=Math.floor(i/4)%8,root=BASS[bar],mf=n=>440*Math.pow(2,(n-69)/12);
    if(!muted){
      if(i%2===0)tone(mf(root),.16,{type:"triangle",vol:.16,at:bgmNext-c.currentTime});
      tone(mf(root+24+ARP[i%8]),.09,{type:"square",vol:.035,at:bgmNext-c.currentTime});
      if(i%4===2)noise(.05,{vol:.05,from:8000,to:6000,at:bgmNext-c.currentTime,q:2});
    }
    bgmStep++;bgmNext+=60/138/2;
  }
}
function bgm(on){
  if(on){if(bgmT)return;const c=ac();if(!c)return;bgmNext=c.currentTime+.05;bgmStep=0;bgmT=setInterval(bgmTick,60)}
  else{clearInterval(bgmT);bgmT=null}
}
function setMute(m){muted=m;try{localStorage.setItem("kuniate-mute",m?"1":"0")}catch(e){}if(master)master.gain.value=m?0:.55}

// ---- 演出 ----
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
function center(el){const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
function layer(){let l=document.getElementById("fxl");if(!l){l=document.createElement("div");l.id="fxl";document.body.append(l)}return l}
// 攻撃の弾：from（要素）から to（要素の配列）へ
function shoot(from,tos,color){
  if(!from)return;const [x0,y0]=center(from);
  tos.forEach((to,i)=>{
    const [x1,y1]=center(to),b=document.createElement("div");b.className="fx-bolt";b.style.background=color||"#ffd23f";
    b.style.left=x0+"px";b.style.top=y0+"px";layer().append(b);
    const a=b.animate([{transform:"translate(-50%,-50%) scale(.6)",opacity:1},{transform:`translate(calc(-50% + ${x1-x0}px),calc(-50% + ${y1-y0}px)) scale(1.4)`,opacity:1}],{duration:reduce?1:380,delay:i*60,easing:"cubic-bezier(.5,0,.8,.4)",fill:"forwards"});
    a.onfinish=()=>{b.remove();burst(x1,y1,color)};
  });
}
function burst(x,y,color){
  for(let i=0;i<10;i++){const p=document.createElement("div");p.className="fx-spark";p.style.background=color||"#ffd23f";p.style.left=x+"px";p.style.top=y+"px";layer().append(p);
    const ang=Math.random()*Math.PI*2,d=20+Math.random()*30;
    p.animate([{transform:"translate(-50%,-50%)",opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*d}px),calc(-50% + ${Math.sin(ang)*d}px))`,opacity:0}],{duration:reduce?1:420,easing:"ease-out"}).onfinish=()=>p.remove()}
}
function popNum(el,text,cls){
  if(!el)return;const [x,y]=center(el),n=document.createElement("div");n.className="fx-num "+(cls||"");n.textContent=text;n.style.left=x+"px";n.style.top=y+"px";layer().append(n);
  n.animate([{transform:"translate(-50%,-30%) scale(.6)",opacity:0},{transform:"translate(-50%,-90%) scale(1.15)",opacity:1,offset:.25},{transform:"translate(-50%,-160%) scale(1)",opacity:0}],{duration:reduce?600:1100,easing:"ease-out"}).onfinish=()=>n.remove();
}
function shake(el){if(reduce||!el)return;el.animate([{transform:"translate(0,0)"},{transform:"translate(-7px,3px)"},{transform:"translate(6px,-4px)"},{transform:"translate(-4px,2px)"},{transform:"translate(0,0)"}],{duration:320})}
function flash(color){const f=document.createElement("div");f.className="fx-flash";f.style.background=color||"rgba(255,60,60,.35)";layer().append(f);f.animate([{opacity:1},{opacity:0}],{duration:450}).onfinish=()=>f.remove()}
function big(text,cls,ms=1200){const n=document.createElement("div");n.className="fx-big "+(cls||"");n.textContent=text;layer().append(n);
  n.animate([{transform:"translate(-50%,-50%) scale(2.2)",opacity:0},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.2},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.75},{transform:"translate(-50%,-50%) scale(.9)",opacity:0}],{duration:reduce?600:ms}).onfinish=()=>n.remove()}
window.FX={SFX,bgm,setMute,isMuted:()=>muted,shoot,popNum,shake,flash,big,burst};
})();
