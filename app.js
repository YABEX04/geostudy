// 国当てドリル 本体
{
const $=id=>document.getElementById(id);
// 国旗の画像（GitHubの一度にアップできる数の都合で2つのフォルダに分けている）
const flagURL=a=>(a<"kr"?"flags1/":"flags2/")+a+".svg";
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
  return Promise.all(LANG_FILES.map(f=>new Promise((res,rej)=>{const sc=document.createElement("script");sc.src=f;sc.onload=res;sc.onerror=rej;document.head.append(sc)})))
    .then(()=>{
      LQ=[];
      for(const l of window.LANG||[])for(const [kind,text,expl,ov] of l.items){
        const set=new Set((ov||l.set).filter(a=>byA.has(a)));
        LQ.push({m:"lang",id:l.name+"|"+text,a:[...set][0],set,kind,text,expl,lang:l.name});
      }
      MODES.lang.total=new Set(LQ.flatMap(q=>[...q.set])).size;
    });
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
const save=()=>{try{localStorage.setItem("kuniate-v2",JSON.stringify(store))}catch(e){}};
const weak=m=>Object.keys(store.miss[m]).filter(a=>store.miss[m][a]>=2);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};

let mode="flag";
const svg=d3.select("#map"),root=svg.append("g");
let feats=[],featByA=new Map(),proj,path,W=0,H=0,K=1;
const zoom=d3.zoom().scaleExtent([1,60]).on("zoom",e=>{root.attr("transform",e.transform);K=e.transform.k;sizeMarkers();sizeLabels()});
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
  root.append("path").attr("class","sphere").attr("d",path({type:"Sphere"}));
  root.selectAll("path.c").data(feats).join("path")
    .attr("class",f=>byNum.get(f.id)?"c":"c out")
    .attr("d",path).attr("data-a",f=>byNum.get(f.id)||"")
    .on("click",(e,f)=>answer(byNum.get(f.id)||null,outName(f)));
  const mk=C.filter(c=>TINY.has(c.a)).map(c=>{
    const f=featByA.get(c.a);
    const p=PTS[c.a]||d3.geoCentroid(f?largestPart(f):null);
    return {c,xy:proj(p)};
  });
  const g=root.selectAll("g.mk").data(mk).join("g").attr("class","mk").attr("data-a",d=>d.c.a)
    .attr("transform",d=>`translate(${d.xy[0]},${d.xy[1]})`)
    .on("click",(e,d)=>{e.stopPropagation();answer(d.c.a)});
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
  lblNodes=root.selectAll("text.lbl").data(lb).join("text").attr("class",d=>d.out?"lbl out":"lbl")
    .attr("text-anchor",d=>d.tiny?"start":"middle").text(d=>d.name).nodes();
  svg.call(zoom.translateExtent([[0,0],[W,H]]).extent([[0,0],[W,H]]));
  svg.call(zoom.transform,homeT());
  paint();placeLabels();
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
  root.selectAll("g.mk .hit").attr("r",14/K);
}
// 国名の配置：大きい国から順に置き、ほかの国名と重なるものは隠す
let lblNodes=[],lblRaf=0;
function sizeLabels(){if(!lblRaf)lblRaf=requestAnimationFrame(()=>{lblRaf=0;placeLabels()})}
function placeLabels(){
  const fs=12/K,pad=fs*0.25,boxes=[];
  for(const n of lblNodes){
    const d=n.__data__;
    let show=d.tiny?K>=10:d.area*K*K>2200;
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
  hidePanels();$("next").hidden=false;$("hud").hidden=true;
  $("qbar").hidden=false;$("qno").hidden=false;$("combo").hidden=false;
  showQ();
}
function plateBox(label,p){
  return `<div class="pl">${p?PD.drawPlate(p):`<div class="noplate">ナンバーなし</div>`}<span>${label}</span></div>`;
}
// 問題の表示（シングルと対戦で共通）
function renderQ(q){
  mode=q.m;
  $("qbar").classList.toggle("plate",mode!=="flag");
  $("qq").textContent=MODES[mode].q;
  const box=$("qimg");
  if(mode==="flag"){box.className="qimg";box.innerHTML=`<img class="flag" src="${flagURL(q.a)}" alt="この国旗はどこの国？">`}
  else if(mode==="lang"){box.className="qimg";box.innerHTML=signHTML(q)}
  else if(q.v.f==="same"){box.className="qimg one";box.innerHTML=plateBox("前・後ろ 同じ",q.v.r)}
  else{box.className="qimg";box.innerHTML=plateBox("前",q.front)+plateBox("後ろ",q.v.r)}
}
function showQ(){
  const q=st.qs[st.i];st.locked=false;clearMarks();
  mode=q.m;
  $("ttl").textContent=st.kind==="daily"?"今日の5問":MODES[mode].name+(st.kind==="review"?"（復習）":"");
  renderQ(q);
  $("qno").textContent=`${st.i+1} / ${st.qs.length}`;
  $("combo").textContent=`${st.combo} コンボ`;
  $("sheet").classList.remove("on");
  requestAnimationFrame(()=>{draw()});
}
function answer(a,engName){
  if(B&&B.on)return bAnswer(a);
  if(!st.playing||st.locked)return;
  st.locked=true;
  const q=st.qs[st.i];
  const set=mode==="flag"?new Set([q.a]):mode==="plate"?sameLook.get(q.key):q.set;
  const ok=set.has(a);
  for(const c of set)mark(c,"right");
  st.res.push(ok);
  let isNew=false;
  const shown=ok?a:q.a; // 正解のときは、タップした国の解説を出す
  if(ok){
    st.score++;st.combo++;st.max=Math.max(st.max,st.combo);
    if(!store.col[mode].includes(a)){store.col[mode].push(a);isNew=true;st.news++}
    if(st.kind==="review")delete store.miss[mode][missKey(q)]; // 復習で正解したら苦手リストから外す
    const cb=$("combo");cb.classList.remove("bump");void cb.offsetWidth;cb.classList.add("bump");
    if(st.combo===5||st.combo===10)confetti(st.combo===10);
  }else{
    st.combo=0;if(a)mark(a,"wrong");
    store.miss[mode][missKey(q)]=(store.miss[mode][missKey(q)]||0)+1;
  }
  if(st.kind==="normal"){const b=store.best[mode];b.combo=Math.max(b.combo,st.max)}
  save();
  $("combo").textContent=`${st.combo} コンボ`;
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
  $("next").textContent=st.i+1>=st.qs.length?"結果を見る":"次へ";
  $("sheet").classList.add("on");
  focus(mode==="lang"?shown:q.a);
  setTimeout(paint,50);
}
function next(){
  st.i++;
  if(st.i>=st.qs.length)return finish();
  showQ();
}
function shareText(r,date){return `国当てドリル 今日の5問 ${date.replaceAll("-","/")}\n${r.filter(Boolean).length}/${r.length} ${r.map(x=>x?"🟩":"🟥").join("")}`}
function finish(){
  st.playing=false;$("sheet").classList.remove("on");clearMarks();
  const n=st.qs.length;let rec=false;
  if(st.kind==="normal"){const b=store.best[mode];rec=st.score>b.score;b.score=Math.max(b.score,st.score)}
  const sh=$("share");sh.hidden=true;
  if(st.kind==="daily"){
    const d=today();
    if(!store.daily[d])store.daily[d]=st.res.slice(); // 共有するのは、その日の最初の結果
    $("shareTxt").textContent=shareText(store.daily[d],d);$("copyBtn").textContent="結果をコピー";sh.hidden=false;
  }
  save();
  $("eScore").textContent=`${st.score} / ${n}`;
  $("eRec").textContent=rec?"ベスト得点 更新！":(st.kind==="review"?(weak(st.base).length?`苦手な国 あと${weak(st.base).length}か国`:"苦手な国 ぜんぶ克服！"):(st.max>=5?"ナイスコンボ！":""));
  $("eCombo").textContent=st.max;$("eNew").textContent=st.news;$("eGot").textContent=`${store.col[mode].length}`;
  $("againBtn").textContent=st.kind==="daily"?"もう一回（記録は最初の1回）":"もう一回";
  $("againBtn").hidden=st.kind==="review"&&!weak(st.base).length;
  $("qbar").hidden=true;$("end").hidden=false;
  requestAnimationFrame(()=>{draw()});
}
function hidePanels(){for(const id of ["menu","title","end","online","bend"])$(id).hidden=true}
function toHome(panel){
  st.playing=false;mode="flag";
  hidePanels();$(panel).hidden=false;$("qbar").hidden=true;$("hud").hidden=true;$("qno").hidden=true;$("combo").hidden=true;$("sheet").classList.remove("on");
  $("ttl").textContent="国当てドリル";
  document.body.classList.add("home");
  renderTitle();
}
function home(){toHome("title")}
function menu(){toHome("menu");try{history.replaceState(null,"",location.pathname)}catch(e){}}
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
const HP0=100,QT=10,MISS=5,SHOW=3000;
const CPUS=[{name:"CPU・やさしい",p:.55,mu:6.2},{name:"CPU・ふつう",p:.7,mu:4.8},{name:"CPU・つよい",p:.85,mu:3.4}];
const EDS={mix:"まぜる",flag:"国旗",plate:"ナンバー",lang:"言葉"};
let B=null;
const f2=n=>n.toFixed(2);
function poolFor(ed){return ed==="flag"?FQ:ed==="plate"?PQ:ed==="lang"?LQ:FQ.concat(PQ,LQ)}
function setFor(q){return q.m==="flag"?new Set([q.a]):q.m==="plate"?sameLook.get(q.key):q.set}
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
async function startBattle(cfg){
  if(cfg.ed!=="flag"&&cfg.ed!=="plate"&&!LQ)await loadLang();
  const seq=shuffle(poolFor(cfg.ed).slice(),seeded("b-"+cfg.ed+"-"+cfg.seed));
  B=Object.assign({},cfg,{on:true,k:0,seq,rec:[],timers:[],
    players:[{name:store.name||"あなた",hp:HP0,streak:0,out:false,me:true}].concat(cfg.opps.slice(0,3).map(o=>({name:o.name,hp:HP0,streak:0,out:false,src:o})))});
  st.playing=true;document.body.classList.remove("home");
  hidePanels();$("qno").hidden=true;$("combo").hidden=true;$("next").hidden=true;
  $("hud").hidden=false;$("qbar").hidden=false;
  bNext();
}
function bClear(){for(const t of B.timers)clearTimeout(t);B.timers=[];clearInterval(B.tick)}
function bNext(){
  bClear();const q=B.seq[B.k%B.seq.length];
  Object.assign(B,{q,qdone:false,locked:new Set(),t0:0});
  clearMarks();renderQ(q);$("ttl").textContent=`${B.label}・第${B.k+1}問`;
  $("sheet").classList.remove("on");$("btoast").textContent="";$("tbar").style.width="100%";
  renderHud();
  requestAnimationFrame(()=>{draw();
    B.t0=performance.now();
    for(const p of B.players){if(p.me||p.out)continue;const ev=oppEv(p);if(ev)B.timers.push(setTimeout(()=>bOpp(p,ev.ok),ev.t*1000))}
    B.tick=setInterval(bTick,50);
  });
}
const bEl=()=>B.t0?(performance.now()-B.t0)/1000:0;
function bTick(){const e=bEl();$("tbar").style.width=Math.max(0,(1-e/QT)*100)+"%";if(e>=QT)bTimeUp()}
function bToast(t){const el=$("btoast");el.textContent=t;clearTimeout(B.toastT);B.toastT=setTimeout(()=>{el.textContent=""},1200)}
function bAnswer(a){
  const me=B.players[0];
  if(!B.t0||B.qdone||me.out||B.locked.has(me))return;
  const t=bEl(),ok=setFor(B.q).has(a);
  B.rec[B.k]=Math.round(t*1000)*2+(ok?1:0);
  if(ok)return bWin(me,t);
  bMiss(me);if(a)mark(a,"wrong");bToast(`ミス −${f2(MISS)}pt`);
}
function bOpp(p,ok){
  if(!B||!B.on||B.qdone||p.out||B.locked.has(p))return;
  const t=bEl();
  if(ok)return bWin(p,t);
  bMiss(p);bToast(`${p.name} ミス −${f2(MISS)}pt`);
}
function bMiss(p){
  p.hp=Math.max(0,p.hp-MISS);p.streak=0;B.locked.add(p);renderHud();
  // 残っている全員がミスしたら、その問題はおしまい
  if(B.players.every(x=>x.out||B.locked.has(x)))bResolve(null,0);
}
function bWin(p,t){bResolve(p,t)}
function bTimeUp(){bResolve(null,QT)}
function bResolve(win,t){
  if(B.qdone)return;B.qdone=true;bClear();
  const me=B.players[0];if(B.rec[B.k]==null)B.rec[B.k]=null;
  const set=setFor(B.q);for(const c of set)mark(c,"right");
  let head,sub="";
  if(win){
    win.streak++;const mult=1+0.2*(win.streak-1),dmg=Math.max(0,QT-t)*mult;
    for(const p of B.players)if(p!==win&&!p.out){p.hp=Math.max(0,p.hp-dmg);p.streak=0}
    head=`${win.me?"あなた":win.name}が ${f2(t)}秒で正解！`;
    sub=`ほかの全員に −${f2(dmg)}pt`+(mult>1?`（連続 ×${mult.toFixed(1)}）`:"");
    $("mark").textContent=win.me?"○":"×";$("mark").className="mark "+(win.me?"o":"x");
    if(win.me&&win.streak>=3)confetti(false);
  }else{
    for(const p of B.players)if(!p.out&&!B.locked.has(p)){p.hp=Math.max(0,p.hp-MISS);p.streak=0}
    head=t>=QT?"時間切れ":"全員ミス";sub=t>=QT?`答えなかった人は −${f2(MISS)}pt`:"";
    $("mark").textContent="−";$("mark").className="mark x";
  }
  for(const p of B.players)if(p.hp<=0&&!p.out){p.out=true;p.outAt=B.k}
  renderHud();
  $("bSkip").hidden=!B.players[0].out;
  // 解説
  const q=B.q,c=byA.get(q.a);
  $("rflag").src=flagURL(q.a);$("rname").textContent=head;$("rdrive").textContent=sub;
  let tip;
  if(q.m==="flag")tip=`${c.ja}：${c.tip.replace(/^(左|右)側通行。/,"")}`;
  else if(q.m==="plate")tip=`${[...set].map(x=>byA.get(x).ja).join("・")}：${q.v.m||""}`;
  else tip=`${q.lang}：${q.expl}　正解：${[...set].map(x=>byA.get(x).ja).join("・")}`;
  $("rtip").textContent=tip;$("rmemo").hidden=true;$("rsame").textContent="";$("ryours").textContent="";
  $("sheet").classList.add("on");
  focus(q.a);setTimeout(paint,50);
  B.timers.push(setTimeout(bAfter,SHOW));
}
function bAfter(){
  const alive=B.players.filter(p=>!p.out);
  if(alive.length<=1)return bEnd(); // 自分が脱落しても、決着まで観戦できる
  B.k++;bNext();
}
function renderHud(){
  $("hpRow").innerHTML=B.players.map(p=>`<div class="pc${p.me?" me":""}${p.out?" out":""}"><div class="nm2">${escH(p.me?"あなた":p.name)}${p.streak>0&&!p.out?`<span class="sk">連続${p.streak}</span>`:""}</div><div class="v">${p.out?"脱落":f2(p.hp)}</div><div class="gb"><i style="width:${p.hp/HP0*100}%"></i></div></div>`).join("");
}
function bEnd(){
  bClear();B.on=false;st.playing=false;$("sheet").classList.remove("on");clearMarks();
  const me=B.players[0],alive=B.players.filter(p=>!p.out),n=B.players.length;
  const myOut=me.out?me.outAt:Infinity;
  // 順位：自分より長く残った人の数＋1（同じ問題で脱落したら同順位）
  const rank=1+B.players.filter(p=>p!==me&&(!p.out||p.outAt>myOut)).length;
  const last=me.out?me.outAt:B.k;
  const rec=[];for(let i=0;i<=last;i++)rec.push(B.rec[i]==null?null:B.rec[i]);
  const res={rank,n,q:last+1,hp:me.hp,rec:encRec(rec)};
  $("ttl").textContent="国当てドリル";$("bSkip").hidden=true;
  $("hud").hidden=true;$("qbar").hidden=true;hidePanels();$("bend").hidden=false;
  $("bTitle").textContent=rank===1&&!me.out?"勝利！":me.out&&alive.length===0?"相打ち":"結果";
  $("bRank").textContent=`${rank}位 / ${n}人`;
  $("bSub").textContent=me.out?`${last+1}問目で脱落`:`${B.k+1}問で決着・残り ${f2(me.hp)}pt`;
  $("bList").innerHTML=B.players.slice().sort((a,b)=>((b.out?b.outAt:1e9)-(a.out?a.outAt:1e9))||(b.hp-a.hp)).map(p=>`<div class="bl"><b>${escH(p.me?"あなた":p.name)}</b><span>${p.out?"脱落":f2(p.hp)+"pt"}</span></div>`).join("");
  $("bAgain").onclick=B.again;$("bBack").onclick=B.back||menu;
  $("bBack").textContent=B.backLabel||"メニューへ";
  requestAnimationFrame(()=>{draw()});
  if(B.onEnd)B.onEnd(res);
}

// ---------- オンライン（Firebase） ----------
const FBCFG={apiKey:"AIzaSyCYvV9zrSarJiPVhkPdU2Bk7958F4UMOcs",authDomain:"geostudy-2f144.firebaseapp.com",databaseURL:"https://geostudy-2f144-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"geostudy-2f144",storageBucket:"geostudy-2f144.firebasestorage.app",messagingSenderId:"30984785033",appId:"1:30984785033:web:13e1adfb39bc1b48e6ca58"};
let fbP=null;
function loadScript(src){return new Promise((res,rej)=>{const sc=document.createElement("script");sc.src=src;sc.onload=res;sc.onerror=rej;document.head.append(sc)})}
function fb(){
  if(fbP)return fbP;
  fbP=(async()=>{
    for(const n of ["app","auth","database"])await loadScript(`https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}-compat.js`);
    if(!firebase.apps.length)firebase.initializeApp(FBCFG);
    const cred=await firebase.auth().signInAnonymously();
    return {db:firebase.database(),uid:cred.user.uid};
  })();
  const timeout=new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),12000));
  fbP=Promise.race([fbP,timeout]);
  fbP.catch(()=>{fbP=null});
  return fbP;
}
function fbErr(e){
  const c=e&&e.code||"";
  if(c==="auth/operation-not-allowed"||c==="auth/admin-restricted-operation")return "Firebaseで「匿名」ログインが有効になっていません。";
  if(/PERMISSION_DENIED/i.test(String(e&&e.message||e)))return "Firebaseのルールで読み書きが許可されていません。";
  return "オンラインにつながりませんでした。通信を確認するか、コンピューターと対戦してください。";
}
const CODEC="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode=()=>Array.from({length:5},()=>CODEC[Math.random()*CODEC.length|0]).join("");
const newSeed=()=>Math.random()*1e9|0;
function nickHTML(){return `<label class="ofield">ニックネーム（10文字まで）<input id="nick" maxlength="10" value="${escH(store.name||"")}" placeholder="ニックネーム"></label>`}
function takeNick(){const v=($("nick")?.value||"").trim().slice(0,10);store.name=v||store.name||("ゲスト"+(Math.random()*900+100|0));save();return store.name}
function showOnline(title,html){
  st.playing=false;hidePanels();$("online").hidden=false;$("qbar").hidden=true;$("hud").hidden=true;document.body.classList.add("home");
  $("onTitle").textContent=title;$("onBody").innerHTML=html;
}
const cpuOpps=n=>(n===1?[CPUS[1]]:CPUS).map(c=>({name:c.name,cpu:c}));
function cpuButtons(){return `<h3 class="oh">コンピューターと（オフラインでもOK）</h3><div class="seg" style="grid-template-columns:1fr 1fr"><button id="cpu1">1対1</button><button id="cpu4">4人戦</button></div>`}
function bindCpu(back){
  const go=n=>{takeNick();const cfg={ed:"mix",seed:newSeed(),opps:cpuOpps(n),label:"CPU戦",back,backLabel:"もどる"};cfg.again=()=>startBattle(Object.assign({},cfg,{seed:newSeed()}));startBattle(cfg)};
  $("cpu1").onclick=()=>go(1);$("cpu4").onclick=()=>go(4);
}

