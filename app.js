import { LOCAL_STORAGE_KEY } from "./src/config.js";
import { createFinancialApi } from "./src/api/financialApi.js";
import { CATEGORIES, parseCsv as parseCsvText, parseNumber } from "./src/importer.js";
import * as finance from "./src/finance.js";
import { buildLocalCoachAnswer } from "./src/coach.js";
import { buildFinancialContext } from "./src/financial-context.js";
import { appSignature } from "./src/version.js";
import { isAuthenticated, authenticate, logout } from "./src/access.js";

const KEY = LOCAL_STORAGE_KEY;

function accessScreen() {
  document.body.innerHTML = `
    <main style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090a0d;color:#fff;font-family:system-ui,sans-serif">
      <section style="width:min(420px,90%);padding:32px;border:1px solid #292c33;border-radius:20px;background:#111318;box-shadow:0 20px 60px rgba(0,0,0,.35)">
        <div style="font-size:28px;font-weight:700;margin-bottom:8px">Borja<span style="color:#f32d3a">AI</span></div>
        <p style="color:#9da3ad;margin-bottom:24px">Introduce la clave para acceder.</p>
        <input id="access-key" type="password" placeholder="Clave de acceso"
          style="width:100%;box-sizing:border-box;padding:14px;border-radius:10px;border:1px solid #383c45;background:#090a0d;color:#fff;font-size:16px">
        <button id="access-button"
          style="width:100%;margin-top:12px;padding:14px;border:0;border-radius:10px;background:#f32d3a;color:#fff;font-weight:700;font-size:16px;cursor:pointer">
          Entrar
        </button>
        <p id="access-error" style="color:#f32d3a;min-height:20px;margin-top:12px"></p>
      </section>
    </main>
  `;

  const input = document.getElementById("access-key");
  const button = document.getElementById("access-button");
  const error = document.getElementById("access-error");

  function enter() {
    if (authenticate(input.value)) {
      location.reload();
    } else {
      error.textContent = "Clave incorrecta.";
      input.value = "";
      input.focus();
    }
  }

  button.addEventListener("click", enter);
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter") enter();
  });

  input.focus();
}

if (!isAuthenticated()) {
  accessScreen();
  throw new Error("Acceso requerido.");
}

const ICONS = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  arrows:'<path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/>',
  receipt:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5"/>',
  wallet:'<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2zM4 8h14v5H4M16 14h.01"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20V7M4 14l6-5 6 2 6-7"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="m16 8 5-5"/>',
  sparkles:'<path d="m12 3-1.6 5.4L5 10l5.4 1.6L12 17l1.6-5.4L19 10l-5.4-1.6zM19 16l-.8 2.4L16 19l2.2.6L19 22l.8-2.4L22 19l-2.2-.6z"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.1 2.1-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-3v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-2.1-2.1.1-.1A1.7 1.7 0 0 0 7 15a1.7 1.7 0 0 0-1.5-1H5.3v-3h.2A1.7 1.7 0 0 0 7 10a1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.1-2.1.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.2h3v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.1 2.1-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2v3h-.2a1.7 1.7 0 0 0-1.5 1z"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4"/>',
  trend:'<path d="m4 17 6-6 4 4 6-7M15 8h5v5"/>',
  alert:'<path d="m12 3 10 18H2zM12 9v4M12 17h.01"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  send:'<path d="m21 3-8 18-3-8-7-3zM10 13l4-4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  refresh:'<path d="M20 11a8 8 0 1 0 1 4M20 4v7h-7"/>'
};

let currentView = "inicio";
let stagedImport = null;
let chat = [];
let filter = { search:"", type:"all", year:"all" };
let api = await createFinancialApi({ localKey: KEY, fallbackFactory: seed });
let state = await load();
function ensureAutocredit(){
  let changed=false;
  const purchase=state.transactions.find(t=>String(t.merchant||"").includes("IMEIYO")&&Math.abs(Number(t.amount))===1449);
  const first=state.transactions.find(t=>String(t.merchant||"").includes("AUTOCREDITO IPHONE 18 PRO MAX")&&Math.abs(Number(t.amount))===140);
  if(purchase&&purchase.type!=="loan_issued"){purchase.type="loan_issued";purchase.category="Autocrédito";changed=true;}
  if(first&&first.type!=="loan_repayment"){first.type="loan_repayment";first.category="Autocrédito";changed=true;}
  if(!state.assets.some(a=>a.id==="autocredito-iphone18")){state.assets.push({id:"autocredito-iphone18",name:"Autopréstamo · iPhone 18 Pro Max",ticker:"",group:"Autocréditos",type:"Préstamo personal",value:1449,cost:1449});changed=true;}
  if(first&&(!first.loanId||first.subcategory!=="autocredito-iphone18")){first.loanId="autocredito-iphone18";first.subcategory="autocredito-iphone18";changed=true;}
  if(purchase&&(!purchase.loanId||purchase.subcategory!=="autocredito-iphone18")){purchase.loanId="autocredito-iphone18";purchase.subcategory="autocredito-iphone18";changed=true;}
  const loan=state.assets.find(a=>a.id==="autocredito-iphone18");
  if(loan){const repaid=state.transactions.filter(t=>t.type==="loan_repayment"&&(t.loanId==="autocredito-iphone18"||String(t.merchant||"").includes("AUTOCREDITO IPHONE 18 PRO MAX"))).reduce((sum,t)=>sum+Math.abs(Number(t.amount)||0),0);const expected=Math.max(0,1449-repaid);if(Number(loan.value)!==expected){loan.value=expected;changed=true;}}
  return changed;
}
const autocreditChanged=ensureAutocredit();
if(autocreditChanged){try{state=await api.saveState(state);}catch(e){console.error("No se pudo inicializar el autocrédito",e);}}

function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>'; }
function hydrate(scope) { (scope || document).querySelectorAll("[data-icon]").forEach(function(n){ n.innerHTML = icon(n.dataset.icon); }); }
function uid(prefix) { return prefix + "-" + Math.random().toString(36).slice(2, 10); }
function iso(d) { return d.toISOString().slice(0, 10); }
function nowMonth() { return iso(new Date()).slice(0, 7); }
function sameMonth(offset, day) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()+offset); d.setDate(Math.min(day, new Date(d.getFullYear(),d.getMonth()+1,0).getDate())); return iso(d); }
function previousMonth() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-1); return iso(d).slice(0,7); }
function money(n) { return new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0}).format(n).replace(/\s/g," "); }
function signed(n) { return (n>=0?"+":"-") + money(Math.abs(n)); }
function percent(n) { return new Intl.NumberFormat("es-ES",{style:"percent",maximumFractionDigits:1}).format(n); }
function date(n) { return new Intl.DateTimeFormat("es-ES",{day:"2-digit",month:"short"}).format(new Date(n+"T12:00:00")); }
function clean(n) { return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); }
function safe(n) { return String(n || "").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c];}); }
function need(category) { return ["Vivienda","Alimentacion","Gasolina","Transporte","Salud","Seguros","Formacion"].includes(category); }
function labelMonth(value) { const parts=value.split("-").map(Number); return new Intl.DateTimeFormat("es-ES",{month:"long",year:"numeric"}).format(new Date(parts[0],parts[1]-1,1)); }

function seed() {
  return {
    version:1,
    profile:{name:"Borja",risk:"Moderado",emergency:3,contribution:300,liveCoach:false},
    accounts:[],
    assets:[],
    debts:[],
    transactions:[],
    goals:[],
    imports:[],
    snapshots:[]
  };
}
async function load(){ return api.load(); }
function save(){
  api.saveState(state).then(function(next){ state = next; publishState(); renderVersion(); }).catch(function(e){
    toast(e.message || "No se pudo guardar.", true);
    api.load().then(function(next){ state = next; render(); }).catch(function(){ render(); });
  });
}
async function resetState(){
  try{
    state = await api.reset();
    chat = [];
    close();
    render();
    toast("Datos financieros restablecidos.");
  }catch(e){toast(e.message||"No se pudo restablecer.",true);}
}

