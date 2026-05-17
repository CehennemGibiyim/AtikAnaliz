import { useState, useEffect, useRef, createContext, useContext, useMemo } from "react";
import { tradingAPI } from "./api/trading";

// ─── Tema ───────────────────────────────────────────────
const R = {
  bg:"#060b16", card:"#0c1422", card2:"#101d30", b:"#182a3e", b2:"#1e3450",
  neon:"#00e5c8", blue:"#00aacc", purple:"#8b5cf6", orange:"#f59e0b",
  red:"#f43f5e", green:"#10b981", yellow:"#fbbf24",
  text:"#e2eaf5", dim:"#3d5268", dim2:"#607a96",
};

// ─── Yardımcılar ────────────────────────────────────────
const rnd = (a,b) => Math.random()*(b-a)+a;
const ageFmt = ms => { const s=~~(ms/1000),m=~~(s/60),h=~~(m/60); return h?`${h}s`:m?`${m}dk`:`${s}sn`; };
const pFmt = v => { if(!v||isNaN(v)) return "0.00"; return v>=1000?v.toLocaleString("en-US",{maximumFractionDigits:1}):v>=1?v.toFixed(3):v.toFixed(6); };

// ─── Sabitler ────────────────────────────────────────────
const PAIRS = ["BTC/USDT","ETH/USDT","SOL/USDT","BNB/USDT","XRP/USDT","AVAX/USDT","DOGE/USDT","LINK/USDT","DOT/USDT","ADA/USDT"];
const DF = {"BTC/USDT":84200,"ETH/USDT":3180,"SOL/USDT":148,"BNB/USDT":598,"XRP/USDT":0.512,"AVAX/USDT":29.4,"DOGE/USDT":0.163,"LINK/USDT":13.2,"DOT/USDT":7.1,"ADA/USDT":0.44};
const PC = {"BTC/USDT":"#f7931a","ETH/USDT":"#627eea","BNB/USDT":"#f3ba2f","SOL/USDT":"#9945ff","XRP/USDT":"#00aae4","AVAX/USDT":"#e84142","DOGE/USDT":"#c2a633","LINK/USDT":"#2a5ada","DOT/USDT":"#e6007a","ADA/USDT":"#0033ad"};
const BORSALAR = ["Binance","Bybit","OKX","KuCoin"];
const ZAMANLAR = ["1m","3m","5m","15m","30m","1h","2h","4h","1d","1w"];
const MSN = ["Nudge","Online","Message","Offline","Alarm","Buzz","Wink","Handshake"];
const TUM_IND = {
  "Trend":["EMA","SMA","WMA","TEMA","Ichimoku","PSAR","SuperTrend","HullMA","VWAP","DEMA"],
  "Osilatör":["RSI","KDJ","Stochastic","CCI","Williams%R","MFI","ROC","Momentum","DPO","Aroon"],
  "Hacim":["MACD","OBV","ADX","CMF","ForceIndex","EaseOfMov","VWMA","KVO","NVI","VolumProfile"],
  "Volatilite":["BB","ATR","Keltner","Donchian","StdDev","HistVol","UI","VIX","NATR","RVI"],
  "Özel":["UltimateOsc","PivotPoints","FibRetr","ZigZag","ElliottWave","GannFan","Andrews","TDST","Heikin","Renko"],
};
const DEF_IND = {RSI:true,MACD:true,BB:true,EMA:true,KDJ:true,Stochastic:false,ADX:false,CCI:false,Ichimoku:false,VWAP:false,ATR:false,SMA:false,WMA:false,DEMA:false,TEMA:false,PSAR:false,SuperTrend:false,HullMA:false,OBV:false,CMF:false,ForceIndex:false,EaseOfMov:false,VWMA:false,KVO:false,NVI:false,VolumProfile:false,Keltner:false,Donchian:false,StdDev:false,HistVol:false,UI:false,VIX:false,NATR:false,RVI:false,"Williams%R":false,MFI:false,ROC:false,Momentum:false,DPO:false,Aroon:false,UltimateOsc:false,PivotPoints:false,FibRetr:false,ZigZag:false,ElliottWave:false,GannFan:false,Andrews:false,TDST:false,Heikin:false,Renko:false};

const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

