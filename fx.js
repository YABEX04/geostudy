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
// 自分の正解の音（オリジナル。参考の音の雰囲気に合わせて合成）
// 「デンッ」：重い低音＋太い中音＋金属っぽい「チン」。n連続目で1〜4は少しずつ高く、5からは「デデンッ、デデン！」
function den(n,at=0,vol=1){
  const k=Math.pow(2,(Math.max(1,Math.min(n,4))-1)*2/12),r=82.41*k; // E2から全音ずつ上がる
  // 低いドンッ（地響き）＋中低音の太い和音。高い音はほとんど入れない
  tone(r*.72,.95,{type:"sine",vol:.8*vol,at,slide:.6,attack:.003});
  tone(r*1.44,.5,{type:"sine",vol:.35*vol,at,slide:.7,attack:.003});
  chord(r*3,[0,5],.75,{type:"triangle",vol:.36*vol,at,lp:1100,attack:.004});
  chord(r*3,[0,5],.6,{type:"sawtooth",vol:.13*vol,at,lp:1200,attack:.004,detune:8});
  noise(.03,{vol:.35*vol,at,from:3000,to:1500,q:.7});
  noise(.3,{vol:.45*vol,at,from:1300,to:60,q:.5,type:"lowpass"});
  noise(1.1,{vol:.07*vol,at:at+.08,from:500,to:40,q:.3,type:"lowpass"});
}
// 「デデンッ、デデン！」：E の重い和音を2回ずつ。最後は長く響かせる
function dedeen(at=0){
  const E=82.41;
  [[0,.1,.7],[.12,.55,1],[.6,.1,.7],[.72,1.9,1]].forEach(([t,d,v])=>{const a=at+t,L=d>1;
    tone(E*.75,Math.max(.25,d*.6),{type:"sine",vol:.5*v,at:a,slide:.6,attack:.003});
    chord(E,[0,12,19,24],d,{type:"sawtooth",vol:.16*v,at:a,lp:L?3000:2400,attack:.004});
    chord(E*2,[0,7,12],d,{type:"square",vol:.07*v,at:a,lp:1500,attack:.004,detune:10});
    tone(659.25,d*(L?1:.8),{type:"triangle",vol:.26*v,at:a,attack:.004});tone(987.77,d*(L?1:.8),{type:"triangle",vol:.18*v,at:a,attack:.004});
    noise(.04,{vol:.4*v,at:a,from:4000,to:1500,q:.6});noise(L?.9:.25,{vol:.4*v,at:a,from:1500,to:50,q:.5,type:"lowpass"})});
  noise(2.6,{vol:.06,at:at+.75,from:700,to:40,q:.3,type:"lowpass"});
}
// 素材の音（se/den.mp3・se/dedeen.mp3）。読めないときは上の合成音を鳴らす
const SMP={};
function loadSmp(name){if(SMP[name])return SMP[name];const c=ac();if(!c)return null;
  const s=SMP[name]={};s.p=fetch("se/"+name+".mp3").then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>new Promise((ok,ng)=>c.decodeAudioData(b,ok,ng))).then(buf=>(s.buf=buf)).catch(()=>{s.bad=1});return s}
function playSmp(name,rate){const c=ac();if(!c)return true;if(muted)return true;const s=loadSmp(name);if(!s||s.bad)return false;
  const go=buf=>{const src=c.createBufferSource();src.buffer=buf;src.playbackRate.value=rate||1;src.connect(master);src.start()};
  if(s.buf)go(s.buf);else s.p.then(b=>{if(b)go(b)});return true}
