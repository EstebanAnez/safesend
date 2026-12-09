import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Inter, Inter_Tight, JetBrains_Mono } from 'next/font/google';
import '@coinbase/cds-icons/fonts/web/icon-font.css';
import '@coinbase/cds-web/defaultFontStyles';
import '@coinbase/cds-web/globalStyles';
import '../../SafeSend-brand/brand-tokens.css';
import './brand-fonts.css';
import './reduced-motion.css';
import { AppProviders } from './providers';

// Brand type (SafeSend-brand/README.md): Inter Tight for headlines, Inter for body text,
// JetBrains Mono for addresses. Self-hosted by next/font, so no request goes to Google at runtime.
const display = Inter_Tight({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
  display: 'swap',
});
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
// Not preloaded: no address is on screen when a page first loads (D46).
const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

const TITLE = 'SafeSend: Confirmation of Payee for stablecoin payouts';
const DESCRIPTION =
  'Check that a wallet belongs to your vendor before you pay it in USDC. Vendors verify their address with a free signature. Testnet prototype.';
const OG_IMAGE = {
  url: '/brand/og-image.png',
  width: 1200,
  height: 630,
  alt: 'SafeSend. Check before you send.',
};

// Icons come from the app router file conventions in this folder (favicon.ico, icon.svg,
// apple-icon.png). Next gives those priority over `metadata.icons`, so they are not repeated here.
export const metadata: Metadata = {
  metadataBase: new URL('https://safesend-one.vercel.app'),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: 'SafeSend',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export const viewport: Viewport = {
  themeColor: '#007A75',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
