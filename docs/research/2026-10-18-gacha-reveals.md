# Révélations de cartes dans les jeux gacha : recherche pour l'animation de révélation d'Atrium

Date : 2026-10-18. Brief destiné aux artistes (agents designers) de l'issue #194 (Atelier, révélation de carte). Rédigé en Markdown, enregistré en `.txt` faute de droit d'écriture `.md` pour les sous-agents.

---

## 1. Méthode et limites

**Ce que ce document est.** Une synthèse de sources publiques : trackers de revenus, wikis de joueurs, guides, articles de presse, études académiques, forums. Chaque affirmation importante porte une URL. Quand l'information vient de ma connaissance générale et que je n'ai pas pu la sourcer, je l'ai marquée.

**Légende des marqueurs.**
- **[S]** : source citée, lue (page ouverte) ou résumé de recherche attribué à l'URL indiquée.
- **[F]** : source communautaire (forum, wiki ouvert, guide de fan). Utile, mais anecdotique ; à confirmer en jeu.
- **[NV]** : non vérifié. Connaissance générale du rédacteur, aucune source trouvée. Ne pas traiter comme un fait.
- **[V]** : l'information dépend d'une vidéo ou d'une observation en jeu que je n'ai pas pu faire. Je ne peux pas regarder de vidéo. Les durées en secondes, les sons et les mouvements de caméra sont donc très peu documentés ici.

**Limites majeures, à lire avant tout le reste.**
1. **Pas de vidéo.** Les durées de phase que je donne sont soit sourcées (rares), soit des estimations marquées [NV]. Les artistes devront chronométrer eux-mêmes des captures des jeux listés. C'est la lacune la plus importante de ce brief.
2. **Les wikis Fandom (Genshin, FGO, Dokkan, Wuthering Waves), Reddit, Prydwen et plusieurs sites de guides ont refusé l'accès** (erreurs 402, 403) à mon outil de lecture. J'ai donc souvent lu des extraits de résultats de recherche qui citent ces pages, pas les pages elles-mêmes. Je le signale chaque fois.
3. **Les chiffres de revenus 2026 sont des estimations de tiers**, mobile uniquement (iOS et Android), et les sources se contredisent. Voir la section 2.
4. **La documentation des animations est inégale.** Genshin, Honkai: Star Rail, Wuthering Waves, Pokémon TCG Pocket, FGO, Uma Musume et Zenless Zone Zero ont des indices sourcés. Naruto Mobile (Chine), NIKKE et Love and Deepspace : presque rien de public en anglais que mon outil ait pu atteindre. Je ne comble pas ces trous par de l'invention.
5. **L'accessibilité** (réduction des animations) : aucune source trouvée pour les jeux du top 10. Je le dis tel quel et je donne des repères généraux (WCAG, `prefers-reduced-motion`).

---

## 2. Top 10 des jeux gacha par revenus en 2026

### 2.1 Définition et base de calcul

« Jeu gacha » : jeu dont le moteur de monétisation principal est un tirage aléatoire d'objets ou de personnages. Le périmètre est mobile (App Store et Google Play), comme tous les trackers publics. Les revenus PC et console sont donc exclus, ce qui sous-estime Genshin, Honkai: Star Rail, Wuthering Waves et Zenless Zone Zero. Sensor Tower estime en outre que 57 % du revenu américain de miHoYo passe par des canaux directs hors boutiques d'applications, ce qui sous-estime encore ces titres [S] https://gamedevreports.substack.com/p/sensor-tower-the-gaming-market-in. Sensor Tower note que miHoYo a gagné 544 M$ au S1 2026, soit -24 % sur un an, et le lie en partie à ce déplacement de canal [S, même URL].

**Base retenue.** Le tracker EOG publie les revenus mensuels estimés des 100 premiers jeux gacha, nets de la commission des boutiques. Jusqu'en juin 2026 ses données viennent de Sensor Tower seul ; à partir de juillet 2026, elles mélangent Sensor Tower et Appfigures, avec une modélisation de l'Android chinois à 1,75 fois l'iOS chinois. EOG avertit que les mois avant et après juillet 2026 ne sont pas strictement comparables [S] https://eog.gg/revenue/. J'ai additionné les mois de janvier à août 2026 pour obtenir un cumul indicatif. EOG ne publie pas ce cumul : c'est un calcul sur des chiffres arrondis, donc approximatif.

### 2.2 Tableau (cumul indicatif janvier-août 2026, en M$)

| Rang | Jeu | Cumul jan-août 2026 (indicatif) | Août 2026 | Remarques |
|---|---|---|---|---|
| 1 | Genshin Impact | environ 272 | 38 (EOG) ; 50,2 en septembre (Game8/GachaRevenue) | Reste n°1 en septembre. [S] https://eog.gg/revenue/ ; https://game8.co/articles/latest/genshin-hsr-naruto-mobile-top-gacha-game-revenue-rankings-september-2026-zzz-falls-from-top-10 |
| 2 | Honkai: Star Rail | environ 204 | 30 (EOG) ; 35,7 en septembre | 3e en septembre. [S] mêmes URL |
| 3 | Pokémon TCG Pocket | environ 195 | 26 (EOG, net) ; 41,9 en brut selon AppMagic | AppMagic mesure les dépenses brutes des joueurs, EOG le net des boutiques, d'où l'écart. [S] https://icon-era.com/statistics/gacha-game-revenue/ |
| 4 | Wuthering Waves | environ 167 | 24 | Pic en février (46 M$ selon TechWiser), 34 M$ en juin (HostedGG), 16 M$ en septembre (Game8). [S] https://techwiser.com/gacha-games-revenue-ranking-charts/ ; https://hostedgg.com/revenue |
| 5 | Love and Deepspace | environ 159 | 18 | Très volatil : 32,4 M$ en juin puis 10,3 M$ en juillet selon AppMagic (-68 %), attribué à la polémique sur le sixième personnage. [S] https://www.pocketgamer.biz/love-and-deepspace-hits-record-low-with-68-spending-decline-after-valko-controversy/ |
| 6 | Fate/Grand Order | environ 153 | 41 (EOG) ; 57,7 brut (AppMagic) | Pic d'anniversaire en août puis chute à 14,4 M$ en septembre. [S] https://eog.gg/revenue/ ; https://icon-era.com/statistics/gacha-game-revenue/ |
| 7 | Goddess of Victory: NIKKE | environ 146 | 16 | [S] https://eog.gg/revenue/ |
| 8 | Naruto Mobile | environ 127 | 28 | Chine uniquement, pas de sortie mondiale. [S] https://game8.co/articles/latest/genshin-hsr-naruto-mobile-top-gacha-game-revenue-rankings-september-2026-zzz-falls-from-top-10 |
| 9 | Uma Musume: Pretty Derby | environ 127 | 15 | [S] https://eog.gg/revenue/ |
| 10 | Zenless Zone Zero | environ 120 | 25 | Sorti du top 10 mensuel en septembre. [S] Game8, même URL |

Hors top 10 mais proches : Arknights (environ 110 ; EOG ne précise pas s'il s'agit d'Arknights ou d'Arknights: Endfield, que TechWiser compte à part), Puzzle & Dragons (environ 96) [S] https://eog.gg/revenue/.

### 2.3 Vérification des intuitions de l'utilisateur

