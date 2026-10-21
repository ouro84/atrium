import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Cinzel, Alegreya_Sans, Geist_Mono } from 'next/font/google';
import { AppNav } from '@/components/ui/AppNav';
import { Wall } from '@/components/salle/Wall';
import { IdlePause } from '@/components/ui/IdlePause';
import { UpdateToast } from '@/components/ui/UpdateToast';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { createClient } from '@/lib/supabase/server';
import { THEME_COOKIE, colorSchemeFor, parseTheme, themeAttribute, themeColorFor } from '@/lib/theme';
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
  // Titre par route : chaque page exporte `metadata.title` (« Exposition »…), le template ajoute « · Atrium ».
  title: { default: 'Atrium', template: '%s · Atrium' },
  description: 'Tes projets comme des cartes à collectionner — gamifié, évolutif, vivant.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Atrium',
  },
};

// Thème jour/nuit (issue #185, PR D). Le choix Auto / Jour / Nuit vit dans le cookie
// `atrium-theme`, lu ici côté serveur : `colorScheme` (<meta name="color-scheme">,
// émis dès le parsing HTML, avant tout CSS — sans lui le splash natif PWA se base sur
// le thème du système et ignore le fond de l'app) et `themeColor` (barre d'état /
// de titre) suivent le thème. En Auto, deux `theme-color` à media query. Les hex
// viennent de lib/theme.ts (= `--color-void`, vérifié par lib/theme.test.ts). Le
// manifeste (app/manifest.ts) reste statique, en jour : compromis assumé.
export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return {
    themeColor: themeColorFor(theme),
    colorScheme: colorSchemeFor(theme),
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const metadata = (user?.user_metadata ?? {}) as { first_name?: string; last_name?: string };
  // Cookie lu côté serveur : `data-theme` est posé dès le premier octet, sans script
  // inline ni flash. En Auto, aucun attribut : le CSS bascule via prefers-color-scheme.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html
      lang="fr"
      data-theme={themeAttribute(theme)}
      className={`${cinzel.variable} ${alegreyaSans.variable} ${geistMono.variable}`}>
      <body data-nav={user ? 'tabbar' : undefined}>
        <ToastProvider persistent={<UpdateToast />}>
          {/* Le mur des salles (et la pause de l'air hors onglet) est posé pour TOUS les
              visiteurs, connectés ou non (/login, /reset-password, /offline compris) ; la
              navigation et `data-nav` (réserve d'espace de la barre d'onglets) seulement si connecté. */}
          <Wall />
          <IdlePause />
          {user && <AppNav email={user.email ?? ''} firstName={metadata.first_name} lastName={metadata.last_name} />}
          <main>{children}</main>
        </ToastProvider>
      </body>
    </html>
  );
}