// フレンドと：合言葉の部屋。好きな時間に挑戦して、前に挑戦した人の記録と勝負
function openFriend(msg){
  let ed="mix";
  showOnline("フレンドと",`${nickHTML()}
    <h3 class="oh">部屋を作る</h3><div class="seg" id="edSeg">${Object.entries(EDS).map(([k,v])=>`<button data-ed="${k}" class="${k==="mix"?"on":""}">${v}</button>`).join("")}</div>
    <button class="start" id="mkRoom">部屋を作る</button>
    <h3 class="oh">合言葉で入る</h3><label class="ofield"><input id="codeIn" maxlength="5" placeholder="例：K7QM2" autocapitalize="characters"></label>
    <button class="start" id="joinRoom" style="background:#7fd6c8">入る</button>
    <p class="note" id="onMsg">${escH(msg||"")}</p>${cpuButtons()}`);
  document.querySelectorAll("#edSeg button").forEach(b=>b.onclick=()=>{ed=b.dataset.ed;document.querySelectorAll("#edSeg button").forEach(x=>x.classList.toggle("on",x===b))});
  bindCpu(()=>openFriend());
  $("mkRoom").onclick=async()=>{
    takeNick();$("onMsg").textContent="部屋を作っています…";
    try{const {db}=await fb();
      let code;for(let i=0;i<5;i++){code=newCode();if(!(await db.ref("rooms/"+code).once("value")).exists())break}
      await db.ref("rooms/"+code).set({ed,seed:newSeed(),created:firebase.database.ServerValue.TIMESTAMP});
      openRoom(code);
    }catch(e){$("onMsg").textContent=fbErr(e)}
  };
  $("joinRoom").onclick=()=>{takeNick();const c=($("codeIn").value||"").trim().toUpperCase();if(c.length!==5){$("onMsg").textContent="合言葉は5文字です";return}openRoom(c)};
}
async function openRoom(code){
  showOnline("フレンドと",`<p class="note" style="color:var(--sub)">読み込み中…</p>`);
  try{
    const {db,uid}=await fb();
    const snap=await db.ref("rooms/"+code).once("value");
    if(!snap.exists())return openFriend("その合言葉の部屋は見つかりませんでした");
    const room=snap.val(),runs=Object.values(room.runs||{}).sort((a,b)=>b.ts-a.ts);
    try{history.replaceState(null,"","#r-"+code)}catch(e){}
    const link=location.origin+location.pathname+"#r-"+code;
    showOnline("フレンドと",`<div style="text-align:center;color:var(--sub);font-size:13px">合言葉</div><div class="code">${escH(code)}</div>
      <div style="text-align:center;font-size:13px;color:var(--sub)">出題：${escH(EDS[room.ed]||"まぜる")}・挑戦した人 ${runs.length}人</div>
      <div class="share" style="margin-top:10px"><button id="copyLink">招待リンクをコピー</button></div>
      <div class="blist">${runs.length?runs.slice(0,20).map(r=>`<div class="bl"><b>${escH(r.name)}</b><span>${escH(r.res||"")}</span></div>`).join(""):`<div class="bl"><span>まだ誰も挑戦していません。最初の人はゴースト（CPU）と対戦します</span></div>`}</div>
      <button class="start" id="goRoom">挑戦する</button>
      <p class="note" id="onMsg"></p>`);
    $("copyLink").onclick=()=>{Promise.resolve().then(()=>navigator.clipboard.writeText(`国当てドリルで勝負！ 合言葉：${code}\n${link}`)).then(()=>{$("copyLink").textContent="コピーしました"},()=>{$("copyLink").textContent=link})};
    $("goRoom").onclick=()=>{
      const others=runs.filter(r=>r.uid!==uid).slice(0,3).map(r=>({name:r.name,rec:r.rec}));
      const opps=others.length?others:[{name:"ゴースト（CPU）",cpu:CPUS[1]}];
      const cfg={ed:room.ed||"mix",seed:room.seed,opps,label:"フレンド戦",back:()=>openRoom(code),backLabel:"部屋にもどる",
        onEnd:res=>{db.ref(`rooms/${code}/runs`).push({name:store.name,rec:res.rec,ts:firebase.database.ServerValue.TIMESTAMP,uid,res:`${res.rank}位/${res.n}人・${res.q}問目まで`}).catch(()=>{})}};
      cfg.again=()=>openRoom(code);
      startBattle(cfg);
    };
  }catch(e){openFriend(fbErr(e))}
}

