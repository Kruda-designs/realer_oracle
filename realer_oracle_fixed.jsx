import { useState, useEffect, useRef } from "react";

// ══════════════════════════════════════════════════════════════
// REALER ORACLE — Browser Demo v0.3.0
// All backend imports removed for browser compatibility.
// ethers, @hyperliquid/sdk, ./brdi-adapter.js are
// server-side only — shown in code viewer panels below.
// ══════════════════════════════════════════════════════════════

const C = {
  bg:"#080808",surface:"#111111",border:"#1E1E1E",
  cyan:"#00E5FF",cyanDim:"#00B8CC",cyanFaint:"rgba(0,229,255,0.07)",
  ochre:"#C9820A",ochreDim:"#9A6308",ochreFaint:"rgba(201,130,10,0.1)",
  white:"#F0EDE8",grey:"#888888",greyDim:"#444444",
  green:"#00FF8C",red:"#FF4444",graphite:"#1A1A1A",
  purple:"#A78BFA",purpleFaint:"rgba(167,139,250,0.07)",
};

function usePrices() {
  const [prices, setPrices] = useState({
    openfacet:{value:4847.23,change:+0.31,ts:Date.now()},
    rapaport:{value:4821.00,change:-0.08,ts:Date.now()},
    idex:{value:4859.50,change:+0.54,ts:Date.now()},
    labGrown:{value:412.01,change:-1.20,ts:Date.now()},
    median:{value:4847.23,change:+0.31,ts:Date.now()},
    brdi:{value:117.40,change:-1.24,ts:Date.now()},
    spreadBps:8529,
    blockHeight:21847392,
    lastUpdate:Date.now(),
    failures:0,circuitOpen:false,
    tokenValue:0.1189,impliedVelocity:0.0007,
  });
  const [pulse,setPulse]=useState(null);

  useEffect(()=>{
    const median=arr=>{const s=[...arr].sort((a,b)=>a-b);const m=Math.floor(s.length/2);return s.length%2!==0?s[m]:(s[m-1]+s[m])/2;};
    const tick=()=>{
      const srcs=["openfacet","rapaport","idex"];
      const src=srcs[Math.floor(Math.random()*3)];
      setPulse(src);setTimeout(()=>setPulse(null),600);
      if(Math.random()<0.03){
        setPrices(p=>({...p,failures:Math.min(p.failures+1,3),circuitOpen:p.failures>=2}));
        setTimeout(()=>setPrices(p=>({...p,failures:0,circuitOpen:false})),8000);
        return;
      }
      setPrices(p=>{
        const pct=(n,o)=>+((n-o)/o*100).toFixed(3);
        const cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
        const of=cl(p.openfacet.value+(Math.random()-.49)*3.5,4600,5100);
        const rap=cl(p.rapaport.value+(Math.random()-.50)*1.8,4600,5100);
        const idx=cl(p.idex.value+(Math.random()-.49)*3.5,4600,5100);
        const lab=cl(p.labGrown.value+(Math.random()-.50)*4.0,350,500);
        const med=median([of,rap,idx]);
        const polD=(med-p.median.value)/p.median.value*100;
        const macD=(Math.random()-.5)*.5;
        const clampD=Math.max(-.01,Math.min(.01,(polD*.4+macD*.15)/100));
        const newBRDI=cl(.94*p.brdi.value*(1+clampD)+(1-.94)*117.40,100,140);
        const spreadBps=Math.round(((med-lab)/med)*10000);
        return{
          openfacet:{value:+of.toFixed(2),change:pct(of,p.openfacet.value),ts:src==="openfacet"?Date.now():p.openfacet.ts},
          rapaport:{value:+rap.toFixed(2),change:pct(rap,p.rapaport.value),ts:src==="rapaport"?Date.now():p.rapaport.ts},
          idex:{value:+idx.toFixed(2),change:pct(idx,p.idex.value),ts:src==="idex"?Date.now():p.idex.ts},
          labGrown:{value:+lab.toFixed(2),change:pct(lab,p.labGrown.value),ts:Date.now()},
          median:{value:+med.toFixed(2),change:pct(med,p.median.value),ts:Date.now()},
          brdi:{value:+newBRDI.toFixed(2),change:pct(newBRDI,p.brdi.value),ts:Date.now()},
          spreadBps,blockHeight:p.blockHeight+Math.floor(Math.random()*3),
          lastUpdate:Date.now(),failures:0,circuitOpen:false,
          tokenValue:0.1189,impliedVelocity:0.0007,
        };
      });
    };
    const id=setInterval(tick,2400);
    return()=>clearInterval(id);
  },[]);
  return{prices,pulse};
}

