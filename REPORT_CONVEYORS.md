# Intégration graphique des convoyeurs — 25 décembre 2026

## Modifications

L’architecture a été examinée avant modification : Phaser 3, cases de 32 px, rendu des connexions invalidé par `topologyRevision`, ressources interpolées indépendamment des tapis. L’intégration reste dans cette couche graphique ; aucune modification des règles économiques, du transport ou du format des sauvegardes.

- Conversion reproductible avec Pillow déjà présent : deux spritesheets PNG RGBA, métadonnées générées, empreintes SHA-256, planches des frames originales et cadrées.
- Droit : 128 × 128 px, 7 frames de 150 ms, boucle source de 1,05 s. Virage : 128 × 128 px, 9 frames de 150 ms, boucle source de 1,35 s. Les deux sources ont une transparence binaire réelle.
- Inspection visuelle préalable : droit ouest → est ; virage ouest → nord. Quatre orientations droites et huit virages obtenus par rotation et lecture inversée.
- Cadrage fixe des ouvertures pour assurer les raccords sur la grille. Couleurs et alpha conservés par échantillonnage NEAREST. Aucun traitement de stabilisation des bordures animées du virage.
- Nouveau `ConveyorRenderer` : deux textures, deux définitions d’animation Phaser, une horloge visuelle commune, sprites réutilisés, aucun timer individuel. Boucle visuelle commune de 1,05 s pour rapprocher les vitesses apparentes.
- Ressources, bras, sélection et interpolation conservés au-dessus des tapis. Les jonctions à plusieurs entrées utilisent l’image droite, faute d’asset de fusion dédié ; leur fonctionnement logistique reste identique.

La méthode de remplacement des GIF, les transformations et la table complète des orientations sont détaillées dans [docs/conveyors/README.md](docs/conveyors/README.md).

## Validation

- `npm run build` : réussi ; avertissement Vite sur la taille du bundle Phaser.
- `npm test` : 20 fichiers, 190 tests réussis, dont 12 contrôles géométriques nouveaux.
- `python3 scripts/test-convert-conveyors.py` : réussi ; comptage dynamique, durées variables, RGBA décodé exact, conversion déterministe, sources intactes.
- `python3 scripts/test-convert-characters.py` : 4 tests réussis.
- Empreintes SHA-256 des deux GIF sources vérifiées après conversion : inchangées.
- Vérification visuelle Chromium : douze configurations avec voisins connectés, circuit fermé à virages successifs, ressources visibles au-dessus des tapis, cinq phases d’animation et zooms 0,5×, 1×, 2×, 3×. Raccords alignés ; aucune interpolation lissée. Le mouvement des bordures connu de la source reste visible.

### Charge graphique

Le scénario dédié de 600 convoyeurs passe : deux animations partagées, sprites conservés, liste des textures stable, zéro timer Phaser. Sur 90 échantillons, le coût de `LogisticsRenderer.draw` est de **0,10 ms médiane / 0,30 ms p95**. L’intervalle global entre images est de **81,1 ms médiane / 124,4 ms p95** dans Chromium headless : il inclut le terrain et le rendu logiciel de l’environnement et ne garantit pas 60 FPS. Voir [performance.json](docs/conveyors/performance.json).

Le benchmark existant avec **1 100 convoyeurs, 100 bras et 100 villageois** passe également : coût CPU de mise à jour médian 3,4 ms, p95 8,2 ms ; intervalle entre images médian 73,6 ms, p95 109,2 ms.

### Résultats Chromium

Les **55 scénarios Playwright ont été validés par lots**, dont les deux nouveaux scénarios convoyeurs. Une exécution globale s’est arrêtée par SIGTERM après les 33 premiers scénarios ; les cas restants ont été exécutés séparément. Les deux échecs rencontrés ont été corrigés puis relancés avec succès :

- La fixture des sprites facultatifs bloquait les nouvelles spritesheets : elle les autorise désormais et compte les sprites dans le nouveau renderer.
- Le test d’interface 1366 × 768 exigeait une égalité flottante exacte après redimensionnement (`1600.0000000000005` au lieu de `1600`). L’assertion utilise maintenant une précision de huit décimales ; le code caméra reste inchangé. Le scénario complet passe après relance.

Les tests ont couvert les sauvegardes et migrations V0.1/V0.2/V0.3, les chaînes de production et fusions, la démolition/reconstruction, les maisons, les personnages, l’interface dans trois résolutions, les gisements, le terrain et le quadrillage. Dernière vérification après finalisation : compilation réussie, **190 tests unitaires réussis**, **2 tests Chromium convoyeurs réussis**.

Aucune dépendance npm ou système ajoutée. Aucune commande sudo. Les anciens artefacts graphiques régénérés par les tests ont été rétablis ; seules les nouvelles captures des convoyeurs sont conservées.

## Livrables

- [Guide de remplacement et de régénération](docs/conveyors/README.md).
- [Métadonnées, transformations et empreintes des GIF](docs/conveyors/conversion.json).
- [Vue des douze configurations et du circuit](docs/conveyors/zoom-1.png).
- [Vue rapprochée](docs/conveyors/zoom-3.png).
- [Charge de 600 convoyeurs](docs/conveyors/600-conveyors.png) et [mesures](docs/conveyors/performance.json).

Limite conservée volontairement : léger mouvement des bordures du virage fourni. Les performances globales en Chromium headless restent dépendantes du rendu logiciel et du terrain ; les mesures CPU du rendu des convoyeurs sont distinguées des intervalles globaux entre images.
