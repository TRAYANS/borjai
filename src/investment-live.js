const YAHOO="https://query1.finance.yahoo.com/v8/finance/chart/";
const fmt=n=>new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function quote(ticker){
 const url=YAHOO+encodeURIComponent(ticker)+"?range=1d&interval=5m";
 let err;
 for(const target of [url,"https://api.allorigins.win/raw?url="+encodeURIComponent(url),"https://corsproxy.io/?url="+encodeURIComponent(url)]){
  try{const r=await fetch(target,{cache:"no-store"});if(!r.ok)throw Error("HTTP "+r.status);const j=await r.json(),m=j?.chart?.result?.[0]?.meta;if(!m)throw Error("Sin cotización");const p=Number(m.regularMarketPrice??m.previousClose),prev=Number(m.chartPreviousClose??m.previousClose);if(!Number.isFinite(p))throw Error("Sin precio");return{price:p,currency:m.currency||"",change:prev?(p-prev)/prev*100:0};}catch(e){err=e;}
 }
 throw err||Error("Cotización no disponible");
}
function style(){if(document.getElementById("investment-live-style"))return;const s=document.createElement("style");s.id="investment-live-style";s.textContent=".investment-live{margin:18px 0;padding:18px;border:1px solid #30343d;border-radius:16px;background:#111318}.investment-live-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.investment-live-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:14px}.investment-live-card{padding:14px;border:1px solid #292e36;border-radius:12px;background:#0b0e12}.investment-live-card small{display:block;color:#9299a5}.investment-live-card strong{display:block;font-size:20px;margin:8px 0}.investment-live-up{color:#42c58a}.investment-live-down{color:#f05b66}";document.head.appendChild(s)}
async function render(){
 const view=document.querySelector("#app-view .view");if(!view||!location)return;
 if(document.getElementById("investment-live"))return;
 const state=window.BORJAI_STATE||{},assets=(state.assets||[]).filter(a=>a.ticker&&["Inversiones","Criptomonedas","Oro y Metales"].includes(a.group));
 const section=document.createElement("section");section.id="investment-live";section.className="investment-live";
 section.innerHTML='<div class="investment-live-head"><div><div class="section-kicker">Mercado en directo</div><h2 class="panel-title">Cotizaciones de tu cartera</h2><span class="panel-note">Precios orientativos de mercado; no modifican tu valoración contable.</span></div><button class="btn btn-small" id="investment-live-refresh">Actualizar cotizaciones</button></div><div class="investment-live-grid" id="investment-live-grid"><div class="table-empty">Consultando mercado…</div></div>';
 const table=view.querySelector(".table-shell");if(table)table.before(section);else view.append(section);
 const grid=section.querySelector("#investment-live-grid");
 async function load(){grid.innerHTML=assets.length?"":'<div class="table-empty">Añade un ticker a una posición para mostrar su cotización.</div>';for(const a of assets){const card=document.createElement("article");card.className="investment-live-card";card.innerHTML="<small>"+esc(a.name)+" · "+esc(a.ticker)+"</small><strong>Consultando…</strong>";grid.append(card);try{const q=await quote(a.ticker);card.querySelector("strong").textContent=fmt(q.price)+" "+q.currency;const delta=document.createElement("small");delta.className=q.change>=0?"investment-live-up":"investment-live-down";delta.textContent=(q.change>=0?"+":"")+fmt(q.change)+"% en la sesión";card.append(delta);}catch(e){card.querySelector("strong").textContent="No disponible";const d=document.createElement("small");d.textContent=e.message||"Fuente no disponible";card.append(d);}}}
 section.querySelector("#investment-live-refresh").onclick=load;await load();
}
const observer=new MutationObserver(()=>{if(document.querySelector("#app-view .view")&&document.querySelector('[data-view="inversiones"].is-active'))render();});
observer.observe(document.getElementById("app-view")||document.body,{childList:true,subtree:true});
document.addEventListener("click",e=>{if(e.target.closest('[data-view="inversiones"]'))setTimeout(render,80);},true);
