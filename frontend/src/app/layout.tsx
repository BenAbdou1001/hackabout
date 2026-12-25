import type { Metadata, Viewport } from "next";
import { Inter, National_Park } from "next/font/google";
import { SessionProvider } from "@/components/Session";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });
const nationalPark = National_Park({
  subsets: ["latin", "latin-ext"],
  weight: "700",
  variable: "--font-national-park",
});

const description =
  "Hackathons, conferences, meetups and CTFs in every country, on one map. Pick a country and see what is coming up.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3010"),
  title: { default: "HackGlobe, tech events around the world", template: "%s | HackGlobe" },
  description,
  openGraph: { siteName: "HackGlobe", type: "website", description },
};

export const viewport: Viewport = { themeColor: "#dde2e0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${nationalPark.variable}`}>
      <body className="bg-white font-sans text-ink antialiased">
        <a
          href="#content"
          className="fixed top-2 left-2 z-50 -translate-y-20 rounded-lg bg-ink px-5 py-2.5 font-medium text-white focus:translate-y-0"
        >
          Skip to content
        </a>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
