import type { Metadata } from "next";
import { Cinzel, Libre_Baskerville } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "700", "900"],
});

const libreBaskerville = Libre_Baskerville({
  variable: "--font-libre-baskerville",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_TITLE} | Indicadores de la economía argentina`,
    template: "%s | Monitorcillo",
  },
  description: 'Indicadores económicos de Argentina: inflación (IPC), dólar, reservas del BCRA, PBI, deuda, empleo y más, con datos oficiales actualizados.',
  openGraph: { type: "website", locale: "es_AR", siteName: SITE_TITLE, images: ["/og.png?v=2"] },
  twitter: { card: "summary_large_image", images: ["/og.png?v=2"] },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${cinzel.variable} ${libreBaskerville.variable}`}>
      <body className={`${cinzel.variable} ${libreBaskerville.variable} antialiased`}>
        {children}
        <footer className="px-4 py-5 text-center text-xs font-bold tracking-widest text-imperial-cyan sm:text-sm">
          <a
            href="https://github.com/Fierillo/monitorcillo"
            target="_blank"
            rel="noreferrer"
            className="text-imperial-gold transition-colors hover:text-imperial-ivory focus-visible:text-imperial-ivory"
          >
            Monitorcillo
          </a>{' '}
          fue hecho con amor por{' '}
          <a
            href="https://github.com/Fierillo"
            target="_blank"
            rel="noreferrer"
            className="text-imperial-gold transition-colors hover:text-imperial-ivory focus-visible:text-imperial-ivory"
          >
            Fierillo
          </a>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
