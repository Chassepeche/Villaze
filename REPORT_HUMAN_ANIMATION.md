# Villaze — animation directionnelle des humains

Les villageois humains utilisent désormais quatre marches et huit orientations statiques. Les robots gardent leur rendu historique. Le modèle, les sauvegardes, les déplacements, les coûts, l’alimentation et le pathfinding n’ont pas été modifiés par cette intervention.

## Conversion

`python3 scripts/convert-characters.py` reconstruit les GIF avec Pillow, puis produit cinq spritesheets RGBA **256 × 32**, soit huit frames de **32 × 32** chacune, dans `public/assets/characters/human/`. Les orientations du ZIP sont documentées précisément dans [ASSETS.md](ASSETS.md).

Les trois GIF sources mesurent **44 × 44**, avec **8 frames de 200 ms**, soit une boucle de 1,6 s. Le recadrage commun `(6,6)–(38,38)` conserve tout le personnage sans redimensionnement ni recentrage individuel. L’ouest est le miroir de chaque frame est. La transparence, les oscillations naturelles et les pixels originaux sont conservés. Les empreintes SHA-256 des quatre sources sont inchangées : [analyse et empreintes](docs/human-animation/conversion.json).

## Rendu

Le contrôleur graphique suit la distance réellement parcourue par le point interpolé. Une hystérésis stabilise les diagonales ; l’arrêt affiche immédiatement l’orientation statique, avec huit directions possibles vers le lieu de travail. Les cycles décalés selon l’identifiant n’utilisent aucun hasard du gameplay et n’ajoutent aucun champ aux sauvegardes.

Une boucle correspond à 32 pixels parcourus. Les durées originales répartissent les frames dans le cycle ; à 80 pixels/s, celui-ci dure 0,4 s. Les quatre animations Phaser et les cinq textures sont partagées. Les sprites sont créés une fois, conservés entre les ticks et rendus en nearest-neighbor. L’horloge native est suspendue au profit du suivi par distance, y compris pendant les pauses de visibilité.

Les charges sont décalées selon l’orientation et passent derrière le personnage au nord. Les icônes existantes et leurs formes de repli restent disponibles. Une marche manquante utilise la vue statique ; un profil ou atlas statique absent/invalide utilise les anciens personnages.

## Validation

- Conversion : **4 tests Python réussis**, incluant GIF différentiel, transparence, recadrage commun, miroir exact, reproductibilité et préservation des sources.
- `npm test` : **165 tests réussis**, dont 9 nouveaux tests du contrôleur graphique.
- `npm run test:browser` : **49 tests réussis**, dont 5 nouveaux scénarios de personnages.
- `npm run build` : réussi. L’avertissement historique de taille du bundle Phaser demeure.
- Aucun commit ni push.

Les nouveaux scénarios navigateur vérifient les quatre marches, les changements de direction, les arrêts/reprises, les huit orientations, la pause, les transports de blé/fer, les déplacements alimentaires, les travailleurs agricoles, les zooms 0,5×/1×/2×/3× et les replis. Le scénario de charge utilise **100 humains simultanés**, conserve exactement les mêmes 100 sprites et vérifie les quatre définitions d’animation partagées.

Sur le dernier passage, la mise à jour complète de la scène prend **2.3 ms en médiane et 5.1 ms au 95e percentile**. Les intervalles rAF globaux sont de 106.0 / 142.5 ms sur cet environnement Chromium headless : ils incluent les contraintes du rendu du navigateur et ne permettent pas de promettre 60 images/s. Le test vérifie la stabilité des objets et un coût CPU borné ; il ne mesure pas séparément le coût des seules animations.

## Prévisualisations examinées

- [Planche complète des orientations et des frames](docs/human-animation/animation-board.png).
- Quatre moments du cycle : [0](docs/human-animation/directions-phase-0.png), [2](docs/human-animation/directions-phase-2.png), [4](docs/human-animation/directions-phase-4.png), [6](docs/human-animation/directions-phase-6.png).
- [Arrêt](docs/human-animation/stopped.png), [repas](docs/human-animation/food-movement.png), [blé](docs/human-animation/wheat-transport.png), [fer](docs/human-animation/iron-transport.png).
- Zooms : [0,5×](docs/human-animation/zoom-0.5.png), [1×](docs/human-animation/zoom-1.png), [2×](docs/human-animation/zoom-2.png), [3×](docs/human-animation/zoom-3.png).
- [100 humains](docs/human-animation/100-humans.png), [mesures brutes](docs/human-animation/performance.json).

Les planches et captures ont été examinées : absence de traînées GIF, conservation de la taille et des appuis, transparence correcte, cargaisons et indicateurs lisibles. Un défaut de profondeur des icônes lors d’un changement de direction a été corrigé puis vérifié par test navigateur.
