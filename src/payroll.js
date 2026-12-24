import { loadRuntimeConfig, hasSupabaseConfig } from "./config.js";
import { createSupabaseClient } from "./db/supabaseClient.js";

const BUCKET = "payroll-documents";
const STYLE_ID = "payroll-feature-style";
const money = value => new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(Number(value||0));
const esc = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
let client, user, records = [], busy = false, runtimeConfig, accessToken, analyzedPath = null;

async function connect(){
  runtimeConfig = await loadRuntimeConfig();
  if(!hasSupabaseConfig(runtimeConfig)) throw new Error("No hay conexión con Supabase.");
  client = await createSupabaseClient(runtimeConfig);
  const result = await client.auth.getUser();
  if(result.error || !result.data?.user) throw new Error("La sesión ha caducado. Vuelve a iniciar sesión.");
  user = result.data.user;
  try { accessToken = JSON.parse(localStorage.getItem("borjai:supabase:session:v1")||"{}").access_token; } catch (_) {}
  if(!accessToken) throw new Error("No se ha podido recuperar la sesión segura.");
}
function style(){
 if(document.getElementById(STYLE_ID)) return;
 const s=document.createElement("style");s.id=STYLE_ID;s.textContent=`
 .payroll-view{max-width:1180px;margin:0 auto;padding:28px 24px 60px;color:#f4f5f7}
 .payroll-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-bottom:22px}
 .payroll-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#9299a5;font-weight:800}
 .payroll-head h1{font-size:30px;margin:5px 0}.payroll-head p{color:#939aa6;margin:0}
 .payroll-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}
 .payroll-card,.payroll-panel{background:#111419;border:1px solid #252a33;border-radius:16px;padding:18px}
 .payroll-card small{display:block;color:#9299a5}.payroll-card strong{display:block;font-size:24px;margin-top:8px}
 .payroll-layout{display:grid;grid-template-columns:1fr 1fr;gap:16px}
 .payroll-panel h2{font-size:17px;margin:0 0 6px}.payroll-note{font-size:12px;color:#9299a5;line-height:1.5;margin:0 0 16px}
 .payroll-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}
 .payroll-field{display:flex;flex-direction:column;gap:6px}.payroll-field.full{grid-column:1/-1}
 .payroll-field label{font-size:12px;color:#aab0ba}.payroll-field input,.payroll-field select,.payroll-field textarea{width:100%;box-sizing:border-box;background:#090c10;color:#f5f6f7;border:1px solid #303640;border-radius:9px;padding:11px;font:inherit}
 .payroll-actions{display:flex;gap:8px;align-items:center;margin-top:14px;flex-wrap:wrap}
 .payroll-btn{border:0;border-radius:9px;padding:11px 15px;background:#f32d3a;color:#fff;font-weight:800;cursor:pointer}
 .payroll-btn.secondary{background:#222831;color:#e3e6eb}.payroll-btn:disabled{opacity:.5;cursor:wait}
 .payroll-list{display:flex;flex-direction:column;gap:9px}.payroll-row{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px;border:1px solid #252a33;border-radius:12px;background:#0d1014}
 .payroll-row strong{display:block}.payroll-row small{display:block;color:#9299a5;margin-top:4px}
 .payroll-row-actions{display:flex;gap:8px;align-items:center}.payroll-row button{border:1px solid #343a44;background:#171c23;color:#dfe3e9;border-radius:8px;padding:7px 9px;cursor:pointer}
 .payroll-empty{padding:22px;text-align:center;border:1px dashed #343a44;border-radius:12px;color:#9299a5;font-size:13px}
 .payroll-callout{padding:12px 14px;border:1px solid #34313a;background:#17151a;border-radius:11px;color:#c4c8d0;font-size:12px;line-height:1.5;margin-top:12px}
 .payroll-doc-modal{position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:22px}
 .payroll-doc-dialog{width:min(1100px,100%);height:min(92vh,900px);background:#111419;border:1px solid #343a44;border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 80px #0009}
 .payroll-doc-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid #292f38}
 .payroll-doc-toolbar strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .payroll-doc-close{border:1px solid #424955;background:#222831;color:#fff;border-radius:8px;padding:8px 12px;cursor:pointer}
 .payroll-doc-frame{width:100%;height:100%;flex:1;border:0;background:#252a33}
 .payroll-doc-image{display:block;max-width:100%;max-height:100%;object-fit:contain;margin:auto}
 @media(max-width:600px){.payroll-doc-modal{padding:0}.payroll-doc-dialog{height:100dvh;border-radius:0}.payroll-doc-toolbar{padding:10px 12px}}\n .payroll-analysis{display:grid;grid-template-columns:1fr 1fr;gap:10px}.payroll-analysis div{padding:12px;background:#0c1015;border-radius:10px}.payroll-analysis small{display:block;color:#9299a5}.payroll-analysis strong{display:block;margin-top:5px;font-size:17px}
 .payroll-tip{display:inline-flex;align-items:center;gap:6px;position:relative;cursor:help;text-decoration:underline dotted;text-underline-offset:3px}
 .payroll-tip::before{content:"ⓘ";font-size:12px;color:#ff8790}
 .payroll-tip::after{content:attr(data-tooltip);display:none;position:absolute;z-index:9999;left:0;top:calc(100% + 9px);width:min(360px,75vw);padding:14px 16px;border:1px solid #555e6b;border-radius:10px;background:#171c23;color:#f5f6f7;box-shadow:0 12px 35px #000b;font-size:12px;font-weight:400;line-height:1.6;white-space:pre-line;text-decoration:none}
 .payroll-tip:hover::after,.payroll-tip:focus::after{display:block}
 @media(max-width:850px){.payroll-grid{grid-template-columns:repeat(2,1fr)}.payroll-layout{grid-template-columns:1fr}}
 @media(max-width:560px){.payroll-view{padding:20px 14px 50px}.payroll-grid{grid-template-columns:1fr 1fr}.payroll-form{grid-template-columns:1fr}.payroll-field.full{grid-column:auto}.payroll-head h1{font-size:25px}}
 `;document.head.appendChild(s);
}
function getYear(){return Number(new Date().getFullYear())}
function normalizePayer(value){const p=String(value||"").trim().toLocaleLowerCase("es");return /zimmer|vortrom/.test(p)?"zimmer-vortrom":p;}
function taxScale(base, brackets){
 let tax=0, previous=0;
 for(const [limit,rate] of brackets){
  const taxable=Math.max(0,Math.min(base,limit)-previous);
  tax+=taxable*rate;
  previous=limit;
  if(base<=limit)break;
 }
 if(base>previous)tax+=(base-previous)*brackets[brackets.length-1][1];
 return tax;
}
function estimateAndaluciaIRPF(base){
 const state=[[12450,.095],[20200,.12],[35200,.15],[60000,.185],[300000,.225],[Infinity,.245]];
 const regional=[[13000,.095],[21100,.12],[35200,.15],[60000,.185],[Infinity,.225]];
 const personal=5550+5790;
 return Math.max(0,taxScale(base,state)+taxScale(base,regional)-taxScale(personal,state)-taxScale(personal,regional));
}
function totals(){
 const year=getYear(),rows=records.filter(r=>Number(r.tax_year)===year);
 const result=rows.reduce((a,r)=>{a.gross+=Number(r.gross_amount||0);a.withheld+=Number(r.irpf_withheld||0);a.ss+=Number(r.social_security||0);a.net+=Number(r.net_amount||0);return a},{gross:0,withheld:0,ss:0,net:0});
 result.payers=new Set(rows.map(r=>normalizePayer(r.payer)).filter(Boolean)).size;
 const employmentGross=rows.filter(r=>r.record_type!=="invoice").reduce((s,r)=>s+Number(r.gross_amount||0),0);
 const businessGross=rows.filter(r=>r.record_type==="invoice").reduce((s,r)=>s+Number(r.gross_amount||0),0);
 // Trabajo: cotizaciones y 2.000 € de otros gastos deducibles.
 result.workNet=Math.max(0,employmentGross-result.ss-Math.min(2000,employmentGross));
 // Actividad profesional: estimación directa simplificada 2026, 10% por provisiones y gastos de difícil justificación (máximo 3.000 €).
 result.businessExpenses=Math.min(3000,Math.max(0,businessGross)*0.10);
 result.businessNet=Math.max(0,businessGross-result.businessExpenses);
 // Reducción art. 20 LIRPF: se aplica si el rendimiento neto del trabajo es inferior a 19.747,50 € y las demás rentas no superan 6.500 €.
 const otherIncome=result.businessNet;
 let workReduction=0;
 if(result.workNet<19747.5 && otherIncome<=6500){
  if(result.workNet<=14852) workReduction=7302;
  else if(result.workNet<=17673.52) workReduction=7302-1.75*(result.workNet-14852);
  else workReduction=2364.34-1.14*(result.workNet-17673.52);
  workReduction=Math.min(result.workNet,Math.max(0,workReduction));
 }
 result.workReduction=workReduction;
 const taxable=Math.max(0,result.workNet-workReduction)+result.businessNet;
 const state=[[12450,.095],[20200,.12],[35200,.15],[60000,.185],[300000,.225],[Infinity,.245]];
 const regional=[[13000,.095],[21100,.12],[35200,.15],[60000,.185],[Infinity,.225]];
 const personalState=5550,personalRegional=5790;
 result.stateTax=Math.max(0,taxScale(taxable,state)-taxScale(personalState,state));
 result.regionalTax=Math.max(0,taxScale(taxable,regional)-taxScale(personalRegional,regional));
 result.estimatedTax=result.stateTax+result.regionalTax;
 result.difference=result.estimatedTax-result.withheld;
 result.taxBreakdown=[
  "Trabajo: "+money(employmentGross)+" bruto − "+money(result.ss)+" Seguridad Social − 2.000,00 € de otros gastos = "+money(result.workNet)+" netos; − "+money(workReduction)+" de reducción art. 20.",
  "Actividad: "+money(businessGross)+" facturados − "+money(result.businessExpenses)+" de gastos estimados (10%) = "+money(result.businessNet)+" netos.",
  "Base estimada: "+money(Math.max(0,result.workNet-workReduction))+" trabajo + "+money(result.businessNet)+" actividad = "+money(taxable)+".",
  "IRPF: "+money(result.stateTax)+" estatal + "+money(result.regionalTax)+" andaluz = "+money(result.estimatedTax)+"; − "+money(result.withheld)+" retenido = "+money(result.difference)+".",
  "Meses sin registros considerados a 0 €. Estimación provisional; actividad calculada en estimación directa simplificada y sin otros gastos ni rentas."
 ].join(" · ");
 result.taxable=taxable;
 result.employmentGross=employmentGross;
 result.businessGross=businessGross;
 result.additionalReserve=Math.max(0,result.difference);
 result.monthsWithRecords=new Set(rows.map(r=>String(r.period_month||"").slice(0,7))).size;
 // El usuario confirma que los meses sin documentos deben computar como 0 €.
 result.completeYearCoverage=true;
 return result;
}
function render(){
 const root=document.getElementById("app-view");if(!root)return;
 const t=totals(),year=getYear(),monthsLeft=Math.max(1,12-new Date().getMonth());
 root.innerHTML=`<section class="payroll-view">
 <header class="payroll-head"><div><div class="payroll-kicker">Control de ingresos y fiscalidad</div><h1>Nóminas y reserva fiscal</h1><p>Documentos privados, retenciones y seguimiento de varios pagadores.</p></div><button class="payroll-btn secondary" data-payroll-refresh>Actualizar</button></header>
 <div class="payroll-grid">
 <article class="payroll-card"><small>Bruto acumulado ${year}</small><strong>${money(t.gross)}</strong></article>
 <article class="payroll-card"><small>IRPF retenido</small><strong>${money(t.withheld)}</strong></article>
 <article class="payroll-card"><small>Seguridad Social</small><strong>${money(t.ss)}</strong></article>
 <article class="payroll-card"><small>Neto registrado</small><strong>${money(t.net)}</strong></article>
 </div>
 <div class="payroll-layout">
 <section class="payroll-panel"><h2>Añadir nómina o factura</h2><p class="payroll-note">Adjunta el PDF o una imagen y registra los importes que aparecen en el documento. El archivo queda guardado en un espacio privado de tu cuenta.</p>
 <form id="payroll-form" class="payroll-form">
 <div class="payroll-field"><label>Tipo de documento</label><select name="record_type"><option value="payroll">Nómina</option><option value="invoice">Factura profesional</option></select></div>
 <div class="payroll-field"><label>Pagador / empresa</label><input name="payer" list="payroll-payers" placeholder="SAS, Zimmer..." required><datalist id="payroll-payers"><option>SAS</option><option>Ambulancias Andalucía</option><option>SEPE</option><option>Orden Hospitalaria San Juan de Dios</option><option>Zimmer</option></datalist></div>
 <div class="payroll-field"><label>Mes devengado</label><input name="period_month" type="month" value="${year}-${String(new Date().getMonth()+1).padStart(2,"0")}" required></div>
 <div class="payroll-field"><label>Fecha de cobro</label><input name="payment_date" type="date" value="${new Date().toISOString().slice(0,10)}" required></div>
 <div class="payroll-field"><label>Bruto / base (€)</label><input name="gross_amount" type="number" min="0" step=".01" required></div>
 <div class="payroll-field"><label>IRPF retenido (€)</label><input name="irpf_withheld" type="number" min="0" step=".01" required></div>
 <div class="payroll-field"><label>Seguridad Social (€)</label><input name="social_security" type="number" min="0" step=".01" value="0"></div>
 <div class="payroll-field"><label>Neto cobrado (€)</label><input name="net_amount" type="number" min="0" step=".01" required></div>
 <div class="payroll-field full"><label>Documento (PDF, JPG o PNG · máx. 15 MB)</label><input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></div>
 <div class="payroll-field full"><button class="payroll-btn secondary" type="button" id="payroll-ai">✨ Analizar documento con IA y rellenar datos</button><small id="payroll-ai-status" class="payroll-note">Selecciona una nómina o factura; la IA leerá los importes y fechas para completar el formulario.</small></div>
 <div class="payroll-field full"><label>Notas / observaciones detectadas</label><textarea name="notes" rows="2" placeholder="La IA añadirá aquí observaciones..."></textarea></div>
 <div class="payroll-field full"><button class="payroll-btn" type="submit">Guardar documento y datos</button></div>
 </form></section>
 <section class="payroll-panel"><h2>Análisis de retenciones · ${year}</h2><p class="payroll-note">Resumen de lo realmente retenido en los documentos guardados. La previsión fiscal requiere conocer todos los pagadores y circunstancias personales.</p>
 <div class="payroll-analysis">
 <div><small>Pagadores distintos</small><strong>${t.payers}</strong></div>
 <div><small>Aportación a Seguridad Social</small><strong>${money(t.ss)}</strong></div>
 <div><small>Retención media ponderada</small><strong>${t.gross?((t.withheld/t.gross)*100).toFixed(2).replace(".",",")+"%":"—"}</strong></div>
 <div><small>IRPF retenido acumulado</small><strong>${money(t.withheld)}</strong></div>
 <div><small>IRPF anual estimado</small><strong>${money(t.estimatedTax)}</strong></div>
 <div><small><span class="payroll-tip" tabindex="0" data-tooltip="${esc(t.taxBreakdown)}" aria-label="Ver desglose del cálculo de la diferencia teórica">Diferencia teórica</span></small><strong style="color:${t.difference>0?"#ffb36b":"#c4c8d0"}">${money(t.difference)}</strong></div>
 </div>
 <div class="payroll-callout"><b>Los meses sin documentos se consideran 0 €</b>, según tu indicación. El cálculo separa nóminas y facturas, aplica los gastos generales del trabajo y, provisionalmente, el 10% de gastos de difícil justificación de la estimación directa simplificada para la actividad profesional (límite 3.000 €), además de comprobar la reducción por rendimientos del trabajo del artículo 20. No incluye otros gastos, rentas, deducciones ni circunstancias familiares que no estén registradas. La diferencia es orientativa, no una liquidación de Hacienda. Las facturas Zimmer/Vortrom se agrupan como un único pagador.</div>
 <div class="payroll-field" style="margin-top:14px"><label>Documentación fiscal</label><p class="payroll-note">Puedes añadir nóminas y facturas de distintos pagadores; Zimmer se registra como factura con su retención y sin IVA.</p></div>
 </section></div>
 <section class="payroll-panel" style="margin-top:16px"><h2>Historial documental</h2><p class="payroll-note">Tus documentos permanecen privados y separados de los movimientos bancarios y del patrimonio.</p>
 <div class="payroll-list">${records.length?records.slice().sort((a,b)=>String(b.payment_date).localeCompare(String(a.payment_date))).map(r=>{const extra=r.record_type==="invoice"?null:(t.completeYearCoverage&&t.employmentGross>0?t.additionalReserve*Number(r.gross_amount||0)/t.employmentGross:null);return `<article class="payroll-row"><div><strong>${esc(r.payer)} · ${r.record_type==="invoice"?"Factura":"Nómina"}</strong><small>${esc(String(r.period_month).slice(0,7))} · Bruto ${money(r.gross_amount)} · IRPF ${money(r.irpf_withheld)} · ${esc(r.document_name||"Sin archivo")}</small><small style="color:#ffbd75">Reserva adicional orientativa: ${r.record_type==="invoice"?"No aplica":(extra===null?"No aplica":(t.additionalReserve>0?money(extra):"No se estima reserva adicional"))}</small></div><div class="payroll-row-actions"><button data-payroll-open="${r.id}">Ver documento</button><button data-payroll-delete="${r.id}">Eliminar</button></div></article>`;}).join(""):'<div class="payroll-empty">Todavía no hay nóminas ni facturas guardadas.</div>'}</div>
 </section></section>`;
}
async function loadRecords(){
 await connect();
 const r=await client.from("payroll_records").select("*").eq("user_id",user.id).order("payment_date",{ascending:false});
 if(r.error)throw r.error;records=r.data||[];render();
}
function apiHeaders(extra={}){return {apikey:runtimeConfig.supabaseAnonKey,Authorization:"Bearer "+accessToken,...extra};}
async function uploadPrivate(file){
 const safeName=file.name.normalize("NFD").replace(/[^\w.-]+/g,"_").slice(-100),path=user.id+"/"+Date.now()+"-"+crypto.randomUUID()+"-"+safeName;
 const response=await fetch(runtimeConfig.supabaseUrl+"/storage/v1/object/"+BUCKET+"/"+path,{method:"POST",headers:apiHeaders({"Content-Type":file.type,"x-upsert":"false"}),body:file});
 const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||"No se pudo subir el documento.");
 return path;
}
async function analyzeDocument(){
 const form=document.getElementById("payroll-form"),file=form?.elements.document.files?.[0],button=document.getElementById("payroll-ai"),status=document.getElementById("payroll-ai-status");
 if(!file){toast("Selecciona primero la nómina o factura.",true);return;}
 if(file.size>15*1024*1024){toast("El documento supera 15 MB.",true);return;}
 if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type)){toast("Formato no admitido.",true);return;}
 button.disabled=true;button.textContent="Analizando documento…";status.textContent="Subiendo el documento de forma privada y leyendo sus datos…";
 try{
  await connect();
  if(!analyzedPath) analyzedPath=await uploadPrivate(file);
  const response=await fetch("/api/analyze-payroll",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({path:analyzedPath,mime:file.type,fileName:file.name})});
  const payload=await response.json();if(!response.ok)throw new Error(payload.error||"No se pudo analizar.");
  const x=payload.data||{},set=(name,value)=>{if(value!==undefined&&value!==null&&value!=="")form.elements[name].value=value;};
  set("payer",x.payer);set("record_type",x.record_type);set("period_month",x.period_month);set("payment_date",x.payment_date);
  set("gross_amount",x.gross_amount);set("irpf_withheld",x.irpf_withheld);set("social_security",x.social_security);set("net_amount",x.net_amount);
  set("notes",[x.notes,...(x.warnings||[])].filter(Boolean).join(" · "));
  const confidence=Math.round(Number(x.confidence||0)*100);
  status.textContent="Análisis completado · confianza estimada "+confidence+"%. Revisa los campos y las advertencias antes de guardar."+(x.warnings?.length?" "+x.warnings.join(" "):"");
  toast("La IA ha rellenado los datos. Revísalos antes de guardar.");
 }catch(e){status.textContent=e.message||"Error en el análisis.";toast(status.textContent,true);}
 finally{button.disabled=false;button.textContent="✨ Analizar documento con IA y rellenar datos";}
}
function toast(message,error=false){const node=document.createElement("div");node.className="fm-toast"+(error?" critical":"");node.textContent=message;document.body.appendChild(node);setTimeout(()=>node.remove(),4500)}
async function saveRecord(form){
 if(busy)return;busy=true;
 const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Guardando...";
 try{
  const d=new FormData(form),file=d.get("document"),payer=String(d.get("payer")||"").trim(),period=String(d.get("period_month")||"");
  if(!(file instanceof File)||!file.size)throw new Error("Selecciona el documento que quieres guardar.");
  if(file.size>15*1024*1024)throw new Error("El documento supera el límite de 15 MB.");
  if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Formato no admitido. Usa PDF, JPG, PNG o WEBP.");
  const gross=Number(d.get("gross_amount")),irpf=Number(d.get("irpf_withheld")),ss=Number(d.get("social_security")||0),net=Number(d.get("net_amount"));
  if(!payer||!period||![gross,irpf,ss,net].every(Number.isFinite)||gross<=0||irpf<0||irpf>gross||ss<0||net<0)throw new Error("Revisa el pagador y los importes.");
  const path=analyzedPath||await uploadPrivate(file);
  const record={user_id:user.id,payer,record_type:d.get("record_type"),period_month:period+"-01",payment_date:d.get("payment_date"),gross_amount:gross,irpf_withheld:irpf,social_security:ss,net_amount:net,document_path:path,document_name:file.name,notes:String(d.get("notes")||"").trim(),tax_year:Number(period.slice(0,4))};
  const response=await fetch(runtimeConfig.supabaseUrl+"/rest/v1/payroll_records?select=*",{method:"POST",headers:apiHeaders({"Content-Type":"application/json",Prefer:"return=representation"}),body:JSON.stringify(record)});
  const data=await response.json();if(!response.ok)throw new Error(data.message||"No se pudo guardar el registro.");
  records.unshift(data[0]);analyzedPath=null;render();toast("Documento guardado y datos añadidos al análisis."); 
 }catch(e){toast(e.message||"No se pudo guardar el documento.",true);}
 finally{busy=false;}
}
async function openDocument(id){
 const r=records.find(x=>x.id===id);if(!r?.document_path)return;
 try{
  const response=await fetch(runtimeConfig.supabaseUrl+"/storage/v1/object/sign/"+BUCKET+"/"+r.document_path,{method:"POST",headers:apiHeaders({"Content-Type":"application/json"}),body:JSON.stringify({expiresIn:300})});
  const data=await response.json();if(!response.ok)throw new Error(data.message||"No se pudo abrir el documento.");
  const url=runtimeConfig.supabaseUrl+"/storage/v1"+data.signedURL;
  document.getElementById("payroll-doc-modal")?.remove();
  const modal=document.createElement("div");modal.id="payroll-doc-modal";modal.className="payroll-doc-modal";
  const dialog=document.createElement("section");dialog.className="payroll-doc-dialog";dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-label","Visor de documento");
  const toolbar=document.createElement("header");toolbar.className="payroll-doc-toolbar";
  const title=document.createElement("strong");title.textContent=r.document_name||"Documento";
  const close=document.createElement("button");close.type="button";close.className="payroll-doc-close";close.textContent="Cerrar";
  toolbar.append(title,close);
  const fileType=String(r.document_type||"").toLowerCase(),fileName=String(r.document_name||"").toLowerCase();
  const isImage=fileType.startsWith("image/")||[".jpg",".jpeg",".png",".webp"].some(ext=>fileName.endsWith(ext));
  let viewer;
  if(isImage){viewer=document.createElement("img");viewer.className="payroll-doc-frame payroll-doc-image";viewer.alt=r.document_name||"Documento";viewer.src=url;}
  else{viewer=document.createElement("iframe");viewer.className="payroll-doc-frame";viewer.title=r.document_name||"Visor PDF";viewer.src=url;viewer.setAttribute("allow","fullscreen");}
  const dismiss=()=>{modal.remove();document.removeEventListener("keydown",onKey);};
  const onKey=e=>{if(e.key==="Escape")dismiss();};
  close.addEventListener("click",dismiss);modal.addEventListener("click",e=>{if(e.target===modal)dismiss();});
  document.addEventListener("keydown",onKey);dialog.append(toolbar,viewer);modal.append(dialog);document.body.append(modal);close.focus();
 }catch(e){toast(e.message||"No se pudo abrir el documento.",true);}
}
async function deleteRecord(id){
 const r=records.find(x=>x.id===id);if(!r||!confirm("¿Eliminar este documento y sus datos fiscales?"))return;
 const db=await fetch(runtimeConfig.supabaseUrl+"/rest/v1/payroll_records?id=eq."+encodeURIComponent(id)+"&user_id=eq."+encodeURIComponent(user.id),{method:"DELETE",headers:apiHeaders()});
 if(!db.ok){toast("No se pudo eliminar el registro.",true);return;}
 if(r.document_path){const f=await fetch(runtimeConfig.supabaseUrl+"/storage/v1/object/"+BUCKET+"/"+r.document_path,{method:"DELETE",headers:apiHeaders()});if(!f.ok)toast("Registro eliminado, pero no se pudo borrar el archivo.",true);}
 records=records.filter(x=>x.id!==id);render();toast("Documento y registro eliminados.");
}
function attach(){
 style();
 const nav=document.querySelector(".side-nav");if(nav&&!nav.querySelector('[data-view="nominas"]')){const b=document.createElement("button");b.type="button";b.className="nav-link";b.dataset.view="nominas";b.innerHTML='<span data-icon="receipt"></span>Nóminas';const before=nav.querySelector('[data-view="autocreditos"]');nav.insertBefore(b,before);b.addEventListener("click",open);}
 document.addEventListener("click",e=>{
  if(e.target.closest('[data-view="nominas"]')){e.preventDefault();open();}
  const view=e.target.closest("#app-view");
  if(!view)return;
  if(e.target.closest("#payroll-ai")){analyzeDocument();return;}
  const openBtn=e.target.closest("[data-payroll-open]");if(openBtn){openDocument(openBtn.dataset.payrollOpen);return;}
  const del=e.target.closest("[data-payroll-delete]");if(del)deleteRecord(del.dataset.payrollDelete);
  if(e.target.closest("[data-payroll-refresh]"))loadRecords().catch(err=>toast(err.message,true));
 });
 document.addEventListener("change",e=>{if(e.target.matches('#payroll-form [name="document"]'))analyzedPath=null;});
 document.addEventListener("submit",e=>{if(e.target.id==="payroll-form"){e.preventDefault();saveRecord(e.target);}});
}
async function open(){
 const root=document.getElementById("app-view");if(!root)return;
 document.querySelectorAll("[data-view]").forEach(n=>n.classList.toggle("is-active",n.dataset.view==="nominas"));
 root.innerHTML='<section class="payroll-view"><div class="payroll-empty">Cargando nóminas y documentos...</div></section>';
 try{await loadRecords();}catch(e){root.innerHTML='<section class="payroll-view"><div class="payroll-empty">'+esc(e.message||"No se pudo abrir el apartado.")+'</div></section>';}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",attach,{once:true});else attach();
