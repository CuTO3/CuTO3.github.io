"use strict";
/* ================= 物理参数 ================= */
const PLATE = { w:2.5, h:7.5, y0:1.0 };
const POOL  = { normal:0.55, dip:1.6 };
const SOLV = {
  pe:      {eps:0.01, f:0, spd:1.35, label:"纯石油醚"},
  ea:      {eps:0.48, f:1, spd:0.75, label:"纯乙酸乙酯"},
  dcm:     {eps:0.32, f:0, spd:1.40, label:"纯二氯甲烷"},
  dcmpe:   {eps:0.062,f:0, spd:1.25, label:"CH₂Cl₂:PE=1:5"},
  acetone: {eps:0.56, f:1, spd:1.10, label:"丙酮"},
  meoh:    {eps:0.73, f:1, spd:1.20, label:"甲醇"},
};
const COMP = {
  benzil:      {name:"二苯乙二酮", short:"二苯乙二酮", p:0.0406, s:0.07, wE:1.0, wf:0,    col:"#ff9f0a"},
  acetanilide: {name:"乙酰苯胺",   short:"乙酰苯胺",   p:0.121,  s:0.07, wE:0.6, wf:0.15, col:"#0a84ff"},
  benzoin:     {name:"安息香",     short:"安息香",     p:0.275,  s:0.07, wE:0.15,wf:0.25, col:"#ff453a"},
};
const COMP_IDS = Object.keys(COMP);
const N_PART = 200, LAM = 300, D_LAT = 0.003, C0 = 1.73, G0 = 0.23, T_MAX = 30, MAX_LANES = 5;
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
const gauss = ()=>{ let u=0,v=0; while(!u)u=Math.random(); while(!v)v=Math.random();
                    return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };

/* ================= 状态 ================= */
let cfg = { eluent:"mix", phi:0.17,
            lanes:[ {comps:["benzoin"]}, {comps:["benzil","acetanilide"]} ],
            conc:2, r0:0.10, dip:false };
let run = null, speed = 8, uv = true, lastReal = 0;

function compUnion(){ const s=new Set(); cfg.lanes.forEach(l=>l.comps.forEach(c=>s.add(c))); return s; }
function curSolvent(){
  if(cfg.eluent!=="mix") return SOLV[cfg.eluent];
  return { eps:0.01+0.47*cfg.phi, f:cfg.phi, spd:1.30-0.55*cfg.phi,
           label: cfg.phi>=0.999 ? "纯EA" : ("PE:EA="+fmtRatio(cfg.phi)) };
}
function fmtRatio(phi){ const pe=(1-phi)/phi;
  const r = pe>=1 ? (Math.round(pe*10)/10)+":1" : "1:"+(Math.round((1/pe)*10)/10);
  return r.replace(/\.0(:|$)/,"$1"); }
function predictRf(c){ const s=curSolvent();
  const eff = COMP[c].wE*s.eps + COMP[c].wf*s.f;
  return 1/(1+Math.exp((COMP[c].p-eff)/COMP[c].s)); }
function laneX(i){ // 各点样点在板宽上的位置
  const n=cfg.lanes.length, m=0.24;
  return m + (PLATE.w-2*m)*(i+0.5)/n;
}

/* ================= DOM ================= */
const $ = id=>document.getElementById(id);
const cv=$("cv"), ctx=cv.getContext("2d");
window.addEventListener('error', function(e){
  var b = document.getElementById('err-banner');
  b.textContent = '脚本错误: ' + (e.message || e.error);
  b.style.display = 'block';
});
function setFill(inp){ const p=(inp.value-inp.min)/(inp.max-inp.min)*100;
  inp.style.setProperty('--fill', p+'%'); }
["phiEA","conc","rspot"].forEach(id=>setFill($(id)));

$("eluent").onchange = e=>{ cfg.eluent=e.target.value;
  $("ratioWrap").style.display = cfg.eluent==="mix" ? "" : "none"; refreshCfg(); };
$("phiEA").oninput = e=>{ cfg.phi=e.target.value/100; setFill(e.target); refreshCfg(); };
$("laneList").onclick = e=>{
  const mini=e.target.closest(".mini"), del=e.target.closest(".lane-del");
  if(mini){ const li=+mini.dataset.l, c=mini.dataset.c, L=cfg.lanes[li];
    L.comps.includes(c)?L.comps=L.comps.filter(x=>x!==c):L.comps.push(c); refreshCfg(); }
  else if(del){ const li=+del.dataset.del;
    if(cfg.lanes.length>1){ cfg.lanes.splice(li,1); refreshCfg(); } }
};
$("addLane").onclick = ()=>{
  if(cfg.lanes.length<MAX_LANES){ cfg.lanes.push({comps:[]}); refreshCfg(); } };
