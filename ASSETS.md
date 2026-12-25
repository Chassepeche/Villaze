# Assets — contrat des fichiers V0.4.3

Tous les PNG sont facultatifs : un fichier absent ou illisible laisse la représentation géométrique de l’entité. Les chemins et noms ci-dessous constituent un contrat stable. Les fichiers fournis par le propriétaire ne sont jamais modifiés, renommés, déplacés ou réécrits par le jeu.

## Ajouter et visualiser un sprite

1. Déposer le PNG dans le répertoire exact indiqué. Respecter les minuscules ASCII et les tirets. Les URL Phaser correspondent au chemin `public/` sans ce préfixe : `/assets/buildings/house.png`, par exemple.
2. Avec `npm run dev`, recharger la page après l’ajout ou le remplacement du fichier. Aucun changement de code n’est nécessaire. Après une compilation locale, relancer `npm run build` pour inclure un nouveau fichier dans la découverte des assets.
3. Le sprite remplace automatiquement la forme correspondante. Les fichiers manquants n’empêchent pas les autres sprites de fonctionner. Un PNG illisible revient aussi à la forme temporaire.
4. Le jeu ne change jamais les pixels du fichier. Seule la taille **d’affichage** est ajustée proportionnellement pour tenir dans l’emprise logique ; une proportion différente laisse de l’espace libre au lieu de déformer le dessin. Les clics, collisions, coûts et trajets restent définis par le modèle.

PNG transparent recommandé pour les bâtiments et personnages. Le rendu utilise le filtrage nearest-neighbor et aucun lissage bilinéaire. Aux zooms non entiers, certains pixels occupent inévitablement des largeurs d’écran différentes ; l’interpolation des déplacements et le lissage actuel du zoom sont conservés.

## Police et interface V0.4.3

La police **Pixelify Sans** est installée par npm : `@fontsource/pixelify-sans`. Les graisses 400, 600 et 700 sont importées depuis leurs CSS dans `src/main.ts` ; Vite embarque leurs fichiers locaux WOFF/WOFF2. Les sous-ensembles latin et latin étendu couvrent notamment les accents français et les ligatures œ/Œ. Aucun service de police externe n’est appelé en jeu.

Crédit : Copyright 2021 The Pixelify Sans Project Authors. Police distribuée sous SIL Open Font License 1.1 ; texte intégral livré dans [public/licenses/pixelify-sans-OFL.txt](public/licenses/pixelify-sans-OFL.txt) et copié dans le build. Les PNG du jeu et les textures V0.4.2 sont inchangés.

Les couleurs de l’interface sont définies par les variables `--color-*` dans `src/style.css`. `src/ui/theme.ts` les fournit au renderer Phaser pour le fond, les limites du monde, la sélection et la grille. Le fond critique `#091729` est aussi présent dans `index.html` afin de rester sombre avant le chargement du module Vite et de ses CSS. Aucun PNG d’interface supplémentaire n’est nécessaire.

## Terrain V0.4.2

Source fournie par le propriétaire : `/home/user/Bureau/Villaze-sources/terrain.png`, PNG RGBA 8 bits, 256 × 256 pixels, 8 colonnes et 8 lignes. Original préservé. Les coordonnées ci-dessous commencent à 1.

| Texture dans `public/assets/terrain/` | Ligne | Colonne | Dimensions | Couverture des zones |
| --- | --- | --- | --- | --- |
| `grass-main.png` | 1 | 1 | 32 × 32 | 45 % |
| `grass-variant.png` | 1 | 2 | 32 × 32 | 20 % |
| `grass-dense.png` | 1 | 3 | 32 × 32 | 15 % |
| `grass-green.png` | 1 | 4 | 32 × 32 | 8 % |
| `grass-clearing.png` | 1 | 5 | 32 × 32 | 7 % |
| `grass-wet.png` | 2 | 4 | 32 × 32 | 4 % |
| `grass-glowing.png` | 1 | 6 | 32 × 32 | 0,7 % |
| `grass-flowers.png` | 1 | 7 | 32 × 32 | 0,3 % |

