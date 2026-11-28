import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kernvex",
  description:
    "Compile natural language developer intent into strictly typed Linux capability manifests and enforce with eBPF runtime simulation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased bg-zinc-950 text-zinc-100">
      <body className="min-h-full flex flex-col font-sans bg-zinc-950 text-zinc-100 selection:bg-zinc-700 selection:text-white">
        {children}
      </body>
    </html>
  );
}
