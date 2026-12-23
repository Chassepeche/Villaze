# Assets — contrat des fichiers V0.3.2

Tous les PNG sont facultatifs : un fichier absent ou illisible laisse la représentation géométrique de l’entité. Les chemins et noms ci-dessous constituent un contrat stable. Les fichiers fournis par le propriétaire ne sont jamais modifiés, renommés, déplacés ou réécrits par le jeu.

## Ajouter et visualiser un sprite

1. Déposer le PNG dans le répertoire exact indiqué. Respecter les minuscules ASCII et les tirets. Les URL Phaser correspondent au chemin `public/` sans ce préfixe : `/assets/buildings/house.png`, par exemple.
2. Avec `npm run dev`, recharger la page après l’ajout ou le remplacement du fichier. Aucun changement de code n’est nécessaire. Après une compilation locale, relancer `npm run build` pour inclure un nouveau fichier dans la découverte des assets.
3. Le sprite remplace automatiquement la forme correspondante. Les fichiers manquants n’empêchent pas les autres sprites de fonctionner. Un PNG illisible revient aussi à la forme temporaire.
4. Le jeu ne change jamais les pixels du fichier. Seule la taille **d’affichage** est ajustée proportionnellement pour tenir dans l’emprise logique ; une proportion différente laisse de l’espace libre au lieu de déformer le dessin. Les clics, collisions, coûts et trajets restent définis par le modèle.

PNG transparent recommandé pour les bâtiments et personnages. Le rendu utilise le filtrage nearest-neighbor et aucun lissage bilinéaire. Aux zooms non entiers, certains pixels occupent inévitablement des largeurs d’écran différentes ; l’interpolation des déplacements et le lissage actuel du zoom sont conservés.

## Terrain

Les textures actives du sol doivent mesurer **exactement 32 × 32 pixels**. Une image d’une autre taille est ignorée pour le terrain. L’emprise reste une case.

| Asset | Chemin exact | Nom attendu | Dimensions | Emprise | Statut |
| --- | --- | --- | --- | --- | --- |
| Herbe principale | `public/assets/terrain/grass.png` | `grass.png` | 32 × 32 | 1 × 1 | Facultatif ; nécessaire pour activer le terrain texturé |
| Variante d’herbe 1 | `public/assets/terrain/grass-1.png` | `grass-1.png` | 32 × 32 | 1 × 1 | Facultatif |
| Variante d’herbe 2 | `public/assets/terrain/grass-2.png` | `grass-2.png` | 32 × 32 | 1 × 1 | Facultatif |
| Variante d’herbe 3 | `public/assets/terrain/grass-3.png` | `grass-3.png` | 32 × 32 | 1 × 1 | Facultatif |
| Ancien gabarit de sol | `public/assets/terrain/ground.png` | `ground.png` | 32 × 32 | 1 × 1 | Ancien nom conservé ; non utilisé par la règle `grass.png` |

Répartition par défaut, centralisée dans `CONFIG.terrainWeights` : **90 %, 5 %, 3 %, 2 %**. Si une variante est absente ou invalide, sa case utilise `grass.png`, sans redistribuer les probabilités. Si `grass.png` est absent ou invalide, le fond actuel reste affiché, même si des variantes sont présentes. Le fichier historique `ground.png` reste intact ; pour activer le sol avec ce dessin, le propriétaire peut en déposer lui-même une copie sous le nom `grass.png`.

La distribution est calculée une seule fois depuis la seed sauvegardée, avec un générateur décoratif indépendant du gameplay. Elle reste identique pendant le jeu, les déplacements, les zooms et les rechargements à seed et fichiers identiques. Ajouter une variante ne change que les cases qui lui étaient déjà attribuées. Aucun champ de sauvegarde supplémentaire n’est nécessaire.

Le rendu du terrain est mis en cache en mémoire graphique par blocs adaptés à la taille maximale des textures supportée par le navigateur, sans création d’un fichier image et sans modification des PNG sources. Les blocs sont libérés lors d’un changement de carte. Il n’y a ni tirage aléatoire ni recomposition du terrain à chaque image.

## Bâtiments et gisements

| Asset | Chemin exact | Nom attendu | Dimensions recommandées | Emprise | Statut |
| --- | --- | --- | --- | --- | --- |
| Hôtel de ville | `public/assets/buildings/town-hall.png` | `town-hall.png` | 96 × 96 | 3 × 3 | Facultatif, chemin principal |
| Hôtel de ville, compatibilité du fichier déjà déposé | `public/assets/terrain/town-hall.png` | `town-hall.png` | 96 × 96 | 3 × 3 | Facultatif ; utilisé si le chemin principal est absent |
| Maison | `public/assets/buildings/house.png` | `house.png` | 64 × 64 | 2 × 2 | Facultatif |
| Champ de blé | `public/assets/buildings/wheat-field.png` | `wheat-field.png` | 96 × 64 | 3 × 2 | Facultatif |
| Foreuse inactive | `public/assets/buildings/drill-idle.png` | `drill-idle.png` | 32 × 32 | 1 × 1 | Facultatif |
| Foreuse active | `public/assets/buildings/drill-active.png` | `drill-active.png` | 32 × 32 statique, ou planche historique 128 × 32 | 1 × 1 | Facultatif |
| Entrepôt | `public/assets/buildings/warehouse.png` | `warehouse.png` | 64 × 64 | 2 × 2 | Facultatif |
| Gisement de fer | `public/assets/resources/iron-deposit.png` | `iron-deposit.png` | 32 × 32 | 1 × 1 | Facultatif |