- **Genshin Impact** : confirmé, n°1 sur la base retenue.
- **Honkai: Star Rail** : confirmé, n°2.
- **Pokémon TCG Pocket** : confirmé, n°3 sur ce cumul. Attention : Sensor Tower note qu'il est sorti du top 10 de tous les jeux mobiles au S1 2026, poussé dehors par Kingshot et Gossip Harbor [S] https://gamedevreports.substack.com/p/sensor-tower-the-gaming-market-in. Il reste une référence gacha majeure, mais sa dynamique est descendante par rapport à 2025.
- **Dragon Ball Z Dokkan Battle** : **hors du top 10 sur cette base, à garder comme référence supplémentaire.** Il n'apparaît pas dans le top 15 d'août d'EOG. Les chiffres de Game8/GachaRevenue (Sensor Tower) donnent 35 M$ en février, 15 M$ en mars, 10 M$ en août puis 27 M$ en septembre grâce à une campagne mondiale [S] https://techwiser.com/gacha-games-revenue-ranking-charts/ ; https://game8.co/articles/latest/genshin-hsr-naruto-mobile-top-gacha-game-revenue-rankings-september-2026-zzz-falls-from-top-10. Ce profil en pics l'éloigne des 120 M$ de cumul du 10e. Je n'ai trouvé aucun cumul 2026 fiable pour lui. Son intérêt reste réel : jeu à très longue durée de vie, plus de 3 Md$ de revenus cumulés en 2021 [S] https://en.wikipedia.org/wiki/Dragon_Ball_Z:_Dokkan_Battle.

### 2.4 Incertitudes de classement

- Les rangs 4 à 10 se tiennent dans une fourchette de 47 M$ (120 à 167) pour des estimations dont l'erreur est du même ordre. Ne pas prendre cet ordre au pied de la lettre.
- Les sources donnent des palmarès mensuels différents : en août, FGO est n°1 chez EOG mais Genshin est n°1 chez GGHubs ; en juin, Wuthering Waves est n°1 chez HostedGG [S] https://hostedgg.com/revenue.
- Je n'ai pas obtenu de rapport annuel complet 2026 de Sensor Tower ou d'AppMagic sur les seuls jeux gacha. Les chiffres 2026 s'arrêtent à août (cumul) et septembre (mensuel). Le marché mobile global baisse (environ 40 Md$ au S1 2026, -2 % sur un an, selon Sensor Tower) [S] https://gamedevreports.substack.com/p/sensor-tower-the-gaming-market-in.

---

## 3. Grille d'analyse

Pour chaque jeu : phases et durées, indices sur le résultat, comment et pourquoi, émotion, saut et répétition, accessibilité. Quand une case est vide, je l'écris.

**Rappel du schéma commun** (analyse de HostedGG, essai de blog, pas une source primaire) : la couleur arrive avant l'information, donc le joueur connaît la rareté avant l'identité. Cet écart est celui que l'animation est construite pour étirer. La révélation dure « moins de trois secondes » pour la partie décisive. Le résultat est fixé à l'instant où le joueur lance le tirage [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture. L'étude de la séquence en quatre phases utilisée ci-dessous (anticipation, indice, révélation, célébration) est mon cadre, pas celui des sources.

---

### 3.1 Genshin Impact (Souhait, « Wish »)

**Phases.** [NV pour les durées] Séquence en trois temps : (1) lancement, une étoile filante traverse un ciel nocturne ; (2) l'étoile tombe et change d'état, avec le moment de la couleur ; (3) affichage du ou des objets, puis écran de résultats. HostedGG décrit un « star streaks across a night sky » dont la couleur signale la rareté, avec « the full cinematic descent » pour les tirages rares [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture. Durée totale estimée à environ 5 à 8 s pour un tirage simple, davantage pour un 5 étoiles [NV, [V]]. Les artistes doivent chronométrer.

**Indices.** Couleur de l'étoile : bleu pour le 3 étoiles, violet pour le 4, doré pour le 5 [F, résumé de recherche sur des discussions Fandom] https://genshin-impact.fandom.com/f/p/4400000000000309937. Fait notable pour le brief : le 5 étoiles **passe par la phase violette du 4 étoiles avant de virer au doré**, ce que des joueurs décrivent comme un piège pour les nouveaux [F] https://genshin-impact.fandom.com/f/p/4400000000000312675 (page refusée à la lecture, extrait de recherche). C'est un faux indice descendant puis ascendant : le joueur croit à un 4 étoiles, puis la couleur monte. Un autre fil évoque une différence de teinte de la queue de l'étoile avant le split [F] même thread 4400000000000309937. Depuis la version 5.0 (28 août 2024), le mécanisme « Capturing Radiance » peut, quand le joueur perd son 50/50, lui rendre le personnage vedette ; un accompagnement visuel spécial signale que le personnage vedette « rentre à la maison » [S] https://game8.co/games/Genshin-Impact/archives/468191 ; https://news.codashop.com/ph/?p=29122. Un message plus faible : certains joueurs signalent une animation rare quand le 50/50 est gagné, ce qui est un seul témoignage TikTok non confirmé [F].

**Comment et pourquoi.** Technique : une étoile unique, lisible, dont la couleur code la rareté, sur un décor réduit. L'intention probable est de rendre le code de couleur appris en un tirage et de laisser la montée de tension se jouer sur une seule image. Le détour par le violet crée le suspense au moment précis où le joueur lit la couleur [F, inférence].

**Émotion visée.** Anticipation (attente de la couleur), espoir ou déception (violet qui tient ou monte), soulagement et euphorie (doré), attachement (« coming home ») quand on tire un personnage aimé [S] https://en.wikipedia.org/wiki/Gacha_game pour l'expression et la relation quasi parasociale.

**Saut et répétition.** Le tirage à dix existe (10 en une fois), avec un écran de résultats [NV] ; je n'ai pas pu confirmer l'emplacement exact du bouton de saut dans le jeu officiel. Des simulateurs tiers proposent un saut partiel de l'animation de météore [F] https://sportskeeda.com/esports/what-genshin-impact-wish-simulator-use. HostedGG : les joueurs sautent la révélation pendant les tirages de farm et la gardent pour les bannières qui comptent, ils « ration » la révélation complète [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture.

**Accessibilité.** Rien de sourcé. [NV]

**Cadre légal utile à connaître.** En 2025, la FTC américaine a annoncé un règlement de 20 M$ avec miHoYo sur les loot boxes et la tromperie sur les probabilités de gain des prix limités, avec interdiction de vendre aux moins de 16 ans sans accord parental et obligation de divulguer les taux de change de la monnaie multi-niveaux [S] https://en.wikipedia.org/wiki/Genshin_Impact.

---

### 3.2 Honkai: Star Rail (Saut / « Warp »)

**Phases.** [NV pour les durées] Le joueur lance un saut ; un billet traverse l'écran ; une scène de train en voyage à travers l'espace se déroule ; une porte ou un tunnel apparaît ; l'objet est révélé. HostedGG résume : « A warp through space, with the tunnel color signaling rarity as you fall through it » [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture.

**Indices.** Le guide de GINX TV est le plus précis que j'aie lu [S] https://www.ginx.tv/en/4-star-5-star-warp-animation-differences :
- le **billet** : pour un 5 étoiles, il est flou et entouré d'un effet arc-en-ciel (difficile à voir, selon l'article) ;
- la **musique** : un 5 étoiles change la bande-son, plus vive ;
- la **couleur de l'animation** : violet pour un 4 étoiles, doré pour un 5 ;
- la **porte** (derrière le personnage Pom-Pom) : bleue pour un lot de 3 étoiles seulement, violette pour au moins un 4 étoiles, dorée pour au moins un 5 étoiles dans le tirage. L'article la juge l'indice le plus évident.
Une source concurrente parle d'un billet « fané avec des glitchs de couleur » pour le 5 étoiles [F] résumé de recherche sur https://twinfinite.net/guides/difference-between-4-star-5-star-pulls-in-honkai-star-rail/ (page refusée). Les sources ne décrivent pas exactement les mêmes éléments ; elles sont peut-être de versions différentes. À vérifier en vidéo [V].

Point de conception important : la porte code **le maximum du tirage de dix**, pas le résultat d'une carte. C'est un indice agrégé, qui prépare la lecture du lot avant que les cartes soient montrées.

**Comment et pourquoi.** Le voyage en train est l'identité du jeu (l'Astral Express) : l'animation de tirage prolonge la fiction au lieu d'ouvrir une fenêtre abstraite [NV, inférence]. Plusieurs indices redondants (billet, musique, couleur, porte) donnent au joueur une chance de « lire » le résultat tôt, puis le confirment.

