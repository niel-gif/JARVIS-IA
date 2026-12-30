"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Activity, AudioLines, Bot, ChevronDown, Command, Cpu, Menu, Mic, Plus, Send, Settings2, ShieldCheck, Sparkles, Volume2, VolumeX, Zap } from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; content: string };
type RecognitionResult = { transcript: string };
type RecognitionEvent = { results: ArrayLike<ArrayLike<RecognitionResult>> };
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: RecognitionEvent) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

const suggestions = [
  { icon: Sparkles, title: "O que você pode fazer?", text: "Conheça as capacidades do JARVIS" },
  { icon: Cpu, title: "Analisar uma ideia", text: "Transforme uma ideia em um plano" },
  { icon: Command, title: "Ajudar em um projeto", text: "Organize tarefas e código" }
];

export default function Home() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [notice, setNotice] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<Recognition | null>(null);

  useEffect(() => {
    try { const saved = localStorage.getItem("jarvis-chat-v1"); if (saved) setMessages(JSON.parse(saved) as ChatMessage[]); }
    catch { /* Ignore damaged local history. */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("jarvis-chat-v1", JSON.stringify(messages.slice(-40))); } catch { /* Storage may be disabled. */ }
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);
  useEffect(() => () => { recognitionRef.current?.stop(); window.speechSynthesis?.cancel(); }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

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
    if (!RecognitionConstructor) { setNotice("Este navegador não oferece reconhecimento de voz. Você ainda pode digitar e ouvir as respostas."); return; }
    const recognition = new RecognitionConstructor();
    recognition.lang = "pt-BR"; recognition.continuous = false; recognition.interimResults = false;
    recognition.onresult = event => { const transcript = event.results[0]?.[0]?.transcript?.trim(); if (transcript) { setMessage(transcript); void submitMessage(undefined, transcript); } };
    recognition.onerror = () => { setNotice("Não consegui captar sua voz. Verifique a permissão do microfone."); setVoiceOn(false); };
    recognition.onend = () => setVoiceOn(false);
    recognitionRef.current = recognition;
    try { recognition.start(); setVoiceOn(true); setNotice("Ouvindo… fale seu comando."); }
    catch { setVoiceOn(false); setNotice("Não foi possível iniciar o microfone."); }
  }

  function newChat() {
    window.speechSynthesis?.cancel(); setMenuOpen(false); setMessages([]); setMessage(""); setNotice("");
    localStorage.removeItem("jarvis-chat-v1");
  }

  return (
    <main className="shell">
      <aside id="jarvis-sidebar" className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Bot size={23} /></div><div><strong>JARVIS</strong><span>INTELLIGENCE SYSTEM</span></div></div>
        <button className="new-chat" onClick={newChat}><Plus size={17} /> Nova conversa</button>
        <div className="side-label">SISTEMA</div>
        <div className="side-item active"><Activity size={17} /> Visão geral</div>
        <div className="side-item"><AudioLines size={17} /> Assistente de voz <span className="soon">BETA</span></div>
        <div className="side-item"><Sparkles size={17} /> Explorar recursos</div>
        <div className="side-bottom">
          <div className="status-card"><span className="status-dot" /><div><b>Interface carregada</b><small>Aguardando comandos</small></div></div>
          <button className="side-item settings-item" onClick={() => setSpeakReplies(v => !v)}><Settings2 size={17} /> Voz nas respostas <span className="soon">{speakReplies ? "ON" : "OFF"}</span></button>
          <div className="profile"><div className="profile-avatar">J</div><div><b>Operador</b><small>JARVIS IA</small></div><ChevronDown size={16} /></div>
        </div>
      </aside>
      {menuOpen && <button className="sidebar-backdrop" aria-label="Fechar menu" onClick={() => setMenuOpen(false)} />}
      <section className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={menuOpen} aria-controls="jarvis-sidebar" onClick={() => setMenuOpen(!menuOpen)}><Menu size={20} /></button>
          <div className="breadcrumb">JARVIS <span>/</span> <b>Centro de comando</b></div>
          <div className="top-right"><span className="secure"><ShieldCheck size={15} /> CONEXÃO PROTEGIDA</span><button className="icon-button" aria-label="Alternar leitura em voz alta" onClick={() => setSpeakReplies(v => !v)}>{speakReplies ? <Volume2 size={19} /> : <VolumeX size={19} />}</button></div>
        </header>
        <div className="content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot" /> SISTEMA INICIALIZADO</div><h1>{new Date().getHours() < 12 ? "Bom dia" : new Date().getHours() < 18 ? "Boa tarde" : "Boa noite"}, <em>Operador.</em></h1><p>Seu centro de comando está pronto.</p></div><div className="date-chip"><Zap size={15} /> JARVIS CORE <span>·</span> V 0.2</div></div>
          {messages.length === 0 ? <div className="hero-card"><div className="hero-grid" /><div className="hero-copy"><div className="hero-tag"><Sparkles size={14} /> INTELIGÊNCIA ARTIFICIAL</div><h2>Como posso ajudar<br />hoje?</h2><p>Um centro de comando. Várias possibilidades.<br className="desktop-break" /> Sua próxima ideia começa aqui.</p></div><div className="reactor" aria-label="Núcleo visual do JARVIS"><div className="reactor-ring ring-one" /><div className="reactor-ring ring-two" /><div className="reactor-ring ring-three" /><div className="reactor-core"><Bot size={34} /></div><span className="orbit orbit-a" /><span className="orbit orbit-b" /></div><div className="hero-footer"><span><span className="live-dot" /> NÚCLEO VISUAL ATIVO</span><span>PRONTO PARA COMANDOS <ShieldCheck size={13} /></span></div></div> : <section className="chat-panel" aria-live="polite"><div className="chat-heading"><div><span className="eyebrow">SESSÃO ATUAL</span><h2>Conversa com JARVIS</h2></div><button className="clear-chat" onClick={newChat}>Limpar conversa</button></div>{messages.map((item, index) => <div className={`message-row ${item.role}`} key={index}><div className="message-avatar">{item.role === "assistant" ? <Bot size={17} /> : "O"}</div><div className="message-body"><span>{item.role === "assistant" ? "JARVIS" : "VOCÊ"}</span><p>{item.content}</p></div></div>)}{busy && <div className="message-row assistant"><div className="message-avatar"><Bot size={17} /></div><div className="message-body"><span>JARVIS</span><p className="typing">Processando solicitação<span>.</span><span>.</span><span>.</span></p></div></div>}<div ref={bottomRef} /></section>}
          {messages.length === 0 && <><div className="section-heading"><div><span className="eyebrow">PONTO DE PARTIDA</span><h3>O que vamos fazer?</h3></div><span className="muted">ESCOLHA UM CAMINHO</span></div><div className="suggestions">{suggestions.map(({ icon: Icon, title, text }) => <button className="suggestion" key={title} onClick={() => setMessage(title)}><span className="suggestion-icon"><Icon size={19} /></span><b>{title}</b><small>{text}</small><span className="suggestion-arrow">↗</span></button>)}</div></>}
          <div className="composer-wrap"><form className="composer" onSubmit={submitMessage}><button type="button" className="attach" aria-label="Nova conversa" onClick={newChat}><Plus size={19} /></button><input value={message} onChange={e => setMessage(e.target.value)} placeholder="Escreva uma instrução para o JARVIS..." aria-label="Mensagem para o JARVIS" maxLength={4000} /><button type="button" className={`mic-button ${voiceOn ? "listening" : ""}`} aria-label="Falar com JARVIS" title="Falar com JARVIS" onClick={toggleVoice}><Mic size={19} /></button><button type="submit" className="send-button" aria-label="Enviar" disabled={busy || !message.trim()}><Send size={17} /></button></form><div className="composer-note">{notice || "Suas conversas ficam salvas localmente neste navegador."}</div></div>
          <footer className="footer"><span>JARVIS IA <span>© 2026</span></span><span>FEITO PARA PENSAR ALÉM.</span></footer>
        </div>
      </section>
    </main>
  );
}
