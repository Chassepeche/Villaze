# VILLAZE — V0.4.4 — Mining & Exploration

## Analyse et cause initiale

Le projet existant (TypeScript, Vite, Phaser) est conservé. `model.ts` plaçait cinq gisements mono-case dans cinq bandes de distance de Manhattan fixes. Il n'y avait pas de contrainte d'espacement entre gisements. Les anciens emplacements prédéfinis, le repli parcourant les cases ligne par ligne et un sprite identique accentuaient la répétition. La génération du terrain est indépendante : elle n'a pas été modifiée.

Les foreuses produisent en stock interne, sans travailleur ; les travailleurs transportent ce stock. L'extraction manuelle a son propre temps de travail. Les bras retirent une unité atomiquement et ne la libèrent qu'après acceptation par le récepteur. Les entrepôts stockent le blé et le fer ; ces ressources rejoignent les stocks globaux à leur livraison à l'hôtel de ville. Les impôts restent calculés sur la population humaine.

## Modifications

- Sept gisements de fer avec distance euclidienne minimale de 22 cases entre tous les gisements, or compris. Un premier fer se situe à 9–14 cases du centre de l'hôtel de ville.
- Un seul gisement d'or sur une nouvelle carte, à au moins 40 cases du centre et à au moins 65 % du trajet vers le bord dans sa direction. Les essais ciblent 74–94 % du trajet. L'angle dépend de la seed ; les contraintes d'espace et la position excentrée de l'hôtel de ville limitent les directions admissibles.
- Flux pseudo-aléatoire indépendant de la simulation et du terrain, exclusivement déterminé par la seed. Essais de rejet, sans quadrillage de placement. L'or est réservé avant les fers éloignés pour ne pas se retrouver sans emplacement.
- Repli déterministe : parcours exhaustif des cases dans un ordre permuté à départ pseudo-aléatoire, conservant les mêmes contraintes de distance. Une configuration impossible produit une erreur explicite plutôt qu'une carte sans son objectif d'or.
- Amas rocheux pixel art : nombre de roches, dimensions, positions, découpes et silhouette variables selon une sous-seed persistée. Fer gris mauve ; or doré avec ombres brunes et éclats clairs. Foreuse d'or teintée et signalée par un repère doré. Cargaisons dorées sur personnages, bras et convoyeurs.
- Les futurs fichiers `gold-deposit.png`, `gold.png` et `gold-cargo.png` peuvent remplacer les replis depuis `public/assets/resources/`. Aucun nouvel asset audio ni PNG n'est nécessaire.
- Inspection du minerai, débit, cargaisons, filtre « Or uniquement », destination et revenu à la réception. Le démontage différé préserve aussi le minerai d'or et le transporte avant suppression.

## Économie et réception unique

L'or est une ressource physique pendant l'extraction, le stockage interne d'une foreuse et son transport. Une fonction commune le convertit immédiatement en monnaie à sa première réception effective dans un entrepôt ou à l'hôtel de ville. Le minerai reçu est consommé ; la monnaie globale n'est jamais exportable en minerai par un bras. Il n'existe donc aucun deuxième crédit lors d'un transfert entre entrepôt et hôtel de ville. Un entrepôt peut réceptionner l'or même si ses stocks de blé et de fer sont pleins, puisqu'il le convertit immédiatement et ne le stocke pas.

Un minerai vaut 1 or ; la foreuse produit au maximum 5 minerais/minute, contre 60 fers/minute. L'extraction manuelle d'or demande 16 s, contre 4 s pour le fer. Les impôts d'un humain restent à 3 or/minute, donc ceux de deux humains dépassent le débit maximal de l'unique foreuse d'or. Transport et distance réduisent encore le revenu réel sans infrastructure. Aucun coût de construction, règle de nourriture, capacité, impôt ou débit du fer n'est changé.

## Paramètres

Tous les nouveaux réglages sont regroupés dans `CONFIG.mining` :

| Paramètre | Valeur |
| --- | --- |
| `ironCount` | 7 |
| `minimumSpacing` | 22 cases |
| `edgeMargin` | 3 cases |
| `starterDistance` | 9–14 cases |
| `attempts` | 600 par placement |
| `goldMinimumEdgeRatio` | 0,65 |
| `goldTargetEdgeRatio` | 0,74–0,94 |
| `goldMinimumDistance` | 40 cases |
| `goldManualSeconds` | 16 s |
| `goldDrillSeconds` | 12 s |
| `goldValue` | 1 |
| `rockCount` | 4–8 |
| `rockRadius` | 3–7 pixels |