function account(id){ return finance.account(state,id); }
function accountName(id){ return account(id) ? account(id).name : "Sin cuenta"; }
function group(name){ return finance.group(state,name); }
function liquid(){ return finance.liquid(state); }
function debt(){ return finance.debt(state); }
function wealth(){ return finance.wealth(state); }
function monthItems(key){ return finance.monthItems(state,key); }
function metrics(key){ return finance.metrics(state,key); }
function allocations(){ return finance.allocations(state); }
function health(){ return finance.health(state,nowMonth(),{money:money,percent:percent}); }
function recommendation(){ return finance.recommendation(state,nowMonth(),{money:money,percent:percent}); }
function expenseCategories(){
  const map={}; monthItems(nowMonth()).filter(function(t){return t.type==="expense" || t.type==="fee";}).forEach(function(t){map[t.category]=(map[t.category]||0)+Math.abs(t.amount);});
  return Object.keys(map).map(function(k){return {name:k,value:map[k]};}).sort(function(a,b){return b.value-a.value;});
}
function alertList(){
  const m=metrics(nowMonth()), h=health(), category=expenseCategories(), out=[];
  const discretionary=category.filter(function(c){return !need(c.name);}).reduce(function(s,c){return s+c.value;},0);
  const netWorth = wealth();
  const cryptoRatio = netWorth ? group("Criptomonedas")/netWorth : 0;
  if(m.rate<.15) out.push({level:"warn",title:"Tasa de ahorro baja",text:"Estas ahorrando "+percent(m.rate)+" este mes; el objetivo es al menos 15%."});
  if(discretionary>m.expense*.28) out.push({level:"warn",title:"Gasto discrecional elevado",text:money(discretionary)+" corresponde a ocio, compras, viajes y restaurantes."});
  if(h.liquid<h.target) out.push({level:"danger",title:"Reserva incompleta",text:"La liquidez no alcanza el objetivo configurado."});
  if(cryptoRatio>.15) out.push({level:"warn",title:"Exposicion a cripto relevante",text:"Criptomonedas representa "+percent(cryptoRatio)+" del patrimonio."});
  return out.length?out:[{level:"good",title:"Situacion estable",text:"No hay alertas relevantes que requieran accion hoy."}];
}
function snapshot(){
  const dateKey=iso(new Date()), monthKey=dateKey.slice(0,7);
  const existing=state.snapshots.find(function(s){return String(s.date||"").slice(0,10)===dateKey || (!s.date&&s.month===monthKey);});
  if(existing){existing.date=dateKey;existing.month=monthKey;existing.value=wealth();existing.source=existing.source||"app";}
  else state.snapshots.push({date:dateKey,month:monthKey,value:wealth(),source:"app"});
  state.snapshots=state.snapshots
    .filter(function(s){return s && (s.date||s.month) && Number.isFinite(Number(s.value));})
    .sort(function(a,b){return String(a.date||a.month).localeCompare(String(b.date||b.month));})
    .slice(-1825);
}
function dot(score){return score>=75?"good":score>=50?"warn":"danger";}
function typeName(t){return {income:"Ingreso",expense:"Gasto",investment_buy:"Inversion",investment_sell:"Venta",investment:"Inversion",transfer:"Transferencia",dividend:"Dividendo",fee:"Comision"}[t]||"Movimiento";}
function badge(t){const cls=t==="income"||t==="dividend"?"badge-income":t==="expense"||t==="fee"?"badge-expense":"badge-investment";return '<span class="badge '+cls+'">'+typeName(t)+'</span>';}
function head(kicker,title,copy,actions){return '<header class="view-head"><div><div class="section-kicker">'+kicker+'</div><h1>'+title+'</h1>'+(copy?'<p>'+copy+'</p>':"")+'</div>'+(actions?'<div class="view-head-actions">'+actions+'</div>':"")+'</header>';}
function ring(score){return '<div class="health-ring" style="--score:'+score+'"><div class="health-ring-content"><small>Salud<br>financiera</small><strong>'+score+'</strong><span>/100</span></div></div>';}
function metric(label,value,note,ico,tone){return '<article class="metric-panel"><div class="metric-panel-top"><span class="metric-label">'+label+'</span><span data-icon="'+ico+'"></span></div><strong class="metric-panel-value">'+value+'</strong><div class="metric-panel-note '+(tone||"")+'">'+note+'</div></article>';}
function coachVisual(className){return '<div class="'+className+'" aria-hidden="true"><img class="borjai-robot" src="/borjai-coach-v2.webp" alt="" loading="eager"></div>';}
function backendNotice(){
  const status=api.backendStatus();
  if(status.connected) return '<div class="backend-status backend-online"><span data-icon="check"></span><span>Backend conectado · Supabase</span></div>';
  if(status.mode==="local") return '<div class="backend-status backend-online"><span data-icon="info"></span><span>Modo local de desarrollo. Los datos se guardan solo en este navegador.</span></div>';
  return '<div class="backend-status backend-error"><span data-icon="alert"></span><span>Backend no disponible. Los datos de Supabase no se pueden cargar ni guardar ahora.'+(status.error?" "+safe(status.error):"")+'</span></div>';
}
function renderVersion(){
  const el=document.getElementById("app-version");
  if(el) el.textContent=appSignature();
}
function publishState(){
  window.BORJAI_STATE = state;
  window.dispatchEvent(new CustomEvent("borjai:state", { detail: state }));
}
function chart(){
  const snapshots = Array.isArray(state.snapshots) ? state.snapshots : [];

  if (snapshots.length < 2) {
    return '<div class="chart-empty">Aún no hay suficientes datos para mostrar la evolución del patrimonio.</div>';
  }

  const values = snapshots.map(function(s){
    return Number(s.value) || 0;
  });

  const maxValue = Math.max.apply(null, values);
  const minValue = Math.min.apply(null, values);
  const range = Math.max(maxValue - minValue, 1);

  const max = maxValue + range * 0.04;
  const min = Math.max(0, minValue - range * 0.04);

  const W=700,H=230,L=35,R=10,T=15,B=33;

  const p = values.map(function(v,i){
    return {
      x:L + (i*(W-L-R)/(values.length-1)),
      y:T + ((max-v)/(max-min))*(H-T-B)
    };
  });

  const line = p.map(function(a,i){
    return (i ? "L" : "M") + a.x + "," + a.y;
  }).join("");

  const area = line + " L" + p[p.length-1].x + "," + (H-B) + " L" + p[0].x + "," + (H-B) + " Z";

  const grid=[0,.33,.66,1].map(function(n){
    const y=T+(H-T-B)*n;
    return '<line class="grid" x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'"/><text x="0" y="'+(y+4)+'">'+money(max-(max-min)*n)+'</text>';
  }).join("");

  const labels=[0,Math.floor((p.length-1)/2),p.length-1].map(function(i){
    return '<text x="'+p[i].x+'" y="'+(H-7)+'" text-anchor="middle">'+
      new Intl.DateTimeFormat("es-ES",{month:"short"}).format(
        new Date(snapshots[i].month+"-01T12:00:00")
      ).replace(".","")+
      '</text>';
  }).join("");

  return '<svg class="line-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Evolucion del patrimonio">'+
    '<defs><linearGradient id="wealth-area" x1="0" x2="0" y1="0" y2="1">'+
    '<stop stop-color="#f32d3a" stop-opacity=".32"/>'+
    '<stop offset="1" stop-color="#f32d3a" stop-opacity="0"/>'+
    '</linearGradient></defs>'+
    grid+
    '<path class="area" d="'+area+'"/>'+
    '<path class="line" d="'+line+'"/>'+
    '<circle class="dot" cx="'+p[p.length-1].x+'" cy="'+p[p.length-1].y+'" r="4.8"/>'+
    labels+
    '</svg>';
}
function miniChart(){
  const snapshots = Array.isArray(state.snapshots) ? state.snapshots : [];
  const values = snapshots.slice(-8).map(function(s){
    return Number(s.value) || 0;
  });

  if (values.length < 2) {
    return '<div class="wealth-mini-chart chart-empty-mini"></div>';
  }

  const max = Math.max.apply(null,values);
  const min = Math.min.apply(null,values);
  const range = Math.max(max-min,1);

  const p=values.map(function(v,i){
    return {
      x:i*100/(values.length-1),
      y:56-(v-min)/range*45
    };
  });

  const line=p.map(function(a,i){
    return (i?"L":"M")+a.x+","+a.y;
  }).join("");

  return '<svg class="wealth-mini-chart" viewBox="0 0 100 65" preserveAspectRatio="none">'+
    '<defs><linearGradient id="mini-chart-fill" x1="0" x2="0" y1="0" y2="1">'+
    '<stop stop-color="#f32d3a" stop-opacity=".32"/>'+
    '<stop offset="1" stop-color="#f32d3a" stop-opacity="0"/>'+
    '</linearGradient></defs>'+
    '<path class="chart-area" d="'+line+' L100,64 L0,64 Z"/>'+
    '<path class="chart-line" d="'+line+'"/>'+
    '</svg>';
}
function table(list,actions){
  if(!list.length) return '<div class="table-empty"><span data-icon="receipt"></span><p>No hay movimientos con este filtro.</p></div>';
  return '<div class="table-shell"><table class="data-table'+(actions?" has-actions":"")+'"><thead><tr><th>Fecha</th><th>Concepto</th><th>Tipo</th><th>Categoria</th><th>Cuenta</th><th class="align-right">Importe</th>'+(actions?"<th></th>":"")+'</tr></thead><tbody>'+list.map(function(t){
    return '<tr><td>'+date(t.date)+'</td><td><strong>'+safe(t.merchant)+'</strong></td><td>'+badge(t.type)+'</td><td>'+safe(t.category)+'</td><td>'+accountName(t.accountId)+'</td><td class="align-right '+(t.amount>=0?"amount-positive":"amount-negative")+'">'+signed(t.amount)+'</td>'+(actions?'<td class="align-right"><button class="row-action" data-action="edit-movement" data-id="'+t.id+'" aria-label="Editar"><span data-icon="settings"></span></button><button class="row-action" data-action="delete" data-id="'+t.id+'" aria-label="Eliminar"><span data-icon="trash"></span></button></td>':"")+'</tr>';
  }).join("")+'</tbody></table></div>';
}
function insight(m,h){
  const top=expenseCategories()[0], alerts=alertList().slice(0,2);
  return '<article class="insight-card"><div class="section-kicker">Lectura de este mes</div><h3>'+ (m.savings>=0?"Estas generando ahorro":"Hay que proteger el flujo mensual") +'</h3><p>'+ (top?"La mayor partida es "+top.name+" con "+money(top.value)+".":"Anade movimientos para encontrar patrones.") +'</p><ul class="insight-list"><li><i class="status-dot '+(h.liquid>=h.target?"":"warn")+'"></i>Liquidez: '+money(h.liquid)+'</li><li><i class="status-dot"></i>Salud financiera: '+h.score+"/100</li></ul></article><article class=\"insight-card\"><div class=\"section-kicker\">Alertas relevantes</div><h3>"+alerts[0].title+'</h3><ul class="insight-list">'+alerts.map(function(a){return '<li><i class="status-dot '+(a.level==="good"?"":a.level)+'"></i>'+a.text+'</li>';}).join("")+'</ul><button class="text-button" data-action="alerts">Ver analisis</button></article>';
}
function dashboard(){
  const m=metrics(nowMonth()), old=metrics(previousMonth()), h=health(), r=recommendation(), w=wealth(), allocation=allocations(), total=allocation.reduce(function(s,a){return s+a.value;},0);
  let acc=0, vars=total?allocation.map(function(a,i){acc+=a.value;return "--c"+(i+1)+":"+a.color+";--p"+(i+1)+":"+(acc/total*100).toFixed(2)+"%;";}).join(""):"";
  const rows=total?allocation.map(function(a){return '<div class="allocation-row"><i style="--color:'+a.color+'"></i><span>'+a.name+'</span><strong>'+money(a.value)+' <span class="panel-note">'+percent(a.value/total)+'</span></strong></div>';}).join(""):'<div class="table-empty">Aun no hay patrimonio registrado.</div>';
  const quick=[["Donde invierto este mes?","inversion","trend"],["Como va mi patrimonio?","patrimonio","chart"],["Que gastos puedo recortar?","gastos","receipt"],["Riesgos detectados","riesgos","alert"]].map(function(q){return '<button class="quick-chip" data-action="ask" data-q="'+q[1]+'"><span data-icon="'+q[2]+'"></span>'+q[0]+'</button>';}).join("");
  return '<section class="view">'+head("Panel de control","Tu dinero, con contexto","Asi estas en "+labelMonth(nowMonth()),'<button class="btn" data-action="movement"><span data-icon="plus"></span>Registrar movimiento</button><button class="btn btn-primary" data-view="importar"><span data-icon="upload"></span>Anadir informacion</button>')+backendNotice()+
    '<div class="dashboard-grid"><div class="hero-metrics"><section class="wealth-panel"><div class="metric-label">Patrimonio neto</div><div class="wealth-value">'+money(w)+'</div><div class="metric-delta '+(m.savings<0?"is-down":"")+'"><strong>'+signed(m.savings)+" ("+monthlySavingsRate+')</strong><span>ahorro neto este mes</span></div><p class="metric-subline"><b>'+money(m.income)+'</b> de ingresos y <b>'+money(m.expense)+'</b> de gastos. <b>'+money(m.invested)+'</b> aportados a cartera.</p>'+miniChart()import { LOCAL_STORAGE_KEY } from "./src/config.js";
import { createFinancialApi } from "./src/api/financialApi.js";
import { CATEGORIES, parseCsv as parseCsvText, parseNumber } from "./src/importer.js";
import * as finance from "./src/finance.js";
import { buildLocalCoachAnswer } from "./src/coach.js";
import { buildFinancialContext } from "./src/financial-context.js";
import { appSignature } from "./src/version.js";
import { isAuthenticated, authenticate, logout } from "./src/access.js";

const KEY = LOCAL_STORAGE_KEY;

function accessScreen() {
  document.body.innerHTML = `
    <main style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090a0d;color:#fff;font-family:system-ui,sans-serif">
      <section style="width:min(420px,90%);padding:32px;border:1px solid #292c33;border-radius:20px;background:#111318;box-shadow:0 20px 60px rgba(0,0,0,.35)">
        <div style="font-size:28px;font-weight:700;margin-bottom:8px">Borja<span style="color:#f32d3a">AI</span></div>
        <p style="color:#9da3ad;margin-bottom:24px">Introduce la clave para acceder.</p>
        <input id="access-key" type="password" placeholder="Clave de acceso"
          style="width:100%;box-sizing:border-box;padding:14px;border-radius:10px;border:1px solid #383c45;background:#090a0d;color:#fff;font-size:16px">
        <button id="access-button"
          style="width:100%;margin-top:12px;padding:14px;border:0;border-radius:10px;background:#f32d3a;color:#fff;font-weight:700;font-size:16px;cursor:pointer">
          Entrar
        </button>
        <p id="access-error" style="color:#f32d3a;min-height:20px;margin-top:12px"></p>
      </section>
    </main>
  `;

  const input = document.getElementById("access-key");
  const button = document.getElementById("access-button");
  const error = document.getElementById("access-error");

  function enter() {
    if (authenticate(input.value)) {
      location.reload();
    } else {
      error.textContent = "Clave incorrecta.";
      input.value = "";
      input.focus();
    }
  }

  button.addEventListener("click", enter);
  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter") enter();
  });

  input.focus();
}

if (!isAuthenticated()) {
  accessScreen();
  throw new Error("Acceso requerido.");
}

const ICONS = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  arrows:'<path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/>',
  receipt:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5"/>',
  wallet:'<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2zM4 8h14v5H4M16 14h.01"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20V7M4 14l6-5 6 2 6-7"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="m16 8 5-5"/>',
  sparkles:'<path d="m12 3-1.6 5.4L5 10l5.4 1.6L12 17l1.6-5.4L19 10l-5.4-1.6zM19 16l-.8 2.4L16 19l2.2.6L19 22l.8-2.4L22 19l-2.2-.6z"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.1 2.1-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-3v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-2.1-2.1.1-.1A1.7 1.7 0 0 0 7 15a1.7 1.7 0 0 0-1.5-1H5.3v-3h.2A1.7 1.7 0 0 0 7 10a1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.1-2.1.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.2h3v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.1 2.1-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2v3h-.2a1.7 1.7 0 0 0-1.5 1z"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4"/>',
  trend:'<path d="m4 17 6-6 4 4 6-7M15 8h5v5"/>',
  alert:'<path d="m12 3 10 18H2zM12 9v4M12 17h.01"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  send:'<path d="m21 3-8 18-3-8-7-3zM10 13l4-4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  refresh:'<path d="M20 11a8 8 0 1 0 1 4M20 4v7h-7"/>'
};