Extraction reproductible : `python3 scripts/extract-terrain.py [chemin-source]` avec Pillow disponible localement, sans installation système. Les rectangles intérieurs propres sont documentés dans [extraction.json](docs/terrain-v042/extraction.json). Ils excluent les marges transparentes, contours et ombres de socle. Redimensionnement nearest-neighbor ; décalage torique et raccord intérieur décalé par copie de pixels. Aucun lissage ni couleur inventée. Les huit sorties sont opaques. Le script vérifie le SHA-256 de la source avant/après.

Chaque texture dispose d’une répétition 8 × 8 dans `docs/terrain-v042/repeat-*.png`. La [planche de contrôle](docs/terrain-v042/texture-contact-sheet.png) les regroupe. Les contrastes sont ensuite modérés au rendu par sélection de pixels de l’herbe principale (48 % du matériau dense, 55 % du matériau lumineux, 65 % du matériau fleuri ; paramètres `strength`). La couverture des zones ne représente donc pas une proportion exacte de pixels finaux. Translations et réflexions déterministes réduisent les répétitions en jeu.

Le catalogue et les proportions sont centralisés dans `src/game/terrain-catalog.ts`. Les nouveaux chemins sont prioritaires. Les fichiers historiques `grass.png`, `grass-1.png`, `grass-2.png`, `grass-3.png` restent intacts et servent de replis si les nouveaux fichiers correspondants manquent. `ground.png` reste préservé et inactif. Une variante absente, illisible ou différente de 32 × 32 revient à l’herbe principale ; si la base chargée est absente ou invalide, le fond géométrique historique reste visible. Une image illisible n’empêche pas le chargement du jeu.

La distribution est produite une seule fois depuis la seed, sans utiliser les flux aléatoires de la simulation. Les cartes de densité, humidité, variation locale et rareté utilisent des sels et fréquences distincts. Les seuils de quantiles stabilisent les couvertures. Les transitions interpolent les identifiants entre centres de cases puis sélectionnent des pixels sources par dithering déterministe. Les coordonnées globales garantissent un raccord identique entre blocs.

Le cache utilise au plus 16 images Phaser pour 100 × 100 cases (blocs de 1 024 × 1 024 pixels maximum, ou moins selon la limite GPU). Les textures sont libérées à la destruction ou au changement de seed. Aucun champ de sauvegarde, animation ou mécanique de biome ajouté.

## Variantes persistantes des maisons

Le jeu découvre automatiquement `public/assets/buildings/house.png` et `house-N.png` (N entier positif, sans zéro initial). Chaque PNG doit mesurer **64 × 64 pixels**. Les images absentes, illisibles ou de mauvaises dimensions sont exclues des choix à la construction. Ajouter `house-16.png`, `house-17.png`, etc., puis recharger le jeu en développement ou reconstruire le build de production : aucune liste à modifier dans le code.

Chaque nouvelle maison choisit avec la même probabilité parmi les sprites chargés et valides. Le nom du fichier est sauvegardé dans `Building.houseVariant`, par exemple `house-7.png`. Le tirage utilise Web Crypto, avec un flux cosmétique de secours indépendant si cette API n’est pas disponible ; il n’appelle jamais `Math.random` ni le générateur du gameplay. Un échantillonnage par rejet évite les biais lorsque le nombre de variantes n’est pas une puissance de deux.

Les maisons des anciennes sauvegardes reçoivent une variante déterministe depuis la seed, l’identifiant et les coordonnées. Une fois la métadonnée présente, elle est conservée, même si d’autres variantes sont ajoutées. Si le fichier choisi manque, le rendu utilise `house.png`, puis la première variante valide disponible, puis les formes géométriques historiques. Le nom sauvegardé n’est jamais remplacé par le fallback : le bon sprite revient si son fichier est rétabli.

Les 16 sprites fournis ont été vérifiés : PNG RGBA 64 × 64, extérieur déjà transparent. **Aucun PNG n’a été modifié** ; les contours et pixels noirs des bâtiments sont conservés. L’audit et les empreintes des fichiers figurent dans [sprite-audit.json](docs/house-variations/sprite-audit.json). Le rendu conserve nearest-neighbor et l’emprise logique de 2 × 2 cases. Les coûts et capacités restent inchangés.

