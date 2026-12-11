// 音と演出。音はプログラムで作っている（あとで素材ファイルに差し替えるときは SFX の中身を入れ替える）
(function(){
let ctx=null,master=null,muted=false;
try{muted=localStorage.getItem("kuniate-mute")==="1"}catch(e){}
function ac(){
  if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;ctx=new A();master=ctx.createGain();master.gain.value=muted?0:0.8;master.connect(ctx.destination)}
  if(ctx.state==="suspended")ctx.resume();
  return ctx;
}
// 画面をさわったときに音の準備をする（スマホは最初のタップまで音を出せないため）
addEventListener("pointerdown",()=>ac(),{once:false,passive:true});
let comp=null,drive=null;
function bus(){
  // 音をまとめて太く・大きくする（コンプレッサー＋軽いひずみ）
  if(comp)return drive;const c=ctx;
  comp=c.createDynamicsCompressor();comp.threshold.value=-18;comp.knee.value=6;comp.ratio.value=5;comp.attack.value=.003;comp.release.value=.18;
  drive=c.createWaveShaper();const n=1024,cv=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;cv[i]=Math.tanh(x*1.8)}drive.curve=cv;
  drive.connect(comp);comp.connect(master);return drive;
}
function tone(f,d,{type="square",vol=.2,at=0,slide=0,attack=.004,lp=0,detune=0}={}){
  const c=ac();if(!c||muted)return;const t=c.currentTime+at;
  const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.detune.value=detune;
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(25,f*slide),t+d);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0008,t+d);
  let out=o;if(lp){const fl=c.createBiquadFilter();fl.type="lowpass";fl.frequency.value=lp;o.connect(fl);out=fl}
  out.connect(g);g.connect(bus());o.start(t);o.stop(t+d+.03);
}
let nbuf=null;
function noise(d,{vol=.25,at=0,from=3000,to=300,q=1,type="bandpass"}={}){
  const c=ac();if(!c||muted)return;const t=c.currentTime+at;
  if(!nbuf){nbuf=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const ch=nbuf.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1}
  const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=nbuf;f.type=type;f.Q.value=q;
  f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(Math.max(30,to),t+d);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+d);
  s.connect(f);f.connect(g);g.connect(bus());s.start(t,Math.random());s.stop(t+d+.02);
}
const kick=(at=0,vol=.9)=>{tone(150,.32,{type:"sine",vol,at,slide:.28,attack:.002});tone(60,.2,{type:"triangle",vol:vol*.5,at,attack:.002})};
const snare=(at=0,vol=.35)=>{noise(.18,{vol,at,from:2500,to:1200,q:.6});tone(200,.08,{type:"triangle",vol:vol*.6,at,slide:.6})};
const hat=(at=0,vol=.08)=>noise(.04,{vol,at,from:9000,to:7000,q:1.5,type:"highpass"});
const chord=(root,ints,d,o)=>ints.forEach(i=>tone(root*Math.pow(2,i/12),d,Object.assign({type:"sawtooth",vol:.07,lp:3200,attack:.01},o)));
const SFX={
  tap:()=>{tone(1200,.05,{type:"triangle",vol:.12});tone(2400,.03,{type:"sine",vol:.06,at:.01})},
  correct:(lv=0)=>{const b=523.25*Math.pow(1.06,Math.min(lv,8));
    chord(b,[0,4,7,12],.5,{vol:.08});[0,7,12,16,19,24].forEach((s,i)=>tone(b*Math.pow(2,s/12),.18,{type:"square",vol:.09,at:i*.045,lp:5000}));
    noise(.5,{vol:.06,from:12000,to:6000,type:"highpass",at:.05});kick(0,.5)},
  wrong:()=>{tone(110,.45,{type:"sawtooth",vol:.22,slide:.55,lp:1200});tone(116,.45,{type:"square",vol:.12,slide:.55,lp:900});noise(.25,{vol:.18,from:600,to:200,q:.7});kick(0,.6)},
  attack:()=>{noise(.42,{vol:.38,from:400,to:7000,q:.9});tone(220,.4,{type:"sawtooth",vol:.12,slide:6,lp:6000})},
  hit:()=>{kick(0,1);noise(.35,{vol:.5,from:3500,to:150,q:.5});tone(55,.5,{type:"sine",vol:.5,slide:.6});noise(.12,{vol:.3,from:8000,to:3000,type:"highpass"})},
  ko:()=>{kick(0,1);noise(1.2,{vol:.5,from:1800,to:60,q:.4,type:"lowpass"});[0,-5,-8,-12,-17].forEach((s,i)=>tone(392*Math.pow(2,s/12),.3,{type:"sawtooth",vol:.12,at:.1+i*.12,lp:2500}))},
  win:()=>{const b=392;[[0,4,7],[5,9,12],[7,11,14],[12,16,19]].forEach((ch,i)=>chord(b*Math.pow(2,ch[0]/12),[0,ch[1]-ch[0],ch[2]-ch[0],12],i===3?1.2:.28,{at:i*.2,vol:.09}));
    [0,.2,.4,.6].forEach(t=>kick(t,.7));noise(1.5,{vol:.08,from:12000,to:5000,type:"highpass",at:.6})},
  beep:(hi)=>{tone(hi?1568:1046,.14,{type:"square",vol:.16,lp:6000});if(hi)kick(0,.6)},
  combo:(lv)=>{[0,7,12].forEach((s,i)=>tone(660*Math.pow(1.12,lv)*Math.pow(2,s/12),.14,{type:"triangle",vol:.14,at:i*.05}))}
};
// BGM：対戦中だけ流すループ（150BPM、Am-F-C-G、ドラム・ベース・アルペジオ）
let bgmT=null,bgmStep=0,bgmNext=0;
const PROG=[[57,[0,3,7]],[53,[0,4,7]],[48,[0,4,7]],[55,[0,4,7]]];
function bgmTick(){
  const c=ac();if(!c)return;const st=60/150/4;
  while(bgmNext<c.currentTime+.2){
    const i=bgmStep%64,bar=Math.floor(i/16)%4,[root,tri]=PROG[bar],mf=n=>440*Math.pow(2,(n-69)/12),at=bgmNext-c.currentTime,s16=i%16;
    if(!muted){
      if(s16%4===0)kick(at,.55);
      if(s16===4||s16===12)snare(at,.22);
      if(s16%2===1)hat(at,.05);
      if(s16%2===0)tone(mf(root-12),st*1.8,{type:"sawtooth",vol:.11,at,lp:520,attack:.005});
      const arp=[0,1,2,1,0,2,1,2][(s16)%8];tone(mf(root+12+tri[arp]+(s16>=8?12:0)),st*.9,{type:"square",vol:.03,at,lp:3800});
      if(s16===0)chord(mf(root),tri,st*15,{at,vol:.022,lp:1400,attack:.15});
    }
    bgmStep++;bgmNext+=st;
  }
}
function bgm(on){
  if(on){if(bgmT)return;const c=ac();if(!c)return;bgmNext=c.currentTime+.08;bgmStep=0;bgmT=setInterval(bgmTick,50)}
  else{clearInterval(bgmT);bgmT=null}
}
function setMute(m){muted=m;try{localStorage.setItem("kuniate-mute",m?"1":"0")}catch(e){}if(master)master.gain.value=m?0:.8}

