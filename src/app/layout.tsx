import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/components/auth/auth-provider';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import './globals.css';

export const metadata: Metadata = {
  title: 'HatayArıza | Kent Sorunlarını Bildir',
  description:
    'Hatay’daki altyapı ve kent sorunlarını hızlıca bildirin, bölgenizdeki güncel arızaları haritada görün.',
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: 'HatayArıza | Kent Sorunlarını Bildir',
    description:
      'Hatay’daki kent sorunlarını bildirin ve güncel arızaları haritada takip edin.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#f7f4ee',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body>
        <AuthProvider>{children}</AuthProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
