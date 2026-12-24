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

async function extractWithGroq(key, mime, bytes, fileName) {
  let content;
  const instruction = "Lee esta nómina o factura española y extrae exclusivamente JSON con campos payer, record_type (payroll o invoice), period_month (YYYY-MM), payment_date (YYYY-MM-DD), gross_amount, irpf_withheld, social_security, net_amount, withholding_rate, notes, confidence (0..1), warnings (array). Importes en euros positivos. gross_amount = total devengado/base de factura antes de deducciones; irpf_withheld = retención IRPF; social_security = deducciones del trabajador por Seguridad Social (0 en facturas); net_amount = líquido a percibir/cobrar. No confundas bases de cotización con bruto. Para facturas, identifica pagador/cliente o emisor según contexto. Si falta un dato usa 0 o cadena vacía y explica en warnings. Periodo YYYY-MM. No inventes importes ni fechas.";
  if (mime === "application/pdf") {
    const pdf = await import("pdf-parse");
    const parser = pdf.default || pdf;
    const parsed = await parser(Buffer.from(bytes));
    const text = String(parsed.text || "").trim();
    if (text.length < 30) throw new Error("No he podido extraer texto del PDF. Prueba a subirlo como imagen nítida o un PDF con texto seleccionable.");
    content = instruction + "\\n\\nDOCUMENTO PDF (" + (fileName || "archivo") + "):\\n" + text.slice(0, 45000);
  } else {
    const b64 = Buffer.from(bytes).toString("base64");
    content = [
      { type: "text", text: instruction },
      { type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } }
    ];
  }
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: mime === "application/pdf" ? "openai/gpt-oss-20b" : "qwen/qwen3.8-27b",
      messages: [
        { role: "system", content: "Eres un extractor documental contable extremadamente preciso. Responde solo JSON válido, no completes campos por intuición." },
        { role: "user", content }
      ],
      response_format: { type: "json_object" },
      temperature: 0.1,
      max_completion_tokens: 1400
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "El servicio de IA no pudo analizar el documento.");
  const output = data.choices?.[0]?.message?.content;
  if (!output) throw new Error("La IA no devolvió datos legibles.");
  const result = JSON.parse(output);
  for (const key of ["gross_amount","irpf_withheld","social_security","net_amount","withholding_rate","confidence"]) result[key] = Number(result[key] || 0);
  result.warnings = Array.isArray(result.warnings) ? result.warnings : [];
  return result;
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
