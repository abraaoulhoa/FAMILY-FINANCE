import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Family Finance | Controle financeiro familiar',
  description: 'Organize as finanças da sua família em um só lugar.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