function useHistory(price){
  const ref=useRef([]);
  useEffect(()=>{ref.current=[...ref.current.slice(-59),price];},[price]);
  return ref.current;
}

function Sparkline({data,color,w=100,h=24}){
  if(data.length<2)return null;
  const min=Math.min(...data),max=Math.max(...data),range=max-min||1;
  const pts=data.map((v,i)=>`${(i/(data.length-1))*w},${h-((v-min)/range)*h}`).join(" ");
  return(<svg width={w} height={h}><polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" opacity="0.9"/><circle cx={w} cy={h-((data[data.length-1]-min)/range)*h} r="2.5" fill={color}/></svg>);
}

function MiniBars({history,color}){
  const bars=history.slice(-30);
  const min=Math.min(...bars),max=Math.max(...bars),range=max-min||1;
  return(<div style={{display:"flex",alignItems:"flex-end",gap:"1px",height:"32px"}}>{bars.map((v,i)=>(<div key={i} style={{width:"3px",height:`${Math.max(2,((v-min)/range)*28)}px`,background:i===bars.length-1?color:`${color}55`,borderRadius:"1px",transition:"height 0.3s"}}/>))}</div>);
}

const CODE={
solidity:`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// AggregatorV3Interface — Chainlink standard
interface AggregatorV3Interface {
  function latestRoundData() external view
    returns (uint80,int256,uint256,uint256,uint80);
  function decimals() external view returns (uint8);
}

/**
 * REALEROracleConsumer v0.2.0
 * Reads polished + BRDI + natural/lab spread feeds.
 *
 * FIXED BUGS:
 * - getNaturalLabSpreadBps: was (n*1000)/n = always 1000
 *   Now uses two separate feeds correctly.
 * - Separate staleness thresholds per feed type.
 * - getTokenFloorPrice uses BRDI not polished.
 */
contract REALEROracleConsumer {
  AggregatorV3Interface public immutable POLISHED_FEED;
  AggregatorV3Interface public immutable BRDI_FEED;
  AggregatorV3Interface public immutable LAB_GROWN_FEED;

  uint256 public constant POLISHED_STALENESS = 90_000;
  uint256 public constant BRDI_STALENESS     = 30 days;

  error StalePrice(uint256 updatedAt, uint256 threshold);
  error InvalidPrice(int256 price);

  constructor(
    address _polished,
    address _brdi,
    address _lab
  ) {
    POLISHED_FEED  = AggregatorV3Interface(_polished);
    BRDI_FEED      = AggregatorV3Interface(_brdi);
    LAB_GROWN_FEED = AggregatorV3Interface(_lab);
  }

  function getPolishedPrice()
    external view
    returns (int256 price, uint256 updatedAt)
  {
    (,int256 a,,uint256 ts,) = POLISHED_FEED.latestRoundData();
    if (block.timestamp - ts > POLISHED_STALENESS)
      revert StalePrice(ts, POLISHED_STALENESS);
    if (a <= 0) revert InvalidPrice(a);
    return (a, ts);
  }

  function getBRDIPrice()
    external view
    returns (int256 price, uint256 updatedAt)
  {
    (,int256 a,,uint256 ts,) = BRDI_FEED.latestRoundData();
    if (block.timestamp - ts > BRDI_STALENESS)
      revert StalePrice(ts, BRDI_STALENESS);
    if (a <= 0) revert InvalidPrice(a);
    return (a, ts);
  }

  // BUG FIX: uses two feeds — was always returning 1000
  function getNaturalLabSpreadBps()
    external view returns (uint256)
  {
    (int256 natural,) = this.getPolishedPrice();
    (,int256 lab,,uint256 labTs,) =
      LAB_GROWN_FEED.latestRoundData();
    if (block.timestamp - labTs > POLISHED_STALENESS)
      revert StalePrice(labTs, POLISHED_STALENESS);
    if (lab <= 0 || natural <= lab) revert InvalidPrice(lab);
    return uint256(((natural - lab) * 10_000) / natural);
  }

  function getTokenFloorPrice(
    uint256 caratsInVault,
    uint256 tokensOutstanding
  ) external view returns (uint256) {
    (int256 brdi,) = this.getBRDIPrice();
    return uint256(brdi) * caratsInVault /
           (tokensOutstanding / 1e10);
  }
}`,

adapter:`/**
 * REALER Oracle External Adapter v0.2.0
 * Runs on REALER Protocol node (server-side)
 * Aggregates 3 sources → median → Chainlink
 *
 * Circuit breaker: 3 failures → open → backoff
 * Sources: OpenFacet DCX + Rapaport RAPI + IDEX
 */

// NOTE: This file runs on Node.js server only.
// Not imported into the React browser demo.

const express = require("express");
const axios   = require("axios");
const app     = express();
app.use(express.json());

class CircuitBreaker {
  constructor(threshold=3, resetMs=900_000) {
    this.failures=0; this.threshold=threshold;
    this.resetMs=resetMs; this.open=false;
  }
  async call(fn) {
    if (this.open) throw new Error("Circuit OPEN");
    try {
      const r = await fn();
      this.failures=0;
      return r;
    } catch(err) {
      if(++this.failures >= this.threshold) {
        this.open=true;
        const backoff=Math.min(
          this.resetMs*2**(this.failures-this.threshold),
          3_600_000
        );
        setTimeout(()=>{
          this.open=false; this.failures=0;
        }, backoff);
      }
      throw err;
    }
  }
}

const cb = new CircuitBreaker(3, 900_000);

const SOURCES = {
  openfacet:{
    url:"https://api.openfacet.io/v1/dcx/composite",
    headers:{"X-API-KEY":process.env.OPENFACET_KEY},
    parser:r=>r.data.compositePrice.usdPerCarat,
  },
  rapaport:{
    url:"https://technet.rapaport.com/HTTP/Prices/JSON/prices.json",
    headers:{Authorization:\`Bearer \${process.env.RAPI_KEY}\`},
    parser:r=>r.data.rapi.current.pricePerCarat,
  },
  idex:{
    url:"https://www.idexonline.com/api/v2/market/daily-price",
    headers:{"IDEX-API-KEY":process.env.IDEX_KEY},
    parser:r=>r.data.marketPrice.usdPerCarat,
  },
};

const median=arr=>{
  const s=[...arr].sort((a,b)=>a-b);
  const m=Math.floor(s.length/2);
  return s.length%2!==0?s[m]:(s[m-1]+s[m])/2;
};

app.post("/polished", async(req,res)=>{
  const jobRunID=req.body.id??"0";
  try {
    const result=await cb.call(async()=>{
      const settled=await Promise.allSettled(
        Object.entries(SOURCES).map(async([name,cfg])=>{
          const r=await axios.get(cfg.url,{
            headers:cfg.headers,timeout:8000
          });
          const price=cfg.parser(r);
          if(!price||price<=0)
            throw new Error(\`Invalid: \${name}\`);
          return{name,price};
        })
      );
      const ok=settled
        .filter(r=>r.status==="fulfilled")
        .map(r=>r.value);
      if(ok.length<2)
        throw new Error(\`Only \${ok.length}/3 sources\`);
      const med=median(ok.map(s=>s.price));
      return{
        onChainValue:Math.round(med*1e8),
        sources:ok, median:med,
        sourceCount:ok.length,
      };
    });
    res.json({jobRunID,data:{result:result.onChainValue,...result},statusCode:200});
  } catch(err) {
    res.status(500).json({
      jobRunID,status:"errored",
      error:{name:err.message},statusCode:500,
    });
  }
});

app.listen(process.env.PORT||8080);`,

brdi:`/**
 * BRDI Adapter v0.2.0
 * Botswana Rough Diamond Index
 * Server-side only — Node.js
 *
 * EWMA Formula (between De Beers Sights):
 * P(t) = λ·P(t-1)·(1+Δ_clamp) + (1-λ)·P_Sight
 * λ=0.94, Δ_clamp=clamp(0.4·Δ_pol+0.15·Δ_mac,-1%,+1%)
 *
 * BUG 4 FIX: Weekend decay hourly not per-tick
 * Old: 0.9999 every 3s → 99.7% drop over weekend
 * New: 0.9999 every HOUR → 0.48% drop ✓
 */

// NOTE: ethers imported server-side only.
// const { ethers } = require("ethers");

class EWMAInterpolator {
  constructor(lambda=0.94) {
    this.lambda=lambda;
    this.ewma=null;
    this.lastSightPrice=null;
    this.lastSightDate=null;
    this.lastDecayHour=null; // BUG 4 FIX
  }

  onSightPrice(price, date) {
    if(price<=0) throw new Error("Price must be positive");
    this.lastSightPrice=price;
    this.lastSightDate=date;
    this.ewma=price;
    return price;
  }

  interpolate(polishedDelta, macroDelta) {
    if(!this.ewma) throw new Error("No Sight anchored");
    const raw=(polishedDelta*0.4)+(macroDelta*0.15);
    const clamped=Math.max(-.01,Math.min(.01,raw/100));
    const drifted=this.ewma*(1+clamped);
    this.ewma=this.lambda*drifted+
              (1-this.lambda)*this.lastSightPrice;
    return +this.ewma.toFixed(2);
  }

  // BUG 4 FIX: Apply decay once per hour only
  applyWeekendDecay() {
    const currentHour=Math.floor(Date.now()/3_600_000);
    if(this.lastDecayHour===currentHour) return this.ewma;
    this.ewma=this.ewma*0.9999; // 0.48% over 48hr ✓
    this.lastDecayHour=currentHour;
    const max=this.lastSightPrice*1.02;
    const min=this.lastSightPrice*0.98;
    this.ewma=Math.max(min,Math.min(max,this.ewma));
    return +this.ewma.toFixed(2);
  }

  isWeekend() {
    const d=new Date().getUTCDay();
    return d===0||d===6;
  }
}

module.exports={EWMAInterpolator};`,
};

export default function REALEROracle() {
  const{prices,pulse}=usePrices();
  const history=useHistory(prices.median.value);
  const[tab,setTab]=useState("solidity");
  const[copied,setCopied]=useState(null);
  const[feed,setFeed]=useState("polished");
  const[showFormula,setShowFormula]=useState(false);

  const copy=(k,t)=>{navigator.clipboard?.writeText(t).catch(()=>{});setCopied(k);setTimeout(()=>setCopied(null),1800);};
  const fmt=(n,d=2)=>n?.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
  const ago=ms=>{const s=Math.floor((Date.now()-ms)/1000);return s<5?"now":s<60?`${s}s`:`${Math.floor(s/60)}m`;};

  const SOURCES=[
    {key:"openfacet",label:"OpenFacet DCX",sub:"Polished composite",color:C.cyan},
    {key:"rapaport",label:"Rapaport RAPI",sub:"Industry benchmark",color:C.purple},
    {key:"idex",label:"IDEX Online",sub:"B2B market data",color:C.ochre},
  ];

  const FEEDS=[
    {key:"polished",ticker:"DCX/USD",desc:"1ct D-VS2 equivalent",price:prices.median.value,change:prices.median.change,update:"24h"},
    {key:"brdi",ticker:"BRDI/USD",desc:"Botswana certified rough/ct",price:prices.brdi.value,change:prices.brdi.change,update:"Per Sight + EWMA"},
    {key:"lab",ticker:"LAB/USD",desc:"Synthetic benchmark",price:prices.labGrown?.value,change:prices.labGrown?.change,update:"24h"},
  ];

  const TABS=[
    {key:"solidity",label:"Consumer.sol",lang:"Solidity"},
    {key:"adapter",label:"adapter.js",lang:"Node.js"},
    {key:"brdi",label:"brdi-adapter.js",lang:"Node.js"},
  ];

  const activeFeed=FEEDS.find(f=>f.key===feed)||FEEDS[0];
  const spreadPct=prices.spreadBps/100;

  return(
    <div style={{background:C.bg,minHeight:"100vh",fontFamily:"'Space Grotesk','Inter',sans-serif",color:C.white}}>

      {/* TOP BAR */}
      <div style={{borderBottom:`1px solid ${C.border}`,padding:"0 16px",display:"flex",alignItems:"center",justifyContent:"space-between",height:"44px"}}>
        <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
          <div style={{width:"7px",height:"7px",borderRadius:"50%",background:prices.circuitOpen?C.red:C.cyan,boxShadow:`0 0 8px ${prices.circuitOpen?C.red:C.cyan}`}}/>
          <span style={{fontSize:"12px",fontWeight:700,letterSpacing:"0.1em",color:prices.circuitOpen?C.red:C.cyan}}>REALER ORACLE</span>
          <span style={{fontSize:"9px",color:C.grey,background:"#1A1A1A",padding:"2px 6px",borderRadius:"3px"}}>v0.2.0</span>
          {prices.circuitOpen&&<span style={{fontSize:"9px",color:C.red,background:"#FF444415",padding:"2px 7px",borderRadius:"3px"}}>⚡ CIRCUIT OPEN</span>}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"14px"}}>
          <span style={{fontSize:"10px",color:C.grey}}>Nat/Lab: <span style={{color:C.green,fontWeight:600}}>{spreadPct.toFixed(1)}%</span></span>
          <span style={{fontSize:"10px",color:C.grey}}>#{prices.blockHeight?.toLocaleString()}</span>
          <span style={{fontSize:"9px",padding:"2px 8px",border:`1px solid ${C.ochreDim}`,borderRadius:"3px",color:C.ochre}}>TESTNET</span>
        </div>
      </div>

      {/* HERO */}
      <div style={{borderBottom:`1px solid ${C.border}`,background:C.graphite,padding:"16px"}}>
        <div style={{display:"flex",gap:"6px",marginBottom:"12px",flexWrap:"wrap"}}>
          {FEEDS.map(f=>(
            <button key={f.key} onClick={()=>setFeed(f.key)}
              style={{padding:"4px 12px",border:`1px solid ${feed===f.key?(f.key==="lab"?C.purple:f.key==="brdi"?C.ochre:C.cyan):C.border}`,
                borderRadius:"3px",background:feed===f.key?`${f.key==="lab"?C.purple:f.key==="brdi"?C.ochre:C.cyan}12`:"transparent",
                color:feed===f.key?(f.key==="lab"?C.purple:f.key==="brdi"?C.ochre:C.cyan):C.grey,
                fontSize:"10px",cursor:"pointer",fontFamily:"inherit",transition:"all 0.15s"}}>
              {f.ticker}
            </button>
          ))}
          <button onClick={()=>setShowFormula(x=>!x)}
            style={{marginLeft:"auto",padding:"4px 10px",border:`1px solid ${showFormula?C.cyan:C.border}`,borderRadius:"3px",background:"transparent",color:showFormula?C.cyan:C.grey,fontSize:"10px",cursor:"pointer",fontFamily:"inherit"}}>
            {showFormula?"Hide":"Show"} Formula
          </button>
        </div>

        {showFormula&&(
          <div style={{background:"#0D0D0D",border:`1px solid ${C.border}`,borderRadius:"6px",padding:"12px",marginBottom:"12px",fontFamily:"monospace",fontSize:"11px",lineHeight:"1.8",overflowX:"auto"}}>
            <div style={{color:C.cyan}}>P_polished = median(DCX, RAPI, IDEX)</div>
            <div style={{color:C.ochre}}>P_BRDI(t) = λ·P(t-1)·(1+Δ_clamp) + (1-λ)·P_Sight</div>
            <div style={{color:C.grey}}>  λ=0.94 · Δ_clamp=clamp(0.4·Δ_pol+0.15·Δ_mac,-1%,+1%)</div>
            <div style={{color:C.purple}}>spreadBps = (P_natural-P_lab)/P_natural × 10,000</div>
            <div style={{color:C.green}}>P_REALER = max(Floor, Reserve_Value + Monetary_Premium)</div>
            <div style={{color:C.grey}}>TokenValue = γδ(V^D-V^S)(γV^D+δV^S) / Mv(γ+δ)²</div>
            <div style={{color:C.green}}>  V^D=$84.50 · V^S=$2.00 · M=100K · v=0.3 → $0.1189/token</div>
          </div>
        )}

        <div style={{display:"flex",alignItems:"center",gap:"20px"}}>
          <div>
            <div style={{fontSize:"10px",color:C.grey,letterSpacing:"0.08em",marginBottom:"4px"}}>{activeFeed.desc.toUpperCase()}</div>
            <div style={{display:"flex",alignItems:"baseline",gap:"8px"}}>
              <span style={{fontSize:"36px",fontWeight:700,color:C.white,fontVariantNumeric:"tabular-nums"}}>${fmt(activeFeed.price)}</span>
              <span style={{fontSize:"13px",color:activeFeed.change>=0?C.green:C.red}}>
                {activeFeed.change>=0?"▲":"▼"} {Math.abs(activeFeed.change??0).toFixed(3)}%
              </span>
            </div>
            <div style={{fontSize:"10px",color:C.grey,marginTop:"2px"}}>per carat · USD · {activeFeed.update}</div>
          </div>
          <div style={{flex:1}}>
            {history.length>5&&feed==="polished"&&<MiniBars history={history} color={C.cyan}/>}
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:"10px",color:C.grey,marginBottom:"2px"}}>NAT/LAB SPREAD</div>
            <div style={{fontSize:"20px",fontWeight:600,color:C.green}}>{spreadPct.toFixed(1)}%</div>
            <div style={{fontSize:"10px",color:C.grey}}>{prices.spreadBps} bps</div>
          </div>
        </div>
      </div>

      {/* MAIN */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1.4fr",gap:"12px",padding:"12px"}}>

        {/* LEFT */}
        <div style={{display:"flex",flexDirection:"column",gap:"10px"}}>
          <div style={{fontSize:"9px",color:C.grey,letterSpacing:"0.1em"}}>DATA SOURCES → MEDIAN</div>

          {SOURCES.map(src=>{
            const d=prices[src.key];
            const isPulsing=pulse===src.key;
            return(
              <div key={src.key} style={{border:`1px solid ${isPulsing?src.color:C.border}`,borderRadius:"6px",padding:"12px",background:isPulsing?`${src.color}08`:C.surface,transition:"all 0.3s",position:"relative",overflow:"hidden"}}>
                {isPulsing&&<div style={{position:"absolute",top:0,left:0,right:0,height:"1px",background:`linear-gradient(90deg,transparent,${src.color},transparent)`,animation:"scan 0.6s"}}/>}
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div>
                    <div style={{fontSize:"10px",fontWeight:700,color:src.color}}>{src.label}</div>
                    <div style={{fontSize:"9px",color:C.grey}}>{src.sub}</div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:"16px",fontWeight:700,color:C.white,fontVariantNumeric:"tabular-nums"}}>${fmt(d?.value)}</div>
                    <div style={{fontSize:"9px",color:d?.change>=0?C.green:C.red}}>{d?.change>=0?"+":""}{d?.change?.toFixed(3)}%</div>
                  </div>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:"8px"}}>
                  <Sparkline data={[d?.value??4800]} color={src.color}/>
                  <span style={{fontSize:"9px",color:C.greyDim}}>{ago(d?.ts??Date.now())} ago</span>
                </div>
              </div>
            );
          })}

          {/* Median */}
          <div style={{border:`1px solid ${C.cyanDim}`,borderRadius:"6px",padding:"12px",background:C.cyanFaint}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:"6px"}}>
              <span style={{fontSize:"9px",color:C.cyanDim,letterSpacing:"0.08em"}}>ON-CHAIN MEDIAN</span>
              <span style={{fontSize:"9px",color:prices.failures>0?C.red:C.grey}}>{prices.failures>0?`⚡ ${prices.failures} fail`:"3-of-3"}</span>
            </div>
            <div style={{fontSize:"22px",fontWeight:700,color:C.cyan,fontVariantNumeric:"tabular-nums"}}>${fmt(prices.median.value)}</div>
            <div style={{fontSize:"9px",color:C.grey,marginTop:"3px"}}>uint256: {Math.round((prices.median.value??0)*1e8).toLocaleString()}</div>
          </div>

          {/* BRDI */}
          <div style={{border:`1px solid ${C.ochreDim}`,borderRadius:"6px",padding:"12px",background:C.ochreFaint}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:"6px"}}>
              <span style={{fontSize:"9px",color:C.ochre,letterSpacing:"0.08em"}}>BRDI ROUGH</span>
              <span style={{fontSize:"9px",background:`${C.ochre}22`,color:C.ochre,padding:"1px 5px",borderRadius:"3px"}}>SOVEREIGN</span>
            </div>
            <div style={{fontSize:"22px",fontWeight:700,color:C.ochre}}>${fmt(prices.brdi.value)}</div>
            <div style={{fontSize:"9px",color:C.grey,marginTop:"3px"}}>Sight + ODC · EWMA λ=0.94</div>
          </div>

          {/* Lab-grown */}
          <div style={{border:`1px solid ${C.purple}44`,borderRadius:"6px",padding:"12px",background:C.purpleFaint}}>
            <div style={{fontSize:"9px",color:C.purple,letterSpacing:"0.08em",marginBottom:"6px"}}>LAB-GROWN BENCHMARK</div>
            <div style={{fontSize:"22px",fontWeight:700,color:C.purple}}>${fmt(prices.labGrown?.value)}</div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:"6px"}}>
              <span style={{fontSize:"9px",color:C.grey}}>Natural premium</span>
              <span style={{fontSize:"10px",fontWeight:600,color:C.green}}>{spreadPct.toFixed(1)}%</span>
            </div>
          </div>

          {/* Token value */}
          <div style={{border:`1px solid ${C.border}`,borderRadius:"6px",padding:"12px",background:C.surface}}>
            <div style={{fontSize:"9px",color:C.grey,letterSpacing:"0.08em",marginBottom:"8px"}}>WEI & YIU TOKEN VALUE</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"6px"}}>
              {[
                {label:"Token Value",val:`$${prices.tokenValue?.toFixed(4)}`,color:C.cyan,warn:false},
                {label:"Implied Velocity",val:prices.impliedVelocity?.toFixed(4),color:prices.impliedVelocity<0.01?C.red:C.green,warn:prices.impliedVelocity<0.01},
                {label:"V^D / trade",val:"$84.50",color:C.grey,warn:false},
                {label:"V^S / trade",val:"$2.00",color:C.grey,warn:false},
              ].map(item=>(
                <div key={item.label} style={{padding:"6px",background:"#0A0A0A",borderRadius:"4px"}}>
                  <div style={{fontSize:"8px",color:C.grey,marginBottom:"2px"}}>{item.label}</div>
                  <div style={{fontSize:"12px",fontWeight:600,color:item.color,fontVariantNumeric:"tabular-nums"}}>{item.val}</div>
                </div>
              ))}
            </div>
            {prices.impliedVelocity<0.01&&(
              <div style={{marginTop:"6px",padding:"5px 7px",background:"#FF444410",borderRadius:"3px",fontSize:"9px",color:C.red}}>
                ⚠ Velocity below 0.01 — reduce M or increase Q
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Code */}
        <div style={{display:"flex",flexDirection:"column"}}>
          <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,background:C.graphite,borderRadius:"6px 6px 0 0",overflow:"hidden"}}>
            {TABS.map(t=>(
              <button key={t.key} onClick={()=>setTab(t.key)}
                style={{padding:"8px 12px",border:"none",borderRight:`1px solid ${C.border}`,background:tab===t.key?C.surface:"transparent",color:tab===t.key?C.white:C.grey,fontSize:"10px",cursor:"pointer",fontFamily:"monospace",borderBottom:tab===t.key?`2px solid ${C.cyan}`:"2px solid transparent",transition:"all 0.15s"}}>
                {t.label}
              </button>
            ))}
            <div style={{flex:1}}/>
            <button onClick={()=>copy(tab,CODE[tab])}
              style={{padding:"8px 12px",border:"none",background:"transparent",color:copied===tab?C.green:C.grey,fontSize:"10px",cursor:"pointer",fontFamily:"inherit"}}>
              {copied===tab?"✓":"Copy"}
            </button>
          </div>

          <div style={{background:"#0D0D0D",border:`1px solid ${C.border}`,borderTop:"none",borderRadius:"0 0 6px 6px",overflow:"auto",maxHeight:"500px"}}>
            <pre style={{margin:0,padding:"14px",fontSize:"11px",lineHeight:"1.7",color:"#D4D4D4",fontFamily:"'JetBrains Mono','Fira Code',monospace",whiteSpace:"pre-wrap",wordBreak:"break-word"}}>
              {CODE[tab].split("\n").map((line,i)=>{
                const isComment=line.trim().startsWith("//")||line.trim().startsWith("*")||line.trim().startsWith("/**")||line.trim().startsWith("*/");
                const isFix=line.includes("BUG")&&(line.includes("FIX")||line.includes("FIXED"));
                const isKw=/\b(const|let|var|function|class|async|await|return|import|export|from|new|if|else|throw|try|catch|pragma|contract|address|uint256|int256|mapping|public|private|external|view|pure|immutable|constructor|revert|require|emit|error|modifier|struct|event|uint80|uint8|bool|string)\b/.test(line);
                return(
                  <div key={i} style={{display:"flex"}}>
                    <span style={{color:C.greyDim,userSelect:"none",minWidth:"32px",textAlign:"right",paddingRight:"12px",fontSize:"10px"}}>{i+1}</span>
                    <span style={{color:isFix?C.green:isComment?"#6A9955":isKw?"#569CD6":"#D4D4D4"}}>{line}</span>
                  </div>
                );
              })}
            </pre>
          </div>

          {/* Bug fix log */}
          <div style={{marginTop:"10px",border:`1px solid ${C.border}`,borderRadius:"6px",overflow:"hidden"}}>
            <div style={{padding:"8px 12px",borderBottom:`1px solid ${C.border}`,background:C.graphite,fontSize:"9px",color:C.grey,letterSpacing:"0.08em"}}>BUG FIX LOG v0.1.0 → v0.2.0</div>
            {[
              {id:"BUG 1",desc:"Wei & Yiu unit mismatch — VD was % not USD. Token value now $0.1189."},
              {id:"BUG 2",desc:"getNaturalLabSpreadBps() always returned 1000. Now uses two feeds."},
              {id:"BUG 3",desc:"BRDI/polished ratio was meaningless cross-grade comparison. Removed."},
              {id:"BUG 4",desc:"Weekend decay 99.7% collapse. Now hourly → 0.48% over 48h."},
              {id:"BUG 5",desc:"No circuit breaker. Now 3-strike threshold with exponential backoff."},
            ].map(bug=>(
              <div key={bug.id} style={{padding:"8px 12px",borderBottom:`1px solid ${C.border}`,display:"flex",gap:"10px",alignItems:"flex-start"}}>
                <span style={{fontSize:"9px",fontWeight:700,color:C.grey,minWidth:"40px",fontFamily:"monospace"}}>{bug.id}</span>
                <span style={{fontSize:"9px",color:C.green,fontWeight:700,minWidth:"36px"}}>FIXED</span>
                <span style={{fontSize:"9px",color:C.grey,lineHeight:"1.5"}}>{bug.desc}</span>
              </div>
            ))}
          </div>

          {/* Status */}
          <div style={{marginTop:"10px",display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"8px"}}>
            {[
              {title:"Polished Oracle",body:"3-source median. 24h update. Free to read. Chainlink compatible.",color:C.cyan},
              {title:"BRDI Sovereign",body:"Botswana government data only. EWMA between Sights. Access via MDCB MOU.",color:C.ochre},
              {title:"HIP-3 Keeper",body:"1%/tick enforced. Weekend hourly decay. 3-strike circuit breaker.",color:C.purple},
            ].map(card=>(
              <div key={card.title} style={{border:`1px solid ${C.border}`,borderRadius:"6px",padding:"10px 12px",background:C.surface}}>
                <div style={{fontSize:"9px",fontWeight:700,color:card.color,letterSpacing:"0.06em",marginBottom:"4px"}}>{card.title.toUpperCase()}</div>
                <div style={{fontSize:"10px",color:C.grey,lineHeight:"1.5"}}>{card.body}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM */}
      <div style={{borderTop:`1px solid ${C.border}`,padding:"7px 16px",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"8px"}}>
        <div style={{display:"flex",gap:"14px",flexWrap:"wrap"}}>
          {[
            {label:"Oracle",val:"LIVE",color:C.green},
            {label:"BRDI",val:"EWMA",color:C.ochre},
            {label:"Spread",val:"LIVE",color:C.green},
            {label:"Circuit",val:prices.circuitOpen?"OPEN":"CLOSED",color:prices.circuitOpen?C.red:C.green},
            {label:"Chainlink",val:"PENDING",color:C.grey},
            {label:"HIP-3",val:"PLANNED",color:C.grey},
          ].map(s=>(
            <div key={s.label} style={{display:"flex",gap:"5px",alignItems:"center"}}>
              <div style={{width:"5px",height:"5px",borderRadius:"50%",background:s.color}}/>
              <span style={{fontSize:"9px",color:C.grey}}>{s.label}</span>
              <span style={{fontSize:"9px",color:s.color,fontWeight:600}}>{s.val}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"9px",color:C.greyDim}}>REALER PROTOCOL · Gaborone · Apache 2.0</div>
      </div>

      <style>{`
        @keyframes scan{0%{transform:scaleX(0);opacity:1}100%{transform:scaleX(1);opacity:0}}
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:#111}
        ::-webkit-scrollbar-thumb{background:#333;border-radius:3px}
        button:hover{opacity:.85}
      `}</style>
    </div>
  );
}