Les images sont centrées dans leur emprise et proportionnellement ajustées à celle-ci. Une foreuse recouvre le gisement sans changer ses coordonnées sauvegardées. `drill-active.png` est choisi lorsque le stockage n’est pas plein ; `drill-idle.png` lorsqu’il est plein. S’il n’existe qu’une des deux images, elle sert dans les deux états. Pour une planche de 128 × 32, seule la première image de 32 × 32 est affichée : aucune animation n’est créée.

Les cadres utiles de sélection, de destination mise en évidence et de placement restent superposés aux sprites.

## Humains et robots

Le plus simple est de fournir `human.png` et/ou `robot.png`, images statiques autonomes. Elles sont prioritaires dans toutes les activités. Les anciens noms `villager-*` désignent toujours les humains.

| Asset | Chemin exact | Nom attendu | Dimensions recommandées | Emprise | Statut |
| --- | --- | --- | --- | --- | --- |
| Humain statique | `public/assets/characters/human.png` | `human.png` | 32 × 32 | Position d’un travailleur | Facultatif, prioritaire |
| Robot statique | `public/assets/characters/robot.png` | `robot.png` | 32 × 32 | Position d’un travailleur | Facultatif, prioritaire |
| Humain au repos | `public/assets/characters/villager-idle.png` | `villager-idle.png` | 32 × 32, ou planche 32 × 128 | Position d’un travailleur | Facultatif |
| Humain en marche | `public/assets/characters/villager-walk.png` | `villager-walk.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |
| Humain au travail | `public/assets/characters/villager-work.png` | `villager-work.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |
| Humain portant une récolte | `public/assets/characters/villager-carry.png` | `villager-carry.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |
| Humain portant du fer | `public/assets/characters/villager-carry-iron.png` | `villager-carry-iron.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |
| Robot au repos | `public/assets/characters/robot-idle.png` | `robot-idle.png` | 32 × 32, ou planche 32 × 128 | Position d’un travailleur | Facultatif |
| Robot en marche | `public/assets/characters/robot-walk.png` | `robot-walk.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |
| Robot au travail | `public/assets/characters/robot-work.png` | `robot-work.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |
| Robot portant une ressource | `public/assets/characters/robot-carry.png` | `robot-carry.png` | 32 × 32, ou planche 128 × 128 | Position d’un travailleur | Facultatif |

Une planche ayant exactement les dimensions historiques indiquées fournit uniquement son image supérieure gauche de 32 × 32. L’ordre de lignes historique bas, gauche, droite, haut reste réservé ; aucune direction animée ni animation nouvelle n’est implémentée. Un fichier d’une autre dimension est traité comme une image autonome et ajusté proportionnellement dans une zone de 32 × 32.

En l’absence d’image statique prioritaire, le jeu essaie l’image de l’activité (portage, travail, marche, repos), puis les autres images disponibles du même type de travailleur. Si aucune n’existe, le robot reste un carré et l’humain un cercle. Les pieds du sprite sont ancrés au point interpolé `(x + 0,5) × 32`, `(y + 0,5) × 32`. Le clic teste ses limites visuelles, sans modifier les collisions ou les déplacements. La sélection et les cargaisons restent identifiables.

## Ressources transportées et interface

| Asset | Chemin exact | Nom attendu | Dimensions recommandées | Emprise | Statut |
| --- | --- | --- | --- | --- | --- |
| Blé porté | `public/assets/resources/wheat-cargo.png` | `wheat-cargo.png` | 16 × 16 | Surcouche du travailleur | Facultatif, affiché dans une zone de 12 × 12 |
| Fer porté | `public/assets/resources/iron-cargo.png` | `iron-cargo.png` | 16 × 16 | Surcouche du travailleur | Facultatif, affiché dans une zone de 12 × 12 |
| Icône or | `public/assets/ui/gold.png` | `gold.png` | 24 × 24 | Interface, sans collision | Facultatif, réservé à une intégration UI ultérieure |
| Icône blé | `public/assets/ui/wheat.png` | `wheat.png` | 24 × 24 | Interface, sans collision | Facultatif, réservé à une intégration UI ultérieure |
| Icône population | `public/assets/ui/population.png` | `population.png` | 24 × 24 | Interface, sans collision | Facultatif, réservé à une intégration UI ultérieure |
| Icône fer | `public/assets/ui/iron.png` | `iron.png` | 24 × 24 | Interface, sans collision | Facultatif, réservé à une intégration UI ultérieure |

Sans image de cargaison, le petit carré jaune ou violet actuel reste utilisé. Les compteurs HTML restent inchangés : cette version n’ajoute pas de décoration à l’interface. Les chemins d’icônes antérieurement documentés restent réservés et stables.

`public/assets/effects/` et `public/assets/audio/` restent réservés, sans fichier demandé pour cette version. Les fichiers autres que PNG ne sont pas chargés par ce système.
