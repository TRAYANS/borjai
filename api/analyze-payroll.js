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

async function extractWithOpenAI(key, mime, bytes, fileName) {
  const b64 = Buffer.from(bytes).toString("base64");
  const fileInput = mime === "application/pdf"
    ? { type: "input_file", filename: fileName || "nomina.pdf", file_data: `data:application/pdf;base64,${b64}` }
    : { type: "input_image", image_url: `data:${mime};base64,${b64}` };
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      input: [{ role: "user", content: [
        { type: "input_text", text: "Eres un extractor documental de nóminas y facturas españolas. Lee el documento y devuelve exclusivamente los campos del esquema. Importes en euros como números positivos. gross_amount debe ser el total devengado/base de factura antes de deducciones; irpf_withheld es la retención de IRPF; social_security es la suma de deducciones del trabajador por Seguridad Social (en facturas, 0); net_amount es líquido a percibir/cobrar. No confundas bases de cotización con bruto. Para factura profesional identifica el pagador/cliente o emisor según el contexto, y la retención IRPF. Si no consta fecha de cobro usa fecha de emisión y añade advertencia. Si un dato no aparece, usa 0 o cadena vacía y explica en warnings. Periodo YYYY-MM. No inventes importes. Confianza entre 0 y 1." },
        fileInput
      ] }],
      text: { format: { type: "json_schema", name: "payroll_extraction", strict: true, schema } },
      max_output_tokens: 1200
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "El servicio de IA no pudo analizar el documento.");
  const output = (data.output || []).flatMap(x => x.content || []).find(x => x.type === "output_text")?.text;
  if (!output) throw new Error("La IA no devolvió datos legibles.");
  return JSON.parse(output);
}

async function extractWithGemini(key, mime, bytes) {
  const b64 = Buffer.from(bytes).toString("base64");
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(key), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [
        { text: "Extrae datos de esta nómina o factura española. Responde en JSON. No inventes cifras. gross_amount=total devengado/base antes de deducciones; irpf_withheld=retención IRPF; social_security=deducciones trabajador SS (0 para factura); net_amount=líquido a percibir. Periodo YYYY-MM, fecha YYYY-MM-DD. Si falta un dato usa 0/cadena vacía y explica warnings. Importes positivos en euros. confidence 0..1. record_type payroll o invoice. Campos: payer,record_type,period_month,payment_date,gross_amount,irpf_withheld,social_security,net_amount,withholding_rate,notes,confidence,warnings." },
        { inline_data: { mime_type: mime, data: b64 } }
      ] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "El servicio de IA no pudo analizar el documento.");
  const raw = data.candidates?.[0]?.content?.parts?.map(x => x.text || "").join("");
  if (!raw) throw new Error("La IA no devolvió datos legibles.");
  return JSON.parse(raw.replace(/^```json\s*|\s*```$/g, ""));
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
    let result;
    if (process.env.OPENAI_API_KEY) result = await extractWithOpenAI(process.env.OPENAI_API_KEY, mime, bytes, fileName);
    else if (process.env.GEMINI_API_KEY) result = await extractWithGemini(process.env.GEMINI_API_KEY, mime, bytes);
    else return res.status(503).json({ error: "Falta configurar OPENAI_API_KEY o GEMINI_API_KEY en Vercel." });
    return res.status(200).json({ data: result });
  } catch (error) {
    console.error("Payroll AI analysis:", error);
    return res.status(500).json({ error: error?.message || "No se pudo analizar el documento." });
  }
}