let currentView = "inicio";
let stagedImport = null;
let chat = [];
let filter = { search:"", type:"all", year:"all" };
let api = await createFinancialApi({ localKey: KEY, fallbackFactory: seed });
let state = await load();
function ensureAutocredit(){
  let changed=false;
  const purchase=state.transactions.find(t=>String(t.merchant||"").includes("IMEIYO")&&Math.abs(Number(t.amount))===1449);
  const first=state.transactions.find(t=>String(t.merchant||"").includes("AUTOCREDITO IPHONE 18 PRO MAX")&&Math.abs(Number(t.amount))===140);
  if(purchase&&purchase.type!=="loan_issued"){purchase.type="loan_issued";purchase.category="Autocrédito";changed=true;}
  if(first&&first.type!=="loan_repayment"){first.type="loan_repayment";first.category="Autocrédito";changed=true;}
  if(!state.assets.some(a=>a.id==="autocredito-iphone18")){state.assets.push({id:"autocredito-iphone18",name:"Autopréstamo · iPhone 18 Pro Max",ticker:"",group:"Autocréditos",type:"Préstamo personal",value:1449,cost:1449});changed=true;}
  if(first&&(!first.loanId||first.subcategory!=="autocredito-iphone18")){first.loanId="autocredito-iphone18";first.subcategory="autocredito-iphone18";changed=true;}
  if(purchase&&(!purchase.loanId||purchase.subcategory!=="autocredito-iphone18")){purchase.loanId="autocredito-iphone18";purchase.subcategory="autocredito-iphone18";changed=true;}
  const loan=state.assets.find(a=>a.id==="autocredito-iphone18");
  if(loan){const repaid=state.transactions.filter(t=>t.type==="loan_repayment"&&(t.loanId==="autocredito-iphone18"||String(t.merchant||"").includes("AUTOCREDITO IPHONE 18 PRO MAX"))).reduce((sum,t)=>sum+Math.abs(Number(t.amount)||0),0);const expected=Math.max(0,1449-repaid);if(Number(loan.value)!==expected){loan.value=expected;changed=true;}}
  return changed;
}
const autocreditChanged=ensureAutocredit();
if(autocreditChanged){try{state=await api.saveState(state);}catch(e){console.error("No se pudo inicializar el autocrédito",e);}}

function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>'; }
function hydrate(scope) { (scope || document).querySelectorAll("[data-icon]").forEach(function(n){ n.innerHTML = icon(n.dataset.icon); }); }
function uid(prefix) { return prefix + "-" + Math.random().toString(36).slice(2, 10); }
function iso(d) { return d.toISOString().slice(0, 10); }
function nowMonth() { return iso(new Date()).slice(0, 7); }
function sameMonth(offset, day) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()+offset); d.setDate(Math.min(day, new Date(d.getFullYear(),d.getMonth()+1,0).getDate())); return iso(d); }
function previousMonth() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-1); return iso(d).slice(0,7); }
function money(n) { return new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0}).format(n).replace(/\s/g," "); }
function signed(n) { return (n>=0?"+":"-") + money(Math.abs(n)); }
function percent(n) { return new Intl.NumberFormat("es-ES",{style:"percent",maximumFractionDigits:1}).format(n); }
function date(n) { return new Intl.DateTimeFormat("es-ES",{day:"2-digit",month:"short"}).format(new Date(n+"T12:00:00")); }
function clean(n) { return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); }
function safe(n) { return String(n || "").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c];}); }
function need(category) { return ["Vivienda","Alimentacion","Gasolina","Transporte","Salud","Seguros","Formacion"].includes(category); }
function labelMonth(value) { const parts=value.split("-").map(Number); return new Intl.DateTimeFormat("es-ES",{month:"long",year:"numeric"}).format(new Date(parts[0],parts[1]-1,1)); }

function seed() {
  return {
    version:1,
    profile:{name:"Borja",risk:"Moderado",emergency:3,contribution:300,liveCoach:false},
    accounts:[],
    assets:[],
    debts:[],
    transactions:[],
    goals:[],
    imports:[],
    snapshots:[]
  };
}
async function load(){ return api.load(); }
function save(){
  api.saveState(state).then(function(next){ state = next; publishState(); renderVersion(); }).catch(function(e){
    toast(e.message || "No se pudo guardar.", true);
    api.load().then(function(next){ state = next; render(); }).catch(function(){ render(); });
  });
}
async function resetState(){
  try{
    state = await api.reset();
    chat = [];
    close();
    render();
    toast("Datos financieros restablecidos.");
  }catch(e){toast(e.message||"No se pudo restablecer.",true);}
}

