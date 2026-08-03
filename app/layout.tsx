import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const baseUrl = new URL(`${protocol}://${host}`);
  const description = "Escapa de un templo ancestral en este corredor 3D para navegador.";

  return {
    metadataBase: baseUrl,
    title: "Temple Escape — Aventura 3D",
    description,
    applicationName: "Temple Escape",
    keywords: ["juego 3D", "Three.js", "Temple Escape", "WebGL"],
    openGraph: {
      title: "Temple Escape",
      description,
      type: "website",
      images: [{ url: new URL("/og.png", baseUrl).toString(), width: 1536, height: 1024, alt: "Explorador escapando por un templo iluminado por antorchas" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Temple Escape",
      description,
      images: [new URL("/og.png", baseUrl).toString()],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
