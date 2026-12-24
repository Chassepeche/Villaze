# Villaze V0.4.2 — Terrain naturel

Mise à jour exclusivement visuelle. Aucun changement du modèle, des gisements, du pathfinding, des productions, de l’alimentation ou du schéma de sauvegarde (version 5). Aucun commit ni push. Les modifications préexistantes du projet sont conservées.

## Textures et bordures

Source PixelLab fournie : `/home/user/Bureau/Villaze-sources/terrain.png`. Vérification avant traitement : PNG RGBA 8 bits, non entrelacé, **256 × 256**, grille **8 × 8**. SHA-256 avant et après : `20e1d5e504236782e868ae423afa6f387e8a65694525ca2c2468ad061a0f579e`.

| Fichier dans `public/assets/terrain/` | Ligne / colonne |
| --- | --- |
| `grass-main.png` | 1 / 1 |
| `grass-variant.png` | 1 / 2 |
| `grass-dense.png` | 1 / 3 |
| `grass-green.png` | 1 / 4 |
| `grass-clearing.png` | 1 / 5 |
| `grass-wet.png` | 2 / 4 |
| `grass-glowing.png` | 1 / 6 |
| `grass-flowers.png` | 1 / 7 |

Chaque sortie est un PNG RGBA opaque de **32 × 32**. L’inspection agrandie révèle des silhouettes transparentes, une frange irrégulière et un socle sombre autour des motifs. Le découpage brut de 32 × 32 a été écarté après cette inspection.

Les six textures ordinaires utilisent le rectangle intérieur `(6,6)–(26,25)` de leur case ; les textures lumineuses/fleuries utilisent `(5,5)–(27,25)`, conservant davantage de motifs rares. Ces rectangles ont été contrôlés opaques. Agrandissement nearest-neighbor, décalage torique puis raccord intérieur irrégulier par copie de pixels. Les bords extérieurs proviennent ainsi de pixels auparavant voisins au centre de la texture. Aucun flou, anticrénelage ou nouvelle couleur. Une vérification indépendante confirme que chaque couleur finale appartient à sa case source.

Reproduction : `python3 scripts/extract-terrain.py [source]` (Pillow déjà disponible localement, aucune installation système). Le script vérifie format, dimensions, opacité et intégrité de l’original, et écrit les huit répétitions 8 × 8 ainsi que le manifeste. Les fichiers graphiques historiques restent intacts.

## Génération et transitions

- `terrain-catalog.ts` centralise identifiants, fichiers/replis, couvertures, fréquences, octaves, priorités et intensités des matériaux rares.
- `terrain.ts` produit quatre champs de **Value Noise multi-échelle**, avec interpolation quintique et hachage entier stateless. Chaque champ et chaque octave utilise un sel indépendant dérivé de la seed ; aucun appel à `Math.random` ou au générateur des gisements.
- Fréquences de base en inverse de cases : densité **0,095**, humidité **0,065**, variation locale **0,055**, rareté **0,23**. Trois octaves non harmoniques par champ produisent des contours irréguliers.
- Les seuils sont des quantiles déterministes parmi les cases disponibles. Priorité : lumineux, fleurs, humide, vert, clairière, dense, variante ; l’herbe principale remplit le reste. La rareté utilise les deux extrêmes d’un champ indépendant. Les différentes fréquences produisent des grandes nappes, des poches de quelques cases et des zones intermédiaires.
- `terrain-raster.ts` choisit les pixels entre les matériaux des quatre centres de cases voisins, avec pondération spatiale douce puis dithering déterministe. Seuls des pixels sources opaques sont copiés : aucune interpolation de couleurs. La bande de transition mesure environ une case. Les coordonnées mondiales du masque évitent toute rupture aux limites des blocs.
- Les translations et réflexions des motifs varient selon les coordonnées et la seed. Le mélange avec l’herbe principale modère les matériaux denses (48 % du matériau original), lumineux (55 %) et fleuris (65 %). Cela conserve le ton nocturne sans rendre les textures uniformes.
- `asset-renderer.ts` ne fait qu’intégrer les PNG validés et mettre le résultat en cache Phaser. Cette séparation permet d’ajouter ultérieurement un catalogue de biomes sans toucher à la simulation.

## Distribution observée

Les trois seeds visuelles **17, 2026 et 4294967295**, ainsi que la série unitaire de vingt seeds (0 à 19), respectent les couvertures suivantes. Les seuils de quantiles donnent ici les valeurs exactes sur une grille de 10 000 cases.

| Zone | Cases par carte | Couverture |
| --- | ---: | ---: |
| Principale | 4 500 | 45 % |
| Variante | 2 000 | 20 % |
| Dense | 1 500 | 15 % |
| Verte | 800 | 8 % |
| Clairière | 700 | 7 % |
| Humide | 400 | 4 % |
| Lumineuse | 70 | 0,7 % |
| Fleurs | 30 | 0,3 % |

Ces chiffres décrivent les zones avant transitions et modération du contraste, et non le comptage des pixels finaux. La mesure sur vingt cartes donne **86,804 % de voisins orthogonaux identiques**, au-dessus du seuil de test de 72 % (une distribution indépendante donnerait environ 27 %).

## Compatibilité et repli

Les sauvegardes actuelles et anciennes sont relues sans nouveau champ. Le terrain est recalculé uniquement à la création/au chargement d’une seed différente ; un rechargement retrouve les mêmes pixels à seed et assets identiques. Les tests comparent les gisements, les données sauvegardées et la simulation avec/sans génération décorative.

