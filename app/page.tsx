import dynamic from "next/dynamic";

const JarvisClient = dynamic(() => import("./JarvisClient"), {
  ssr: false,
  loading: () => (
    <main className="min-h-screen bg-[#050b13] text-white flex items-center justify-center">
      <p className="text-sm tracking-[0.3em] text-sky-300">INITIALIZING J.A.R.V.I.S...</p>
    </main>
  ),
});

export default function Page() {
  return <JarvisClient />;
}
