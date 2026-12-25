import { loadRuntimeConfig, hasSupabaseConfig } from "./config.js";
import { createSupabaseClient } from "./db/supabaseClient.js";

const ACCESS_KEY = "borjai:access";
const SESSION_KEY = "borjai:supabase:session:v1";
const AUTHENTICATED_KEY = "borjai:auth:permanent:v1";
const PUBLIC_APP_URL = "https://borjai.vercel.app";
const ALLOWED_EMAIL = "borjabuzquin@gmail.com";

function parseAuthHash() {
  const raw = String(location.hash || "").replace(/^#/, "");
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken) return null;
  const expiresIn = Number(params.get("expires_in") || 3600);
  const session = { access_token: accessToken, refresh_token: refreshToken, expires_at: Math.floor(Date.now() / 1000) + expiresIn, user: null, auth_type: params.get("type") || "" };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  history.replaceState(null, "", location.pathname + location.search);
  return session;
}
function esc(value) { return String(value || "").replace(/[&<>\"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#039;" }[c])); }
function normalizeEmail(value) { return String(value || "").trim().toLowerCase(); }
function isAllowedEmail(value) { return normalizeEmail(value) === ALLOWED_EMAIL; }

function screen(mode = "login", message = "") {
  const forgot = mode === "forgot";
  const recover = mode === "recover";
  const title = recover ? "Nueva contraseña" : forgot ? "Recuperar contraseña" : "Iniciar sesión";
  const copy = recover ? "Introduce una nueva contraseña para recuperar el acceso." : forgot ? "Te enviaremos un enlace seguro a tu correo para crear una nueva contraseña." : "Accede a tus datos financieros desde cualquier navegador o dispositivo.";
  document.body.innerHTML = `
    <main class="borjai-auth-shell"><section class="borjai-auth-card">
      <div class="borjai-auth-brand"><span>B</span>Borja<span>AI</span></div>
      <div class="borjai-auth-kicker">CUENTA PRIVADA</div><h1>${title}</h1><p class="borjai-auth-copy">${copy}</p>
      ${message ? `<div class="borjai-auth-message">${esc(message)}</div>` : ""}
      <form id="borjai-auth-form" class="borjai-auth-form">
        ${(mode === "login" || forgot) ? `<label>Email<input id="auth-email" type="email" autocomplete="username" required value="${esc(ALLOWED_EMAIL)}"></label>` : ""}
        ${(mode === "login" || recover) ? `<label>Contraseña<input id="auth-password" type="password" autocomplete="${mode === "login" ? "current-password" : "new-password"}" minlength="10" required placeholder="Mínimo 10 caracteres"></label>` : ""}
        ${recover ? `<label>Confirma contraseña<input id="auth-confirm" type="password" autocomplete="new-password" minlength="10" required placeholder="Repite la contraseña"></label>` : ""}
        <button class="borjai-auth-primary" type="submit">${recover ? "Guardar nueva contraseña" : forgot ? "Enviar enlace" : "Entrar"}</button>
      </form>
      <div class="borjai-auth-links">
        ${!recover && !forgot ? `<button type="button" data-mode="forgot">He olvidado mi contraseña</button>` : ""}
        ${forgot || recover ? `<button type="button" data-mode="login">Volver a iniciar sesión</button>` : ""}
      </div><p id="borjai-auth-error" class="borjai-auth-error"></p>
    </section></main>
    <style>.borjai-auth-shell{min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090a0d;color:#fff;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:24px;box-sizing:border-box}.borjai-auth-card{width:min(430px,100%);padding:34px;border:1px solid #292c33;border-radius:24px;background:#111318;box-shadow:0 24px 80px rgba(0,0,0,.45)}.borjai-auth-brand{font-size:28px;font-weight:800;letter-spacing:-.04em;margin-bottom:28px}.borjai-auth-brand>span:first-child{display:inline-flex;width:34px;height:34px;align-items:center;justify-content:center;border-radius:10px;background:#f32d3a;margin-right:8px}.borjai-auth-brand>span:last-child{color:#f32d3a}.borjai-auth-kicker{font-size:11px;font-weight:800;letter-spacing:.14em;color:#f32d3a;margin-bottom:8px}.borjai-auth-card h1{font-size:30px;letter-spacing:-.03em;margin:0 0 8px}.borjai-auth-copy{color:#9da3ad;line-height:1.55;margin:0 0 24px}.borjai-auth-form{display:grid;gap:14px}.borjai-auth-form label{font-size:13px;color:#c9cdd4;font-weight:700}.borjai-auth-form input{display:block;width:100%;box-sizing:border-box;margin-top:7px;padding:13px 14px;border:1px solid #383c45;border-radius:11px;background:#090a0d;color:#fff;font:inherit;outline:none}.borjai-auth-form input:focus{border-color:#f32d3a;box-shadow:0 0 0 3px rgba(243,45,58,.12)}.borjai-auth-primary{border:0;border-radius:11px;padding:14px;background:#f32d3a;color:#fff;font-weight:800;font-size:15px;cursor:pointer;margin-top:4px}.borjai-auth-links{display:flex;flex-wrap:wrap;gap:14px;margin-top:18px}.borjai-auth-links button{border:0;background:none;color:#9da3ad;padding:0;cursor:pointer;font:inherit;font-size:13px}.borjai-auth-links button:hover{color:#fff}.borjai-auth-message{padding:12px 14px;border:1px solid #2d333c;border-radius:12px;background:#0d1014;color:#cfd3da;font-size:13px;line-height:1.45;margin-bottom:16px}.borjai-auth-error{min-height:20px;color:#ff6570;font-size:13px;margin:14px 0 0}</style>`;
  document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => screen(button.dataset.mode)));
  document.getElementById("borjai-auth-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const error = document.getElementById("borjai-auth-error"); error.textContent = "";
    const email = normalizeEmail(document.getElementById("auth-email")?.value); const password = document.getElementById("auth-password")?.value || ""; const confirm = document.getElementById("auth-confirm")?.value || "";
    try {
      if (!isAllowedEmail(email)) throw new Error("Este correo no está autorizado para BORJAI.");
      if (forgot) { await client.auth.resetPasswordForEmail(email, { redirectTo: `${PUBLIC_APP_URL}${location.pathname}` }); screen("login", "Si la cuenta existe, recibirás un enlace seguro para restablecer la contraseña."); return; }
      if (recover) { if (password !== confirm) throw new Error("Las contraseñas no coinciden."); if (password.length < 10) throw new Error("Usa una contraseña de al menos 10 caracteres."); await client.auth.updateUser({ password }); localStorage.setItem(AUTHENTICATED_KEY, "1"); localStorage.setItem(ACCESS_KEY, "ok"); location.reload(); return; }
      await client.auth.signInWithPassword(email, password); localStorage.setItem(AUTHENTICATED_KEY, "1"); localStorage.setItem(ACCESS_KEY, "ok"); location.reload();
    } catch (e) { error.textContent = e?.message || "No se pudo completar la operación."; }
  });
}

