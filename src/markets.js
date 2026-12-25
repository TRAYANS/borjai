import { loadRuntimeConfig, hasSupabaseConfig } from "./config.js";
import { createSupabaseClient } from "./db/supabaseClient.js";
const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/";
const COINGECKO = "https://api.coingecko.com/api/v3";
const MARKET_GROUPS = [
  {id:"us",name:"EE.UU.",items:[["S&P 500","^GSPC"],["Nasdaq 100","^NDX"],["Dow Jones","^DJI"],["Russell 2000","^RUT"]]},
  {id:"eu",name:"Europa",items:[["Euro Stoxx 50","^STOXX50E"],["IBEX 35","^IBEX"],["DAX","^GDAXI"],["CAC 40","^FCHI"],["FTSE 100","^FTSE"]]},
  {id:"asia",name:"Asia",items:[["Nikkei 225","^N225"],["Hang Seng","^HSI"],["Shanghai Composite","000001.SS"],["KOSPI","^KS11"],["Nifty 50","^NSEI"]]},
  {id:"global",name:"Global",items:[["Vanguard FTSE All-World (VWCE)","VWCE.DE"],["MSCI World","URTH"],["MSCI ACWI","ACWI"],["Emergentes","EEM"]]},
  {id:"latam",name:"LatAm",items:[["Brasil","^BVSP"],["México","^MXX"]]},
  {id:"commodities",name:"Materias primas",items:[["Oro","GC=F"],["Plata","SI=F"],["Petróleo WTI","CL=F"]]},
  {id:"fx",name:"Divisas",items:[["EUR / USD","EURUSD=X"],["GBP / EUR","GBPEUR=X"]]},
  {id:"crypto",name:"Cripto",items:[["Bitcoin","BTC-USD"],["Ethereum","ETH-USD"]]}
];
const IDEAS = [
  ["MSCI World","URTH","ETF global","Moderado","Diversificación mundial amplia."],
  ["S&P 500","SPY","ETF EE.UU.","Moderado","Grandes compañías estadounidenses."],
  ["MSCI Emerging Markets","EEM","ETF emergentes","Alto","Complemento geográfico para diversificar."],
  ["Nasdaq 100","QQQ","ETF crecimiento","Alto","Mayor exposición a tecnología y crecimiento."],
  ["Euro Stoxx 50","FEZ","ETF Europa","Moderado","Exposición diversificada a grandes empresas europeas."],
  ["Oro","GC=F","Materia prima","Moderado","Activo diversificador en la cartera."]
];
let activeRegion="Todos";
let lastState=null;
function esc(v){return String(v??"").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[c]))}
function fmt(v,d=2){return Number.isFinite(v)?new Intl.NumberFormat("es-ES",{minimumFractionDigits:d,maximumFractionDigits:d}).format(v):"—"}
function pct(v){return v===null||v===undefined||v===""||!Number.isFinite(Number(v))?"—":`${Number(v)>=0?"+":""}${fmt(Number(v))}%`}
function cls(v){return v>0?"market-positive":v<0?"market-negative":"market-flat"}

