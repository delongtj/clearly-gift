import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Footer from "@/components/Footer";
import PostHogAuthSync from "@/components/PostHogAuthSync";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    template: '%s | clearly.gift - Share your wishlist. Keep the surprise.',
    default: 'clearly.gift - Share your wishlist. Keep the surprise.',
  },
  description: "Create beautiful, clutter-free wish lists where friends and family can view and claim gifts - no sign-up required.",
  keywords: ["wishlist", "gift list", "gift sharing", "presents", "birthday", "holidays", "wedding registry"],
  authors: [{ name: "clearly.gift" }],
  creator: "clearly.gift",
  publisher: "clearly.gift",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: '/favicon.ico',
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://clearly.gift'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: '/',
    title: 'clearly.gift - Share your wishlist. Keep the surprise.',
    description: "Create beautiful, clutter-free wish lists where friends and family can view and claim gifts - no sign-up required.",
    siteName: 'clearly.gift',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'clearly.gift - Share your wishlist. Keep the surprise.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'clearly.gift - Share your wishlist. Keep the surprise.',
    description: "Create beautiful, clutter-free wish lists where friends and family can view and claim gifts - no sign-up required.",
    images: ['/og.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased flex flex-col min-h-screen`}
      >
        <PostHogAuthSync />
        {children}
        <Footer />
      </body>
    </html>
  );
}