// 誰かと：ほかの人の記録（ゴースト）と対戦。同じ問題の流れ（シード）の記録を最大3人まで集める
function openRand(msg){
  showOnline("誰かと",`${nickHTML()}<p style="font-size:14px;color:var(--sub);margin:0 0 10px">ほかの人が前に遊んだ記録（ゴースト）と、同じ問題で早押し勝負します。出題は全部の編からまぜて出ます。</p>
    <button class="start" id="findBtn">相手をさがす</button><p class="note" id="onMsg">${escH(msg||"")}</p>${cpuButtons()}`);
  bindCpu(()=>openRand());
  $("findBtn").onclick=async()=>{
    takeNick();$("onMsg").textContent="相手をさがしています…";
    try{
      const {db,uid}=await fb();
      const snap=await db.ref("ghosts").orderByChild("ts").limitToLast(80).once("value");
      const groups=new Map();
      snap.forEach(ch=>{const g=ch.val();if(!g||g.uid===uid)return;const k=String(g.seed);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(g)});
      const keys=[...groups.keys()];
      let seed,opps;
      if(keys.length){const k=keys[Math.random()*keys.length|0];seed=Number(k);opps=groups.get(k).sort((a,b)=>b.ts-a.ts).slice(0,3).map(g=>({name:g.name,rec:g.rec}))}
      else{seed=newSeed();opps=[{name:"ゴースト（CPU）",cpu:CPUS[1]}]}
      const cfg={ed:"mix",seed,opps,label:"誰かと",back:()=>openRand(),backLabel:"もどる",
        onEnd:res=>{db.ref("ghosts").push({name:store.name,seed,rec:res.rec,ts:firebase.database.ServerValue.TIMESTAMP,uid}).catch(()=>{})}};
      cfg.again=()=>{openRand();setTimeout(()=>$("findBtn").click(),0)};
      startBattle(cfg);
    }catch(e){$("onMsg").textContent=fbErr(e)}
  };
}
$("bSkip").onclick=()=>{if(B&&B.on)bEnd()};
$("goFriend").onclick=()=>openFriend();
$("goRand").onclick=()=>openRand();
{const m=/^#r-([A-Z0-9]{5})$/.exec(location.hash);if(m)setTimeout(()=>openRoom(m[1]),0)}

document.querySelectorAll(".ed[data-mode]").forEach(b=>b.onclick=()=>start("normal",b.dataset.mode));
document.querySelectorAll(".rv").forEach(b=>b.onclick=()=>start("review",b.dataset.mode));
$("dailyBtn").onclick=()=>start("daily");
$("againBtn").onclick=()=>start();$("homeBtn").onclick=home;$("next").onclick=next;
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
  feats=topojson.feature(topo,topo.objects.countries).features.filter(f=>f.properties.name!=="Antarctica");
  for(const f of feats){const a=byNum.get(f.id);if(a)featByA.set(a,f)}
  $("load").remove();draw();
}).catch(()=>{$("load").textContent="地図を読み込めませんでした。再読み込みしてください。"});
}
