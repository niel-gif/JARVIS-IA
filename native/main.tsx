import React from "react";
import { createRoot } from "react-dom/client";
import Home from "../app/JarvisClient";
import "../app/globals.css";

declare global { interface Window { JARVIS_API_BASE?: string } }

class StartupBoundary extends React.Component<{children: React.ReactNode}, {failed: boolean}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("JARVIS startup error", error); }
  render() {
    if (this.state.failed) return <main style={{minHeight:"100dvh",background:"#020712",color:"#d8efff",display:"grid",placeItems:"center",padding:24,fontFamily:"Arial,sans-serif",textAlign:"center"}}><section><h1>JARVIS</h1><p>Falha ao iniciar a interface.</p><p>Feche e abra o aplicativo novamente.</p></section></main>;
    return this.props.children;
  }
}
window.JARVIS_API_BASE = "https://jarvis-ia-guts-cd80.vercel.app";
const root = document.getElementById("root");
if (root) createRoot(root).render(<StartupBoundary><Home /></StartupBoundary>);
else document.body.innerHTML = '<main style="background:#020712;color:#d8efff;min-height:100vh;display:grid;place-items:center;font:16px Arial">JARVIS: elemento raiz não encontrado.</main>';
