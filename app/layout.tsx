import { APP_NAME } from "@/lib/brand";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource/syne/700.css";
import "@fontsource/syne/800.css";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { Splash } from "@/components/splash";

export const metadata: Metadata = {
  // Absolute links for the share preview image (follows APP_URL, so it moves to amplo.ng with the app).
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  openGraph: { siteName: APP_NAME, type: "website" },
  twitter: { card: "summary_large_image" },
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Write once, post everywhere. Social media made simple for teams of every kind.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff8f0" },
    { media: "(prefers-color-scheme: dark)", color: "#14121f" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // "light" or "dark" if the person picked one in Settings; otherwise follow the phone.
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang="en" data-theme={theme === "light" || theme === "dark" ? theme : undefined}>
      <body>
        <Splash />
        {children}
      </body>
    </html>
  );
}
