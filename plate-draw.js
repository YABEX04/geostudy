// ナンバーの図を描く（データ → SVG）と、見た目の説明文を作る
(function(){
const COL={W:["#f7f7f2","白"],Y:["#f5c518","黄色"],K:["#17191c","黒"],B:["#1f4fa8","青"],EB:["#003399","青"],R:["#c8102e","赤"],G:["#14803c","緑"],LB:["#33a8dd","水色"],GR:["#b9bcc0","灰色"],O:["#f08a1c","オレンジ"],T:["#1a9aa0","青緑"],M:["#7d1b33","えんじ色"]};
const hex=k=>(COL[k]||COL.W)[0], nm=k=>(COL[k]||COL.W)[1];
const SIZE={eu:[520,112],sq:[440,120],us:[300,150],jp:[330,165],au:[372,134],ms:[400,130]};
let uid=0;

function drawPlate(p){
  const [w,h]=SIZE[p.s]||SIZE.eu, id="pb"+(uid++);
  const r=Math.min(w,h)*0.08, band=Math.round(h*0.42);
  let x0=10,x1=w-10,y0=10,y1=h-10,o="";
  o+=`<defs><filter id="${id}" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="${h*0.045}"/></filter><clipPath id="c${id}"><rect x="3" y="3" width="${w-6}" height="${h-6}" rx="${r}"/></clipPath></defs>`;
  o+=`<rect x="3" y="3" width="${w-6}" height="${h-6}" rx="${r}" fill="${hex(p.bg)}" stroke="${p.bd?hex(p.bd):"#55595e"}" stroke-width="${p.bd?7:2.5}"/>`;
  o+=`<g clip-path="url(#c${id})">`;
  if(p.st){o+=`<rect x="0" y="3" width="${w}" height="${h*0.09}" fill="${hex(p.st)}"/><rect x="0" y="${h-3-h*0.09}" width="${w}" height="${h*0.09}" fill="${hex(p.st)}"/>`;y0+=h*0.08;y1-=h*0.08}
  if(p.top){const th=h*0.24;o+=`<rect x="0" y="0" width="${w}" height="${th+3}" fill="${hex(p.top)}"/>`;o+=`<rect x="${w*0.06}" y="${th*0.35}" width="${w*0.06}" height="${th*0.45}" fill="#fff" opacity=".85"/><rect x="${w*0.34}" y="${th*0.35}" width="${w*0.32}" height="${th*0.4}" rx="3" fill="#fff" opacity=".75" filter="url(#${id})"/>`;y0=th+4}
  if(p.bot){const th=h*0.22;o+=`<rect x="0" y="${h-th-3}" width="${w}" height="${th+3}" fill="${hex(p.bot)}"/>`;y1=h-th-4}
  if(p.sc==="hills"){o+=`<path d="M0 ${h*0.75} Q${w*0.2} ${h*0.35} ${w*0.4} ${h*0.7} T${w*0.8} ${h*0.6} T${w} ${h*0.7} V${h} H0Z" fill="#7fb069" opacity=".55"/><circle cx="${w*0.78}" cy="${h*0.38}" r="${h*0.14}" fill="#f2a33a" opacity=".55"/>`}
  if(p.L){
    const bw=Math.max(40,w*0.09);
    if(p.L.flag){const n=p.L.flag.length;p.L.flag.forEach((c,i)=>{o+=`<rect x="0" y="${i*h/n}" width="${bw+3}" height="${h/n+1}" fill="${hex(c)}"/>`})}
    else{o+=`<rect x="0" y="0" width="${bw+3}" height="${h}" fill="${hex(p.L.eu?"EB":p.L.c)}"/>`;
      if(p.L.eu){const cx=bw/2+3,cy=h*0.33,rr=bw*0.26;for(let i=0;i<12;i++){const a=i/12*Math.PI*2;o+=`<circle cx="${cx+rr*Math.cos(a)}" cy="${cy+rr*Math.sin(a)}" r="${bw*0.045}" fill="#ffcc00"/>`}}
      o+=`<rect x="${bw*0.2+3}" y="${h*0.62}" width="${bw*0.6}" height="${h*0.2}" rx="2" fill="#fff" opacity=".9" filter="url(#${id})"/>`}
    x0=bw+14;
  }
  if(p.R){const bw=Math.max(40,w*0.09);o+=`<rect x="${w-bw-3}" y="0" width="${bw+3}" height="${h}" fill="${hex(p.R.c)}"/>`;o+=`<rect x="${w-bw*0.8-3}" y="${h*0.55}" width="${bw*0.6}" height="${h*0.22}" rx="2" fill="${p.R.c==="Y"?"#17191c":"#fff"}" opacity=".85" filter="url(#${id})"/>`;x1=w-bw-12}
  if(p.em==="region"){const bw=w*0.2;o+=`<line x1="${w-bw-6}" y1="0" x2="${w-bw-6}" y2="${h}" stroke="#17191c" stroke-width="5"/>`;o+=`<rect x="${w-bw*0.55}" y="${h*0.66}" width="${bw*0.35}" height="${h*0.17}" fill="#fff" stroke="#999"/><rect x="${w-bw*0.55}" y="${h*0.72}" width="${bw*0.35}" height="${h*0.055}" fill="#1f4fa8"/><rect x="${w-bw*0.55}" y="${h*0.775}" width="${bw*0.35}" height="${h*0.055}" fill="#c8102e"/>`;o+=`<rect x="${w-bw*0.8}" y="${h*0.15}" width="${bw*0.6}" height="${h*0.4}" rx="3" fill="#17191c" filter="url(#${id})"/>`;x1=w-bw-14}
  if(p.em==="box"){const bw=w*0.13;o+=`<line x1="${w-bw-6}" y1="${h*0.12}" x2="${w-bw-6}" y2="${h*0.88}" stroke="${hex(p.fg)}" stroke-width="4"/><rect x="${w-bw*0.85}" y="${h*0.25}" width="${bw*0.6}" height="${h*0.5}" rx="3" fill="${hex(p.fg)}" opacity=".88" filter="url(#${id})"/>`;x1=w-bw-14}
  if(p.em==="crestL"||p.em==="flagL"){const ex=x0+4,ey=h*0.28,ew=h*0.32,eh=h*0.44;
    o+=p.em==="crestL"?shield(ex,ey,ew,eh,"#c8102e","#1f4fa8"):`<rect x="${ex}" y="${ey+eh*0.15}" width="${ew*1.3}" height="${eh*0.7}" fill="#1f4fa8"/><rect x="${ex+ew*0.35}" y="${ey+eh*0.15}" width="${ew*0.25}" height="${eh*0.7}" fill="#c8102e"/><rect x="${ex}" y="${ey+eh*0.4}" width="${ew*1.3}" height="${eh*0.2}" fill="#c8102e"/>`;x0+=ew*1.5}
  if(p.em==="crest2"){const ew=h*0.3,eh=h*0.42;o+=shield(14,h*0.29,ew,eh,"#c8102e","#fff",1)+shield(w-14-ew,h*0.29,ew,eh,"#1f4fa8","#fff");x0=14+ew+14;x1=w-14-ew-14}
  if(p.tt){o+=`<rect x="${w*0.3}" y="${y0+1}" width="${w*0.4}" height="${h*0.11}" rx="3" fill="${hex(p.tt)}" opacity=".8" filter="url(#${id})"/>`;y0+=h*0.15}
  if(p.bt){o+=`<rect x="${w*0.3}" y="${y1-h*0.12}" width="${w*0.4}" height="${h*0.1}" rx="3" fill="${hex(p.bt)}" opacity=".8" filter="url(#${id})"/>`;y1-=h*0.15}
  // 文字（ぼかし）：まとまりを3つ並べる。真ん中に飾りが入る場合は隙間をあける
  const mid=p.em==="crest"||p.em==="checker"||p.em==="seals"||p.em==="crestflag";
  const ty=y0+(y1-y0)*0.14, tH=(y1-y0)*0.72, g1=mid?h*0.5:h*0.18, g2=h*0.18, segW=(x1-x0-g1-g2)/3;
  [x0,x0+segW+g1,x0+segW*2+g1+g2].forEach(x=>{o+=`<rect x="${x}" y="${ty}" width="${segW}" height="${tH}" rx="4" fill="${hex(p.fg)}" opacity=".88" filter="url(#${id})"/>`});
  if(mid){const cx=x0+segW+g1/2,cy=y0+(y1-y0)/2,s=h*0.36;
    if(p.em==="crest")o+=shield(cx-s*0.35,cy-s*0.5,s*0.7,s,"#c8102e","#fff");
    if(p.em==="checker"){const q=s/4;for(let i=0;i<4;i++)for(let j=0;j<4;j++)o+=`<rect x="${cx-s/2+i*q}" y="${cy-s/2+j*q}" width="${q}" height="${q}" fill="${(i+j)%2?"#fff":"#c8102e"}"/>`;o+=`<rect x="${cx-s/2}" y="${cy-s/2}" width="${s}" height="${s}" fill="none" stroke="#c8102e" stroke-width="2"/>`}
    if(p.em==="seals")o+=`<circle cx="${cx}" cy="${cy-s*0.32}" r="${s*0.27}" fill="#2a6bc4" stroke="#fff" stroke-width="2"/><circle cx="${cx}" cy="${cy+s*0.32}" r="${s*0.27}" fill="#e7b62e" stroke="#555" stroke-width="2"/>`;
    if(p.em==="crestflag")o+=`<rect x="${cx-s*0.3}" y="${cy-s*0.55}" width="${s*0.6}" height="${s*0.13}" fill="#c8102e"/><rect x="${cx-s*0.3}" y="${cy-s*0.42}" width="${s*0.6}" height="${s*0.13}" fill="#fff" stroke="#ccc" stroke-width=".5"/><rect x="${cx-s*0.3}" y="${cy-s*0.29}" width="${s*0.6}" height="${s*0.13}" fill="#2a8c4a"/>`+shield(cx-s*0.25,cy-s*0.08,s*0.5,s*0.62,"#c8102e","#fff");
  }
  o+=`</g>`;
  return `<svg class="plate" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ナンバープレートの図">${o}</svg>`;
}
function shield(x,y,w,h,c1,c2,cross){
  let s=`<path d="M${x} ${y}h${w}v${h*0.55}q0 ${h*0.35} ${-w/2} ${h*0.45}q${-w/2} ${-h*0.1} ${-w/2} ${-h*0.45}z" fill="${c1}" stroke="#333" stroke-width="1.2"/>`;
  s+=cross?`<rect x="${x+w*0.42}" y="${y+h*0.15}" width="${w*0.16}" height="${h*0.6}" fill="#fff"/><rect x="${x+w*0.2}" y="${y+h*0.37}" width="${w*0.6}" height="${h*0.16}" fill="#fff"/>`:`<rect x="${x+w*0.25}" y="${y+h*0.2}" width="${w*0.5}" height="${h*0.3}" fill="${c2}" opacity=".85"/>`;
  return s;
}

function describe(p){
  const s=[];
  const shape={us:"短く縦長のアメリカ型",jp:"小さく縦長の型",au:"少し短めの型",ms:"メルコスール型",sq:"やや短めの型"}[p.s];
  s.push(`${nm(p.bg)}地に${nm(p.fg)}い文字`.replace("黄色い","黄色の").replace("水色い","水色の").replace("灰色い","灰色の").replace("えんじ色い","えんじ色の").replace("オレンジい","オレンジの").replace("緑い","緑の"));
  if(shape)s.push(shape);
  if(p.L)s.push(p.L.eu?"左にEUの青い帯":p.L.flag?"左に国旗の帯（"+p.L.flag.map(nm).join("・")+"）":`左に${nm(p.L.c)}の帯`);
  if(p.R)s.push(`右に${nm(p.R.c)}の帯`);
  if(p.top)s.push(`上に${nm(p.top)}の帯`);
  if(p.bot)s.push(`下に${nm(p.bot)}の帯`);
  if(p.sc)s.push("背景に絵");
  if(p.st)s.push(`上下に${nm(p.st)}の線`);
  if(p.bd)s.push(`${nm(p.bd)}の縁取り`);
  if(p.tt)s.push("上に小さな文字");
  if(p.bt)s.push("下に小さな文字");
  const em={crest:"真ん中に紋章",crestL:"左に紋章",crest2:"両端に紋章",checker:"真ん中に赤白の市松模様",seals:"真ん中に丸いシール2つ",crestflag:"真ん中に国旗と紋章",flagL:"左に小さな旗",region:"右に地域番号の枠",box:"右に地域番号の四角"}[p.em];
  if(em)s.push(em);
  return s.join("・");
}
// 見た目が同じかどうかの比較用（文字の中身は関係なし）
function stable(o){if(Array.isArray(o))return "["+o.map(stable).join(",")+"]";if(o&&typeof o==="object")return "{"+Object.keys(o).sort().map(k=>JSON.stringify(k)+":"+stable(o[k])).join(",")+"}";return JSON.stringify(o)}
function lookKey(p){return p?stable(p):"none"}
window.PlateDraw={drawPlate,describe,lookKey};
})();
