// GEO STUDY 本体
{
const $=id=>document.getElementById(id);
// 国旗の画像：flags.js にまとめたものを使う（読めなかったときだけファイルを使う）
const flagCache={};
const flagURL=a=>{const s=window.FLAGS&&window.FLAGS[a];if(s)return flagCache[a]||(flagCache[a]="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(s));return (a<"kr"?"flags1/":"flags2/")+a+".svg"};
const ROUND=10, DAILY=5;
const PD=window.PlateDraw;
const C=window.COUNTRIES.map(([a,id,ja,reg,drive,tip])=>({a,id,ja,reg,drive,tip}));
const byA=new Map(C.map(c=>[c.a,c]));
const byNum=new Map(C.filter(c=>c.id).map(c=>[c.id,c.a]));
// 小さい国・島は点で表示（タップしやすくする）
const TINY=new Set(["ad","mc","sm","li","mt","sg","hk","mo","gi","cx","je","im","cw","vi","gu","mp","as","st","lu"]);
const PTS={gi:[-5.35,36.14],cx:[105.63,-10.49]};
// 収録外で、国名を出さない地域
const NOLABEL=new Set(["Antarctica","Siachen Glacier","Indian Ocean Ter.","Heard I. and McDonald Is.","Fr. S. Antarctic Lands","Br. Indian Ocean Ter."]);

// ナンバー編の問題一覧（国×型）。見た目が同じ組み合わせはどれを選んでも正解
const PQ=[];
for(const c of C){(window.PLATES[c.a]||[]).forEach((v,i)=>{
  const front=v.f==="same"?v.r:v.f;
  PQ.push({m:"plate",a:c.a,i,v,front,key:PD.lookKey(v.r)+"|"+PD.lookKey(front)});
})}
const sameLook=new Map();
for(const q of PQ){if(!sameLook.has(q.key))sameLook.set(q.key,new Set());sameLook.get(q.key).add(q.a)}
const FQ=C.map(c=>({m:"flag",a:c.a}));

const MODES={flag:{name:"国旗編",q:"どこの国？",total:C.length},plate:{name:"ナンバー編",q:"どこの国のナンバー？",total:C.filter(c=>window.PLATES[c.a]).length},lang:{name:"文字・言語編",q:"どこの国の言葉？",total:0,unit:"問"}};

// 文字・言語編：選んだときだけデータを読み込む
let LQ=null;
const LANG_FILES=["lang-eu.js","lang-as.js","lang-rest.js"];
function loadLang(){
  if(LQ)return Promise.resolve();
  if(loadLang.p)return loadLang.p;
  // 読み込む順番を固定する（順番が変わると、対戦で人によって問題がずれるため）
  window.LANG=[];
  loadLang.p=LANG_FILES.reduce((pr,f)=>pr.then(()=>new Promise((res,rej)=>{const sc=document.createElement("script");sc.src=f;sc.onload=res;sc.onerror=rej;document.head.append(sc)})),Promise.resolve())
    .then(()=>{
      LQ=[];
      for(const l of window.LANG||[])for(const [kind,text,expl,ov] of l.items){
        const set=new Set((ov||l.set).filter(a=>byA.has(a)));
        LQ.push({m:"lang",id:l.name+"|"+text,a:[...set][0],set,kind,text,expl,lang:l.name});
      }
      MODES.lang.total=new Set(LQ.flatMap(q=>[...q.set])).size;
    });
  loadLang.p.catch(()=>{loadLang.p=null});
  return loadLang.p;
}
const missKey=q=>q.m==="lang"?q.id:q.a;

// 記録（このブラウザの中だけに保存）
let store={col:{flag:[],plate:[]},best:{flag:{combo:0,score:0},plate:{combo:0,score:0}},miss:{flag:{},plate:{}},daily:{}};
try{
  const s=JSON.parse(localStorage.getItem("kuniate-v2")||"null");
  if(s)store=Object.assign(store,s);
  else{const o=JSON.parse(localStorage.getItem("kuniate-flag-v1")||"null");
    if(o){store.col.flag=o.got||[];store.best.flag={combo:o.bestCombo||0,score:o.bestScore||0}}}
}catch(e){}
store.miss=store.miss||{};
for(const m of Object.keys(MODES)){store.col[m]=store.col[m]||[];store.best[m]=store.best[m]||{combo:0,score:0};store.miss[m]=store.miss[m]||{}}
store.daily=store.daily||{};
// プロフィール用の成績
store.prof=Object.assign({n:0,ok:0,plays:0,wins:0,combo:0,c:{}},store.prof||{});
const PF=store.prof;
const ICONS=["🐼","🦊","🐯","🐸","🐧","🦉","🐙","🦁","🐨","🐳","🦄","🐻","🐰","🐱","🐶","🦖","🌏","🧭","✈️","🚗","🗺️","⭐","🔥","👑"];
if(!store.icon)store.icon="🌏";
function addHist(k,r,ok){store.hist=(store.hist||[]);const d=new Date();store.hist.unshift({k,r,ok:!!ok,d:`${d.getMonth()+1}/${d.getDate()}`});store.hist.length=Math.min(store.hist.length,5);save()}
function recAns(a,ok){if(!a)return;PF.n++;if(ok)PF.ok++;const c=PF.c[a]||(PF.c[a]=[0,0]);c[0]++;if(ok)c[1]++}
const save=()=>{try{localStorage.setItem("kuniate-v2",JSON.stringify(store))}catch(e){}};
const weak=m=>Object.keys(store.miss[m]).filter(a=>store.miss[m][a]>=2);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};

let mode="flag";
const svg=d3.select("#map"),root=svg.append("g");
let feats=[],featByA=new Map(),proj,path,W=0,H=0,K=1,coastMesh=null;
// 動かしている間は位置だけ変える。指を離したら線の太さ・国名・地図の細かさ・画面外の国を整える
let zEndT=0;
const zoom=d3.zoom().scaleExtent([1,16]).on("zoom",e=>{root.attr("transform",e.transform);K=e.transform.k}).on("end",()=>{clearTimeout(zEndT);zEndT=setTimeout(settle,30)});
function settle(){
  const t=d3.zoomTransform(svg.node());K=t.k;
  root.style("--iz",1/K);
  setLOD(K<2.2?0:1);cull(t);sizeMarkers();placeLabels();
  root.select(".grat").style("display",K>=3?"none":null); // 経緯線は拡大時にとても重くなるので隠す
}
// 地図の細かさ：0＝粗い（世界全体）、1＝細かい（拡大時）
let LOD=-1;
function setLOD(l){if(l===LOD)return;LOD=l;for(const n of landNodes)n.setAttribute("d",l?n.__hi:n.__lo)}
// 画面の外の国は描かない（大きく拡大したときだけ）
function cull(t){
  const mw=W/t.k,mh=H/t.k; // 動かしても切れないよう、画面1枚分の余白をとる
  const x0=-t.x/t.k-mw,y0=-t.y/t.k-mh,x1=(W-t.x)/t.k+mw,y1=(H-t.y)/t.k+mh,on=t.k>=2.2;
  for(const n of landNodes){const b=n.__bb,vis=!on||!(b[1][0]<x0||b[0][0]>x1||b[1][1]<y0||b[0][1]>y1);if(vis!==n.__vis){n.__vis=vis;n.style.display=vis?"":"none"}}
}
// 点をまびいて粗い地図を作る（画面上で tol ピクセルより近い点は省く）
function thinPath(tol){
  const t2=tol*tol;
  return d3.geoPath({stream:s=>proj.stream({
    point(x,y){if(this.f||(x-this.x)*(x-this.x)+(y-this.y)*(y-this.y)>=t2){this.f=0;this.x=x;this.y=y;s.point(x,y)}},
    lineStart(){this.f=1;s.lineStart()},lineEnd(){s.lineEnd()},
    polygonStart(){s.polygonStart()},polygonEnd(){s.polygonEnd()},sphere(){s.sphere()}})});
}
let landNodes=[];
svg.call(zoom).on("dblclick.zoom",null);

let st={playing:false,locked:false,kind:"normal",base:"flag",qs:[],i:0,score:0,combo:0,max:0,news:0,res:[]};

function largestPart(f){
  if(f.geometry.type!=="MultiPolygon")return f;
  let best=null,ba=-1;
  for(const p of f.geometry.coordinates){const g={type:"Polygon",coordinates:p};const a=d3.geoArea(g);if(a>ba){ba=a;best=g}}
  return {type:"Feature",geometry:best};
}

function draw(){
  const box=$("box");W=box.clientWidth;H=box.clientHeight;
  if(!W||!H)return; // ホーム画面では地図を隠しているので描かない
  svg.attr("viewBox",`0 0 ${W} ${H}`);
  proj=d3.geoNaturalEarth1().fitExtent([[6,6],[W-6,H-6]],{type:"Sphere"});
  path=d3.geoPath(proj);
  root.selectAll("*").remove();
  mapDefs();
  root.append("path").attr("class","sphere").attr("d",path({type:"Sphere"}));
  root.append("path").attr("class","grat").attr("d",path(d3.geoGraticule10()));
  if(false&&coastMesh)root.append("path").attr("class","coast").attr("d",path(coastMesh));
  const lo=thinPath(0.9);
  landNodes=root.append("g").attr("class","land").selectAll("path.c").data(feats).join("path")
    .attr("class",f=>byNum.get(f.id)?"c":"c out")
    .each(function(f){this.__hi=path(f);this.__lo=lo(f)||this.__hi;this.__bb=path.bounds(f);this.__vis=true})
    .attr("data-a",f=>byNum.get(f.id)||"").attr("data-f",f=>f.id||f.properties.name)
    .on("click",(e,f)=>pick(byNum.get(f.id)||null,outName(f),f.id||f.properties.name)).nodes();
  LOD=-1;
  const mk=C.filter(c=>TINY.has(c.a)).map(c=>{
    const f=featByA.get(c.a);
    const p=PTS[c.a]||d3.geoCentroid(f?largestPart(f):null);
    return {c,xy:proj(p)};
  });
  const g=root.selectAll("g.mk").data(mk).join("g").attr("class","mk").attr("data-a",d=>d.c.a)
    .attr("transform",d=>`translate(${d.xy[0]},${d.xy[1]})`)
    .on("click",(e,d)=>{e.stopPropagation();pick(d.c.a,null,null)});
  g.append("circle").attr("class","hit");
  g.append("circle").attr("class","dot");
  // 国名ラベル：拡大するほど、大きい国から順に表示。収録外の国は薄く
  const lb=[];
  for(const c of C){
    const f=featByA.get(c.a);
    if(TINY.has(c.a)){const p=PTS[c.a]||d3.geoCentroid(largestPart(f));lb.push({name:c.ja,xy:proj(p),area:0,tiny:1});continue}
    if(!f)continue;
    const part=largestPart(f);lb.push({name:c.ja,xy:proj(d3.geoCentroid(part)),area:path.area(part)});
  }
  for(const f of feats){
    if(byNum.get(f.id)||NOLABEL.has(f.properties.name))continue;
    const part=largestPart(f);lb.push({name:outName(f),xy:proj(d3.geoCentroid(part)),area:path.area(part),out:1});
  }
  const pri=d=>d.tiny?-1:d.area*(d.out?0.4:1);lb.sort((a,b)=>pri(b)-pri(a));
  root.append("g").attr("class","pins");root.append("g").attr("class","rings");
  lblNodes=root.selectAll("text.lbl").data(lb).join("text").attr("class",d=>d.out?"lbl out":"lbl")
    .attr("text-anchor",d=>d.tiny?"start":"middle").text(d=>d.name).nodes();
  svg.call(zoom.translateExtent([[-W*.3,-H*.3],[W*1.3,H*1.3]]).extent([[0,0],[W,H]]));
  svg.call(zoom.transform,homeT());
  paint();settle();
}
// 海の波模様・陸のグラデーション・光の効果
function mapDefs(){
  if(svg.select("defs").size())return;
  const d=svg.insert("defs",":first-child");
  // 海：中心が明るい紺のグラデーション（模様なしで軽く）
  const sg=d.append("radialGradient").attr("id","seaG").attr("cx","50%").attr("cy","42%").attr("r","70%");
  [["0","#34557f"],["0.6","#22395d"],["1","#172843"]].forEach(([o,c])=>sg.append("stop").attr("offset",o).attr("stop-color",c));
}
// 地図で国をえらぶ（GUESSで決定）
let sel=null;
function canPick(){
  if(B&&B.on){if(B.qdone||B.me.out||B.locked.has(B.me))return false;const t=bEl();return t>=0&&t<=QT&&(B.rt?B.qs!==undefined:!!B.t0)}
  return st.playing&&!st.locked;
}
function pick(a,eng,fid){
  if(!canPick())return;
  sel={a,eng,fid};
  root.selectAll(".sel").classed("sel",false);
  if(a)root.selectAll(`[data-a="${a}"]`).classed("sel",true);else root.selectAll("path.c").filter(function(){return this.dataset.f==String(fid)}).classed("sel",true);
  const name=a?byA.get(a).ja:(eng||"収録外の国");
  $("guessLbl").innerHTML="";const b=document.createElement("b");b.textContent=name;$("guessLbl").append("選択中：",b);
  $("guessBtn").disabled=false;FX.SFX.tap();
}
function clearSel(){sel=null;root.selectAll(".sel").classed("sel",false);$("guessLbl").textContent="国をえらんでください";$("guessBtn").disabled=true}
function doGuess(){if(!sel||!canPick())return;const s=sel;clearSel();answer(s.a,s.eng,s.fid)}
// 国の地図上の位置（ピンや光の輪に使う）
function posOf(a,fid){
  if(a){if(PTS[a])return proj(PTS[a]);const f=featByA.get(a);return f?proj(d3.geoCentroid(largestPart(f))):null}
  const f=feats.find(x=>String(x.id||x.properties.name)===String(fid));return f?proj(d3.geoCentroid(largestPart(f))):null;
}
const PINC=["#f6d98c","#6fd3c6","#ff8a8e","#a9b8ff"];
function addPin(name,a,fid,color,ok){
  const xy=posOf(a,fid);if(!xy)return;
  const g=root.select("g.pins").append("g").attr("class","pin").attr("transform",`translate(${xy[0]},${xy[1]})`);
  g.append("circle").attr("fill",ok?"#f6d98c":color);
  g.append("text").text(name+(ok?" ○":" ×"));
  sizeMarkers();
}
function clearPins(){root.select("g.pins").selectAll("*").remove()}
// 正解した国に光の輪を広げる
function pulseAt(a,mine){
  const xy=posOf(a);if(!xy)return;
  for(let i=0;i<3;i++){
    const c=root.select("g.rings").append("circle").attr("class","ring").attr("cx",xy[0]).attr("cy",xy[1]).attr("r",10/K).attr("stroke-width",2.5).style("transform-box","fill-box").style("transform-origin","center");
    c.node().animate([{transform:"scale(1)",opacity:1},{transform:"scale(7)",opacity:0}],{duration:1300,delay:i*220,easing:"cubic-bezier(.2,.6,.3,1)",fill:"forwards"}).onfinish=()=>c.remove();
  }
  try{const pt=svg.node().createSVGPoint();pt.x=xy[0];pt.y=xy[1];const sp=pt.matrixTransform(root.node().getScreenCTM());if(mine)FX.slash(sp.x,sp.y)}catch(e){}
}
function outName(f){const N=window.NAMES_OUT||{};return N[f.id]||N[f.properties.name]||f.properties.name}
// 最初の表示：スマホでも世界が大きく見えるよう、高さに合わせて拡大
function homeT(){
  const [[x0,y0],[x1,y1]]=path.bounds({type:"Sphere"});
  const k=Math.max(1,Math.min(3,(H*0.8)/(y1-y0)));
  const cy=st.playing?H/2:H*0.3;
  return d3.zoomIdentity.translate(W/2,cy).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2);
}
function sizeMarkers(){
  root.selectAll("g.mk .dot").attr("r",Math.min(6,2.2*Math.sqrt(K))/K);
  root.selectAll("g.mk .hit").attr("r",9/K);
  root.selectAll("g.pin circle").attr("r",5.5/K);
  root.selectAll("g.pin text").attr("x",8/K).attr("y",4/K).attr("font-size",12/K).attr("stroke-width",3/K);
}
// 国名の配置：大きい国から順に置き、ほかの国名と重なるものは隠す
let lblNodes=[],lblRaf=0;
function sizeLabels(){if(!lblRaf)lblRaf=requestAnimationFrame(()=>{lblRaf=0;placeLabels()})}
function placeLabels(){
  const fs=12/K,pad=fs*0.25,boxes=[],t=d3.zoomTransform(svg.node());
  const vx0=-t.x/t.k-60/K,vy0=-t.y/t.k-30/K,vx1=(W-t.x)/t.k+60/K,vy1=(H-t.y)/t.k+30/K; // 画面の外の国名は出さない
  for(const n of lblNodes){
    const d=n.__data__;
    let show=(d.tiny?K>=8:(d.area*K*K>2200||K>=11))&&d.xy[0]>vx0&&d.xy[0]<vx1&&d.xy[1]>vy0&&d.xy[1]<vy1;
    const w=d.name.length*fs*0.95,x=d.tiny?d.xy[0]+8/K:d.xy[0],y=d.xy[1]+4/K;
    const b=[d.tiny?x:x-w/2,y-fs,d.tiny?x+w:x+w/2,y+fs*0.2];
    if(show&&boxes.some(o=>b[0]<o[2]+pad&&b[2]>o[0]-pad&&b[1]<o[3]+pad&&b[3]>o[1]-pad))show=false;
    if(show)boxes.push(b);
    n.setAttribute("display",show?"inline":"none");
    if(show){n.setAttribute("font-size",fs);n.setAttribute("stroke-width",3/K);n.setAttribute("x",x);n.setAttribute("y",y)}
  }
}
function paint(){
  const got=new Set(store.col[mode]);
  root.selectAll("path.c").classed("got",function(){return got.has(this.dataset.a)});
  root.selectAll("g.mk").classed("got",d=>got.has(d.c.a));
  sizeMarkers();
}
function clearMarks(){root.selectAll(".right,.wrong").classed("right",false).classed("wrong",false)}
function mark(a,cls){root.selectAll(`[data-a="${a}"]`).classed(cls,true)}

function focus(a){
  const f=featByA.get(a);let x,y,k;
  if(f&&!TINY.has(a)){
    const [[x0,y0],[x1,y1]]=path.bounds(largestPart(f));
    k=Math.min(8,0.55/Math.max((x1-x0)/W,(y1-y0)/H));x=(x0+x1)/2;y=(y0+y1)/2;
  }else{
    const p=PTS[a]||d3.geoCentroid(largestPart(f));[x,y]=proj(p);k=10;
  }
  k=Math.max(1.5,k);
  // 結果シートに隠れないよう少し上に寄せる
  const t=d3.zoomIdentity.translate(W/2,H*0.38).scale(k).translate(-x,-y);
  svg.transition().duration(700).call(zoom.transform,t);
}

function shuffle(a,rnd=Math.random){for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// 日付から決まる乱数（同じ日はみんな同じ問題）
function seeded(str){let h=1779033703;for(const ch of str){h=Math.imul(h^ch.charCodeAt(0),3432918353);h=h<<13|h>>>19}
  return ()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296}}

// kind: normal（通常10問）/ review（苦手だけ）/ daily（今日の5問）
function start(kind,m){
  if(kind){st.kind=kind}
  if(m)st.base=m;
  if(st.kind!=="daily"&&st.base==="lang"&&!LQ){loadLang().then(()=>start(),()=>alertLoad());return}
  PF.plays++;save();
  let qs;
  if(st.kind==="daily"){qs=shuffle(FQ.concat(PQ),seeded("kuniate-"+today())).slice(0,DAILY)}
  else{
    let pool=st.base==="flag"?FQ.slice():st.base==="plate"?PQ.slice():LQ.slice();
    if(st.kind==="review"){const w=new Set(weak(st.base));pool=pool.filter(q=>w.has(missKey(q)))}
    qs=shuffle(pool).slice(0,ROUND);
  }
  if(!qs.length)return home();
  Object.assign(st,{playing:true,locked:false,qs,i:0,score:0,combo:0,max:0,news:0,res:[]});
  document.body.classList.remove("home");
  hidePanels();$("next").hidden=false;$("hud").hidden=true;$("guessBar").hidden=false;FX.bgm(true,"single");
  $("qbar").hidden=false;$("qno").hidden=false;$("combo").hidden=false;
  showQ();
}
function plateBox(label,p){
  return `<div class="pl">${p?PD.drawPlate(p):`<div class="noplate">ナンバーなし</div>`}<span>${label}</span></div>`;
}
// 問題の表示（シングルと対戦で共通）
function renderQ(q){
  mode=q.m;
  $("qbar").classList.toggle("tall",mode!=="flag");
  $("qq").textContent=MODES[mode].q;
  const box=$("qimg");
  if(mode==="flag"){box.className="qimg";box.innerHTML=`<img class="flag" src="${flagURL(q.a)}" alt="この国旗はどこの国？">`}
  else if(mode==="lang"){box.className="qimg";box.innerHTML=signHTML(q)}
  else if(q.v.f==="same"){box.className="qimg one";box.innerHTML=plateBox("前・後ろ 同じ",q.v.r)}
  else{box.className="qimg";box.innerHTML=plateBox("前",q.front)+plateBox("後ろ",q.v.r)}
}
function showQ(){
  const q=st.qs[st.i];st.locked=false;clearMarks();clearSel();
  mode=q.m;
  $("ttl").textContent=st.kind==="daily"?"今日の5問":MODES[mode].name+(st.kind==="review"?"（復習）":"");
  renderQ(q);
  $("qno").textContent=`${st.i+1} / ${st.qs.length}`;
  $("combo").textContent=`${st.combo} コンボ`;
  $("sheet").classList.remove("on","good");
  requestAnimationFrame(()=>{draw()});
}
function answer(a,engName,fid){
  if(B&&B.on)return bAnswer(a,fid);
  if(!st.playing||st.locked)return;
  st.locked=true;
  const q=st.qs[st.i];
  const set=mode==="flag"?new Set([q.a]):mode==="plate"?sameLook.get(q.key):q.set;
  const ok=set.has(a);
  for(const c of set)mark(c,"right");
  st.res.push(ok);recAns(q.a,ok);
  let isNew=false;
  const shown=ok?a:q.a; // 正解のときは、タップした国の解説を出す
  if(ok){
    st.score++;st.combo++;st.max=Math.max(st.max,st.combo);
    if(!store.col[mode].includes(a)){store.col[mode].push(a);isNew=true;st.news++}
    if(st.kind==="review")delete store.miss[mode][missKey(q)]; // 復習で正解したら苦手リストから外す
    const cb=$("combo");cb.classList.remove("bump");void cb.offsetWidth;cb.classList.add("bump");
    FX.SFX.hit2(st.combo);FX.flash("rgba(255,225,140,.4)");
    if(st.combo>=2)setTimeout(()=>streakFx(st.combo),550);
    if(st.combo===5||st.combo===10)confetti(st.combo===10);
  }else{
    st.combo=0;if(a)mark(a,"wrong");
    FX.SFX.wrong();FX.flash();FX.shake($("app"),1.2);
    store.miss[mode][missKey(q)]=(store.miss[mode][missKey(q)]||0)+1;
  }
  if(st.kind==="normal"){const b=store.best[mode];b.combo=Math.max(b.combo,st.max)}
  PF.combo=Math.max(PF.combo,st.max);
  save();
  $("combo").textContent=`${st.combo} コンボ`;FX.level(st.combo);
  const c=byA.get(shown);
  $("mark").textContent=ok?"○":"×";$("mark").className="mark "+(ok?"o":"x");
  $("rflag").src=flagURL(shown);
  $("rname").textContent=c.ja;
  if(isNew){const s=document.createElement("span");s.className="new";s.textContent="NEW";$("rname").append(s)}
  $("rdrive").textContent=c.drive==="L"?"左側通行":"右側通行";
  const memo=$("rmemo");
  if(mode==="flag"){
    $("rtip").textContent=c.tip.replace(/^(左|右)側通行。/,"");memo.hidden=true;$("rsame").textContent="";
  }else if(mode==="lang"){
    $("rtip").textContent=q.expl.includes("「")?`${q.lang}：${q.expl}`:`「${q.text}」は${q.lang}で「${q.expl.replace(/。$/,"").split("。")[0]}」。${q.expl.split("。").slice(1).join("。")}`;memo.hidden=true;
    const others=[...set].filter(x=>x!==shown).map(x=>byA.get(x).ja);
    $("rsame").textContent=others.length?`ほかに正解の国：${others.join("、")}`:"";
  }else{
    // 解説は出題した型で書く（見た目は同じ）
    const v=q.v;
    let d="後ろ："+PD.describe(v.r);
    d+=v.f==="same"?"（前も同じ）":v.f===null?"／前：ナンバーなし":"／前："+PD.describe(v.f);
    $("rtip").textContent=d;
    memo.hidden=false;memo.querySelector("span").textContent=v.m||"";
    if(v.u){const u=document.createElement("span");u.className="unsure";u.textContent="※情報確認中";memo.querySelector("span").append(u)}
    const others=[...set].filter(x=>x!==shown).map(x=>byA.get(x).ja);
    $("rsame").textContent=others.length?`同じ見た目の国（どれでも正解）：${others.join("、")}`:"";
  }
  const yours=a?(byA.get(a)?.ja||engName||"収録外の国"):(engName?engName+"（収録外）":"収録外の国");
  $("ryours").textContent=ok?"":`あなたの答え：${yours}`;
  $("next").disabled=false;$("next").textContent=st.i+1>=st.qs.length?"結果を見る":"次へ";
  $("sheet").classList.add("on");$("sheet").classList.toggle("good",ok);
  focus(shown); // 表示している国とズームする国をそろえる
  if(ok)setTimeout(()=>pulseAt(shown,true),760);
  setTimeout(paint,50);
}
function next(){
  st.i++;
  if(st.i>=st.qs.length)return finish();
  showQ();
}
function shareText(r,date){return `GEO STUDY 今日の5問 ${date.replaceAll("-","/")}\n${r.filter(Boolean).length}/${r.length} ${r.map(x=>x?"🟩":"🟥").join("")}`}
function finish(){
  st.playing=false;$("sheet").classList.remove("on");clearMarks();FX.bgm(false);
  const n=st.qs.length;let rec=false;
  if(st.kind==="normal"){const b=store.best[mode];rec=st.score>b.score;b.score=Math.max(b.score,st.score)}
  const sh=$("share");sh.hidden=true;
  if(st.kind==="daily"){
    const d=today();
    if(!store.daily[d])store.daily[d]=st.res.slice(); // 共有するのは、その日の最初の結果
    $("shareTxt").textContent=shareText(store.daily[d],d);$("copyBtn").textContent="結果をコピー";sh.hidden=false;
  }
  save();
  addHist(st.kind==="daily"?"今日の5問":st.kind==="review"?MODES[mode].name+"・復習":MODES[mode].name,`${st.score}/${n}`,st.score>=Math.ceil(n*.7));
  $("eScore").textContent=`${st.score} / ${n}`;
  $("eRec").textContent=rec?"ベスト得点 更新！":(st.kind==="review"?(weak(st.base).length?`苦手な国 あと${weak(st.base).length}か国`:"苦手な国 ぜんぶ克服！"):(st.max>=5?"ナイスコンボ！":""));
  $("eCombo").textContent=st.max;$("eNew").textContent=st.news;$("eGot").textContent=`${store.col[mode].length}`;
  $("againBtn").textContent=st.kind==="daily"?"もう一回（記録は最初の1回）":"もう一回";
  $("againBtn").hidden=st.kind==="review"&&!weak(st.base).length;
  $("qbar").hidden=true;$("guessBar").hidden=true;$("end").hidden=false;
  requestAnimationFrame(()=>{draw()});
}
function hidePanels(){for(const id of ["menu","title","end","online","bend"])$(id).hidden=true}
function toHome(panel){
  st.playing=false;mode="flag";leaveLobby();stopRematch();FX.level(0);
  hidePanels();$(panel).hidden=false;$("qbar").hidden=true;$("guessBar").hidden=true;$("hud").hidden=true;$("qno").hidden=true;$("combo").hidden=true;$("sheet").classList.remove("on");
  $("ttl").textContent="";
  document.body.classList.add("home");
  renderTitle();renderProf();
}
// トップのプロフィール
function renderProf(){
  $("pfIcon").textContent=store.icon;
  if(document.activeElement!==$("pfName"))$("pfName").value=store.name||"";
  $("pfRate").textContent=PF.n?Math.round(PF.ok/PF.n*100)+"%":"—";
  $("pfPlays").textContent=PF.plays;$("pfCombo").textContent=PF.combo;$("pfWins").textContent=PF.wins;
  const el=Object.entries(PF.c).filter(([a,c])=>c[0]>=3&&byA.get(a)).map(([a,c])=>({a,n:c[0],r:c[1]/c[0]}));
  const good=el.slice().sort((x,y)=>y.r-x.r||y.n-x.n).slice(0,3);
  const bad=el.filter(x=>!good.includes(x)).sort((x,y)=>x.r-y.r||y.n-x.n).slice(0,3);
  const row=x=>`<div class="pc1"><img src="${flagURL(x.a)}" alt=""><span>${escH(byA.get(x.a).ja)}</span><b>${Math.round(x.r*100)}%</b></div>`;
  const none='<div class="pfnone">データ集め中<br><small>3回以上出た国が表示されます</small></div>';
  $("pfGood").innerHTML=good.length?good.map(row).join(""):none;
  $("pfBad").innerHTML=bad.length?bad.map(row).join(""):none;
  const dr=store.daily[today()];
  $("hDailyS").textContent=dr?`今日の結果 ${dr.filter(Boolean).length}/${dr.length} ${dr.map(x=>x?"🟩":"🟥").join("")}`:"国旗とナンバーから毎日5問。まだ挑戦していません";
  const H=store.hist||[];
  $("hHist").innerHTML=H.length?H.map(h=>`<div class="hi"><span class="hd">${escH(h.d)}</span><span class="hk">${escH(h.k)}</span><span class="hr${h.ok?" ok":""}">${escH(h.r)}</span></div>`).join(""):'<div class="hnone">まだ記録がありません。遊ぶとここに直近5回が出ます</div>';
}
$("pfName").onchange=$("pfName").onblur=()=>{const v=$("pfName").value.trim().slice(0,10);if(v){store.name=v;save()}else $("pfName").value=store.name||""};
$("pfIcon").onclick=()=>{
  $("icGrid").innerHTML=ICONS.map(i=>`<button class="ic${i===store.icon?" on":""}">${i}</button>`).join("");
  $("iconPick").hidden=false;
};
$("icGrid").onclick=e=>{const b=e.target.closest(".ic");if(!b)return;store.icon=b.textContent;save();$("iconPick").hidden=true;renderProf()};
$("icClose").onclick=()=>{$("iconPick").hidden=true};
function home(){toHome("title")}
function menu(){FX.bgm(false);toHome("menu");try{history.replaceState(null,"",location.pathname)}catch(e){}}
function renderTitle(){
  for(const m of Object.keys(MODES)){
    const n=store.col[m].length,t=MODES[m].total,b=store.best[m],w=weak(m).length;
    $("s-"+m).textContent=`集めた国 ${n}${t?"/"+t:""}・ベスト ${b.score}/${ROUND}・最大コンボ ${b.combo}`;
    $("b-"+m).style.width=(t?n/t*100:0)+"%";
    const rv=$("r-"+m);rv.hidden=!w;rv.textContent=`苦手だけ復習（${w}${MODES[m].unit||"か国"}）`;
  }
  const d=today(),r=store.daily[d];
  $("s-daily").textContent=r?`今日の結果 ${r.filter(Boolean).length}/${r.length} ${r.map(x=>x?"🟩":"🟥").join("")}`:"国旗とナンバーから毎日5問。まだ挑戦していません";
  $("sTotal").textContent=C.length;
}
document.querySelectorAll("[data-back]").forEach(b=>b.onclick=menu);
const muteLbl=()=>{$("muteBtn").textContent=FX.isMuted()?"音 OFF":"音 ON";$("muteBtn").classList.toggle("off",FX.isMuted())};
$("muteBtn").onclick=()=>{FX.setMute(!FX.isMuted());muteLbl()};muteLbl();
$("goSingle").onclick=home;

// 文字・言語編の出題：文字はカード、文や単語は看板（国が分からない共通デザイン）
const escH=t=>String(t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function signHTML(q){
  if(q.kind==="c"||q.kind==="s")return `<div class="chartile${q.kind==="s"?" wide":""}">${escH(q.text)}</div>`;
  let h=0;for(const ch of q.text)h=(h*31+ch.charCodeAt(0))>>>0;
  const type=["shop","street","notice","guide"][h%4];
  return `<div class="sign sg-${type}"><span>${escH(q.text)}</span></div>`;
}
function alertLoad(){$("s-lang").textContent="読み込めませんでした。通信を確認して、もう一度押してください"}
// 紙吹雪（5コンボ・10コンボ）
function confetti(big){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const cv=document.createElement("canvas");cv.className="confetti";document.body.append(cv);
  const dpr=devicePixelRatio||1,w=innerWidth,h=innerHeight;cv.width=w*dpr;cv.height=h*dpr;
  const x=cv.getContext("2d");x.scale(dpr,dpr);
  const cols=["#ffd23f","#2fb9a5","#ff6b5b","#5aa9e6","#ffffff"];
  const ps=Array.from({length:big?160:90},()=>({x:w/2+(Math.random()-.5)*w*.3,y:h*.25,vx:(Math.random()-.5)*9,vy:-Math.random()*9-3,r:Math.random()*6+4,a:Math.random()*6,va:(Math.random()-.5)*.3,c:cols[Math.random()*cols.length|0]}));
  const t0=performance.now();
  (function f(t){
    const e=t-t0;x.clearRect(0,0,w,h);
    for(const p of ps){p.vy+=.25;p.x+=p.vx;p.y+=p.vy;p.a+=p.va;x.save();x.translate(p.x,p.y);x.rotate(p.a);x.fillStyle=p.c;x.globalAlpha=Math.max(0,1-e/1800);x.fillRect(-p.r/2,-p.r/4,p.r,p.r/2);x.restore()}
    if(e<1800)requestAnimationFrame(f);else cv.remove();
  })(t0);
}

// ===================== 対戦 =====================
// 削り合いの早押し：持ち点100、1問10秒。先に正解した人が「残り秒数×連続ボーナス」をほかの全員に与える
const HP0=100,QT=10,MISS=5,SHOW=10000,GRACE=700;
const CPUS=[{name:"CPU・やさしい",p:.55,mu:6.2},{name:"CPU・ふつう",p:.7,mu:4.8},{name:"CPU・つよい",p:.85,mu:3.4}];
const EDS={flag:"国旗",lang:"文字",plate:"ナンバー",mix:"ミックス"};
let B=null;
const f2=n=>n.toFixed(2);
function poolFor(ed){return ed==="flag"?FQ:ed==="plate"?PQ:ed==="lang"?LQ:FQ.concat(PQ,LQ)}
function setFor(q){return q.m==="flag"?new Set([q.a]):q.m==="plate"?sameLook.get(q.key):q.set}
const needLang=ed=>ed!=="flag"&&ed!=="plate"&&!LQ;
const makeSeq=(ed,seed)=>shuffle(poolFor(ed).slice(),seeded("b-"+ed+"-"+seed));
// 記録：1問ごとに「ミリ秒×2＋正解なら1」、答えていなければ -1
const encRec=r=>r.map(v=>v==null?-1:v).join(",");
const decRec=s=>String(s||"").split(",").filter(x=>x!=="").map(Number);
function recStats(r){const a=r.filter(v=>v>=0);if(!a.length)return {p:.5,mu:6};return {p:a.filter(v=>v%2).length/a.length,mu:a.reduce((s,v)=>s+Math.floor(v/2)/1000,0)/a.length}}
function cpuEv(c){if(Math.random()<.1)return null;return {t:Math.min(9.6,Math.max(1.1,c.mu+(Math.random()-.5)*3)),ok:Math.random()<c.p}}
function oppEv(p){
  const s=p.src;
  if(s.rec){const r=s.recA||(s.recA=decRec(s.rec));
    if(B.k<r.length){const v=r[B.k];return v<0?null:{t:Math.floor(v/2)/1000,ok:v%2===1}}
    return cpuEv(s.st||(s.st=recStats(r)));} // 記録が終わったあとは、その人の正解率と速さで続ける
  return cpuEv(s.cpu);
}
const chipEl=p=>document.querySelectorAll("#hpRow .pc")[B.players.indexOf(p)];
const newPlayer=(name,extra)=>Object.assign({name,hp:HP0,streak:0,out:false},extra||{});
function battleUI(){
  st.playing=true;document.body.classList.remove("home");
  hidePanels();$("qno").hidden=true;$("combo").hidden=true;$("next").hidden=true;
  $("hud").hidden=false;$("qbar").hidden=false;$("bSkip").hidden=true;$("guessBar").hidden=false;
  PF.plays++;save();
  FX.bgm(true);
}
// ---- ローカル対戦（CPU・ゴースト）----
async function startBattle(cfg){
  if(needLang(cfg.ed))await loadLang();
  const me=newPlayer(store.name||"あなた",{me:true});
  B=Object.assign({},cfg,{on:true,k:0,seq:makeSeq(cfg.ed,cfg.seed),rec:[],timers:[],me,
    players:[me].concat(cfg.opps.slice(0,3).map(o=>newPlayer(o.name,{src:o})))});
  battleUI();showQuestion();bCountIn();B.timers.push(setTimeout(bNext,CD));
}
function bClear(){for(const t of B.timers)clearTimeout(t);B.timers=[];clearInterval(B.tick)}
function showQuestion(){
  const q=B.seq[B.k%B.seq.length];
  Object.assign(B,{q,qdone:false,locked:new Set(),cd:4,hideOut:null});
  clearMarks();clearSel();clearPins();renderQ(q);$("ttl").textContent=`${B.label}・第${B.k+1}問`;
  $("sheet").classList.remove("on","good");$("next").hidden=true;$("btoast").textContent="";$("tbar").style.width="100%";
  renderHud();
}
function bNext(){
  bClear();showQuestion();$("qimg").style.visibility="";goFx();
  requestAnimationFrame(()=>{draw();
    B.t0=performance.now();
    for(const p of B.players){if(p.me||p.out)continue;const ev=oppEv(p);if(ev)B.timers.push(setTimeout(()=>bOpp(p,ev.ok),ev.t*1000))}
    B.tick=setInterval(bTick,50);
  });
}
const bEl=()=>B.rt?(srvNow()-B.qs)/1000:(B.t0?(performance.now()-B.t0)/1000:0);
function bTick(){
  const e=bEl();
  $("tbar").style.width=Math.max(0,Math.min(1,1-e/QT))*100+"%";
  $("tbar").classList.toggle("hurry",e>=QT-3);
  const r=Math.ceil(QT-e);
  if(e>=0&&r<=3&&r>0&&r<B.cd&&!B.qdone){B.cd=r;FX.SFX.beep(r===1);FX.big(String(r),"cd hurry",650);FX.edgePulse()}
  // 時間切れ：最後にえらんでいた国で自動的にGUESS
  if(e>=QT&&sel&&!B.qdone&&!B.me.out&&!B.locked.has(B.me)){const s=sel;clearSel();bAnswer(s.a,s.fid,QT)}
  if(B.rt)return rtTick(e);
  if(e>=QT)bTimeUp();
}
function bToast(t){const el=$("btoast");el.textContent=t;clearTimeout(B.toastT);B.toastT=setTimeout(()=>{el.textContent=""},1200)}
function fxMiss(p){
  FX.popNum(chipEl(p),"−"+f2(MISS),"miss");
  if(p.me){FX.SFX.wrong();FX.shake($("app"));FX.flash()}else bToast(`${p.name} ミス −${f2(MISS)}pt`);
}
function bAnswer(a,fid,tf){
  const me=B.me;
  if(B.qdone||me.out||B.locked.has(me))return;
  const t=tf!=null?tf:bEl();if(!(t>=0)||t>QT||(!B.rt&&!B.t0))return;
  const ok=setFor(B.q).has(a);
  B.rec[B.k]=Math.round(t*1000)*2+(ok?1:0);
  recAns(B.q.a,ok);save();
  if(B.rt)return rtSend(a,t,ok,fid);
  if(ok)return bResolve(me,t);
  bMiss(me);if(a)mark(a,"wrong");
}
function bOpp(p,ok){
  if(!B||!B.on||B.qdone||p.out||B.locked.has(p))return;
  const t=bEl();
  // 相手がえらんだ国を地図に出す（CPUのまちがいは、正解以外の国からえらぶ）
  const set=setFor(B.q),ci=B.players.indexOf(p);
  if(ok)addPin(p.name,[...set][0],null,PINC[ci%4],true);
  else if(p.src&&p.src.cpu){const pool=C.filter(c=>!set.has(c.a));addPin(p.name,pool[Math.random()*pool.length|0].a,null,PINC[ci%4],false)}
  if(ok)return bResolve(p,t);
  bMiss(p);
}
function bMiss(p){
  p.hp=Math.max(0,p.hp-MISS);p.streak=0;B.locked.add(p);renderHud();fxMiss(p);
  // 残っている全員がミスしたら、その問題はおしまい
  if(B.players.every(x=>x.out||B.locked.has(x)))bResolve(null,0);
}
function bTimeUp(){bResolve(null,QT)}
function bResolve(win,t){
  if(B.qdone)return;B.qdone=true;bClear();
  if(B.rec[B.k]==null)B.rec[B.k]=null;
  let dmg=0,mult=1;const penal=[],targets=[];
  if(win){
    win.streak++;mult=1+0.2*(win.streak-1);dmg=Math.max(0,QT-t)*mult;
    for(const p of B.players)if(p!==win&&!p.out){p.hp=Math.max(0,p.hp-dmg);p.streak=0;targets.push(p)}
  }else{
    for(const p of B.players)if(!p.out&&!B.locked.has(p)){p.hp=Math.max(0,p.hp-MISS);p.streak=0;penal.push(p)}
  }
  const outs=[];for(const p of B.players)if(p.hp<=0&&!p.out){p.out=true;p.outAt=B.k;outs.push(p)}
  bShow({win,t,dmg,mult,targets,penal,outs,allMiss:!win&&t<QT});
  B.timers.push(setTimeout(bAfter,SHOW));
}
// 1問の結果を表示（ローカル・リアルタイム共通）。HPはすでに計算済み
function bShow({win,t,dmg,mult,targets,penal,outs,allMiss}){
  const set=setFor(B.q);for(const c of set)mark(c,"right");
  const hpNow=B.players.map(p=>p.hp);
  let head,sub="";
  if(win){
    head=`${win.me?"あなた":win.name}が ${f2(t)}秒で正解！`;
    sub=`ほかの全員に −${f2(dmg)}pt`+(mult>1?`（連続 ×${mult.toFixed(1)}）`:"");
    $("mark").textContent=win.me?"○":"×";$("mark").className="mark "+(win.me?"o":"x");
    $("sheet").classList.toggle("good",!!win.me);setTimeout(()=>pulseAt(B.q.a,!!win.me),760);
    // 攻撃の演出：数字は当たったときに減らす
    targets.forEach(p=>{p.hp=Math.min(HP0,p.hp+dmg)});B.hideOut=new Set(outs);
    renderHud();
    if(win.me){FX.SFX.hit2(win.streak);FX.flash("rgba(255,225,140,.45)");FX.shake($("app"),.6)}else FX.SFX.tap();
    FX.SFX.attack();FX.shoot(chipEl(win),targets.map(chipEl),win.me?"#ffd23f":"#ff6b5b");
    setTimeout(()=>{
      B.players.forEach((p,i)=>{p.hp=hpNow[i]});B.hideOut=null;renderHud();
      FX.SFX.hit();targets.forEach(p=>{FX.popNum(chipEl(p),"−"+f2(dmg),"dmg");FX.shards(chipEl(p),win.me?"#ffd23f":"#ff6b5b",Math.min(26,8+dmg*1.5|0))});
      if(targets.includes(B.me)){FX.shake($("app"),1.6);FX.flash();FX.bullets(3);FX.SFX.gun(3)}
    },430);
    if(win.me&&win.streak>=2)setTimeout(()=>streakFx(win.streak),650);
    if(!win.me&&win.streak>=2)setTimeout(()=>FX.chipText(chipEl(win),win.streak+" STREAK!"),500);
  }else{
    head=allMiss?"全員ミス":"時間切れ";sub=penal.length?`答えなかった人は −${f2(MISS)}pt`:"";
    $("mark").textContent="−";$("mark").className="mark x";
    renderHud();penal.forEach(p=>FX.popNum(chipEl(p),"−"+f2(MISS),"miss"));
    if(penal.includes(B.me)){FX.SFX.wrong();FX.flash()}
  }
  if(outs.length)setTimeout(()=>{FX.SFX.ko();FX.big(outs.some(p=>p.me)?"KO…":outs.map(p=>p.name).join("・")+" KO","ko",1300);FX.flash("rgba(255,255,255,.6)");FX.shake($("app"),2.2);outs.forEach(p=>FX.shards(chipEl(p),"#ff5a5f",30))},900);
  FX.level(B.me.out?0:B.me.streak);
  $("bSkip").hidden=!B.me.out;
  const q=B.q,c=byA.get(q.a);
  $("rflag").src=flagURL(q.a);$("rname").textContent=head;$("rdrive").textContent=sub;
  let tip;
  if(q.m==="flag")tip=`${c.ja}：${c.tip.replace(/^(左|右)側通行。/,"")}`;
  else if(q.m==="plate")tip=`${[...set].map(x=>byA.get(x).ja).join("・")}：${q.v.m||""}`;
  else tip=`${q.lang}：${q.expl}　正解：${[...set].map(x=>byA.get(x).ja).join("・")}`;
  $("rtip").textContent=tip;$("rmemo").hidden=true;$("rsame").textContent="";$("ryours").textContent="";
  $("sheet").classList.add("on");
  $("next").hidden=false;$("next").disabled=false;$("next").textContent=B.rt?"次へ（全員が押すとスキップ）":"次へ";
  focus(q.a);setTimeout(paint,50);
}
// 解説のスキップ：ローカルはすぐ次へ。リアルタイムは、残っている全員が押したら次へ
function bSkipPress(){
  if(!B||!B.on||!B.qdone)return;
  if(!B.rt){bClear();return bAfter()}
  B.rt.ref.child(`sk/${B.k}/${B.rt.uid}`).set(1).catch(()=>{});
  $("next").disabled=true;$("next").textContent="ほかの人を待っています…";
}
function quitBattle(){
  if(!B||!B.on)return;
  bClear();B.on=false;if(B.rt)rtStop();FX.bgm(false);st.playing=false;
  $("sheet").classList.remove("on");$("hud").hidden=true;$("guessBar").hidden=true;
}
function bAfter(){
  const alive=B.players.filter(p=>!p.out);
  if(alive.length<=1)return bEnd(); // 自分が脱落しても、決着まで観戦できる
  bClear();B.k++;bCountIn();
  B.timers.push(setTimeout(bNext,CD));
}
// 次の問題の前の 3・2・1
const CD=3000;
function bCountIn(at0){
  $("sheet").classList.remove("on","good");$("next").hidden=true;$("qimg").style.visibility="hidden";
  $("ttl").textContent=`${B.label}・第${B.k+1}問`;
  [3,2,1].forEach((n,i)=>{const at=(at0||0)+i*1000;const f=()=>{if(B&&B.on)countFx(n)};at>0?B.timers.push(setTimeout(f,at)):f()});
}
// 連続正解の演出（ボイスの代わりに効果音で）
function streakFx(n){const ace=n>=5;
  if(ace){FX.big(n+" STREAK!","streak ace",2000);setTimeout(()=>{FX.flash("rgba(255,240,200,.55)");FX.shake($("app"),2);FX.shock(innerWidth/2,innerHeight*.45,"#fff3c4")},570)}
  else{FX.big(n+" STREAK!","streak",1500)}FX.flash("rgba(255,190,80,.4)");FX.shake($("app"),1.2);FX.stars(innerWidth/2,innerHeight*.45,18+Math.min(n,6)*4);FX.rays(innerWidth/2,innerHeight*.45)}
function countFx(n){FX.SFX.count(n);FX.big(String(n),"cd",900);FX.shock(innerWidth/2,innerHeight*.55,"#f6d98c")}
function goFx(){FX.SFX.go();FX.big("GO!","gofx",700);FX.flash("rgba(255,235,170,.35)");FX.shock(innerWidth/2,innerHeight*.5,"#fff")}
// 体力バー：減った分は赤い残像が少し遅れて縮む
function renderHud(){
  const hpCls=h=>h<=25?"cr":h<=50?"lo":"";
  $("hpRow").innerHTML=B.players.map(p0=>{
    const p=B.hideOut&&B.hideOut.has(p0)?Object.assign(Object.create(p0),{out:false}):p0; // 攻撃が当たるまでは脱落を見せない
    const prev=p.shown==null?p.hp:p.shown;
    return `<div class="pc${p.me?" me":""}${p.out?" out":""}${p.streak>0&&!p.out?" aura a"+Math.min(p.streak,4):""}${p.hp<prev-.001?" hit":""}"><div class="nm2">${escH(p.me?"あなた":p.name)}${p.streak>0&&!p.out?`<span class="sk">×${(1+0.2*p.streak).toFixed(1)}</span>`:""}</div><div class="v">${p.out?"脱落":f2(p.hp)}</div><div class="gb"><b style="width:${prev/HP0*100}%"></b><i class="${hpCls(prev)}" style="width:${prev/HP0*100}%"></i></div></div>`}).join("");
  requestAnimationFrame(()=>{
    const els=document.querySelectorAll("#hpRow .pc");
    B.players.forEach((p,i)=>{const e=els[i];if(!e)return;const w=p.hp/HP0*100+"%";e.querySelector(".gb i").style.width=w;e.querySelector(".gb i").className=hpCls(p.hp);e.querySelector(".gb b").style.width=w;p.shown=p.hp});
  });
}
function bEnd(){
  if(!B||!B.on)return;
  bClear();B.on=false;st.playing=false;$("sheet").classList.remove("on");clearMarks();FX.bgm(false);
  if(B.rt)rtStop();
  const me=B.me,alive=B.players.filter(p=>!p.out),n=B.players.length;
  const myOut=me.out?me.outAt:Infinity;
  // 順位：自分より長く残った人の数＋1（同じ問題で脱落したら同順位）
  const rank=1+B.players.filter(p=>p!==me&&(!p.out||p.outAt>myOut)).length;
  const last=me.out?me.outAt:B.k;
  const rec=[];for(let i=0;i<=last;i++)rec.push(B.rec[i]==null?null:B.rec[i]);
  const res={rank,n,q:last+1,hp:me.hp,rec:encRec(rec)};
  $("ttl").textContent="";$("bSkip").hidden=true;$("guessBar").hidden=true;
  $("hud").hidden=true;$("qbar").hidden=true;hidePanels();$("bend").hidden=false;$("bNote").textContent="";$("bAgain").disabled=false;
  const won=rank===1&&!me.out;
  if(won){PF.wins++;save()}
  addHist(B.label,`${rank}位/${n}人`,won);
  $("bTitle").textContent=won?"勝利！":me.out&&alive.length===0?"相打ち":"結果";
  $("bRank").textContent=`${rank}位 / ${n}人`;
  $("bSub").textContent=me.out?`${last+1}問目で脱落`:`${B.k+1}問で決着・残り ${f2(me.hp)}pt`;
  $("bList").innerHTML=B.players.slice().sort((a,b)=>((b.out?b.outAt:1e9)-(a.out?a.outAt:1e9))||(b.hp-a.hp)).map(p=>`<div class="bl"><b>${escH(p.me?"あなた":p.name)}</b><span>${p.out?"脱落":f2(p.hp)+"pt"}</span></div>`).join("");
  if(won){FX.SFX.win();FX.big("WIN!","win",1800);confetti(true)}else FX.big(rank===1?"DRAW":"LOSE","lose",1500);
  $("bAgain").onclick=B.again;$("bAgain").textContent="もう一回";$("bBack").onclick=B.back||menu;
  $("bBack").textContent=B.backLabel||"メニューへ";
  if(B.rt&&B.rt.mode==="friend")setupRematch(B.rt);
  requestAnimationFrame(()=>{draw()});
  if(B.onEnd)B.onEnd(res);
}

// ---------- オンライン（Firebase） ----------
const FBCFG={apiKey:"AIzaSyCYvV9zrSarJiPVhkPdU2Bk7958F4UMOcs",authDomain:"geostudy-2f144.firebaseapp.com",databaseURL:"https://geostudy-2f144-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"geostudy-2f144",storageBucket:"geostudy-2f144.firebasestorage.app",messagingSenderId:"30984785033",appId:"1:30984785033:web:13e1adfb39bc1b48e6ca58"};
let fbP=null,SRV=0;
const srvNow=()=>Date.now()+SRV;
function loadScript(src){return new Promise((res,rej)=>{const sc=document.createElement("script");sc.src=src;sc.onload=res;sc.onerror=rej;document.head.append(sc)})}
function fb(){
  if(fbP)return fbP;
  fbP=(async()=>{
    for(const n of ["app","auth","database"])await loadScript(`https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}-compat.js`);
    if(!firebase.apps.length)firebase.initializeApp(FBCFG);
    const cred=await firebase.auth().signInAnonymously();
    const db=firebase.database();
    db.ref(".info/serverTimeOffset").on("value",s=>{SRV=s.val()||0});
    return {db,uid:cred.user.uid};
  })();
  const timeout=new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),12000));
  fbP=Promise.race([fbP,timeout]);
  fbP.catch(()=>{fbP=null});
  return fbP;
}
function fbErr(e){
  const c=e&&e.code||"";
  if(c==="auth/operation-not-allowed"||c==="auth/admin-restricted-operation")return "Firebaseで「匿名」ログインが有効になっていません。";
  if(/PERMISSION_DENIED/i.test(String(e&&e.message||e)))return "Firebaseのルールで読み書きが許可されていません。ルールを新しいものに更新してください。";
  return "オンラインにつながりませんでした。通信を確認するか、コンピューターと対戦してください。";
}
const TS=()=>firebase.database.ServerValue.TIMESTAMP;
const CODEC="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode=()=>Array.from({length:5},()=>CODEC[Math.random()*CODEC.length|0]).join("");
const newSeed=()=>Math.random()*1e9|0;
function nickHTML(){return `<label class="ofield">ニックネーム（10文字まで）<input id="nick" maxlength="10" value="${escH(store.name||"")}" placeholder="ニックネーム"></label>`}
function takeNick(){const v=($("nick")?.value||"").trim().slice(0,10);store.name=v||store.name||("ゲスト"+(Math.random()*900+100|0));save();return store.name}
let LOBBY=null; // ロビーで待っている間のつなぎ
function leaveLobby(){if(!LOBBY)return;const L=LOBBY;LOBBY=null;clearInterval(L.tick);if(L.ref)L.ref.off();if(L.leave)L.leave()}
function showOnline(title,html){
  leaveLobby();stopRematch();$("guessBar").hidden=true;
  st.playing=false;hidePanels();$("online").hidden=false;$("qbar").hidden=true;$("hud").hidden=true;document.body.classList.add("home");FX.bgm(false);
  $("onTitle").textContent=title;$("onBody").innerHTML=html;
}
const cpuOpps=n=>(n===1?[CPUS[1]]:CPUS).map(c=>({name:c.name,cpu:c}));
function cpuButtons(){return `<h3 class="oh">コンピューターと（オフラインでもOK）</h3><div class="seg" id="cpuEd">${Object.entries(EDS).map(([k,v])=>`<button data-ed="${k}"${k===(store.cpuEd||"mix")?' class="on"':""}>${v}</button>`).join("")}</div><div class="seg" style="grid-template-columns:1fr 1fr"><button id="cpu1">1対1</button><button id="cpu4">4人戦</button></div>`}
function bindCpu(back){
  document.querySelectorAll("#cpuEd button").forEach(b=>b.onclick=()=>{store.cpuEd=b.dataset.ed;save();FX.SFX.tap();document.querySelectorAll("#cpuEd button").forEach(x=>x.classList.toggle("on",x===b))});
  const go=n=>{takeNick();const cfg={ed:store.cpuEd||"mix",seed:newSeed(),opps:cpuOpps(n),label:"CPU戦",back,backLabel:"もどる"};cfg.again=()=>startBattle(Object.assign({},cfg,{seed:newSeed()}));startBattle(cfg)};
  $("cpu1").onclick=()=>go(1);$("cpu4").onclick=()=>go(4);
}