// ---- 演出 ----
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
function center(el){const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
function layer(){let l=document.getElementById("fxl");if(!l){l=document.createElement("div");l.id="fxl";document.body.append(l)}return l}
// 攻撃の弾：from（要素）から to（要素の配列）へ
function shoot(from,tos,color){
  if(!from)return;const [x0,y0]=center(from);
  tos.forEach((to,i)=>{
    const [x1,y1]=center(to),b=document.createElement("div");b.className="fx-bolt";b.style.color=color||"#f6d98c";
    b.style.left=x0+"px";b.style.top=y0+"px";layer().append(b);
    const a=b.animate([{transform:"translate(-50%,-50%) scale(.6)",opacity:1},{transform:`translate(calc(-50% + ${x1-x0}px),calc(-50% + ${y1-y0}px)) scale(1.4)`,opacity:1}],{duration:reduce?1:380,delay:i*60,easing:"cubic-bezier(.5,0,.8,.4)",fill:"forwards"});
    a.onfinish=()=>{b.remove();burst(x1,y1,color)};
  });
}
function burst(x,y,color){
  for(let i=0;i<10;i++){const p=document.createElement("div");p.className="fx-spark";p.style.background=color||"#f6d98c";p.style.color=color||"#f6d98c";p.style.left=x+"px";p.style.top=y+"px";layer().append(p);
    const ang=Math.random()*Math.PI*2,d=20+Math.random()*30;
    p.animate([{transform:"translate(-50%,-50%)",opacity:1},{transform:`translate(calc(-50% + ${Math.cos(ang)*d}px),calc(-50% + ${Math.sin(ang)*d}px))`,opacity:0}],{duration:reduce?1:420,easing:"ease-out"}).onfinish=()=>p.remove()}
}
function rays(x,y){
  if(reduce)return;
  for(let i=0;i<14;i++){const r=document.createElement("div");r.className="fx-ray";r.style.left=x+"px";r.style.top=y+"px";layer().append(r);
    const a=i/14*360+Math.random()*10;
    r.animate([{transform:`rotate(${a}deg) scaleY(.2)`,opacity:0},{transform:`rotate(${a}deg) scaleY(1)`,opacity:1,offset:.3},{transform:`rotate(${a+12}deg) scaleY(1.4)`,opacity:0}],{duration:1100,easing:"ease-out"}).onfinish=()=>r.remove()}
}
function popNum(el,text,cls){
  if(!el)return;const [x,y]=center(el),n=document.createElement("div");n.className="fx-num "+(cls||"");n.textContent=text;n.style.left=x+"px";n.style.top=y+"px";layer().append(n);
  n.animate([{transform:"translate(-50%,-30%) scale(.6)",opacity:0},{transform:"translate(-50%,-90%) scale(1.15)",opacity:1,offset:.25},{transform:"translate(-50%,-160%) scale(1)",opacity:0}],{duration:reduce?600:1100,easing:"ease-out"}).onfinish=()=>n.remove();
}
function shake(el){if(reduce||!el)return;el.animate([{transform:"translate(0,0)"},{transform:"translate(-7px,3px)"},{transform:"translate(6px,-4px)"},{transform:"translate(-4px,2px)"},{transform:"translate(0,0)"}],{duration:320})}
function flash(color){const f=document.createElement("div");f.className="fx-flash";f.style.background=color||"rgba(255,60,60,.35)";layer().append(f);f.animate([{opacity:1},{opacity:0}],{duration:450}).onfinish=()=>f.remove()}
function big(text,cls,ms=1200){const n=document.createElement("div");n.className="fx-big "+(cls||"");n.textContent=text;layer().append(n);
  n.animate([{transform:"translate(-50%,-50%) scale(2.2)",opacity:0},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.2},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.75},{transform:"translate(-50%,-50%) scale(.9)",opacity:0}],{duration:reduce?600:ms}).onfinish=()=>n.remove()}
window.FX={SFX,bgm,setMute,isMuted:()=>muted,shoot,popNum,shake,flash,big,burst,rays};
})();
