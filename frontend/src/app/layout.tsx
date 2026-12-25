import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { SessionProvider } from "@/components/Session";
import { SITE_NAME } from "@/lib/brand";
import "./globals.css";

const schibsted = Schibsted_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-schibsted",
});

const description =
  "Hackathons, conferences, meetups and CTFs in every country, on one map. Pick a country and see what is coming up.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3010"),
  title: { default: `${SITE_NAME}, tech events around the world`, template: `%s | ${SITE_NAME}` },
  description,
  openGraph: { siteName: SITE_NAME, type: "website", description },
};

export const viewport: Viewport = { themeColor: "#dde2e0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={schibsted.variable}>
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