// ---- フレンドと：合言葉の部屋に集まって、ホストのスタートで同時に対戦 ----
function openFriend(msg){
  let ed="mix";
  showOnline("フレンドと",`${nickHTML()}
    <h3 class="oh">部屋を作る</h3><p style="font-size:13px;color:var(--sub);margin:0 0 8px">出題する編は、部屋の中でホストが決めます</p>
    <button class="start" id="mkRoom">部屋を作る</button>
    <h3 class="oh">合言葉で入る</h3><label class="ofield"><input id="codeIn" maxlength="5" placeholder="例：K7QM2" autocapitalize="characters"></label>
    <button class="start" id="joinRoom" style="background:#7fd6c8">入る</button>
    <p class="note" id="onMsg">${escH(msg||"")}</p>${cpuButtons()}`);
  bindCpu(()=>openFriend());
  $("mkRoom").onclick=async()=>{
    takeNick();$("onMsg").textContent="部屋を作っています…";
    try{const {db,uid}=await fb();
      let code;for(let i=0;i<5;i++){code=newCode();if(!(await db.ref("rt/"+code).once("value")).exists())break}
      await db.ref("rt/"+code).set({host:uid,ed,seed:newSeed(),mode:"friend",state:"lobby",created:TS(),players:{[uid]:{name:store.name,j:TS()}}});
      openLobby(code);
    }catch(e){$("onMsg").textContent=fbErr(e)}
  };
  $("joinRoom").onclick=()=>{takeNick();const c=($("codeIn").value||"").trim().toUpperCase();if(c.length!==5){$("onMsg").textContent="合言葉は5文字です";return}joinRoom(c)};
}
async function joinRoom(code){
  showOnline("フレンドと",`<p class="note" style="color:var(--sub)">部屋に入っています…</p>`);
  try{
    const {db,uid}=await fb();
    const snap=await db.ref("rt/"+code).once("value");
    if(!snap.exists())return openFriend("その合言葉の部屋は見つかりませんでした");
    const r=snap.val(),ps=r.players||{};
    if(r.state!=="lobby")return openFriend("その部屋の対戦は、もう始まっています");
    if(!ps[uid]&&Object.keys(ps).length>=4)return openFriend("その部屋は満員です（4人まで）");
    if(!store.name)takeNick();
    await db.ref(`rt/${code}/players/${uid}`).set({name:store.name,j:TS()});
    openLobby(code);
  }catch(e){openFriend(fbErr(e))}
}
async function openLobby(code,opt){
  opt=opt||{};
  const rand=opt.rand;
  showOnline(rand?"誰かと":"フレンドと",`<p class="note" style="color:var(--sub)">読み込み中…</p>`);
  let db,uid;try{({db,uid}=await fb())}catch(e){return rand?openRand(fbErr(e)):openFriend(fbErr(e))}
  const ref=db.ref("rt/"+code),me=ref.child("players/"+uid);
  me.onDisconnect().remove();
  const L=LOBBY={ref,code,rand,started:false,leave:()=>{me.onDisconnect().cancel();me.remove().catch(()=>{})}};
  try{history.replaceState(null,"",rand?location.pathname:"#r-"+code)}catch(e){}
  const link=location.origin+location.pathname+"#r-"+code;
  $("onBody").innerHTML=rand
    ?`<p style="text-align:center;font-weight:800;font-size:18px;margin:8px 0" id="lbWait">相手をさがしています…</p><div class="blist" id="lbList"></div><button class="sub2" id="lbLeave">やめる</button>`
    :`<div style="text-align:center;color:var(--sub);font-size:13px">合言葉</div><div class="code">${escH(code)}</div>
      <div class="share" style="margin-top:6px"><button id="copyLink">招待リンクをコピー</button></div>
      <h3 class="oh">出題する編</h3><div class="seg" id="lbEd">${Object.entries(EDS).map(([k,v])=>`<button data-ed="${k}">${v}</button>`).join("")}</div>
      <div style="font-size:13px;color:var(--sub)" id="lbInfo"></div><div class="blist" id="lbList"></div>
      <button class="start" id="lbStart" hidden>スタート</button><p style="text-align:center;font-weight:800" id="lbWait"></p>
      <button class="sub2" id="lbLeave">部屋を出る</button>`;
  $("lbLeave").onclick=()=>{rand?openRand():openFriend()};
  if(!rand)$("copyLink").onclick=()=>{Promise.resolve().then(()=>navigator.clipboard.writeText(`GEO STUDYで勝負！ 合言葉：${code}\n${link}`)).then(()=>{$("copyLink").textContent="コピーしました"},()=>{$("copyLink").textContent=link})};
  let room=null;
  const startGame=()=>{
    if(L.started)return;const ps=Object.keys(room.players||{});
    L.started=true;ref.update({state:"play",order:ps.sort(),S:srvNow()+1500});
  };
  const render=()=>{
    if(LOBBY!==L||!room)return;
    const ps=Object.entries(room.players||{}).sort((a,b)=>(a[1].j||0)-(b[1].j||0));
    $("lbList").innerHTML=ps.map(([u,p])=>`<div class="bl"><b>${escH(p.name)}${u===uid?"（あなた）":""}</b><span>${u===room.host?"ホスト":""}</span></div>`).join("");
    if(rand){
      const left=Math.max(0,Math.ceil(((room.dl||0)-srvNow())/1000));
      $("lbWait").textContent=`相手をさがしています… 残り${left}秒（${ps.length}人）`;
    }else{
      const host=room.host===uid;
      document.querySelectorAll("#lbEd button").forEach(b=>{b.classList.toggle("on",b.dataset.ed===room.ed);b.disabled=!host&&b.dataset.ed!==room.ed});
      $("lbInfo").textContent=`${host?"":"ホストが編を選びます・"}${ps.length}/4人`;$("lbStart").hidden=!host;$("lbStart").disabled=ps.length<2;
      $("lbStart").textContent=ps.length<2?"2人以上でスタートできます":"スタート";
      $("lbWait").textContent=host?"":"ホストのスタートを待っています…";
    }
  };
  if(!rand)document.querySelectorAll("#lbEd button").forEach(b=>b.onclick=()=>{if(room&&room.host===uid&&room.ed!==b.dataset.ed){FX.SFX.tap();ref.child("ed").set(b.dataset.ed).catch(e=>{$("lbInfo").textContent=fbErr(e)})}});
  if(!rand)$("lbStart").onclick=()=>{if(room&&room.host===uid&&Object.keys(room.players||{}).length>=2)startGame()};
  ref.on("value",s=>{
    if(LOBBY!==L)return;room=s.val();
    if(!room)return rand?openRand("部屋がなくなりました"):openFriend("部屋がなくなりました");
    if(room.state==="play"&&room.order){
      room.order=Object.values(room.order); // 配列でもオブジェクトでも受け取れるように
      if(!room.order.includes(uid))return openFriend("その部屋の対戦は、もう始まっています");
      LOBBY=null;clearInterval(L.tick);ref.off();me.onDisconnect().cancel();
      if(rand&&room.host===uid)db.ref("mm/open").transaction(cur=>cur&&cur.code===code?null:cur);
      return rtStart(code,room,uid,db);
    }
    if(rand&&room.host===uid&&Object.keys(room.players||{}).length>=4)startGame();
    render();
  });
  if(rand)L.tick=setInterval(()=>{
    if(LOBBY!==L||!room)return;render();
    const n=Object.keys(room.players||{}).length,over=srvNow()-(room.dl||0);
    if(room.host===uid&&over>=0){
      if(n>=2)startGame();
      else{db.ref("mm/open").transaction(cur=>cur&&cur.code===code?null:cur);ref.remove().catch(()=>{});L.leave=null;LOBBY=null;clearInterval(L.tick);ref.off();ghostBattle()}
    }else if(room.host!==uid&&over>6000){leaveLobby();ghostBattle()} // ホストがいなくなったとき
  },500);
}

