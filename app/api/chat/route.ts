export const runtime = "nodejs";

type Message = { role: "user" | "assistant"; content: string };

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
function json(data: unknown, init: ResponseInit = {}) {
  return Response.json(data, { ...init, headers: { ...corsHeaders, ...(init.headers || {}) } });
}
export async function OPTIONS() { return new Response(null, { status: 204, headers: corsHeaders }); }
const recentRequests = new Map<string, { count: number; resetAt: number }>();

function allowed(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const current = recentRequests.get(forwarded);
  if (!current || current.resetAt < now) { recentRequests.set(forwarded, { count: 1, resetAt: now + 60_000 }); return true; }
  if (current.count >= 12) return false;
  current.count += 1;
  return true;
}

export async function POST(request: Request) {
  if (!allowed(request)) return json({ error: "Muitas mensagens em pouco tempo. Aguarde um minuto e tente novamente." }, { status: 429 });

  // Vercel deployments authenticate to AI Gateway with their OIDC token.
  // AI_GATEWAY_API_KEY remains available for non-Vercel deployments.
  const gatewayToken = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
  const model = process.env.JARVIS_MODEL || "openai/gpt-oss-20b";
  if (!gatewayToken) return json({ error: "A autenticação do AI Gateway não está disponível neste servidor. Verifique o OIDC do projeto Vercel." }, { status: 503 });

  let body: { messages?: Message[] };
  try { body = await request.json(); } catch { return json({ error: "Pedido inválido." }, { status: 400 }); }
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 20) return json({ error: "Envie uma conversa válida com até 20 mensagens." }, { status: 400 });
  const messages = body.messages.map(item => {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") return null;
    const content = item.content.trim();
    if (!content || content.length > 4000) return null;
    return { role: item.role, content };
  });
  if (messages.some(item => item === null) || messages[messages.length - 1]?.role !== "user") return json({ error: "Formato de mensagem inválido." }, { status: 400 });

  try {
    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${gatewayToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model, temperature: 0.7, max_tokens: 700,
        messages: [
          { role: "system", content: "Você é JARVIS, um assistente virtual em português brasileiro. Seja inteligente, calmo, estratégico, educado e objetivo. Responda com clareza e sem inventar fatos. Ajude com estudos, programação, planejamento e tarefas cotidianas. Não afirme ter executado ações em dispositivos, contas ou serviços. Peça confirmação antes de qualquer ação externa que possa alterar dados. Se não souber, diga isso." },
          ...messages
        ]
      }),
      signal: AbortSignal.timeout(45_000)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("AI Gateway error:", response.status, data?.error?.message || "unknown");
      return json({ error: response.status === 429 ? "O JARVIS atingiu o limite temporário de mensagens. Aguarde um pouco e tente novamente." : "O serviço de IA não respondeu corretamente. Verifique a chave e o modelo configurados." }, { status: 502 });
    }
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return json({ error: "O serviço de IA retornou uma resposta vazia." }, { status: 502 });
    return json({ message: answer.trim() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("JARVIS request failed:", error);
    return json({ error: "Falha de conexão com o serviço de IA. Tente novamente." }, { status: 502 });
  }
}

export async function GET() {
  const configured = Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
  return json({
    status: configured ? "ready" : "needs_auth",
    provider: "Vercel AI Gateway",
    model: process.env.JARVIS_MODEL || "openai/gpt-oss-20b",
    configured
  }, { headers: { "Cache-Control": "no-store" } });
}
