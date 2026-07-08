# Product

## Register

brand

## Users

Utilisateur solo (l'auteur lui-même). Contexte d'usage : début ou fin de session de travail — choisir une carte à piocher, cocher une quête terminée, savourer une carte devenir Shiny. Pas de pression de temps. L'outil est une récompense en soi.

**Surfaces :**
- **Mobile via PWA — 80% de l'usage.** Consultation rapide, cocher une quête entre deux tâches, contempler ses cartes. Interactions tactiles, une main, debout ou en déplacement.
- **Desktop via navigateur — 20% de l'usage.** Création de carte (LLM + formulaire), inspection détaillée, session longue.

## Product Purpose

Atrium est un gestionnaire de projets personnels gamifié sous forme de jeu de cartes à collectionner — inspiré de Pokémon TCG Pocket. Chaque projet devient une carte-monstre générée par LLM, qui évolue au fil des quêtes cochées (Base → Nv1 → Nv2). Les cartes rares (UR/LR) portent en plus un habillage holographique (Holo/Holo Suprême), indépendant de cette évolution — un signal de préciosité, pas un stade de plus ([issue #53](https://github.com/ouro84/atrium/issues/53)). Le produit transforme la discipline du projet solo en rituel collectible.

Succès : l'utilisateur revient non par obligation, mais par envie de voir évoluer ses cartes.

## Brand Personality

**Majestueux / Rare / Vivant.**

Majestueux : chaque carte mérite d'être contemplée. L'interface ne se contente pas d'afficher — elle expose.
Rare : tout ce qui s'affiche est sélectionné, non générique. L'effet Shiny est un événement, pas une case à cocher.
Vivant : l'interface répond, scintille, respire. Pas statique, pas morte.

## Anti-references

- **SaaS dark mode générique** : fond slate-gray, accent violet/indigo, sans personnalité. L'exact look de Vercel, Linear, ou Notion dark. Atrium ne ressemble à aucun outil de prod.
- **App mobile TCG (Clash of Clans, PTCGP mobile UI)** : interfaces surchargées, boutons qui clignotent, HUD partout. Atrium est sobre, tactile, éditorial. Mobile ne veut pas dire bruyant.
- **Kanban / Trello / to-do list** : aucune colonne, aucune carte grise alignée. Les cartes Atrium sont des œuvres, pas des tickets.

## Design Principles

1. **Les cartes sont la star.** Tout ce qui entoure une carte doit s'effacer pour qu'elle existe pleinement. Fond, layout, nav — au service de la carte, jamais en compétition.
2. **Majesté sans bruit.** Grande ambition visuelle, exécution sobre. Chaque effet (holo, glow, shimmer) est justifié par l'état de la carte — rareté ou stade. Pas d'effet décoratif sans signification.
3. **La rareté se voit, elle ne se lit pas.** SR, SSR, UR, LR doivent être immédiatement lisibles visuellement — bordure, matière, lumière. Pas besoin de lire l'étiquette.
4. **Le vivant dans chaque état.** Loading, empty, évolution, Shiny — chaque transition est un moment. Rien ne pop sans raison, rien ne disparaît brutalement.
5. **Mobile-first, premium partout.** 80% de l'usage est tactile, une main, en déplacement. Le mobile n'est pas une réduction du desktop — c'est la surface principale. Desktop l'étend pour les tâches lourdes (création LLM, inspection). Chaque écran est conçu mobile en premier, enrichi sur grand écran.

## Accessibility & Inclusion

WCAG AA minimum : contrastes texte ≥ 4.5:1 sur fond, grandes tailles ≥ 3:1.
`prefers-reduced-motion` respecté sur toutes les animations — alternatives crossfade ou instantanées.
Navigation clavier fonctionnelle sur les interactions principales.