// ---- リアルタイム対戦の進行 ----
// 全員の画面で同じ結果になるよう、問題の始まりの時刻と「誰が何秒で答えたか」から計算する
async function rtStart(code,room,uid,db){
  if(needLang(room.ed))await loadLang();
  const ref=db.ref("rt/"+code);
  const players=room.order.map(u=>newPlayer((room.players[u]||{}).name||"？",{id:u,me:u===uid}));
  const me=players.find(p=>p.me);
  B={on:true,rt:{ref,uid,code,S:room.S,R:{},A:{},seen:{},resolving:-1,mode:room.mode,host:room.host,ed:room.ed},label:room.mode==="rand"?"誰かと":"フレンド戦",
    seq:makeSeq(room.ed,room.seed),k:0,rec:[],timers:[],players,me,
    back:room.mode==="rand"?()=>openRand():()=>openFriend(),backLabel:"もどる",
    again:room.mode==="rand"?()=>{openRand();setTimeout(()=>$("findBtn").click(),0)}:()=>openFriend()};
  if(room.mode==="rand")B.onEnd=res=>{db.ref("ghosts").push({name:store.name,seed:room.seed,rec:res.rec,ts:TS(),uid}).catch(()=>{})};
  battleUI();
  B.k=0;showQuestion();$("qimg").style.visibility="hidden";$("ttl").textContent=`${B.label}・まもなく開始`;
  requestAnimationFrame(()=>draw());
  const R=B.rt;
  // 開始前のカウントダウン
  const q0=rtQStart(0);
  [3,2,1].forEach(n=>{const at=q0-n*1000-srvNow();if(at>0)B.timers.push(setTimeout(()=>countFx(n),at))});
  B.timers.push(setTimeout(()=>{goFx();rtShowQ(0)},Math.max(0,q0-srvNow())));
  R.SK={};R.G={};
  ref.child("ans").on("value",s=>{R.A=s.val()||{};rtOnAns()});
  ref.child("res").on("value",s=>{R.R=s.val()||{};rtCheckRes()});
  ref.child("sk").on("value",s=>{R.SK=s.val()||{};rtCheckSkip()});
  ref.child("go").on("value",s=>{R.G=s.val()||{};rtReschedule()});
}
function rtStop(){if(B&&B.rt){clearTimeout(B.rt.nextT);(B.rt.cdT||[]).forEach(clearTimeout);for(const c of ["ans","res","sk","go"])B.rt.ref.child(c).off()}}
// k問目の始まりの時刻（全員で同じになるように、結果とスキップの記録から計算する）
function rtQStart(k){
  const R=B.rt.R,G=B.rt.G||{};let t=B.rt.S+3500;
  for(let i=0;i<k;i++){
    const r=R[i];if(!r)return Infinity;
    const end=t+Math.min(r.t,QT*1000),def=end+GRACE+SHOW,g=G[i];
    t=((g!=null&&g>=end&&g<def)?Math.max(g+600,end+GRACE):def)+CD;
  }
  return t;
}
function rtReschedule(){
  if(!B||!B.on||!B.rt||!B.qdone||B.rt.nextFor!==B.k)return;
  rtSchedule(B.k);
}
// 次の問題の時刻に合わせて 3・2・1 と出題を予約する
function rtSchedule(k){
  const R=B.rt;clearTimeout(R.nextT);(R.cdT||[]).forEach(clearTimeout);R.cdT=[];
  const next=rtQStart(k+1),now=srvNow();
  R.nextT=setTimeout(()=>rtShowQ(k+1),Math.max(0,next-now));
  // 遅れてスキップが決まったときは、過ぎた数字はとばす
  let first=true;
  [3,2,1].forEach(n=>{const at=next-n*1000-now;if(at<-400)return;const isFirst=first;first=false;
    R.cdT.push(setTimeout(()=>{if(!(B&&B.on&&B.rt&&B.k===k))return;
      if(isFirst){$("sheet").classList.remove("on","good");$("next").hidden=true;$("qimg").style.visibility="hidden";$("ttl").textContent=`${B.label}・第${k+2}問`}
      countFx(n)},Math.max(0,at)))});
}
function rtCheckSkip(){
  if(!B||!B.on||!B.rt||!B.qdone)return;
  const k=B.k,sk=B.rt.SK[k]||{},alive=B.players.filter(p=>!p.out);
  const n=alive.filter(p=>sk[p.id]).length;
  if(!$("next").hidden&&$("next").disabled)$("next").textContent=`ほかの人を待っています…（${n}/${alive.length}）`;
  if(alive.length&&n>=alive.length&&!(B.rt.G||{})[k])B.rt.ref.child("go/"+k).transaction(cur=>cur===null?srvNow():undefined).catch(()=>{});
}
function rtShowQ(k){
  if(!B||!B.on||!B.rt)return;
  bClear();clearTimeout(B.rt.nextT);(B.rt.cdT||[]).forEach(clearTimeout);B.rt.nextFor=-1;B.k=k;B.qs=rtQStart(k);
  // 結果からHPを計算し直す（通信の遅れによるずれを直す）
  rtRecompute(k-1);
  showQuestion();$("qimg").style.visibility="";if(k>0)goFx();
  requestAnimationFrame(()=>draw());
  B.tick=setInterval(bTick,50);
  rtOnAns();rtCheckRes();
}
const rtAlive=()=>B.players.filter(p=>!p.out&&!p.gone);
function rtValid(k){ // その問題で有効な回答（10秒以内）
  const a=B.rt.A[k]||{},out={};
  for(const p of B.players){const v=a[p.id];if(v&&v.t>=0&&v.t<=QT*1000)out[p.id]=v}
  return out;
}
function rtSend(a,t,ok,fid){
  const me=B.me;B.locked.add(me);
  B.rt.ref.child(`ans/${B.k}/${B.rt.uid}`).set({t:Math.round(t*1000),ok:ok?1:0,a:a||"",f:fid!=null?String(fid):""}).catch(()=>{});
  if(ok){FX.SFX.tap();bToast("判定中…")}
  else{me.hp=Math.max(0,me.hp-MISS);me.streak=0;renderHud();fxMiss(me);if(a)mark(a,"wrong")}
}
function rtOnAns(){
  if(!B||!B.on||!B.rt||B.qdone)return;
  const k=B.k,v=rtValid(k),seen=B.rt.seen[k]||(B.rt.seen[k]={});
  for(const p of B.players){
    const a=v[p.id];if(!a||seen[p.id])continue;seen[p.id]=1;
    if(p.me)continue;
    B.locked.add(p);
    addPin(p.name,a.a||null,a.f||null,PINC[B.players.indexOf(p)%4],!!a.ok); // 相手がえらんだ国をすぐ表示
    if(!a.ok){p.hp=Math.max(0,p.hp-MISS);p.streak=0;renderHud();fxMiss(p)}
  }
}
function rtTick(e){
  if(B.qdone||B.rt.resolving===B.k)return;
  const k=B.k,v=rtValid(k),alive=rtAlive();
  const oks=alive.filter(p=>v[p.id]&&v[p.id].ok).map(p=>v[p.id].t);
  const now=srvNow()-B.qs;
  let due=QT*1000+GRACE;
  if(oks.length)due=Math.min(...oks)+GRACE;
  else if(alive.length&&alive.every(p=>v[p.id]))due=Math.max(...alive.map(p=>v[p.id].t))+GRACE;
  if(now>=due)rtResolve(k);
}
function rtResolve(k){
  B.rt.resolving=k;
  const v=rtValid(k),alive=rtAlive();
  let w="",t=QT*1000;
  for(const p of alive){const a=v[p.id];if(a&&a.ok&&a.t<t){t=a.t;w=p.id}}
  if(!w){const all=alive.length&&alive.every(p=>v[p.id]);if(all)t=Math.max(...alive.map(p=>v[p.id].t))}
  // 一番早く書き込んだ人の判定を全員で使う
  B.rt.ref.child("res/"+k).transaction(cur=>cur===null?{w,t}:undefined).catch(()=>{});
}
function rtCheckRes(){
  if(!B||!B.on||!B.rt)return;
  const k=B.k,r=B.rt.R[k];
  if(!r||B.qdone||B.qs===undefined)return;
  B.qdone=true;bClear();
  const before=B.players.map(p=>({hp:p.hp,out:p.out,streak:p.streak}));
  rtRecompute(k);
  const win=r.w?B.players.find(p=>p.id===r.w):null,t=Math.min(r.t,QT*1000)/1000;
  const targets=[],penal=[],outs=[];let dmg=0,mult=1;
  if(win){mult=1+0.2*(win.streak-1);dmg=Math.max(0,QT-t)*mult;B.players.forEach((p,i)=>{if(p!==win&&!before[i].out)targets.push(p)})}
  else{const v=rtValid(k);B.players.forEach((p,i)=>{if(!before[i].out&&!v[p.id])penal.push(p)})}
  B.players.forEach((p,i)=>{if(p.out&&!before[i].out)outs.push(p)});
  const mine=rtValid(k)[B.rt.uid];B.rec[k]=mine?mine.t*2+mine.ok:null;
  bShow({win,t,dmg,mult,targets,penal,outs,allMiss:!win&&r.t<QT*1000});
  const alive=B.players.filter(p=>!p.out);
  if(alive.length<=1){B.timers.push(setTimeout(bEnd,SHOW));return}
  B.rt.nextFor=k;
  rtSchedule(k);
  rtCheckSkip();
}
// 0問目から k 問目までの結果で、全員のHPを計算する
function rtRecompute(k){
  for(const p of B.players)Object.assign(p,{hp:HP0,streak:0,out:false,outAt:undefined});
  for(let i=0;i<=k;i++){
    const r=B.rt.R[i];if(!r)break;
    const a=B.rt.A[i]||{},end=Math.min(r.t,QT*1000);
    const alive=B.players.filter(p=>!p.out);
    for(const p of alive){const v=a[p.id];if(v&&!v.ok&&v.t>=0&&v.t<=end){p.hp=Math.max(0,p.hp-MISS);p.streak=0}}
    const win=r.w?alive.find(p=>p.id===r.w):null;
    if(win){win.streak++;const d=Math.max(0,QT-end/1000)*(1+0.2*(win.streak-1));for(const p of alive)if(p!==win){p.hp=Math.max(0,p.hp-d);p.streak=0}}
    else for(const p of alive){const v=a[p.id];if(!v||v.t>QT*1000){p.hp=Math.max(0,p.hp-MISS);p.streak=0}}
    for(const p of alive)if(p.hp<=0){p.out=true;p.outAt=i}
  }
}

