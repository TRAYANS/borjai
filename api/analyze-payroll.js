import { createClient } from "@supabase/supabase-js";

const BUCKET = "payroll-documents";
const schema = {
  type: "object",
  properties: {
    payer: { type: "string" },
    record_type: { type: "string", enum: ["payroll", "invoice"] },
    period_month: { type: "string", description: "YYYY-MM" },
    payment_date: { type: "string", description: "YYYY-MM-DD or empty if absent" },
    gross_amount: { type: "number" },
    irpf_withheld: { type: "number" },
    social_security: { type: "number" },
    net_amount: { type: "number" },
    withholding_rate: { type: "number" },
    notes: { type: "string" },
    confidence: { type: "number" },
    warnings: { type: "array", items: { type: "string" } }
  },
  required: ["payer","record_type","period_month","payment_date","gross_amount","irpf_withheld","social_security","net_amount","withholding_rate","notes","confidence","warnings"],
  additionalProperties: false
};

function parseModelJson(raw) {
  const cleaned = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch (_) {
    const first = cleaned.indexOf("{"), last = cleaned.lastIndexOf("}");
    if (first >= 0 && last > first) return JSON.parse(cleaned.slice(first, last + 1));
    throw new Error("La IA no ha devuelto un JSON válido. Inténtalo de nuevo con una imagen más nítida o un PDF legible.");
  }
}

async function extractWithGroq(key, mime, bytes, fileName) {
  let content;
  const instruction = [
    "Extrae los datos de esta nómina o factura española.",
    "Devuelve UN ÚNICO objeto JSON válido, sin Markdown ni explicaciones, con estas claves exactas:",
    "payer (string), record_type (payroll o invoice), period_month (YYYY-MM o cadena vacía), payment_date (YYYY-MM-DD o cadena vacía), gross_amount (number), irpf_withheld (number), social_security (number), net_amount (number), withholding_rate (number), notes (string), confidence (number entre 0 y 1), warnings (array de strings).",
    "Todos los importes deben ser números en euros, sin símbolo € ni separadores de miles.",
    "gross_amount es el total devengado o base de factura antes de deducciones; irpf_withheld es la retención IRPF; social_security son las deducciones del trabajador por Seguridad Social (0 en facturas); net_amount es el líquido a percibir/cobrar.",
    "No confundas bases de cotización con bruto. No inventes datos. Si falta un dato numérico usa 0; si falta texto usa cadena vacía; explica los datos ausentes en warnings.",
    "Para facturas, identifica el pagador/cliente cuando aparezca y clasifica record_type como invoice."
  ].join(" ");
  if (mime === "application/pdf") {
    const pdf = await import("pdf-parse");
    const parser = pdf.default || pdf;
    const parsed = await parser(Buffer.from(bytes));
    const text = String(parsed.text || "").trim();
    if (text.length < 30) throw new Error("No he podido extraer texto del PDF. Prueba a subirlo como imagen nítida o un PDF con texto seleccionable.");
    content = instruction + "\n\nDOCUMENTO (" + (fileName || "archivo") + "):\n" + text.slice(0, 24000);
  } else {
    const b64 = Buffer.from(bytes).toString("base64");
    content = [
      { type: "text", text: instruction },
      { type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } }
    ];
  }
  const model = mime === "application/pdf" ? "openai/gpt-oss-20b" : "qwen/qwen3.8-27b";
  const messages = [
    { role: "system", content: "Eres un extractor documental contable. Devuelve únicamente un objeto JSON válido. Respeta las claves y tipos indicados. No inventes importes." },
    { role: "user", content }
  ];
  let lastError;
  // Primer intento con JSON mode; si el proveedor no puede generar JSON, reintenta con una instrucción más directa.
  for (const jsonMode of [true, false]) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: jsonMode ? messages : [
          { role: "system", content: "Responde solo con JSON válido. No uses bloques Markdown." },
          { role: "user", content }
        ],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        ...(model === "openai/gpt-oss-20b" ? { include_reasoning: false, reasoning_effort: "low" } : { reasoning_format: "hidden", reasoning_effort: "none" }),
        temperature: 0,
        max_completion_tokens: 2400
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      lastError = new Error(data.error?.message || "El servicio de IA no pudo analizar el documento.");
      continue;
    }
    const message = data.choices?.[0]?.message || {};
    const rawContent = message.content;
    const output = typeof rawContent === "string" ? rawContent : Array.isArray(rawContent) ? rawContent.map(part => part?.text || "").join("\\n") : "";
    if (!output.trim()) {
      const finish = data.choices?.[0]?.finish_reason || "desconocido";
      const detail = message.refusal || data.error?.message || "";
      lastError = new Error(detail ? "La IA no generó el resultado: " + String(detail).slice(0,180) : "La IA terminó sin texto de salida (motivo: " + finish + ").");
      continue;
    }
    try {
      const result = parseModelJson(output);
      for (const field of ["gross_amount","irpf_withheld","social_security","net_amount","withholding_rate","confidence"]) result[field] = Number(result[field] || 0);
      result.payer = String(result.payer || "");
      result.record_type = result.record_type === "invoice" ? "invoice" : "payroll";
      result.period_month = String(result.period_month || "");
      result.payment_date = String(result.payment_date || "");
      result.notes = String(result.notes || "");
      result.warnings = Array.isArray(result.warnings) ? result.warnings.map(String) : [];
      return result;
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("No se pudo interpretar la respuesta de la IA.");
}
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const auth = String(req.headers.authorization || "");
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Inicia sesión para analizar el documento." });
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !anon) return res.status(503).json({ error: "No está configurada la conexión documental." });
    const supabase = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) return res.status(401).json({ error: "La sesión no es válida." });
    const { path, mime, fileName } = req.body || {};
    if (typeof path !== "string" || !path.startsWith(userData.user.id + "/")) return res.status(403).json({ error: "No tienes acceso a este documento." });
    if (!["application/pdf","image/jpeg","image/png","image/webp"].includes(mime)) return res.status(400).json({ error: "Formato documental no admitido." });
    const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrl(path, 90);
    if (signError || !signed?.signedUrl) throw new Error("No se pudo recuperar el documento privado para analizarlo.");
    const fileResponse = await fetch(signed.signedUrl);
    if (!fileResponse.ok) throw new Error("No se pudo descargar el documento para analizarlo.");
    const bytes = Buffer.from(await fileResponse.arrayBuffer());
    if (bytes.length > 15 * 1024 * 1024) return res.status(413).json({ error: "El documento supera el límite de 15 MB." });
    if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: "Falta configurar GROQ_API_KEY en Vercel." });
    const result = await extractWithGroq(process.env.GROQ_API_KEY, mime, bytes, fileName);
    return res.status(200).json({ data: result });
  } catch (error) {
    console.error("Payroll AI analysis:", error);
    return res.status(500).json({ error: error?.message || "No se pudo analizar el documento." });
  }
}
