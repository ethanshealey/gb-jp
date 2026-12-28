import { Dela_Gothic_One, Onest, Zen_Maru_Gothic } from 'next/font/google';
import './globals.css';

const latin = Onest({ subsets: ['latin'], variable: '--font-latin' });
// The Japanese font comes in many small files that load as needed, so there is nothing to preload.
const japanese = Zen_Maru_Gothic({ weight: ['500', '700', '900'], preload: false, variable: '--font-japanese' });
const display = Dela_Gothic_One({ weight: '400', preload: false, variable: '--font-display' });

export const metadata = { title: 'gb-jp', appleWebApp: { title: 'gb-jp' } };
export const viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark',
  themeColor: '#3a2466',
};
export default function Layout({ children }) {
  return <html lang="en" className={`${latin.variable} ${japanese.variable} ${display.variable}`}><body>{children}</body></html>;
}
