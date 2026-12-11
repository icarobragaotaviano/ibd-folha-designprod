// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

/**
 * v0.23.3 (SEO/social): the site was invisible to link previews and barely
 * indexed — no og:image, twitter:card "summary" (text-only card), no
 * canonical, no sitemap. This block fixes all four. metadataBase makes
 * every generated URL (canonical, og:image, sitemap) absolute and correct
 * in production; SITE_URL is the deployed origin (canvix.app).
 */
const SITE_URL =
  process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://ibd-folha-designprod.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Folha DesignProd — Design Digital & Imposição Gráfica · IBD",
    template: "%s — Folha DesignProd",
  },
  description:
    "Folha DesignProd (IBD) une estúdio completo de design digital com criação de artes em milímetros (mm), sangria, pré-impressão e imposição gráfica direta com exportação PDF vetorial.",
  applicationName: "Folha DesignProd",
  keywords: [
    "folha designprod",
    "ibd",
    "imposição gráfica",
    "pré-impressão",
    "design gráfico",
    "editor vetorial",
    "sangria e marcas de corte",
    "pdf vetorial",
    "comunicação visual",
    "produção gráfica",
  ],
  authors: [{ name: "IBD · Impressão & Produção Gráfica" }],
  alternates: { canonical: "/" },
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "Folha DesignProd — Design Digital & Imposição Gráfica · IBD",
    description:
      "Estúdio completo de design digital, criação em milímetros e imposição gráfica direta para produção.",
    siteName: "Folha DesignProd",
    type: "website",
    url: "/",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Folha DesignProd — Design Digital e Imposição Gráfica",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Folha DesignProd — Design Digital & Imposição Gráfica · IBD",
    description:
      "Estúdio completo de design digital, criação em milímetros e imposição gráfica direta.",
    images: ["/og.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f0c419",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* 60-family design font library (Google Fonts) — subset weights for performance */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router root layout applies to all pages */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@400;600;700;800&family=Montserrat:wght@600;700;800;900&family=Space+Grotesk:wght@500;700&family=Oswald:wght@500;700&family=Raleway:wght@400;700&family=Lato:wght@400;700&family=Open+Sans:wght@400;700&family=Nunito:wght@400;700&family=Quicksand:wght@400;700&family=Rubik:wght@400;700&family=Work+Sans:wght@400;700&family=DM+Sans:wght@400;700&family=Josefin+Sans:wght@400;700&family=Barlow:wght@400;700&family=Manrope:wght@400;700&family=Outfit:wght@400;700&family=Figtree:wght@400;700&family=Playfair+Display:wght@400;700;800&family=Abril+Fatface&family=Roboto+Slab:wght@400;700&family=Lora:wght@400;700&family=Merriweather:wght@400;700&family=Libre+Baskerville:wght@400;700&family=EB+Garamond:wght@400;700&family=Cormorant+Garamond:wght@400;700&family=DM+Serif+Display&family=Prata&family=Bitter:wght@400;700&family=Fraunces:wght@400;700&family=Bodoni+Moda:wght@400;700&family=Cinzel:wght@400;700&family=Bebas+Neue&family=Anton&family=Archivo+Black&family=Lobster&family=Alfa+Slab+One&family=Bungee&family=Righteous&family=Ultra&family=Passion+One:wght@400;700&family=Monoton&family=Rye&family=Titan+One&family=Luckiest+Guy&family=Permanent+Marker&family=Pacifico&family=Caveat:wght@400;700&family=Dancing+Script:wght@400;700&family=Great+Vibes&family=Sacramento&family=Satisfy&family=Kaushan+Script&family=Alex+Brush&family=Allura&family=Parisienne&family=Amatic+SC:wght@400;700&family=Shadows+Into+Light&family=Indie+Flower&family=Kalam:wght@400;700&family=DM+Mono:wght@400;500&family=JetBrains+Mono:wght@400;700&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-background text-foreground">
        {/* v0.23.3 (SEO): WebApplication structured data — gives Google a
            machine-readable identity for the app (name, URL, logo, license,
            features) so it can build rich results and entity association.
            Rendered server-side in the layout so every page carries it. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "Folha DesignProd",
              url: SITE_URL,
              applicationCategory: "DesignApplication",
              operatingSystem: "Web",
              description:
                "Estúdio completo de design digital, criação em milímetros com sangria e imposição gráfica direta com PDF vetorial.",
              image: `${SITE_URL}/og.png`,
              logo: `${SITE_URL}/favicon.svg`,
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
              isAccessibleForFree: true,
              featureList:
                "Drag-and-drop editor; millimeter print mode with bleed and safe zone; direct sheet imposition and preflight; 366 templates; PNG, JPG, WebP, SVG, PDF, imposed PDF, PPTX, video and GIF export; AI tools with BYOK; real-time collaboration; MCP server",
              author: { "@type": "Organization", name: "IBD · Impressão & Produção Gráfica" },
              license: "https://opensource.org/licenses/MIT",
              sameAs: ["https://github.com/icarobragaotaviano/ibd-folha-designprod"],
            }),
          }}
        />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
