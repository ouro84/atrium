import type { Metadata, Viewport } from 'next';
import { Cinzel, Alegreya_Sans, Geist_Mono } from 'next/font/google';
import { AppNav } from '@/components/ui/AppNav';
import { UpdateToast } from '@/components/ui/UpdateToast';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { createClient } from '@/lib/supabase/server';
import './globals.css';

const cinzel = Cinzel({
  variable: '--font-cinzel',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
});

const alegreyaSans = Alegreya_Sans({
  variable: '--font-alegreya-sans',
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  style: ['normal', 'italic'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Atrium',
  description: 'Tes projets comme des cartes à collectionner — gamifié, évolutif, vivant.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Atrium',
  },
};

// Doit rester en synchronisation avec theme_color dans app/manifest.ts.
// colorScheme force le meta natif <meta name="color-scheme"> dans le <head> HTML
// (disponible dès le parsing, avant tout CSS) — sans lui, le splash natif PWA se base
// sur le thème sombre du système et ignore le fond clair de l'app (issue écran noir).
export const viewport: Viewport = {
  themeColor: '#4436c5',
  colorScheme: 'light',
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const metadata = (user?.user_metadata ?? {}) as { first_name?: string; last_name?: string };

  return (
    <html lang="fr" className={`${cinzel.variable} ${alegreyaSans.variable} ${geistMono.variable}`}>
      <body>
        <ToastProvider>
          {user && (
            <AppNav email={user.email ?? ''} firstName={metadata.first_name} lastName={metadata.last_name} />
          )}
          <main>{children}</main>
          <UpdateToast />
        </ToastProvider>
      </body>
    </html>
  );
}
