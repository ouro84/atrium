// lib/journal.ts
// Journal photo (RG-23, issue #161, ADR-10) — constantes, textes et calculs
// purs, importables côté client comme côté serveur. Les accès Supabase vivent
// dans lib/journal-storage.ts (serveur) et lib/journal-actions.ts.

export const JOURNAL_BUCKET = 'card-journal';
export const MAX_PHOTOS = 12;
export const CAPTION_MAX = 280;
export const MAX_PHOTO_EDGE = 1600;
export const SIGNED_URL_TTL_S = 3600;

/** Marge avant l'expiration des URL signées à partir de laquelle une image en erreur justifie un rechargement. */
export const URL_EXPIRY_MARGIN_MS = 5 * 60 * 1000;

/** Vrai si les URL signées chargées à `loadedAt` ont pu expirer à `now` (ms). */
export function signedUrlsMayHaveExpired(loadedAt: number, now: number): boolean {
  return now - loadedAt >= SIGNED_URL_TTL_S * 1000 - URL_EXPIRY_MARGIN_MS;
}

export type PhotoFormat = 'webp' | 'jpeg';
export const PHOTO_FORMATS: readonly PhotoFormat[] = ['webp', 'jpeg'];

export const JOURNAL_MESSAGES = {
  frozen: 'Cette carte est en Réserve : son journal est gelé.',
  notFound: 'Carte introuvable.',
  photoNotFound: 'Photo introuvable.',
  quota: `${MAX_PHOTOS} photos max atteint.`,
  captionTooLong: `Légende limitée à ${CAPTION_MAX} caractères.`,
  invalid: 'Photo invalide.',
  unsupportedFormat: 'Format non pris en charge — utilise JPEG, PNG ou WebP.',
  empty: "Aucune photo. Garde une trace de l'avancement.",
  db: 'Erreur base de données',
  storage: 'Erreur de stockage — réessaie.',
  purge: 'Impossible de supprimer les photos du journal — réessaie.',
  network: 'Journal indisponible — réessaie.',
} as const;

const DEFINITIVE_REFUSALS: ReadonlySet<string> = new Set([
  JOURNAL_MESSAGES.quota,
  JOURNAL_MESSAGES.frozen,
  JOURNAL_MESSAGES.notFound,
  JOURNAL_MESSAGES.invalid,
]);

/** Refus serveur qu'un nouvel essai ne peut pas lever (quota, carte gelée…) : on propose de retirer la photo, pas de réessayer. */
export function isDefinitiveRefusal(message: string): boolean {
  return DEFINITIVE_REFUSALS.has(message);
}

/** Levée par la compression quand le navigateur ne sait pas décoder l'image (ex. HEIC sur Chrome desktop). */
export class UnsupportedImageError extends Error {
  constructor(fileName: string) {
    super(`Unsupported image: ${fileName}`);
    this.name = 'UnsupportedImageError';
  }
}

export function quotaIgnoredMessage(ignored: number): string {
  return `${MAX_PHOTOS} photos max — ${ignored} ignorées`;
}

export function failedUploadsMessage(n: number): string {
  return `${n} photo(s) non envoyée(s).`;
}

/** Tronque une sélection au quota restant (RG-23). */
export function splitSelection(selected: number, current: number): { accepted: number; ignored: number } {
  const remaining = Math.max(0, MAX_PHOTOS - current);
  const accepted = Math.min(selected, remaining);
  return { accepted, ignored: selected - accepted };
}

export function cardFolder(userId: string, cardId: string): string {
  return `${userId}/${cardId}`;
}

export function photoPath(userId: string, cardId: string, photoId: string, format: PhotoFormat): string {
  return `${cardFolder(userId, cardId)}/${photoId}.${format === 'jpeg' ? 'jpg' : 'webp'}`;
}

/** Légende optionnelle ≤ 280 caractères, comptés comme char_length de Postgres (points de code). */
export function normalizeCaption(raw: string): { caption: string | null } | { error: string } {
  const trimmed = raw.trim();
  if (Array.from(trimmed).length > CAPTION_MAX) return { error: JOURNAL_MESSAGES.captionTooLong };
  return { caption: trimmed === '' ? null : trimmed };
}

/** Dimensions réduites à maxEdge sur le grand côté, jamais agrandies, jamais 0. */
export function fitWithin(width: number, height: number, maxEdge: number = MAX_PHOTO_EDGE): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function countPhotosByCard(rows: { card_id: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.card_id] = (counts[row.card_id] ?? 0) + 1;
  return counts;
}

/** Corps de la confirmation de suppression d'une carte (Réserve, Panthéon). */
export function deleteCardDescription(photoCount: number): string {
  const base = 'Cette action est définitive. La carte et sa progression seront perdues';
  if (photoCount <= 0) return `${base}.`;
  if (photoCount === 1) return `${base}, ainsi que sa photo du journal.`;
  return `${base}, ainsi que ses ${photoCount} photos du journal.`;
}

const ADDED_ON = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' });

/** Jour seul, « 1 octobre 2026 » (heure de Paris) ; chaîne vide si la date est illisible. */
export function formatDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return ADDED_ON.format(date);
}

/** Date d'ajout affichée dans la visionneuse (la compression efface la date EXIF). */
export function formatAddedOn(iso: string): string {
  const day = formatDay(iso);
  return day ? `Ajoutée le ${day}` : '';
}
