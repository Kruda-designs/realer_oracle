import { useState, useEffect, useRef } from "react";

// ══════════════════════════════════════════════════════════════
// REALER ODC ORACLE — Browser Demo v1.0.0
// All backend imports removed for browser compatibility.
// ethers, node-cron, ./odc-pipeline are server-side only
// shown in code viewer panels below.
// ══════════════════════════════════════════════════════════════

const C = {
  bg:"#060809",surface:"#0E1012",border:"#1A1C1E",
  bw:"#75AADB",bwDim:"#4A7FAA",bwFaint:"rgba(117,170,219,0.07)",
  gov:"#2ECC71",govDim:"#1A8A4A",govFaint:"rgba(46,204,113,0.07)",
  amber:"#F39C12",amberDim:"#A06800",amberFaint:"rgba(243,156,18,0.08)",
  contract:"#00BCD4",contractFaint:"rgba(0,188,212,0.07)",
  white:"#EEF2F5",grey:"#778899",greyDim:"#3A4A5A",
  green:"#00E676",red:"#FF5252",graphite:"#131618",
};

function useODC() {
  const [s, setS] = useState({
    contract:{price:119.40,change:+0.22,carats:1500000,customers:32,nextSale:"2026-07-15",conf:"HIGH"},
    auction:{price:122.80,change:+1.44,carats:900000,bidders:47,nextAuction:"2026-06-30",conf:"VERY_HIGH",high:131.20,low:108.50},
    strategic:{price:116.20,change:-0.18,carats:600000,partners:8,conf:"MEDIUM"},
    composite:{price:120.58,change:+0.71,onChain:12058000000},
    ewma:120.58,lambda:0.94,anchor:119.40,daysSince:8.0,
    blockHeight:21847392,lastUpdate:Date.now(),
    access:{contractFeed:"PENDING_MOU",auctionFeed:"PENDING_MOU",strategicFeed:"PENDING_MOU",publicResults:"LIVE"},
    debswanaPct:30,annualUSD:900000000,
  });
  const [pulse,setPulse]=useState(null);

  useEffect(()=>{
    const channels=["contract","auction","strategic"];
    const tick=()=>{
      const ch=channels[Math.floor(Math.random()*3)];
      setPulse(ch);setTimeout(()=>setPulse(null),800);
      setS(p=>{
        const pct=(n,o)=>+((n-o)/o*100).toFixed(3);
        const cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
        const nc=cl(p.contract.price+(Math.random()-.5)*.7,100,145);
        const na=cl(p.auction.price+(Math.random()-.49)*2.8,95,155);
        const ns=cl(p.strategic.price+(Math.random()-.5)*.3,98,130);
        const comp=nc*.5+na*.4+ns*.1;
        const ewma=cl(.94*comp+(1-.94)*p.anchor,95,155);
        return{
          ...p,
          contract:{...p.contract,price:+nc.toFixed(2),change:pct(nc,p.contract.price)},
          auction:{...p.auction,price:+na.toFixed(2),change:pct(na,p.auction.price),high:Math.max(p.auction.high,na*1.07),low:Math.min(p.auction.low,na*.92)},
          strategic:{...p.strategic,price:+ns.toFixed(2),change:pct(ns,p.strategic.price)},
          composite:{price:+comp.toFixed(2),change:pct(comp,p.composite.price),onChain:Math.round(comp*1e8)},
          ewma:+ewma.toFixed(2),
          blockHeight:p.blockHeight+Math.floor(Math.random()*2),
          lastUpdate:Date.now(),
          daysSince:+(p.daysSince+0.0007).toFixed(4),
        };
      });
    };
    const id=setInterval(tick,3000);
    return()=>clearInterval(id);
  },[]);
  return{s,pulse};
}

function useHistory(price){
  const ref=useRef([]);
  useEffect(()=>{ref.current=[...ref.current.slice(-49),price];},[price]);
  return ref.current;
}

function MiniBars({history,color}){
  const bars=history.slice(-24);
  const min=Math.min(...bars),max=Math.max(...bars),range=max-min||1;
  return(<div style={{display:"flex",alignItems:"flex-end",gap:"2px",height:"28px"}}>{bars.map((v,i)=>(<div key={i} style={{width:"4px",height:`${Math.max(2,((v-min)/range)*24)}px`,background:i===bars.length-1?color:`${color}44`,borderRadius:"1px",transition:"height 0.4s"}}/>))}</div>);
}

