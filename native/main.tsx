import React from "react";
import { createRoot } from "react-dom/client";
import Home from "../app/page";
import "../app/globals.css";

declare global {
  interface Window { JARVIS_API_BASE?: string }
}

window.JARVIS_API_BASE = "https://jarvis-ia-guts-cd80.vercel.app";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode><Home /></React.StrictMode>
);