Prévisualisations en jeu : [16 variantes à 2×](docs/house-variations/gallery-zoom-2.png), [après migration](docs/house-variations/gallery-migrated.png). Le scénario de galerie force les intervalles de tirage pour montrer chaque texture une fois ; en partie normale, les tirages sont indépendants et les répétitions sont possibles.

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

### Humains animés directionnels (prioritaires)

Conversion locale, sans modification des sources :

```sh
python3 scripts/convert-characters.py
python3 scripts/test-convert-characters.py
```

Le convertisseur utilise Python 3 et Pillow, déjà disponibles localement. Les options `--source`, `--output`, `--preview`, `--id`, `--idle-zip`, `--east`, `--north`, `--south` permettent de réutiliser le pipeline pour d’autres exports PixelLab, sans modifier son algorithme. Les sorties doivent rester hors du répertoire source.

Sources : `/home/user/Bureau/Villaze-sources/characters/Small_human_industrial_c-Idle.zip` et les trois `Idle_v3_walking_*.gif`. Le ZIP fournit huit PNG RGBA 32 × 32. Chaque GIF est réellement composé de **8 frames 44 × 44**, à **200 ms par frame** (5 images/s, boucle de 1,6 s). Le décodage séquentiel Pillow reconstitue les rectangles GIF différentiels et applique les modes de disposal ; les frames sont sauvegardées dans `docs/human-animation/decoded/` pour inspection.

Les trois marches partagent exactement le même recadrage **(6,6)–(38,38)**. Aucun redimensionnement, lissage ou recentrage par frame n’est appliqué aux sources actuelles. La marche ouest est le miroir horizontal de **chaque frame de l’est**, puis les frames sont concaténées dans leur ordre d’origine. Pour de futurs exports dépassant 32 × 32, le script prévoit une mise à l’échelle proportionnelle nearest-neighbor avec une transformation commune.

| Spritesheet dans `public/assets/characters/human/` | Dimensions | Organisation |
| --- | --- | --- |
| `idle.png` | 256 × 32 | Huit orientations statiques, ordre détaillé ci-dessous |
| `walk-east.png` | 256 × 32 | Frames est 0 à 7, de gauche à droite |
| `walk-west.png` | 256 × 32 | Frames ouest 0 à 7, miroir de l’est |
| `walk-north.png` | 256 × 32 | Frames nord 0 à 7, de gauche à droite |
| `walk-south.png` | 256 × 32 | Frames sud 0 à 7, de gauche à droite |
| `animations.json` | Métadonnées | Durées, orientations, appuis et longueur du cycle |

**Ordre exact de `idle.png`** (index Phaser commençant à 0) :

| Index | Rectangle source horizontal | Orientation | Référence des pieds dans la frame |
| ---: | --- | --- | ---: |
| 0 | x = 0 à 31 | Sud | y = 30 |
| 1 | x = 32 à 63 | Sud-est | y = 31 |
| 2 | x = 64 à 95 | Est | y = 31 |
| 3 | x = 96 à 127 | Nord-est | y = 30 |
| 4 | x = 128 à 159 | Nord | y = 30 |
| 5 | x = 160 à 191 | Nord-ouest | y = 30 |
| 6 | x = 192 à 223 | Ouest | y = 31 |
| 7 | x = 224 à 255 | Sud-ouest | y = 31 |

Chaque frame fait 32 × 32. La référence des pieds est fixe par orientation statique et par **séquence** de marche (31 pour est/ouest, 32 pour nord/sud), jamais recalculée par frame. L’origine Phaser est `(0,5 ; référence/32)` et se pose au même point interpolé qu’auparavant. Les variations naturelles des appuis et du corps des GIF sont conservées.

`character-animation.ts` contient l’état graphique pur, `character-catalog.ts` découvre les profils, et `character-renderer.ts` gère les textures/sprites Phaser. Les profils séparent les personnages de l’algorithme ; seul l’identifiant **human** est activé pour cette mise à jour. Les robots restent sur leur rendu historique.

