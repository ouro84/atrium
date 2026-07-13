export const REVEAL_MESSAGES = [
  // -- thématique (lore / attaques / illustration) --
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
  'Gravure des origines dans la pierre...',
  "Réveil d'un souvenir enfoui...",
  "Traduction d'une légende oubliée...",
  'Cartographie du territoire natal...',
  'Écoute des murmures ancestraux...',
  'Assemblage des fragments du mythe...',
  "Décryptage d'une prophétie ancienne...",
  "Exhumation d'un récit disparu...",
  'Baptême de la créature...',
  'Rédaction du premier chapitre...',
  'Invocation des esprits gardiens...',
  "Restauration d'une fresque effacée...",
  'Interprétation des glyphes anciens...',
  'Collecte des reliques oubliées...',
  'Composition de la ballade héroïque...',
  // -- boutades côté dev --
  'Si ça avait été mieux pensé, ce serait plus rapide...',
  "Le développeur était en manque d'inspiration ce jour-là...",
  "Un café de plus n'aurait pas fait de mal...",
  "Ce commentaire de code n'aide vraiment personne...",
  "Débogage d'un bug qui n'existe que le vendredi...",
  "Le README ment un peu, comme d'habitude...",
  'Ça marchait en local, promis...',
  'Renommage de variable pour la troisième fois...',
  "Une dépendance vient de se mettre à jour toute seule...",
  'Un test qui passe... parfois...',
  "Relecture d'un vieux commit, avec effroi...",
  "Ajout d'un TODO qui ne sera jamais fait...",
  'Négociation avec le linter...',
  "Une variable nommée 'toto' traîne encore quelque part...",
  'Explication du bug au canard en plastique...',
] as const;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Cycleur "sac mélangé" : consomme le pool dans un ordre aléatoire, le
 * reconstitue une fois épuisé, et garantit qu'aucun message ne se répète
 * d'affilée — y compris à la jonction entre deux mélanges successifs.
 */
export function createRevealCycle(random: () => number = Math.random): () => string {
  let queue: string[] = [];
  let last: string | null = null;

  return function next(): string {
    if (queue.length === 0) {
      queue = shuffle(REVEAL_MESSAGES, random);
      if (last !== null && queue[0] === last && queue.length > 1) {
        [queue[0], queue[1]] = [queue[1], queue[0]];
      }
    }
    const message = queue.shift()!;
    last = message;
    return message;
  };
}