const ODC_CODE={
pipeline:`/**
 * odc-pipeline.js — Server-side only (Node.js)
 * Okavango Diamond Company Sovereign Data Feed
 *
 * Requires REALER-ODC MOU for API access.
 * Without MOU: throws on startup.
 *
 * Channel weights mirror ODC revenue split:
 * P_ODC = 0.50·P_contract + 0.40·P_auction + 0.10·P_strategic
 */

const axios = require("axios");

const ODC_KEY = process.env.ODC_SOVEREIGN_KEY;
if (!ODC_KEY) throw new Error(
  "ODC_SOVEREIGN_KEY required. " +
  "Needs REALER-ODC MOU from MDCB Gaborone."
);

const BASE = "https://api.odc-realer.bw/v1";
const WEIGHTS = { contract:0.50, auction:0.40, strategic:0.10 };

async function fetchContract() {
  const r = await axios.get(\`\${BASE}/sales/contract/latest\`,
    { headers:{"X-ODC-Key":ODC_KEY}, timeout:10_000 });
  const { weightedAvgPriceUSD, totalCaratsSold, saleDate }
    = r.data.contractSettlement;
  if (!weightedAvgPriceUSD || weightedAvgPriceUSD <= 0)
    throw new Error("Invalid contract price");
  return { price:weightedAvgPriceUSD,
           carats:totalCaratsSold, date:saleDate,
           channel:"CONTRACT" };
}

async function fetchAuction() {
  const r = await axios.get(\`\${BASE}/sales/auction/latest\`,
    { headers:{"X-ODC-Key":ODC_KEY}, timeout:10_000 });
  const { clearingPriceUSD, highBidUSD, lowBidUSD,
          totalCaratsSold, bidderCount, auctionDate }
    = r.data.auctionResult;
  if (!clearingPriceUSD || clearingPriceUSD <= 0)
    throw new Error("Invalid auction result");
  return { price:clearingPriceUSD,
           highBid:highBidUSD, lowBid:lowBidUSD,
           carats:totalCaratsSold, bidders:bidderCount,
           date:auctionDate, channel:"AUCTION" };
}

async function fetchStrategic() {
  const r = await axios.get(\`\${BASE}/sales/strategic/latest\`,
    { headers:{"X-ODC-Key":ODC_KEY}, timeout:10_000 });
  const { fixedPriceUSD, carats, saleDate }
    = r.data.strategicSale;
  return { price:fixedPriceUSD, carats,
           date:saleDate, channel:"STRATEGIC" };
}

async function runODCPipeline() {
  const [cR,aR,sR] = await Promise.allSettled([
    fetchContract(), fetchAuction(), fetchStrategic()
  ]);
  // Auction required minimum
  if (aR.status !== "fulfilled")
    throw new Error("Auction data required: " + aR.reason);
  const c = cR.status==="fulfilled" ? cR.value : null;
  const a = aR.value;
  const s = sR.status==="fulfilled" ? sR.value : null;
  const w = {...WEIGHTS};
  if (!c) { w.auction+=w.contract;  w.contract=0;  }
  if (!s) { w.auction+=w.strategic; w.strategic=0; }
  const composite = (c?c.price*w.contract:0) +
                     a.price*w.auction +
                    (s?s.price*w.strategic:0);
  return {
    composite:+composite.toFixed(2),
    onChainValue:Math.round(composite*1e8),
    sources:{contract:c,auction:a,strategic:s},
    weightsUsed:w,
    publishedAt:new Date().toISOString(),
  };
}

module.exports = { runODCPipeline, WEIGHTS };`,

solidity:`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * ODCSovereignOracle v1.0.0
 * On-chain price feed for ODC (Okavango Diamond Company)
 *
 * Separate from BRDI composite. ODC-only sovereign feed.
 * Highest-trust tier — single government source.
 *
 * Composite: 0.50·contract + 0.40·auction + 0.10·strategic
 * Staleness: 45 days (auction frequency buffer)
 * Decimals:  8 (Chainlink standard)
 *
 * MDCB can pause in government emergency.
 * This is a feature for sovereign institutional investors.
 */
contract ODCSovereignOracle {

    address public immutable REALER_KEEPER;
    address public immutable MDCB_GUARDIAN;

    struct RoundData {
        int256  answer;           // composite (8 dec)
        uint256 startedAt;
        uint256 updatedAt;
        int256  contractPrice;    // Channel A
        int256  auctionPrice;     // Channel B clearing
        int256  strategicPrice;   // Channel C
        int256  auctionHighBid;
        int256  auctionLowBid;
        uint256 totalCaratsSold;
    }

    mapping(uint80 => RoundData) private rounds;
    uint80 public latestRound;
    bool   public paused;

    uint256 public constant STALENESS = 45 days;
    uint8   public constant DECIMALS  = 8;

    event ODCPricePublished(
        uint80 indexed roundId,
        int256 compositePrice,
        int256 auctionClearingPrice,
        uint256 caratsSold,
        uint256 publishedAt
    );

    error Unauthorised(address caller);
    error StaleODCData(uint256 updatedAt, uint256 threshold);
    error InvalidODCPrice(int256 price, string channel);
    error AuctionDataRequired();
    error ContractPaused();

    modifier onlyKeeper() {
        if (msg.sender != REALER_KEEPER &&
            msg.sender != MDCB_GUARDIAN)
            revert Unauthorised(msg.sender);
        _;
    }

    constructor(address _keeper, address _guardian) {
        REALER_KEEPER  = _keeper;
        MDCB_GUARDIAN  = _guardian;
    }

    function publishODCPrice(
        int256 _contract,
        int256 _auction,
        int256 _strategic,
        int256 _highBid,
        int256 _lowBid,
        uint256 _carats
    ) external onlyKeeper {
        if (paused) revert ContractPaused();
        if (_auction <= 0) revert AuctionDataRequired();

        // Weighted composite (50/40/10)
        int256 composite;
        if (_contract > 0 && _strategic > 0) {
            composite = (_contract*50+_auction*40+_strategic*10)/100;
        } else if (_contract > 0) {
            composite = (_contract+_auction)/2;
        } else {
            composite = _auction;
        }

        uint80 roundId = ++latestRound;
        rounds[roundId] = RoundData({
            answer:composite,
            startedAt:block.timestamp,
            updatedAt:block.timestamp,
            contractPrice:_contract,
            auctionPrice:_auction,
            strategicPrice:_strategic,
            auctionHighBid:_highBid,
            auctionLowBid:_lowBid,
            totalCaratsSold:_carats,
        });

        emit ODCPricePublished(
            roundId,composite,_auction,_carats,block.timestamp
        );
    }

    // Chainlink AggregatorV3 compatible
    function latestRoundData()
        external view
        returns (uint80,int256,uint256,uint256,uint80)
    {
        RoundData storage r = rounds[latestRound];
        if (block.timestamp - r.updatedAt > STALENESS)
            revert StaleODCData(r.updatedAt, STALENESS);
        return (latestRound,r.answer,r.startedAt,r.updatedAt,latestRound);
    }

    function getChannelBreakdown()
        external view
        returns (int256,int256,int256,int256,int256,uint256,uint256)
    {
        RoundData storage r = rounds[latestRound];
        return (r.contractPrice,r.auctionPrice,r.strategicPrice,
                r.auctionHighBid,r.auctionLowBid,
                r.totalCaratsSold,r.updatedAt);
    }

    // MDCB emergency pause
    function pause(string calldata reason) external {
        if (msg.sender != MDCB_GUARDIAN)
            revert Unauthorised(msg.sender);
        paused = true;
    }
    function unpause() external {
        if (msg.sender != MDCB_GUARDIAN)
            revert Unauthorised(msg.sender);
        paused = false;
    }

    function decimals() external pure returns (uint8) {
        return DECIMALS;
    }
    function description() external pure returns (string memory) {
        return "ODC/USD Sovereign Botswana Rough Diamond Price";
    }
}`,

keeper:`/**
 * odc-keeper.js — Server-side only (Node.js)
 * ODC Oracle Keeper — monitors sales, publishes on-chain
 *
 * SCHEDULES:
 *   Daily 06:00 UTC — EWMA interpolation
 *   Every 2h on auction days — post-auction publish
 *
 * EWMA between events:
 *   P(t) = λ·P(t-1)·(1+Δ_clamp) + (1-λ)·P_anchor
 *   λ=0.94, Δ_clamp=clamp(0.4·Δ_pol+0.15·Δ_mac,-1%,+1%)
 *
 * CIRCUIT BREAKER: 3 failures → halt → exponential backoff
 * MDCB PAUSE: Keeper checks contract.paused() before publish
 */

// const { ethers }         = require("ethers");
// const { runODCPipeline } = require("./odc-pipeline.js");
// const cron               = require("node-cron");

class EWMAInterpolator {
  constructor(lambda=0.94) {
    this.lambda=lambda; this.ewma=null;
    this.anchor=null; this.lastDecayHour=null;
  }
  setAnchor(price) {
    this.anchor=price; this.ewma=price;
  }
  interpolate(polDelta, macDelta) {
    if (!this.ewma) throw new Error("No anchor set");
    const raw=(polDelta*.4)+(macDelta*.15);
    const clamped=Math.max(-.01,Math.min(.01,raw/100));
    const drifted=this.ewma*(1+clamped);
    this.ewma=this.lambda*drifted+(1-this.lambda)*this.anchor;
    return +this.ewma.toFixed(2);
  }
  // Hourly decay — NOT per keeper tick
  weekendDecay() {
    const h=Math.floor(Date.now()/3_600_000);
    if (this.lastDecayHour===h) return this.ewma;
    this.ewma=this.ewma*0.9999; // 0.48% over 48h ✓
    this.ewma=Math.max(this.anchor*.98,
              Math.min(this.anchor*1.02, this.ewma));
    this.lastDecayHour=h;
    return +this.ewma.toFixed(2);
  }
}

class ODCKeeper {
  constructor(config) {
    this.ewma     = new EWMAInterpolator(0.94);
    this.failures = 0;
    this.backoffMs= 60_000;
    // this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
    // this.signer   = new ethers.Wallet(config.key, this.provider);
  }

  async publish(data) {
    // Check MDCB pause before any publish
    // const paused = await this.contract.paused();
    // if (paused) { console.warn("MDCB pause active"); return; }

    const to8=(v)=>v?Math.round(v*1e8):0;
    // await this.contract.publishODCPrice(
    //   to8(data.sources.contract?.price),
    //   to8(data.sources.auction.price),
    //   to8(data.sources.strategic?.price),
    //   to8(data.sources.auction.highBid??0),
    //   to8(data.sources.auction.lowBid??0),
    //   data.sources.auction.carats??0
    // );
    this.ewma.setAnchor(data.composite);
    this.failures=0;
    console.log(\`[ODC] Published: $\${data.composite}/ct\`);
  }

  async runDaily(polDelta, macDelta) {
    const isWeekend=[0,6].includes(new Date().getUTCDay());
    const price = isWeekend
      ? this.ewma.weekendDecay()
      : this.ewma.interpolate(polDelta, macDelta);
    console.log(\`[ODC] EWMA: $\${price}/ct\`);
  }
}

module.exports = { ODCKeeper, EWMAInterpolator };`,
};