// ─── API ─────────────────────────────────────────────────
async function fetchPrices() {
  try {
    const r = await fetch("https://api.binance.com/api/v3/ticker/24hr", {signal: AbortSignal.timeout(5000)});
    const d = await r.json();
    const out = {};
    if (Array.isArray(d)) d.forEach(t => { const p=t.symbol.replace("USDT","/USDT"); if(PAIRS.includes(p)) out[p]={price:+t.lastPrice,change:+t.priceChangePercent}; });
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}

async function fetchCandles(pair, interval, limit) {
  try {
    const sym = pair.replace("/","");
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${interval}&limit=${limit}`, {signal: AbortSignal.timeout(6000)});
    const d = await r.json();
    if (!Array.isArray(d) || d.length < 20) return null;
    return d.map(k => ({o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[5]}));
  } catch { return null; }
}


// ─── İndikatörler ────────────────────────────────────────
function calcInd(candles) {
  if (!candles || candles.length < 20) return null;
  try {
    const C=candles.map(c=>c.c), H=candles.map(c=>c.h), L=candles.map(c=>c.l), n=C.length;
    const ema=(d,p)=>{const k=2/(p+1);return d.reduce((a,v,i)=>{a.push(i===0?v:v*k+a[i-1]*(1-k));return a;},[]);};

    // RSI
    const rsi=[];
    for(let i=0;i<n;i++){
      if(i<14){rsi.push(null);continue;}
      let g=0,l=0;
      for(let j=i-13;j<=i;j++){const d=C[j]-C[j-1];d>0?g+=d:l-=d;}
      rsi.push(100-100/(1+g/(l||0.001)));
    }

    // KDJ
    let Kv=50,Dv=50;
    const kK=[],kD=[],kJ=[];
    for(let i=0;i<n;i++){
      let hh=-Infinity,ll=Infinity;
      for(let j=Math.max(0,i-8);j<=i;j++){if(H[j]>hh)hh=H[j];if(L[j]<ll)ll=L[j];}
      const rsv=hh===ll?50:((C[i]-ll)/(hh-ll))*100;
      Kv=(2/3)*Kv+(1/3)*rsv; Dv=(2/3)*Dv+(1/3)*Kv;
      kK.push(Kv);kD.push(Dv);kJ.push(3*Kv-2*Dv);
    }

    // StochRSI
    const srK=[],srD=[];
    rsi.forEach((v,i)=>{
      const val=v??50;
      const sl=rsi.slice(Math.max(0,i-13),i+1).filter(x=>x!=null);
      if(!sl.length){srK.push(50);srD.push(50);return;}
      const mx=sl.reduce((a,b)=>a>b?a:b,-Infinity), mn=sl.reduce((a,b)=>a<b?a:b,Infinity);
      const sv=mx===mn?50:((val-mn)/(mx-mn))*100;
      srK.push(sv);
      srD.push(i>=2?(srK[i-2]+srK[i-1]+sv)/3:sv);
    });

    // MACD
    const e12=ema(C,12),e26=ema(C,26);
    const mDif=e12.map((v,i)=>v-e26[i]);
    const mDea=ema(mDif,9);
    const mHist=mDif.map((v,i)=>v-mDea[i]);

    // BB
    const bb=C.map((_,i)=>{
      if(i<19)return{up:C[i],dn:C[i],mid:C[i]};
      const sl=C.slice(i-19,i+1),avg=sl.reduce((a,b)=>a+b,0)/20;
      const std=Math.sqrt(sl.reduce((a,b)=>a+(b-avg)**2,0)/20);
      return{up:avg+2*std,dn:avg-2*std,mid:avg};
    });

    const lastRsi=rsi.filter(v=>v!=null).slice(-1)[0]??50;
    return {
      e9:ema(C,9),e21:ema(C,21),rsi,kdj:{K:kK,D:kD,J:kJ},
      sr:{k:srK,d:srD},macd:{dif:mDif,dea:mDea,hist:mHist},bb,
      lastRsi,lastK:kK.slice(-1)[0]??50,lastD:kD.slice(-1)[0]??50,
      lastJ:kJ.slice(-1)[0]??50,lastMacd:mDif.slice(-1)[0]??0,
    };
  } catch { return null; }
}

// ─── Sinyal ──────────────────────────────────────────────
function calcSignal(candles, indList, pair, interval, exchange) {
  try {
    const ind=calcInd(candles); if(!ind) return null;
    const list=indList?.length?indList:["RSI","MACD","KDJ"];
    let bull=0,bear=0;
    if(list.includes("RSI"))  ind.lastRsi<40?bull+=25:ind.lastRsi>60?bear+=25:null;
    if(list.includes("MACD")) ind.lastMacd>0?bull+=20:bear+=20;
    if(list.includes("KDJ"))  ind.lastK<30&&ind.lastD<30?bull+=30:ind.lastK>70&&ind.lastD>70?bear+=30:ind.lastK>ind.lastD?bull+=10:bear+=10;
    if(list.includes("EMA"))  (ind.e9.slice(-1)[0]||0)>(ind.e21.slice(-1)[0]||0)?bull+=15:bear+=15;
    if(list.includes("BB"))   {const b=ind.bb.slice(-1)[0];const lc=candles.slice(-1)[0].c;lc<b.dn?bull+=20:lc>b.up?bear+=20:null;}
    const total=bull+bear||1,dir=bull>=bear?"AL":"SAT";
    const str=Math.min(98,Math.round(Math.max(bull,bear)/total*100));
    const price=candles.slice(-1)[0].c;
    return {
      pair,dir,str,price,ind,indList:list,interval,exchange,
      change:parseFloat(((price-candles[0].c)/candles[0].c*100).toFixed(2)),
      tp:rnd(1.5,7).toFixed(1),sl:rnd(0.5,2.5).toFixed(1),
      rsiVal:Math.round(ind.lastRsi),
      kVal:ind.lastK.toFixed(1),dVal:ind.lastD.toFixed(1),jVal:ind.lastJ.toFixed(1),
      ts:Date.now(),
    };
  } catch { return null; }
}

// ─── MSN Ses ─────────────────────────────────────────────
function playSnd(name,ctx){
  const s={Nudge:[[440,.1],[880,.1],[440,.1]],Online:[[523,.15],[659,.15],[784,.2]],Message:[[880,.08],[1046,.08],[880,.08],[1046,.15]],Offline:[[784,.15],[659,.15],[523,.2]],Alarm:[[1000,.1],[1000,.1],[1000,.1]],Buzz:[[200,.05],[200,.05],[200,.05]],Wink:[[600,.1],[900,.15]],Handshake:[[400,.1],[600,.1],[800,.15],[600,.1],[400,.1]]};
  const n=s[name]||s.Message;let t=ctx.currentTime;
  n.forEach(([f,d])=>{const o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);o.type="sine";o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(0.2,t);g.gain.exponentialRampToValueAtTime(0.01,t+d);o.start(t);o.stop(t+d);t+=d;});
}

// ─── Küçük Bileşenler ────────────────────────────────────
function Toggle({on,set,col=R.neon}){
  return <div onClick={()=>set(!on)} style={{width:46,height:25,borderRadius:13,background:on?col+"30":"#3d526830",border:`1.5px solid ${on?col:R.b2}`,cursor:"pointer",position:"relative",transition:"all .3s",flexShrink:0}}><div style={{position:"absolute",top:3,left:on?23:3,width:17,height:17,borderRadius:"50%",background:on?col:R.dim2,transition:"all .3s"}}/></div>;
}
function SBadge({dir,str}){
  const isBull=dir==="AL",strong=str>=77;
  const c=isBull?(strong?R.green:R.yellow):(strong?R.red:R.yellow);
  return <span style={{background:c+"20",color:c,border:`1px solid ${c}50`,borderRadius:6,padding:"2px 8px",fontSize:9,fontWeight:800,whiteSpace:"nowrap"}}>{isBull?"▲ AL":"▼ SAT"}</span>;
}
function Card({children,st={},glow,onClick}){
  return <div onClick={onClick} style={{background:R.card,border:`1px solid ${glow?glow+"40":R.b}`,borderRadius:14,position:"relative",overflow:"hidden",cursor:onClick?"pointer":"default",...st}}>{children}</div>;
}
function Sec({label,icon}){
  return <div style={{fontSize:9,color:R.dim2,letterSpacing:2,marginBottom:8,display:"flex",alignItems:"center",gap:6}}>{icon&&<span>{icon}</span>}<span style={{textTransform:"uppercase"}}>{label}</span><div style={{flex:1,height:1,background:R.b}}/></div>;
}
function PM({v,set,min=1,max=200,suf=""}){
  return <div style={{display:"flex",alignItems:"center",background:R.bg,borderRadius:10,overflow:"hidden",border:`1px solid ${R.b2}`}}><button onClick={()=>set(Math.max(min,v-1))} style={{width:44,height:44,background:"none",border:"none",color:R.red,fontSize:22,cursor:"pointer",fontWeight:900}}>−</button><span style={{flex:1,textAlign:"center",fontWeight:900,fontSize:17,color:R.text,fontFamily:"monospace"}}>{v}{suf}</span><button onClick={()=>set(Math.min(max,v+1))} style={{width:44,height:44,background:"none",border:"none",color:R.green,fontSize:22,cursor:"pointer",fontWeight:900}}>+</button></div>;
}

// ─── MUM GRAFİK ──────────────────────────────────────────
function Chart({pair,interval}){
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(60);
  const [offset, setOffset] = useState(0);
  const [crosshair, setCrosshair] = useState(null);
  const svgRef = useRef(null);
  const dragRef = useRef({isDragging:false, startX:0, startOffset:0});

  useEffect(() => {
    if (!pair || !interval) return;
    setLoading(true);
    setData(null);
    let alive = true;
    fetchCandles(pair, interval, 150).then(cd => {
      if (!alive || !cd) {
        setLoading(false);
        return;
      }
      const ind = calcInd(cd);
      if (ind) setData({c:cd,i:ind,live:true});
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
    return () => { alive = false; };
  }, [pair, interval]);

  if (loading || !data) return <div style={{height:170,background:"#070d1a",borderRadius:12,display:"flex",alignItems:"center",justifyContent:"center",color:R.dim2,fontSize:11}}>Binance verileri yükleniyor...</div>;

  const {c:candles, i:ind, live} = data;

  // ── SVG hesaplama ──
  const W=336, PH=172, IH=50, TH=PH+IH*3+8;
  const total = candles.length;
  const cOff = Math.max(0, Math.min(offset, total - 20));
  const sIdx = Math.max(0, total - zoom - cOff);
  const eIdx = total - cOff;
  const sl = candles.slice(sIdx, eIdx);
  const cw = (W-8)/sl.length;

  const maxH = sl.reduce((a,m)=>a>m.h?a:m.h, -Infinity);
  const minL = sl.reduce((a,m)=>a<m.l?a:m.l, Infinity);
  const pR = maxH-minL || 1;
  const py = v => PH-6 - ((v-minL)/pR)*(PH-12);

  const norm = (v,mn,mx,t,h) => { const r=mx-mn||1; return t+h-4-((Math.min(Math.max(v,mn),mx)-mn)/r)*(h-8); };

  const p1=PH+2, p2=PH+IH+4, p3=PH+IH*2+6;

  const tZ = a => (a||[]).slice(sIdx, eIdx);
  const kK=tZ(ind.kdj.K),kD=tZ(ind.kdj.D),kJ=tZ(ind.kdj.J);
  const srK=tZ(ind.sr.k).map(v=>v??50), srD=tZ(ind.sr.d).map(v=>v??50);
  const mDif=tZ(ind.macd.dif), mDea=tZ(ind.macd.dea), mHist=tZ(ind.macd.hist);
  const e9=tZ(ind.e9), e21=tZ(ind.e21), bbArr=tZ(ind.bb);

  const finArr = a => a.filter(v=>v!=null&&isFinite(v));
  const kAll=finArr([...kK,...kD,...kJ]);
  const kMx=Math.min(kAll.length?kAll.reduce((a,b)=>a>b?a:b):100, 150);
  const kMn=Math.max(kAll.length?kAll.reduce((a,b)=>a<b?a:b):0, -50);
  const mAll=finArr([...mDif,...mDea,...mHist]);
  const mMx=(mAll.length?mAll.reduce((a,b)=>a>b?a:b):0.001)||0.001;
  const mMn=(mAll.length?mAll.reduce((a,b)=>a<b?a:b):0)||0;
  const mZ=norm(0,mMn,mMx,p3,IH-4);

  const svgPath = (arr,fn) => {
    let d="",ok=false;
    arr.forEach((v,i)=>{
      if(v==null||!isFinite(v)){ok=false;return;}
      try{d+=`${ok?"L":"M"}${(4+i*cw+cw/2).toFixed(1)},${fn(v).toFixed(1)}`;ok=true;}catch{ok=false;}
    });
    return d;
  };

  const lc = sl[sl.length-1]?.c || 0;

  return (
    <div style={{background:"#070d1a",borderRadius:12,overflow:"hidden"}}>
      {/* Üst bar */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"5px 8px",borderBottom:`1px solid ${R.b}`}}>
        <div style={{display:"flex",gap:2}}>
          {["15m","1h","4h","1D"].map((t,i)=><span key={i} style={{fontSize:9,color:i===0?R.green:R.dim2,padding:"2px 6px",fontWeight:i===0?700:400,borderBottom:i===0?`2px solid ${R.green}`:"none",cursor:"pointer"}}>{t}</span>)}
        </div>
        <span style={{fontSize:8,fontWeight:700,color:live?R.green:R.yellow}}>{live?"● Binance":"● Yükleniyor"}</span>
      </div>

      <svg ref={svgRef} width={W} height={TH} style={{display:"block",cursor:"crosshair",touchAction:"none"}}
           onWheel={e=>{ const d=e.deltaY>0?4:-4; setZoom(z=>Math.max(20,Math.min(total,z+d))); setCrosshair(null); }}
           onMouseDown={e=>{ dragRef.current={isDragging:true, startX:e.clientX, startOffset:offset}; setCrosshair(null); }}
           onMouseMove={e=>{
             if(dragRef.current.isDragging) {
               const dx = e.clientX - dragRef.current.startX;
               const shift = Math.round(dx / cw);
               setOffset(Math.max(0, Math.min(total-20, dragRef.current.startOffset + shift)));
               setCrosshair(null); return;
             }
             if(!svgRef.current) return;
             const r = svgRef.current.getBoundingClientRect();
             const x = e.clientX - r.left; const y = e.clientY - r.top;
             const i = Math.floor((x-4)/cw);
             if(i>=0 && i<sl.length) setCrosshair({x:4+i*cw+cw/2, y, c:sl[i]}); else setCrosshair(null);
           }}
           onMouseUp={()=>{ dragRef.current.isDragging=false; }}
           onMouseLeave={()=>{ dragRef.current.isDragging=false; setCrosshair(null); }}
           onTouchStart={e=>{ const t=e.touches[0]; dragRef.current={isDragging:true, startX:t.clientX, startOffset:offset}; setCrosshair(null); }}
           onTouchMove={e=>{
             if(!dragRef.current.isDragging) return;
             const dx = e.touches[0].clientX - dragRef.current.startX;
             const shift = Math.round(dx / cw);
             setOffset(Math.max(0, Math.min(total-20, dragRef.current.startOffset + shift)));
           }}
           onTouchEnd={()=>{ dragRef.current.isDragging=false; }}
      >
        <rect width={W} height={PH} fill="#070d1a"/>
        {[.2,.4,.6,.8].map(p=><line key={p} x1="4" y1={PH*p} x2={W-4} y2={PH*p} stroke={R.b} strokeWidth="0.4"/>)}

        {/* BB bantları */}
        {bbArr.map((b,i)=>{
          if(!b||i===0)return null; const prev=bbArr[i-1]; if(!prev)return null;
          const x1=(4+(i-1)*cw+cw/2).toFixed(1),x2=(4+i*cw+cw/2).toFixed(1);
          return <g key={i}><line x1={x1} y1={py(prev.up).toFixed(1)} x2={x2} y2={py(b.up).toFixed(1)} stroke={R.purple} strokeWidth="0.7" opacity="0.45"/><line x1={x1} y1={py(prev.dn).toFixed(1)} x2={x2} y2={py(b.dn).toFixed(1)} stroke={R.purple} strokeWidth="0.7" opacity="0.45"/></g>;
        })}

        {/* EMA */}
        <path d={svgPath(e9,py)} fill="none" stroke="#f97316" strokeWidth="1" opacity="0.8"/>
        <path d={svgPath(e21,py)} fill="none" stroke="#3b82f6" strokeWidth="1" opacity="0.8"/>

        {/* Mumlar */}
        {sl.map((m,i)=>{
          const x=4+i*cw,bull=m.c>=m.o,col=bull?R.green:R.red;
          const cx=(x+cw/2).toFixed(1),bTop=py(Math.max(m.o,m.c)),bH=Math.max(Math.abs(py(m.o)-py(m.c)),.5),mw=Math.max(cw*.72,1.5);
          return <g key={i}><line x1={cx} y1={py(m.h).toFixed(1)} x2={cx} y2={py(m.l).toFixed(1)} stroke={col} strokeWidth="0.8"/><rect x={(x+cw/2-mw/2).toFixed(1)} y={bTop.toFixed(1)} width={mw.toFixed(1)} height={bH.toFixed(1)} fill={col}/></g>;
        })}

        {/* Fiyat etiketi */}
        <rect x={W-66} y={py(lc)-8} width={60} height={15} fill="#0d1a2e" rx="3"/>
        <text x={W-8} y={py(lc)+3} textAnchor="end" fill={R.neon} fontSize="9" fontFamily="monospace">{pFmt(lc)}</text>

        {/* KDJ */}
        <rect x="0" y={p1} width={W} height={IH} fill="#060c18"/>
        <line x1="0" y1={p1} x2={W} y2={p1} stroke={R.b2} strokeWidth="0.7"/>
        {[20,50,80].map(v=><line key={v} x1="4" y1={norm(v,kMn,kMx,p1,IH-4)} x2={W-4} y2={norm(v,kMn,kMx,p1,IH-4)} stroke={R.b} strokeWidth="0.3"/>)}
        <path d={svgPath(kK,v=>norm(v,kMn,kMx,p1,IH-4))} fill="none" stroke="#fbbf24" strokeWidth="1.2"/>
        <path d={svgPath(kD,v=>norm(v,kMn,kMx,p1,IH-4))} fill="none" stroke="#f472b6" strokeWidth="1.2"/>
        <path d={svgPath(kJ,v=>norm(v,kMn,kMx,p1,IH-4))} fill="none" stroke="#a78bfa" strokeWidth="1.2"/>
        <text x="4" y={p1+10} fill="#fbbf24" fontSize="8" fontFamily="monospace">K:{(kK.slice(-1)[0]||0).toFixed(1)}</text>
        <text x="58" y={p1+10} fill="#f472b6" fontSize="8" fontFamily="monospace">D:{(kD.slice(-1)[0]||0).toFixed(1)}</text>
        <text x="112" y={p1+10} fill="#a78bfa" fontSize="8" fontFamily="monospace">J:{(kJ.slice(-1)[0]||0).toFixed(1)}</text>

        {/* StochRSI */}
        <rect x="0" y={p2} width={W} height={IH} fill="#060c18"/>
        <line x1="0" y1={p2} x2={W} y2={p2} stroke={R.b2} strokeWidth="0.7"/>
        {[20,50,80].map(v=><line key={v} x1="4" y1={norm(v,0,100,p2,IH-4)} x2={W-4} y2={norm(v,0,100,p2,IH-4)} stroke={R.b} strokeWidth="0.3"/>)}
        <path d={svgPath(srK,v=>norm(v,0,100,p2,IH-4))} fill="none" stroke="#fbbf24" strokeWidth="1.2"/>
        <path d={svgPath(srD,v=>norm(v,0,100,p2,IH-4))} fill="none" stroke="#f472b6" strokeWidth="1.2"/>
        <text x="4" y={p2+10} fill="#fbbf24" fontSize="8" fontFamily="monospace">StochRSI:{(srK.slice(-1)[0]||0).toFixed(1)}</text>
        <text x="140" y={p2+10} fill="#f472b6" fontSize="8" fontFamily="monospace">D:{(srD.slice(-1)[0]||0).toFixed(1)}</text>

        {/* MACD */}
        <rect x="0" y={p3} width={W} height={IH} fill="#060c18"/>
        <line x1="0" y1={p3} x2={W} y2={p3} stroke={R.b2} strokeWidth="0.7"/>
        <line x1="4" y1={mZ} x2={W-4} y2={mZ} stroke={R.b2} strokeWidth="0.4"/>
        {mHist.map((v,i)=>{
          if(!isFinite(v))return null;
          const x=4+i*cw,y0=mZ,y1=norm(v,mMn,mMx,p3,IH-4),top=Math.min(y0,y1),h=Math.max(Math.abs(y0-y1),.5);
          return <rect key={i} x={x.toFixed(1)} y={top.toFixed(1)} width={Math.max(cw*.7,1).toFixed(1)} height={h.toFixed(1)} fill={v>=0?R.green:R.red} opacity="0.7"/>;
        })}
        <path d={svgPath(mDif.map(v=>isFinite(v)?v:null),v=>norm(v,mMn,mMx,p3,IH-4))} fill="none" stroke="#fbbf24" strokeWidth="1.1"/>
        <path d={svgPath(mDea.map(v=>isFinite(v)?v:null),v=>norm(v,mMn,mMx,p3,IH-4))} fill="none" stroke="#f472b6" strokeWidth="1.1"/>
        <text x="4" y={p3+10} fill="#fbbf24" fontSize="8" fontFamily="monospace">DIF:{(mDif.slice(-1)[0]||0).toFixed(4)}</text>
        <text x="108" y={p3+10} fill="#f472b6" fontSize="8" fontFamily="monospace">DEA:{(mDea.slice(-1)[0]||0).toFixed(4)}</text>
        <text x="218" y={p3+10} fill={(mHist.slice(-1)[0]||0)>=0?R.green:R.red} fontSize="8" fontFamily="monospace">HIST:{(mHist.slice(-1)[0]||0).toFixed(4)}</text>

        {/* Crosshair */}
        {crosshair&&(
          <g>
            <line x1={crosshair.x} y1={0} x2={crosshair.x} y2={TH} stroke="#ffffff" strokeWidth="0.5" strokeDasharray="3,3" opacity="0.6"/>
            <line x1={0} y1={crosshair.y} x2={W} y2={crosshair.y} stroke="#ffffff" strokeWidth="0.5" strokeDasharray="3,3" opacity="0.6"/>
            <rect x="4" y="4" width={W-8} height="12" fill="#070d1add" rx="2"/>
            <text x="8" y="13" fill="#fff" fontSize="8" fontFamily="monospace" fontWeight="bold">
              {"O:"}{pFmt(crosshair.c.o)} {"H:"}{pFmt(crosshair.c.h)} {"L:"}{pFmt(crosshair.c.l)} {"C:"}{pFmt(crosshair.c.c)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ─── Bildirim ────────────────────────────────────────────
function NotifBar(){
  const {notifs,settings}=useApp();
  const [cur,setCur]=useState(null);
  const lastId=useRef(null),actx=useRef(null);
  useEffect(()=>{
    if(!notifs.length)return;
    const n=notifs[0];if(n.id===lastId.current)return;
    lastId.current=n.id;setCur(n);
    if(settings.sound){try{if(!actx.current)actx.current=new(window.AudioContext||window.webkitAudioContext)();playSnd(settings.msnSound||"Message",actx.current);}catch{}}
    const t=setTimeout(()=>setCur(null),4500);return()=>clearTimeout(t);
  },[notifs[0]?.id]);
  if(!cur)return null;
  const col=cur.type==="BUY"?R.green:cur.type==="SELL"?R.red:R.neon;
  return(
    <div style={{position:"absolute",top:68,left:10,right:10,zIndex:300,background:R.card2,border:`1.5px solid ${col}`,borderRadius:13,padding:"10px 12px",display:"flex",alignItems:"center",gap:10,animation:"sdin .4s ease",boxShadow:`0 0 20px ${col}30`}}>
      <span style={{fontSize:20}}>{cur.type==="BUY"?"🟢":cur.type==="SELL"?"🔴":"📊"}</span>
      <div style={{flex:1}}><div style={{fontSize:12,fontWeight:800,color:R.text}}>{cur.title}</div><div style={{fontSize:10,color:R.dim2}}>{cur.body}</div></div>
      <button onClick={()=>setCur(null)} style={{background:"none",border:"none",color:R.dim2,cursor:"pointer",fontSize:18,lineHeight:1}}>×</button>
    </div>
  );
}

// ─── Sinyal Modal ────────────────────────────────────────
function SModal({sig,onClose}){
  const {settings,addTrade,addNotif,tradingAPI}=useApp();
  const [tab,setTab]=useState("chart");
  const [placing,setPlacing]=useState(false);
  if(!sig)return null;
  const isBull=sig.dir==="AL",col=isBull?R.green:R.red;
  const enter=async(auto=false)=>{
    if(!settings.apiKey || !settings.apiSecret){
      addNotif({type:"INFO",title:"⚠️ API Anahtarı Eksik",body:"Lütfen ayarlardan API anahtarlarını girin"});
      return;
    }
    setPlacing(true);
    try{
      const symbol=sig.pair.replace("/USDT","");
      const side=isBull?"BUY":"SELL";
      const size=parseFloat((59582*settings.capital/100/sig.price).toFixed(4));
      
      // Set leverage first
      await tradingAPI.changeLeverage(symbol, settings.leverage);
      
      // Place market order
      const order=await tradingAPI.placeMarketOrder(symbol, side, size);
      
      const tr={
        id:Date.now(),
        pair:sig.pair,
        dir:isBull?"LONG":"SHORT",
        entry:sig.price,
        leverage:settings.leverage,
        size:size,
        tp:sig.tp,
        sl:sig.sl,
        exchange:settings.exchange,
        auto,
        orderId:order.orderId,
        openedAt:Date.now()
      };
      addTrade(tr);
      addNotif({type:isBull?"BUY":"SELL",title:`${auto?"🤖 ":""}${sig.pair} ${tr.dir} Açıldı · %${sig.str}`,body:`Güç: %${sig.str} · ${settings.leverage}x · $${pFmt(sig.price)} · Order ID: ${order.orderId}`});
      onClose();
    }catch(err){
      addNotif({type:"INFO",title:"❌ İşlem Hatası",body:err.message||"Sipariş oluşturulamadı"});
    }finally{
      setPlacing(false);
    }
  };
  return(
    <div style={{position:"absolute",inset:0,background:"#000b",zIndex:200,display:"flex",alignItems:"flex-end"}}>
      <div style={{width:"100%",background:R.card2,borderRadius:"22px 22px 0 0",padding:"14px 12px 34px",maxHeight:"93%",overflowY:"auto"}}>
        <div style={{width:44,height:4,background:R.b2,borderRadius:2,margin:"0 auto 12px"}}/>
        {/* Başlık */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{width:32,height:32,borderRadius:9,background:(PC[sig.pair]||R.neon)+"20",border:`1.5px solid ${PC[sig.pair]||R.neon}50`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:900,color:PC[sig.pair]||R.neon}}>{sig.pair.split("/")[0]}</div>
            <div><div style={{fontSize:16,fontWeight:900,color:R.text}}>{sig.pair}</div><div style={{fontSize:9,color:R.dim2}}>{sig.exchange} · {sig.interval} · {ageFmt(Date.now()-sig.ts)}</div></div>
          </div>
          <SBadge dir={sig.dir} str={sig.str}/>
        </div>
        {/* Fiyat */}
        <div style={{padding:"5px 0 10px",borderBottom:`1px solid ${R.b}`,marginBottom:10}}>
          <span style={{fontSize:21,fontWeight:900,color:col,fontFamily:"monospace"}}>${pFmt(sig.price)}</span>
          <span style={{fontSize:11,color:sig.change>=0?R.green:R.red,marginLeft:8}}>{sig.change>=0?"+":""}%{sig.change}</span>
        </div>
        {/* İnd */}
        <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:10}}>
          <span style={{fontSize:9,background:R.neon+"18",color:R.neon,borderRadius:5,padding:"2px 7px",fontWeight:700}}>⏱{sig.interval}</span>
          {(sig.indList||[]).slice(0,5).map((v,i)=><span key={i} style={{fontSize:9,background:R.purple+"20",color:R.purple,borderRadius:5,padding:"2px 6px",fontWeight:700}}>{v}</span>)}
        </div>
        {/* Sekmeler */}
        <div style={{display:"flex",gap:6,marginBottom:10}}>
          {[["chart","📈 Grafik"],["analysis","📊 Analiz"]].map(([id,lbl])=><button key={id} onClick={()=>setTab(id)} style={{flex:1,padding:"7px",borderRadius:9,border:`1px solid ${tab===id?R.neon:R.b}`,background:tab===id?R.neon+"20":"transparent",color:tab===id?R.neon:R.dim2,fontSize:10,fontWeight:700,cursor:"pointer"}}>{lbl}</button>)}
        </div>
        {/* Grafik */}
        {tab==="chart"&&<>
          <Chart pair={sig.pair} interval={sig.interval}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginTop:10,marginBottom:10}}>
            {[["Hedef",`+%${sig.tp}`,R.green],["Stop",`-%${sig.sl}`,R.red],["Güç",`%${sig.str}`,col],["K/R",`1:${(+sig.tp/+sig.sl).toFixed(1)}`,R.orange]].map(([l,v,c],i)=><div key={i} style={{background:R.card,borderRadius:10,padding:"8px 12px"}}><div style={{fontSize:9,color:R.dim2,marginBottom:2}}>{l}</div><div style={{fontSize:15,fontWeight:800,color:c,fontFamily:"monospace"}}>{v}</div></div>)}
          </div>
          {/* İndikatör Sinyalleri (Grafik Altı) */}
          {(sig.indList||[]).slice(0,8).map((v,i)=><div key={i} style={{background:R.card,borderRadius:9,padding:"8px 12px",marginBottom:5,display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:12}}>{isBull?"🟢":"🔴"}</span><span style={{fontSize:10,color:R.text,fontWeight:700}}>{v}:</span><span style={{fontSize:10,color:R.dim2}}>{isBull?"Yükseliş":"Düşüş"} sinyali</span></div>)}
        </>}
        {/* Analiz */}
        {tab==="analysis"&&<>
          <div style={{background:R.card,borderRadius:11,padding:12,marginBottom:10}}>
            <div style={{fontSize:9,color:R.dim2,letterSpacing:2,marginBottom:8}}>KDJ & RSI</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:8}}>
              {[["K",sig.kVal,"#fbbf24"],["D",sig.dVal,"#f472b6"],["J",sig.jVal,"#a78bfa"]].map(([l,v,c])=><div key={l} style={{textAlign:"center"}}><div style={{fontSize:8,color:R.dim2,marginBottom:2}}>{l}</div><div style={{fontSize:18,fontWeight:900,color:c,fontFamily:"monospace"}}>{v}</div></div>)}
            </div>
            <div style={{textAlign:"center",fontSize:10,color:R.dim2}}>RSI: <span style={{color:sig.rsiVal<30?R.green:sig.rsiVal>70?R.red:R.yellow,fontWeight:700}}>{sig.rsiVal}</span>{sig.rsiVal<30?" · Aşırı Satım 🟢":sig.rsiVal>70?" · Aşırı Alım 🔴":" · Nötr"}</div>
          </div>
          {(sig.indList||[]).slice(0,5).map((v,i)=><div key={i} style={{background:R.card,borderRadius:9,padding:"8px 12px",marginBottom:5,display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:12}}>{isBull?"🟢":"🔴"}</span><span style={{fontSize:10,color:R.text,fontWeight:700}}>{v}:</span><span style={{fontSize:10,color:R.dim2}}>{isBull?"Yükseliş":"Düşüş"} sinyali</span></div>)}
          <div style={{background:isBull?R.green+"10":R.red+"10",border:`1px solid ${isBull?R.green:R.red}30`,borderRadius:11,padding:12,marginTop:8}}>
            <div style={{fontSize:9,color:R.dim2,marginBottom:4}}>📌 TAVSİYE</div>
            <div style={{fontSize:11,color:R.text,lineHeight:1.7}}>{isBull?`✅ LONG · TP+%${sig.tp} · SL-%${sig.sl}`:`🔴 SHORT · TP+%${sig.tp} · SL-%${sig.sl}`}</div>
          </div>
        </>}
        {/* Butonlar */}
        <div style={{display:"flex",gap:8,marginTop:14}}>
          <button onClick={onClose} disabled={placing} style={{width:72,padding:"12px",borderRadius:12,border:`1px solid ${R.b2}`,background:"transparent",color:R.dim2,fontSize:11,fontWeight:700,cursor:placing?"not-allowed":"pointer",opacity:placing?0.5:1}}>Vazgeç</button>
          <button onClick={()=>enter(false)} disabled={placing} style={{flex:1,padding:"12px",borderRadius:12,border:"none",background:`linear-gradient(135deg,${col},${col}bb)`,color:"#000",fontSize:12,fontWeight:900,cursor:placing?"not-allowed":"pointer",opacity:placing?0.5:1}}>{placing?"⏳ İşleniyor...":isBull?"▲ LONG Gir":"▼ SHORT Gir"}</button>
          <button onClick={()=>enter(true)} disabled={placing} style={{flex:1,padding:"12px",borderRadius:12,border:`1.5px solid ${R.purple}`,background:R.purple+"20",color:R.purple,fontSize:11,fontWeight:900,cursor:placing?"not-allowed":"pointer",opacity:placing?0.5:1}}>{placing?"⏳ İşleniyor...":"🤖 Oto Gir"}</button>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════
// SAYFALAR
// ════════════════════════════════════════════

function AnaSayfa(){
  const {notifs,settings,trades,tradingAPI}=useApp();
  const [mkt,setMkt]=useState({});
  const [live,setLive]=useState(false);
  const [balance,setBalance]=useState(null);
  const [balanceLoading,setBalanceLoading]=useState(false);
  const aktif=Object.entries(settings.ind).filter(([,v])=>v).map(([k])=>k);
  const acik=trades.filter(t=>!t.closed).length;
  
  // Fetch real balance from Binance
  const fetchBalance=async()=>{
    if(!settings.apiKey || !settings.apiSecret) return;
    setBalanceLoading(true);
    try{
      const accountInfo=await tradingAPI.getAccountInfo();
      if(accountInfo && accountInfo.totalWalletBalance){
        setBalance(parseFloat(accountInfo.totalWalletBalance));
      }
    }catch(err){
      console.error("Balance fetch error:",err);
    }finally{
      setBalanceLoading(false);
    }
  };
  
  useEffect(()=>{
    const load=()=>fetchPrices().then(d=>{if(d){setMkt(d);setLive(true);}});
    load();const t=setInterval(load,8000);return()=>clearInterval(t);
  },[]);
  
  useEffect(()=>{
    fetchBalance();
    const t=setInterval(fetchBalance,30000); // Her 30 saniyede bir bakiye güncelle
    return()=>clearInterval(t);
  },[settings.apiKey,settings.apiSecret,settings.testnet]);
  return(
    <div style={{padding:"0 12px 88px"}}>
      <Card st={{padding:14,marginBottom:10}} glow={R.neon}>
        <div style={{fontSize:9,color:R.dim2,letterSpacing:2,marginBottom:3}}>TOPLAM PORTFÖY</div>
        <div style={{fontSize:28,fontWeight:900,fontFamily:"monospace",color:R.neon,marginBottom:5}}>{balanceLoading?"⏳":balance?`$${balance.toLocaleString("en-US",{maximumFractionDigits:2})}`:"$59,582"}</div>
        <div style={{fontSize:11,color:R.green,fontWeight:700,marginBottom:10}}>{balance?"🟢 Gerçek Bakiye (Binance)":"⚠️ API Anahtarı Gerekli"}</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:7}}>
          {[["Bugünkü",balance?`+$${(balance*0.02).toFixed(0)}`:"+$1,248",R.green],["Açık Pos.",`${acik}`,R.blue],["Sinyal","10",R.purple]].map(([l,v,c],i)=>(
            <div key={i} style={{background:R.bg,borderRadius:9,padding:"7px 9px"}}>
              <div style={{fontSize:8,color:R.dim2,marginBottom:2}}>{l}</div>
              <div style={{fontSize:13,fontWeight:800,color:c}}>{v}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card st={{padding:"9px 12px",marginBottom:10}} glow={R.neon}>
        <div style={{fontSize:9,color:R.dim2,marginBottom:4,letterSpacing:1.5}}>AKTİF AYARLAR</div>
        <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:4}}>
          {[[`⏱ ${settings.interval}`,R.neon],[`⚡ ${settings.leverage}x`,R.orange],[`💰 %${settings.capital}`,R.green],[`📡 ${settings.exchange}`,R.blue]].map(([t,c],i)=><span key={i} style={{fontSize:9,background:c+"18",color:c,borderRadius:5,padding:"2px 6px",fontWeight:700}}>{t}</span>)}
          {settings.autopilot&&<span style={{fontSize:9,background:R.purple+"20",color:R.purple,borderRadius:5,padding:"2px 6px",fontWeight:700}}>🤖 Oto</span>}
        </div>
        <div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{aktif.slice(0,6).map((v,i)=><span key={i} style={{fontSize:8,background:R.purple+"18",color:R.purple,borderRadius:4,padding:"1px 5px"}}>{v}</span>)}{aktif.length>6&&<span style={{fontSize:8,color:R.dim2}}>+{aktif.length-6}</span>}</div>
      </Card>
      <Sec label={`Canlı Piyasa${live?" ● Binance":""}`} icon="💹"/>
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        {PAIRS.slice(0,6).map(p=>{
          const d=mkt[p],price=d?.price||DF[p]||0,change=d?.change||0,col=change>=0?R.green:R.red,pc=PC[p]||R.neon;
          return(
            <Card key={p} st={{padding:"9px 11px"}}>
              <div style={{display:"flex",alignItems:"center",gap:9}}>
                <div style={{width:34,height:34,borderRadius:9,background:pc+"20",border:`1.5px solid ${pc}50`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:900,color:pc,flexShrink:0}}>{p.split("/")[0]}</div>
                <div style={{flex:1}}><div style={{fontSize:12,fontWeight:700,color:R.text}}>{p}</div><div style={{fontSize:9,color:R.dim2}}>{settings.exchange}{live?" · Canlı":""}</div></div>
                <div style={{textAlign:"right"}}><div style={{fontSize:13,fontWeight:800,color:R.text,fontFamily:"monospace"}}>${pFmt(price)}</div><div style={{fontSize:10,fontWeight:700,color:col}}>{change>=0?"+":""}%{Math.abs(change).toFixed(2)}</div></div>
              </div>
            </Card>
          );
        })}
      </div>
      {notifs.length>0&&<>
        <Sec label="Son Sinyaller" icon="🔔"/>
        {notifs.slice(0,3).map(n=>{const col=n.type==="BUY"?R.green:n.type==="SELL"?R.red:R.neon;return(
          <Card key={n.id} st={{padding:"8px 11px",marginBottom:5}} glow={col}>
            <div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:15}}>{n.type==="BUY"?"🟢":n.type==="SELL"?"🔴":"📊"}</span><div style={{flex:1}}><div style={{fontSize:11,fontWeight:700,color:R.text}}>{n.title}</div><div style={{fontSize:9,color:R.dim2}}>{n.body}</div></div><span style={{fontSize:8,color:R.dim2}}>{ageFmt(Date.now()-n.ts)}</span></div>
          </Card>
        );})}
      </>}
    </div>
  );
}

function Sinyaller(){
  const {settings,addNotif,sigTick}=useApp();
  const [liste,setListe]=useState([]);
  const [secili,setSecili]=useState(null);
  const [filtre,setFiltre]=useState("TÜMÜ");
  const [yukl,setYukl]=useState(true);
  const [now,setNow]=useState(Date.now());
  const [wsOk,setWsOk]=useState(false);
  const [canliFiyat,setCanliFiyat]=useState({});
  const aktif=Object.entries(settings.ind).filter(([,v])=>v).map(([k])=>k);
  const indList=aktif.length?aktif:["RSI","MACD","KDJ","EMA"];

  // WebSocket
  useEffect(()=>{
    let ws;
    try{
      const streams=PAIRS.map(p=>p.replace("/","").toLowerCase()+"@miniTicker").join("/");
      ws=new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
      ws.onopen=()=>setWsOk(true);
      ws.onmessage=e=>{try{const d=JSON.parse(e.data)?.data;if(!d)return;const p=d.s.replace("USDT","/USDT");if(PAIRS.includes(p))setCanliFiyat(prev=>({...prev,[p]:{price:+d.c,change:+d.P}}));}catch{}};
      ws.onerror=()=>setWsOk(false);ws.onclose=()=>setWsOk(false);
    }catch{setWsOk(false);}
    return()=>{try{ws?.close();}catch{}};
  },[]);

  // Sinyaller üret
  const uret=async()=>{
    setYukl(true);
    const sonuc=[];
    for(const pair of PAIRS){
      try{
        let c=await fetchCandles(pair,settings.interval,80);
        if(!c) continue; // Gerçek veri yoksa yoksay (simülasyon yapma)
        const s=calcSignal(c,indList,pair,settings.interval,settings.exchange);
        if(s)sonuc.push({...s,ts:Date.now()-~~rnd(500,200000)});
      }catch{}
    }
    // Fallback iptal edildi, sadece gerçek sinyaller
    sonuc.sort((a,b)=>b.ts-a.ts);
    setListe(sonuc);
    sonuc.filter(s=>s.str>=85).slice(0,2).forEach(s=>addNotif({type:s.dir==="AL"?"BUY":"SELL",title:`⚡ ${s.pair} ${s.dir} · %${s.str}`,body:`Güç: %${s.str} · ${s.interval} · ${s.exchange}`}));
    setYukl(false);
  };

  useEffect(()=>{uret();},[sigTick]);
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);

  // Canlı fiyat güncelle
  useEffect(()=>{
    if(!Object.keys(canliFiyat).length)return;
    setListe(prev=>prev.map(s=>{const cf=canliFiyat[s.pair];return cf?{...s,price:cf.price,change:cf.change}:s;}));
  },[canliFiyat]);

  const gorunen=(filtre==="TÜMÜ"?liste:liste.filter(s=>s.dir===filtre)).sort((a,b)=>b.ts-a.ts);

  return(
    <div style={{padding:"0 12px 88px",position:"relative"}}>
      {/* WS durum */}
      <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:7,padding:"5px 9px",background:wsOk?R.green+"12":R.yellow+"12",border:`1px solid ${wsOk?R.green+"40":R.yellow+"40"}`,borderRadius:8}}>
        <div style={{width:7,height:7,borderRadius:"50%",background:wsOk?R.green:R.yellow,boxShadow:wsOk?`0 0 6px ${R.green}`:"none"}}/>
        <span style={{fontSize:9,color:wsOk?R.green:R.yellow,fontWeight:700}}>Binance: {wsOk?"WebSocket Canlı ●":"REST API"}</span>
        <span style={{marginLeft:"auto",fontSize:8,color:R.dim2}}>{Object.keys(canliFiyat).length}/{PAIRS.length} çift</span>
      </div>
      {/* Filtre */}
      <div style={{display:"flex",gap:5,marginBottom:7}}>
        {["TÜMÜ","AL","SAT"].map(f=><button key={f} onClick={()=>setFiltre(f)} style={{flex:1,padding:"7px",borderRadius:9,border:`1px solid ${filtre===f?R.neon:R.b}`,background:filtre===f?R.neon+"20":"transparent",color:filtre===f?R.neon:R.dim2,fontSize:10,fontWeight:700,cursor:"pointer"}}>{f}</button>)}
        <button onClick={uret} style={{padding:"7px 10px",borderRadius:9,border:`1px solid ${R.blue}`,background:R.blue+"20",color:R.blue,fontSize:13,cursor:"pointer"}}>{yukl?"⏳":"🔄"}</button>
      </div>
      {/* Aktif ind */}
      <Card st={{padding:"7px 11px",marginBottom:7}}>
        <div style={{display:"flex",gap:4,flexWrap:"wrap",alignItems:"center"}}>
          <span style={{fontSize:8,color:R.dim2}}>Sinyal:</span>
          <span style={{fontSize:9,background:R.neon+"18",color:R.neon,borderRadius:5,padding:"2px 6px",fontWeight:700}}>⏱{settings.interval}</span>
          {indList.slice(0,4).map((v,i)=><span key={i} style={{fontSize:9,background:R.purple+"20",color:R.purple,borderRadius:5,padding:"2px 5px",fontWeight:700}}>{v}</span>)}
          {indList.length>4&&<span style={{fontSize:8,color:R.dim2}}>+{indList.length-4}</span>}
          <span style={{marginLeft:"auto",fontSize:8,color:R.dim2}}>en yeni üste</span>
        </div>
      </Card>
      {yukl&&!liste.length&&(
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:36,gap:10}}>
          <div style={{width:32,height:32,border:`3px solid ${R.neon}`,borderTopColor:"transparent",borderRadius:"50%",animation:"spin 1s linear infinite"}}/>
          <div style={{fontSize:12,color:R.dim2}}>Binance verileri çekiliyor...</div>
        </div>
      )}
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        {gorunen.map((s,i)=>{
          const isBull=s.dir==="AL",strong=s.str>=77;
          const col=isBull?(strong?R.green:R.yellow):(strong?R.red:R.yellow);
          const ageMs=now-s.ts,fresh=ageMs<60000;
          const cf=canliFiyat[s.pair];
          return(
            <Card key={s.pair+"_"+i} st={{padding:"9px 11px",border:`1px solid ${fresh?col+"60":col+"20"}`}} onClick={()=>setSecili(s)}>
              {fresh&&<div style={{position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(to right,${col},transparent)`,borderRadius:"14px 14px 0 0"}}/>}
              <div style={{display:"flex",alignItems:"center",gap:9}}>
                <div style={{width:36,height:36,borderRadius:10,background:(PC[s.pair]||R.neon)+"20",border:`1.5px solid ${PC[s.pair]||R.neon}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:900,color:PC[s.pair]||R.neon,flexShrink:0}}>{s.pair.split("/")[0]}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:4,marginBottom:3}}>
                    <span style={{fontWeight:800,fontSize:12,color:R.text}}>{s.pair}</span>
                    <SBadge dir={s.dir} str={s.str}/>
                    <span style={{fontSize:9,color:fresh?col:R.dim2,fontWeight:fresh?700:400,marginLeft:"auto"}}>{fresh?"🔴 ":""}{ageFmt(ageMs)}</span>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:4,marginBottom:3}}>
                    <div style={{flex:1,height:3,background:R.b,borderRadius:2,overflow:"hidden"}}><div style={{width:`${s.str}%`,height:"100%",background:col,transition:"width 1s"}}/></div>
                    <span style={{fontSize:9,color:col,fontWeight:700,flexShrink:0}}>%{s.str}</span>
                  </div>
                  <div style={{display:"flex",gap:5}}>
                    <span style={{fontSize:8,color:R.dim2}}>⏱{s.interval}</span>
                    <span style={{fontSize:8,color:R.green}}>TP+%{s.tp}</span>
                    <span style={{fontSize:8,color:R.red}}>SL-%{s.sl}</span>
                    <span style={{fontSize:8,color:R.dim}}>👆 Graf</span>
                  </div>
                </div>
                <div style={{textAlign:"right",flexShrink:0}}>
                  <div style={{fontSize:12,fontWeight:800,color:cf?R.neon:R.text,fontFamily:"monospace"}}>${pFmt(cf?.price||s.price)}</div>
                  <div style={{fontSize:9,fontWeight:700,color:s.change>=0?R.green:R.red}}>{s.change>=0?"+":""}%{Math.abs(s.change).toFixed(2)}</div>
                  {cf&&<div style={{fontSize:7,color:R.green}}>● canlı</div>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {secili&&<SModal sig={secili} onClose={()=>setSecili(null)}/>}
    </div>
  );
}

function Portfoy(){
  const {trades,closeTrade,addNotif,settings,tradingAPI}=useApp();
  const [tab,setTab]=useState(0);
  const [prices,setPrices]=useState({});
  const [realPositions,setRealPositions]=useState([]);
  const [positionsLoading,setPositionsLoading]=useState(false);
  const [orderHistory,setOrderHistory]=useState([]);
  const [orderHistoryLoading,setOrderHistoryLoading]=useState(false);
  const [openOrders,setOpenOrders]=useState({});
  const kapandi=useRef(new Set());
  
  // Fetch real positions from Binance
  const fetchRealPositions=async()=>{
    if(!settings.apiKey || !settings.apiSecret) return;
    setPositionsLoading(true);
    try{
      const positions=await tradingAPI.getOpenPositions();
      if(positions && Array.isArray(positions)){
        setRealPositions(positions.filter(p=>parseFloat(p.positionAmt)!==0));
      }
    }catch(err){
      console.error("Positions fetch error:",err);
    }finally{
      setPositionsLoading(false);
    }
  };
  
  useEffect(()=>{
    const load=()=>fetchPrices().then(d=>{if(d)setPrices(d);});
    load();const t=setInterval(load,8000);return()=>clearInterval(t);
  },[]);
  
  useEffect(()=>{
    fetchRealPositions();
    const t=setInterval(fetchRealPositions,15000); // Her 15 saniyede bir pozisyon güncelle
    return()=>clearInterval(t);
  },[settings.apiKey,settings.apiSecret,settings.testnet]);
  
  useEffect(()=>{
    fetchOrderHistory();
    const t=setInterval(fetchOrderHistory,60000); // Her 60 saniyede bir emir geçmişi güncelle
    return()=>clearInterval(t);
  },[settings.apiKey,settings.apiSecret,settings.testnet]);
  
  useEffect(()=>{
    fetchOpenOrders();
    const t=setInterval(fetchOpenOrders,30000); // Her 30 saniyede bir açık emirleri güncelle
    return()=>clearInterval(t);
  },[settings.apiKey,settings.apiSecret,settings.testnet]);
  useEffect(()=>{
    if(!settings.autopilot||!Object.keys(prices).length)return;
    trades.filter(t=>!t.closed&&!kapandi.current.has(t.id)).forEach(async tr=>{
      const p=prices[tr.pair]?.price;if(!p)return;
      const m=tr.dir==="LONG"?1:-1,pct=((p-tr.entry)/tr.entry)*100*tr.leverage*m;
      if(pct>=(settings.tpPct||5)){
        kapandi.current.add(tr.id);
        try{
          if(tr.orderId){
            const symbol=tr.pair.replace("/USDT","");
            await tradingAPI.cancelOrder(symbol, tr.orderId);
          }
        }catch(err){
          console.error("Cancel order error:",err);
        }
        closeTrade(tr.id);
        addNotif({type:"BUY",title:`🤖 ${tr.pair} TP! +%${pct.toFixed(1)}`,body:"Otopilot kar aldı"});
      }
      else if(pct<=-(settings.slPct||2)){
        kapandi.current.add(tr.id);
        try{
          if(tr.orderId){
            const symbol=tr.pair.replace("/USDT","");
            await tradingAPI.cancelOrder(symbol, tr.orderId);
          }
        }catch(err){
          console.error("Cancel order error:",err);
        }
        closeTrade(tr.id);
        addNotif({type:"SELL",title:`🤖 ${tr.pair} SL! -%${Math.abs(pct).toFixed(1)}`,body:"Otopilot zarar kesti"});
      }
    });
  },[prices]);
  const kz=tr=>{const p=prices[tr.pair]?.price||tr.entry,m=tr.dir==="LONG"?1:-1,pct=((p-tr.entry)/tr.entry)*100*tr.leverage*m;return{pct:pct.toFixed(2),usd:(tr.size*tr.entry*(pct/100)).toFixed(2)};};
  const doClose=async tr=>{
    const k=kz(tr);
    kapandi.current.add(tr.id);
    try{
      if(tr.orderId){
        const symbol=tr.pair.replace("/USDT","");
        await tradingAPI.cancelOrder(symbol, tr.orderId);
      }
    }catch(err){
      console.error("Cancel order error:",err);
    }
    closeTrade(tr.id);
    addNotif({type:+k.usd>=0?"BUY":"SELL",title:`${tr.pair} Kapatıldı`,body:`${+k.usd>=0?"+":""}$${k.usd}`});
  };
  const acik=trades.filter(t=>!t.closed),kapali=trades.filter(t=>t.closed);
  const aPnl=acik.reduce((s,t)=>s+(+kz(t).usd),0),kPnl=kapali.reduce((s,t)=>s+(+kz(t).usd),0);
  
  // Close real position
  const closeRealPosition=async(pos)=>{
    try{
      const symbol=pos.symbol;
      const side=parseFloat(pos.positionAmt)>0?"SELL":"BUY";
      const qty=Math.abs(parseFloat(pos.positionAmt));
      await tradingAPI.placeMarketOrder(symbol, side, qty);
      addNotif({type:"INFO",title:`✅ ${symbol} Kapatıldı`,body:`Miktar: ${qty}`});
      fetchRealPositions(); // Refresh positions
    }catch(err){
      addNotif({type:"INFO",title:"❌ Pozisyon Kapatma Hatası",body:err.message||"İşlem başarısız"});
    }
  };
  
  // Fetch order history from Binance
  const fetchOrderHistory=async()=>{
    if(!settings.apiKey || !settings.apiSecret) return;
    setOrderHistoryLoading(true);
    try{
      const history=await tradingAPI.getUserTrades();
      if(history && Array.isArray(history)){
        setOrderHistory(history.slice(0,50)); // Last 50 trades
      }
    }catch(err){
      console.error("Order history fetch error:",err);
    }finally{
      setOrderHistoryLoading(false);
    }
  };
  
  // Fetch open orders for all positions
  const fetchOpenOrders=async()=>{
    if(!settings.apiKey || !settings.apiSecret) return;
    try{
      const orders=await tradingAPI.getOpenOrders();
      if(orders && Array.isArray(orders)){
        const ordersBySymbol={};
        orders.forEach(order=>{
          const symbol=order.symbol;
          if(!ordersBySymbol[symbol]) ordersBySymbol[symbol]=[];
          ordersBySymbol[symbol].push(order);
        });
        setOpenOrders(ordersBySymbol);
      }
    }catch(err){
      console.error("Open orders fetch error:",err);
    }
  };
  
  // Calculate real position PnL
  const calcRealPnl=pos=>{
    const entry=parseFloat(pos.entryPrice);
    const mark=parseFloat(pos.markPrice);
    const qty=parseFloat(pos.positionAmt);
    const unrealized=parseFloat(pos.unRealizedProfit);
    return {pct:((mark-entry)/entry*100).toFixed(2),usd:unrealized.toFixed(2)};
  };
  return(
    <div style={{padding:"0 12px 88px"}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,marginBottom:10}}>
        {[["Açık",`${acik.length} adet`,R.blue],["Kapanan",`${kapali.length} adet`,R.purple],["Açık K/Z",`${aPnl>=0?"+":""}$${aPnl.toFixed(0)}`,aPnl>=0?R.green:R.red],["Net K/Z",`${kPnl>=0?"+":""}$${kPnl.toFixed(0)}`,R.neon]].map(([l,v,c],i)=>(
          <Card key={i} st={{padding:"11px 13px"}} glow={c}>
            <div style={{fontSize:9,color:R.dim2,marginBottom:3}}>{l}</div>
            <div style={{fontSize:16,fontWeight:900,color:c,fontFamily:"monospace"}}>{v}</div>
          </Card>
        ))}
      </div>
      <div style={{display:"flex",gap:6,marginBottom:10}}>
        {["Açık İşlemler","Gerçek Pozisyonlar","Tamamlananlar","Emir Geçmişi"].map((l,i)=>(
          <button key={i} onClick={()=>setTab(i)} style={{flex:1,padding:"8px",borderRadius:9,border:`1px solid ${tab===i?R.neon:R.b}`,background:tab===i?R.neon+"20":"transparent",color:tab===i?R.neon:R.dim2,fontSize:10,fontWeight:tab===i?700:400,cursor:"pointer"}}>{l}</button>
        ))}
      </div>
      {tab===0&&<div style={{display:"flex",flexDirection:"column",gap:7}}>
        {!acik.length?<Card st={{padding:26,textAlign:"center"}}><div style={{fontSize:30,marginBottom:7}}>📭</div><div style={{color:R.dim2,fontSize:12}}>Açık işlem yok</div><div style={{color:R.dim,fontSize:10,marginTop:3}}>Sinyaller → işlem aç</div></Card>
        :acik.map(tr=>{const k=kz(tr),ud=+k.usd,col=ud>=0?R.green:R.red,pc=PC[tr.pair]||R.neon;return(
          <Card key={tr.id} st={{padding:"11px 13px"}} glow={col}>
            {tr.auto&&<div style={{position:"absolute",top:7,right:11,fontSize:9,color:R.purple}}>🤖 Oto</div>}
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:9}}>
              <div style={{display:"flex",alignItems:"center",gap:7}}>
                <div style={{width:36,height:36,borderRadius:10,background:pc+"20",border:`1.5px solid ${pc}50`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:900,color:pc}}>{tr.pair.split("/")[0]}</div>
                <div><div style={{fontSize:12,fontWeight:800,color:R.text}}>{tr.pair}</div>
                <div style={{display:"flex",gap:4,marginTop:2}}>
                  <span style={{fontSize:9,background:(tr.dir==="LONG"?R.green:R.red)+"20",color:tr.dir==="LONG"?R.green:R.red,border:`1px solid ${tr.dir==="LONG"?R.green:R.red}50`,borderRadius:5,padding:"1px 6px",fontWeight:800}}>{tr.dir==="LONG"?"▲ LONG":"▼ SHORT"}</span>
                  <span style={{fontSize:8,color:R.orange,background:R.orange+"20",borderRadius:4,padding:"1px 5px"}}>{tr.leverage}x</span>
                </div></div>
              </div>
              <div style={{textAlign:"right"}}><div style={{fontSize:16,fontWeight:900,color:col,fontFamily:"monospace"}}>{ud>=0?"+":""}${k.usd}</div><div style={{fontSize:10,fontWeight:700,color:col}}>{+k.pct>=0?"+":""}%{k.pct}</div></div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:5,marginBottom:7}}>
              {[["Giriş","$"+pFmt(tr.entry),R.dim2],["Miktar",tr.size,R.text],["Borsa",tr.exchange,R.blue]].map(([l,v,c],j)=><div key={j} style={{background:R.bg,borderRadius:7,padding:"5px 7px"}}><div style={{fontSize:8,color:R.dim,marginBottom:1}}>{l}</div><div style={{fontSize:10,fontWeight:700,color:c}}>{v}</div></div>)}
            </div>
            <div style={{display:"flex",gap:5}}>
              <div style={{flex:1,background:R.green+"10",borderRadius:7,padding:"4px 7px",display:"flex",justifyContent:"space-between"}}><span style={{fontSize:9,color:R.dim2}}>TP</span><span style={{fontSize:9,color:R.green,fontWeight:700}}>+%{tr.tp}</span></div>
              <div style={{flex:1,background:R.red+"10",borderRadius:7,padding:"4px 7px",display:"flex",justifyContent:"space-between"}}><span style={{fontSize:9,color:R.dim2}}>SL</span><span style={{fontSize:9,color:R.red,fontWeight:700}}>-%{tr.sl}</span></div>
              <button onClick={()=>doClose(tr)} style={{background:R.red+"20",border:`1px solid ${R.red}`,borderRadius:7,padding:"4px 11px",color:R.red,fontSize:10,fontWeight:800,cursor:"pointer"}}>✕</button>
            </div>
          </Card>
        );})}
      </div>}
      {tab===1&&<div style={{display:"flex",flexDirection:"column",gap:6}}>
        {positionsLoading?<Card st={{padding:26,textAlign:"center"}}><div style={{fontSize:30,marginBottom:7}}>⏳</div><div style={{color:R.dim2,fontSize:12}}>Pozisyonlar yükleniyor...</div></Card>
        :!realPositions.length?<Card st={{padding:26,textAlign:"center"}}><div style={{fontSize:30,marginBottom:7}}>📊</div><div style={{color:R.dim2,fontSize:12}}>Gerçek pozisyon yok</div><div style={{color:R.dim,fontSize:10,marginTop:3}}>API anahtarı girin</div></Card>
        :realPositions.map(pos=>{
          const k=calcRealPnl(pos),ud=+k.usd,col=ud>=0?R.green:R.red,qty=parseFloat(pos.positionAmt),isLong=qty>0,symbol=pos.symbol.replace("USDT","/USDT"),pc=PC[symbol]||R.neon;
          return(
          <Card key={pos.symbol} st={{padding:"11px 13px"}} glow={col}>
            <div style={{position:"absolute",top:7,right:11,fontSize:9,color:R.blue}}>🔵 Binance</div>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:9}}>
              <div style={{display:"flex",alignItems:"center",gap:7}}>
                <div style={{width:36,height:36,borderRadius:10,background:pc+"20",border:`1.5px solid ${pc}50",display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:900,color:pc}}>{symbol.split("/")[0]}</div>
                <div><div style={{fontSize:12,fontWeight:800,color:R.text}}>{symbol}</div>
                <div style={{display:"flex",gap:4,marginTop:2}}>
                  <span style={{fontSize:9,background:(isLong?R.green:R.red)+"20",color:isLong?R.green:R.red,border:"1px solid "+(isLong?R.green:R.red)+"50",borderRadius:5,padding:"1px 6px",fontWeight:800}}>{isLong?"▲ LONG":"▼ SHORT"}</span>
                  <span style={{fontSize:8,color:R.orange,background:R.orange+"20",borderRadius:4,padding:"1px 5px"}}>{pos.leverage}x</span>
                </div></div>
              </div>
              <div style={{textAlign:"right"}}><div style={{fontSize:16,fontWeight:900,color:col,fontFamily:"monospace"}}>{ud>=0?"+":""}$${k.usd}</div><div style={{fontSize:10,fontWeight:700,color:col}}>{+k.pct>=0?"+":""}%{k.pct}</div></div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:5,marginBottom:7}}>
              {[["Giriş","$"+parseFloat(pos.entryPrice).toFixed(4),R.dim2],["Miktar",Math.abs(qty).toFixed(4),R.text],["Mark","$"+parseFloat(pos.markPrice).toFixed(4),R.blue]].map(([l,v,c],j)=>(
                <div key={j} style={{background:R.bg,borderRadius:7,padding:"5px 7px"}}>
                  <div style={{fontSize:8,color:R.dim,marginBottom:1}}>{l}</div>
                  <div style={{fontSize:10,fontWeight:700,color:c}}>{v}</div>
                </div>
              ))}
            </div>
            {openOrders[pos.symbol]&&openOrders[pos.symbol].length>0&&<div style={{background:R.bg,borderRadius:7,padding:"5px 7px",marginBottom:7}}>
              <div style={{fontSize:8,color:R.dim2,marginBottom:3}}>Açık Emirler</div>
              {openOrders[pos.symbol].map((order,i)=>(
                <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"2px 0"}}>
                  <span style={{fontSize:9,color:order.type==="TAKE_PROFIT"?R.green:order.type==="STOP"?R.red:R.text}}>{order.type}: ${parseFloat(order.price).toFixed(4)}</span>
                  <button onClick={async()=>{try{await tradingAPI.cancelOrder(pos.symbol,order.orderId);fetchOpenOrders();addNotif({type:"INFO",title:"Emir İptal Edildi",body:`${order.type} emiri iptal edildi`});}catch(err){addNotif({type:"ERROR",title:"İptal Hatası",body:err.message});}}} style={{fontSize:8,color:R.red,cursor:"pointer",background:"none",border:"none"}}>İptal</button>
                </div>
              ))}
            </div>}
            <div style={{display:"flex",gap:5}}>
              <button onClick={()=>closeRealPosition(pos)} style={{flex:1,background:R.red+"20",border:`1px solid ${R.red}`,borderRadius:7,padding:"6px 11px",color:R.red,fontSize:10,fontWeight:800,cursor:"pointer"}}>Pozisyonu Kapat</button>
            </div>
          </Card>
        );})}
      </div>}
      {tab===2&&<div style={{display:"flex",flexDirection:"column",gap:6}}>
        {!kapali.length?<Card st={{padding:26,textAlign:"center"}}><div style={{fontSize:30,marginBottom:7}}>📊</div><div style={{color:R.dim2,fontSize:12}}>Tamamlanan yok</div></Card>
        :kapali.map(tr=>{const k=kz(tr),ud=+k.usd,col=ud>=0?R.green:R.red;return(
          <Card key={tr.id} st={{padding:"10px 13px"}}>
            <div style={{display:"flex",alignItems:"center",gap:9}}>
              <div style={{width:32,height:32,borderRadius:9,background:col+"20",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>{ud>=0?"↗":"↙"}</div>
              <div style={{flex:1}}><div style={{fontSize:12,fontWeight:700,color:R.text}}>{tr.pair} <span style={{fontSize:9,color:R.dim2}}>{tr.dir}·{tr.leverage}x{tr.auto?" 🤖":""}</span></div><div style={{fontSize:9,color:R.dim2}}>Giriş: ${pFmt(tr.entry)} · {ageFmt(Date.now()-(tr.closedAt||tr.openedAt))}</div></div>
              <div style={{textAlign:"right"}}><div style={{fontSize:13,fontWeight:800,color:col}}>{ud>=0?"+":""}${k.usd}</div><div style={{fontSize:9,color:col}}>{+k.pct>=0?"+":""}%{k.pct}</div></div>
            </div>
          </Card>
        );})}
      </div>}
      {tab===3&&<div style={{display:"flex",flexDirection:"column",gap:6}}>
        {orderHistoryLoading?<Card st={{padding:26,textAlign:"center"}}><div style={{fontSize:30,marginBottom:7}}>⏳</div><div style={{color:R.dim2,fontSize:12}}>Emir geçmişi yükleniyor...</div></Card>
        :!orderHistory.length?<Card st={{padding:26,textAlign:"center"}}><div style={{fontSize:30,marginBottom:7}}>📋</div><div style={{color:R.dim2,fontSize:12}}>Emir geçmişi yok</div><div style={{color:R.dim,fontSize:10,marginTop:3}}>API anahtarı girin</div></Card>
        :orderHistory.map((order,i)=>{const isBuy=order.side==="BUY",col=isBuy?R.green:R.red,symbol=order.symbol.replace("USDT","/USDT"),pc=PC[symbol]||R.neon;return(
          <Card key={i} st={{padding:"10px 13px"}}>
            <div style={{display:"flex",alignItems:"center",gap:9}}>
              <div style={{width:32,height:32,borderRadius:9,background:pc+"20",display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:900,color:pc}}>{symbol.split("/")[0]}</div>
              <div style={{flex:1}}>
                <div style={{fontSize:12,fontWeight:700,color:R.text}}>{symbol} <span style={{fontSize:9,background:isBuy?R.green+"20":R.red+"20",color:isBuy?R.green:R.red,borderRadius:5,padding:"1px 5px",fontWeight:700}}>{order.side}</span></div>
                <div style={{fontSize:9,color:R.dim2}}>${parseFloat(order.price).toFixed(4)} · {parseFloat(order.qty).toFixed(4)} · {new Date(order.time).toLocaleTimeString()}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:13,fontWeight:800,color:col}}>${parseFloat(order.quoteQty).toFixed(2)}</div>
                <div style={{fontSize:9,color:R.dim2}}>{order.commissionAsset}: {parseFloat(order.commission).toFixed(4)}</div>
              </div>
            </div>
          </Card>
        );})}
      </div>}
    </div>
  );
}