function account(id){ return finance.account(state,id); }
function accountName(id){ return account(id) ? account(id).name : "Sin cuenta"; }
function group(name){ return finance.group(state,name); }
function liquid(){ return finance.liquid(state); }
function debt(){ return finance.debt(state); }
function wealth(){ return finance.wealth(state); }
function monthItems(key){ return finance.monthItems(state,key); }
function metrics(key){ return finance.metrics(state,key); }
function allocations(){ return finance.allocations(state); }
function health(){ return finance.health(state,nowMonth(),{money:money,percent:percent}); }
function recommendation(){ return finance.recommendation(state,nowMonth(),{money:money,percent:percent}); }
function expenseCategories(){
  const map={}; monthItems(nowMonth()).filter(function(t){return t.type==="expense" || t.type==="fee";}).forEach(function(t){map[t.category]=(map[t.category]||0)+Math.abs(t.amount);});
  return Object.keys(map).map(function(k){return {name:k,value:map[k]};}).sort(function(a,b){return b.value-a.value;});
}
function alertList(){
  const m=metrics(nowMonth()), h=health(), category=expenseCategories(), out=[];
  const discretionary=category.filter(function(c){return !need(c.name);}).reduce(function(s,c){return s+c.value;},0);
  const netWorth = wealth();
  const cryptoRatio = netWorth ? group("Criptomonedas")/netWorth : 0;
  if(m.rate<.15) out.push({level:"warn",title:"Tasa de ahorro baja",text:"Estas ahorrando "+percent(m.rate)+" este mes; el objetivo es al menos 15%."});
  if(discretionary>m.expense*.28) out.push({level:"warn",title:"Gasto discrecional elevado",text:money(discretionary)+" corresponde a ocio, compras, viajes y restaurantes."});
  if(h.liquid<h.target) out.push({level:"danger",title:"Reserva incompleta",text:"La liquidez no alcanza el objetivo configurado."});
  if(cryptoRatio>.15) out.push({level:"warn",title:"Exposicion a cripto relevante",text:"Criptomonedas representa "+percent(cryptoRatio)+" del patrimonio."});
  return out.length?out:[{level:"good",title:"Situacion estable",text:"No hay alertas relevantes que requieran accion hoy."}];
}
function snapshot(){
  const dateKey=iso(new Date()), monthKey=dateKey.slice(0,7);
  const existing=state.snapshots.find(function(s){return String(s.date||"").slice(0,10)===dateKey || (!s.date&&s.month===monthKey);});
  if(existing){existing.date=dateKey;existing.month=monthKey;existing.value=wealth();existing.source=existing.source||"app";}
  else state.snapshots.push({date:dateKey,month:monthKey,value:wealth(),source:"app"});
  state.snapshots=state.snapshots
    .filter(function(s){return s && (s.date||s.month) && Number.isFinite(Number(s.value));})
    .sort(function(a,b){return String(a.date||a.month).localeCompare(String(b.date||b.month));})
    .slice(-1825);
}
function dot(score){return score>=75?"good":score>=50?"warn":"danger";}
function typeName(t){return {income:"Ingreso",expense:"Gasto",investment_buy:"Inversion",investment_sell:"Venta",investment:"Inversion",transfer:"Transferencia",dividend:"Dividendo",fee:"Comision"}[t]||"Movimiento";}
function badge(t){const cls=t==="income"||t==="dividend"?"badge-income":t==="expense"||t==="fee"?"badge-expense":"badge-investment";return '<span class="badge '+cls+'">'+typeName(t)+'</span>';}
function head(kicker,title,copy,actions){return '<header class="view-head"><div><div class="section-kicker">'+kicker+'</div><h1>'+title+'</h1>'+(copy?'<p>'+copy+'</p>':"")+'</div>'+(actions?'<div class="view-head-actions">'+actions+'</div>':"")+'</header>';}
function ring(score){return '<div class="health-ring" style="--score:'+score+'"><div class="health-ring-content"><small>Salud<br>financiera</small><strong>'+score+'</strong><span>/100</span></div></div>';}
function metric(label,value,note,ico,tone){return '<article class="metric-panel"><div class="metric-panel-top"><span class="metric-label">'+label+'</span><span data-icon="'+ico+'"></span></div><strong class="metric-panel-value">'+value+'</strong><div class="metric-panel-note '+(tone||"")+'">'+note+'</div></article>';}
function coachVisual(className){return '<div class="'+className+'" aria-hidden="true"><img class="borjai-robot" src="/borjai-coach-v2.webp" alt="" loading="eager"></div>';}
function backendNotice(){
  const status=api.backendStatus();
  if(status.connected) return '<div class="backend-status backend-online"><span data-icon="check"></span><span>Backend conectado · Supabase</span></div>';
  if(status.mode==="local") return '<div class="backend-status backend-online"><span data-icon="info"></span><span>Modo local de desarrollo. Los datos se guardan solo en este navegador.</span></div>';
  return '<div class="backend-status backend-error"><span data-icon="alert"></span><span>Backend no disponible. Los datos de Supabase no se pueden cargar ni guardar ahora.'+(status.error?" "+safe(status.error):"")+'</span></div>';
}
function renderVersion(){
  const el=document.getElementById("app-version");
  if(el) el.textContent=appSignature();
}
function publishState(){
  window.BORJAI_STATE = state;
  window.dispatchEvent(new CustomEvent("borjai:state", { detail: state }));
}
function chart(){
  const snapshots = Array.isArray(state.snapshots) ? state.snapshots : [];

  if (snapshots.length < 2) {
    return '<div class="chart-empty">Aún no hay suficientes datos para mostrar la evolución del patrimonio.</div>';
  }

  const values = snapshots.map(function(s){
    return Number(s.value) || 0;
  });

  const maxValue = Math.max.apply(null, values);
  const minValue = Math.min.apply(null, values);
  const range = Math.max(maxValue - minValue, 1);

  const max = maxValue + range * 0.04;
  const min = Math.max(0, minValue - range * 0.04);

  const W=700,H=230,L=35,R=10,T=15,B=33;

  const p = values.map(function(v,i){
    return {
      x:L + (i*(W-L-R)/(values.length-1)),
      y:T + ((max-v)/(max-min))*(H-T-B)
    };
  });

  const line = p.map(function(a,i){
    return (i ? "L" : "M") + a.x + "," + a.y;
  }).join("");

  const area = line + " L" + p[p.length-1].x + "," + (H-B) + " L" + p[0].x + "," + (H-B) + " Z";

  const grid=[0,.33,.66,1].map(function(n){
    const y=T+(H-T-B)*n;
    return '<line class="grid" x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'"/><text x="0" y="'+(y+4)+'">'+money(max-(max-min)*n)+'</text>';
  }).join("");

  const labels=[0,Math.floor((p.length-1)/2),p.length-1].map(function(i){
    return '<text x="'+p[i].x+'" y="'+(H-7)+'" text-anchor="middle">'+
      new Intl.DateTimeFormat("es-ES",{month:"short"}).format(
        new Date(snapshots[i].month+"-01T12:00:00")
      ).replace(".","")+
      '</text>';
  }).join("");

  return '<svg class="line-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Evolucion del patrimonio">'+
    '<defs><linearGradient id="wealth-area" x1="0" x2="0" y1="0" y2="1">'+
    '<stop stop-color="#f32d3a" stop-opacity=".32"/>'+
    '<stop offset="1" stop-color="#f32d3a" stop-opacity="0"/>'+
    '</linearGradient></defs>'+
    grid+
    '<path class="area" d="'+area+'"/>'+
    '<path class="line" d="'+line+'"/>'+
    '<circle class="dot" cx="'+p[p.length-1].x+'" cy="'+p[p.length-1].y+'" r="4.8"/>'+
    labels+
    '</svg>';
}
function miniChart(){
  const snapshots = Array.isArray(state.snapshots) ? state.snapshots : [];
  const values = snapshots.slice(-8).map(function(s){
    return Number(s.value) || 0;
  });

  if (values.length < 2) {
    return '<div class="wealth-mini-chart chart-empty-mini"></div>';
  }

  const max = Math.max.apply(null,values);
  const min = Math.min.apply(null,values);
  const range = Math.max(max-min,1);

  const p=values.map(function(v,i){
    return {
      x:i*100/(values.length-1),
      y:56-(v-min)/range*45
    };
  });

  const line=p.map(function(a,i){
    return (i?"L":"M")+a.x+","+a.y;
  }).join("");

  return '<svg class="wealth-mini-chart" viewBox="0 0 100 65" preserveAspectRatio="none">'+
    '<defs><linearGradient id="mini-chart-fill" x1="0" x2="0" y1="0" y2="1">'+
    '<stop stop-color="#f32d3a" stop-opacity=".32"/>'+
    '<stop offset="1" stop-color="#f32d3a" stop-opacity="0"/>'+
    '</linearGradient></defs>'+
    '<path class="chart-area" d="'+line+' L100,64 L0,64 Z"/>'+
    '<path class="chart-line" d="'+line+'"/>'+
    '</svg>';
}
function table(list,actions){
  if(!list.length) return '<div class="table-empty"><span data-icon="receipt"></span><p>No hay movimientos con este filtro.</p></div>';
  return '<div class="table-shell"><table class="data-table'+(actions?" has-actions":"")+'"><thead><tr><th>Fecha</th><th>Concepto</th><th>Tipo</th><th>Categoria</th><th>Cuenta</th><th class="align-right">Importe</th>'+(actions?"<th></th>":"")+'</tr></thead><tbody>'+list.map(function(t){
    return '<tr><td>'+date(t.date)+'</td><td><strong>'+safe(t.merchant)+'</strong></td><td>'+badge(t.type)+'</td><td>'+safe(t.category)+'</td><td>'+accountName(t.accountId)+'</td><td class="align-right '+(t.amount>=0?"amount-positive":"amount-negative")+'">'+signed(t.amount)+'</td>'+(actions?'<td class="align-right"><button class="row-action" data-action="edit-movement" data-id="'+t.id+'" aria-label="Editar"><span data-icon="settings"></span></button><button class="row-action" data-action="delete" data-id="'+t.id+'" aria-label="Eliminar"><span data-icon="trash"></span></button></td>':"")+'</tr>';
  }).join("")+'</tbody></table></div>';
}
function insight(m,h){
  const top=expenseCategories()[0], alerts=alertList().slice(0,2);
  return '<article class="insight-card"><div class="section-kicker">Lectura de este mes</div><h3>'+ (m.savings>=0?"Estas generando ahorro":"Hay que proteger el flujo mensual") +'</h3><p>'+ (top?"La mayor partida es "+top.name+" con "+money(top.value)+".":"Anade movimientos para encontrar patrones.") +'</p><ul class="insight-list"><li><i class="status-dot '+(h.liquid>=h.target?"":"warn")+'"></i>Liquidez: '+money(h.liquid)+'</li><li><i class="status-dot"></i>Salud financiera: '+h.score+"/100</li></ul></article><article class=\"insight-card\"><div class=\"section-kicker\">Alertas relevantes</div><h3>"+alerts[0].title+'</h3><ul class="insight-list">'+alerts.map(function(a){return '<li><i class="status-dot '+(a.level==="good"?"":a.level)+'"></i>'+a.text+'</li>';}).join("")+'</ul><button class="text-button" data-action="alerts">Ver analisis</button></article>';
}
function dashboard(){
  const m=metrics(nowMonth()), old=metrics(previousMonth()), h=health(), r=recommendation(), w=wealth(), allocation=allocations(), total=allocation.reduce(function(s,a){return s+a.value;},0);
  let acc=0, vars=total?allocation.map(function(a,i){acc+=a.value;return "--c"+(i+1)+":"+a.color+";--p"+(i+1)+":"+(acc/total*100).toFixed(2)+"%;";}).join(""):"";
  const rows=total?allocation.map(function(a){return '<div class="allocation-row"><i style="--color:'+a.color+'"></i><span>'+a.name+'</span><strong>'+money(a.value)+' <span class="panel-note">'+percent(a.value/total)+'</span></strong></div>';}).join(""):'<div class="table-empty">Aun no hay patrimonio registrado.</div>';
  const quick=[["Donde invierto este mes?","inversion","trend"],["Como va mi patrimonio?","patrimonio","chart"],["Que gastos puedo recortar?","gastos","receipt"],["Riesgos detectados","riesgos","alert"]].map(function(q){return '<button class="quick-chip" data-action="ask" data-q="'+q[1]+'"><span data-icon="'+q[2]+'"></span>'+q[0]+'</button>';}).join("");
  const monthlySavingsRate = m.income ? percent(m.rate) : "sin ingresos";
  return '<section class="view">'+head("Panel de control","Tu dinero, con contexto","Asi estas en "+labelMonth(nowMonth()),'<button class="btn" data-action="movement"><span data-icon="plus"></span>Registrar movimiento</button><button class="btn btn-primary" data-view="importar"><span data-icon="upload"></span>Anadir informacion</button>')+backendNotice()+
    '<div class="dashboard-grid"><div class="hero-metrics"><section class="wealth-panel"><div class="metric-label">Patrimonio neto</div><div class="wealth-value">'+money(w)+'</div><div class="metric-delta '+(change<0?"is-down":"")+'"><strong>'+signed(change)+" ("+changeRate+')</strong><span>este mes</span></div><p class="metric-subline"><b>'+money(m.savings)+'</b> de ahorro, <b>'+money(m.invested)+'</b> aportados a cartera.</p>'+miniChart()+'</section><section class="health-panel">'+ring(h.score)+'<p class="health-caption">'+(h.score>=75?"Base financiera solida":"Hay palancas claras de mejora")+'</p></section></div>'+
    '<div class="dashboard-two"><section class="chart-panel"><div class="panel-head"><div><h2 class="panel-title">Evolucion del patrimonio</h2><span class="panel-note">Ultimos 12 meses</span></div><select class="period-select"><option>12 meses</option></select></div>'+chart()+'</section><section class="recommendation-panel"><div class="recommendation-top"><div class="recommendation-icon"><span data-icon="sparkles"></span></div><div><div class="section-kicker">Que haria hoy</div><h2>'+r.title+'</h2></div></div><p>'+r.text+'</p><div class="recommendation-facts"><div class="fact"><span>Propuesta</span><strong>'+r.main+'</strong></div><div class="fact"><span>Margen liquido</span><strong>'+r.detail+'</strong></div></div><div class="disclaimer">Analisis con los datos financieros disponibles. No incluye cotizaciones ni noticias en tiempo real.</div></section></div>'+
    '<section class="distribution-panel"><div class="panel-head"><div><h2 class="panel-title">Distribucion del patrimonio</h2><span class="panel-note">Activos menos deudas</span></div><button class="text-button" data-view="patrimonio">Ver patrimonio</button></div><div class="distribution-content"><div class="donut-wrap"><div class="donut" style="'+vars+'"></div><div class="donut-total"><strong>'+money(w)+'</strong><span>Total</span></div></div><div class="allocation-list">'+rows+'</div></div></section>'+
    '<div class="metric-grid">'+metric("Ingresos",money(m.income),"Este mes","upload","positive")+metric("Gastos",money(m.expense),(m.expense-old.expense>=0?"+":"")+percent((m.expense-old.expense)/(old.expense||1))+" frente al mes anterior","receipt",m.expense>old.expense?"negative":"")+metric("Ahorro",money(m.savings),percent(m.rate)+" de tus ingresos","wallet",m.savings>=0?"positive":"negative")+metric("Inversion",money(m.invested),"No se contabiliza como gasto","chart","")+'</div>'+
    '<section class="panel coach-strip"><div class="coach-strip-copy"><div class="section-kicker">Coach Financiero <span class="badge badge-investment">IA local</span></div><h2>Un resumen que te ayuda a decidir</h2><p>'+r.main+". "+r.text+'</p><div class="coach-actions">'+quick+'</div></div>'+coachVisual("coach-art coach-fallback")+'</section>'+
    '<div class="content-grid"><section class="table-shell"><div class="table-toolbar"><div><h2 class="panel-title">Ultimos movimientos</h2><span class="panel-note">Tu fuente de verdad financiera</span></div><button class="btn btn-small" data-view="movimientos">Ver todos</button></div>'+table(state.transactions.slice().sort(function(a,b){return b.date.localeCompare(a.date);}).slice(0,5),false)+'</section><aside class="side-stack">'+insight(m,h)+'</aside></div></div></section>';
}
function movements(){
  const m=metrics(nowMonth()), years=[...new Set(state.transactions.map(function(t){return String(t.date||"").slice(0,4);}).filter(function(y){return y.length===4 && Number.isFinite(Number(y));} ))].sort().reverse();
  const list=state.transactions.filter(function(t){const year=String(t.date||"").slice(0,4);return (filter.type==="all"||t.type===filter.type) && (filter.year==="all"||year===filter.year) && (!filter.search||clean(t.merchant+" "+t.description+" "+t.category).includes(clean(filter.search)));}).sort(function(a,b){return b.date.localeCompare(a.date);});
  const grouped=filter.year==="all"?years.map(function(y){return {year:y,items:list.filter(function(t){return String(t.date||"").slice(0,4)===y;})};}).filter(function(g){return g.items.length;}):[{year:filter.year,items:list}];
  const groupedTables=grouped.map(function(g){return '<div class="table-toolbar" style="margin-top:18px"><h2 class="panel-title">'+safe(g.year)+'</h2><span class="panel-note">'+g.items.length+' movimientos</span></div>'+table(g.items,true);}).join("");
  return '<section class="view">'+head("Registro financiero","Movimientos","Anade, revisa y clasifica cada entrada. Invertir no se contabiliza como gasto.",'<button class="btn" data-view="importar"><span data-icon="upload"></span>Importar archivo</button><button class="btn btn-primary" data-action="movement"><span data-icon="plus"></span>Nuevo movimiento</button>')+
  '<div class="summary-row"><article class="summary-stat"><span>Ingresos del mes</span><strong>'+money(m.income)+'</strong><small>Dinero que entra</small></article><article class="summary-stat"><span>Gastos del mes</span><strong>'+money(m.expense)+'</strong><small>Consumo y recibos</small></article><article class="summary-stat"><span>Ahorro generado</span><strong>'+money(m.savings)+'</strong><small>'+percent(m.rate)+' de tasa de ahorro</small></article><article class="summary-stat"><span>Aportado a cartera</span><strong>'+money(m.invested)+'</strong><small>Movimiento entre activos</small></article></div>'+
  '<section class="table-shell" style="margin-top:18px"><div class="table-toolbar"><div class="toolbar-filters"><input class="search-field" id="search" placeholder="Buscar concepto" value="'+safe(filter.search)+'"><select class="filter-select" id="type-filter"><option value="all">Todos los tipos</option><option value="income"'+(filter.type==="income"?" selected":"")+'>Ingresos</option><option value="expense"'+(filter.type==="expense"?" selected":"")+'>Gastos</option><option value="investment_buy"'+(filter.type==="investment_buy"?" selected":"")+'>Inversiones</option><option value="transfer"'+(filter.type==="transfer"?" selected":"")+'>Transferencias</option></select><select class="filter-select" id="year-filter"><option value="all"'+(filter.year==="all"?" selected":"")+'>Todos los años</option>'+years.map(function(y){return '<option value="'+y+'"'+(filter.year===y?" selected":"")+'>'+y+'</option>';}).join("")+'</select></div><span class="panel-note">'+list.length+' movimientos</span></div>'+groupedTables+'</section></section>';
}
function bars(items){
  if(!items.length) return '<div class="table-empty">Aun no hay gastos este mes.</div>';
  return '<div class="bar-chart">'+items.map(function(i){return '<div class="bar-row"><span class="bar-row-label">'+i.name+'</span><div class="bar-track"><div class="bar-fill" style="width:'+(i.value/items[0].value*100)+'%"></div></div><strong>'+money(i.value)+'</strong></div>';}).join("")+'</div>';
}
function expenses(){
  const m=metrics(nowMonth()), items=expenseCategories(), necessary=items.filter(function(i){return need(i.name);}).reduce(function(s,i){return s+i.value;},0), discretionary=m.expense-necessary, top=items[0];
  return '<section class="view">'+head("Analisis de consumo","Gastos","Entiende a donde se va tu dinero y que cambios tendrian mas impacto.",'<button class="btn btn-primary" data-action="movement"><span data-icon="plus"></span>Registrar gasto</button>')+
  '<div class="summary-row"><article class="summary-stat"><span>Gastos totales</span><strong>'+money(m.expense)+'</strong><small>'+percent(m.income?m.expense/m.income:0)+' de ingresos</small></article><article class="summary-stat"><span>Necesarios</span><strong>'+money(necessary)+'</strong><small>Vivienda y servicios</small></article><article class="summary-stat"><span>Discrecionales</span><strong>'+money(discretionary)+'</strong><small>Ocio, compras y restaurantes</small></article><article class="summary-stat"><span>Categoria principal</span><strong>'+ (top?top.name:"-") +'</strong><small>'+ (top?money(top.value):"Sin datos") +'</small></article></div>'+
  '<div class="gastos-layout" style="margin-top:18px"><section class="category-card panel"><div class="panel-head"><div><h2 class="panel-title">Gasto por categoria</h2><span class="panel-note">'+labelMonth(nowMonth())+'</span></div></div>'+bars(items)+'</section><aside class="recurring-card panel"><div><div class="section-kicker">Lectura de BorjaAI</div><h2 class="panel-title" style="margin-top:5px">Donde actuaria primero</h2></div><p class="panel-note">'+(top?"La categoria "+top.name+" concentra "+percent(top.value/m.expense)+" del gasto. Un ajuste de 10% liberaria "+money(top.value*.1)+".":"Anade movimientos para generar recomendaciones.")+'</p><div class="recurring-row"><span>Suscripciones</span><strong>'+money((items.find(function(i){return i.name==="Suscripciones";})||{value:0}).value)+'</strong></div><div class="recurring-row"><span>Restaurantes y ocio</span><strong>'+money(items.filter(function(i){return i.name==="Restaurantes"||i.name==="Ocio";}).reduce(function(s,i){return s+i.value;},0))+'</strong></div><button class="btn btn-small" data-action="ask" data-q="gastos">Pedir analisis</button></aside></div>'+
  '<section class="table-shell" style="margin-top:18px"><div class="table-toolbar"><div><h2 class="panel-title">Gastos recientes</h2><span class="panel-note">Clasificacion editable por ti</span></div><button class="btn btn-small" data-view="movimientos">Abrir movimientos</button></div>'+table(monthItems(nowMonth()).filter(function(t){return t.type==="expense";}).sort(function(a,b){return b.date.localeCompare(a.date);}),true)+'</section></section>';
}
function patrimonio(){
  const h=health(), items=allocations(), total=items.reduce(function(s,i){return s+i.value;},0);
  return '<section class="view">'+head("Balance personal","Patrimonio","Activos menos deudas. Cada registro conserva su cuenta o tipo de activo.",'<button class="btn btn-primary" data-action="account"><span data-icon="plus"></span>Anadir cuenta</button>')+
  '<div class="breakdown-grid"><section class="breakdown-panel panel"><div class="section-kicker">Patrimonio neto</div><div class="wealth-value" style="font-size:45px">'+money(wealth())+'</div><p class="metric-subline">Liquidez disponible <b>'+money(h.liquid)+'</b>. Reserva objetivo <b>'+money(h.target)+'</b>.</p><div class="allocation-bars" style="margin-top:23px">'+(total?items.map(function(i){return '<div class="allocation-bar"><span>'+i.name+'</span><div class="bar-track"><div class="bar-fill" style="--allocation-color:'+i.color+';width:'+(i.value/total*100)+'%"></div></div><strong>'+percent(i.value/total)+'</strong></div>';}).join(""):'<div class="table-empty">Anade cuentas, activos o inversiones para construir tu patrimonio.</div>')+'</div></section><section class="breakdown-panel panel"><div class="panel-head"><div><h2 class="panel-title">Cuentas y efectivo</h2><span class="panel-note">Saldo actual registrado · '+state.accounts.length+' registro(s)</span></div><div class="account-delete-actions">'+(state.accounts.some(function(a){return a.kind==="cash";})?'<button class="btn btn-small" data-action="delete-cash-accounts">Eliminar efectivo</button>':'')+(state.accounts.length?'<button class="btn btn-small" data-action="delete-all-accounts">Eliminar todas</button>':'')+'</div></div><div class="account-list">'+(state.accounts.length?state.accounts.map(function(a){const accountName=String(a.name||"").toLowerCase();const isOpenbank=accountName.includes("openbank");const isBbva=accountName.includes("bbva");const isCash=a.kind==="cash"||accountName.includes("hucha");const mark=isCash?"🐷":isOpenbank?'<img class="bank-logo bank-logo-openbank" src="https://eu-images.contentstack.com/v3/assets/blt7dacf616844cf077/bltfac766e28e883e98/679989d5e2fe9f404a6de11b/Openbank-logo.png" alt="Openbank">':isBbva?'<img class="bank-logo bank-logo-bbva" src="https://commons.wikimedia.org/wiki/Special:FilePath/BBVA_logo_2025.svg" alt="BBVA">':safe(String(a.name||"?").slice(0,1));return '<div class="account-row"><div class="account-name"><i class="account-mark '+(isCash?"account-mark-pig":"")+'">'+mark+'</i><span>'+safe(a.name)+'<small class="account-meta">'+(isCash?"Efectivo":a.kind==="broker"?"Broker":"Cuenta bancaria")+'</small></span></div><div style="display:flex;align-items:center;gap:10px"><strong>'+money(a.balance)+'</strong><button class="row-action" data-action="delete-account" data-id="'+safe(a.id)+'" title="Eliminar '+safe(a.name)+'" aria-label="Eliminar '+safe(a.name)+'"><span data-icon="trash"></span></button></div></div>';}).join(""):'<div class="table-empty">Todavia no hay cuentas registradas.</div>')+'</div></section></div>'+
  '<div class="content-grid" style="margin-top:18px"><section class="breakdown-panel panel"><div class="panel-head"><div><h2 class="panel-title">Activos no liquidos</h2><span class="panel-note">Valoracion manual y cartera conectada</span></div><button class="btn btn-small" data-view="inversiones">Ver cartera</button></div><div class="holding-list">'+state.assets.filter(function(a){return a.group!=="Autocréditos";}).map(function(a){const p=Number(a.value||0)-Number(a.cost||0);return '<div class="holding-row"><div class="holding-name"><span>'+safe(a.name)+'<small class="holding-meta">'+a.group+(a.ticker?" · "+a.ticker:"")+'</small></span></div><div><strong>'+money(a.value)+'</strong><span class="holding-profit '+(p<0?"negative":"")+'">'+signed(p)+'</span></div></div>';}).join("")+(state.investments||[]).map(function(a){const value=Number(a.current_value||0),cost=Number(a.cost_basis||0),p=value-cost;return '<div class="holding-row"><div class="holding-name"><span>'+safe(a.name||a.ticker||"Activo")+'<small class="holding-meta">Cartera conectada'+(a.ticker?" · "+safe(a.ticker):"")+'</small></span></div><div><strong>'+money(value)+'</strong><span class="holding-profit '+(p<0?"negative":"")+'">'+signed(p)+'</span></div></div>';}).join("")+'</div></section><aside class="side-stack"><article class="insight-card"><div class="section-kicker">Formula</div><h3>Activos - deudas</h3><p>Actualmente hay '+money(debt())+' de deudas registradas.</p></article><article class="insight-card"><div class="section-kicker">Futuro</div><h3>Vivienda preparada</h3><p>El modelo admite inmuebles e hipotecas sin mezclar valor de vivienda con efectivo.</p></article></aside></div></section>';
}
function investments(){
  const list=state.assets.filter(function(a){return ["Inversiones","Criptomonedas","Oro y Metales"].includes(a.group);}), total=list.reduce(function(s,a){return s+a.value;},0);
  const groups=[{name:"Inversiones",color:"#f32d3a"},{name:"Criptomonedas",color:"#9d5ce5"},{name:"Oro y Metales",color:"#e2b450"}].map(function(g){return {name:g.name,value:group(g.name),color:g.color};}).filter(function(g){return g.value;});
  const netWorth = wealth();
  const investedRatio = netWorth ? total/netWorth : 0;
  const cryptoRatio = netWorth ? group("Criptomonedas")/netWorth : 0;
  return '<section class="view">'+head("Cartera","Inversiones","Concentracion, rentabilidad y aportaciones en un solo sitio.",'<button class="btn btn-primary" data-action="movement" data-invest="true"><span data-icon="plus"></span>Registrar aportacion</button>')+
  '<div class="breakdown-grid"><section class="breakdown-panel panel"><div class="section-kicker">Valor invertido</div><div class="portfolio-head"><div class="portfolio-total"><strong>'+money(total)+'</strong><span>'+percent(investedRatio)+' del patrimonio</span></div><span class="badge badge-investment">'+state.profile.risk+'</span></div><div class="allocation-bars">'+(total?groups.map(function(g){return '<div class="allocation-bar"><span>'+g.name+'</span><div class="bar-track"><div class="bar-fill" style="--allocation-color:'+g.color+';width:'+(g.value/total*100)+'%"></div></div><strong>'+percent(g.value/total)+'</strong></div>';}).join(""):'<div class="table-empty">Todavia no hay inversiones registradas.</div>')+'</div></section><section class="breakdown-panel panel"><div class="section-kicker">Lectura de riesgo</div><h2 class="panel-title" style="margin-top:5px">'+(cryptoRatio>.15?"Cripto ya tiene peso material":"La cartera esta razonablemente repartida")+'</h2><p class="panel-note" style="margin:9px 0 0">'+(cryptoRatio>.15?"Antes de aumentar cripto, priorizaria nuevas aportaciones a la parte diversificada.":"La siguiente aportacion puede reforzar la diversificacion sin comprometer la reserva.")+'</p><button class="btn btn-small" style="margin-top:18px" data-action="ask" data-q="inversion">Analizar cartera</button></section></div>'+
  '<section class="table-shell" style="margin-top:18px"><div class="table-toolbar"><div><h2 class="panel-title">Posiciones</h2><span class="panel-note">Valor actual frente al coste registrado</span></div></div>'+(list.length?'<table class="data-table"><thead><tr><th>Activo</th><th>Tipo</th><th>Valor actual</th><th class="align-right">Rentabilidad</th></tr></thead><tbody>'+list.map(function(a){const p=a.value-a.cost, rate=a.cost?percent(p/a.cost):"Sin coste";return '<tr><td><strong>'+safe(a.name)+'</strong><br><span class="panel-note">'+(a.ticker||"Sin ticker")+'</span></td><td><span class="badge badge-investment">'+a.type+'</span></td><td><strong>'+money(a.value)+'</strong></td><td class="align-right '+(p>=0?"amount-positive":"amount-negative")+'">'+signed(p)+'<br><span class="panel-note">'+rate+'</span></td></tr>';}).join("")+'</tbody></table>':'<div class="table-empty">Anade inversiones para analizar la cartera.</div>')+'</section><p class="disclaimer">Las valoraciones son datos registrados por el usuario. Esta version no consulta mercado en tiempo real ni ofrece garantias.</p></section>';
}
function goals(){
  return '<section class="view">'+head("Plan financiero","Objetivos","Convierte el ahorro en prioridades concretas y medibles.",'<button class="btn btn-primary" data-action="goal"><span data-icon="plus"></span>Crear objetivo</button>')+
  '<div class="goals-grid">'+state.goals.map(function(g){const p=Math.min(g.current/g.target,1);return '<button class="goal-card" data-action="goal" data-id="'+g.id+'"><div class="goal-card-head"><span class="badge badge-investment">'+safe(g.priority)+'</span><span data-icon="target"></span></div><h3>'+safe(g.name)+'</h3><p>Objetivo para '+date(g.date)+'</p><div class="progress-track"><div class="progress-value" style="width:'+(p*100)+'%"></div></div><div class="goal-card-footer"><span>'+money(g.current)+' de '+money(g.target)+'</span><strong>'+Math.round(p*100)+'%</strong></div><p style="margin-top:12px">Faltan '+money(Math.max(0,g.target-g.current))+'</p></button>';}).join("")+'</div><section class="panel insight-card" style="margin-top:18px"><div class="section-kicker">Proyeccion orientativa</div><h3>Con '+money(metrics(nowMonth()).savings)+' de ahorro mensual</h3><p>El simulador de la siguiente fase incorporara aportaciones, fecha, prioridad y escenarios separados de las predicciones.</p></section></section>';
}
function healthView(){
  const h=health(); return '<section class="view">'+head("Diagnostico","Como estas","La puntuacion usa reglas visibles sobre ahorro, liquidez, riesgo y objetivos.")+'<div class="health-layout"><section class="health-summary panel">'+ring(h.score)+'<p class="health-caption">'+(h.score>=80?"La situacion mejora. Vigila gasto discrecional antes de elevar riesgo.":"Hay margen para mejorar la base: ahorro, liquidez y gasto.")+'</p></section><section class="panel" style="padding:18px"><div class="panel-head"><div><h2 class="panel-title">Componentes de la puntuacion</h2><span class="panel-note">Cada punto es explicable</span></div></div><div class="health-list">'+h.parts.map(function(p){return '<div class="health-row"><i class="status-dot '+dot(p.score)+'"></i><span>'+p.label+'</span><strong>'+Math.round(p.score)+'/100</strong><small>'+p.note+'</small></div>';}).join("")+'</div></section></div></section>';
}
function coachContext(){
  const context=buildFinancialContext(state,nowMonth(),{money:money,percent:percent});
  context.recomendacion=recommendation();
  context.alertas=alertList().filter(function(a){return a.level!=="good";}).map(function(a){return a.title;});
  return context;
}
function answer(q){
  return buildLocalCoachAnswer(q,{
    metrics:metrics(nowMonth()),
    health:health(),
    topExpense:expenseCategories()[0],
    recommendation:recommendation(),
    invested:group("Inversiones")+group("Criptomonedas")+group("Oro y Metales"),
    wealth:wealth(),
    goals:state.goals,
    alerts:alertList()
  },{money:money});
}
function coach(){
  const h=health(),r=recommendation(), messages=chat.length?chat:[{role:"assistant",text:"Hola, Borja. He revisado tus registros: patrimonio de "+money(wealth())+", ahorro de "+money(h.metrics.savings)+" y salud "+h.score+"/100. ¿Que quieres analizar?"}];
  const rendered=messages.map(function(m){return '<div class="chat-message '+(m.role==="user"?"user":"")+'">'+(m.role==="assistant"?coachVisual("chat-avatar coach-avatar-fallback"):"")+'<div class="chat-bubble">'+safe(m.text)+'</div></div>';}).join("");
  const quick=["Donde invierto este mes?","Que gastos puedo recortar?","Como va mi patrimonio?","Estoy diversificado?"].map(function(q){return '<button class="quick-chip" data-action="ask" data-q="'+q+'">'+q+'</button>';}).join("");
  return '<section class="view">'+head("Analisis conversacional","Coach Financiero","Respuestas basadas en tus registros. No sustituye asesoramiento financiero profesional.")+'<div class="coach-view"><section class="chat-panel panel"><div class="chat-messages" id="messages">'+rendered+'</div><div class="chat-suggestions">'+quick+'</div><form class="chat-input-row" id="chat-form"><input name="question" placeholder="Pregunta por tu dinero..." autocomplete="off"><button class="btn btn-primary chat-send" aria-label="Enviar"><span data-icon="send"></span></button></form></section><aside class="coach-context panel">'+coachVisual("coach-avatar-large coach-fallback-large")+'<h2>Contexto actual</h2><p>El Coach lee tus datos estructurados; no inventa movimientos.</p><div class="context-fact"><span>Patrimonio</span><strong>'+money(wealth())+'</strong></div><div class="context-fact"><span>Ahorro del mes</span><strong>'+money(h.metrics.savings)+'</strong></div><div class="context-fact"><span>Reserva objetivo</span><strong>'+money(h.target)+'</strong></div><div class="context-fact"><span>Que haria hoy</span><strong>'+r.main+'</strong></div></aside></div></section>';
}
function imports(){
  const history=state.imports.length?state.imports.slice().reverse().map(function(i){return '<div class="history-row"><div><strong>'+safe(i.fileName)+'</strong><span>'+date(i.createdAt)+" · "+i.count+" movimientos confirmados</span></div><button class=\"btn btn-small btn-danger\" data-action=\"undo\" data-id=\""+i.id+"\">Deshacer</button></div>";}).join(""):'<div class="empty-state"><span data-icon="upload"></span><p>Aun no has confirmado ninguna importacion.</p></div>';
  return '<section class="view">'+head("Entrada de datos","Importar informacion","El archivo se revisa antes de tocar tus datos financieros.",'<button class="btn" data-action="movement"><span data-icon="plus"></span>Entrada manual</button>')+
  backendNotice()+'<div class="import-layout"><label class="drop-zone" id="drop-zone"><input id="file-input" type="file" accept=".csv,.xlsx,.xls,.pdf,.jpg,.jpeg,.png" multiple><div class="drop-zone-icon"><span data-icon="upload"></span></div><h2>Arrastra un archivo aqui</h2><p>Extractos, movimientos, informes o capturas. CSV se analiza localmente; los demas formatos pasan al importador seguro al conectar el backend.</p><small>PDF, CSV, XLSX, JPG, JPEG y PNG</small></label><aside class="import-info panel"><div class="section-kicker">Flujo protegido</div><h2>Nada se incorpora sin tu visto bueno</h2><p>La importacion crea una propuesta editable. Solo al confirmar se guardan movimientos.</p><div class="flow-steps"><div class="flow-step"><i class="flow-number">1</i><div><strong>Archivo</strong>Seleccionas la fuente.</div></div><div class="flow-step"><i class="flow-number">2</i><div><strong>Extraccion</strong>Se obtienen candidatos estructurados.</div></div><div class="flow-step"><i class="flow-number">3</i><div><strong>Revision</strong>Corriges fecha, concepto, importe o categoria.</div></div><div class="flow-step"><i class="flow-number">4</i><div><strong>Confirmacion</strong>Se registra el lote y se puede deshacer.</div></div></div></aside></div><section class="import-history panel"><h2>Historial de importaciones</h2>'+history+'</section></section>';
}

