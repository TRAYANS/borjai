import { loadRuntimeConfig, hasSupabaseConfig } from "./config.js";
import { createSupabaseClient } from "./db/supabaseClient.js";

const BUCKET = "payroll-documents";
const STYLE_ID = "payroll-feature-style";
const money = value => new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(Number(value||0));
const esc = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
let client, user, records = [], busy = false;

async function connect(){
  const config = await loadRuntimeConfig();
  if(!hasSupabaseConfig(config)) throw new Error("No hay conexión con Supabase.");
  client = await createSupabaseClient(config);
  const result = await client.auth.getUser();
  if(result.error || !result.data?.user) throw new Error("La sesión ha caducado. Vuelve a iniciar sesión.");
  user = result.data.user;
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
 .payroll-analysis{display:grid;grid-template-columns:1fr 1fr;gap:10px}.payroll-analysis div{padding:12px;background:#0c1015;border-radius:10px}.payroll-analysis small{display:block;color:#9299a5}.payroll-analysis strong{display:block;margin-top:5px;font-size:17px}
 @media(max-width:850px){.payroll-grid{grid-template-columns:repeat(2,1fr)}.payroll-layout{grid-template-columns:1fr}}
 @media(max-width:560px){.payroll-view{padding:20px 14px 50px}.payroll-grid{grid-template-columns:1fr 1fr}.payroll-form{grid-template-columns:1fr}.payroll-field.full{grid-column:auto}.payroll-head h1{font-size:25px}}
 `;document.head.appendChild(s);
}
function getYear(){return Number(new Date().getFullYear())}
function totals(){
 const year=getYear(),rows=records.filter(r=>Number(r.tax_year)===year);
 return rows.reduce((a,r)=>{a.gross+=Number(r.gross_amount||0);a.withheld+=Number(r.irpf_withheld||0);a.ss+=Number(r.social_security||0);a.net+=Number(r.net_amount||0);return a},{gross:0,withheld:0,ss:0,net:0});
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
 <div class="payroll-field full"><label>Notas</label><textarea name="notes" rows="2" placeholder="Pagas extra, atrasos, particularidades..."></textarea></div>
 <div class="payroll-field full"><button class="payroll-btn" type="submit">Guardar documento y datos</button></div>
 </form></section>
 <section class="payroll-panel"><h2>Análisis de retenciones · ${year}</h2><p class="payroll-note">Resumen de lo realmente retenido en los documentos guardados. La previsión fiscal requiere conocer todos los pagadores y circunstancias personales.</p>
 <div class="payroll-analysis">
 <div><small>Retención media ponderada</small><strong>${t.gross?((t.withheld/t.gross)*100).toFixed(2).replace(".",",")+"%":"—"}</strong></div>
 <div><small>IRPF retenido acumulado</small><strong>${money(t.withheld)}</strong></div>
 <div><small>Meses restantes del año</small><strong>${monthsLeft}</strong></div>
 <div><small>Documentos registrados</small><strong>${records.filter(r=>Number(r.tax_year)===year).length}</strong></div>
 </div>
 <div class="payroll-callout"><b>Importante:</b> no voy a inventar una cuota de IRPF. Para calcular cuánto reservar de verdad, Borjai tendrá que estimar la cuota anual conjunta con todos los pagadores, rendimientos, cotizaciones y circunstancias fiscales. Esta primera pantalla consolida las retenciones reales y conserva los justificantes.</div>
 <div class="payroll-field" style="margin-top:14px"><label>Documentación fiscal</label><p class="payroll-note">Puedes añadir nóminas y facturas de distintos pagadores; Zimmer se registra como factura con su retención y sin IVA.</p></div>
 </section></div>
 <section class="payroll-panel" style="margin-top:16px"><h2>Historial documental</h2><p class="payroll-note">Tus documentos permanecen privados y separados de los movimientos bancarios y del patrimonio.</p>
 <div class="payroll-list">${records.length?records.slice().sort((a,b)=>String(b.payment_date).localeCompare(String(a.payment_date))).map(r=>`<article class="payroll-row"><div><strong>${esc(r.payer)} · ${r.record_type==="invoice"?"Factura":"Nómina"}</strong><small>${esc(String(r.period_month).slice(0,7))} · Bruto ${money(r.gross_amount)} · IRPF ${money(r.irpf_withheld)} · ${esc(r.document_name||"Sin archivo")}</small></div><div class="payroll-row-actions"><button data-payroll-open="${r.id}">Ver documento</button><button data-payroll-delete="${r.id}">Eliminar</button></div></article>`).join(""):'<div class="payroll-empty">Todavía no hay nóminas ni facturas guardadas.</div>'}</div>
 </section></section>`;
}
async function loadRecords(){
 await connect();
 const r=await client.from("payroll_records").select("*").eq("user_id",user.id).order("payment_date",{ascending:false});
 if(r.error)throw r.error;records=r.data||[];render();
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
  const safeName=file.name.normalize("NFD").replace(/[^\w.-]+/g,"_").slice(-100),path=user.id+"/"+Date.now()+"-"+crypto.randomUUID()+"-"+safeName;
  const upload=await client.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false});
  if(upload.error)throw upload.error;
  const record={user_id:user.id,payer,record_type:d.get("record_type"),period_month:period+"-01",payment_date:d.get("payment_date"),gross_amount:gross,irpf_withheld:irpf,social_security:ss,net_amount:net,document_path:path,document_name:file.name,notes:String(d.get("notes")||"").trim(),tax_year:Number(period.slice(0,4))};
  const saved=await client.from("payroll_records").insert(record).select("*").single();
  if(saved.error){await client.storage.from(BUCKET).remove([path]);throw saved.error;}
  records.unshift(saved.data);render();toast("Documento guardado y datos añadidos al análisis."); 
 }catch(e){toast(e.message||"No se pudo guardar el documento.",true);}
 finally{busy=false;}
}
async function openDocument(id){
 const r=records.find(x=>x.id===id);if(!r?.document_path)return;
 const result=await client.storage.from(BUCKET).createSignedUrl(r.document_path,60);
 if(result.error){toast(result.error.message,true);return;}
 window.open(result.data.signedUrl,"_blank","noopener");
}
async function deleteRecord(id){
 const r=records.find(x=>x.id===id);if(!r||!confirm("¿Eliminar este documento y sus datos fiscales?"))return;
 const db=await client.from("payroll_records").delete().eq("id",id).eq("user_id",user.id);
 if(db.error){toast(db.error.message,true);return;}
 if(r.document_path){const f=await client.storage.from(BUCKET).remove([r.document_path]);if(f.error)toast("Registro eliminado, pero no se pudo borrar el archivo: "+f.error.message,true);}
 records=records.filter(x=>x.id!==id);render();toast("Documento y registro eliminados.");
}
function attach(){
 style();
 const nav=document.querySelector(".side-nav");if(nav&&!nav.querySelector('[data-view="nominas"]')){const b=document.createElement("button");b.type="button";b.className="nav-link";b.dataset.view="nominas";b.innerHTML='<span data-icon="receipt"></span>Nóminas';const before=nav.querySelector('[data-view="autocreditos"]');nav.insertBefore(b,before);b.addEventListener("click",open);}
 document.addEventListener("click",e=>{
  if(e.target.closest('[data-view="nominas"]')){e.preventDefault();open();}
  const view=e.target.closest("#app-view");
  if(!view)return;
  const openBtn=e.target.closest("[data-payroll-open]");if(openBtn){openDocument(openBtn.dataset.payrollOpen);return;}
  const del=e.target.closest("[data-payroll-delete]");if(del)deleteRecord(del.dataset.payrollDelete);
  if(e.target.closest("[data-payroll-refresh]"))loadRecords().catch(err=>toast(err.message,true));
 });
 document.addEventListener("submit",e=>{if(e.target.id==="payroll-form"){e.preventDefault();saveRecord(e.target);}});
}
async function open(){
 const root=document.getElementById("app-view");if(!root)return;
 document.querySelectorAll("[data-view]").forEach(n=>n.classList.toggle("is-active",n.dataset.view==="nominas"));
 root.innerHTML='<section class="payroll-view"><div class="payroll-empty">Cargando nóminas y documentos...</div></section>';
 try{await loadRecords();}catch(e){root.innerHTML='<section class="payroll-view"><div class="payroll-empty">'+esc(e.message||"No se pudo abrir el apartado.")+'</div></section>';}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",attach,{once:true});else attach();