Les anciennes bandes et positions restent disponibles uniquement pour les anciens outils/tests et la migration d'une V1 sans gisements.

## Compatibilité et migrations

Le format de sauvegarde reste V5 avec des champs optionnels `ore` et `shapeSeed`. Sur un gisement, l'absence de `ore` signifie fer. Les stocks, personnages, chemins, objets transportés, filtres et cycles de production d'or sont validés au chargement.

Les sauvegardes contenant déjà des gisements ne déclenchent plus aucun complément de génération, y compris lors de la migration V3. Les coordonnées, identifiants, affectations et infrastructures existants sont conservés. Une V1, qui n'a jamais eu de gisements, reçoit des gisements historiques avec validation des bâtiments et villageois déjà présents. Aucune ancienne carte n'est sacrifiée pour ajouter de l'or : elle continue sans cet ajout. Une nouvelle partie est nécessaire pour bénéficier de la nouvelle répartition et du gisement d'or.

## Validation

Avant modification : `npm test` **165/165**, `npm run test:browser` **49/49** (7,5 min), `python3 scripts/test-convert-characters.py` **4/4**, `npm run build` réussi.

Après modification : `npm test` **178/178** dans 19 fichiers, tests Python **4/4**, compilation TypeScript et build Vite réussis. **53 scénarios Playwright validés** : 52 réussites lors du passage complet de 9,3 min, puis reprise réussie **1/1** du test de migration V1 après correction de sa fixture (`npx playwright test --last-failed`, 6,4 s). Aucun test désactivé et aucun seuil assoupli. Le dernier état Playwright est `passed`, sans test en échec. Les deux journaux sont conservés dans `docs/mining-v044/browser-full-run.txt` et `docs/mining-v044/browser-corrected-retry.txt`.

Treize nouveaux cas unitaires couvrent : 1 000 seeds (0 à 999), répétabilité exacte, 1 000 distributions différentes, 8 000 amas rocheux différents, espacement de toutes les paires, unicité et éloignement de l'or, accès à tous les gisements, fer initial, absence de chevauchement et restauration de chaque carte. Le repli est également forcé pour 100 seeds (0 à 99). Les tests simulent aussi extraction manuelle des deux minerais, foreuse d'or, transporteurs simultanés, bras bloqué, convoyeurs, entrepôt plein, absence de réexport monétaire, sauvegarde en transit, famine, démontage et anciennes V3/V5.

Mesures locales de génération seule, durant une exécution parallèle aux validations navigateur : **98,85 ms cumulées pour 1 000 cartes**, médiane **0,037 ms**, p95 **0,071 ms**, maximum **17,080 ms**. Le contrôle complet des 1 000 seeds, chemins et sauvegardes demande environ **4,16 s**. Un précédent passage mesurait 59,47 ms cumulées et un p95 de 0,070 ms : le maximum est sensible à la charge de la machine.

Le benchmark existant de 100 travailleurs, 1 100 convoyeurs et 100 bras passe : tick CPU médian **1,80 ms**, p95 **5,55 ms**, maximum **128,18 ms** sous charge concurrente ; le seuil de test reste un p95 inférieur à 100 ms. Les résultats détaillés sont conservés dans `docs/mining-v044/metrics.json` et `docs/mining-v044/unit-metrics.txt`.

Le benchmark Chromium existant passe également en WebGL : intervalle de frame médian **82,1 ms**, p95 **126 ms**, temps CPU de mise à jour médian **3,3 ms**, p95 **9,1 ms**. Avant modification, ce même contrôle mesurait respectivement 69 ms, 100 ms, 2,6 ms et 5,8 ms. Ces mesures locales sous rendu logiciel et charge variable ne permettent pas d'attribuer l'écart à la mise à jour ; les seuils existants n'ont pas été changés. Les mesures de simulation isolent mieux le coût CPU du rendu.

Commandes reproductibles :

```sh
npm test
npm run build
npm run test:browser
python3 scripts/test-convert-characters.py
npx vitest run src/game/performance.test.ts src/game/mining-v044.test.ts --reporter=verbose --silent=false
```

## Validation visuelle

Les trois cartes de seeds **17, 42 et 2026** ont été parcourues dans Chromium à un zoom de vue d'ensemble **0,2**, puis **0,5, 1, 2 et 3** autour du fer et de l'or, avec sélection et rechargement. Les **28 captures** sont archivées dans `docs/mining-v044/`. Inspection directe des vues d'ensemble et des gros plans : espacement marqué, absence de quadrillage ou motif répétitif visible, silhouettes différentes et or doré lisible sur le terrain sombre existant.

