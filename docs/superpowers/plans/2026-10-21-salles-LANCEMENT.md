# Salles du Cabinet des feuilles : consignes de lancement (session d'exécution)

> Ce fichier est le point d'entrée de la session qui EXÉCUTE les neuf plans. Lis-le en entier, puis le design (`docs/superpowers/specs/2026-10-21-salles-cabinet-des-feuilles-design.md`, section « Décisions du propriétaire »), puis seulement le plan de la PR en cours.

## Rôle

Tu es le LEAD. Tu ne codes pas les PR toi-même : chaque PR est confiée à un sous-agent dans un worktree git isolé (skill `superpowers:subagent-driven-development`, avec `superpowers:using-git-worktrees`). Toi : tu prépares le brief, tu lances, tu relis le compte rendu, tu fais relire par un agent neuf, tu pousses, tu ouvres la PR, tu attends la CI verte, tu fusionnes en squash. Le propriétaire a déjà tranché la convention Git : pas de menu, pas de question à chaque fin de branche. Il a aussi approuvé les plans et leurs décisions.

Réponds en français au propriétaire. Code, commits et identifiants en anglais. Commits : `type: description` ; pied de commit `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` ; corps de PR terminé par `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Plans, ordre de fusion et modèles

| Ordre | PR | Plan | Branche | Modèle du sous-agent | Dépend de |
|---|---|---|---|---|---|
| 1 | 0a Matières | `2026-10-21-salles-0a-matieres.md` | `feat/salles-0a-matieres` | Opus | rien |
| 2 | 0b Cadre | `2026-10-21-salles-0b-cadre.md` | `feat/salles-0b-cadre` | Opus | 0a |
| 3 | 0c Inspecteur lecture seule | `2026-10-21-salles-0c-inspecteur-lecture-seule.md` | `feat/salles-0c-inspecteur-lecture-seule` | Opus | 0b |
| 4a | 1 Exposition (#190) | `2026-10-21-salles-1-exposition-issue-190.md` | `feat/salles-1-exposition` | Sonnet | 0b, 0c |
| 4b | 4 Entrée (#197) | `2026-10-21-salles-4-entree-issue-197.md` | `feat/salles-4-entree` | Sonnet | 0b |
| 4c | 5 Profil (#196) | `2026-10-21-salles-5-profil-issue-196.md` | `feat/salles-5-profil` | Sonnet | 0b |
| 5a | 2 Réserve (#191) | `2026-10-21-salles-2-reserve-issue-191.md` | `feat/salles-2-reserve` | Sonnet | 0c |
| 5b | 3 Panthéon (#193) | `2026-10-21-salles-3-pantheon-issue-193.md` | `feat/salles-3-pantheon` | Sonnet | 0c |
| 6 | 6 Inspecteur (#195) | `2026-10-21-salles-6-inspecteur-issue-195.md` | `feat/salles-6-inspecteur` | Opus | 0b, 0c, 2, 3 |

Les PR d'un même palier (4a/4b/4c, puis 5a/5b) peuvent tourner en parallèle, chacune dans son worktree, chacune branchée sur le `main` à jour APRÈS la fusion du palier précédent. Ne lance jamais une PR avant que ses dépendances soient fusionnées sur `main`.

## Procédure par PR

1. `git fetch` puis créer le worktree depuis `origin/main` à jour (jamais de commit sur `main`). `npm ci` dans le worktree. Piège connu : Turbopack en worktree (voir `CLAUDE.md`, mémoire « #215 famille de niches ») ; en cas de doute lancer `npm run build` (webpack) pour valider.
2. Lancer le sous-agent avec : le chemin du plan, le chemin du design, le rappel « tu n'as ni push ni merge ; tu commits sur ta branche ; si un nom attendu d'une PR amont manque (`git grep`), tu t'arrêtes et tu le signales », le modèle du tableau.
3. À son retour : lire le compte rendu, lancer `npx tsc --noEmit`, `npm run lint`, `npm test` toi-même (ne pas te fier au compte rendu seul).
4. Revue par un agent NEUF (skill `superpowers:requesting-code-review`, modèle le plus capable) sur le diff de la branche, avec le plan pour critère. Corriger ce qu'elle trouve (même sous-agent via SendMessage, ou un nouveau).
5. Push, PR (`gh pr create`), attendre la CI verte (`gh pr checks`), puis `gh pr merge --squash --delete-branch`. Jamais de merge avant la CI verte. CI capricieuse : voir mémoire « CI GitHub Actions capricieuse » (cancel + rerun résout).
6. Mettre à jour `CLAUDE.md` dans la même PR si un piège ou une convention naît (c'est déjà dans chaque plan). Fermer l'issue concernée dans la PR (`Closes #n`) ; kanban : projet n°5 seul (mémoire « Kanban = projet n°5 seul »).

