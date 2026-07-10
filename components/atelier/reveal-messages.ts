export const REVEAL_MESSAGES = [
  'Détermination de la rareté...',
  'Construction des quêtes...',
  'Découverte du lieu de naissance...',
  'Examen du lore...',
  'Forge du matériel...',
  'Calcul de la difficulté...',
  'Invocation des attaques...',
  'Consultation des astres...',
  'Choix du type élémentaire...',
  'Calibrage des points de vie...',
  "Tissage de l'histoire...",
  "Recherche d'inspiration...",
  'Alignement des sous-étapes...',
  'Éveil du monstre...',
  'Polissage des détails...',
] as const;

export function pickRevealSteps(stepCount: number, random: () => number = Math.random): string[] {
  const pool = [...REVEAL_MESSAGES];
  const picked: string[] = [];
  const count = Math.min(stepCount, pool.length);
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}