**Émotion visée.** Tension croissante pendant le voyage (musique), puis reconnaissance (couleur de la porte), puis célébration.

**Saut et répétition.** Aucune source officielle sur le saut de l'animation de saut. Un article indique que des joueurs soupçonnent que sauter l'animation affecte le résultat, sans preuve, et rappelle que le tirage est un générateur aléatoire [F] résumé de recherche d'après https://www.ginx.tv/en/honkai-star-rail/skip-ultimate-animation. Les ultimates de combat ne se sautaient pas à la date des articles lus [F]. Je n'ai pas pu confirmer un réglage de saut de l'animation de saut. [V]

**Accessibilité.** Rien de sourcé.

---

### 3.3 Wuthering Waves (Convoquer / « Convene »)

**Phases.** [NV pour les durées] L'animation de convocation monte progressivement (« escalating glow » selon HostedGG) [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture, puis les ressorts sont présentés.

**Indices.** Le guide de Samurai Gamers donne la règle la plus nette de toute ma recherche [S] https://samurai-gamers.com/wuthering-waves/wuwa-wish-rarity-indicator-guide/ :
- la couleur indique la **rareté maximale possible** : doré jusqu'à 5 étoiles, violet jusqu'à 4, bleu jusqu'à 3 ;
- « Unlike other gacha games, the color of the wish animation is fixed and will not change halfway through the pull » ;
- si la couleur est violette, **aucun 5 étoiles n'est possible** dans ce tirage.
Les 5 étoiles ne s'obtiennent qu'avec l'animation dorée, mais l'animation dorée ne garantit pas un 5 étoiles. C'est une approche « honnête » : la couleur est une borne supérieure, jamais un faux indice. Garantie : un 5 étoiles de ressort tous les 80 tirages [F, résumé de recherche sur le wiki Fandom] https://wutheringwaves.fandom.com/wiki/Featured_Resonator_Convene.

**Comment et pourquoi.** Ici l'intention est lisible dans la règle : la couleur fixée d'avance retire le faux suspense. Pas de bascule de violet à doré. [NV, inférence] : Kuro a pu choisir la lisibilité plutôt que la manipulation, ou simplement rendre la règle apprenable.

**Émotion visée.** Anticipation franche, espoir légitime ou déception nette. Pas de tromperie.

**Saut et répétition.** Je n'ai rien trouvé de sourcé sur le saut des convocations. [V] Un guide mentionne qu'on peut sauter l'animation d'un Nexus de Résonance après confirmation, ce qui est un autre contenu [F] résumé d'après https://pcinvasion.com/?p=441961.

**Accessibilité.** Rien de sourcé.

---

### 3.4 Pokémon TCG Pocket (ouverture de paquet)

C'est la référence la plus proche d'Atrium : jeu de cartes à collectionner, une carte à la fois, métaphore physique assumée.

**Phases.** [Durées NV, [V]]
1. **Choix du paquet** : un carrousel de paquets, on peut le sauter. Le choix du paquet n'a, selon les datamines, aucun effet : les cartes sont tirées quand on appuie sur « Ouvrir ». Les « paquets pliés » qui contiendraient de meilleures cartes relèvent du biais de confirmation [S] https://screenrant.com/pokemon-tcg-pocket-do-pack-choices-matter-developer-response/ ; https://ptcgpocket.gg/?p=1258. Game8 note que la possibilité de sauter l'animation laisse penser que le tirage est déjà décidé au choix [S] https://game8.co/games/Pokemon-TCG-Pocket/archives/483183.
2. **Déchirure du paquet** : « The tearing of the pack matches your finger movement » [S] https://serebii.net/tcgpocket/preview/. Geste suivi au doigt.
3. **Apparition de la pile de cinq cartes** : des étincelles peuvent sortir du haut du paquet quand il contient une carte d'une étoile ou plus, et les bords des cartes peuvent dépasser en bas de la pile [S] https://gamerant.com/pokemon-tcg-pocket-tilt-cards-edge-peeking/.
4. **Inclinaison de la pile** : le joueur peut décaler la pile avec deux doigts pour voir les bords des cinq cartes et repérer les cartes brillantes. Cela ne marche pas si le paquet est ouvert à l'envers [S] même URL.
5. **Révélation carte par carte** : un balayage retourne chaque carte, avec « sparkles and special sounds to signal rare cards » [S] résumé de recherche d'après https://gamerant.com/pokemon-tcg-pocket-tilt-cards-edge-peeking/ (la page lue ne mentionne pas les sons ; l'extrait de recherche les mentionne : source à recouper).
6. **Cartes rares** : effets holographiques et 3D en inclinant la carte ; les cartes « Immersives » (trois étoiles dorées) déclenchent une animation qui « takes over the screen », « basically videos that take you through vistas, there's no interactivity », avec audio. On peut les revoir en les appuyant longuement dans « Mes cartes » [S] https://serebii.net/tcgpocket/preview/ ; https://www.thebackdash.com/pokemon/how-to-collect-every-immersive-card-in-pokemon-tcg-pocket.

**Indices.** Étincelles et bords visibles avant la révélation ; la lueur du cadre est un indice faible [S] résumé de recherche d'après GameWith, https://gamewith.net/pokemon-tcg-pocket/49002 (page 404 à la lecture). Rareté montrée avant l'ouverture sous forme de taux d'apparition [S] https://serebii.net/tcgpocket/preview/. Pas de faux indice documenté ; les « astuces » de joueurs (paquet plié) sont du folklore démenti par les tests [S] https://ptcgpocket.gg/?p=1258.

**Comment et pourquoi.** Intention déclarée du responsable Satoru Nagaya : garder une impression de texture et de matière dans le numérique, « adding thickness to the cards helps to make it feel more like you're touching physical cards », donner « that analog feeling » et utiliser les couleurs et effets que le papier ne permet pas, sans que « the art composition of the card will fall apart » [S] https://play.google.com/store/apps/editorial?id=mc_games_editorialmd_pokemontcgpocket_interview_ryotsujikawa_and_satorunagaya_fcp&hl=en_US. Autrement dit : le geste et la pile remplacent la couleur codée des gacha asiatiques. L'indice est tactile et spatial, pas chromatique.

**Émotion visée.** Plaisir physique (ASMR visuel), curiosité (que dit la tranche de la pile ?), surprise (carte rare), puis admiration (art immersif). Nostalgie du paquet réel.