La marche suit le déplacement interpolé réel avec une hystérésis entre directions dominantes. À l’arrêt, le cycle cesse et la dernière orientation est conservée ; au travail ou pendant la recherche de nourriture, les vues statiques peuvent regarder la cible sur huit axes. Les cycles sont décalés depuis l’identifiant, sans hasard partagé avec le jeu.

Le paramètre `stridePixels = 32` définit une boucle par case parcourue. Les durées originales répartissent les frames dans ce cycle : la référence est donc 32 pixels en 1,6 s (20 pixels/s). À la vitesse actuelle du jeu de 80 pixels/s, le cycle dure 0,4 s, environ 20 images/s. La vitesse logique n’est pas changée. Les animations Phaser sont créées une fois à la cadence source ; leur horloge est suspendue et leur frame est sélectionnée par distance, sans relancer l’animation à chaque rendu. Aucun mouvement signifie aucun avancement du cycle. Les pauses de visibilité rebasent l’interpolation et l’historique graphique sans ajouter de distance artificielle.

La cargaison suit l’orientation : droite/gauche, devant au sud, partiellement derrière au nord (profondeur 3,8 contre 4 pour le personnage). Les icônes existantes gardent leur zone de 12 × 12. Sans icône, les carrés de repli restent disponibles dans deux couches partagées. Visage, sélection, faim et progression restent lisibles au-dessus du point des pieds.

Si une marche manque, la vue statique directionnelle est utilisée. Si `idle.png` ou le profil est absent/invalide, les anciens assets décrits ci-dessous reprennent la priorité. Tous les anciens fichiers sont conservés.

Planche examinée : [animation-board.png](docs/human-animation/animation-board.png). Captures en jeu, y compris 100 humains : `docs/human-animation/`. Analyse des sources et empreintes SHA-256 : [conversion.json](docs/human-animation/conversion.json).

### Fallbacks historiques des personnages

Les fichiers `human.png` et/ou `robot.png` sont des images statiques autonomes. Ils sont prioritaires dans le système historique ; les humains animés ci-dessus passent avant ces replis lorsqu’ils sont disponibles. Les anciens noms `villager-*` désignent toujours les humains.

| Asset | Chemin exact | Nom attendu | Dimensions recommandées | Emprise | Statut |
| --- | --- | --- | --- | --- | --- |
| Humain statique | `public/assets/characters/human.png` | `human.png` | 32 × 32 | Position d’un travailleur | Facultatif, repli des humains animés |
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

Une planche ayant exactement les dimensions historiques indiquées fournit uniquement son image supérieure gauche de 32 × 32. L’ordre de lignes historique bas, gauche, droite, haut reste réservé ; aucune direction animée n’est lue dans ces anciennes planches. Un fichier d’une autre dimension est traité comme une image autonome et ajusté proportionnellement dans une zone de 32 × 32.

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


## Automatisation V0.4.0

Les chemins de l’automatisation restent inchangés. Ces PNG sont **facultatifs**, statiques et découverts automatiquement comme les autres fichiers ; cette section décrit les assets logistiques, indépendants du nouveau système de personnages animés. Les dimensions ci-dessous sont les gabarits exacts à dessiner ; les dimensions logiques restent définies par la grille.

