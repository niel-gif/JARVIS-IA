"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Accessibility, AudioLines, Bot, Camera, MessageSquareText, Mic, Plus, Scan, Send, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";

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
  const [voiceOn, setVoiceOn] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [notice, setNotice] = useState("");
  const [largeText, setLargeText] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<Recognition | null>(null);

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
    const next = [...messages, { role: "user" as const, content: text }].slice(-20);
    setMessages(next); setMessage(""); setNotice(""); setBusy(true);
    try {
      const apiBase = (window as Window & { JARVIS_API_BASE?: string }).JARVIS_API_BASE || "";
      const response = await fetch(`${apiBase}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não consegui responder agora.");
      const answer = String(data.message || "").trim();
      if (!answer) throw new Error("A resposta veio vazia. Tente novamente.");
      setMessages(current => [...current, { role: "assistant" as const, content: answer }].slice(-40));
      if (speakReplies && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(answer); utterance.lang = "pt-BR"; utterance.rate = 1;
        window.speechSynthesis.speak(utterance);
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  function toggleVoice() {
    if (voiceOn) { recognitionRef.current?.stop(); setVoiceOn(false); return; }
    const w = window as SpeechWindow;
    const RecognitionConstructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecognitionConstructor) { setNotice("Este navegador não oferece reconhecimento de voz. Você ainda pode digitar."); return; }
    const recognition = new RecognitionConstructor();
    recognition.lang = "pt-BR"; recognition.continuous = false; recognition.interimResults = false;
    recognition.onresult = event => { const transcript = event.results[0]?.[0]?.transcript?.trim(); if (transcript) void submitMessage(undefined, transcript); };
    recognition.onerror = () => { setNotice("Não consegui captar sua voz. Verifique a permissão do microfone."); setVoiceOn(false); };
    recognition.onend = () => setVoiceOn(false);
    recognitionRef.current = recognition;
    try { recognition.start(); setVoiceOn(true); setNotice("Ouvindo… fale seu comando."); }
    catch { setVoiceOn(false); setNotice("Não foi possível iniciar o microfone."); }
  }

  function newChat() {
    window.speechSynthesis?.cancel(); setMessages([]); setMessage(""); setNotice("");
    localStorage.removeItem("jarvis-chat-v1");
  }

  const greeting = new Date().getHours() < 12 ? "Bom dia" : new Date().getHours() < 18 ? "Boa tarde" : "Boa noite";

  return (
    <main className={`ultron-shell ${largeText ? "large-text" : ""} ${busy ? "system-thinking" : ""} ${voiceOn ? "system-listening" : ""}`}>
      <header className="ultron-header">
        <div className="ultron-brand"><span>J A R V I S</span><small><i /> Standalone</small></div>
        <nav className="ultron-actions" aria-label="Controles do JARVIS">
          <button aria-label="Aumentar texto" title="Acessibilidade" onClick={() => setLargeText(v => !v)}><Accessibility /></button>
          <button aria-label="Ir para conversa" title="Conversa" onClick={() => inputRef.current?.focus()}><MessageSquareText /></button>
          <button aria-label="Alternar voz das respostas" title={speakReplies ? "Desativar voz" : "Ativar voz"} onClick={() => setSpeakReplies(v => !v)}>{speakReplies ? <SlidersHorizontal /> : <VolumeX />}</button>
        </nav>
      </header>
      <div className="system-ribbon"><span><i /> SISTEMA OPERACIONAL</span><span>J.A.R.V.I.S <b>07</b></span><span>SESSÃO LOCAL</span></div>

      <section className="ultron-stage command-deck">
        <div className="deck-heading"><div><small>INTERFACE DE COMANDO // 001</small><strong>NÚCLEO DE INTELIGÊNCIA</strong></div><span className="deck-coordinate">BR · ONLINE</span></div>
        {messages.length === 0 ? (
          <>
            <button className="core-button" aria-label="Toque no núcleo para falar com JARVIS" onClick={toggleVoice}>
              <span className="core-ticks" />
              <svg className="core-mesh" viewBox="0 0 400 400" aria-hidden="true">
                <g className="mesh-lines">
                  <path d="M48 145 C90 58 160 42 214 82 S330 84 350 164 S307 310 224 335 S65 302 48 222 S85 130 148 144 S264 223 329 178" />
                  <path d="M72 95 C126 132 91 214 151 255 S251 352 300 276 S289 141 223 119 S107 177 90 246" />
                  <path d="M112 55 C158 116 245 76 276 131 S250 229 318 259 S255 345 186 315 S115 251 57 277" />
                  <path d="M54 190 C122 164 139 72 202 66 S260 143 345 112 M72 302 C135 270 176 329 224 292 S271 197 352 211" />
                  <path d="M135 45 C112 112 174 135 151 190 S74 257 117 325 M277 55 C226 112 300 157 258 205 S185 277 236 350" />
                  <path d="M46 235 C111 206 109 126 174 117 S266 161 286 219 S240 296 177 284 S93 236 64 168" />
                  <path d="M86 82 C153 93 184 173 241 155 S296 89 330 145 S292 253 229 260 S132 218 86 282" />
                  <path d="M63 157 C122 196 170 45 232 91 S272 183 341 191 M74 260 C140 222 182 349 246 304 S274 236 326 286" />
                  <path d="M105 340 C146 275 96 219 145 174 S243 119 269 68 M313 74 C257 130 326 177 282 235 S190 267 164 337" />
                  <path d="M48 188 C103 105 163 110 200 160 S268 247 351 232 M59 120 C122 164 117 286 192 302 S293 254 339 305" />
                  <path d="M130 62 C176 102 119 153 184 196 S285 190 302 249 S230 329 178 292 S135 207 91 194" />
                  <path d="M70 285 C112 319 153 243 206 251 S283 323 324 260 M88 110 C145 49 211 144 254 105 S306 78 335 125" />
                </g>
                <g className="mesh-fine">
                  <path d="M54 170 Q155 30 260 112 T347 232 Q248 362 130 286 T54 170Z" />
                  <path d="M78 250 Q145 75 270 95 T322 265 Q210 335 78 250Z" />
                  <path d="M90 105 Q220 195 310 120 M65 225 Q180 155 338 275 M135 55 Q200 210 260 345 M320 70 Q190 170 85 330" />
                </g>
                <g className="mesh-nodes">
                  <circle cx="93" cy="119" r="2"/><circle cx="147" cy="83" r="2"/><circle cx="282" cy="105" r="2"/><circle cx="329" cy="183" r="2"/><circle cx="285" cy="292" r="2"/><circle cx="164" cy="321" r="2"/><circle cx="72" cy="245" r="2"/><circle cx="213" cy="145" r="2"/>
                </g>
              </svg>
              <span className="core-glow" /><span className="core-star" /><span className="core-particles" />
            </button>
            <div className="tap-hint">{voiceOn ? "Canal de voz ativo · ouvindo" : "Toque no reator para iniciar uma sessão"}</div>
            <h1>{greeting}, operador.</h1>
            <p className="deck-subtitle">Sua central de inteligência está pronta.</p>
          </>
        ) : (
          <>
          <button className="chat-core" aria-label="Falar com JARVIS" onClick={toggleVoice}>
            <span className="chat-core-orbit" /><span className="chat-core-glow" /><span className="chat-core-star" />
          </button>
          <section className="ultron-chat" aria-live="polite">
            <div className="chat-title"><span className="mini-live" /> SESSÃO JARVIS <button onClick={newChat}>Nova conversa</button></div>
            {messages.map((item, index) => <article className={`ultron-message ${item.role}`} key={index}><small>{item.role === "assistant" ? "JARVIS // INTELIGÊNCIA" : "OPERADOR // ENTRADA"}</small><FormattedMessage content={item.content} /></article>)}
            {busy && <article className="ultron-message assistant"><small>JARVIS</small><p className="thinking">Processando<span>.</span><span>.</span><span>.</span></p></article>}
            <div ref={bottomRef} />
          </section>
          </>
        )}
        <div className="deck-status">
          <div className={voiceOn ? "deck-status-item active" : "deck-status-item"}><i /> <span>CANAL DE VOZ</span><b>{voiceOn ? "OUVINDO" : "EM ESPERA"}</b></div>
          <div className={busy ? "deck-status-item active" : "deck-status-item"}><i /> <span>PROCESSAMENTO</span><b>{busy ? "ATIVO" : "DISPONÍVEL"}</b></div>
          <div className="deck-status-item"><i /> <span>HISTÓRICO</span><b>LOCAL</b></div>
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
          <input ref={inputRef} value={message} onChange={e => setMessage(e.target.value)} placeholder="Pergunte ao JARVIS" aria-label="Mensagem para o JARVIS" maxLength={4000} />
          {message.trim() ? <button type="submit" className="send-orb" aria-label="Enviar mensagem" disabled={busy}><Send /></button> : <button type="button" className={`send-orb mic-orb ${voiceOn ? "listening" : ""}`} aria-label="Falar com JARVIS" onClick={toggleVoice}><Mic /></button>}
        </form>
        <div className="ultron-notice"><span className="notice-pulse" /> {notice || (busy ? "JARVIS está processando…" : "Canal criptográfico local · Conversas salvas neste dispositivo")}</div>
      </div>
    </main>
  );
}