function Ayarlar(){
  const {settings,setSetting,saveSettings,addNotif}=useApp();
  const [saved,setSaved]=useState(false);
  const [started,setStarted]=useState(false);
  const [catTab,setCatTab]=useState("Osilatör");
  const actx=useRef(null);
  const aktif=Object.entries(settings.ind).filter(([,v])=>v).map(([k])=>k);
  const set=(k,v)=>setSetting(k,v);
  const indToggle=k=>setSetting("ind",{...settings.ind,[k]:!settings.ind[k]});
  const prvSnd=name=>{try{if(!actx.current)actx.current=new(window.AudioContext||window.webkitAudioContext)();playSnd(name,actx.current);}catch{}};
  const save=()=>{if(saveSettings) saveSettings(); setSaved(true);setTimeout(()=>setSaved(false),2000);};
  const start=()=>{setStarted(true);addNotif({type:"INFO",title:"🚀 Sinyaller Başlatıldı!",body:`${settings.exchange} · ${settings.interval} · ${aktif.length} indikatör aktif`});setTimeout(()=>setStarted(false),3000);};
  const share=async()=>{const u=window.location.href;if(navigator.share){try{await navigator.share({title:"ATİK ANALİZ",text:"Vadeli İşlem Platformu 🚀",url:u});return;}catch{}}try{await navigator.clipboard.writeText(u);addNotif({type:"INFO",title:"📋 Kopyalandı!",body:"Link panoya kopyalandı"});}catch{}};
  return(
    <div style={{padding:"0 12px 88px"}}>
      {/* Profil */}
      <Card st={{padding:14,marginBottom:10}} glow={R.purple}>
        <div style={{display:"flex",alignItems:"center",gap:11}}>
          <div style={{width:52,height:52,borderRadius:"50%",background:`linear-gradient(135deg,${R.neon},${R.blue})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,fontWeight:900,flexShrink:0}}>A</div>
          <div style={{flex:1}}><div style={{fontWeight:900,fontSize:16,color:R.text}}>Ayhan</div><div style={{fontSize:10,color:R.dim2,marginBottom:4}}>Pro · Vadeli İşlem</div><div style={{display:"flex",gap:4}}>{[["✓ Doğrulandı",R.neon],["Pro",R.purple],[settings.exchange,R.blue]].map(([l,c],i)=><span key={i} style={{fontSize:8,background:c+"20",color:c,borderRadius:4,padding:"2px 6px"}}>{l}</span>)}</div></div>
        </div>
      </Card>
      {/* Otopilot */}
      <Sec label="Otopilot" icon="🤖"/>
      <Card st={{padding:13,marginBottom:10}} glow={settings.autopilot?R.purple:null}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:settings.autopilot?11:0}}>
          <div><div style={{fontSize:13,fontWeight:800,color:settings.autopilot?R.purple:R.text}}>🤖 Otopilot</div><div style={{fontSize:9,color:R.dim2,marginTop:2}}>{settings.autopilot?"Aktif · TP/SL otomatik":"Kapalı"}</div></div>
          <Toggle on={!!settings.autopilot} set={v=>set("autopilot",v)} col={R.purple}/>
        </div>
        {settings.autopilot&&<div style={{background:R.purple+"10",borderRadius:9,padding:11,display:"grid",gridTemplateColumns:"1fr 1fr",gap:9}}>
          <div><div style={{fontSize:9,color:R.dim2,marginBottom:5}}>Maks. Kar TP (%)</div><PM v={settings.tpPct||5} set={v=>set("tpPct",v)} min={1} max={100} suf="%"/></div>
          <div><div style={{fontSize:9,color:R.dim2,marginBottom:5}}>Min. Zarar SL (%)</div><PM v={settings.slPct||2} set={v=>set("slPct",v)} min={1} max={50} suf="%"/></div>
        </div>}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:9,paddingTop:9,borderTop:`1px solid ${R.b}`}}>
          <div><div style={{fontSize:13,fontWeight:800,color:settings.autoOpenTrade?R.green:R.text}}>🚀 Otomatik Pozisyon</div><div style={{fontSize:9,color:R.dim2,marginTop:2}}>{settings.autoOpenTrade?"Sinyal gelince otomatik aç":"Manuel pozisyon açma"}</div></div>
          <Toggle on={!!settings.autoOpenTrade} set={v=>set("autoOpenTrade",v)} col={R.green}/>
        </div>
      </Card>
      {/* Borsa */}
      <Sec label="Borsa" icon="🏦"/>
      <Card st={{padding:13,marginBottom:10}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5,marginBottom:9}}>
          {BORSALAR.map(b=><button key={b} onClick={()=>set("exchange",b)} style={{padding:"8px",borderRadius:9,border:`1.5px solid ${settings.exchange===b?R.neon:R.b}`,background:settings.exchange===b?R.neon+"20":"transparent",color:settings.exchange===b?R.neon:R.dim2,fontSize:10,fontWeight:700,cursor:"pointer"}}>{b==="Binance"?"🟡":b==="Bybit"?"🟠":b==="OKX"?"⚫":"🟢"} {b}</button>)}
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:9}}>
          <div><div style={{fontSize:13,fontWeight:800,color:settings.testnet?R.yellow:R.green}}>🌐 {settings.testnet?"Testnet":"Mainnet"}</div><div style={{fontSize:9,color:R.dim2,marginTop:2}}>{settings.testnet?"Demo ortam · Gerçek para yok":"Gerçek işlem ortamı"}</div></div>
          <Toggle on={!!settings.testnet} set={v=>set("testnet",v)} col={settings.testnet?R.yellow:R.green}/>
        </div>
        {[["API Anahtarı","apiKey"],["Gizli Anahtar","apiSecret"]].map(([l,k],i)=>(
          <div key={k} style={{marginBottom:7}}>
            <div style={{fontSize:9,color:R.dim2,marginBottom:3}}>{l}</div>
            <input 
              value={settings[k]||""} 
              onChange={e=>set(k,e.target.value)} 
              placeholder={l} 
              type={i===1?"password":"text"} 
              style={{width:"100%",background:R.bg,border:`1px solid ${R.b2}`,borderRadius:8,padding:"8px 11px",color:R.text,fontSize:11,outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}
            />
          </div>
        ))}
        <div style={{display:"flex",alignItems:"center",gap:7,marginTop:7,paddingTop:7,borderTop:`1px solid ${R.b}`}}><div style={{width:7,height:7,borderRadius:"50%",background:settings.testnet?R.yellow:R.green,boxShadow:`0 0 7px ${settings.testnet?R.yellow:R.green}`}}/><span style={{fontSize:10,color:settings.testnet?R.yellow:R.green}}>{settings.testnet?"Testnet Aktif ✓":"Mainnet Aktif ✓"}</span></div>
      </Card>
      {/* Zaman */}
      <Sec label="Zaman Dilimi" icon="⏱"/>
      <Card st={{padding:13,marginBottom:10}}>
        <div style={{display:"flex",flexWrap:"wrap",gap:5}}>{ZAMANLAR.map(z=><button key={z} onClick={()=>set("interval",z)} style={{padding:"6px 11px",borderRadius:8,border:`1.5px solid ${settings.interval===z?R.neon:R.b}`,background:settings.interval===z?R.neon+"20":"transparent",color:settings.interval===z?R.neon:R.dim2,fontSize:10,fontWeight:700,cursor:"pointer"}}>{z}</button>)}</div>
        <div style={{marginTop:7,fontSize:9,color:R.dim2}}>Seçili: <span style={{color:R.neon,fontWeight:700}}>{settings.interval}</span></div>
      </Card>
      {/* İndikatörler */}
      <Sec label={`İndikatörler (${aktif.length} seçili)`} icon="📊"/>
      {aktif.length>0&&<div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:7,padding:"7px 9px",background:R.neon+"08",border:`1px solid ${R.neon}20`,borderRadius:9}}><span style={{fontSize:8,color:R.dim2,width:"100%",marginBottom:2}}>SEÇİLİ — tıklayınca kaldır:</span>{aktif.map((v,i)=><span key={i} onClick={()=>indToggle(v)} style={{fontSize:9,background:R.neon+"20",color:R.neon,borderRadius:5,padding:"2px 7px",fontWeight:700,cursor:"pointer"}}>{v} ×</span>)}</div>}
      <Card st={{padding:13,marginBottom:10}}>
        <div style={{display:"flex",gap:3,marginBottom:9,flexWrap:"wrap"}}>{Object.keys(TUM_IND).map(k=><button key={k} onClick={()=>setCatTab(k)} style={{padding:"4px 8px",borderRadius:7,border:`1px solid ${catTab===k?R.purple:R.b}`,background:catTab===k?R.purple+"20":"transparent",color:catTab===k?R.purple:R.dim2,fontSize:9,fontWeight:700,cursor:"pointer"}}>{k}</button>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5}}>
          {TUM_IND[catTab].map(v=>{const on=!!settings.ind[v];return(
            <div key={v} onClick={()=>indToggle(v)} style={{display:"flex",alignItems:"center",justifyContent:"space-between",background:on?R.neon+"10":R.bg,border:`1px solid ${on?R.neon+"40":R.b}`,borderRadius:9,padding:"7px 10px",cursor:"pointer",transition:"all .2s"}}>
              <span style={{fontSize:10,fontWeight:700,color:on?R.neon:R.dim2}}>{v}</span>
              <div style={{width:15,height:15,borderRadius:"50%",background:on?R.neon:"transparent",border:`2px solid ${on?R.neon:R.dim}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{on&&<span style={{fontSize:7,color:"#000",fontWeight:900}}>✓</span>}</div>
            </div>
          );})}
        </div>
      </Card>
      {/* Kaldıraç */}
      <Sec label="Kaldıraç" icon="⚡"/>
      <Card st={{padding:13,marginBottom:10}}>
        <PM v={settings.leverage} set={v=>set("leverage",v)} min={1} max={125} suf="x"/>
        <div style={{display:"flex",gap:4,marginTop:9,flexWrap:"wrap"}}>{[1,5,10,20,50,75,100,125].map(v=><button key={v} onClick={()=>set("leverage",v)} style={{flex:1,minWidth:27,padding:"4px 2px",borderRadius:6,border:`1px solid ${settings.leverage===v?R.orange:R.b}`,background:settings.leverage===v?R.orange+"20":"transparent",color:settings.leverage===v?R.orange:R.dim2,fontSize:8,fontWeight:700,cursor:"pointer"}}>{v}x</button>)}</div>
        <div style={{marginTop:7,background:settings.leverage>50?R.red+"10":settings.leverage>25?R.orange+"10":R.green+"10",borderRadius:7,padding:"5px",textAlign:"center"}}><span style={{fontSize:10,fontWeight:700,color:settings.leverage>50?R.red:settings.leverage>25?R.orange:R.green}}>{settings.leverage>50?"⚠️ Çok Yüksek Risk":settings.leverage>25?"⚡ Yüksek Risk":"✅ Güvenli"}</span></div>
      </Card>
      {/* Risk Yönetimi */}
      <Sec label="Risk Yönetimi" icon="🛡️"/>
      <Card st={{padding:13,marginBottom:10}} glow={R.orange}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:9}}>
          <div><div style={{fontSize:9,color:R.dim2,marginBottom:5}}>Maks. Açık Pozisyon</div><PM v={settings.maxPositions||5} set={v=>set("maxPositions",v)} min={1} max={20} suf=""/></div>
          <div><div style={{fontSize:9,color:R.dim2,marginBottom:5}}>İşlem Başı Risk (%)</div><PM v={settings.maxRiskPerTrade||2} set={v=>set("maxRiskPerTrade",v)} min={0.5} max={10} suf="%"/></div>
        </div>
        <div><div style={{fontSize:9,color:R.dim2,marginBottom:5}}>Günlük Maks. Zarar (%)</div><PM v={settings.maxDailyLoss||10} set={v=>set("maxDailyLoss",v)} min={1} max={50} suf="%"/></div>
        <div style={{marginTop:7,fontSize:8,color:R.dim2,background:R.orange+"10",borderRadius:7,padding:6}}>
          ⚠️ Risk yönetimi kuralları otomatik pozisyon açmayı etkiler
        </div>
      </Card>
      {/* Sermaye */}
      <Sec label="Sermaye" icon="💰"/>
      <Card st={{padding:13,marginBottom:10}}>
        <PM v={settings.capital} set={v=>set("capital",v)} min={1} max={100} suf="%"/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,marginTop:9}}>
          {[["İşlem Başı","$"+(59582*settings.capital/100).toFixed(0),R.green],["Kaldıraçlı","$"+(59582*settings.capital/100*settings.leverage).toFixed(0),R.orange]].map(([l,v,c],i)=><div key={i} style={{background:R.bg,borderRadius:8,padding:"7px 9px"}}><div style={{fontSize:8,color:R.dim2,marginBottom:2}}>{l}</div><div style={{fontSize:13,fontWeight:800,color:c,fontFamily:"monospace"}}>{v}</div></div>)}
        </div>
      </Card>
      {/* Bildirim & Ses */}
      <Sec label="Bildirim & Ses" icon="🔔"/>
      <Card st={{padding:13,marginBottom:10}}>
        {[["📱 Uygulama","notif"],["✈️ Telegram","telegram"]].map(([l,k])=><div key={k} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${R.b}`}}><span style={{fontSize:12,color:R.text}}>{l}</span><Toggle on={!!settings[k]} set={v=>set(k,v)}/></div>)}
        <div style={{padding:"8px 0",borderBottom:`1px solid ${R.b}`}}>
          <div style={{fontSize:11,color:R.text,marginBottom:7}}>🔊 MSN Sesi</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>{MSN.map(n=><button key={n} onClick={()=>{set("msnSound",n);prvSnd(n);}} style={{padding:"5px 7px",borderRadius:8,border:`1px solid ${settings.msnSound===n?R.neon:R.b}`,background:settings.msnSound===n?R.neon+"20":"transparent",color:settings.msnSound===n?R.neon:R.dim2,fontSize:9,fontWeight:700,cursor:"pointer"}}>🔔 {n}</button>)}</div>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0"}}><span style={{fontSize:12,color:R.text}}>🔊 Ses</span><Toggle on={!!settings.sound} set={v=>set("sound",v)}/></div>
      </Card>
      {/* Kaydet / Başlat */}
      <div style={{display:"flex",gap:9,marginBottom:10}}>
        <button onClick={save} style={{flex:1,padding:"13px",borderRadius:13,border:`1.5px solid ${saved?R.green:R.neon}`,background:saved?R.green+"20":"transparent",color:saved?R.green:R.neon,fontSize:12,fontWeight:900,cursor:"pointer",transition:"all .3s"}}>{saved?"✅ Kaydedildi!":"💾 Kaydet"}</button>
        <button onClick={start} style={{flex:1,padding:"13px",borderRadius:13,border:"none",background:started?R.green:`linear-gradient(135deg,${R.neon},${R.blue})`,color:"#000",fontSize:12,fontWeight:900,cursor:"pointer",transition:"all .3s"}}>{started?"🚀 Başlatıldı!":"📡 Başlat"}</button>
      </div>
      {/* Paylaş */}
      <Sec label="Paylaş" icon="📤"/>
      <Card st={{padding:13,marginBottom:10}} glow={R.blue}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:7,marginBottom:9}}>
          {[{icon:"📱",label:"WhatsApp",col:"#25d366",fn:()=>window.open(`https://wa.me/?text=${encodeURIComponent("ATİK ANALİZ 🚀\n"+window.location.href)}`)},{icon:"✈️",label:"Telegram",col:"#0088cc",fn:()=>window.open(`https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent("ATİK ANALİZ 🚀")}`)},{icon:"🔗",label:"Paylaş",col:R.neon,fn:share}].map(({icon,label,col,fn})=><button key={label} onClick={fn} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:"11px 5px",borderRadius:11,border:`1px solid ${col}30`,background:col+"10",color:col,fontSize:10,fontWeight:700,cursor:"pointer"}}><span style={{fontSize:20}}>{icon}</span><span>{label}</span></button>)}
        </div>
        <button onClick={async()=>{try{await navigator.clipboard.writeText(window.location.href);addNotif({type:"INFO",title:"📋 Kopyalandı!",body:"Link panoya kopyalandı"});}catch{}}} style={{width:"100%",padding:"8px",borderRadius:9,border:`1px solid ${R.b}`,background:"transparent",color:R.dim2,fontSize:11,cursor:"pointer"}}>📋 Linki Kopyala</button>
      </Card>
      <Card st={{padding:13,textAlign:"center"}}>
        <div style={{fontWeight:900,fontSize:14,background:`linear-gradient(90deg,${R.neon},${R.blue})`,WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",marginBottom:3}}>ATİK ANALİZ v10</div>
        <div style={{fontSize:9,color:R.dim2}}>Vadeli İşlem · Binance Canlı API · © 2024</div>
      </Card>
    </div>
  );
}

// ════════════════════════════════════════════
// ANA UYGULAMA
// ════════════════════════════════════════════
const TABS=[{id:"home",icon:"🏠",label:"Ana Sayfa"},{id:"signals",icon:"📡",label:"Sinyaller"},{id:"trades",icon:"💼",label:"Portföy"},{id:"settings",icon:"⚙️",label:"Ayarlar"}];

export default function ATIKAnaliz(){
  const [tab,setTab]=useState("home");
  const [clock,setClock]=useState(new Date());
  const [pulse,setPulse]=useState(true);
  const [btc,setBtc]=useState({price:84200,change:0});
  const [badge,setBadge]=useState(0);
  const defSet = {exchange:"Binance",apiKey:"",apiSecret:"",leverage:10,capital:50,interval:"15m",notif:true,sound:true,telegram:false,msnSound:"Message",autopilot:false,tpPct:5,slPct:2,testnet:true,autoOpenTrade:false,maxPositions:5,maxRiskPerTrade:2,maxDailyLoss:10,ind:{...DEF_IND}};
  const [settings,setSettings]=useState(()=>{try{const s=localStorage.getItem("atik_set");if(s)return{...defSet,...JSON.parse(s)};}catch{}return defSet;});
  const [sigTick,setSigTick]=useState(0); // Sinyal yenileme tetikleyicisi
  const [trades,setTrades]=useState([]);
  const [notifs,setNotifs]=useState([]);

  useEffect(()=>{try{localStorage.setItem("atik_set",JSON.stringify(settings));}catch{}},[settings]);

  const setSetting=(k,v)=>setSettings(s=>({...s,[k]:v}));
  const saveSettings=()=>{try{localStorage.setItem("atik_set",JSON.stringify(settings));}catch{}setSigTick(x=>x+1);};
  const addTrade=t=>setTrades(p=>[t,...p]);
  const closeTrade=id=>setTrades(p=>p.map(t=>t.id===id?{...t,closed:true,closedAt:Date.now()}:t));
  const addNotif=n=>{setNotifs(p=>[{...n,id:Date.now(),ts:Date.now()},...p.slice(0,19)]);if(tab!=="signals")setBadge(b=>b+1);};

  // Initialize trading API with credentials
  useEffect(()=>{
    if(settings.apiKey && settings.apiSecret){
      tradingAPI.setCredentials(settings.apiKey, settings.apiSecret, settings.testnet);
    }
  },[settings.apiKey, settings.apiSecret, settings.testnet]);

  const store={settings,setSetting,saveSettings,sigTick,trades,addTrade,closeTrade,notifs,addNotif,tradingAPI};

  // BTC canlı
  useEffect(()=>{
    const load=async()=>{try{const r=await fetch("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT",{signal:AbortSignal.timeout(5000)});const d=await r.json();if(d.lastPrice)setBtc({price:+d.lastPrice,change:+d.priceChangePercent});}catch{}};
    load();
    const t1=setInterval(load,5000);
    const t2=setInterval(()=>{setClock(new Date());setPulse(p=>!p);},1000);
    return()=>{clearInterval(t1);clearInterval(t2);};
  },[]);


  useEffect(()=>{if(tab==="signals")setBadge(0);},[tab]);

  const pages={home:<AnaSayfa/>,signals:<Sinyaller/>,trades:<Portfoy/>,settings:<Ayarlar/>};

  return(
    <Ctx.Provider value={store}>
      <div style={{minHeight:"100vh",background:"#030509",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Segoe UI',system-ui,sans-serif",padding:16}}>
        <div style={{width:385,background:"#070b14",borderRadius:52,padding:9,boxShadow:`0 0 0 1px #182a3e,0 0 60px ${R.neon}15,0 50px 100px #000d`}}>
          <div style={{background:R.bg,borderRadius:44,overflow:"hidden",position:"relative"}}>
            <NotifBar/>
            {/* Saat */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 20px 4px",fontSize:11}}>
              <span style={{fontWeight:800,color:R.text}}>{clock.toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})}</span>
              <div style={{width:92,height:20,background:"#000",borderRadius:10}}/>
              <span style={{fontSize:10,color:R.dim2}}>5G 🔋</span>
            </div>
            {/* Header */}
            <div style={{padding:"5px 15px 10px",borderBottom:`1px solid ${R.b}`}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div>
                  <div style={{fontWeight:900,fontSize:20,background:`linear-gradient(90deg,${R.neon},${R.blue})`,WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",letterSpacing:.5}}>ATİK ANALİZ</div>
                  <div style={{fontSize:7,color:R.dim,letterSpacing:2.5}}>VADELİ İŞLEM PLATFORMU</div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:8,color:R.dim2}}>BTC/USDT</div>
                    <div style={{fontSize:12,fontWeight:900,color:R.neon,fontFamily:"monospace"}}>${btc.price>0?btc.price.toLocaleString("en-US",{maximumFractionDigits:0}):"..."}</div>
                    <div style={{fontSize:8,color:btc.change>=0?R.green:R.red,fontWeight:700}}>{btc.change>=0?"+":""}{btc.change.toFixed(2)}%</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                    <div style={{width:9,height:9,borderRadius:"50%",background:R.green,opacity:pulse?1:.25,boxShadow:pulse?`0 0 8px ${R.green}`:"none",transition:"all .5s"}}/>
                    <span style={{fontSize:7,color:R.green}}>CANLI</span>
                  </div>
                </div>
              </div>
            </div>
            {/* İçerik */}
            <div style={{minHeight:555,maxHeight:555,overflowY:"auto",paddingTop:10}}>{pages[tab]}</div>
            {/* Alt menü */}
            <div style={{background:R.card,borderTop:`1px solid ${R.b}`,display:"flex"}}>
              {TABS.map(t=>{
                const ac=tab===t.id,bd=t.id==="signals"&&badge>0;
                return(
                  <button key={t.id} onClick={()=>setTab(t.id)} style={{flex:1,background:"none",border:"none",cursor:"pointer",padding:"9px 0 6px",display:"flex",flexDirection:"column",alignItems:"center",gap:2,position:"relative"}}>
                    {ac&&<div style={{position:"absolute",top:0,left:"15%",right:"15%",height:2,background:R.neon,borderRadius:"0 0 4px 4px",boxShadow:`0 0 8px ${R.neon}`}}/>}
                    <div style={{position:"relative"}}><span style={{fontSize:20,filter:ac?"none":"grayscale(1) opacity(.4)",transition:"filter .2s"}}>{t.icon}</span>{bd&&<div style={{position:"absolute",top:-4,right:-6,width:15,height:15,borderRadius:"50%",background:R.red,display:"flex",alignItems:"center",justifyContent:"center",fontSize:8,fontWeight:900,color:"#fff"}}>{badge>9?"9+":badge}</div>}</div>
                    <span style={{fontSize:9,fontWeight:ac?700:400,color:ac?R.neon:R.dim,transition:"color .2s"}}>{t.label}</span>
                  </button>
                );
              })}
            </div>
            <div style={{background:R.bg,display:"flex",justifyContent:"center",padding:"7px 0 9px"}}><div style={{width:110,height:4,background:R.dim+"30",borderRadius:2}}/></div>
          </div>
        </div>
      </div>
      <style>{`*{box-sizing:border-box;margin:0;padding:0;}::-webkit-scrollbar{width:0;height:0;}button{font-family:inherit;}button:active{opacity:.8;transform:scale(.97);}input{font-family:inherit;}@keyframes sdin{from{transform:translateY(-14px);opacity:0}to{transform:translateY(0);opacity:1}}@keyframes spin{to{transform:rotate(360deg);}}`}</style>
    </Ctx.Provider>
  );
}
