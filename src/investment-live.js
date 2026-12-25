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


window.BORJAI_REFRESH_INVESTMENTS=async function(){
 if(busy)return false;busy=true;
 try{
  const data=await getPortfolio();
  const response=await fetch("/api/investment-quotes",{method:"POST",headers:{Authorization:"Bearer "+data.token}});
  const result=await response.json();
  if(!response.ok||!result.ok)throw Error(result.error||"No se pudieron actualizar las cotizaciones.");
  lastAutoQuoteAt=Date.now();
  const refreshed=await getPortfolio();
  if(typeof window.BORJAI_SET_INVESTMENTS==="function")window.BORJAI_SET_INVESTMENTS(refreshed.rows);
  const label=document.getElementById("investment-last-updated");
  if(label)label.textContent="Última actualización: "+latestUpdate(refreshed.rows);
  return true;
 }finally{busy=false;}
};
document.addEventListener("click",async function(event){
 const button=event.target.closest("#investment-refresh-button");
 if(!button)return;
 button.disabled=true;const original=button.textContent;button.textContent="Actualizando…";
 try{await window.BORJAI_REFRESH_INVESTMENTS();button.textContent="Actualizado";setTimeout(()=>{if(button.isConnected){button.textContent=original;button.disabled=false;}},1200);}
 catch(error){button.textContent="Reintentar";button.title=error.message;button.disabled=false;}
});
