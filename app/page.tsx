"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Accessibility, AudioLines, Bot, Camera, MessageSquareText, Mic, Plus, Scan, Send, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; content: string };
type RecognitionResult = { transcript: string };
type RecognitionEvent = { results: ArrayLike<ArrayLike<RecognitionResult>> };
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: RecognitionEvent) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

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
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next }) });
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
    <main className={`ultron-shell ${largeText ? "large-text" : ""}`}>
      <header className="ultron-header">
        <div className="ultron-brand"><span>J A R V I S</span><small><i /> Standalone</small></div>
        <nav className="ultron-actions" aria-label="Controles do JARVIS">
          <button aria-label="Aumentar texto" title="Acessibilidade" onClick={() => setLargeText(v => !v)}><Accessibility /></button>
          <button aria-label="Ir para conversa" title="Conversa" onClick={() => inputRef.current?.focus()}><MessageSquareText /></button>
          <button aria-label="Alternar voz das respostas" title={speakReplies ? "Desativar voz" : "Ativar voz"} onClick={() => setSpeakReplies(v => !v)}>{speakReplies ? <SlidersHorizontal /> : <VolumeX />}</button>
        </nav>
      </header>

      <section className="ultron-stage">
        {messages.length === 0 ? (
          <>
            <button className="core-button" aria-label="Toque no núcleo para falar com JARVIS" onClick={toggleVoice}>
              <span className="core-ticks" /><span className="core-web web-a" /><span className="core-web web-b" /><span className="core-web web-c" /><span className="core-web web-d" />
              <span className="core-glow" /><span className="core-star" /><span className="core-particles" />
            </button>
            <div className="tap-hint">{voiceOn ? "Ouvindo seu comando…" : "Toque no núcleo para conversar"}</div>
            <h1>{greeting}, operador.</h1>
          </>
        ) : (
          <section className="ultron-chat" aria-live="polite">
            <div className="chat-title"><span className="mini-live" /> SESSÃO JARVIS <button onClick={newChat}>Nova conversa</button></div>
            {messages.map((item, index) => <article className={`ultron-message ${item.role}`} key={index}><small>{item.role === "assistant" ? "JARVIS" : "VOCÊ"}</small><p>{item.content}</p></article>)}
            {busy && <article className="ultron-message assistant"><small>JARVIS</small><p className="thinking">Processando<span>.</span><span>.</span><span>.</span></p></article>}
            <div ref={bottomRef} />
          </section>
        )}
      </section>

      {messages.length === 0 && <div className="ultron-shortcuts">
        <button onClick={() => setMessage("O que você consegue fazer?")}><Camera /> <span>Conheça o JARVIS</span></button>
        <button onClick={() => setMessage("Ajude-me a organizar minhas tarefas de hoje.")}><Scan /> <span>Organize meu dia</span></button>
      </div>}

      <div className="ultron-bottom">
        <form className="ultron-composer" onSubmit={submitMessage}>
          <button type="button" className="composer-tool" aria-label="Nova conversa" title="Nova conversa" onClick={newChat}><Plus /></button>
          <button type="button" className="composer-tool scan-tool" aria-label="Focar no campo de mensagem" title="Focar no campo" onClick={() => inputRef.current?.focus()}><Scan /></button>
          <input ref={inputRef} value={message} onChange={e => setMessage(e.target.value)} placeholder="Pergunte ao JARVIS" aria-label="Mensagem para o JARVIS" maxLength={4000} />
          {message.trim() ? <button type="submit" className="send-orb" aria-label="Enviar mensagem" disabled={busy}><Send /></button> : <button type="button" className={`send-orb mic-orb ${voiceOn ? "listening" : ""}`} aria-label="Falar com JARVIS" onClick={toggleVoice}><Mic /></button>}
        </form>
        <div className="ultron-notice">{notice || (busy ? "JARVIS está processando…" : "Suas conversas ficam salvas neste dispositivo")}</div>
      </div>
    </main>
  );
}
