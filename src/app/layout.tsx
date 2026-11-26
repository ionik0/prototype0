import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Disha Boardroom · AI advisory board for Indian startups",
  description: "Ask a business question. A Strategist calls the AI executives that fit your stage, and you get one clear verdict.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: "#f5a524",
          colorPrimaryForeground: "#1a1204",
          colorBackground: "#12151c",
          colorForeground: "#eceef3",
          colorMutedForeground: "#a9afbd",
          colorInput: "#171b24",
          colorInputForeground: "#eceef3",
          colorNeutral: "#ffffff",
          colorBorder: "#2e3444",
          borderRadius: "10px",
          fontFamily: "var(--font-inter)",
        },
      }}
    >
      <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
        <body className="min-h-full flex flex-col">{children}</body>
      </html>
    </ClerkProvider>
  );
}
