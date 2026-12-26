import type { Metadata, Viewport } from "next";
import { Geist, Newsreader } from "next/font/google";
import { SessionProvider } from "@/components/Session";
import { SITE_NAME } from "@/lib/brand";
import "./globals.css";

const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist" });
const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  // Thinner strokes in the large titles.
  axes: ["opsz"],
  variable: "--font-newsreader",
});

const description =
  "Hackathons, conferences, meetups and CTFs in every country, on one map. Pick a country and see what is coming up.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3010"),
  title: { default: `${SITE_NAME}, tech events around the world`, template: `%s | ${SITE_NAME}` },
  description,
  openGraph: { siteName: SITE_NAME, type: "website", description },
};

export const viewport: Viewport = { themeColor: "#2457f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${newsreader.variable}`}>
      <body className="bg-white font-sans text-ink antialiased">
        <a
          href="#content"
          className="fixed top-2 left-2 z-50 -translate-y-20 rounded-full bg-ink px-5 py-2.5 font-medium text-white focus:translate-y-0"
        >
          Skip to content
        </a>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