$("conc").oninput = e=>{ cfg.conc=+e.target.value; setFill(e.target); refreshCfg(); };
$("rspot").oninput = e=>{ cfg.r0=e.target.value/100; setFill(e.target); refreshCfg(); };
$("dip").onchange = e=>{ cfg.dip=e.target.checked; refreshCfg(); };
$("speedSeg").onclick = e=>{ const b=e.target.closest("button"); if(!b)return;
  speed=+b.dataset.s; [...$("speedSeg").children].forEach(x=>x.classList.toggle("on",x===b)); };
$("uvSeg").onclick = e=>{ const b=e.target.closest("button"); if(!b)return;
  uv = b.dataset.uv==="uv"; [...$("uvSeg").children].forEach(x=>x.classList.toggle("on",x===b)); };
$("btnStart").onclick = start;
$("btnFinish").onclick = ()=>fastForward();
$("btnReset").onclick = resetAll;

const CONC_TXT=["","很稀","适中","较浓","过浓","严重过载"];
function buildLaneList(){
  $("laneList").innerHTML = cfg.lanes.map((L,li)=>`
    <div class="lane"><span class="lane-name">点${li+1}</span>
      ${COMP_IDS.map(c=>`<button class="mini ${L.comps.includes(c)?"on":""}"
        data-l="${li}" data-c="${c}"
        style="${L.comps.includes(c)?`background:${COMP[c].col}`:""}">${COMP[c].short}</button>`).join("")}
      ${cfg.lanes.length>1?`<button class="lane-del" data-del="${li}" aria-label="删除点样点">✕</button>`:""}
    </div>`).join("");
  $("addLane").disabled = cfg.lanes.length>=MAX_LANES;
}
function refreshCfg(){
  buildLaneList();
  $("ratioLabel").textContent = "配比 "+fmtRatio(cfg.phi);
  $("phiLabel").textContent = Math.round(cfg.phi*100);
  $("concLabel").textContent = CONC_TXT[cfg.conc];
  $("rLabel").textContent = (cfg.r0*10).toFixed(1);
  const s=curSolvent();
  $("strengthInfo").textContent = "溶剂强度 ε° ≈ "+s.eps.toFixed(3)
    +(s.f>0&&s.f<1?" · 氢键受体组分 "+Math.round(s.f*100)+"%":"");
  const box=$("rfPredict"), u=[...compUnion()];
  if(u.length===0){ box.innerHTML='<div class="hint" style="margin:0;">请在样品点中选择组分</div>'; }
  else box.innerHTML=u.map(c=>{
    const rf=predictRf(c);
    return `<div class="rfline"><i style="background:${COMP[c].col}"></i>${COMP[c].name}<b>${rf.toFixed(3)}</b></div>`;
  }).join("");
  $("btnStart").disabled = u.length===0 || (run&&run.phase!=="idle");
}