let client;

async function loadApplication() {
  await import("../app.js?v=1.8.13");
  await import("./ai-import.js?v=1.8.3");
  await import("./ai-bridge.js?v=1.8.3");
  await import("./file-import-v14.js?v=1.8.3");
  await import("./wealth-dashboard.js?v=1.8.3");
  await import("./v14-stability.js?v=1.8.3");
  await import("./markets-v14.js?v=1.8.3");
  await import("./ai-council.js?v=1.8.3");
  await import("./coach-v18.js?v=1.8.3");
}

async function start() {
  parseAuthHash(); const config = await loadRuntimeConfig();
  if (!hasSupabaseConfig(config)) { screen("login", "La autenticación de Supabase no está configurada todavía."); return; }
  client = await createSupabaseClient(config); window.BORJAI_SUPABASE_CLIENT = client; const user = (await client.auth.getUser()).data.user;
  const authType = (() => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null")?.auth_type || ""; } catch (_) { return ""; } })();
  if (user && !isAllowedEmail(user.email)) { await client.auth.signOut(); screen("login", "Esta cuenta no está autorizada para BORJAI."); return; }
  if (user && isAllowedEmail(user.email) && user.email_confirmed_at) {
    if (authType === "recovery") { screen("recover", "Has verificado tu identidad. Elige una nueva contraseña."); return; }
    localStorage.setItem(AUTHENTICATED_KEY, "1"); localStorage.setItem(ACCESS_KEY, "ok");
    await loadApplication();
    await import("./investment-live.js?v=2.0.15");
    if (typeof window.BORJAI_LOAD_INVESTMENTS === "function") await window.BORJAI_LOAD_INVESTMENTS();
    return;
  }
  screen("login", user ? "Tu cuenta aún no está confirmada. Revisa el correo de activación y vuelve a iniciar sesión." : "");
}
start().catch((error) => screen("login", error?.message || "No se pudo iniciar la autenticación."));
