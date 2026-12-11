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
// パチンコ風「キュイーン」：上がっていく音にビブラート
function kyuin(at=0,vol=.13,len=.9,base=500){
  const c=ac();if(!c||muted)return;const t=c.currentTime+at;
  [0,7].forEach((det,i)=>{const o=c.createOscillator(),g=c.createGain(),l=c.createOscillator(),lg=c.createGain();
    o.type=i?"square":"sawtooth";o.frequency.setValueAtTime(base,t);o.frequency.exponentialRampToValueAtTime(base*4,t+len*.7);o.detune.value=det;
    l.frequency.value=14;lg.gain.value=base*.06;l.connect(lg);lg.connect(o.frequency);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol*(i?.5:1),t+.03);g.gain.setValueAtTime(vol*(i?.5:1),t+len*.7);g.gain.exponentialRampToValueAtTime(.001,t+len);
    const f=c.createBiquadFilter();f.type="lowpass";f.frequency.value=6000;o.connect(f);f.connect(g);g.connect(bus());
    o.start(t);l.start(t);o.stop(t+len+.05);l.stop(t+len+.05)});
}
// 「ドーン」：低い爆発音
function doon(at=0,vol=1){kick(at,vol);tone(48,1.1,{type:"sine",vol:vol*.6,at,slide:.5,attack:.002});noise(1.2,{vol:vol*.45,at,from:1400,to:40,q:.4,type:"lowpass"});noise(.25,{vol:vol*.25,at,from:7000,to:2000,type:"highpass"})}
const SFX={
  tap:()=>{tone(1200,.05,{type:"triangle",vol:.12});tone(2400,.03,{type:"sine",vol:.06,at:.01})},
  correct:(lv=0)=>{const b=523.25*Math.pow(1.06,Math.min(lv,8));kyuin(.02,.1,.6,600*Math.pow(1.06,Math.min(lv,8)));doon(0,.6);
    chord(b,[0,4,7,12],.5,{vol:.08});[0,7,12,16,19,24].forEach((s,i)=>tone(b*Math.pow(2,s/12),.18,{type:"square",vol:.09,at:i*.045,lp:5000}));
    noise(.5,{vol:.06,from:12000,to:6000,type:"highpass",at:.05});kick(0,.5)},
  wrong:()=>{tone(110,.45,{type:"sawtooth",vol:.22,slide:.55,lp:1200});tone(116,.45,{type:"square",vol:.12,slide:.55,lp:900});noise(.25,{vol:.18,from:600,to:200,q:.7});kick(0,.6)},
  attack:()=>{noise(.42,{vol:.38,from:400,to:7000,q:.9});tone(220,.4,{type:"sawtooth",vol:.12,slide:6,lp:6000})},
  hit:()=>{kick(0,1);noise(.35,{vol:.5,from:3500,to:150,q:.5});tone(55,.5,{type:"sine",vol:.5,slide:.6});noise(.12,{vol:.3,from:8000,to:3000,type:"highpass"})},
  ko:()=>{kick(0,1);noise(1.2,{vol:.5,from:1800,to:60,q:.4,type:"lowpass"});[0,-5,-8,-12,-17].forEach((s,i)=>tone(392*Math.pow(2,s/12),.3,{type:"sawtooth",vol:.12,at:.1+i*.12,lp:2500}))},
  win:()=>{const b=392;[[0,4,7],[5,9,12],[7,11,14],[12,16,19]].forEach((ch,i)=>chord(b*Math.pow(2,ch[0]/12),[0,ch[1]-ch[0],ch[2]-ch[0],12],i===3?1.2:.28,{at:i*.2,vol:.09}));
    [0,.2,.4,.6].forEach(t=>kick(t,.7));noise(1.5,{vol:.08,from:12000,to:5000,type:"highpass",at:.6})},
  count:(n)=>{doon(0,.7);tone(n===1?1318:880,.22,{type:"square",vol:.17,lp:5000});tone(n===1?659:440,.3,{type:"sawtooth",vol:.1,lp:2500});noise(.3,{vol:.12,from:9000,to:3000,type:"highpass"})},
  go:()=>{doon(0,1);kyuin(0,.12,.55,700);chord(523.25,[0,4,7,12,16],.6,{vol:.07});noise(.6,{vol:.15,from:12000,to:4000,type:"highpass"})},
  streak:(n)=>{const lv=Math.min(n,8);doon(0,1);kyuin(.05,.15,1.1,420*Math.pow(1.08,lv));
    [0,4,7,12,16,19,24].forEach((s,i)=>tone(523.25*Math.pow(1.06,lv)*Math.pow(2,s/12),.2,{type:"square",vol:.08,at:.15+i*.05,lp:6000}));
    chord(261.63*Math.pow(1.06,lv),[0,4,7,12],1.1,{at:.5,vol:.08});doon(.5,.8);noise(1.2,{vol:.1,from:14000,to:6000,type:"highpass",at:.5})},
  // 5連続以上：「デデンッ、デデン！」と重く決める2連打（オリジナル）
  ace:(n)=>{const b=55*Math.pow(1.04,Math.min(n-5,6));
    [[0,0,.13],[.13,0,.22],[.44,3,.13],[.57,7,1.6]].forEach(([at,s,d],i)=>{const r=b*Math.pow(2,s/12),last=i===3;
      kick(at,1);tone(r,d+.1,{type:"sine",vol:.7,at,slide:.7,attack:.002});
      chord(r*2,[0,7,12,19],d,{type:"sawtooth",vol:last?.1:.09,at,lp:last?3200:2200,attack:.003});
      chord(r*2,[0,7,12],d,{type:"square",vol:.05,at,lp:1600,attack:.003,detune:12});
      noise(last?.9:.16,{vol:last?.35:.3,at,from:6000,to:last?400:1200,q:.5});
      noise(.08,{vol:.25,at,from:9000,to:5000,type:"highpass"})});
    doon(.57,1);kyuin(.62,.1,1.2,700);noise(1.8,{vol:.1,from:14000,to:5000,type:"highpass",at:.6})},
  beep:(hi)=>{tone(hi?1568:1046,.14,{type:"square",vol:.16,lp:6000});if(hi)kick(0,.6)},
  combo:(lv)=>{[0,7,12].forEach((s,i)=>tone(660*Math.pow(1.12,lv)*Math.pow(2,s/12),.14,{type:"triangle",vol:.14,at:i*.05}))}
};
// BGM：対戦中だけ流すループ（150BPM、Am-F-C-G、ドラム・ベース・アルペジオ）
let bgmT=null,bgmStep=0,bgmNext=0,lvl=0;
const PROG=[[57,[0,3,7]],[53,[0,4,7]],[48,[0,4,7]],[55,[0,4,7]]];
function bgmTick(){
  const c=ac();if(!c)return;const st=60/(150+Math.min(lvl,5)*8)/4;
  while(bgmNext<c.currentTime+.2){
    const i=bgmStep%64,bar=Math.floor(i/16)%4,[root,tri]=PROG[bar],mf=n=>440*Math.pow(2,(n-69)/12),at=bgmNext-c.currentTime,s16=i%16;
    if(!muted){
      if(s16%4===0)kick(at,.55);
      if(s16===4||s16===12)snare(at,.22);
      if(s16%2===1)hat(at,.05);
      if(s16%2===0)tone(mf(root-12),st*1.8,{type:"sawtooth",vol:.11,at,lp:520,attack:.005});
      const arp=[0,1,2,1,0,2,1,2][(s16)%8];tone(mf(root+12+tri[arp]+(s16>=8?12:0)),st*.9,{type:"square",vol:.03,at,lp:3800});
      if(s16===0)chord(mf(root),tri,st*15,{at,vol:.022,lp:1400,attack:.15});
      // 連続正解で音が増える
      if(lvl>=1&&s16%2===0)hat(at,.04);
      if(lvl>=2&&(s16===2||s16===6||s16===10||s16===14))chord(mf(root+12),tri,st*1.2,{at,vol:.035,lp:4500});
      if(lvl>=3&&s16%4===2)kick(at,.35);
      if(lvl>=4)tone(mf(root+24+tri[s16%3]),st*.7,{type:"square",vol:.025,at,lp:7000});
    }
    bgmStep++;bgmNext+=st;
  }
}
function bgm(on){
  if(on){if(bgmT)return;const c=ac();if(!c)return;bgmNext=c.currentTime+.08;bgmStep=0;bgmT=setInterval(bgmTick,50)}
  else{clearInterval(bgmT);bgmT=null;level(0)}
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
function shake(el,p=1){if(reduce||!el)return;const a=8*p,k=[{transform:"translate(0,0)"}];for(let i=0;i<7;i++){const f=1-i/7;k.push({transform:`translate(${(Math.random()*2-1)*a*f}px,${(Math.random()*2-1)*a*f}px) rotate(${(Math.random()*2-1)*p*.6*f}deg)`})}k.push({transform:"none"});el.animate(k,{duration:260+p*120})}
// 衝撃波の輪
function shock(x,y,color){if(reduce)return;const r=document.createElement("div");r.className="fx-shock";r.style.left=x+"px";r.style.top=y+"px";r.style.borderColor=color||"#f6d98c";layer().append(r);
  r.animate([{transform:"translate(-50%,-50%) scale(.1)",opacity:1},{transform:"translate(-50%,-50%) scale(1)",opacity:0}],{duration:650,easing:"cubic-bezier(.1,.7,.3,1)"}).onfinish=()=>r.remove()}
// 星が飛び散る（軽さのため数は控えめ・transformとopacityだけ動かす）
function stars(x,y,n=16){if(reduce)return;const L=layer();
  for(let i=0;i<n;i++){const e=document.createElement("div");e.className="fx-star";e.textContent=Math.random()<.5?"★":"✦";e.style.left=x+"px";e.style.top=y+"px";
    e.style.color=["#fff3c4","#f6d98c","#ffd23f","#ffffff","#ffb347"][i%5];e.style.fontSize=(10+Math.random()*18)+"px";L.append(e);
    const a=Math.random()*Math.PI*2,d=60+Math.random()*150,dx=Math.cos(a)*d,dy=Math.sin(a)*d-40;
    e.animate([{transform:"translate(-50%,-50%) scale(.3) rotate(0deg)",opacity:1},{transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(1.2) rotate(${180+Math.random()*180}deg)`,opacity:1,offset:.6},{transform:`translate(calc(-50% + ${dx*1.1}px),calc(-50% + ${dy+80}px)) scale(.6) rotate(360deg)`,opacity:0}],{duration:900+Math.random()*500,easing:"cubic-bezier(.2,.8,.4,1)"}).onfinish=()=>e.remove()}}
// 正解の国に立つ光の柱
function pillar(x,y){if(reduce)return;const p=document.createElement("div");p.className="fx-pillar";p.style.left=x+"px";p.style.height=y+"px";layer().append(p);
  p.animate([{transform:"translateX(-50%) scaleX(0)",opacity:0},{transform:"translateX(-50%) scaleX(1.6)",opacity:1,offset:.12},{transform:"translateX(-50%) scaleX(1)",opacity:.9,offset:.5},{transform:"translateX(-50%) scaleX(.2)",opacity:0}],{duration:1500,easing:"ease-out"}).onfinish=()=>p.remove();
  shock(x,y,"#fff3c4");setTimeout(()=>shock(x,y,"#f6d98c"),150)}
// HPの破片が飛ぶ
function shards(el,color,n=12){if(reduce||!el)return;const [x,y]=center(el),L=layer();
  for(let i=0;i<n;i++){const s=document.createElement("div");s.className="fx-shard";s.style.left=x+"px";s.style.top=y+"px";s.style.background=color||"#ff6b5b";s.style.width=(3+Math.random()*7)+"px";s.style.height=(2+Math.random()*4)+"px";L.append(s);
    const a=Math.random()*Math.PI*2,d=30+Math.random()*90,dx=Math.cos(a)*d,dy=Math.sin(a)*d*.6+20;
    s.animate([{transform:"translate(-50%,-50%) rotate(0deg)",opacity:1},{transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy+60}px)) rotate(${Math.random()*720}deg)`,opacity:0}],{duration:600+Math.random()*400,easing:"cubic-bezier(.2,.6,.5,1)"}).onfinish=()=>s.remove()}}
// 連続正解で画面のふちが燃える（0〜4）。BGMも速く・厚くなる
function level(n){lvl=n||0;let f=document.getElementById("fxFire");
  if(!f){f=document.createElement("div");f.id="fxFire";document.body.append(f)}
  f.className=lvl>0?"lv"+Math.min(lvl,4):""}
function edgePulse(){if(reduce)return;const f=document.createElement("div");f.className="fx-edge";layer().append(f);f.animate([{opacity:.9},{opacity:0}],{duration:600}).onfinish=()=>f.remove()}
function flash(color){const f=document.createElement("div");f.className="fx-flash";f.style.background=color||"rgba(255,60,60,.35)";layer().append(f);f.animate([{opacity:1},{opacity:0}],{duration:450}).onfinish=()=>f.remove()}
function big(text,cls,ms=1200){const n=document.createElement("div");n.className="fx-big "+(cls||"");n.textContent=text;layer().append(n);
  n.animate([{transform:"translate(-50%,-50%) scale(3)",opacity:0},{transform:"translate(-50%,-50%) scale(.85)",opacity:1,offset:.14},{transform:"translate(-50%,-50%) scale(1.08)",opacity:1,offset:.24},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.32},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.75},{transform:"translate(-50%,-50%) scale(.9)",opacity:0}],{duration:reduce?600:ms}).onfinish=()=>n.remove()}
window.FX={SFX,bgm,setMute,isMuted:()=>muted,shoot,popNum,shake,flash,big,burst,rays,shock,stars,pillar,shards,level,edgePulse};
})();