**Saut et répétition.** L'animation d'ouverture est sautable [S] https://game8.co/games/Pokemon-TCG-Pocket/archives/483183 ; le carrousel aussi [S] https://screenrant.com/pokemon-tcg-pocket-do-pack-choices-matter-developer-response/. Un seul paquet toutes les 12 heures, réduit par des sabliers de paquet ; un abonnement ajoute un paquet par jour [S] https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_Pocket. Le rythme lent rend chaque ouverture rare, donc supportable en rituel complet. Les critiques notent que l'attente est une friction pour certains (Pocket Gamer) et que l'accès numérique rend la dépense plus facile (Shacknews) [S, même URL]. Une étude observationnelle de streams (dont Pocket) a trouvé que 93,1 % des ouvertures s'enchaînent en séries, liées à la présence d'offres temporaires et de monnaie visible, pas à la rareté tirée [S] https://pmc.ncbi.nlm.nih.gov/articles/PMC13414947/.

**Accessibilité.** Rien de sourcé.

---

### 3.5 Zenless Zone Zero (Recherche de signal)

**Phases.** [Durées NV, [V]] Sélection de canal, lancement, écrans de télévision qui défilent des lettres, puis révélation.

**Indices.** Un guide (GameWith, via résumé de recherche) dit que les écrans de télévision de l'aperçu affichent les lettres et couleurs de rareté avant chaque tirage : B bleu, A violet, S jaune ou doré. On peut compter les B bleus et les A violets pour estimer la composition du lot, et une lumière dorée distincte signale un S [F] https://gamewith.net/zenless-zone-zero/46255 (page 404 à la lecture, extrait de recherche). L'idée est un indice distribué : **chaque carte du tirage de dix a son propre écran**, donc l'information arrive par morceaux, pas en un seul flash. Taux de base : S 0,6 %, A 7,2 %, garantie A tous les 10 tirages et S dans les 90 [S] https://gosugamers.net/entertainment/features/72152-zenless-zone-zero-gacha-guide-agent-rarity-pity-bangboos-and-more-explained.

**Comment et pourquoi.** La télévision et le signal sont la fiction du jeu ; l'aperçu par écran est un indice au fil de l'eau, décomposé par carte. [NV, inférence].

**Émotion visée.** Lecture active, calcul de probabilité, petit plaisir de décryptage.

**Saut et répétition.** Rien de sourcé. **Accessibilité** : rien de sourcé.

---

### 3.6 Fate/Grand Order (invocation)

**Phases.** [Durées NV, [V]] Cercle d'invocation, puis cartes qui se retournent, puis servant.

**Indices.** L'anneau bleu peut virer à l'or pour un 4 ou 5 étoiles, et parfois à l'arc-en-ciel pour un 5 étoiles ; une carte argentée qui étincelle en or peut devenir un SR ou SSR [F] résumé de recherche d'après https://fategrandorder.fandom.com/wiki/Summoning (page refusée). Des joueurs rapportent des orbes dorés (4 ou 5 étoiles) et arc-en-ciel (5 étoiles), mais pas de garantie de servant vedette ; une carte simple est généralement un 3 étoiles qui peut quand même virer à l'or **en cours d'animation** [F] https://gamefaqs.gamespot.com/boards/180151-fate-grand-order/78053170?page=1 ; https://gamefaqs.gamespot.com/boards/180151-fate-grand-order/76427321. Donc FGO utilise la bascule tardive, contrairement à Wuthering Waves. Un intervenant avance que le résultat est décidé avant l'animation, qui serait purement cosmétique [F, même thread] ; c'est une opinion, pas une déclaration officielle.

**Comment et pourquoi.** Faux départ en bas de gamme puis montée soudaine : le « ça pourrait virer » dépend de la possibilité visible de changement. [NV, inférence]. FGO monte à un pic de 57,7 M$ brut en août autour de son anniversaire, dont 94 % au Japon [S] https://icon-era.com/statistics/gacha-game-revenue/ : la révélation vit dans un contexte de forte culture du tirage événementiel.

**Émotion visée.** Suspense par ruptures successives. **Saut/répétition** : rien de sourcé. **Accessibilité** : rien de sourcé.

---

### 3.7 Uma Musume: Pretty Derby (recrutement)

**Phases.** [Durées NV, [V]] Portail en forme de boxes de départ (« starting gates »), ouverture, apparition de l'umamusume.

**Indices.** GameWith décrit des indices de 3 étoiles garantis [F] https://gamewith.net/69656 (page 404 à la lecture, extrait de recherche) :
- trois couleurs de portail : argent, or, arc-en-ciel ; l'**arc-en-ciel garantit un 3 étoiles** ; un portail argent peut encore monter à l'ouverture ;
- un autre personnage (le Directeur) qui apparaît à la place de Tazuna, avec un éventail « So Intense! » : 3 étoiles garanti ;
- une porte ornée de luxe : 3 étoiles garanti ;
- le texte « Eclipse first, the rest nowhere » au-dessus du portail : 3 étoiles garanti, avec animation scintillante.
Un guide Game8 évoque d'autres indices (porte rouge, apparition du président Akikawa) que je n'ai pas pu recouper [F] résumé de recherche d'après https://game8.co/games/Umamusume-Pretty-Derby/archives/536311. Taux de 3 étoiles : 3 % au global, 0,75 % par carte vedette ; pas de pity classique mais des points d'échange (200 pour une SSR de la bannière) [F/S] résumé de recherche d'après https://gamerant.com/umamusume-pretty-derby-pity-system-guide/.

**Comment et pourquoi.** Beaucoup d'indices **discrets et nommables** (un personnage, un texte, un type de porte) : le joueur apprend un vocabulaire. [NV, inférence]. Le jeu mélange des **indices-garanties** (si cet élément apparaît, c'est un 3 étoiles) et des indices en pente (portail or vers arc-en-ciel : chance moyenne). C'est une grammaire riche, mais qui tombe vite dans le jeu de devinettes.

**Émotion visée.** Reconnaissance et plaisir de lire les signes. **Saut/répétition** : rien de sourcé. **Accessibilité** : rien de sourcé.

---

### 3.8 Dragon Ball Z Dokkan Battle (référence supplémentaire, hors top 10)

**Phases.** [Durées NV, [V]] Scène d'invocation avec Goku et d'autres personnages, ligne de transformation (Super Saiyan), Kamehameha, puis personnages affichés.

**Indices.** Les guides anciens associent des scènes à des garanties [F] https://www.gamerevolution.com/guides/424433-dbz-dokkan-battle-new-summon-animations-what-do-the-summon-animations-mean :
- « Bye guys » avec le verre qui se brise : SSR garanti ;
- « Thank you Dragon Balls » : SSR garanti ;
- Goku qui n'atteint pas le Super Saiyan : généralement un R ;
- Vegeta qui tourne autour de Goku avant le Kamehameha (multi) : forte chance de Super Vegito (LR ou exclusif Dokkan Fest) ;
- Kamehameha avec d'autres combattants : combinaisons de personnages qui annoncent une famille d'unités précise (Goku et Krillin ; Goku, Goten et Trunks ; etc.).
L'article précise qu'aucune invocation ne garantit d'éviter un doublon ou une unité faible. Ces tables sont anciennes et ne reflètent pas la version actuelle ; la page du wiki Fandom des écrans d'invocation (refusée à la lecture) mentionne que des mises à jour ont changé les animations [F, extrait de recherche] https://dbz-dokkanbattle.fandom.com/wiki/Summon_Screens. Un guide allemand indique que Goku qui devient Super Saiyan pendant le Kamehameha garantit au moins un SR ou SSR sur une invocation simple [F] https://www.giga.de/tipp/tipps-und-tricks-fuer-einsteiger-dragon-ball-z-dokkan-battle/.

**Comment et pourquoi.** Dokkan est le meilleur exemple de **scénario narratif d'indices** : la révélation est une petite scène avec une dramaturgie, non un code de couleur. Les scènes dorées/rares sont si rares qu'une fan wiki a un fil sur « la plus rare animation » [F] https://dbz-dokkanbattle.fandom.com/f/p/4400000000000361928 (titre vu en recherche seulement).