Le parcours d'exploitation d'or construit réellement les bâtiments par clics, sélectionne l'entrepôt de destination, affecte le robot, avance la simulation puis recharge la sauvegarde. La capture `gold-drill-warehouse.png` montre la foreuse identifiée « Or », l'entrepôt et le revenu mesuré dans le HUD. Les contrôles existants couvrent aussi les résolutions 1366 × 768, 1920 × 1080 et 2560 × 1440 ; leurs résultats sont archivés dans les fichiers `*-checks.json`. Les anciennes illustrations de référence ont été conservées.

Exemples : [carte seed 17](docs/mining-v044/seed-17-overview.png), [carte seed 2026](docs/mining-v044/seed-2026-overview.png), [or au zoom 3](docs/mining-v044/seed-42-gold-zoom-3.png), [or au zoom 0,5](docs/mining-v044/seed-42-gold-zoom-0.5.png), [exploitation](docs/mining-v044/gold-drill-warehouse.png).

## Fichiers modifiés

- `src/game/deposits.ts` (nouveau) : placement, mesures radiales, PRNG et formes rocheuses.
- `src/game/config.ts` : paramètres miniers regroupés.
- `src/game/model.ts`, `src/game/automation.ts` : minerai, production, transport et réception.
- `src/game/storage.ts` : lecture de l'or et migration sans déplacement/ajout de gisements existants.
- `src/game/demolition.ts` : préservation et vidange du minerai d'or.
- `src/game/asset-catalog.ts`, `src/game/asset-renderer.ts`, `src/game/scene.ts` : rendu des gisements et foreuses, chemins de futurs PNG.
- `src/game/character-renderer.ts`, `src/game/logistics-renderer.ts` : couleur des cargaisons.
- `src/game/labels.ts`, `src/game/inspection.ts`, `src/ui/panels.ts`, `src/main.ts` : inspection, filtres, revenus, pertes et stabilité du panneau.
- `src/game/mining-v044.test.ts`, `tests/mining-v044.spec.ts` (nouveaux) : couverture V0.4.4.
- `src/game/map.test.ts`, `src/game/integration.test.ts`, `src/game/demolition.test.ts`, `src/game/benchmark.test-helpers.ts`, `tests/automation.spec.ts`, `tests/game.spec.ts` : adaptation des assertions et cartes de test historiques.
- `package.json`, `package-lock.json`, `README.md` : version et documentation.
- `REPORT_V0.4.4.md`, `docs/mining-v044/` : livraison, métriques et captures.

## Problèmes rencontrés et corrections

La nouvelle répartition rencontrait des constructions placées à coordonnées fixes dans les anciens scénarios de test. Les scénarios de chaînes et le benchmark utilisent une carte de référence stable afin de tester les mêmes infrastructures qu'avant. Les tests de génération, eux, emploient réellement la nouvelle répartition.

L'ancienne assertion de migration V3 attendait l'ajout automatique de deux gisements ; elle vérifie désormais la conservation exacte des trois gisements sauvegardés, conformément à la compatibilité demandée.

La progression de la foreuse provoquait le remplacement fréquent du panneau complet, perturbant le défilement et l'accès au bouton d'affectation dans les panneaux longs. La barre de progression est désormais actualisée directement dans le DOM et la position de défilement est conservée pendant les autres actualisations. Le parcours Playwright par clics vérifie cette correction.

Le test navigateur de migration V1 pouvait laisser l'ancienne scène sauvegarder par-dessus les données de test entre leur écriture et le rechargement. La fixture est maintenant installée avant le démarrage de l'application. Le test corrigé a été réexécuté seul et passe (1/1). Cette correction concerne le scénario de test ; la migration réelle était déjà couverte par les tests unitaires.

Vite signale toujours un bundle supérieur à 500 kB, comme avant modification : Phaser est inclus. Aucun changement de dépendances ni découpage architectural n'a été ajouté pour cette mise à jour.

## Limites

Les gisements conservent une empreinte logique d'une case : les tailles et formes irrégulières concernent les amas rocheux dans cette case, ce qui conserve les interactions minières et les règles de construction existantes. Les ressources restent infinies, comme le fer historique. Le rendu procédural est temporaire et remplaçable par les PNG cités plus haut. La validation visuelle est effectuée dans Chromium avec Playwright ; elle ne remplace pas un essai utilisateur sur d'autres appareils.

Aucun commit ni push n'a été effectué.