/* ================= 模拟 ================= */
function start(){
  const u=compUnion(); if(u.size===0) return;
  const s=curSolvent();
  const C=C0*s.spd, G=G0, zMax=Math.min(PLATE.h-0.15, C/G);
  const pool = cfg.dip?POOL.dip:POOL.normal;
  const overload = clamp((cfg.conc-2)/3,0,1);
  const parts=[];
  cfg.lanes.forEach((L,li)=>{
    const xL=laneX(li);
    for(const c of L.comps){
      const rf0=predictRf(c);
      for(let i=0;i<N_PART;i++){
        const rfP = clamp(rf0*(1+gauss()*(0.04+0.35*overload)), 0.002, 0.995);
        let x = xL+gauss()*cfg.r0, y = PLATE.y0+gauss()*cfg.r0*0.6;
        x = clamp(x, 0.12, PLATE.w-0.12); y = clamp(y, PLATE.y0-0.3, PLATE.y0+0.3);
        const lost = cfg.dip && Math.random()<0.35;
        parts.push({c, lane:li, x, y, rf:rfP, mob:!lost&&Math.random()<rfP, lost,
                    kDes: LAM*rfP/(1+2.5*overload), kAds: LAM*(1-rfP)});
      }
    }
  });
  run={ phase:"drop", t:0, z:pool, zMax, C, G, pool, parts, overload,
        measured:new Map(), dipLost:cfg.dip, dropT0:performance.now() };
  $("btnStart").disabled=true; $("btnFinish").disabled=false; $("btnReset").disabled=false;
  refreshTable(null);
  $("verdict").style.display="none"; $("hints").innerHTML="";
  lastReal=performance.now();
}
function step(dt){
  const r=run; if(!r||(r.phase!=="run")) return;
  r.t+=dt;
  const u=Math.max(0, r.C/r.z - r.G);
  r.z=Math.min(r.zMax, r.z+u*dt);
  const stall = (r.z>=r.zMax-1e-4) || u<0.006;
  const n=Math.max(1, Math.ceil(dt*LAM/0.5)), h=dt/n;
  const sd=Math.sqrt(2*D_LAT*h);
  for(const p of r.parts){
    if(p.lost) continue;
    for(let k=0;k<n;k++){
      if(p.mob){
        if(r.z>p.y+0.03){ p.y+=u*h; if(p.y>r.z-0.03)p.y=r.z-0.03; }
        p.x+=gauss()*sd; p.y+=gauss()*sd*0.5;
        p.x=clamp(p.x,0.10,PLATE.w-0.10);
        if(p.y<PLATE.y0-0.35)p.y=PLATE.y0-0.35;
        if(Math.random()<1-Math.exp(-p.kAds*h)) p.mob=false;
      }else if(Math.random()<1-Math.exp(-p.kDes*h)) p.mob=true;
    }
  }
  if(stall || r.t>=T_MAX) finish();
}
function spotStats(c, li){
  const ps=run.parts.filter(p=>p.c===c&&p.lane===li&&!p.lost);
  if(ps.length<8) return null;
  const ys=ps.map(p=>p.y).sort((a,b)=>a-b);
  const xs=ps.map(p=>p.x);
  const q=f=>ys[Math.floor(ys.length*f)];
  const med=ys[ys.length>>1], q10=q(0.10), q90=q(0.90);
  const mx=xs.reduce((a,b)=>a+b,0)/xs.length;
  const sx=Math.sqrt(xs.reduce((a,b)=>a+(b-mx)*(b-mx),0)/xs.length);
  return {med, q10, q90, xc:mx, rx:Math.max(0.15, 2.1*sx)};
}
function finish(){
  run.phase="done"; run.z=Math.min(run.z,run.zMax);
  run.measured = measure();
  $("btnFinish").disabled=true;
  refreshTable(run.measured); showVerdict(run.measured); updateStatus();
}
function measure(){
  const m=new Map();
  for(const c of compUnion()){
    let rfs=[], sp=0;
    cfg.lanes.forEach((L,li)=>{
      if(!L.comps.includes(c)) return;
      const st=spotStats(c,li); if(!st) return;
      rfs.push(Math.max(0,(st.med-PLATE.y0)/Math.max(1e-6,run.z-PLATE.y0)));
      sp=Math.max(sp, st.q90-st.q10);
    });
    if(rfs.length) m.set(c,{rf:rfs.reduce((a,b)=>a+b)/rfs.length, spread:sp});
  }
  return m;
}
function fastForward(){
  if(!run||(run.phase!=="run"&&run.phase!=="drop")) return;
  run.phase="run";
  let guard=6000;
  while(run.phase==="run" && guard-->0) step(0.06);
}
function resetAll(){
  run=null;
  $("btnStart").disabled=false; $("btnFinish").disabled=true; $("btnReset").disabled=true;
  refreshTable(null); $("verdict").style.display="none"; $("hints").innerHTML="";
  refreshCfg();
}