// Cotizaciones servidas por Vercel con caché; evitamos proxies CORS encadenados.
const quoteCache=new Map();
const QUOTE_TTL=60_000;
async function fetchJson(url){
  const r=await fetch(url,{headers:{accept:"application/json"},cache:"default"});
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function yahoo(symbol){
  const key="y:"+symbol,hit=quoteCache.get(key);
  if(hit&&Date.now()-hit.at<QUOTE_TTL)return hit.data;
  const data=await fetchJson(`/api/markets?symbol=${encodeURIComponent(symbol)}&kind=yahoo`);
  quoteCache.set(key,{at:Date.now(),data});return data;
}
async function crypto(id){
  const key="c:"+id,hit=quoteCache.get(key);
  if(hit&&Date.now()-hit.at<QUOTE_TTL)return hit.data;
  const data=await fetchJson(`/api/markets?symbol=${encodeURIComponent(id)}&kind=crypto`);
  quoteCache.set(key,{at:Date.now(),data});return data;
}
function allMarkets(){return MARKET_GROUPS.flatMap(g=>g.items.map(([name,symbol])=>({name,symbol,region:g.name,crypto:g.id==="crypto"})))}
async function portfolioAssets(state){
  const cached=Array.isArray(state?.investments)?state.investments:[];
  if(cached.length)return cached.map(p=>({name:p.name||p.ticker,symbol:p.ticker,region:"Mi cartera",value:Number(p.current_value||0),crypto:/^(BTC|ETH)$/i.test(p.ticker),kind:p.type,quantity:Number(p.quantity||0)}));
  try{
    const config=await loadRuntimeConfig();if(!hasSupabaseConfig(config))return [];
    const client=window.BORJAI_SUPABASE_CLIENT||await createSupabaseClient(config);
    const auth=await client.auth.getUser();if(auth.error||!auth.data?.user)return [];
    const r=await client.from("investments").select("name,ticker,type,quantity,current_value").eq("user_id",auth.data.user.id).order("created_at",{ascending:true});
    if(r.error)throw r.error;
    return (r.data||[]).map(p=>({name:p.name,symbol:p.ticker,region:"Mi cartera",value:Number(p.current_value||0),crypto:/^(BTC|ETH)$/i.test(p.ticker),kind:p.type,quantity:Number(p.quantity||0)}));
  }catch(e){console.warn("No se pudo leer la cartera conectada",e);return [];}
}
function injectStyles(){if(document.getElementById("markets-v14-style"))return;const s=document.createElement("style");s.id="markets-v14-style";s.textContent=`.markets-toolbar{display:flex;justify-content:space-between;gap:16px;align-items:flex-end;flex-wrap:wrap}.markets-status{color:#9da3ad;font-size:13px}.market-actions{display:flex;gap:8px;align-items:center}.markets-tabs{display:flex;gap:7px;overflow:auto;margin:18px 0}.markets-tab{border:1px solid #292c33;background:#111318;color:#bfc4cc;padding:8px 12px;border-radius:999px;cursor:pointer;white-space:nowrap}.markets-tab.active{background:#f32d3a;color:#fff;border-color:#f32d3a}.markets-grid,.ideas-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.market-card,.idea-card{padding:16px;border:1px solid #292c33;border-radius:16px;background:#111318;min-width:0;box-sizing:border-box;overflow:hidden}.portfolio-market .markets-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))}.market-card h3,.idea-card h3{margin:5px 0 8px;font-size:15px}.market-symbol,.market-region{color:#8d939d;font-size:11px}.market-price{font-size:23px;font-weight:750;margin:12px 0 3px}.market-change{font-size:13px;font-weight:650}.market-positive{color:#42c58a}.market-negative{color:#f05b66}.market-flat{color:#9da3ad}.markets-search{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #383c45;background:#090a0d;color:#fff;margin-bottom:12px}.ideas-grid{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:12px}.idea-card p{color:#9da3ad;font-size:13px;line-height:1.45}.idea-meta{display:flex;justify-content:space-between;color:#8d939d;font-size:12px}.portfolio-market{margin-top:24px}.portfolio-market .market-card{border-color:#3a3f49}.market-error{font-size:12px;color:#9da3ad}.market-disclaimer{color:#8d939d;font-size:12px;margin-top:14px}@media(max-width:1000px){.markets-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:700px){.markets-grid,.ideas-grid,.portfolio-market .markets-grid{grid-template-columns:minmax(0,1fr)}}`;document.head.appendChild(s)}
function card(a,x){return `<article class="market-card"><span class="market-symbol">${esc(a.symbol)}</span><span class="market-region"> · ${esc(a.region)}</span><h3>${esc(a.name)}</h3><div class="market-price">${x?fmt(x.price):"—"}${x?.currency?" "+esc(x.currency):""}</div><div class="market-change ${x?cls(x.change):"market-flat"}">${x?pct(x.change):"Cargando…"}</div></article>`}
async function loadSection(list,root,loader){
 root.innerHTML=list.map(a=>card(a,null)).join("");
 let cursor=0,ok=0;
 async function worker(){while(true){const i=cursor++;if(i>=list.length)return;try{const value=await loader(list[i]);const node=root.children[i];if(node){node.outerHTML=card(list[i],value);ok++;}}catch(e){const node=root.children[i],label=node?.querySelector(".market-change");if(label)label.innerHTML='<span class="market-error">No disponible</span>';}}}
 await Promise.all(Array.from({length:Math.min(6,list.length)},worker));
 return ok;
}
function ideas(state){
  const assets=Array.isArray(state?.assets)?state.assets:[],portfolio=Array.isArray(state?.investments)?state.investments:[],cryptoLocal=assets.filter(a=>a.group==="Criptomonedas").reduce((s,a)=>s+Number(a.value||0),0),cryptoPortfolio=portfolio.filter(a=>String(a.type||"").toLowerCase()==="crypto").reduce((s,a)=>s+Number(a.current_value||0),0),crypto=cryptoLocal+cryptoPortfolio,total=assets.reduce((s,a)=>s+Number(a.value||0),0)+portfolio.reduce((s,a)=>s+Number(a.current_value||0),0)||1;
  return IDEAS.map((x,i)=>({name:x[0],symbol:x[1],type:x[2],risk:x[3],reason:x[4],score:Math.max(50,Math.min(95,76-i*3+(crypto/total>.15&&i<3?6:0)))})).sort((a,b)=>b.score-a.score).slice(0,4);
}
export async function renderMarkets(state){
  lastState=state||window.BORJAI_STATE||window.BORJAI_APP_STATE||lastState;injectStyles();const root=document.getElementById("app-view");if(!root)return;
  root.innerHTML=`<section class="view"><div class="markets-toolbar"><div><div class="section-kicker">Mercados internacionales</div><h1>Mercados</h1><p>Bolsas, divisas, materias primas y cripto en un solo lugar.</p></div><div class="market-actions"><span id="markets-status" class="markets-status">Preparado</span><button class="btn btn-small" id="markets-refresh">Actualizar</button></div></div><div class="markets-tabs" id="markets-tabs"></div><input id="markets-search" class="markets-search" placeholder="Buscar mercado o ticker…" autocomplete="off"><section id="portfolio-market" class="portfolio-market"><div class="section-kicker">Mi cartera</div><h2>Mis activos</h2><div id="portfolio-grid" class="markets-grid"></div></section><section style="margin-top:24px"><div class="section-kicker">Mercados</div><h2>Panorama internacional</h2><div id="markets-grid" class="markets-grid"></div></section><section class="panel" style="margin-top:24px;padding:18px"><div class="section-kicker">Agente IA</div><h2 style="margin:5px 0">Oportunidades para analizar</h2><p class="panel-note">Son candidatos de análisis basados en diversificación y riesgo. No son órdenes ni recomendaciones personalizadas de compra.</p><div id="ideas-grid" class="ideas-grid"></div></section><p class="market-disclaimer">Las cotizaciones proceden de fuentes externas y pueden tener retraso. Las cotizaciones se sirven desde el backend con caché temporal para reducir esperas y llamadas externas.</p></section>`;
  const tabs=["Todos",...MARKET_GROUPS.map(x=>x.name)];document.getElementById("markets-tabs").innerHTML=tabs.map(r=>`<button class="markets-tab ${r===activeRegion?"active":""}" data-region="${esc(r)}">${esc(r)}</button>`).join("");document.querySelectorAll(".markets-tab").forEach(b=>b.onclick=()=>{activeRegion=b.dataset.region;renderMarkets(lastState)});
  document.getElementById("markets-refresh").onclick=loadQuotes;let searchTimer;document.getElementById("markets-search").oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(loadQuotes,220)};
  document.getElementById("ideas-grid").innerHTML=ideas(lastState).map(x=>`<article class="idea-card"><div class="idea-meta"><span>${esc(x.type)}</span><b>Score ${x.score}/100</b></div><h3>${esc(x.name)} <span class="market-symbol">${esc(x.symbol)}</span></h3><p>${esc(x.reason)}</p><div class="idea-meta"><span>Riesgo: ${esc(x.risk)}</span><span>Para analizar</span></div></article>`).join("");
  await loadQuotes();
}
let quoteLoadId=0;
async function loadQuotes(){
 const id=++quoteLoadId,grid=document.getElementById("markets-grid"),pgrid=document.getElementById("portfolio-grid"),status=document.getElementById("markets-status"),search=document.getElementById("markets-search");if(!grid||!pgrid)return;
 const q=String(search?.value||"").toLowerCase();
 const assets=(await portfolioAssets(lastState));
 if(id!==quoteLoadId)return;
 const visibleAssets=assets.filter(a=>!q||a.name.toLowerCase().includes(q)||a.symbol.toLowerCase().includes(q));
 pgrid.innerHTML=visibleAssets.length?visibleAssets.map(a=>card(a,null)).join(""):'<div class="panel-note">No hay posiciones conectadas en tu cartera.</div>';
 const portfolioLoader=async a=>{if(a.crypto)return crypto(a.symbol==="BTC"?"bitcoin":"ethereum");if(a.symbol==="XAU"){const [gold,fx]=await Promise.all([yahoo("GC=F"),yahoo("EURUSD=X")]);return {...gold,price:gold.price/ fx.price,currency:"EUR"};}return yahoo(a.symbol==="VWCE"?"VWCE.DE":a.symbol);};
 const list=allMarkets().filter(a=>(activeRegion==="Todos"||a.region===activeRegion)&&(!q||a.name.toLowerCase().includes(q)||a.symbol.toLowerCase().includes(q)));
 if(!list.length)grid.innerHTML='<div class="panel-note">No hay mercados con ese filtro.</div>';
 status.textContent="Cargando cotizaciones…";
 const marketLoader=a=>a.crypto?crypto(a.symbol==="BTC-USD"?"bitcoin":"ethereum"):yahoo(a.symbol);
 const [ok]=await Promise.all([loadSection(list,grid,marketLoader),loadSection(visibleAssets,pgrid,portfolioLoader)]);
 if(id!==quoteLoadId)return;
 status.textContent=`${ok}/${list.length} mercados disponibles · ${new Date().toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})}`;
}
document.addEventListener("click",function(e){const v=e.target.closest('[data-view="mercados"]');if(!v)return;e.preventDefault();e.stopImmediatePropagation();document.querySelectorAll("[data-view]").forEach(n=>n.classList.toggle("is-active",n===v));renderMarkets(window.BORJAI_STATE||window.BORJAI_APP_STATE);},{capture:true});
window.BORJAI_MARKETS_V13={render:renderMarkets,refresh:loadQuotes};
window.addEventListener("borjai:state",e=>{lastState=e.detail||lastState;});