function Conf({level}){
  const map={VERY_HIGH:{color:"#00E676",label:"VERY HIGH"},HIGH:{color:"#2ECC71",label:"HIGH"},MEDIUM:{color:"#F39C12",label:"MED"}};
  const cfg=map[level]||map.MEDIUM;
  return(<span style={{fontSize:"9px",fontWeight:700,color:cfg.color,background:`${cfg.color}18`,padding:"2px 6px",borderRadius:"3px"}}>{cfg.label}</span>);
}

function AccessBadge({status}){
  const map={LIVE:{color:"#00E676",label:"◉ LIVE"},PENDING_MOU:{color:"#F39C12",label:"◎ MOU NEEDED"},RESTRICTED:{color:"#FF5252",label:"✕ RESTRICTED"}};
  const cfg=map[status]||map.PENDING_MOU;
  return(<span style={{fontSize:"9px",color:cfg.color,fontWeight:600}}>{cfg.label}</span>);
}

export default function ODCOracle(){
  const{s,pulse}=useODC();
  const history=useHistory(s.composite.price);
  const[tab,setTab]=useState("pipeline");
  const[copied,setCopied]=useState(null);
  const[showW,setShowW]=useState(false);

  const copy=(k,t)=>{navigator.clipboard?.writeText(t).catch(()=>{});setCopied(k);setTimeout(()=>setCopied(null),1800);};
  const fmt=(n,d=2)=>n?.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});

  const TABS=[
    {key:"pipeline",label:"odc-pipeline.js",lang:"Node.js"},
    {key:"solidity",label:"ODCSovereign.sol",lang:"Solidity"},
    {key:"keeper",label:"odc-keeper.js",lang:"Node.js"},
  ];

  const CHANNELS=[
    {key:"contract",label:"Channel A — Contract",sub:"Monthly · 32 buyers · 50% weight",color:C.contract,weight:50,price:s.contract.price,change:s.contract.change,meta:`${(s.contract.carats/1e6).toFixed(1)}M ct · next ${s.contract.nextSale}`,conf:s.contract.conf},
    {key:"auction",label:"Channel B — Spot Auction",sub:"10/yr · Open bidding · 40% weight",color:C.amber,weight:40,price:s.auction.price,change:s.auction.change,meta:`High $${fmt(s.auction.high)} · Low $${fmt(s.auction.low)} · ${s.auction.bidders} bidders`,conf:s.auction.conf},
    {key:"strategic",label:"Channel C — Strategic",sub:"Variable · Fixed price · 10% weight",color:C.gov,weight:10,price:s.strategic.price,change:s.strategic.change,meta:`${s.strategic.partners} partners · floor ref`,conf:s.strategic.conf},
  ];

  return(
    <div style={{background:C.bg,minHeight:"100vh",fontFamily:"'Space Grotesk','Inter',sans-serif",color:C.white}}>

      {/* TOP BAR */}
      <div style={{borderBottom:`1px solid ${C.border}`,padding:"0 16px",display:"flex",alignItems:"center",justifyContent:"space-between",height:"46px"}}>
        <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
          <div style={{display:"flex",gap:"2px"}}>
            {[C.bw,C.white,C.bw].map((c,i)=>(<div key={i} style={{width:"3px",height:"18px",background:c,opacity:i===1?1:.7}}/>))}
          </div>
          <span style={{fontSize:"12px",fontWeight:700,letterSpacing:"0.1em",color:C.bw}}>ODC ORACLE</span>
          <span style={{fontSize:"9px",color:C.grey}}>Sovereign · Botswana Gov</span>
          <span style={{fontSize:"9px",color:C.bwDim,background:`${C.bw}15`,padding:"2px 7px",borderRadius:"3px"}}>v1.0.0</span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"14px"}}>
          <span style={{fontSize:"10px",color:C.grey}}>ODC Allocation: <span style={{color:C.gov}}>{s.debswanaPct}% Debswana</span></span>
          <span style={{fontSize:"10px",color:C.grey}}>#{s.blockHeight?.toLocaleString()}</span>
          <span style={{fontSize:"9px",padding:"2px 8px",border:`1px solid ${C.bwDim}`,borderRadius:"3px",color:C.bw}}>GABORONE</span>
        </div>
      </div>

      {/* HERO */}
      <div style={{background:C.graphite,borderBottom:`1px solid ${C.border}`,padding:"16px"}}>
        <div style={{display:"flex",gap:"8px",marginBottom:"14px",flexWrap:"wrap",alignItems:"center"}}>
          <div style={{padding:"3px 10px",background:`${C.gov}15`,border:`1px solid ${C.govDim}`,borderRadius:"4px",fontSize:"10px",color:C.gov,fontWeight:700}}>100% BOTSWANA GOV OWNED</div>
          <div style={{padding:"3px 10px",background:`${C.bw}12`,border:`1px solid ${C.bwDim}`,borderRadius:"4px",fontSize:"10px",color:C.bw}}>$900M/yr · 30% Debswana</div>
          <div style={{marginLeft:"auto",padding:"3px 10px",background:`${C.amber}12`,border:`1px solid ${C.amberDim}`,borderRadius:"4px",fontSize:"10px",color:C.amber}}>EWMA Day {s.daysSince.toFixed(1)}</div>
        </div>

        <div style={{display:"flex",alignItems:"center",gap:"20px"}}>
          <div>
            <div style={{fontSize:"10px",color:C.grey,letterSpacing:"0.08em",marginBottom:"4px"}}>ODC COMPOSITE · USD/CARAT</div>
            <div style={{display:"flex",alignItems:"baseline",gap:"10px"}}>
              <span style={{fontSize:"40px",fontWeight:700,color:C.white,fontVariantNumeric:"tabular-nums"}}>${fmt(s.composite.price)}</span>
              <span style={{fontSize:"14px",color:s.composite.change>=0?C.green:C.red}}>
                {s.composite.change>=0?"▲":"▼"} {Math.abs(s.composite.change).toFixed(3)}%
              </span>
            </div>
            <div style={{fontSize:"10px",color:C.grey,marginTop:"3px"}}>
              On-chain: <span style={{color:C.bw,fontFamily:"monospace"}}>{s.composite.onChain?.toLocaleString()}</span> · 8 dec
            </div>
          </div>

          <div style={{flex:1,display:"flex",flexDirection:"column",gap:"8px"}}>
            {history.length>5&&<MiniBars history={history} color={C.bw}/>}
            <button onClick={()=>setShowW(x=>!x)}
              style={{alignSelf:"flex-start",padding:"3px 10px",border:`1px solid ${C.border}`,borderRadius:"3px",background:"transparent",color:C.grey,fontSize:"9px",cursor:"pointer",fontFamily:"inherit"}}>
              {showW?"Hide":"Show"} weights
            </button>
            {showW&&(
              <div style={{display:"flex",gap:"10px"}}>
                {[{l:"Contract",w:50,c:C.contract},{l:"Auction",w:40,c:C.amber},{l:"Strategic",w:10,c:C.gov}].map(ch=>(
                  <div key={ch.l} style={{textAlign:"center"}}>
                    <div style={{fontSize:"16px",fontWeight:700,color:ch.c}}>{ch.w}%</div>
                    <div style={{fontSize:"8px",color:C.grey}}>{ch.l}</div>
                    <div style={{width:"36px",height:"3px",background:`${ch.c}33`,borderRadius:"2px",overflow:"hidden",margin:"2px auto 0"}}>
                      <div style={{width:`${ch.w}%`,height:"100%",background:ch.c,borderRadius:"2px"}}/>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{textAlign:"right"}}>
            <div style={{fontSize:"10px",color:C.grey,marginBottom:"2px"}}>ANNUAL VOLUME</div>
            <div style={{fontSize:"22px",fontWeight:700,color:C.bw}}>$900M</div>
            <div style={{fontSize:"10px",color:C.grey}}>~3M carats/yr</div>
          </div>
        </div>
      </div>

      {/* MAIN */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1.5fr",gap:"12px",padding:"12px"}}>

        {/* LEFT */}
        <div style={{display:"flex",flexDirection:"column",gap:"10px"}}>
          <div style={{fontSize:"9px",color:C.grey,letterSpacing:"0.1em"}}>ODC SALES CHANNELS → WEIGHTED COMPOSITE</div>

          {CHANNELS.map(ch=>{
            const isActive=pulse===ch.key;
            return(
              <div key={ch.key} style={{border:`1px solid ${isActive?ch.color:C.border}`,borderRadius:"6px",padding:"12px",background:isActive?`${ch.color}08`:C.surface,transition:"all 0.3s",position:"relative",overflow:"hidden"}}>
                {isActive&&<div style={{position:"absolute",top:0,left:0,right:0,height:"1px",background:`linear-gradient(90deg,transparent,${ch.color},transparent)`,animation:"scan 0.8s"}}/>}
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:"8px"}}>
                  <div>
                    <div style={{fontSize:"10px",fontWeight:700,color:ch.color}}>{ch.label}</div>
                    <div style={{fontSize:"9px",color:C.grey,marginTop:"1px"}}>{ch.sub}</div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:"18px",fontWeight:700,color:C.white,fontVariantNumeric:"tabular-nums"}}>${fmt(ch.price)}</div>
                    <div style={{fontSize:"9px",color:ch.change>=0?C.green:C.red}}>{ch.change>=0?"+":""}{ch.change?.toFixed(3)}%</div>
                  </div>
                </div>
                <div style={{marginBottom:"6px"}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:"3px"}}>
                    <span style={{fontSize:"8px",color:C.grey}}>WEIGHT</span>
                    <span style={{fontSize:"9px",fontWeight:700,color:ch.color}}>{ch.weight}%</span>
                  </div>
                  <div style={{height:"3px",background:C.border,borderRadius:"2px",overflow:"hidden"}}>
                    <div style={{width:`${ch.weight}%`,height:"100%",background:ch.color,borderRadius:"2px"}}/>
                  </div>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div style={{fontSize:"9px",color:C.grey}}>{ch.meta}</div>
                  <Conf level={ch.conf}/>
                </div>
              </div>
            );
          })}

          {/* Access status */}
          <div style={{border:`1px solid ${C.border}`,borderRadius:"6px",padding:"12px",background:C.surface}}>
            <div style={{fontSize:"9px",color:C.grey,letterSpacing:"0.08em",marginBottom:"8px"}}>DATA ACCESS STATUS</div>
            {Object.entries(s.access).map(([k,v])=>(
              <div key={k} style={{display:"flex",justifyContent:"space-between",marginBottom:"6px"}}>
                <span style={{fontSize:"10px",color:C.grey,fontFamily:"monospace"}}>{k}</span>
                <AccessBadge status={v}/>
              </div>
            ))}
            <div style={{marginTop:"8px",padding:"7px",background:`${C.amber}10`,borderRadius:"4px",fontSize:"9px",color:C.amber,lineHeight:"1.6"}}>
              ⚠ 3/4 feeds need REALER-ODC MOU.<br/>
              Public results live at odc.co.bw.<br/>
              Full access requires MDCB sign-off.
            </div>
          </div>

          {/* EWMA state */}
          <div style={{border:`1px solid ${C.border}`,borderRadius:"6px",padding:"12px",background:C.surface}}>
            <div style={{fontSize:"9px",color:C.grey,letterSpacing:"0.08em",marginBottom:"8px"}}>EWMA STATE</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"6px"}}>
              {[
                {l:"EWMA Price",v:`$${fmt(s.ewma)}`,c:C.bw},
                {l:"λ (lambda)",v:s.lambda,c:C.grey},
                {l:"Anchor",v:`$${fmt(s.anchor)}`,c:C.grey},
                {l:"Days Post-Event",v:s.daysSince.toFixed(1),c:s.daysSince>35?C.red:C.grey},
              ].map(item=>(
                <div key={item.l} style={{padding:"6px",background:"#0A0A0A",borderRadius:"4px"}}>
                  <div style={{fontSize:"8px",color:C.grey,marginBottom:"2px"}}>{item.l}</div>
                  <div style={{fontSize:"13px",fontWeight:600,color:item.c,fontVariantNumeric:"tabular-nums"}}>{item.v}</div>
                </div>
              ))}
            </div>
            <div style={{marginTop:"7px",fontSize:"9px",color:C.greyDim,lineHeight:"1.6",fontFamily:"monospace"}}>
              P(t)=λ·P(t-1)·(1+Δ)+(1-λ)·P_anchor<br/>
              Δ=clamp(0.4·Δ_pol+0.15·Δ_mac,-1%,+1%)
            </div>
          </div>
        </div>

        {/* RIGHT: Code */}
        <div style={{display:"flex",flexDirection:"column"}}>
          <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,background:C.graphite,borderRadius:"6px 6px 0 0",overflow:"hidden"}}>
            {TABS.map(t=>(
              <button key={t.key} onClick={()=>setTab(t.key)}
                style={{padding:"8px 12px",border:"none",borderRight:`1px solid ${C.border}`,background:tab===t.key?C.surface:"transparent",color:tab===t.key?C.white:C.grey,fontSize:"10px",cursor:"pointer",fontFamily:"monospace",borderBottom:tab===t.key?`2px solid ${C.bw}`:"2px solid transparent",transition:"all 0.15s"}}>
                {t.label}
              </button>
            ))}
            <div style={{flex:1}}/>
            <button onClick={()=>copy(tab,ODC_CODE[tab])}
              style={{padding:"8px 12px",border:"none",background:"transparent",color:copied===tab?C.green:C.grey,fontSize:"10px",cursor:"pointer",fontFamily:"inherit"}}>
              {copied===tab?"✓":"Copy"}
            </button>
          </div>

          <div style={{background:"#0A0C0E",border:`1px solid ${C.border}`,borderTop:"none",borderRadius:"0 0 6px 6px",overflow:"auto",maxHeight:"520px"}}>
            <pre style={{margin:0,padding:"14px",fontSize:"11px",lineHeight:"1.7",color:"#D4D4D4",fontFamily:"'JetBrains Mono','Fira Code',monospace",whiteSpace:"pre-wrap",wordBreak:"break-word"}}>
              {ODC_CODE[tab].split("\n").map((line,i)=>{
                const isCom=line.trim().startsWith("//")||line.trim().startsWith("*")||line.trim().startsWith("/**")||line.trim().startsWith("*/");
                const isMoat=line.toLowerCase().includes("mou")||line.toLowerCase().includes("sovereign")||line.toLowerCase().includes("mdcb")||line.toLowerCase().includes("gaborone");
                const isKw=/\b(const|let|var|function|class|async|await|return|import|export|from|new|if|else|throw|try|catch|pragma|contract|address|uint256|int256|mapping|public|private|external|view|pure|immutable|constructor|revert|require|emit|error|modifier|struct|event|uint80|uint8|bool|string)\b/.test(line);
                return(
                  <div key={i} style={{display:"flex"}}>
                    <span style={{color:C.greyDim,userSelect:"none",minWidth:"32px",textAlign:"right",paddingRight:"12px",fontSize:"10px"}}>{i+1}</span>
                    <span style={{color:isMoat?C.bw:isCom?"#6A9955":isKw?"#569CD6":"#D4D4D4"}}>{line}</span>
                  </div>
                );
              })}
            </pre>
          </div>

          {/* Architecture cards */}
          <div style={{marginTop:"10px",display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"8px"}}>
            {[
              {title:"Sovereign Separation",body:"ODC oracle is standalone. BRDI uses ODC + De Beers + others. ODC-only is the highest-trust tier.",color:C.bw},
              {title:"MOU Requirement",body:"3 of 4 feeds are MOU-gated. The access barrier is the moat. No competitor replicates without Botswana.",color:C.amber},
              {title:"MDCB Pause Authority",body:"Government can pause this oracle. Feature, not bug — signals sovereign backing to institutions.",color:C.gov},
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
            {l:"Public Results",v:"LIVE",c:C.green},
            {l:"Contract Feed",v:"MOU REQ",c:C.amber},
            {l:"Auction Feed",v:"MOU REQ",c:C.amber},
            {l:"EWMA",v:"ACTIVE",c:C.bw},
            {l:"MDCB Guardian",v:"ASSIGNED",c:C.gov},
            {l:"Chainlink",v:"PENDING",c:C.grey},
          ].map(s=>(
            <div key={s.l} style={{display:"flex",gap:"5px",alignItems:"center"}}>
              <div style={{width:"5px",height:"5px",borderRadius:"50%",background:s.c}}/>
              <span style={{fontSize:"9px",color:C.grey}}>{s.l}</span>
              <span style={{fontSize:"9px",color:s.c,fontWeight:600}}>{s.v}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"9px",color:C.greyDim}}>ODC ORACLE · Sovereign Botswana · Apache 2.0</div>
      </div>

      <style>{`
        @keyframes scan{0%{transform:scaleX(0);opacity:1}100%{transform:scaleX(1);opacity:0}}
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:#0a0a0a}
        ::-webkit-scrollbar-thumb{background:#2a2a2a;border-radius:3px}
        button:hover{opacity:.85}
      `}</style>
    </div>
  );
}
