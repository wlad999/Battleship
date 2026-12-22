import { Geist, Geist_Mono } from 'next/font/google';

import { Analytics } from '@vercel/analytics/next';

import ErrorReporter from './components/errorReporter';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const title = 'Battleship game';
const description =
  'Classic Battleship: play against the computer or a friend online.';

// openGraph: the preview in messengers when someone sends a link to the game.
// Its picture is opengraph-image.jpg in this folder (Next.js adds it itself).
export const metadata = {
  metadataBase: new URL('https://battleship-2kb1.vercel.app'),
  title,
  description,
  openGraph: { title, description, type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <ErrorReporter />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