addEventListener("pointerdown",()=>{if(ac()){loadSmp("den");loadSmp("dedeen")}},{once:true,passive:true});
function hitSound(n){
  if(n>=5){if(!playSmp("dedeen"))dedeen();return}
  if(!playSmp("den",Math.pow(2,(Math.max(1,n)-1)*2/12)))den(n); // 1〜4連続で全音ずつ高く
}
// 銃声
function gun(at=0){noise(.09,{vol:.7,at,from:5000,to:900,q:.4});noise(.35,{vol:.35,at,from:1500,to:80,q:.5,type:"lowpass"});tone(90,.25,{type:"sine",vol:.5,at,slide:.4,attack:.001});noise(.03,{vol:.4,at,from:10000,to:8000,type:"highpass"})}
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
  ace:(n)=>{const r=82.41;
    [[0,0,.7],[.14,0,.8],[.46,0,.9],[.6,0,1]].forEach(([at,s,v],i)=>{const last=i===3;
      tone(r*.66,last?.9:.4,{type:"sine",vol:.9*v,at,slide:.55,attack:.002});tone(r,.3,{type:"triangle",vol:.45*v,at,slide:.8,attack:.002});
      chord(r*4,[0,7,12],last?1.4:.18,{type:"square",vol:.055*v,at,lp:last?3200:2400,attack:.002});
      chord(r*2,[0,7],last?1.2:.2,{type:"sawtooth",vol:.08*v,at,lp:1500,attack:.002});
      noise(.07,{vol:.5*v,at,from:7000,to:2500,q:.6});noise(last?.8:.25,{vol:.28*v,at,from:1400,to:50,q:.5,type:"lowpass"})});
    // 最後の「ン！」のあとに残る鐘のような響き
    [[329.6,.08],[659.3,.07],[987.8,.03]].forEach(([f,v])=>{tone(f,1.9,{type:"sine",vol:v,at:.6,attack:.004});tone(f*1.004,1.9,{type:"triangle",vol:v*.5,at:.6,attack:.004})});
    noise(1.6,{vol:.07,from:12000,to:5000,type:"highpass",at:.62})},
  hit2:(n)=>hitSound(n),
  gun:(n=3)=>{for(let i=0;i<n;i++)gun(i*.11)},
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
// シングル用：落ち着いたBGM（92BPM、Cmaj7-Am7-Fmaj7-G）
const PROG2=[[48,[0,4,7,11]],[45,[0,3,7,10]],[41,[0,4,7,11]],[43,[0,4,7,9]]];
function calmTick(){
  const c=ac();if(!c)return;const st=60/92/4;
  while(bgmNext<c.currentTime+.25){
    const i=bgmStep%64,bar=Math.floor(i/16)%4,[root,ch]=PROG2[bar],mf=n=>440*Math.pow(2,(n-69)/12),at=bgmNext-c.currentTime,s16=i%16;
    if(!muted){
      if(s16===0||s16===10)tone(70,.25,{type:"sine",vol:.28,at,slide:.5,attack:.003});
      if(s16===4||s16===12)noise(.06,{vol:.06,at,from:3000,to:2000,q:2});
      if(s16%4===2)noise(.03,{vol:.025,at,from:9000,to:7000,q:1.5,type:"highpass"});
      if(s16===0||s16===8)tone(mf(root-12),st*7,{type:"sine",vol:.16,at,attack:.02});
      if(s16===0)ch.forEach(n=>tone(mf(root+12+n),st*15,{type:"triangle",vol:.025,at,lp:1800,attack:.25}));
      const arp=[0,2,1,3,2,1,3,2][(s16>>1)%8];if(s16%2===0)tone(mf(root+24+ch[arp]),st*1.6,{type:"sine",vol:.035,at,attack:.01});
    }
    bgmStep++;bgmNext+=st;
  }
}
function bgm(on,kind){
  if(on){if(bgmT&&bgmK===(kind||"b"))return;clearInterval(bgmT);bgmT=null;const c=ac();if(!c)return;bgmK=kind||"b";bgmNext=c.currentTime+.08;bgmStep=0;bgmT=setInterval(bgmK==="single"?calmTick:bgmTick,50)}
  else{clearInterval(bgmT);bgmT=null;bgmK=null;level(0)}
}
let bgmK=null;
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
function level(n){lvl=n||0} // 画面のふちの演出はなし（BGMだけ厚くなる）
function edgePulse(){if(reduce)return;const f=document.createElement("div");f.className="fx-edge";layer().append(f);f.animate([{opacity:.9},{opacity:0}],{duration:600}).onfinish=()=>f.remove()}
function flash(color){const f=document.createElement("div");f.className="fx-flash";f.style.background=color||"rgba(255,60,60,.35)";layer().append(f);f.animate([{opacity:1},{opacity:0}],{duration:450}).onfinish=()=>f.remove()}
function big(text,cls,ms=1200){const n=document.createElement("div");n.className="fx-big "+(cls||"");n.textContent=text;layer().append(n);
  n.animate([{transform:"translate(-50%,-50%) scale(3)",opacity:0},{transform:"translate(-50%,-50%) scale(.85)",opacity:1,offset:.14},{transform:"translate(-50%,-50%) scale(1.08)",opacity:1,offset:.24},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.32},{transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.75},{transform:"translate(-50%,-50%) scale(.9)",opacity:0}],{duration:reduce?600:ms}).onfinish=()=>n.remove()}
