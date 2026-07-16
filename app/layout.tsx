import type { Metadata, Viewport } from 'next';
import { Chakra_Petch, Onest, Geist_Mono } from 'next/font/google';
import { AppNav } from '@/components/ui/AppNav';
import { UpdateToast } from '@/components/ui/UpdateToast';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { createClient } from '@/lib/supabase/server';
import './globals.css';

const chakraPetch = Chakra_Petch({
  variable: '--font-chakra-petch',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const onest = Onest({
  variable: '--font-onest',
  subsets: ['latin'],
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
    <html lang="fr" className={`${chakraPetch.variable} ${onest.variable} ${geistMono.variable}`}>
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
