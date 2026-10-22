import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export type SeedCard = {
  name_base: string;
  status: 'DECK' | 'HAND' | 'ARCHIVED';
  rarity: 'SR' | 'SSR' | 'UR' | 'LR';
  type: 'METAL' | 'EARTH' | 'PLANT' | 'FIRE' | 'WATER' | 'LIGHTNING';
  category: string | null;
  hp: number;
  // undefined (par défaut) → une image placeholder est posée, pour que les specs
  // qui ne testent pas les illustrations ne se heurtent pas au skeleton de
  // PendingCardArt (issue #125). Passer explicitement `null` pour tester ce cas.
  image_url_base: string | null;
  // Détourage du stade de base (#188, #215) : absent → pas de détourage (illustration brute).
  cutout_url_base: string | null;
  // RG-22 : ISO. Absent → défaut base (now()).
  last_activity_at: string;
  // Seconde attaque (absente par défaut) : #153, mode compact des petites cartes.
  attack_2_name: string;
  attack_2_dmg: number;
  // Panthéon (#193) : dates ISO et projet d'origine ; absents → défauts de base (now(), null).
  created_at: string;
  archived_at: string;
  // Projet d'origine (#191) : affiché dans la pochette de la Réserve. Absent → pas de ligne projet.
  origin_title: string;
};

export async function getUserIdByEmail(email: string): Promise<string> {
  const { data, error } = await admin().auth.admin.listUsers();
  if (error) throw new Error(error.message);
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`Utilisateur e2e introuvable : ${email}`);
  return user.id;
}

async function insertCard(userId: string, overrides: Partial<SeedCard>): Promise<string> {
  const { data, error } = await admin()
    .from('cards')
    .insert({
      user_id: userId,
      status: overrides.status ?? 'DECK',
      type: overrides.type ?? 'METAL',
      rarity: overrides.rarity ?? 'SR',
      category: overrides.category ?? null,
      hp: overrides.hp ?? 10,
      image_url_base: overrides.image_url_base !== undefined
        ? overrides.image_url_base
        : 'https://picsum.photos/seed/e2e-fixture/400/560',
      image_prompt_base: 'a metal creature',
      name_base: overrides.name_base ?? 'Carte e2e',
      lore_base: 'Générée pour les tests e2e.',
      attack_1_name: 'Coup de test',
      attack_1_dmg: 10,
      ...(overrides.cutout_url_base !== undefined ? { cutout_url_base: overrides.cutout_url_base } : {}),
      ...(overrides.attack_2_name ? { attack_2_name: overrides.attack_2_name, attack_2_dmg: overrides.attack_2_dmg ?? 20 } : {}),
      ...(overrides.origin_title ? { origin_title: overrides.origin_title } : {}),
      ...(overrides.last_activity_at ? { last_activity_at: overrides.last_activity_at } : {}),
      ...(overrides.created_at ? { created_at: overrides.created_at } : {}),
      ...(overrides.archived_at ? { archived_at: overrides.archived_at } : {}),
    })
    .select()
    .single();
  if (error || !data) throw new Error(error?.message ?? 'seed insert failed');
  return data.id as string;
}

export async function seedCard(userId: string, overrides: Partial<SeedCard> = {}): Promise<string> {
  const cardId = await insertCard(userId, overrides);
  const { error } = await admin()
    .from('quests')
    .insert([
      { card_id: cardId, title: 'Étape 1', instruction_details: 'Détail 1', sequence_order: 1 },
      { card_id: cardId, title: 'Étape 2', instruction_details: 'Détail 2', sequence_order: 2 },
    ]);
  if (error) throw new Error(error.message);
  return cardId;
}

/** Coche les `count` premières quêtes d'une carte (ordre de séquence) : avancement lisible dans la Réserve (#191). */
export async function setQuestsCompleted(cardId: string, count: number): Promise<void> {
  const { data, error } = await admin().from('quests').select('id').eq('card_id', cardId).order('sequence_order').limit(count);
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map(q => q.id as string);
  if (ids.length === 0) return;
  const { error: updateError } = await admin().from('quests').update({ is_completed: true }).in('id', ids);
  if (updateError) throw new Error(updateError.message);
}

export async function seedCompletableCard(userId: string): Promise<string> {
  const cardId = await insertCard(userId, { name_base: 'Carte à finir' });
  const { error } = await admin()
    .from('quests')
    .insert([{ card_id: cardId, title: 'Unique étape', instruction_details: 'Détail', sequence_order: 1 }]);
  if (error) throw new Error(error.message);
  return cardId;
}

