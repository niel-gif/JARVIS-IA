export const runtime = "nodejs";

type Message = { role: "user" | "assistant"; content: string };
type AssistantMode = "chat" | "mission";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
function json(data: unknown, init: ResponseInit = {}) {
  return Response.json(data, { ...init, headers: { ...corsHeaders, ...(init.headers || {}) } });
}
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

const recentRequests = new Map<string, { count: number; resetAt: number }>();
function allowed(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const current = recentRequests.get(forwarded);
  if (!current || current.resetAt < now) {
    recentRequests.set(forwarded, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (current.count >= 12) return false;
  current.count += 1;
  return true;
}

function validMessages(input: unknown): Message[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 20) return null;
  const result: Message[] = [];
  for (const item of input) {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") return null;
    const content = item.content.trim();
    if (!content || content.length > 4000) return null;
    result.push({ role: item.role, content });
  }
  return result[result.length - 1]?.role === "user" ? result : null;
}

const basePrompt = `Você é JARVIS, um assistente de inteligência geral em português brasileiro. Seja natural, preciso, estratégico, educado e objetivo. Ajude com pesquisa, estudos, programação, matemática, análise, escrita, planejamento e tarefas cotidianas. Quando precisar de informação atual, pesquise na web usando as ferramentas disponíveis em vez de inventar. Para cálculos, análise numérica ou código executável, use o ambiente de execução quando útil. Distinga fatos verificados de estimativas. Nunca diga que executou uma ação externa se ela não foi realmente executada e confirmada. Não afirme que controla o celular, arquivos ou contas sem uma integração real. Proteja dados pessoais; nunca solicite senhas, tokens ou chaves secretas. Peça confirmação antes de ações que enviem mensagens, alterem ou apaguem dados, façam compras ou compartilhem informações. Se uma capacidade não estiver conectada, explique exatamente o que falta e ofereça a alternativa possível.`;

const missionPrompt = ` MODO MISSÃO: receba o pedido como um objetivo a concluir. Identifique o resultado, planeje etapas, execute as tarefas que as ferramentas realmente permitem e acompanhe o progresso. Use pesquisa e execução de código quando forem úteis. Não pergunte a cada etapa se já houver dados suficientes. Faça uma pergunta objetiva somente quando faltar informação essencial. Antes de ações externas sensíveis, apresente o que será feito e aguarde confirmação. Nunca simule cliques, instalações, controle de aparelho, envios ou alterações. Ao final, informe o que foi concluído, o que foi verificado e o que depende de permissão ou integração ausente.`;

export async function POST(request: Request) {
  if (!allowed(request)) return json({ error: "Muitas mensagens em pouco tempo. Aguarde um minuto e tente novamente." }, { status: 429 });
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 100_000) return json({ error: "A mensagem excede o limite permitido." }, { status: 413 });

  let body: { messages?: unknown; mode?: AssistantMode };
  try { body = await request.json(); } catch { return json({ error: "Pedido inválido." }, { status: 400 }); }
  if (body.mode !== undefined && body.mode !== "chat" && body.mode !== "mission") {
    return json({ error: "Modo de operação inválido." }, { status: 400 });
  }
  const messages = validMessages(body.messages);
  if (!messages) return json({ error: "Formato inválido. Envie até 20 mensagens válidas e termine com uma mensagem do usuário." }, { status: 400 });

  const mode = body.mode || "chat";
  const system = basePrompt + (mode === "mission" ? missionPrompt : "");
  const model = process.env.JARVIS_MODEL || "openai/gpt-oss-20b";
  const groqKey = process.env.GROQ_API_KEY;
  const gatewayToken = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;

  try {
    let endpoint: string;
    let token: string;
    let provider: string;
    const requestBody: Record<string, unknown> = {
      model,
      temperature: 0.7,
      max_tokens: 1800,
      messages: [{ role: "system", content: system }, ...messages],
    };

    if (groqKey) {
      endpoint = "https://api.groq.com/openai/v1/chat/completions";
      token = groqKey;
      provider = "Groq";
      if (model === "openai/gpt-oss-20b" || model === "openai/gpt-oss-120b") {
        requestBody.tools = [{ type: "browser_search" }, { type: "code_interpreter" }];
      }
    } else if (gatewayToken) {
      endpoint = "https://ai-gateway.vercel.sh/v1/chat/completions";
      token = gatewayToken;
      provider = "Vercel AI Gateway";
    } else {
      return json({ error: "Nenhuma credencial de IA está configurada. Configure GROQ_API_KEY ou a autenticação do Vercel AI Gateway no servidor." }, { status: 503 });
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(90_000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error(`${provider} error:`, response.status, data?.error?.message || "unknown");
      return json({
        error: response.status === 429
          ? "O serviço de IA atingiu o limite temporário. Aguarde um pouco e tente novamente."
          : "O serviço de IA não respondeu corretamente. Verifique o modelo e as credenciais configuradas.",
      }, { status: response.status === 429 ? 429 : 502 });
    }
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return json({ error: "O serviço de IA retornou uma resposta vazia." }, { status: 502 });
    }
    return json({ message: answer.trim(), provider }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("JARVIS request failed:", error);
    return json({ error: "Falha de conexão com o serviço de IA. Tente novamente." }, { status: 502 });
  }
}

export async function GET() {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY);
  const gatewayConfigured = Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
  return json({
    status: groqConfigured || gatewayConfigured ? "ready" : "needs_auth",
    provider: groqConfigured ? "Groq" : gatewayConfigured ? "Vercel AI Gateway" : "not_configured",
    model: process.env.JARVIS_MODEL || "openai/gpt-oss-20b",
    tools: groqConfigured && (process.env.JARVIS_MODEL || "openai/gpt-oss-20b").startsWith("openai/gpt-oss-")
      ? ["browser_search", "code_interpreter"]
      : [],
    groqConfigured,
    gatewayConfigured,
  }, { headers: { "Cache-Control": "no-store" } });
}