function autocredits(){
  const loans=state.assets.filter(a=>a.group==="Autocréditos");
  const accountOptions=state.accounts.map(a=>'<option value="'+safe(a.id)+'">'+safe(a.name)+'</option>').join("");
  const totalOriginal=loans.reduce((sum,a)=>sum+Number(a.cost||a.value||0),0);
  const totalOutstanding=loans.reduce((sum,a)=>sum+Number(a.value||0),0);
  const totalPaid=Math.max(0,totalOriginal-totalOutstanding);
  const cards=loans.map(loan=>{
    const original=Number(loan.cost||loan.value||0),outstanding=Number(loan.value||0),paid=Math.max(0,original-outstanding);
    const payments=state.transactions.filter(t=>t.type==="loan_repayment"&&t.loanId===loan.id).sort((a,b)=>a.date.localeCompare(b.date));
    const rows=payments.map(p=>'<tr><td>'+date(p.date)+'</td><td>'+safe(p.merchant||"Devolución de autocrédito")+'</td><td>'+safe(accountName(p.accountId))+'</td><td class="align-right amount-positive">'+money(p.amount)+'</td></tr>').join("");
    return '<section class="panel" style="padding:22px;margin-top:18px"><div class="panel-head"><div><h2 class="panel-title">'+safe(loan.name)+'</h2><span class="panel-note">'+safe(loan.type||"Préstamo personal")+' · '+money(original)+' iniciales</span></div><span class="badge '+(outstanding>0?"badge-investment":"badge-income")+'">'+(outstanding>0?"En curso":"Devuelto")+'</span></div><div class="summary-row"><article class="summary-stat"><span>Capital inicial</span><strong>'+money(original)+'</strong></article><article class="summary-stat"><span>Recuperado</span><strong>'+money(paid)+'</strong><small>'+payments.length+' pagos</small></article><article class="summary-stat"><span>Pendiente</span><strong>'+money(outstanding)+'</strong></article><article class="summary-stat"><span>Progreso</span><strong>'+Math.round(original?paid/original*100:0)+'%</strong></article></div><div class="loan-progress"><span style="width:'+Math.min(100,original?paid/original*100:0)+'%"></span></div><div class="loan-progress-meta"><span>'+money(paid)+' recuperados</span><strong>'+money(outstanding)+' pendientes</strong></div><form class="loan-payment-form" data-loan-id="'+safe(loan.id)+'"><div class="form-field"><label>Importe de la devolución (€)</label><input name="amount" type="number" min=".01" max="'+outstanding+'" step=".01" placeholder="0,00" required></div><div class="form-field"><label>Fecha del pago</label><input name="date" type="date" value="'+iso(new Date())+'" required></div><div class="form-field"><label>Cuenta donde recibes el pago</label><select name="accountId">'+accountOptions+'</select></div><button class="btn btn-primary" type="submit" '+(outstanding<=0||!state.accounts.length?"disabled":"")+'>Registrar devolución</button></form><div class="table-toolbar" style="margin-top:20px"><div><h3 class="panel-title">Historial de devoluciones</h3><span class="panel-note">Los pagos reducen el saldo pendiente</span></div></div>'+(rows?'<div class="table-shell"><table class="data-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Cuenta</th><th class="align-right">Importe</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="table-empty">Todavía no hay devoluciones registradas.</div>')+'</section>';
  }).join("");
  return '<section class="view">'+head("Financiación propia","Autocréditos","Registra préstamos que te haces a ti mismo y controla cuánto dinero has recuperado.")+
  '<div class="summary-row"><article class="summary-stat"><span>Capital prestado</span><strong>'+money(totalOriginal)+'</strong><small>'+loans.length+' autocréditos</small></article><article class="summary-stat"><span>Ya recuperado</span><strong>'+money(totalPaid)+'</strong></article><article class="summary-stat"><span>Pendiente de recuperar</span><strong>'+money(totalOutstanding)+'</strong></article><article class="summary-stat"><span>Progreso global</span><strong>'+Math.round(totalOriginal?totalPaid/totalOriginal*100:0)+'%</strong></article></div>'+
  '<section class="panel" style="padding:22px;margin-top:18px"><div class="panel-head"><div><h2 class="panel-title">Crear un autocrédito</h2><span class="panel-note">El importe saldrá de la cuenta seleccionada y quedará registrado como dinero pendiente de recuperar.</span></div><span class="badge badge-investment">Nuevo préstamo</span></div>'+
  (state.accounts.length?'<form id="loan-create-form" class="loan-payment-form"><div class="form-field"><label>Concepto del préstamo</label><input name="name" type="text" maxlength="80" placeholder="Ej. Préstamo para el coche" required></div><div class="form-field"><label>Importe (€)</label><input name="amount" type="number" min=".01" step=".01" placeholder="0,00" required></div><div class="form-field"><label>Fecha en que prestas el dinero</label><input name="date" type="date" value="'+iso(new Date())+'" required></div><div class="form-field"><label>Cuenta desde la que sale</label><select name="accountId">'+accountOptions+'</select></div><button class="btn btn-primary" type="submit">Crear autocrédito</button></form>':'<div class="source-warning"><strong>Necesitas una cuenta</strong>Añade primero una cuenta para poder registrar desde dónde sale el dinero.</div>')+'</section>'+
  (cards||'<section class="panel" style="padding:22px;margin-top:18px"><div class="table-empty">Todavía no tienes autocréditos. Crea el primero en el formulario superior.</div></section>')+'</section>';
}
window.BORJAI_SET_INVESTMENTS = function(rows){
  state.investments = Array.isArray(rows) ? rows : [];
  publishState();
  // Refresca las vistas cuyo resumen depende de la cartera, sin interferir
  // con el panel externo que se inserta en la pestaña Inversiones.
  if(currentView === "patrimonio" || currentView === "inicio") render();
};
function render(){
  publishState();
  const map={inicio:dashboard,autocreditos:autocredits,movimientos:movements,gastos:expenses,patrimonio:patrimonio,inversiones:investments,objetivos:goals,coach:coach,importar:imports,salud:healthView};
  document.getElementById("app-view").innerHTML=(map[currentView]||dashboard)(); hydrate(document.getElementById("app-view")); nav(); topbar(); dropZone(); renderVersion();
}
function nav(){
  document.querySelectorAll("[data-view]").forEach(function(n){n.classList.toggle("is-active",n.dataset.view===currentView);});
}
function topbar(){
  const names={inicio:"Buenos dias, "+state.profile.name,autocreditos:"Autocréditos",movimientos:"Registro de movimientos",gastos:"Analisis de gastos",patrimonio:"Balance patrimonial",inversiones:"Tu cartera",objetivos:"Tus objetivos",coach:"Coach Financiero",importar:"Importar informacion",salud:"Salud financiera"};
  document.getElementById("topbar-title").textContent=names[currentView]||"BorjaAI";
  const alert=alertList().filter(function(a){return a.level!=="good";}), badge=document.getElementById("alert-count"); badge.textContent=alert.length; badge.dataset.zero=String(!alert.length);
}
function go(view){ currentView=view; document.querySelector(".app-shell").classList.remove("menu-open"); render(); window.scrollTo({top:0,behavior:"smooth"}); }
function modal(content,wide){const root=document.getElementById("modal-root");root.innerHTML='<div class="modal-backdrop" data-action="close-modal"><section class="modal '+(wide?"modal-wide":"")+'" role="dialog" aria-modal="true" data-modal-content="true">'+content+'</section></div>';hydrate(root);const f=root.querySelector("input,select,textarea,button");if(f)f.focus();}
function close(){document.getElementById("modal-root").innerHTML="";}
function toast(text,error){const r=document.getElementById("toast-root"),n=document.createElement("div");n.className="toast"+(error?" error":"");n.innerHTML='<span data-icon="'+(error?"alert":"check")+'"></span><span>'+safe(text)+'</span>';r.appendChild(n);hydrate(n);setTimeout(function(){n.remove();},3600);}
function movementModal(invest,id){
  const existing=state.transactions.find(function(t){return t.id===id;});
  if(!state.accounts.length){
    modal('<header class="modal-head"><div><div class="section-kicker">Cuenta requerida</div><h2>Primero anade una cuenta</h2><p>Los movimientos necesitan una cuenta origen para guardar saldos y patrimonio correctamente.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><div class="modal-body"><div class="source-warning"><strong>No hay cuentas registradas</strong>Crea tu cuenta corriente, cuenta de ahorro o efectivo antes de registrar movimientos.</div></div><footer class="modal-foot"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="button" class="btn btn-primary" data-action="account">Anadir cuenta</button></footer>');
    return;
  }
  const accounts=state.accounts.map(function(a){return '<option value="'+a.id+'">'+safe(a.name)+'</option>';}).join(""), cats=CATEGORIES.map(function(c){return '<option value="'+c+'">'+c+'</option>';}).join("");
  function selected(value,current){return value===current?" selected":"";}
  modal('<header class="modal-head"><div><div class="section-kicker">Registro manual</div><h2>'+(existing?"Editar movimiento":"Nuevo movimiento")+'</h2><p>Ingresos, gastos, inversiones y transferencias se tratan de forma distinta.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><form id="movement-form" data-id="'+(existing?existing.id:"")+'"><div class="modal-body"><div class="form-grid"><div class="form-field full"><label>Concepto</label><input name="merchant" required placeholder="Ej. MERCADONA o Nomina" value="'+safe(existing?existing.merchant:"")+'"></div><div class="form-field"><label>Tipo</label><select name="type"><option value="income"'+selected("income",existing?existing.type:"")+'>Ingreso</option><option value="expense"'+selected("expense",existing?existing.type:"")+'>Gasto</option><option value="investment_buy"'+(invest||existing&&existing.type==="investment_buy"?" selected":"")+'>Aportacion a inversion</option><option value="investment_sell"'+selected("investment_sell",existing?existing.type:"")+'>Venta de inversion</option><option value="transfer"'+selected("transfer",existing?existing.type:"")+'>Transferencia</option></select></div><div class="form-field"><label>Importe</label><input name="amount" type="number" min=".01" step=".01" required value="'+(existing?Math.abs(existing.amount):"")+'"></div><div class="form-field"><label>Fecha</label><input name="date" type="date" value="'+(existing?existing.date:iso(new Date()))+'" required></div><div class="form-field"><label>Cuenta origen</label><select name="accountId">'+state.accounts.map(function(a){return '<option value="'+a.id+'"'+selected(a.id,existing?existing.accountId:"")+'>'+safe(a.name)+'</option>';}).join("")+'</select></div><div class="form-field"><label>Cuenta destino</label><select name="destinationAccountId"><option value="">Sin destino</option>'+state.accounts.map(function(a){return '<option value="'+a.id+'"'+selected(a.id,existing?existing.destinationAccountId:"")+'>'+safe(a.name)+'</option>';}).join("")+'</select></div><div class="form-field"><label>Categoria</label><select name="category">'+CATEGORIES.map(function(c){return '<option value="'+c+'"'+selected(c,existing?existing.category:"")+'>'+c+'</option>';}).join("")+'</select></div><input type="hidden" name="description" value=""></div><p class="form-hint">Una transferencia mueve dinero entre cuentas: no cuenta como ingreso ni gasto real.</p></div><footer class="modal-foot"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button class="btn btn-primary">Guardar movimiento</button></footer></form>');
}
function goalModal(id){
  const g=state.goals.find(function(x){return x.id===id;});
  modal('<header class="modal-head"><div><div class="section-kicker">Plan financiero</div><h2>'+ (g?"Editar objetivo":"Nuevo objetivo") +'</h2><p>Define importe, fecha y avance actual.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><form id="goal-form" data-id="'+(g?g.id:"")+'"><div class="modal-body"><div class="form-grid"><div class="form-field full"><label>Nombre</label><input name="name" required value="'+safe(g?g.name:"")+'"></div><div class="form-field"><label>Importe objetivo</label><input name="target" type="number" min="1" required value="'+(g?g.target:"")+'"></div><div class="form-field"><label>Importe actual</label><input name="current" type="number" min="0" required value="'+(g?g.current:0)+'"></div><div class="form-field"><label>Fecha</label><input name="date" type="date" required value="'+(g?g.date:iso(new Date()))+'"></div><div class="form-field"><label>Prioridad</label><select name="priority"><option'+(g&&g.priority==="Alta"?" selected":"")+'>Alta</option><option'+(g&&g.priority==="Media"?" selected":"")+'>Media</option><option'+(g&&g.priority==="Baja"?" selected":"")+'>Baja</option></select></div></div></div><footer class="modal-foot"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button class="btn btn-primary">Guardar objetivo</button></footer></form>');
}
function removeAccountsByIds(ids, scopeLabel){
  const uniqueIds=[...new Set((ids||[]).filter(Boolean))];
  if(!uniqueIds.length){toast("No hay cuentas que eliminar.");return;}
  const idSet=new Set(uniqueIds);
  const related=state.transactions.filter(function(t){return idSet.has(t.accountId)||idSet.has(t.destinationAccountId);});
  const names=state.accounts.filter(function(a){return idSet.has(a.id);}).map(function(a){return a.name;});
  const message="Vas a eliminar "+uniqueIds.length+" registro(s) de cuenta/efectivo ("+scopeLabel+"), junto con "+related.length+" movimiento(s) vinculados.\n\n"+(names.length?names.join(", ")+"\n\n":"")+"Esta acción no se puede deshacer. ¿Continuar?";
  if(!confirm(message))return;
  state.accounts=state.accounts.filter(function(a){return !idSet.has(a.id);});
  state.transactions=state.transactions.filter(function(t){return !idSet.has(t.accountId)&&!idSet.has(t.destinationAccountId);});
  snapshot();
  save();
  render();
  toast("Cuentas y movimientos vinculados eliminados.");
}
function accountModal(){modal('<header class="modal-head"><div><div class="section-kicker">Patrimonio</div><h2>Anadir cuenta o efectivo</h2><p>El saldo entra en la parte liquida del patrimonio.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><form id="account-form"><div class="modal-body"><div class="form-grid"><div class="form-field"><label>Nombre</label><input name="name" required></div><div class="form-field"><label>Tipo</label><select name="kind"><option value="bank">Cuenta bancaria</option><option value="cash">Efectivo</option><option value="broker">Broker</option></select></div><div class="form-field full"><label>Saldo actual</label><input name="balance" type="number" min="0" step=".01" required></div></div></div><footer class="modal-foot"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button class="btn btn-primary">Anadir cuenta</button></footer></form>');}
function settings(){
  const status=api.backendStatus(),migration=api.migrationStatus();
  modal('<header class="modal-head"><div><div class="section-kicker">Configuracion</div><h2>Preferencias financieras</h2><p>Estas reglas alimentan el contexto financiero del Coach.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><form id="settings-form"><div class="modal-body"><div class="form-grid"><div class="form-field"><label>Tu nombre</label><input name="name" required value="'+safe(state.profile.name)+'"></div><div class="form-field"><label>Perfil de riesgo</label><select name="risk"><option'+(state.profile.risk==="Conservador"?" selected":"")+'>Conservador</option><option'+(state.profile.risk==="Moderado"?" selected":"")+'>Moderado</option><option'+(state.profile.risk==="Dinamico"?" selected":"")+'>Dinamico</option></select></div><div class="form-field"><label>Meses de emergencia</label><input name="emergency" type="number" min="1" max="12" required value="'+state.profile.emergency+'"></div><div class="form-field"><label>Aportacion mensual</label><input name="contribution" type="number" min="0" step="10" required value="'+state.profile.contribution+'"></div></div><section class="settings-backend"><div><strong>Persistencia</strong><span>'+(status.connected?"API conectada a Supabase":"Backend no disponible; guardado desactivado")+'</span>'+(migration?'<small>Ultima migracion: '+(migration.ok?"correcta":"pendiente")+'</small>':"")+'</div><button class="btn btn-small" type="button" data-action="migrate-local"><span data-icon="upload"></span>Migrar localStorage</button></section><button class="btn btn-small btn-danger" style="margin-top:20px" type="button" data-action="reset"><span data-icon="refresh"></span>Restablecer datos financieros</button></div><footer class="modal-foot"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button class="btn btn-primary">Guardar cambios</button></footer></form>');
}
function alertsModal(){const list=alertList();modal('<header class="modal-head"><div><div class="section-kicker">Alertas inteligentes</div><h2>Solo lo que requiere atencion</h2><p>Cada aviso esta vinculado a tus datos.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><div class="modal-body"><div class="insight-list">'+list.map(function(a){return '<div class="health-row"><i class="status-dot '+(a.level==="good"?"":a.level)+'"></i><span>'+a.title+'</span><strong>'+ (a.level==="good"?"Estable":"Revisar") +'</strong><small>'+a.text+'</small></div>';}).join("")+'</div></div><footer class="modal-foot"><button class="btn btn-primary" data-action="close-modal">Entendido</button></footer>');}
function parseCsv(text,file){ if(!state.accounts.length) throw new Error("Crea una cuenta antes de importar movimientos."); return parseCsvText(text,file,state.accounts[0].id); }
async function upload(files){
  const list=Array.from(files||[]),csvs=list.filter(function(f){return f.name.toLowerCase().endsWith(".csv")||f.type==="text/csv";}),other=list.filter(function(f){return !csvs.includes(f);});
  if(csvs.length){try{let candidates=[];for(const f of csvs)candidates=candidates.concat(parseCsv(await f.text(),f.name));if(!candidates.length)throw new Error("No he encontrado importes validos.");stagedImport={id:uid("import"),fileName:csvs.map(function(f){return f.name;}).join(", "),createdAt:iso(new Date()),candidates:candidates};review();return;}catch(e){toast(e.message||"No se pudo analizar el CSV.",true);}}
  if(other.length) unsupported(other);
}
function review(){
  const rows=stagedImport.candidates.map(function(c,i){return '<tr><td><input type="date" data-review="'+i+'" data-field="date" value="'+c.date+'"></td><td><input data-review="'+i+'" data-field="merchant" value="'+safe(c.merchant)+'"></td><td><input type="number" step=".01" data-review="'+i+'" data-field="amount" value="'+c.amount+'"></td><td><select data-review="'+i+'" data-field="category">'+CATEGORIES.map(function(x){return '<option value="'+x+'"'+(x===c.category?" selected":"")+'>'+x+'</option>';}).join("")+'</select></td></tr>';}).join("");
  modal('<header class="modal-head"><div><div class="section-kicker">Revision obligatoria</div><h2>Revisa '+stagedImport.candidates.length+' movimientos</h2><p>'+safe(stagedImport.fileName)+' no se guardara hasta confirmar.</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><form id="review-form"><div class="modal-body"><div class="review-summary"><span data-icon="info"></span><span>Las categorias sugeridas se pueden corregir. El lote se podra deshacer despues de confirmarlo.</span></div><div class="review-table-wrap"><table class="data-table review-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Importe</th><th>Categoria</th></tr></thead><tbody>'+rows+'</tbody></table></div></div><footer class="modal-foot"><button type="button" class="btn" data-action="close-modal">Cancelar</button><button class="btn btn-primary">Confirmar importacion</button></footer></form>',true);
}
function unsupported(files){modal('<header class="modal-head"><div><div class="section-kicker">Importador seguro</div><h2>Archivo preparado para el backend</h2><p>Has seleccionado: '+files.map(function(f){return safe(f.name);}).join(", ")+'</p></div><button class="icon-button modal-close" data-action="close-modal"><span data-icon="close"></span></button></header><div class="modal-body"><div class="source-warning"><strong>Extraccion no disponible en GitHub Pages</strong>PDF, XLSX e imagenes requieren un servicio privado de OCR y parsing. Esta pagina no envia ni guarda el archivo.</div><p class="panel-note" style="margin-top:15px">Al conectar el backend, el archivo se procesara de forma aislada y volvera a esta misma revision antes de confirmar.</p></div><footer class="modal-foot"><button class="btn" data-action="close-modal">Cerrar</button><button class="btn btn-primary" data-action="movement">Registrar manualmente</button></footer>');}
function effect(t,sign){
  const a=account(t.accountId);if(a)a.balance+=t.amount*sign;
  if(t.type==="transfer"&&t.destinationAccountId){const destination=account(t.destinationAccountId);if(destination)destination.balance+=Math.abs(t.amount)*sign;}
  if(t.type==="investment_buy"||t.type==="investment_sell"){let asset=state.assets.find(function(x){return x.id==="manual-investment";}),delta=Math.abs(t.amount)*(t.type==="investment_buy"?sign:-sign);if(asset){asset.value+=delta;asset.cost+=delta;if(asset.value<=0)state.assets=state.assets.filter(function(x){return x!==asset;});}else if(delta>0)state.assets.push({id:"manual-investment",name:"Aportaciones registradas",ticker:"",group:"Inversiones",type:"ETF",value:delta,cost:delta});}
}
function storeMovement(form){
  const d=new FormData(form),type=d.get("type"),raw=Math.abs(parseNumber(d.get("amount")));if(!Number.isFinite(raw)||raw<=0){toast("Introduce un importe valido.",true);return;}
  if(!d.get("merchant").trim()){toast("Introduce un concepto.",true);return;}
  if(!d.get("date")||Number.isNaN(new Date(d.get("date")+"T12:00:00").getTime())){toast("Introduce una fecha valida.",true);return;}
  if(!account(d.get("accountId"))){toast("Selecciona una cuenta valida.",true);return;}
  if(type==="transfer"&&(!d.get("destinationAccountId")||d.get("destinationAccountId")===d.get("accountId"))){toast("Selecciona una cuenta destino distinta para la transferencia.",true);return;}
  const t={id:uid("t"),date:d.get("date"),merchant:d.get("merchant").trim(),description:d.get("description").trim(),amount:(type==="expense"||type==="investment_buy"||type==="transfer")?-raw:raw,type:type,category:type==="income"?"Ingresos":type==="transfer"?"Transferencias":type.startsWith("investment")?"Inversiones":d.get("category"),accountId:d.get("accountId"),destinationAccountId:d.get("destinationAccountId")};
  const old=state.transactions.find(function(x){return x.id===form.dataset.id;});
  if(old){effect(old,-1);Object.assign(old,t,{id:old.id});effect(old,1);}
  else{state.transactions.push(t);effect(t,1);}
  snapshot();save();close();render();toast("Movimiento guardado y recalculado.");
}
function confirmImport(){
  if(!stagedImport)return;const ids=[];stagedImport.candidates.forEach(function(c){const t=Object.assign({},c,{id:uid("t"),importId:stagedImport.id});if(t.type==="expense"&&t.amount>0)t.amount*=-1;state.transactions.push(t);effect(t,1);ids.push(t.id);});state.imports.push({id:stagedImport.id,fileName:stagedImport.fileName,createdAt:stagedImport.createdAt,count:ids.length,ids:ids});snapshot();save();const count=ids.length;stagedImport=null;close();go("movimientos");toast(count+" movimientos importados correctamente.");
}
function undo(id){
  const record=state.imports.find(function(x){return x.id===id;});if(!record)return;const set=new Set(record.ids);state.transactions.filter(function(t){return set.has(t.id);}).forEach(function(t){effect(t,-1);});state.transactions=state.transactions.filter(function(t){return !set.has(t.id);});state.imports=state.imports.filter(function(x){return x.id!==id;});snapshot();save();render();toast("Importacion deshecha.");
}
function dropZone(){const z=document.getElementById("drop-zone"),input=document.getElementById("file-input");if(!z||!input)return;z.addEventListener("dragover",function(e){e.preventDefault();z.classList.add("is-dragging");});z.addEventListener("dragleave",function(){z.classList.remove("is-dragging");});z.addEventListener("drop",function(e){e.preventDefault();z.classList.remove("is-dragging");upload(e.dataTransfer.files);});}
function ask(q){const value=String(q||"").trim();if(!value)return;chat.push({role:"user",text:value},{role:"assistant",text:answer(value)});if(currentView!=="coach")go("coach");else{render();const m=document.getElementById("messages");if(m)m.scrollTop=m.scrollHeight;}}

