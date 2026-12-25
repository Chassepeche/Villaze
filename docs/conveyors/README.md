# Convoyeurs animés

L’intégration est exclusivement visuelle. `model.ts`, `automation.ts`, les coûts, les cadences logistiques et le schéma de sauvegarde sont inchangés.

## Architecture analysée avant modification

- Phaser 3 / Vite / TypeScript ; terrain et bâtiments gérés par `AssetRenderer`.
- `LogisticsRenderer` détermine les connexions lors d’un changement de `topologyRevision`, puis interpole les ressources et les bras à chaque rendu.
- Cases de 32 px ; textures en filtrage NEAREST ; configuration globale `pixelArt: true`, `antialias: false`.
- Ancien convoyeur : image statique optionnelle avec flèche dessinée, ou rectangle de repli. La simulation ne dépend pas des textures.
- Sauvegardes : seules les données de simulation sont persistées ; aucune phase d’animation n’est ajoutée.

## Sources et conversion

| GIF | Taille | Frames détectées | Durée par frame | Boucle source | Transparence |
| --- | --- | --- | --- | --- | --- |
| Droit | 128 × 128 | 7 | 150 ms | 1 050 ms | alpha 0/255 |
| Virage | 128 × 128 | 9 | 150 ms | 1 350 ms | alpha 0/255 |

Les noms exacts, SHA-256, transformations fixes et résultats sont dans `conversion.json`. Les fichiers `*-decoded.png` conservent les frames RGBA décodées sans modification. Les planches `*-board.png` montrent toutes les frames cadrées sur fond opaque.

La transparence est celle des GIF : aucune suppression de vert ni retouche de palette. Le décodeur Pillow applique séquentiellement les rectangles et modes de disposal GIF. Les PNG de jeu conservent les couleurs échantillonnées et l’alpha, avec placement fixe au plus proche voisin. Les feuilles restent en résolution 128 px par frame ; Phaser les affiche sur 32 px.

Le GIF droit a une longue ouverture horizontale centrée. Le virage a ses ouvertures à gauche et en haut, décentrées dans le canevas original. Une transformation géométrique fixe par asset centre les ouvertures et harmonise leur largeur (70 px source). Elle tronque les segments droits excédentaires aux bords ouverts et garde la courbe dans sa case. Aucun suivi de contour, aucune stabilisation ni correction par frame : le léger mouvement connu des bordures du virage est conservé.

Régénération depuis la racine du dépôt :

```bash
python3 scripts/convert-conveyors.py
python3 scripts/test-convert-conveyors.py
npm run build
npx playwright test tests/conveyors.spec.ts
```

Pillow est déjà utilisé par les convertisseurs du projet. Au besoin, installation sans sudo dans un environnement local :

```bash
python3 -m venv .venv-assets
.venv-assets/bin/python -m pip install Pillow
.venv-assets/bin/python scripts/convert-conveyors.py
```

Options : `--source DIR`, `--output DIR`, `--preview DIR`. Les sorties doivent être hors du dossier source. Le script contrôle les empreintes des GIF avant/après ; il ne les écrit jamais. Le nombre de frames et les durées sont détectés et exportés dans `public/assets/logistics/conveyors/animations.json`, consommé par Vite.

Pour remplacer les GIF, conserver les noms ou mettre à jour `NAMES` dans le convertisseur, puis régénérer. Si le nouveau cadrage, les ouvertures ou le sens natif changent, réexaminer les planches et adapter les deux transformations fixes et `conveyorAppearance`. Une dimension différente provoque volontairement une erreur exigeant ce contrôle. Un changement du seul nombre de frames ou des durées ne nécessite aucune modification TypeScript.

## Orientation et animation

Inspection visuelle des frames successives : le droit avance de gauche vers droite ; le virage entre à gauche et sort en haut. Le déplacement des rainures a aussi été vérifié sur les segments droits des sources.

`conveyor-appearance.ts` est une fonction pure : un seul voisin entrant latéral donne une courbe ; une entrée opposée, aucune entrée, une entrée frontale ou plusieurs entrées donnent un droit. Les jonctions à plusieurs entrées continuent à fonctionner selon les règles existantes ; les deux GIF fournis ne comportent pas d’image de fusion dédiée.

| Sortie | Rotation droit | Entrée courbe avant / rotation | Entrée courbe inversée / rotation |
| --- | --- | --- | --- |
| Nord | 270° | Ouest / 0° | Est / 90° |
| Est | 0° | Nord / 90° | Sud / 180° |
| Sud | 90° | Est / 180° | Ouest / 270° |
| Ouest | 180° | Sud / 270° | Nord / 0° |

`ConveyorRenderer` partage deux textures et deux définitions d’animation Phaser. Les sprites ont leur lecteur individuel en pause : une horloge du rendu choisit la frame dans les définitions partagées. L’inversion lit les frames dans l’ordre inverse, sans miroir géométrique. Les convoyeurs ajoutés rejoignent immédiatement la phase commune.

La boucle visuelle commune prend la durée totale du droit (actuellement 1 050 ms). Chaque clip conserve les proportions de ses durées de frames ; la courbe est donc lue à environ 1,286× sa vitesse source. Ce réglage rapproche la vitesse apparente des rainures et maintient les cycles en phase malgré les nombres de frames différents. Il ne modifie aucune cadence de transport.

Les sprites sont conservés entre rendus, cachés hors caméra, détruits lors d’une suppression ou réinitialisation. Aucun timer par convoyeur, aucune génération de texture à l’exécution. Profondeur des tapis : 1,6 ; ressources et sélection existantes : 6,5/6,6. La trajectoire logistique des ressources demeure inchangée.

## Validation visuelle et automatisée

`conveyors.spec.ts` construit les douze configurations avec leurs voisins, un circuit à virages successifs et une grille de 600 convoyeurs. Les captures `orientations-phase-*.png`, `zoom-*.png` et `600-conveyors.png` proviennent de Chromium via Playwright. Les zooms vérifiés sont 0,5×, 1×, 2× et 3×. Les métriques de charge sont enregistrées dans `performance.json` ; elles mesurent le rendu dans Chromium headless avec le matériel disponible, sans constituer une garantie de FPS sur d’autres machines.

Les tests contrôlent la phase identique entre convoyeurs, la lecture inversée, les dimensions, le filtre NEAREST, la profondeur des ressources, la réutilisation des sprites et des textures, l’absence de timers, la non-mutation de la simulation par le rendu et le rechargement d’une sauvegarde. Les douze transformations sont aussi contrôlées unitairement. Le test Python utilise des GIF synthétiques à durées variables pour vérifier le décodage exact, le comptage dynamique, la reproductibilité et la protection des sources.
