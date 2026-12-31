"use client";

import dynamic from "next/dynamic";

const JarvisClient = dynamic(() => import("./JarvisClient"), {
  ssr: false,
  loading: () => (
    <main className="ultron-shell theme-classic" aria-label="Iniciando JARVIS">
      <div className="orb-loading" aria-hidden="true" />
    </main>
  ),
});

export default function JarvisPageClient() {
  return <JarvisClient />;
}
