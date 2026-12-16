import type { Metadata } from "next";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "./globals.css";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Providers from "./providers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import MainLayoutWrapper from "@/components/MainLayoutWrapper";

export const metadata: Metadata = {
  title: "XCCM 2 - L'outil de composition de documents",
  description: "XCCM 2 - L'outil de composition de documents",
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Même langue que les textes (voir i18n/request.ts) : à la première visite, sans
  // cookie, elle vient du navigateur. Relire le cookie ici donnerait "fr" sur une page en anglais.
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="font-poppins antialiased" style={{ position: "relative" }}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>
            <Header />
            <MainLayoutWrapper>{children}</MainLayoutWrapper>
            <Footer />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