| Asset indépendant | Chemin exact / nom attendu | Gabarit en pixels | Emprise logique | Orientation de référence | Statut |
| --- | --- | --- | --- | --- | --- |
| Moissonneuse | `public/assets/buildings/harvester.png` | **96 × 64** | 3 × 2, superposé au champ conservé | Vue du dessus, sans rotation | Facultatif |
| Convoyeur droit | `public/assets/logistics/conveyor-straight.png` | **32 × 32** | 1 × 1 | Entrée sud, sortie nord | Facultatif |
| Convoyeur en virage | `public/assets/logistics/conveyor-corner.png` | **32 × 32** | 1 × 1 | Entrée ouest, sortie nord | Facultatif |
| Jonction de convoyeurs | `public/assets/logistics/conveyor-merge.png` | **32 × 32** | 1 × 1 | Sortie nord ; entrées sud, est et ouest | Facultatif |
| Socle de bras | `public/assets/logistics/inserter-base.png` | **32 × 32** | 1 × 1 | Source sud, destination nord | Facultatif |
| Partie mobile du bras | `public/assets/logistics/inserter-arm.png` | **16 × 32** | Visuel mobile, sans collision propre | Pointe en haut ; pivot au milieu du bord inférieur | Facultatif |
| Ressource blé | `public/assets/resources/wheat.png` | **16 × 16** | Aucune, objet transporté | Centré, sans rotation | Facultatif |
| Ressource fer | `public/assets/resources/iron.png` | **16 × 16** | Aucune, objet transporté | Centré, sans rotation | Facultatif |

Utiliser du **PNG RGBA transparent** : garder les zones hors du dessin transparentes, sans fond de terrain. Le champ reste dessiné sous la moissonneuse ; ses parties transparentes le laissent apparaître. Le socle, le bras mobile et sa ressource sont trois objets indépendants : ne pas dessiner de minerai ou de blé dans l’image du bras. Les ressources sur les convoyeurs et dans les bras sont affichées proportionnellement dans une zone de 10 × 10 pixels. Les cargaisons des travailleurs gardent les chemins historiques `wheat-cargo.png` et `iron-cargo.png` et leur zone de 12 × 12.

Si `wheat.png` ou `iron.png` manque, le transport automatisé réutilise respectivement `wheat-cargo.png` ou `iron-cargo.png` lorsqu’il existe ; sinon il emploie les carrés temporaires jaune et violet. Les chemins historiques restent prioritaires pour les cargaisons des travailleurs et ne sont pas renommés.

Les convoyeurs et le socle tournent autour du centre : 0° pour le nord, 90° pour l’est, 180° pour le sud, 270° pour l’ouest. Le virage de référence ouest → nord est retourné horizontalement si l’entrée vient de l’est, puis tourné vers la sortie réelle. La jonction représente une fusion, jamais un croisement indépendant. Les flèches de circulation restent superposées pour conserver la lisibilité, même si seul un sprite partiel est fourni.

Le bras mobile tourne autour de son pivot inférieur, posé au centre du socle. Sa pointe décrit réellement la prise derrière le socle, le dépôt devant puis le retour. Le jeu effectue cette rotation continue : aucune animation dessinée supplémentaire n’est requise. Les cadres verts et bleus indiquent respectivement les cases d’entrée et de sortie pendant le placement et la sélection.

Pour vérifier un ajout : déposer les PNG, recharger le jeu en développement (ou recompiler après un ajout pour une compilation locale), construire le type concerné et observer plusieurs orientations. Un jeu partiellement équipé conserve automatiquement les formes provisoires pour chaque élément manquant. Les proportions originales sont respectées, le filtrage reste nearest-neighbor et aucun fichier fourni n’est redimensionné ni réécrit.

### Convoyeurs animés (GIF tapis)

Les deux GIF locaux de `Villaze-sources/tapis` sont convertis sans modification des sources dans `public/assets/logistics/conveyors/`. Conversion : `python3 scripts/convert-conveyors.py` (Pillow, sans sudo). Métadonnées de frames et durées générées automatiquement. Cadrage fixe pour les raccords, NEAREST, aucune stabilisation des bordures du virage. Documentation, empreintes, planches et captures Chromium : [docs/conveyors/README.md](docs/conveyors/README.md).

### Drone robot : rotations Idle

Source locale : `Villaze-sources/characters/A_small_autonomous_hover-Idle.zip`, conservée intacte. Quatre PNG RGBA 48 × 48 (sud, est, nord, ouest), une frame par vue, aucun clip temporel. Copies exactes et spritesheet dans `public/assets/characters/robot/`. Import reproductible : `python3 scripts/import-robot.py`. Le renderer dédié utilise NEAREST, un ancrage fixe, une faible lévitation visuelle et une ombre au sol ; les humains restent inchangés. [Détails et captures](docs/robot-sprite/README.md).
