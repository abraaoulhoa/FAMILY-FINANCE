import type { Metadata, Viewport } from 'next';
import NativeAppBridge from './components/native-app-bridge';
import './globals.css';

export const metadata: Metadata = {
  title: 'Family Finance | Controle financeiro familiar',
  description: 'Organize as finanças da sua família em um só lugar.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Family Finance',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#102B50',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body><NativeAppBridge />{children}</body></html>;
}