document.addEventListener("click",function(e){
  const v=e.target.closest("[data-view]");if(v){go(v.dataset.view);return;}
  const b=e.target.closest("[data-action]");if(!b)return;const action=b.dataset.action;
  if(action==="close-modal"){if(!e.target.closest("[data-modal-content]")||b===e.target)close();}
  else if(action==="toggle-menu")document.querySelector(".app-shell").classList.toggle("menu-open");
  else if(action==="movement")movementModal(b.dataset.invest==="true");
  else if(action==="edit-movement")movementModal(false,b.dataset.id);
  else if(action==="goal")goalModal(b.dataset.id);
  else if(action==="account")accountModal();
  else if(action==="delete-account"){const a=state.accounts.find(function(x){return x.id===b.dataset.id;});if(a)removeAccountsByIds([a.id],"cuenta individual");}
  else if(action==="delete-cash-accounts"){removeAccountsByIds(state.accounts.filter(function(a){return a.kind==="cash";}).map(function(a){return a.id;}),"efectivo manual");}
  else if(action==="delete-all-accounts"){removeAccountsByIds(state.accounts.map(function(a){return a.id;}),"todas las cuentas");}
  else if(action==="open-settings")settings();
  else if(action==="open-import")go("importar");
  else if(action==="show-alerts")alertsModal();
  else if(action==="alerts")alertsModal();
  else if(action==="migrate-local"){api.migrateLocalState().then(function(result){toast(result.ok?"Datos locales migrados al backend.":"No se pudo migrar: "+(result.reason||result.errors&&result.errors.join(" ")||"backend no disponible"),!result.ok);settings();}).catch(function(e){toast(e.message||"No se pudo migrar.",true);});}
  else if(action==="ask")ask(b.dataset.q);
  else if(action==="delete"){const t=state.transactions.find(function(x){return x.id===b.dataset.id;});if(t&&confirm("¿Eliminar este movimiento?")){effect(t,-1);state.transactions=state.transactions.filter(function(x){return x!==t;});snapshot();save();render();toast("Movimiento eliminado.");}}
  else if(action==="undo")undo(b.dataset.id);
  else if(action==="reset"){if(confirm("¿Restablecer todos los datos financieros? Esta accion vacia tus registros en el backend."))resetState();}
});
document.addEventListener("change",function(e){
  if(e.target.id==="file-input"){upload(e.target.files);e.target.value="";}
  if(e.target.id==="type-filter"){filter.type=e.target.value;render();}
  if(e.target.id==="year-filter"){filter.year=e.target.value;render();}
  if(e.target.dataset.review!==undefined&&stagedImport){const c=stagedImport.candidates[Number(e.target.dataset.review)],field=e.target.dataset.field;c[field]=field==="amount"?parseNumber(e.target.value):e.target.value;}
});
document.addEventListener("input",function(e){
  if(e.target.id==="search"){filter.search=e.target.value;render();const input=document.getElementById("search");if(input){input.focus();input.setSelectionRange(input.value.length,input.value.length);}}
  if(e.target.dataset.review!==undefined&&stagedImport){const c=stagedImport.candidates[Number(e.target.dataset.review)],field=e.target.dataset.field;c[field]=field==="amount"?parseNumber(e.target.value):e.target.value;}
});
document.addEventListener("submit",function(e){
  e.preventDefault();
  if(e.target.id==="loan-create-form"){
    const d=new FormData(e.target),name=String(d.get("name")||"").trim(),amount=Number(d.get("amount")),acc=account(d.get("accountId")),dateValue=d.get("date");
    if(!name||!Number.isFinite(amount)||amount<=0||!acc||!dateValue){toast("Revisa el concepto, importe, fecha y cuenta.",true);return;}
    const loanId=uid("autocredito"),loan={id:loanId,name:name,ticker:"",group:"Autocréditos",type:"Préstamo personal",value:amount,cost:amount};
    const t={id:uid("loan-issued"),date:dateValue,merchant:"Autocrédito: "+name,description:"Capital prestado a uno mismo",amount:-amount,type:"loan_issued",category:"Autocrédito",accountId:acc.id,loanId:loanId};
    state.assets.push(loan);state.transactions.push(t);effect(t,1);snapshot();save();render();toast("Autocrédito creado. El saldo se controla en su apartado y no altera el patrimonio.");return;
  }
  if(e.target.classList.contains("loan-payment-form")&&e.target.dataset.loanId){
    const d=new FormData(e.target),amount=Number(d.get("amount")),loan=state.assets.find(a=>a.id===e.target.dataset.loanId),acc=account(d.get("accountId")),dateValue=d.get("date");
    if(!loan||!Number.isFinite(amount)||amount<=0||amount>Number(loan.value)+0.001||!acc||!dateValue){toast("Comprueba el importe, la fecha y la cuenta de la devolución.",true);return;}
    const t={id:uid("loan-payment"),date:dateValue,merchant:"Devolución: "+loan.name,description:"Devolución de capital",amount:amount,type:"loan_repayment",category:"Autocrédito",accountId:acc.id,loanId:loan.id};
    state.transactions.push(t);loan.value=Math.max(0,Number(loan.value)-amount);effect(t,1);snapshot();save();render();toast("Devolución registrada. Capital pendiente actualizado.");return;
  }
  if(e.target.id==="movement-form")storeMovement(e.target);
  else if(e.target.id==="goal-form"){const d=new FormData(e.target),old=state.goals.find(function(g){return g.id===e.target.dataset.id;}),g={id:old?old.id:uid("goal"),name:d.get("name").trim(),target:Number(d.get("target")),current:Number(d.get("current")),date:d.get("date"),priority:d.get("priority")};if(old)Object.assign(old,g);else state.goals.push(g);save();close();render();toast("Objetivo guardado.");}
  else if(e.target.id==="account-form"){const d=new FormData(e.target);state.accounts.push({id:uid("account"),name:d.get("name").trim(),kind:d.get("kind"),balance:Number(d.get("balance"))});snapshot();save();close();render();toast("Cuenta anadida al patrimonio.");}
  else if(e.target.id==="settings-form"){const d=new FormData(e.target);state.profile={name:d.get("name").trim(),risk:d.get("risk"),emergency:Number(d.get("emergency")),contribution:Number(d.get("contribution"))};save();close();render();toast("Preferencias actualizadas.");}
  else if(e.target.id==="review-form")confirmImport();
  else if(e.target.id==="chat-form"){const input=e.target.elements.question;ask(input.value);input.value="";}
});
hydrate();render();
