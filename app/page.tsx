"use client";

import { useState } from "react";
import {
  Activity, AudioLines, Bot, ChevronDown, Command, Cpu, Menu,
  Mic, Plus, Send, Settings2, ShieldCheck, Sparkles, Zap
} from "lucide-react";

const suggestions = [
  { icon: Sparkles, title: "O que você pode fazer?", text: "Conheça as capacidades do JARVIS" },
  { icon: Cpu, title: "Analisar uma ideia", text: "Transforme uma ideia em um plano" },
  { icon: Command, title: "Ajudar em um projeto", text: "Organize tarefas e código" }
];

export default function Home() {
  const [message, setMessage] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  function submitMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim()) return;
    // A integração com o backend de IA será conectada na próxima etapa.
    setMessage("");
  }

  return (
    <main className="shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Bot size={23} /></div>
          <div><strong>JARVIS</strong><span>INTELLIGENCE SYSTEM</span></div>
        </div>
        <button className="new-chat" onClick={() => setMessage("")}><Plus size={17} /> Nova conversa</button>
        <div className="side-label">SISTEMA</div>
        <div className="side-item active"><Activity size={17} /> Visão geral</div>
        <div className="side-item"><AudioLines size={17} /> Assistente de voz <span className="soon">EM BREVE</span></div>
        <div className="side-item"><Sparkles size={17} /> Explorar recursos</div>
        <div className="side-bottom">
          <div className="status-card"><span className="status-dot" /><div><b>Sistema online</b><small>Interface inicial ativa</small></div></div>
          <div className="side-item"><Settings2 size={17} /> Configurações</div>
          <div className="profile"><div className="profile-avatar">J</div><div><b>Operador</b><small>JARVIS IA</small></div><ChevronDown size={16} /></div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Abrir menu" onClick={() => setMenuOpen(!menuOpen)}><Menu size={20} /></button>
          <div className="breadcrumb">JARVIS <span>/</span> <b>Visão geral</b></div>
          <div className="top-right"><span className="secure"><ShieldCheck size={15} /> AMBIENTE SEGURO</span><button className="icon-button" aria-label="Configurações"><Settings2 size={19} /></button></div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div><div className="eyebrow"><span className="live-dot" /> SISTEMA INICIALIZADO</div><h1>Bom dia, <em>Operador.</em></h1><p>Estou pronto para receber suas instruções.</p></div>
            <div className="date-chip"><Zap size={15} /> JARVIS CORE <span>·</span> V 0.1</div>
          </div>

          <div className="hero-card">
            <div className="hero-grid" />
            <div className="hero-copy"><div className="hero-tag"><Sparkles size={14} /> INTELIGÊNCIA ARTIFICIAL</div><h2>Como posso ajudar<br />hoje?</h2><p>Um centro de comando. Várias possibilidades.<br className="desktop-break" /> Sua próxima ideia começa aqui.</p></div>
            <div className="reactor" aria-label="Núcleo visual do JARVIS"><div className="reactor-ring ring-one" /><div className="reactor-ring ring-two" /><div className="reactor-ring ring-three" /><div className="reactor-core"><Bot size={34} /></div><span className="orbit orbit-a" /><span className="orbit orbit-b" /></div>
            <div className="hero-footer"><span><span className="live-dot" /> NÚCLEO VISUAL ATIVO</span><span>CONEXÃO SEGURA <ShieldCheck size={13} /></span></div>
          </div>

          <div className="section-heading"><div><span className="eyebrow">PONTO DE PARTIDA</span><h3>O que vamos fazer?</h3></div><span className="muted">ESCOLHA UM CAMINHO</span></div>
          <div className="suggestions">{suggestions.map(({ icon: Icon, title, text }) => <button className="suggestion" key={title} onClick={() => setMessage(title)}><span className="suggestion-icon"><Icon size={19} /></span><b>{title}</b><small>{text}</small><span className="suggestion-arrow">↗</span></button>)}</div>

          <div className="composer-wrap"><form className="composer" onSubmit={submitMessage}><button type="button" className="attach" aria-label="Adicionar"><Plus size={19} /></button><input value={message} onChange={e => setMessage(e.target.value)} placeholder="Escreva uma instrução para o JARVIS..." aria-label="Mensagem para o JARVIS" /><button type="button" className="mic-button" aria-label="Voz — em breve" title="Comando de voz em breve"><Mic size={19} /></button><button type="submit" className="send-button" aria-label="Enviar"><Send size={17} /></button></form><div className="composer-note">JARVIS IA · A integração de conversa será ativada na próxima etapa.</div></div>
          <footer className="footer"><span>JARVIS IA <span>© 2026</span></span><span>FEITO PARA PENSAR ALÉM.</span></footer>
        </div>
      </section>
    </main>
  );
}