// ---- 再戦：ホストが押すと新しい部屋を作り、ほかの人も自動でその部屋に移る ----
let REM=null;
function stopRematch(){if(REM){REM.off();REM=null}}
function setupRematch(R){
  stopRematch();
  const ref=R.ref,host=R.host===R.uid;
  $("bAgain").textContent=host?"再戦（全員で新しい部屋へ）":"ホストの再戦を待っています…";
  $("bAgain").disabled=!host;
  $("bNote").textContent=host?"":"ホストが再戦を押すと、自動で新しい部屋に移ります";
  $("bAgain").onclick=async()=>{
    if(!host)return;$("bAgain").disabled=true;
    try{const {db,uid}=await fb();
      let code;for(let i=0;i<5;i++){code=newCode();if(!(await db.ref("rt/"+code).once("value")).exists())break}
      await db.ref("rt/"+code).set({host:uid,ed:R.ed,seed:newSeed(),mode:"friend",state:"lobby",created:TS(),players:{[uid]:{name:store.name,j:TS()}}});
      await ref.child("next").set(code);
      stopRematch();openLobby(code);
    }catch(e){$("bNote").textContent=fbErr(e);$("bAgain").disabled=false}
  };
  const nref=ref.child("next");
  nref.on("value",s=>{const c=s.val();if(c&&!host&&!$("bend").hidden){stopRematch();joinRoom(c)}});
  REM={off:()=>nref.off()};
}

