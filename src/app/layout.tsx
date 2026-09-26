import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Noto_Sans_Devanagari } from "next/font/google";
import { RegisterServiceWorker } from "@/components/roomly/register-service-worker";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Names and notes come from Telegram and may be in Nepali script
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Roomly",
    template: "%s · Roomly",
  },
  description: "Room Expense Tracker",
  applicationName: "Roomly",
  appleWebApp: {
    capable: true,
    title: "Roomly",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#f4f5f6",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${devanagari.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