export async function seedCardWithSteps(userId: string): Promise<string> {
  const cardId = await insertCard(userId, { name_base: 'Carte à sous-étapes', status: 'HAND' });
  const { data: quest, error: questError } = await admin()
    .from('quests')
    .insert({ card_id: cardId, title: 'Étape composée', instruction_details: 'Détail', sequence_order: 1 })
    .select()
    .single();
  if (questError || !quest) throw new Error(questError?.message ?? 'seed quest failed');

  const { error: stepsError } = await admin()
    .from('quest_steps')
    .insert([
      { quest_id: quest.id, label: 'Sous-étape 1', sequence_order: 1 },
      { quest_id: quest.id, label: 'Sous-étape 2', sequence_order: 2 },
    ]);
  if (stepsError) throw new Error(stepsError.message);
  return cardId;
}

export async function seedArchivedCard(
  userId: string,
  opts: {
    name: string;
    questsTotal: number;
    questsCompleted: number;
    rarity?: 'SR' | 'SSR' | 'UR' | 'LR';
    category?: string | null;
    hp?: number;
    // Panthéon (#193) : dates ISO et projet d'origine de la plaque.
    createdAt?: string;
    archivedAt?: string;
    originTitle?: string;
  }
): Promise<string> {
  const cardId = await insertCard(userId, {
    name_base: opts.name,
    status: 'ARCHIVED',
    rarity: opts.rarity,
    category: opts.category,
    hp: opts.hp,
    created_at: opts.createdAt,
    archived_at: opts.archivedAt,
    origin_title: opts.originTitle,
  });
  const rows = Array.from({ length: opts.questsTotal }, (_, i) => ({
    card_id: cardId,
    title: `Étape ${i + 1}`,
    instruction_details: 'Détail',
    sequence_order: i + 1,
    is_completed: i < opts.questsCompleted,
  }));
  const { error } = await admin().from('quests').insert(rows);
  if (error) throw new Error(error.message);
  return cardId;
}

export async function setCardImageUrl(cardId: string, imageUrl: string): Promise<void> {
  const { error } = await admin().from('cards').update({ image_url_base: imageUrl }).eq('id', cardId);
  if (error) throw new Error(error.message);
}

export async function cleanupUserCards(userId: string): Promise<void> {
  const { error } = await admin().from('cards').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function getCardPhotos(
  cardId: string
): Promise<{ width: number; height: number; storage_path: string; caption: string | null }[]> {
  const { data, error } = await admin()
    .from('card_photos')
    .select('width, height, storage_path, caption')
    .eq('card_id', cardId)
    .order('created_at');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getCardActivity(cardId: string): Promise<string> {
  const { data, error } = await admin().from('cards').select('last_activity_at').eq('id', cardId).single();
  if (error || !data) throw new Error(error?.message ?? 'card not found');
  return data.last_activity_at as string;
}

export async function listJournalObjects(userId: string, cardId: string): Promise<string[]> {
  const { data, error } = await admin().storage.from('card-journal').list(`${userId}/${cardId}`);
  if (error) throw new Error(error.message);
  return (data ?? []).map(o => o.name);
}

// cleanupUserCards supprime les lignes via la clé service : la cascade SQL ne
// touche pas Storage. À appeler AVANT cleanupUserCards dans les specs du journal.
export async function cleanupUserPhotos(userId: string): Promise<void> {
  const bucket = admin().storage.from('card-journal');
  const { data: folders, error } = await bucket.list(userId);
  if (error) throw new Error(error.message);
  for (const folder of folders ?? []) {
    const { data: objects, error: listError } = await bucket.list(`${userId}/${folder.name}`);
    if (listError) throw new Error(listError.message);
    const paths = (objects ?? []).map(o => `${userId}/${folder.name}/${o.name}`);
    if (paths.length > 0) {
      const { error: removeError } = await bucket.remove(paths);
      if (removeError) throw new Error(removeError.message);
    }
  }
}

// RG-25 (issue #151) : garantit l'état « absent » de la section Dodojo.
export async function cleanupDodojoConnection(userId: string): Promise<void> {
  const { error } = await admin().from('dodojo_connections').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}

/** Catégorie du référentiel de l'utilisateur, insérée par la clé service (user_id explicite). */
export async function seedCategory(userId: string, name: string, element = 'METAL'): Promise<void> {
  const { error } = await admin().from('categories').insert({ name, element, user_id: userId });
  if (error) throw new Error(error.message);
}

export async function deleteCategoryByName(userId: string, name: string): Promise<void> {
  const { error } = await admin().from('categories').delete().eq('user_id', userId).eq('name', name);
  if (error) throw new Error(error.message);
}