// VALORANT風：画面を斜めに切る光の線と、ヒットマーカー
function slash(x,y){if(reduce)return;const L=layer();
  [[-18,0,7,1],[-18,-26,2,.8],[-18,24,2,.8]].forEach(([deg,off,h,o],i)=>{const s=document.createElement("div");s.className="fx-slash";s.style.left=x+"px";s.style.top=(y+off)+"px";s.style.height=h+"px";L.append(s);
    s.animate([{transform:`translate(-50%,-50%) rotate(${deg}deg) scaleX(0)`,opacity:o},{transform:`translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`,opacity:o,offset:.25},{transform:`translate(-50%,-50%) rotate(${deg}deg) scaleX(1) scaleY(.2)`,opacity:0}],{duration:520+i*60,delay:i*40,easing:"cubic-bezier(.2,.9,.3,1)"}).onfinish=()=>s.remove()});
  const h=document.createElement("div");h.className="fx-hm";h.style.left=x+"px";h.style.top=y+"px";h.innerHTML="<i></i><i></i><i></i><i></i>";L.append(h);
  h.animate([{transform:"translate(-50%,-50%) scale(1.8) rotate(0deg)",opacity:0},{transform:"translate(-50%,-50%) scale(1) rotate(0deg)",opacity:1,offset:.15},{transform:"translate(-50%,-50%) scale(1) rotate(0deg)",opacity:1,offset:.6},{transform:"translate(-50%,-50%) scale(.85) rotate(0deg)",opacity:0}],{duration:700}).onfinish=()=>h.remove();
  const fl=document.createElement("div");fl.className="fx-flash";fl.style.background="linear-gradient(105deg,transparent 35%,rgba(255,255,255,.35) 50%,transparent 65%)";L.append(fl);fl.animate([{opacity:1},{opacity:0}],{duration:300}).onfinish=()=>fl.remove()}
// 相手に先に正解されたとき：画面に弾の穴とひび
function bullets(n=3){if(reduce)return;const L=layer(),W=innerWidth,H=innerHeight;
  for(let i=0;i<n;i++){const b=document.createElement("div");b.className="fx-hole";
    b.style.left=(W*(.2+Math.random()*.6))+"px";b.style.top=(H*(.2+Math.random()*.55))+"px";b.style.setProperty("--r",(Math.random()*360)+"deg");
    b.innerHTML='<svg viewBox="-60 -60 120 120"><g stroke="rgba(255,255,255,.85)" stroke-width="1.4" fill="none">'+Array.from({length:7},(_,k)=>{const a=k/7*Math.PI*2+Math.random()*.5,r1=8,r2=30+Math.random()*28,m=(r1+r2)/2,j=(Math.random()-.5)*8;return `<path d="M${Math.cos(a)*r1} ${Math.sin(a)*r1}L${Math.cos(a)*m+j} ${Math.sin(a)*m-j}L${Math.cos(a)*r2} ${Math.sin(a)*r2}"/>`}).join("")+'<circle r="15" stroke="rgba(255,255,255,.5)"/></g><circle r="7" fill="#0b0f18" stroke="#fff" stroke-width="1.5"/></svg>';
    L.append(b);b.animate([{opacity:0,transform:"translate(-50%,-50%) scale(1.4) rotate(var(--r))"},{opacity:1,transform:"translate(-50%,-50%) scale(1) rotate(var(--r))",offset:.06},{opacity:1,transform:"translate(-50%,-50%) scale(1) rotate(var(--r))",offset:.7},{opacity:0,transform:"translate(-50%,-50%) scale(1) rotate(var(--r))"}],{duration:1300,delay:i*110,fill:"backwards"}).onfinish=()=>b.remove()}}
// 体力バーの近くに出す小さい文字（相手の連続正解など）
function chipText(el,text){if(!el)return;const r=el.getBoundingClientRect(),n=document.createElement("div");n.className="fx-chip";n.textContent=text;n.style.left=(r.left+r.width/2)+"px";n.style.top=(r.bottom+4)+"px";layer().append(n);
  n.animate([{transform:"translate(-50%,0) scale(.4)",opacity:0},{transform:"translate(-50%,0) scale(1.15)",opacity:1,offset:.15},{transform:"translate(-50%,0) scale(1)",opacity:1,offset:.7},{transform:"translate(-50%,8px) scale(1)",opacity:0}],{duration:1600}).onfinish=()=>n.remove()}
window.FX={slash,bullets,chipText,SFX,bgm,setMute,isMuted:()=>muted,shoot,popNum,shake,flash,big,burst,rays,shock,stars,pillar,shards,level,edgePulse};
})();
