"use client";

import { FormEvent, lazy, Suspense, useEffect, useRef, useState } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";

type BackgroundAssistantPlugin = { start(): Promise<void>; stop(): Promise<void>; };
const BackgroundAssistant = registerPlugin<BackgroundAssistantPlugin>("BackgroundAssistant");
type AppIconSwitcherPlugin = { setIcon(options: { theme: "classic" | "ultron" }): Promise<void> };
const AppIconSwitcher = registerPlugin<AppIconSwitcherPlugin>("AppIconSwitcher");
import { AppLauncher } from "@capacitor/app-launcher";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { Accessibility, AudioLines, Camera, MessageSquareText, Mic, Plus, Scan, Send, SlidersHorizontal, Sparkles, X } from "lucide-react";
const Orb3DRenderer = lazy(() => import("../native/Orb3D"));
function Orb3D(props: { color?: string; intensity?: number; animated?: boolean; variant?: string }) {
  return <Suspense fallback={<div className="orb-loading" aria-hidden="true" />}><Orb3DRenderer {...props} /></Suspense>;
}

type ChatMessage = { role: "user" | "assistant"; content: string };
type RecognitionResult = { transcript: string };
type RecognitionEvent = { results: ArrayLike<ArrayLike<RecognitionResult>> };
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: RecognitionEvent) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

function inlineFormat(value: string) {
  return value.split(/(\*\*.*?\*\*|\*[^*]+\*|\x60[^\x60]+\x60)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("\x60") && part.endsWith("\x60")) return <code key={index}>{part.slice(1, -1)}</code>;
    return <span key={index}>{part}</span>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  let listType: "ul" | "ol" | null = null;
  const flush = () => {
    if (!listType || !list.length) return;
    const items = list.map((line, index) => <li key={index}>{inlineFormat(line)}</li>);
    blocks.push(listType === "ul" ? <ul className="message-list" key={blocks.length}>{items}</ul> : <ol className="message-list" key={blocks.length}>{items}</ol>);
    list = []; listType = null;
  };
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) { flush(); return; }
    const bullet = /^(?:[-*•])\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      const nextType = bullet ? "ul" : "ol";
      if (listType && listType !== nextType) flush();
      listType = nextType; list.push((bullet || numbered)![1]); return;
    }
    flush();
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) blocks.push(<h3 className="message-heading" key={index}>{inlineFormat(heading[2])}</h3>);
    else blocks.push(<p key={index}>{inlineFormat(line)}</p>);
  });
  flush();
  return <div className="formatted-message">{blocks}</div>;
}