Les quatre anciens chemins d’herbe restent des replis lorsque les nouveaux PNG manquent. Chaque image doit mesurer exactement 32 × 32 ; une variante absente ou invalide revient à la base. Si la base chargée manque ou est invalide, le fond historique reste affiché. Les tests navigateur historiques couvrent aussi PNG illisible, assets partiels et absence totale de sprites.

Le quadrillage reste disponible, et s’affiche toujours pendant un placement. Sa valeur par défaut devient `false` ; les valeurs explicites `true` et `false` déjà enregistrées sont conservées. Aucune préférence n’est écrasée au chargement.

## Performances

La carte est composée une fois dans **16 blocs au maximum de 1 024 × 1 024 pixels**, avec blocs de bord plus petits : **16 objets terrain**, et non 10 000. Tous sont filtrés en nearest-neighbor. Les images et leurs textures sont libérées à la destruction ou au changement de seed. Aucun calcul de bruit, composition de pixels ou régénération lors des zooms, déplacements, constructions et frames.

Le tampon RGBA complet représente **40,96 Mo** (39,1 Mio) côté canvas, plus sa copie GPU et les surcoûts du navigateur. Les tampons temporaires sont limités à un bloc. La génération inclut quatre cartes, la composition de 10,24 millions de pixels et l’envoi des blocs au renderer.

Les mesures détaillées, propres à ce Chromium headless et à la charge de la machine, figurent dans `docs/terrain-v042/seed-*-metrics.json`. Elles ne constituent pas une garantie de FPS sur d’autres GPU. Le test navigateur contrôle également que le temps de construction du cache reste inchangé pendant les interactions et que le nombre d’objets reste stable.

## Validation visuelle

Les captures ont été réellement examinées, individuellement et sur les planches de contrôle. Les ajustements retenus sont la suppression du socle/marges avant extraction, le raccord des périphéries, la variation des orientations, le dithering aux frontières et la réduction du contraste dense/lumineux. Sur les trois seeds : absence de bordures noires, de grille parasite et de ligne aux limites des blocs ; contours irréguliers ; motifs rares localisés ; bâtiments, ouvriers et convoyeurs lisibles. Aux zooms fractionnaires, les pixels ont nécessairement des tailles d’écran légèrement différentes avec nearest-neighbor.

Dans `docs/terrain-v042/`, pour chaque seed `17`, `2026`, `4294967295` :

- `seed-<seed>-overview.png` : toute la carte, ajustée au canevas (environ 0,23125×).
- `seed-<seed>-zoom-0.5.png`, `-zoom-1.png`, `-zoom-2.png`, `-zoom-3.png`.
- `seed-<seed>-transition.png` : frontière dense/autre matériau à 2×.
- `seed-<seed>-buildings-conveyors.png` : hôtel de ville, maison, champ, entrepôt, bras et ligne de convoyeurs.
- `seed-<seed>-chunk-0.5.png`, `-chunk-1.png`, `-chunk-2.png`, `-chunk-3.png` : jonction des blocs autour de (32,32), caméra à coordonnées fractionnaires.
- `review-<seed>.png` : planche des onze captures.

Soit **33 captures de jeu**, plus les **8 répétitions 8 × 8** (`repeat-*.png`), la planche `texture-contact-sheet.png` et `extraction.json`.

## Tests et livraison

Tests ajoutés : déterminisme uint32, seeds différentes, proportions et cohérence sur vingt cartes, indépendance du hasard et des gisements, sauvegardes actuelles/anciennes, simulation inchangée, replis, palette des pixels, raccords horizontaux/verticaux strictement identiques, stabilité aux interactions et après rechargement. Les assertions historiques de poids aléatoires et de quadrillage par défaut ont été adaptées aux nouvelles exigences ; les autres scénarios sont conservés.

Résultats finaux du 24 décembre 2026 :

| Commande | Résultat |
| --- | --- |
| `npm test` | **148 tests réussis**, 15 fichiers |
| `npm run test:browser` | **36 scénarios réussis**, dont 33 historiques et 3 nouveaux, 6,7 minutes |
| `npm run build` | **Réussi**, TypeScript et Vite ; avertissement de taille du bundle Phaser (> 500 ko), sans erreur |
| `git diff --check` | Réussi |
| Vérification des huit PNG | Dimensions, opacité, couleurs issues de leur case source et original inchangé : réussie |

Mesures finales Chromium headless (cache initial, puis vue avec bâtiments et convoyeurs) :

| Seed | Construction du cache | Objets terrain / total scène | Intervalle frame médian | p95 |
| --- | ---: | ---: | ---: | ---: |
| 17 | 766.3 ms | 16 / 25 | 157.2 ms | 274.3 ms |
| 2026 | 1119.4 ms | 16 / 25 | 98.6 ms | 137.4 ms |
| 4294967295 | 833.2 ms | 16 / 25 | 90.6 ms | 138.7 ms |

Les intervalles rAF de cet environnement de test sont élevés et variables : la première exécution isolée donnait environ 71–75 ms médians, alors que la suite complète soumet la machine à davantage de charge. Il ne faut donc pas présenter ces chiffres comme un objectif de fluidité atteint à 60 FPS. Le benchmark historique avec 60 travailleurs mesure une mise à jour CPU médiane de 1,3 ms (p95 4,4 ms) ; le terrain n’ajoute aucune composition ni bruit dans cette mise à jour. Une validation de fluidité sur le GPU de la machine cible reste utile. Les garanties vérifiées ici sont le cache stable, le nombre borné d’objets et l’absence de recalcul lors des interactions.

Version npm et lockfile : **0.4.2**. README et contrat des assets mis à jour. Aucune dépendance ajoutée, aucun commit ni push.