## Points de décision du lead (arrêt obligatoire)

- **Mesure de l'idle, PR 1 Exposition** : le plan impose `scripts/salles/measure-idle.mjs`. Si l'idle est mort (< 1,5 sur 255 entre les fenêtres 0–5 s et 5–10 s) ou si l'Exposition de bureau de jour tombe sous 60 images/s sous CPU 4×, le sous-agent s'arrête. Repli décidé d'avance : air AU-DESSUS du contenu avec masque `clip-path` sur téléphone (comme la boucle 11 du prototype). Ne le coder que sur ton ordre, dans `Air` (0b) : c'est un petit correctif dans une PR dédiée avant de poursuivre les salles.
- **Entrées de 0a hors dépôt** : `docs/superpowers/prototypes/concours-salles-2/d/salles-0a-inputs/` (`badigeon-source.jpg`, `ink.webp`, sha256 dans l'en-tête du plan 0a). Le dossier `prototypes/` n'est pas suivi par git : il n'existe pas dans un worktree, le sous-agent le lit par chemin absolu depuis le dépôt principal. Si un fichier manque, il s'arrête ; ne jamais régénérer par Cloudflare.
- **Contraste des tampons (0a)** : l'exécutant mesure et choisit la valeur ; si 4,5:1 est impossible sans casser l'esthétique, il remonte la mesure au lead.
- **Mesure de la PR 1 (prérequis)** : elle suppose `.env.local` et un compte e2e garni, que le sous-agent n'a pas dans son worktree. C'est le lead qui la joue depuis le dépôt principal (ou la demande au propriétaire) quand le sous-agent s'arrête à cette étape.
- **Sens de « foncer » les tampons (0a)** : on éloigne la luminance du tampon de celle de son fond (clair sur fond sombre en nuit, sombre sur fond clair), jamais l'inverse ; `stamp-ht` sur `plate` est sombre dans les deux thèmes.
- **Couche `lamp` de la Réserve** : le prototype y posait `wash.webp` (lampe de table de nuit) ; `Air` de 0b rend `lamp.webp` pour `lamp`. L'exécutant du plan 2 garde le rendu de `Air`, compare à la capture du prototype et signale l'écart au lead plutôt que d'ajouter une couche.
- **Questions restées au plan** : intro de l'Exposition (non portée), halo du Profil, chiffres « exposées / en réserve », libellés de rareté : défauts du plan gardés (non portés ; sigles SR/SSR/UR/LR).
- **Interface commune** : tout écart de nom avec le contrat du design (§6) est un défaut à corriger dans la PR amont, pas à contourner dans l'aval.
- **Fin de la série** : après la PR 6, captures jour/nuit, bureau/téléphone des six salles et de l'inspecteur pour le propriétaire ; remesurer l'idle (`measure-idle.mjs`) sur une machine calme.

## Fournitures

- Prototype (source de vérité visuelle, non suivi par git, lecture par chemin absolu) : `C:/Users/Arnaud/Documents/Claude/Projects/Atrium/docs/superpowers/prototypes/concours-salles-2/d/boucle-11/` ; verdict du jury : `.../jury/boucle-11/verdict-d.md` ; boucle 12 (soleil du tilleul) : `.../d/boucle-12/`.
- Mémoire du projet : `project_concours_salles.md` (décision finale et restes).
- Env e2e : un worktree n'a ni `.env.local` ni session ; les e2e sont joués par la CI. Mesures et captures manuelles : à faire depuis le dépôt principal avec `.env.local`, ou à demander au propriétaire.

## Décisions déjà prises par le propriétaire (ne pas rouvrir)

Voir la section « Décisions du propriétaire (2026-10-21) » du design. En bref : air sous le contenu (mesure en PR 1, repli décrit ci-dessus) ; Panthéon : suppression seulement dans l'inspecteur ; Exposition à 1440 px en 3 + 2 colonnes ; Réserve sans « Grouper par catégorie », chemises de la plus garnie à la moins garnie ; bandeau « Prochaines quêtes » en tiroir mobile seulement ; `/offline` : limite de la barre de navigation documentée, sans PR dédiée ; tampons foncés en nuit pour ≥ 4,5:1 composés.