export default function Home() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [missionMode, setMissionMode] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [backgroundOn, setBackgroundOn] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [notice, setNotice] = useState("");
  const [largeText, setLargeText] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; description: string; detail: string; confirmLabel: string; onConfirm: () => void | Promise<void> } | null>(null);
  const [accent, setAccent] = useState("#258cff");
  const [orbStyle, setOrbStyle] = useState("reactor");
  const [visualTheme, setVisualTheme] = useState<"classic" | "ultron">("classic");
  const [animations, setAnimations] = useState(true);
  const [intensity, setIntensity] = useState(0.8);
  const [aiProvider, setAiProvider] = useState("groq");
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiModel, setAiModel] = useState("");
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem("jarvis-visual-v1") || "{}"); if (saved.accent) setAccent(saved.accent); if (saved.orbStyle) setOrbStyle(saved.orbStyle); if (saved.visualTheme === "ultron" || saved.visualTheme === "classic") setVisualTheme(saved.visualTheme); if (typeof saved.animations === "boolean") setAnimations(saved.animations); if (typeof saved.intensity === "number") setIntensity(saved.intensity); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("jarvis-visual-v1", JSON.stringify({ accent, animations, intensity, orbStyle, visualTheme })); } catch {} }, [accent, animations, intensity, orbStyle, visualTheme]);
  useEffect(() => { const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]'); const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]'); if (icon) icon.href = visualTheme === "ultron" ? "/icon-ultron.svg" : "/icon.svg"; if (manifest) manifest.href = visualTheme === "ultron" ? "/manifest-ultron.webmanifest" : "/manifest.webmanifest"; document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", visualTheme === "ultron" ? "#130304" : "#050b13"); document.title = visualTheme === "ultron" ? "ULTRON" : "J.A.R.V.I.S"; if (Capacitor.isNativePlatform()) void AppIconSwitcher.setIcon({ theme: visualTheme }).catch(() => undefined); }, [visualTheme]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const toggleVoiceRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let lastWakeAt = 0;
    let disposed = false;
    const activateFromWake = () => {
      const now = Date.now();
      if (now - lastWakeAt < 2000) return;
      lastWakeAt = now;
      window.setTimeout(() => { if (!disposed) void toggleVoiceRef.current(); }, 650);
    };
    const listener = App.addListener("appUrlOpen", ({ url }) => {
      if (url.startsWith("jarvis://wake")) activateFromWake();
    });
    void App.getLaunchUrl().then(launch => {
      if (launch?.url?.startsWith("jarvis://wake")) activateFromWake();
    }).catch(() => undefined);
    return () => {
      disposed = true;
      void listener.then(handle => handle.remove());
    };
  }, []);

  useEffect(() => {
    try { const saved = localStorage.getItem("jarvis-chat-v1"); if (saved) setMessages(JSON.parse(saved) as ChatMessage[]); } catch { /* Ignore damaged history. */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("jarvis-chat-v1", JSON.stringify(messages.slice(-40))); } catch { /* Storage may be disabled. */ }
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);
  useEffect(() => () => { recognitionRef.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  async function submitMessage(event?: FormEvent<HTMLFormElement>, override?: string) {
    event?.preventDefault();
    const text = (override ?? message).trim();
    if (!text || busy) return;
    const appMatch = /^(?:jarvis[, ]*)?(?:abra|abrir|abre|inicie|iniciar)\s+(whatsapp|youtube|chrome|spotify|instagram|telegram|google maps|maps)$/i.exec(text);
    if (appMatch && Capacitor.isNativePlatform()) {
      const app = appMatch[1].toLowerCase();
      const packages: Record<string, string> = { whatsapp:"com.whatsapp", youtube:"com.google.android.youtube", chrome:"com.android.chrome", spotify:"com.spotify.music", instagram:"com.instagram.android", telegram:"org.telegram.messenger", "google maps":"com.google.android.apps.maps", maps:"com.google.android.apps.maps" };
      try {
        const result = await AppLauncher.openUrl({ url: packages[app] });
        if (!result.completed) throw new Error("Android não confirmou a abertura.");
        await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
        setMessages(current => [...current, { role:"user" as const, content:text }, { role:"assistant" as const, content:`Abrindo ${appMatch[1]}.` }].slice(-40));
        setMessage(""); setNotice("");
      } catch {
        setMessages(current => [...current, { role:"user" as const, content:text }, { role:"assistant" as const, content:`Não consegui abrir ${appMatch[1]}. Verifique se está instalado.` }].slice(-40));
        setMessage("");
      }
      return;
    }
    const next = [...messages, { role: "user" as const, content: text }].slice(-20);
    setMessages(next); setMessage(""); setNotice(""); setBusy(true);
    try {
      const apiBase = (window as Window & { JARVIS_API_BASE?: string }).JARVIS_API_BASE || "";
      const response = await fetch(`${apiBase}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next, mode: missionMode ? "mission" : "chat", provider: aiProvider, apiKey: aiApiKey, model: aiModel }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não consegui responder agora.");
      const answer = String(data.message || "").trim();
      if (!answer) throw new Error("A resposta veio vazia. Tente novamente.");
      setMessages(current => [...current, { role: "assistant" as const, content: answer }].slice(-40));
      if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
      if (speakReplies && Capacitor.isNativePlatform()) {
        try { await TextToSpeech.stop(); await TextToSpeech.speak({ text: answer, lang: "pt-BR", rate: 0.92, pitch: 0.88, volume: 1, queueStrategy: 0 }); }
        catch { setNotice("Resposta recebida. A voz do Android não está disponível neste aparelho."); }
      } else if (speakReplies && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(answer); utterance.lang = "pt-BR"; utterance.rate = 0.92; utterance.pitch = 0.88;
        window.speechSynthesis.speak(utterance);
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  async function toggleBackground() {
    if (!Capacitor.isNativePlatform()) { setNotice("A escuta da palavra JARVIS está disponível no APK Android."); return; }
    try {
      if (backgroundOn) {
        await BackgroundAssistant.stop();
        setBackgroundOn(false);
        setNotice("Escuta da palavra JARVIS desativada.");
      } else {
        setConfirmDialog({
          title: "Ativar escuta contínua",
          description: "JARVIS ficará atento à palavra-chave.",
          detail: "O Android manterá o microfone em uso para reconhecer “JARVIS”. O serviço de voz do aparelho pode processar áudio fora do aplicativo. Uma notificação persistente indicará quando a escuta estiver ativa. Você pode interrompê-la pelo botão ou pela notificação.",
          confirmLabel: "Ativar microfone",
          onConfirm: async () => {
            try {
              await BackgroundAssistant.start();
              setBackgroundOn(true);
              setNotice("Escuta ativa. O microfone está indicado na notificação; use “Parar escuta” para desligar.");
            } catch {
              setBackgroundOn(false);
              setNotice("Não foi possível iniciar a escuta. Verifique as permissões do microfone e das notificações.");
            }
          }
        });
        return;
      }
    } catch {
      setBackgroundOn(false);
      setNotice("Não foi possível iniciar a escuta. Verifique as permissões do microfone e das notificações.");
    }
  }

  async function toggleVoice() {
    if (voiceOn) {
      try { if (Capacitor.isNativePlatform()) await SpeechRecognition.stop(); else recognitionRef.current?.stop(); } catch {}
      setVoiceOn(false); return;
    }
    if (Capacitor.isNativePlatform()) {
      try {
        const available = await SpeechRecognition.available();
        if (!available.available) { setNotice("Reconhecimento de voz indisponível neste Android."); return; }
        await SpeechRecognition.requestPermissions();
        setVoiceOn(true); setNotice("Ouvindo… fale seu comando.");
        await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
        const result = await SpeechRecognition.start({ language:"pt-BR", maxResults:1, partialResults:false, popup:false });
        const transcript = result.matches?.[0]?.trim();
        if (transcript) await submitMessage(undefined, transcript);
        else setNotice("Não captei uma frase. Tente novamente.");
      } catch (error) { setNotice(error instanceof Error ? error.message : "Falha ao iniciar reconhecimento de voz."); }
      finally { setVoiceOn(false); }
      return;
    }
    const w = window as SpeechWindow;
    const RecognitionConstructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecognitionConstructor) { setNotice("Este navegador não oferece reconhecimento de voz. Você ainda pode digitar."); return; }
    const recognition = new RecognitionConstructor();
    recognition.lang = "pt-BR"; recognition.continuous = false; recognition.interimResults = false;
    recognition.onresult = event => { const transcript = event.results[0]?.[0]?.transcript?.trim(); if (transcript) void submitMessage(undefined, transcript); };
    recognition.onerror = () => { setNotice("Não consegui captar sua voz. Verifique a permissão do microfone."); setVoiceOn(false); };
    recognition.onend = () => setVoiceOn(false);
    recognitionRef.current = recognition;
    try { recognition.start(); setVoiceOn(true); setNotice("Ouvindo… fale seu comando."); } catch { setVoiceOn(false); setNotice("Não foi possível iniciar o microfone."); }
  }

  toggleVoiceRef.current = toggleVoice;

  function newChat() {
    window.speechSynthesis?.cancel(); if (Capacitor.isNativePlatform()) void TextToSpeech.stop().catch(() => undefined); setMessages([]); setMessage(""); setNotice("");
    localStorage.removeItem("jarvis-chat-v1");
  }

  const greeting = new Date().getHours() < 12 ? "Bom dia" : new Date().getHours() < 18 ? "Boa tarde" : "Boa noite";
  // Custom authorization dialogs are rendered in the app shell.
  // Rebuild marker: include the latest holographic confirmation styling in Android.

  return (
    <main className={`ultron-shell confirmation-ui-ready theme-${visualTheme} ${largeText ? "large-text" : ""} ${busy ? "system-thinking" : ""} ${voiceOn ? "system-listening" : ""}`} style={{ "--accent": accent } as React.CSSProperties}>
      <header className="ultron-header">
        <div className="ultron-brand"><span>J A R V I S</span><small><i /> Standalone</small></div>
        <nav className="ultron-actions" aria-label="Controles do JARVIS">
          <button aria-label="Aumentar texto" title="Acessibilidade" onClick={() => setLargeText(v => !v)}><Accessibility /></button>
          <button aria-label={backgroundOn ? "Desativar escuta do JARVIS" : "Ativar escuta do JARVIS"} title={backgroundOn ? "Escuta da palavra JARVIS ativa" : "Ativar escuta da palavra JARVIS"} onClick={toggleBackground}><Mic /></button>
          <button aria-label="Ir para conversa" title="Conversa" onClick={() => inputRef.current?.focus()}><MessageSquareText /></button>
          <button aria-label="Personalizar JARVIS" title="Personalizar" onClick={() => setSettingsOpen(v => !v)}><SlidersHorizontal /></button>
          <button className={`mission-switch ${missionMode ? "active" : ""}`} aria-label={missionMode ? "Desativar Modo Missão" : "Ativar Modo Missão"} aria-pressed={missionMode} title="Modo Missão" onClick={() => setMissionMode(v => !v)}><Sparkles /></button>
        </nav>
      </header>
      {settingsOpen && <section className="jarvis-settings" aria-label="Personalização"><div className="settings-head"><div><span>CONFIGURAÇÕES DO SISTEMA</span><strong>Personalizar JARVIS</strong></div><button onClick={() => setSettingsOpen(false)} aria-label="Fechar"><X /></button></div><div className="settings-group"><span className="settings-label">IDENTIDADE VISUAL</span><div className="theme-choice-grid"><button className={`theme-choice ${visualTheme === "classic" ? "selected" : ""}`} onClick={() => {setVisualTheme("classic");setAccent("#258cff");}} aria-pressed={visualTheme === "classic"}><span className="theme-choice-preview classic-preview"/><b>JARVIS clássico</b><small>Azul holográfico</small></button><button className={`theme-choice ${visualTheme === "ultron" ? "selected" : ""}`} onClick={() => { if (visualTheme !== "ultron") { setConfirmDialog({ title: "Iniciar protocolo ULTRON", description: "A interface será reconfigurada para o núcleo neural.", detail: "Este modo usa efeitos visuais 3D mais intensos. Dependendo do aparelho, pode causar lentidão, aquecimento ou pequenas travadas temporárias. O JARVIS clássico costuma ser mais leve.", confirmLabel: "Ativar ULTRON", onConfirm: () => { setVisualTheme("ultron"); setAccent("#ff3038"); setOrbStyle("reactor"); } }); return; } setVisualTheme("ultron"); setAccent("#ff3038"); setOrbStyle("reactor"); }} aria-pressed={visualTheme === "ultron"}><span className="theme-choice-preview ultron-preview"/><b>ULTRON mode</b><small>Vermelho orgânico</small></button></div><p className="ai-key-note">O tema altera o núcleo, os efeitos, a interface, o ícone e o nome do aplicativo.</p></div><div className="settings-group"><span className="settings-label">ESTILO DA ORB</span><div className="orb-style-grid">{[["reactor","Reator"],["crystal","Cristal"],["atom","Átomo"],["pulse","Pulso"],["holo","Holograma"]].map(([value,name]) => <button key={value} className={`orb-style-option ${orbStyle===value?"selected":""}`} onClick={() => setOrbStyle(value)} aria-pressed={orbStyle===value}><span className={`orb-preview orb-${value}`} style={{"--swatch":accent} as React.CSSProperties}/><b>{name}</b></button>)}</div><span className="settings-label">COR DO NÚCLEO</span><div className="settings-colors">{[["Azul","#258cff"],["Ciano","#31d7e8"],["Violeta","#9b7bff"],["Verde","#48d6a2"],["Âmbar","#ffad55"],["Rubi","#ff557a"],["Gelo","#b9eaff"],["Laranja","#ff884d"]].map(([name,value]) => <button key={value} className={accent===value?"selected":""} style={{"--swatch":value} as React.CSSProperties} onClick={() => setAccent(value)} aria-label={name} title={name}><span /></button>)}</div><div className="settings-range-head"><label htmlFor="orb-intensity">Intensidade dos efeitos</label><output>{Math.round(intensity*100)}%</output></div><input id="orb-intensity" className="settings-range" type="range" min="0.2" max="1" step="0.1" value={intensity} onChange={e => setIntensity(Number(e.target.value))} /></div><div className="settings-group"><span className="settings-label">PROVEDOR DE INTELIGÊNCIA</span><label className="ai-provider-field"><span>Escolher IA</span><select value={aiProvider} onChange={e => {setAiProvider(e.target.value);setAiModel("");}}><optgroup label="GRÁTIS (COM LIMITES)"><option value="groq">Groq — grátis</option><option value="gemini">Google Gemini — grátis</option><option value="openrouter">OpenRouter — modelos grátis</option></optgroup><optgroup label="PAGOS / CRÉDITOS"><option value="openai">OpenAI — pago</option><option value="gateway">Vercel AI Gateway — créditos/uso</option></optgroup></select></label><label className="ai-provider-field"><span>API key {aiProvider==="groq" ? "(opcional se já configurada no servidor)" : ""}</span><input type="password" value={aiApiKey} onChange={e => setAiApiKey(e.target.value)} placeholder="Cole sua chave aqui" autoComplete="off" spellCheck={false} /></label><label className="ai-provider-field"><span>Modelo (opcional)</span><input type="text" value={aiModel} onChange={e => setAiModel(e.target.value)} placeholder={aiProvider==="gemini"?"gemini-2.5-flash":aiProvider==="openai"?"gpt-4.1-mini":aiProvider==="groq"?"openai/gpt-oss-20b":"openai/gpt-oss-20b"} autoComplete="off" /></label><p className="ai-key-note">As opções grátis aparecem primeiro, mas têm cotas e podem ficar temporariamente indisponíveis. OpenRouter usa o roteador openrouter/free, que seleciona modelos gratuitos disponíveis. Confira os limites e as regras de privacidade de cada serviço. Sua chave fica apenas na memória desta sessão e é enviada por HTTPS ao servidor; não é salva no aparelho. Ao recarregar, será necessário inseri-la novamente.</p><button className="settings-reset" onClick={() => {setAiApiKey("");setAiProvider("groq");setAiModel("");}}>Limpar chave e restaurar Groq</button></div><div className="settings-group"><span className="settings-label">EXPERIÊNCIA</span><label className="settings-toggle"><span><b>Animação 3D</b><small>Movimento do núcleo holográfico</small></span><input type="checkbox" checked={animations} onChange={e => setAnimations(e.target.checked)} /></label><label className="settings-toggle"><span><b>Texto ampliado</b><small>Facilita a leitura da conversa</small></span><input type="checkbox" checked={largeText} onChange={e => setLargeText(e.target.checked)} /></label><label className="settings-toggle"><span><b>Voz das respostas</b><small>Ler as respostas em voz alta</small></span><input type="checkbox" checked={speakReplies} onChange={e => setSpeakReplies(e.target.checked)} /></label></div><button className="settings-reset" onClick={() => {setAccent("#258cff");setVisualTheme("classic");setOrbStyle("reactor");setAnimations(true);setIntensity(0.8);setLargeText(false);setSpeakReplies(true);}}>Restaurar padrão</button></section>}
      {confirmDialog && <div className="jarvis-confirm-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setConfirmDialog(null); }}>
        <section className="jarvis-confirm-panel" role="dialog" aria-modal="true" aria-labelledby="jarvis-confirm-title" aria-describedby="jarvis-confirm-description">
          <div className="confirm-orbit"><span /><i /><b /></div>
          <div className="confirm-kicker"><i /> AUTORIZAÇÃO DO OPERADOR</div>
          <h2 id="jarvis-confirm-title">{confirmDialog.title}</h2>
          <p id="jarvis-confirm-description">{confirmDialog.description}</p>
          <div className="confirm-detail">{confirmDialog.detail}</div>
          <div className="confirm-actions">
            <button className="confirm-cancel" onClick={() => setConfirmDialog(null)}>Cancelar</button>
            <button className="confirm-accept" onClick={() => { const action = confirmDialog.onConfirm; setConfirmDialog(null); void action(); }}>{confirmDialog.confirmLabel}<span>↗</span></button>
          </div>
          <div className="confirm-footer">J.A.R.V.I.S · CONTROLE DE ACESSO</div>
        </section>
      </div>}
      <div className="system-ribbon"><span><i /> SISTEMA OPERACIONAL</span><span>{missionMode ? "MODO MISSÃO" : "J.A.R.V.I.S"} <b>{missionMode ? "ON" : "07"}</b></span><span>SESSÃO LOCAL</span></div>

      <section className="ultron-stage command-deck">
        <div className="deck-heading"><div><small>INTERFACE DE COMANDO // 001</small><strong>NÚCLEO DE INTELIGÊNCIA</strong></div><span className="deck-coordinate">BR · ONLINE</span></div>
        {messages.length === 0 ? (
          <>
            <button className="core-button" aria-label="Toque no núcleo para falar com JARVIS" onClick={toggleVoice}>
              <Orb3D color={accent} intensity={intensity} animated={animations} variant={visualTheme === "ultron" ? "ultron" : orbStyle} />
            </button>
            <div className="tap-hint">{voiceOn ? "Canal de voz ativo · ouvindo" : missionMode ? "Modo Missão ativo · descreva seu objetivo" : "Toque no reator para iniciar uma sessão"}</div>
            <h1>{greeting}, operador.</h1>
            <p className="deck-subtitle">{missionMode ? "Defina o objetivo. JARVIS organiza as etapas." : "Sua central de inteligência está pronta."}</p>
          </>
        ) : (
          <>
          <button className="chat-core" aria-label="Falar com JARVIS" onClick={toggleVoice}>
            <Orb3D color={accent} intensity={intensity} animated={animations} variant={visualTheme === "ultron" ? "ultron" : orbStyle} />
          </button>
          <section className="ultron-chat" aria-live="polite">
            <div className="chat-title"><span className="mini-live" /> {missionMode ? "SESSÃO DE MISSÃO" : "SESSÃO JARVIS"} <button onClick={newChat}>Nova conversa</button></div>
            {messages.map((item, index) => <article className={`ultron-message ${item.role}`} key={index}><small>{item.role === "assistant" ? "JARVIS // INTELIGÊNCIA" : "OPERADOR // ENTRADA"}</small><FormattedMessage content={item.content} /></article>)}
            {busy && <article className="ultron-message assistant"><small>JARVIS</small><p className="thinking">Processando<span>.</span><span>.</span><span>.</span></p></article>}
            <div ref={bottomRef} />
          </section>
          </>
        )}
        <div className="deck-status">
          <div className={voiceOn ? "deck-status-item active" : "deck-status-item"}><i /> <span>CANAL DE VOZ</span><b>{voiceOn ? "OUVINDO" : "EM ESPERA"}</b></div>
          <div className={busy ? "deck-status-item active" : "deck-status-item"}><i /> <span>PROCESSAMENTO</span><b>{busy ? "ATIVO" : "DISPONÍVEL"}</b></div>
          <div className={backgroundOn ? "deck-status-item active" : "deck-status-item"}><i /> <span>PALAVRA-CHAVE</span><b>{backgroundOn ? "ESCUTANDO" : "DESATIVADA"}</b></div>
        </div>
      </section>

      {messages.length === 0 && <div className="ultron-shortcuts">
        <button onClick={() => setMessage("Apresente suas capacidades e como posso usar você.")}><Camera /> <span>Explorar sistemas</span></button>
        <button onClick={() => setMessage("Ajude-me a planejar meu dia com prioridades claras.")}><Scan /> <span>Planejar missão</span></button>
        <button onClick={() => setMessage("Explique um assunto difícil de forma simples e visual.")}><AudioLines /> <span>Análise inteligente</span></button>
      </div>}

      <div className="ultron-bottom">
        <form className="ultron-composer" onSubmit={submitMessage}>
          <button type="button" className="composer-tool" aria-label="Nova conversa" title="Nova conversa" onClick={newChat}><Plus /></button>
          <button type="button" className="composer-tool scan-tool" aria-label="Focar no campo de mensagem" title="Focar no campo" onClick={() => inputRef.current?.focus()}><Scan /></button>
          <input ref={inputRef} value={message} onChange={e => setMessage(e.target.value)} placeholder={missionMode ? "Descreva o objetivo da missão…" : "Pergunte ao JARVIS"} aria-label="Mensagem para o JARVIS" maxLength={4000} />
          {message.trim() ? <button type="submit" className="send-orb" aria-label="Enviar mensagem" disabled={busy}><Send /></button> : <button type="button" className={`send-orb mic-orb ${voiceOn ? "listening" : ""}`} aria-label="Falar com JARVIS" onClick={toggleVoice}><Mic /></button>}
        </form>
        <div className="ultron-notice"><span className="notice-pulse" /> {notice || (busy ? "JARVIS está processando…" : "Canal criptográfico local · Conversas salvas neste dispositivo")}</div>
      </div>
    </main>
  );
}
