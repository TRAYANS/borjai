import { loadRuntimeConfig, hasSupabaseConfig } from "./config.js";
import { createSupabaseClient } from "./db/supabaseClient.js";
const euro=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2});
const number=new Intl.NumberFormat("es-ES",{maximumFractionDigits:8});
const esc=v=>String(v??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let busy=false;let lastAutoQuoteAt=0;let autoQuotePromise=null;
async function getPortfolio(){
  const config=await loadRuntimeConfig();
  if(!hasSupabaseConfig(config))throw Error("No hay conexión con Supabase.");
  const client=window.BORJAI_SUPABASE_CLIENT || await createSupabaseClient(config);
  if(!client)throw Error("No se pudo conectar con Supabase.");
  const sessionResult=await client.auth.getSession();
  let session=sessionResult.data?.session;
  let auth=await client.auth.getUser();
  if((auth.error||!auth.data?.user)&&session?.refresh_token){
    const refreshed=await client.auth.getSession();
    session=refreshed.data?.session;
    auth=await client.auth.getUser();
  }
  if(auth.error||!auth.data?.user||!session?.access_token)throw Error("La sesión de Supabase no es válida. Cierra sesión y vuelve a entrar para renovarla.");
  const uid=auth.data.user.id;
  const result=await client.from("investments").select("*").eq("user_id",uid).order("created_at",{ascending:true});
  if(result.error)throw result.error;
  const freshSession=await client.auth.getSession();
  return{rows:result.data||[],token:freshSession.data?.session?.access_token||session.access_token};
}
function style(){if(document.getElementById("investment-live-style"))return;const s=document.createElement("style");s.id="investment-live-style";s.textContent=".investment-live{margin:18px 0;padding:18px;border:1px solid #30343d;border-radius:16px;background:#111318}.investment-live-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.investment-live-actions{display:flex;flex-direction:column;align-items:flex-end;gap:6px}.investment-live-updated{font-size:11px;color:#8f96a3;text-align:right}.investment-live-table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}.investment-live-table th,.investment-live-table td{padding:12px 9px;border-bottom:1px solid #292e36;text-align:left}.investment-live-table th{color:#8f96a3;font-size:11px;text-transform:uppercase}.investment-live-table td:last-child,.investment-live-table th:last-child{text-align:right}.investment-live .positive{color:#42c58a}.investment-live .negative{color:#f05b66}.investment-live-message{padding:18px 4px;color:#9299a5;font-size:13px}";document.head.appendChild(s)}
function latestUpdate(rows){
 const stamps=rows.map(p=>p.metadata?.quote_updated_at||p.updated_at).filter(Boolean).map(v=>new Date(v)).filter(d=>Number.isFinite(d.getTime())).sort((a,b)=>b-a);
 if(!stamps.length)return "Sin actualización registrada";
 return new Intl.DateTimeFormat("es-ES",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Madrid"}).format(stamps[0]);
}
function row(p){const value=Number(p.current_value||0),cost=Number(p.cost_basis||0),pnl=value-cost,price=Number(p.current_price||0);return '<tr><td><strong>'+esc(p.name||p.ticker||"Activo")+'</strong><br><span class="panel-note">'+esc(p.ticker||"Sin ticker")+'</span></td><td>'+number.format(Number(p.quantity||0))+'</td><td>'+(price?euro.format(price):"—")+'</td><td>'+euro.format(value)+'</td><td class="'+(pnl>=0?"positive":"negative")+'">'+(pnl>=0?"+":"")+euro.format(pnl)+'</td></tr>'}
function syncSummary(rows){
 const state=window.BORJAI_STATE||{};
 const total=rows.reduce((sum,p)=>sum+Number(p.current_value||0),0);
 const crypto=rows.filter(p=>["crypto"].includes(String(p.type||"").toLowerCase())).reduce((sum,p)=>sum+Number(p.current_value||0),0);
 const baseAssets=(state.assets||[]).filter(a=>!["Inversiones","Criptomonedas","Oro y Metales"].includes(a.group)).reduce((sum,a)=>sum+Number(a.value||a.current_value||0),0);
 const accounts=(state.accounts||[]).reduce((sum,a)=>sum+Number(a.current_balance??a.balance??0),0);
 const debts=(state.debts||[]).reduce((sum,d)=>sum+Number(d.outstanding_balance??d.balance??0),0);
 const netWorth=Math.max(0,baseAssets+accounts-debts+total);
 const ratio=netWorth?total/netWorth:0;
 const panel=document.querySelector("#app-view .breakdown-panel");
 if(panel){
  const value=panel.querySelector(".portfolio-total strong");
  const share=panel.querySelector(".portfolio-total span");
  const bars=panel.querySelector(".allocation-bars");
  if(value)value.textContent=euro.format(total);
  if(share)share.textContent=(ratio*100).toLocaleString("es-ES",{maximumFractionDigits:1})+" % del patrimonio";
  if(bars)bars.innerHTML=rows.length?rows.map(p=>{const v=Number(p.current_value||0),name=esc(p.name||p.ticker||"Activo");return '<div class="allocation-bar"><span>'+name+'</span><div class="bar-track"><div class="bar-fill" style="width:'+(total?v/total*100:0)+'%"></div></div><strong>'+(total?(v/total*100).toLocaleString("es-ES",{maximumFractionDigits:1}):"0")+'%</strong></div>'}).join(""):'<div class="table-empty">Todavía no hay inversiones registradas.</div>';
 }
 const risk=document.querySelectorAll("#app-view .breakdown-panel")[1];
 if(risk){
  const heading=risk.querySelector("h2"),copy=risk.querySelector("p");
  const share=total?crypto/total:0;
  if(heading)heading.textContent=share>.15?"Cripto tiene un peso relevante":"La cartera está razonablemente repartida";
  if(copy)copy.textContent=share>.15?"Las criptomonedas representan "+(share*100).toLocaleString("es-ES",{maximumFractionDigits:1})+" % de la cartera. Valora reforzar la parte diversificada en próximas aportaciones.":"La exposición a cripto se mantiene por debajo del 15 % de la cartera.";
 }
}
let renderPromise=null;
async function render(){
 if(renderPromise)return renderPromise;
 renderPromise=(async()=>{
  const view=document.querySelector("#app-view .view");
  if(!view||!document.querySelector('[data-view="inversiones"].is-active'))return;
  style();
  let section=document.getElementById("investment-live");
  if(!section){section=document.createElement("section");section.id="investment-live";section.className="investment-live";const table=view.querySelector(".table-shell");if(table)table.before(section);else view.append(section);}
  section.innerHTML='<div class="investment-live-head"><div><div class="section-kicker">Cartera conectada</div><h2 class="panel-title">Mis activos en bolsa</h2><span class="panel-note">Posiciones guardadas en tu cuenta, con valoración en euros.</span></div><div class="investment-live-actions"><button class="btn btn-small" id="investment-live-refresh">Actualizar cotizaciones</button><span class="investment-live-updated" id="investment-live-updated">Última actualización: consultando…</span></div></div><div class="investment-live-message">Cargando tus posiciones…</div>';
  try{
   const {rows}=await getPortfolio();
   if(typeof window.BORJAI_SET_INVESTMENTS==="function")window.BORJAI_SET_INVESTMENTS(rows);
   syncSummary(rows);
   const body=rows.length?rows.map(row).join(""):'<tr><td colspan="5">No hay posiciones registradas en tu cartera.</td></tr>';
   const total=rows.reduce((s,p)=>s+Number(p.current_value||0),0);
   section.innerHTML='<div class="investment-live-head"><div><div class="section-kicker">Cartera conectada</div><h2 class="panel-title">Mis activos en bolsa</h2><span class="panel-note">Posiciones guardadas en tu cuenta, con valoración en euros.</span></div><div class="investment-live-actions"><button class="btn btn-small" id="investment-live-refresh">Actualizar cotizaciones</button><span class="investment-live-updated" id="investment-live-updated">Última actualización: '+latestUpdate(rows)+'</span></div></div><div class="investment-live-message"><strong>Valor de mercado total: '+euro.format(total)+'</strong></div><div style="overflow-x:auto"><table class="investment-live-table"><thead><tr><th>Activo</th><th>Unidades</th><th>Precio unitario</th><th>Valor actual</th><th>Resultado</th></tr></thead><tbody>'+body+'</tbody></table></div><p class="panel-note">Las cotizaciones pueden tener retraso. El coste histórico no se modifica al actualizar.</p>';
   section.querySelector("#investment-live-refresh").onclick=async()=>{if(busy)return;busy=true;const btn=section.querySelector("#investment-live-refresh");btn.disabled=true;btn.textContent="Actualizando…";try{const data=await getPortfolio();const response=await fetch("/api/investment-quotes",{method:"POST",headers:{Authorization:"Bearer "+data.token}});const result=await response.json();if(!response.ok||!result.ok)throw Error(result.error||"No se pudieron actualizar las cotizaciones.");lastAutoQuoteAt=Date.now();await render();}catch(err){btn.disabled=false;btn.textContent="Reintentar";}finally{busy=false;}};
  }catch(err){const msg=section.querySelector(".investment-live-message");if(msg)msg.textContent=err.message||"No se pudo cargar la cartera.";}
 })().finally(()=>{renderPromise=null;});
 return renderPromise;
}
document.addEventListener("click",e=>{if(e.target.closest('[data-view="inversiones"]'))setTimeout(()=>{if(document.querySelector('[data-view="inversiones"].is-active'))render()},120)},true);

async function refreshQuotesIfDue(force=false){
  if(autoQuotePromise)return autoQuotePromise;
  if(!force&&Date.now()-lastAutoQuoteAt<60000)return null;
  autoQuotePromise=(async()=>{
    const data=await getPortfolio();
    if(!data.rows.length)return null;
    const response=await fetch("/api/investment-quotes",{method:"POST",headers:{Authorization:"Bearer "+data.token}});
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.error||"No se pudieron actualizar las cotizaciones.");
    lastAutoQuoteAt=Date.now();
    const refreshed=await getPortfolio();
    if(typeof window.BORJAI_SET_INVESTMENTS==="function")window.BORJAI_SET_INVESTMENTS(refreshed.rows);
    return result;
  })().finally(()=>{autoQuotePromise=null;});
  return autoQuotePromise;
}
window.BORJAI_LOAD_INVESTMENTS = async function(){
  try{
    await refreshQuotesIfDue(true);
    const {rows}=await getPortfolio();
    if(typeof window.BORJAI_SET_INVESTMENTS==="function")window.BORJAI_SET_INVESTMENTS(rows);
    return rows;
  }catch(error){
    console.error("No se pudieron actualizar automáticamente las cotizaciones:",error);
    const {rows}=await getPortfolio().catch(()=>({rows:[]}));
    if(typeof window.BORJAI_SET_INVESTMENTS==="function")window.BORJAI_SET_INVESTMENTS(rows);
    return rows;
  }
};
setInterval(()=>{
  if(document.visibilityState!=="visible")return;
  refreshQuotesIfDue(false).catch(error=>console.warn("Actualización periódica de cotizaciones:",error));
},15000);