**Émotion visée.** Hype fan-service, attachement à la licence.

**Saut/répétition.** Un coût de 5 pierres par invocation simple, 50 pour dix [F] https://www.bluestacks.com/it/blog/game-guides/dragon-ball-z-dokkan-battle/dragonball-beginner-guide-it.html (extrait de recherche). **Contexte critique** : en novembre 2017, la vedette Kefla n'est presque pas sortie, ce qui a fait soupçonner une manipulation des taux ; l'éditeur a mis la gacha en pause, rendu l'accès à la liste des taux limité et remboursé les pierres dépensées [S] https://en.wikipedia.org/wiki/Dragon_Ball_Z:_Dokkan_Battle.

**Accessibilité** : rien de sourcé.

---

### 3.9 Love and Deepspace, Goddess of Victory: NIKKE, Naruto Mobile

Informations de révélation **quasi absentes** de ce que j'ai pu atteindre.

- **Love and Deepspace** : trois raretés (SSR, SR, R), personnages sous forme de cartes « Souvenirs » ; événement avec « Precise Wish » et pity [F] résumés de recherche d'après https://otome.com/2025/04/25/love-and-deepspace-awakening-heart-guide et https://www.pockettactics.com/love-and-deepspace/protocores. Aucune description d'animation. Le jeu est instructif surtout pour sa **fragilité commerciale** : -68 % en un mois après une polémique de scénario [S] https://www.pocketgamer.biz/love-and-deepspace-hits-record-low-with-68-spending-decline-after-valko-controversy/. Les artistes devraient visionner des captures.
- **NIKKE** : seuls les taux sont publiés (4 % de SSR en recrutement spécial dans un patch note) [S] https://blog.prydwen.gg/2024/12/24/nikke-patch-notes-ssr-rapi-red-hood/. Rien sur l'animation.
- **Naruto Mobile (Chine)** : pas d'information d'animation. Taux officiels de 2020 : fragments de ninja S à 7,5 %, A à 17,5 %, B à 10 % ; garantie de ninja complet sur 50 tirages, selon un guide Bilibili de 2021 [S/F] https://game.xiaomi.com/viewpoint/1267481814_1588060066264_16 ; https://www.bilibili.com/read/cv11489935/.

---

### 3.10 Références supplémentaires utiles aux artistes (hors top 10)

- **Arknights: Endfield** (recrutement) : un levier dont la lueur indique la rareté maximale du tirage (rouge = 6 étoiles garanti), puis des capsules qui tombent (rouge = 6 étoiles, or = 5, bleu = 4), puis un aperçu de rareté avec un fond arc-en-ciel pour un 6 étoiles, avant la révélation du personnage [F] https://gamewith.net/akendfield/72597. Dans l'Arknights d'origine, de la lumière sort du sac avant l'ouverture [F] https://gamewith.net/arknights/article/show/14989. Pattern : **deux niveaux d'indice successifs** (lot puis capsule).
- **Hearthstone** (carte physique-numérique, jeu de cartes) : cinq cartes face cachée ; survoler une carte la fait briller selon sa rareté avant retournement (aucune couleur pour commune, bleu rare, violet épique, orange légendaire) ; les raretés élevées sont révélées avec « a burst of colour and an enthusiastic announcement from the Innkeeper » [S] https://hearthstone.wiki.gg/wiki/Open_Packs. **Ouverture de masse** : on peut ouvrir jusqu'à 40 paquets à la fois ; les cartes de plus haute rareté sont montrées face cachée en premier, le reste dans une liste triée par rareté [S, même URL, patch 27.6.0.187190]. Les concepteurs notent que chaque paquet a sa propre animation d'ouverture construite sur un storyboard [F] extrait de recherche d'après https://toucharcade.com/2017/04/04/designing-hearthstone-card-packs-animations-iterations-ungoro-and-more-with-art-director-ben-thompson (page refusée).
- **Blue Archive** : la couleur du fond signale la présence d'un 3 étoiles (bleu = aucun, violet = au moins un), avec un bug connu où le fond reste bleu malgré un 3 étoiles ; le wiki recommande de regarder le flash à l'ouverture [F] https://bluearchive.fandom.com/wiki/Gacha (extrait de recherche).
- **Reverse: 1999** : la révélation ressemble à une carte retournée sur une table, en cohérence avec l'esthétique vintage [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture. Intéressant pour Atrium : un gacha qui utilise le décor du jeu plutôt qu'un effet générique.

---

## 4. Synthèse transversale

### 4.1 Patterns communs