// ---- 誰かと：最大4人そろうまで30秒待つ。2人以上でスタート、いなければゴースト ----
function openRand(msg){
  showOnline("誰かと",`${nickHTML()}<p style="font-size:14px;color:var(--sub);margin:0 0 10px">今オンラインの人を30秒さがして、同時に早押し勝負します（最大4人）。見つからなければ、ほかの人の記録（ゴースト）と対戦します。出題は全部の編からまぜて出ます。</p>
    <button class="start" id="findBtn">相手をさがす</button><p class="note" id="onMsg">${escH(msg||"")}</p>${cpuButtons()}`);
  bindCpu(()=>openRand());
  $("findBtn").onclick=async()=>{
    takeNick();$("onMsg").textContent="つないでいます…";
    try{
      const {db,uid}=await fb();
      const r=await db.ref("mm/open").transaction(cur=>{
        const now=srvNow();
        if(cur&&cur.code&&now-cur.c<25000&&cur.n<4&&cur.h!==uid)return Object.assign({},cur,{n:cur.n+1});
        return {code:newCode(),c:now,n:1,h:uid};
      });
      const v=r.snapshot.val();
      if(v.h===uid){
        await db.ref("rt/"+v.code).set({host:uid,ed:"mix",seed:newSeed(),mode:"rand",state:"lobby",created:TS(),dl:v.c+30000,players:{[uid]:{name:store.name,j:TS()}}});
      }else{
        let ok=false;for(let i=0;i<10&&!ok;i++){ok=(await db.ref("rt/"+v.code+"/state").once("value")).val()==="lobby";if(!ok)await new Promise(r=>setTimeout(r,400))}
        if(!ok)return ghostBattle();
        await db.ref(`rt/${v.code}/players/${uid}`).set({name:store.name,j:TS()});
      }
      openLobby(v.code,{rand:true});
    }catch(e){$("onMsg").textContent=fbErr(e)}
  };
}
// ゴースト対戦：ほかの人の記録と同じ問題で勝負する
async function ghostBattle(){
  showOnline("誰かと",`<p style="text-align:center;font-weight:800;margin:12px 0">相手が見つからなかったので、ゴーストと対戦します…</p>`);
  try{
    const {db,uid}=await fb();
    const snap=await db.ref("ghosts").orderByChild("ts").limitToLast(80).once("value");
    const groups=new Map();
    snap.forEach(ch=>{const g=ch.val();if(!g||g.uid===uid)return;const k=String(g.seed);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(g)});
    const keys=[...groups.keys()];
    let seed,opps;
    if(keys.length){const k=keys[Math.random()*keys.length|0];seed=Number(k);opps=groups.get(k).sort((a,b)=>b.ts-a.ts).slice(0,3).map(g=>({name:g.name+"（ゴースト）",rec:g.rec}))}
    else{seed=newSeed();opps=[{name:"ゴースト（CPU）",cpu:CPUS[1]}]}
    const cfg={ed:"mix",seed,opps,label:"誰かと",back:()=>openRand(),backLabel:"もどる",
      onEnd:res=>{db.ref("ghosts").push({name:store.name,seed,rec:res.rec,ts:TS(),uid}).catch(()=>{})}};
    cfg.again=()=>{openRand();setTimeout(()=>$("findBtn").click(),0)};
    setTimeout(()=>startBattle(cfg),900);
  }catch(e){openRand(fbErr(e))}
}
$("bSkip").onclick=()=>{if(B&&B.on)bEnd()};
$("goFriend").onclick=()=>openFriend();
$("goRand").onclick=()=>openRand();
try{renderProf()}catch(e){}
{const m=/^#r-([A-Z0-9]{5})$/.exec(location.hash);if(m)setTimeout(()=>{if(!store.name)store.name="ゲスト"+(Math.random()*900+100|0);joinRoom(m[1])},0)}

document.querySelectorAll(".ed[data-mode]").forEach(b=>b.onclick=()=>start("normal",b.dataset.mode));
document.querySelectorAll(".rv").forEach(b=>b.onclick=()=>start("review",b.dataset.mode));
$("dailyBtn").onclick=()=>start("daily");$("hDaily").onclick=()=>start("daily");
$("againBtn").onclick=()=>start();$("homeBtn").onclick=home;
$("next").onclick=()=>{if(B&&B.on)return bSkipPress();next()};
$("guessBtn").onclick=doGuess;
addEventListener("keydown",e=>{
  if(!(e.key==="Enter"||e.key===" ")||/INPUT|TEXTAREA/.test((e.target||{}).tagName||""))return;
  if($("sheet").classList.contains("on")&&!$("next").hidden&&!$("next").disabled){e.preventDefault();$("next").click();return}
  if(!$("guessBar").hidden&&sel){e.preventDefault();doGuess()}});
// トップへもどる（対戦中は確認する）
$("homeTop").onclick=()=>{if(B&&B.on){$("confirm").hidden=false;return}menu()};
$("cfNo").onclick=()=>{$("confirm").hidden=true};
$("cfYes").onclick=()=>{$("confirm").hidden=true;quitBattle();menu()};
$("copyBtn").onclick=()=>{
  const t=$("shareTxt").textContent;
  Promise.resolve().then(()=>navigator.clipboard.writeText(t)).then(()=>{$("copyBtn").textContent="コピーしました"},()=>{$("copyBtn").textContent="コピーできませんでした。上の文字を長押ししてコピーしてください"});
};
$("zin").onclick=()=>svg.transition().duration(250).call(zoom.scaleBy,1.8);
$("zout").onclick=()=>svg.transition().duration(250).call(zoom.scaleBy,1/1.8);
$("zreset").onclick=()=>svg.transition().duration(350).call(zoom.transform,homeT());
let rt;const ro=new ResizeObserver(()=>{clearTimeout(rt);rt=setTimeout(()=>{if(feats.length)draw()},150)});ro.observe($("box"));

renderTitle();
fetch("countries-50m.json").then(r=>r.json()).then(topo=>{
  // 海岸線の光は重いので使わない
  feats=topojson.feature(topo,topo.objects.countries).features.filter(f=>f.properties.name!=="Antarctica");
  for(const f of feats){const a=byNum.get(f.id);if(a)featByA.set(a,f)}
  $("load").remove();draw();
}).catch(()=>{$("load").textContent="地図を読み込めませんでした。再読み込みしてください。"});
}
// 画面の大きさが変わったら地図をかき直す
{let rT=0;addEventListener("resize",()=>{clearTimeout(rT);rT=setTimeout(()=>{if(!document.body.classList.contains("home"))draw()},200)})}