/* ================= 结果面板 ================= */
function refreshTable(m){
  const tb=$("rfTable");
  if(!m){ tb.innerHTML='<tr><td colspan="4" style="color:var(--text2);">— 放入烧杯后开始测量 —</td></tr>'; return; }
  tb.innerHTML=[...compUnion()].map(c=>{
    const d=m.get(c), th=predictRf(c);
    let state="—";
    if(d){ state = d.spread>0.9?"严重拖尾": d.spread>0.45?"明显拖尾": d.spread>0.22?"稍宽":"清晰";
           if(cfg.dip) state+="·溶失"; }
    return `<tr><td><i style="background:${COMP[c].col}"></i>${COMP[c].name}</td>
      <td>${th.toFixed(3)}</td><td>${d&&d.rf!=null?d.rf.toFixed(3):"—"}</td><td>${state}</td></tr>`;
  }).join("");
}
function showVerdict(m){
  const v=$("verdict"); v.style.display="block";
  const arr=[...compUnion()].map(c=>({c,rf:m.get(c)?.rf})).filter(x=>x.rf!=null);
  if(arr.length<2){ v.className="verdict"; v.textContent="单组分：Rf 已测得。换不同极性的展开剂对比 Rf 变化。"; genHints(arr); return; }
  arr.sort((a,b)=>a.rf-b.rf);
  const gaps=[]; for(let i=1;i<arr.length;i++) gaps.push({d:arr[i].rf-arr[i-1].rf, lo:arr[i-1], hi:arr[i]});
  const minGap=Math.min(...gaps.map(g=>g.d));
  let cls,txt;
  if(minGap<0.08){ cls="bad"; txt=`最小 ΔRf = ${minGap.toFixed(3)}：斑点重叠，分离不足。`; }
  else if(minGap<0.15){ cls="mid"; txt=`最小 ΔRf = ${minGap.toFixed(3)}：勉强可分，建议调整配比拉开间距。`; }
  else{ cls="good"; txt=`最小 ΔRf = ${minGap.toFixed(3)} ≥ 0.15：分离良好。三组分还要看两段间隔是否均匀（ΔRf₁₂ ≈ ΔRf₂₃）。`; }
  v.className="verdict "+cls; v.textContent=txt; genHints(arr);
}
function genHints(arr){
  const u=compUnion(), h=[];
  if(cfg.eluent==="dcm" && u.has("benzoin"))
    h.push('<span>纯 CH₂Cl₂：</span>ε° 虽有 0.32，但无氢键受体位点，置换不了硅羟基上的安息香——第 6 周③"组分 1 不动"的其他因素。');
  if(cfg.eluent==="pe")
    h.push('<span>纯 PE：</span>溶剂强度 ε°≈0.01 过低，所有组分滞留原点。');
  if(cfg.conc>=4)
    h.push('<span>点样过浓：</span>固定相局部过载，停驻时间延长 → 拖尾。');
  if(run && run.t>12)
    h.push('<span>长时间展开：</span>前沿减速后扩散时间充裕，斑点半径明显变大（B/u 项）。');
  if(cfg.dip)
    h.push('<span>浸板事故：</span>弱极性溶剂中吸附 > 溶解，约 35% 样品溶失，其余照常展开。');
  if(arr.length>=3){
    const g=arr.map(x=>x.rf); const d12=g[1]-g[0], d23=g[2]-g[1];
    h.push(`<span>三组分：</span>ΔRf₁₂=${d12.toFixed(3)}，ΔRf₂₃=${d23.toFixed(3)}，总和=${(d12+d23).toFixed(3)}——总和最大且两段均匀者最佳。`);
  }
  $("hints").innerHTML=h.slice(0,3).join("<br>");
}
function updateStatus(){
  const ph={idle:"待放入",drop:"放入烧杯…",run:"展开中",done:"完成（前沿停滞）"}[run?run.phase:"idle"];
  $("stState").textContent=ph;
  $("stTime").textContent=(run?run.t:0).toFixed(1);
  $("stFront").textContent=run?(run.z-run.pool).toFixed(2):"0.00";
  if(run&&run.phase==="run"&&(run.t*10|0)%3===0){
    const saveZ=run.z; refreshTable(measure()); run.z=saveZ;
  }
}