1. **Couleur d'abord, identité ensuite.** Presque tous les jeux montrent la rareté avant le personnage. Grille de couleurs quasi universelle : bleu (bas), violet (milieu), doré (haut), arc-en-ciel ou blanc éblouissant (sommet) [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture ; https://samurai-gamers.com/wuthering-waves/wuwa-wish-rarity-indicator-guide/ ; https://www.ginx.tv/en/4-star-5-star-warp-animation-differences. L'écart entre « je sais que c'est rare » et « je vois ce que c'est » est la zone de plaisir que l'animation étire.
2. **Indices cumulés et redondants.** Honkai: Star Rail superpose billet, musique, couleur et porte. Arknights: Endfield en superpose trois paliers. Uma Musume empile cinq indices nommables. Le joueur construit son estimation en continu.
3. **Un indice agrégé pour le tirage multiple.** La porte de Honkai: Star Rail, la lueur du levier d'Endfield, le fond de Blue Archive, la couleur unique de Wuthering Waves codent le **maximum du lot**. Ensuite les raretés individuelles apparaissent. Cela fait deux couches de suspense avec un seul geste.
4. **Escalade par la rareté.** Les tirages rares reçoivent la pleine séquence cinématique ; les communs reçoivent une version courte ou la même séquence en plus simple [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture. Hearthstone fait de même avec une explosion de couleur et une annonce vocale réservées aux raretés élevées.
5. **Fiction et identité du jeu dans la mise en scène.** Train de Honkai: Star Rail, télévisions de ZZZ, portails de Uma Musume, cercle de FGO, paquet déchiré de Pocket, carte retournée de Reverse: 1999.
6. **Le résultat est déjà fixé.** Plusieurs sources le répètent [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture ; https://screenrant.com/pokemon-tcg-pocket-do-pack-choices-matter-developer-response/. Le geste (choix de paquet, déchirure) est de la mise en scène, pas du calcul.
7. **Garanties de pity visibles dans le design, pas dans l'animation.** Pity à 80 ou 90, garanties de 50/50 : ils plafonnent le coût et créent un sentiment de progression, mais l'animation n'en tient pas compte (sauf Capturing Radiance de Genshin) [S] https://en.wikipedia.org/wiki/Gacha_game.

### 4.2 Différences

- **Indice honnête ou faux indice.** Wuthering Waves : couleur fixe, jamais de bascule. Genshin : le 5 étoiles passe par le violet [F]. FGO : une carte simple peut virer à l'or [F]. Honkai: Star Rail : source discutée. Le choix est un levier de ton : la bascule crée du suspense mais donne parfois un sentiment d'être joué.
- **Chromatique ou tactile.** Pocket remplace la couleur codée par des étincelles, des bords de cartes visibles et une inclinaison à la main. Hearthstone utilise la lueur au survol. Les gacha asiatiques utilisent des cinématiques plus longues.
- **Cinématique ou rituel de geste.** Genshin et Honkai: Star Rail sont des séquences à regarder. Pocket est un geste à faire.
- **Culture du tirage multiple.** Genshin, Honkai: Star Rail, ZZZ : dix tirages à la fois. Pocket : cinq cartes, un paquet à la fois, avec une limite de temps.
- **Garantie lisible ou probabilité.** Uma Musume et Dokkan offrent des scènes qui garantissent une rareté ; Genshin offre une probabilité.

### 4.3 Ce qui distingue les meilleurs

Je n'ai pas de mesure de qualité objective. Voici ce que les sources suggèrent, avec prudence :
- **Une grammaire apprenable en un ou deux tirages** (Wuthering Waves, Hearthstone). La clarté prime sur la complexité.
- **Une promesse tenue.** Quand la couleur annonce, l'objet suit. Quand un indice est un faux indice, il s'inscrit dans une règle stable que le joueur finit par connaître.
- **Une intégration à la fiction ou au geste du jeu** (train, télévision, déchirure du paquet, carte retournée).
- **Un art reconnu par les joueurs et les critiques**, et non seulement un déluge d'effets. Pocket a été récompensé pour « the special artwork and visual effects of rare cards » [S] https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_Pocket.
- **Un rituel qu'on peut raccourcir** (saut, ouverture de masse triée par rareté) sans perdre le sommet.

Limite à ne pas oublier : ce dernier point est une inférence. Aucune des sources lues ne mesure la satisfaction par phase.

---

## 5. Transposable à Atrium

### 5.1 Contexte Atrium

- Une carte par génération, aucune monétisation, aucun pity, aucune quasi-réussite voulue.
- Le LLM génère d'abord le texte (nom, PV, lore, rareté SR/SSR/UR/LR, type parmi 6) ; l'illustration arrive en différé. L'attente va d'environ 10 s à plus de 90 s.
- Le joueur est seul, utilise l'app en solo, et la carte représente **son** projet : l'enjeu émotionnel est la reconnaissance, non le gain.
- Atrium a déjà un code visuel par matière de rareté (pierre, acier, argent, laque et or) et par type, avec un thème jour/nuit.

### 5.2 Ce qui s'applique

**a. Scène d'attente en boucle qui ne lasse pas (10 s à 90 s+).**
- Une attente de plus de 10 s exige un indicateur d'avancement qui dit **quoi** et pas seulement « chargement » : Nielsen Norman Group recommande, au-delà de 10 s, un retour sur la durée restante et un moyen d'interrompre ; si le travail total est inconnu, afficher le nom de chaque élément traité [S] https://www.nngroup.com/articles/response-times-3-important-limits/.
- L'« illusion du travail » (Buell et Norton, 2011) : montrer le travail en cours (ici : le LLM compose, l'atelier grave, l'illustration est peinte) augmente la valeur perçue, même quand l'attente atteint une minute ; la version « barre aveugle » fait le contraire, d'après un commentaire secondaire que je n'ai pas pu confirmer dans le papier [S] https://pubsonline.informs.org/doi/fpi/10.1287/mnsc.1110.1376 ; https://www.marketingweek.com/richard-shotton-labour-illusion/. Application : une scène d'atelier avec des **étapes nommées** (esquisse, gravure, pigments, scellé) plutôt qu'une boucle abstraite.
- La barre doit être honnête : ne jamais la faire stagner, mentir ou reculer [S] résumé de recherche d'après https://www.uxtigers.com/post/progress-indicators. Dans Atrium, l'attente de l'illustration est de durée inconnue : préférer des étapes réelles (texte reçu, illustration demandée, détourage) à un pourcentage inventé.
- Une scène en boucle doit **varier à l'intérieur d'une grammaire stable** (pas de séquence de 6 s répétée 15 fois). Je n'ai pas de source pour ce point ; c'est une recommandation du rédacteur [NV].

**b. Indices au fil de l'eau.**
- Le LLM livre d'abord les données (rareté, type, nom) ; l'illustration plus tard. On peut donc **faire monter les indices avec les données reçues**, comme la porte de Honkai: Star Rail code le maximum du lot avant les cartes. Par exemple : quand le type arrive, la scène prend la teinte du type ; quand la rareté arrive, la matière (pierre, acier, argent, laque et or) apparaît dans le cadre qui se forme.
- Choisir un **indice honnête** : la règle de Wuthering Waves (couleur = borne supérieure, jamais de bascule) correspond bien à une app sans monétisation, où il n'y a rien à vendre en trompant. Je recommande de ne pas faire de bascule trompeuse (voir section 6).
- Indice tactile à la Pocket : le cadre de la carte qui se forme au fur et à mesure, avec la matière de la rareté visible **avant** que l'illustration n'arrive. L'écart « je connais la rareté, pas encore la créature » est exactement la zone de plaisir décrite par HostedGG [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture, et l'attente d'illustration le crée gratuitement.

**c. Dévoilement dosé par rareté.**
- Pratique commune : escalade de la séquence avec la rareté [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture. Pour Atrium : SR court et sobre, SSR plus long, UR et LR avec la pleine séquence (matière, ouverture, éclat). L'asymétrie fait que la LR **se sent** exceptionnelle, ce qui compte car la rareté est liée à la difficulté technique du projet (RG-04a), pas au hasard.
- Rappel de cadrage : en gacha, la rareté est un **tirage chanceux**. Dans Atrium, c'est une **évaluation de difficulté**. La célébration ne devrait donc pas dire « tu as eu de la chance » mais « voici ton projet, et il est ambitieux ». Cette nuance est de moi [NV] ; elle change le ton (gravure, inscription, scellé) plus que l'intensité (explosion, confettis).

**d. Version courte.**
- Le joueur de gacha saute les tirages de farm et garde la révélation complète pour les moments qui comptent [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture. Pocket permet de sauter [S] https://game8.co/games/Pokemon-TCG-Pocket/archives/483183. Hearthstone permet d'ouvrir 40 paquets d'un coup avec la plus haute rareté d'abord [S] https://hearthstone.wiki.gg/wiki/Open_Packs.
- Pour Atrium : la première génération joue la séquence complète. Un bouton « Passer » est visible dès le début et le résultat reste consultable. Une préférence ou une détection (« plusieurs cartes générées dans la même heure ») propose la version courte. La carte exposée doit toujours finir par se montrer entière, pour éviter que le saut prive le joueur de la carte.
- Un tap qui accélère et un Échap qui saute jusqu'au résultat, comme dans un exemple de projet open source [S] https://github.com/jedmund/hensei-web/pull/948 (résumé de recherche) : le bouton de saut doit avoir une zone cliquable fiable, un bug réel de cette PR était que les clics passaient à travers.

**e. Réduction des animations et sécurité.**
- Respecter `prefers-reduced-motion` : conserver l'animation par défaut et la remplacer sous `reduce` par une alternative plus douce (fondu plutôt qu'échelle) [S] https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion. C'est déjà une règle du projet pour le décor de l'atrium (CLAUDE.md : `prefers-reduced-motion` coupe tout).
- WCAG 2.3.1 : pas plus de trois flashs par seconde, et zone de flash limitée à environ 341 x 256 px sur une fenêtre de 1024 x 768 [S] https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html. Les « éclats blancs » de fin de séquence sont le risque. Un joueur d'Epic Seven s'est plaint de deux flashs blancs complets lors du tirage [F] extrait de recherche d'après https://page.onstove.com/epicseven/global/view/10548801.

**f. Rituel, mémoire, partage.**
- Pocket permet de **revoir** l'animation d'une carte immersive en appui long [S] https://www.thebackdash.com/pokemon/how-to-collect-every-immersive-card-in-pokemon-tcg-pocket. Pour Atrium, une relecture de la révélation depuis la fiche de la carte donne du sens aux pièces de collection.
- Le plaisir de **regarder quelqu'un d'autre tirer** est social [S] https://hostedgg.com/blog/gacha-pull-party-banner-day-culture ; Atrium est solo, donc ce levier ne s'applique pas, mais l'export d'une image de la carte au moment de la révélation reste possible [NV].

### 5.3 Ce qui ne s'applique pas

- **Suspense lié à la dépense et à la probabilité.** Rien n'a été payé, rien n'est tiré au sort : la rareté est fixée par le LLM ou l'utilisateur (RG-04a). Une révélation qui simule le hasard serait un mensonge de design.
- **Pity, 50/50, bannières vedette, limites de temps entre ouvertures.** Pas de monnaie, pas de rotation, aucun intérêt à ralentir la cadence.
- **Le tirage de dix.** Une carte à la fois. La question du « multi-tirage » devient celle de la **répétition d'une génération par jour** : c'est le rituel du quotidien qu'il faut rendre supportable, pas un lot.
- **Variable reward timing comme moteur d'engagement.** Dans les gacha, « the uncertainty is the product » [S] https://cogconnected.com/2026/09/why-loot-boxes-feel-like-winning/. Dans Atrium, le produit est la gestion du projet ; l'animation est une récompense, pas un hameçon.
- **Célébration longue obligatoire.** Les gacha peuvent imposer 5 à 10 s parce que le joueur les paie ; Atrium ajoute une attente réelle de 10 à 90 s : la révélation finale doit être courte, car le joueur a déjà attendu.
- **Indices-garanties à la Uma Musume ou Dokkan** : une grammaire de dix indices à apprendre est trop lourde pour une génération occasionnelle.

---

## 6. Mécaniques de manipulation

Faits et pratiques propres au jeu d'argent, signalés pour que l'équipe décide de ce qu'elle garde. Pas de jugement.

| Mécanique | Ce que c'est | Où on la voit | Source |
|---|---|---|---|
| **Quasi-réussite (near miss)** | Le tirage montre un instant un objet rare puis s'arrête sur un autre. | Décrite pour les gacha en général ; faux-semblants de couleur (violet qui monte à l'or, lueur qui s'attarde). | [S] https://en.wikipedia.org/wiki/Gacha_game ; https://hostedgg.com/blog/gacha-pull-reveal-color-culture |
| **Faux indice de rareté** | La couleur ou l'effet monte puis redescend (ou l'inverse), alors que le résultat est fixé dès le lancement. | Genshin (5 étoiles passe par le violet), FGO (carte simple qui vire à l'or) : tous deux [F]. | [F] voir 3.1 et 3.6 |
| **Faux choix** | Le joueur choisit un paquet ou un geste qui n'influe pas sur le tirage. | Pocket : carrousel de paquets, paquets pliés. | [S] https://screenrant.com/pokemon-tcg-pocket-do-pack-choices-matter-developer-response/ ; https://ptcgpocket.gg/?p=1258 |
| **Faux suspense lié à la dépense** | L'attente est étirée au moment précis où le joueur vient de payer. | Générique ; HostedGG : « the fake-out is not a trick they resent, it is the ride they showed up for ». | [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture |
| **Célébration d'un faux gain (« losses disguised as wins »)** | Effets sonores et visuels de victoire pour un résultat inférieur à la mise. | Concept de la recherche sur les machines à sous. **Je n'ai trouvé aucune étude le testant sur les loot boxes.** | Recherche : l'expression n'est pas apparue dans les sources lues. |
| **Variable-ratio reinforcement** | Récompense à intervalle aléatoire, modèle de renforcement le plus résistant. | Reliée aux gacha par des chercheurs. | [S] https://en.wikipedia.org/wiki/Gacha_game |
| **Pity, garanties, 50/50** | Garanties de rareté après N tirages. Peuvent servir de plafond de prix, mais créent aussi un sentiment de piège (« sunk cost »). | Genshin (90), ZZZ (90), Wuthering Waves (80), Uma Musume (200 points). | [S] https://en.wikipedia.org/wiki/Gacha_game ; https://gosugamers.net/entertainment/features/72152-zenless-zone-zero-gacha-guide-agent-rarity-pity-bangboos-and-more-explained |
| **Monnaie intermédiaire et prix opaques** | Monnaie virtuelle à plusieurs niveaux qui masque le coût réel. | Visée par le règlement FTC contre miHoYo (20 M$, 2025). | [S] https://en.wikipedia.org/wiki/Genshin_Impact |
| **Taux affichés ou cachés** | Obligation de divulguer les probabilités dans certains pays. | Chine, plusieurs juridictions ; Belgique et Pays-Bas jugent les gacha comme du jeu d'argent. | [S] https://en.wikipedia.org/wiki/Gacha_game |
| **Offres temporaires et monnaie visible** | Offres à durée limitée, monnaie visible dans la boutique. | Associées à des séries d'ouvertures (OR 7,79 et 6,27) dans une étude de streams. | [S] https://pmc.ncbi.nlm.nih.gov/articles/PMC13414947/ |
| **Mise en scène à rareté asymétrique** | Dépenser de grosses séquences de réaction pour les pulls rares et rien pour les autres. | Universel. | [S] https://hostedgg.com/blog/gacha-pull-reveal-color-culture |
| **Attente et accès restreint** | Un paquet toutes les 12 h, sabliers payants, rythme mensuel des extensions. | Pocket. | [S] https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_Pocket ; https://www.pockettactics.com/pokemon-tcg-pocket/card-acquisition |

**Nuances de preuve à garder en tête.**
- Une étude observationnelle de 13 streams (490 ouvertures, dont Pocket) n'a **pas** trouvé que les quasi-réussites expliquent la poursuite des ouvertures (94,6 % de poursuite après quasi-réussite contre 88,5 % sans, écart non significatif, p = 0,167), ni que la rareté tirée la prédit. Elle note que 93,1 % des ouvertures s'enchaînent en séries, liées aux offres temporaires et à la monnaie visible. Échantillon petit, non représentatif, non causal [S] https://pmc.ncbi.nlm.nih.gov/articles/PMC13414947/.
- Une revue de la littérature sur la quasi-réussite aux machines à sous note que l'effet est plus nuancé que le récit courant [S] résumé de recherche d'après https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7214505/.
- Des études citées par Wikipédia estiment que plus de 50 % des mineurs joueurs de gacha montrent des tendances proches du jeu d'argent, dont 5 % avec des habitudes problématiques [S] https://en.wikipedia.org/wiki/Gacha_game (chiffre de seconde main, non vérifié dans les études d'origine).

**Ce que cela implique, en fait, pour Atrium** (liste de décisions à prendre, pas de recommandation morale) :
1. Pas de faux indice : la couleur ou matière montrée tôt est la rareté définitive.
2. Pas de faux choix : si le joueur a une interaction (déchirer, tourner, toucher), elle doit être soit cosmétique et le dire, soit réelle.
3. Pas de célébration plus forte que le résultat (c'est une carte, pas un jackpot).
4. Si l'équipe veut du suspense, il vient de l'attente réelle (illustration en cours), pas d'un délai artificiel ajouté après qu'elle est terminée.

---

## 7. Liste des sources

**Revenus et marché**
- EOG, Gacha revenue, août 2026 : https://eog.gg/revenue/
- Game8 / GachaRevenue (Sensor Tower), septembre 2026 : https://game8.co/articles/latest/genshin-hsr-naruto-mobile-top-gacha-game-revenue-rankings-september-2026-zzz-falls-from-top-10
- HostedGG, revenus juin 2026 (Sensor Tower) : https://hostedgg.com/revenue
- Icon Era (AppMagic et EOG), août 2026 : https://icon-era.com/statistics/gacha-game-revenue/
- TechWiser, mars 2026 : https://techwiser.com/gacha-games-revenue-ranking-charts/
- Sensor Tower, marché du jeu au S1 2026 (via GameDev Reports) : https://gamedevreports.substack.com/p/sensor-tower-the-gaming-market-in
- PocketGamer.biz, Love and Deepspace : https://www.pocketgamer.biz/love-and-deepspace-hits-record-low-with-68-spending-decline-after-valko-controversy/
- Wikipedia, Pokémon TCG Pocket : https://en.wikipedia.org/wiki/Pok%C3%A9mon_Trading_Card_Game_Pocket
- Wikipedia, Dokkan Battle : https://en.wikipedia.org/wiki/Dragon_Ball_Z:_Dokkan_Battle
- Wikipedia, Genshin Impact : https://en.wikipedia.org/wiki/Genshin_Impact
- Wikipedia, Gacha game : https://en.wikipedia.org/wiki/Gacha_game

**Animations et indices par jeu**
- HostedGG, grammaire des couleurs : https://hostedgg.com/blog/gacha-pull-reveal-color-culture
- HostedGG, soirées de tirage : https://hostedgg.com/blog/gacha-pull-party-banner-day-culture
- Honkai: Star Rail, GINX TV : https://www.ginx.tv/en/4-star-5-star-warp-animation-differences ; skip : https://www.ginx.tv/en/honkai-star-rail/skip-ultimate-animation
- Wuthering Waves, Samurai Gamers : https://samurai-gamers.com/wuthering-waves/wuwa-wish-rarity-indicator-guide/ ; wiki : https://wutheringwaves.fandom.com/wiki/Featured_Resonator_Convene
- Genshin (discussions Fandom, accès refusé, extraits de recherche) : https://genshin-impact.fandom.com/f/p/4400000000000309937 ; https://genshin-impact.fandom.com/f/p/4400000000000312675 ; Game8 Capturing Radiance : https://game8.co/games/Genshin-Impact/archives/468191 ; Codashop : https://news.codashop.com/ph/?p=29122
- Pokémon TCG Pocket : https://serebii.net/tcgpocket/preview/ ; https://gamerant.com/pokemon-tcg-pocket-tilt-cards-edge-peeking/ ; https://screenrant.com/pokemon-tcg-pocket-do-pack-choices-matter-developer-response/ ; https://ptcgpocket.gg/?p=1258 ; https://game8.co/games/Pokemon-TCG-Pocket/archives/483183 ; https://www.thebackdash.com/pokemon/how-to-collect-every-immersive-card-in-pokemon-tcg-pocket ; entretien développeur : https://play.google.com/store/apps/editorial?id=mc_games_editorialmd_pokemontcgpocket_interview_ryotsujikawa_and_satorunagaya_fcp&hl=en_US ; GameWith : https://gamewith.net/pokemon-tcg-pocket/49002
- Zenless Zone Zero : https://gamewith.net/zenless-zone-zero/46255 ; https://gosugamers.net/entertainment/features/72152-zenless-zone-zero-gacha-guide-agent-rarity-pity-bangboos-and-more-explained
- FGO : https://fategrandorder.fandom.com/wiki/Summoning ; https://gamefaqs.gamespot.com/boards/180151-fate-grand-order/78053170?page=1 ; https://gamefaqs.gamespot.com/boards/180151-fate-grand-order/76427321
- Uma Musume : https://gamewith.net/69656 ; https://game8.co/games/Umamusume-Pretty-Derby/archives/536311 ; https://gamerant.com/umamusume-pretty-derby-pity-system-guide/
- Dokkan Battle : https://www.gamerevolution.com/guides/424433-dbz-dokkan-battle-new-summon-animations-what-do-the-summon-animations-mean ; https://dbz-dokkanbattle.fandom.com/wiki/Summon_Screens ; https://www.giga.de/tipp/tipps-und-tricks-fuer-einsteiger-dragon-ball-z-dokkan-battle/ ; https://www.bluestacks.com/it/blog/game-guides/dragon-ball-z-dokkan-battle/dragonball-beginner-guide-it.html
- Love and Deepspace : https://otome.com/2025/04/25/love-and-deepspace-awakening-heart-guide ; https://www.pockettactics.com/love-and-deepspace/protocores
- NIKKE : https://blog.prydwen.gg/2024/12/24/nikke-patch-notes-ssr-rapi-red-hood/
- Naruto Mobile : https://game.xiaomi.com/viewpoint/1267481814_1588060066264_16 ; https://www.bilibili.com/read/cv11489935/
- Arknights et Endfield : https://gamewith.net/arknights/article/show/14989 ; https://gamewith.net/akendfield/72597
- Hearthstone : https://hearthstone.wiki.gg/wiki/Open_Packs ; https://toucharcade.com/2017/04/04/designing-hearthstone-card-packs-animations-iterations-ungoro-and-more-with-art-director-ben-thompson
- Blue Archive : https://bluearchive.fandom.com/wiki/Gacha

**Psychologie, attente, accessibilité**
- Étude observationnelle des ouvertures de loot boxes en direct : https://pmc.ncbi.nlm.nih.gov/articles/PMC13414947/
- Revue de la quasi-réussite : https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7214505/
- COGconnected, loot boxes : https://cogconnected.com/2026/09/why-loot-boxes-feel-like-winning/
- Nielsen Norman Group, limites de temps de réponse : https://www.nngroup.com/articles/response-times-3-important-limits/
- Nielsen, indicateurs de progression : https://www.uxtigers.com/post/progress-indicators
- Buell et Norton, labor illusion : https://pubsonline.informs.org/doi/fpi/10.1287/mnsc.1110.1376 ; https://www.marketingweek.com/richard-shotton-labour-illusion/
- WCAG 2.2, critère 2.3.1 : https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
- MDN, `prefers-reduced-motion` : https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- Plainte sur les flashs (Epic Seven) : https://page.onstove.com/epicseven/global/view/10548801
- Exemple de projet ouvert (saut, Échap, mouvement réduit) : https://github.com/jedmund/hensei-web/pull/948

---

## 8. Ce que les artistes doivent vérifier eux-mêmes

1. **Chronométrer en vidéo** : durée de chaque phase (lancement, indice, révélation, célébration) pour Genshin, Honkai: Star Rail, Wuthering Waves, Zenless Zone Zero et Pocket, en tirage simple puis multiple. Aucun chiffre sourcé n'existe ici, sauf « moins de trois secondes » pour le moment décisif (HostedGG).
2. **Observer le son** : changements de musique (Honkai: Star Rail, selon GINX TV), sons de rareté (Pocket, Hearthstone). Aucune source lue ne décrit un design sonore précis.
3. **Observer la caméra** : mouvements, zooms, cadrage. Aucune source lue ne les décrit.
4. **Confirmer le saut** : emplacement et comportement du bouton de saut dans chaque jeu, y compris en tirage multiple.
5. **Confirmer les faux indices** : le passage du violet à l'or dans Genshin et la bascule tardive de FGO ne reposent que sur des témoignages de joueurs.
6. **Mesurer l'accessibilité** : présence d'un réglage de mouvement réduit ou d'avertissement de photosensibilité dans chaque jeu.
7. **Compléter les trous** : NIKKE, Love and Deepspace, Naruto Mobile.