/* ================= 绘制 ================= */
let PX=64, ORX=0, ORY=0, liftCur=0;
function resize(){
  const p=cv.parentElement, w=p.clientWidth, h=p.clientHeight;
  const dpr=window.devicePixelRatio||1;
  cv.width=Math.max(1,w*dpr); cv.height=Math.max(1,h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  PX=Math.min(w/7.4, h/9.7);
  ORX=w/2; ORY=h-22;
}
const easeInOut=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
function drawScene(now){
  resize();
  const W=cv.clientWidth, H=cv.clientHeight;
  ctx.clearRect(0,0,W,H);
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#fbfbfd"); g.addColorStop(1,"#f2f3f6");
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  const s=curSolvent();
  const plateLift = run? 0 : 2.2 + Math.sin(now/600)*0.12;
  const lift = (run&&run.phase==="drop")? plateDropOffset(now) : (run?0:plateLift);
  drawBeaker(s);
  drawPlate(lift, now, s);
}
function plateDropOffset(now){
  const d=Math.min(1,(now-run.dropT0)/900);
  if(d>=1) run.phase="run";
  return (1-easeInOut(d))*2.4;
}
function px(x){return ORX+(x-PLATE.w/2)*PX;}
function py(y){return ORY-(y+liftCur)*PX;}

function drawBeaker(s){
  const bw=5.6*PX, bh=6.4*PX, bx=ORX-bw/2, bY=ORY;
  const pool=run?run.pool:(cfg.dip?POOL.dip:POOL.normal);
  const lh=pool*PX;
  const lg=ctx.createLinearGradient(0,bY-lh,0,bY);
  lg.addColorStop(0,"rgba(150,200,235,0.35)"); lg.addColorStop(1,"rgba(110,160,210,0.30)");
  roundRect(bx+4,bY-lh,bw-8,lh,6); ctx.fillStyle=lg; ctx.fill();
  ctx.strokeStyle="rgba(90,120,160,0.4)"; ctx.lineWidth=1.4;
  ctx.beginPath(); ctx.moveTo(bx+4,bY-lh); ctx.lineTo(bx+bw-4,bY-lh); ctx.stroke();
  ctx.strokeStyle="#c7c7cc"; ctx.lineWidth=2.5;
  roundRect(bx,bY-bh,bw,bh,[4,4,12,12]); ctx.stroke();
  ctx.strokeStyle="rgba(255,255,255,0.7)"; ctx.lineWidth=1.2;
  ctx.beginPath(); ctx.moveTo(bx+5,bY-bh+10); ctx.lineTo(bx+5,bY-12); ctx.stroke();
  ctx.fillStyle="rgba(0,0,0,0.05)";
  roundRect(bx-6,bY+3,bw+12,4,2); ctx.fill();
  ctx.fillStyle="#86868b"; ctx.font="12px -apple-system,'PingFang SC',sans-serif"; ctx.textAlign="center";
  ctx.fillText(s.label, ORX, bY+20);
}
function drawPlate(lift, now, s){
  liftCur=lift;
  const x0=px(0), x1=px(PLATE.w), yTop=py(PLATE.h), yBot=py(0), w=x1-x0;
  ctx.save(); ctx.shadowColor="rgba(0,0,0,0.16)"; ctx.shadowBlur=16; ctx.shadowOffsetX=2;
  ctx.fillStyle= uv? "#e2efe0" : "#fbfbf8";
  roundRect(x0,yTop,w,yBot-yTop,6); ctx.fill(); ctx.restore();
  if(uv){
    const br=0.55+0.05*Math.sin(now/320);
    const ug=ctx.createLinearGradient(0,yBot,0,yTop);
    ug.addColorStop(0,`rgba(148,218,140,${br.toFixed(3)})`);
    ug.addColorStop(1,`rgba(196,242,186,${(br*0.55).toFixed(3)})`);
    roundRect(x0,yTop,w,yBot-yTop,6); ctx.fillStyle=ug; ctx.fill();
  }
  ctx.strokeStyle="#c7c7cc"; ctx.lineWidth=1.2;
  roundRect(x0,yTop,w,yBot-yTop,6); ctx.stroke();
  // 刻度尺
  ctx.strokeStyle="#c7c7cc"; ctx.fillStyle="#86868b"; ctx.lineWidth=1;
  ctx.font="10px -apple-system,sans-serif"; ctx.textAlign="left";
  for(let k=0;k<=7;k++){
    const Y=py(k);
    if(Y<yTop+4) continue;
    ctx.beginPath(); ctx.moveTo(x1+5,Y); ctx.lineTo(x1+(k%2?8:11),Y); ctx.stroke();
    if(k%2===0) ctx.fillText(k, x1+13, Y+3);
  }
  if(run){
    const yF=py(run.z);
    ctx.fillStyle="rgba(120,130,150,0.06)";
    roundRect(x0+1,yF,w-2,yBot-yF-1,4); ctx.fill();
    ctx.save(); ctx.strokeStyle="rgba(110,90,180,0.75)"; ctx.lineWidth=1.6;
    ctx.setLineDash([5,4]); ctx.shadowColor="rgba(110,90,180,0.5)"; ctx.shadowBlur=4;
    ctx.beginPath(); ctx.moveTo(x0-7,yF); ctx.lineTo(x1+7,yF); ctx.stroke(); ctx.restore(); ctx.setLineDash([]);
  }
  const y0p=py(PLATE.y0);
  ctx.strokeStyle="rgba(60,60,60,0.45)"; ctx.lineWidth=1.2; ctx.setLineDash([3,3]);
  ctx.beginPath(); ctx.moveTo(x0+8,y0p); ctx.lineTo(x1-8,y0p); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle="rgba(60,60,60,0.55)"; ctx.font="10px -apple-system,'PingFang SC',sans-serif"; ctx.textAlign="right";
  ctx.fillText("原点", x0-6, y0p+3);
  // 原点线上的点样位置标记
  ctx.textAlign="center";
  cfg.lanes.forEach((L,li)=>{
    const X=px(laneX(li));
    if(L.comps.length){
      ctx.strokeStyle="rgba(60,60,60,0.5)"; ctx.lineWidth=1.4;
      ctx.beginPath(); ctx.moveTo(X,y0p-4); ctx.lineTo(X,y0p+4); ctx.stroke();
    }
    ctx.fillStyle="rgba(110,110,120,0.75)"; ctx.font="9px -apple-system,'PingFang SC',sans-serif";
    ctx.fillText("点"+(li+1), X, y0p+15);
  });
  // 每个点样点 × 每个组分：一块椭圆暗斑（仅紫外可见）
  if(run && uv){
    cfg.lanes.forEach((L,li)=>{
      for(const c of L.comps){
        const st=spotStats(c,li); if(!st) continue;
        const cy=(st.q10+st.q90)/2;
        const ry=Math.max(0.13,(st.q90-st.q10)/2+0.09);
        const X=px(st.xc), Y=py(cy), RX=st.rx*PX, RY=ry*PX;
        ctx.save(); ctx.translate(X,Y); ctx.scale(RX,RY);
        const rg=ctx.createRadialGradient(0,0,0,0,0,1);
        rg.addColorStop(0,"rgba(24,34,22,0.88)");
        rg.addColorStop(0.62,"rgba(24,34,22,0.78)");
        rg.addColorStop(1,"rgba(24,34,22,0)");
        ctx.fillStyle=rg; ctx.beginPath(); ctx.arc(0,0,1,0,6.283); ctx.fill();
        ctx.restore();
      }
    });
  }
  if(run && !uv){
    ctx.fillStyle="rgba(110,110,120,0.8)"; ctx.font="12px -apple-system,'PingFang SC',sans-serif";
    ctx.textAlign="center";
    ctx.fillText("日光下无色 · 切到紫外 254nm 观察", (x0+x1)/2, yTop+(yBot-yTop)/2);
  }
  if(run&&run.phase==="done"&&run.measured){
    for(const c of compUnion()){
      const d=run.measured.get(c); if(!d||d.rf==null)continue;
      const yc=PLATE.y0+d.rf*(run.z-PLATE.y0);
      ctx.strokeStyle="rgba(20,30,20,0.4)"; ctx.setLineDash([2,3]); ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(x0-5,py(yc)); ctx.lineTo(x1+5,py(yc)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle="#3a4a3a"; ctx.font="11px -apple-system,'PingFang SC',sans-serif"; ctx.textAlign="right";
      ctx.fillText(COMP[c].name+" "+d.rf.toFixed(2), x1-8, py(yc)-7);
    }
  }
}
function roundRect(x,y,w,h,r){
  ctx.beginPath();
  const rr=Array.isArray(r)?r:[r,r,r,r];
  ctx.moveTo(x+rr[0],y); ctx.lineTo(x+w-rr[1],y); ctx.quadraticCurveTo(x+w,y,x+w,y+rr[1]);
  ctx.lineTo(x+w,y+h-rr[2]); ctx.quadraticCurveTo(x+w,y+h,x+w-rr[2],y+h);
  ctx.lineTo(x+rr[3],y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-rr[3]);
  ctx.lineTo(x,y+rr[0]); ctx.quadraticCurveTo(x,y,x+rr[0],y); ctx.closePath();
}

/* ================= 主循环 ================= */
function loop(now){
  const dtReal=Math.min(0.05,(now-lastReal)/1000); lastReal=now;
  if(run&&run.phase==="run"){ step(dtReal*speed/60); }
  updateStatus(); drawScene(now);
  requestAnimationFrame(loop);
}
refreshCfg(); requestAnimationFrame(t=>{lastReal=t;loop(t);});
