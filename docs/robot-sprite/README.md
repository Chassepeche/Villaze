# Sprite du drone Villaze

## Inspection de l’archive

Source : `A_small_autonomous_hover-Idle.zip` (8 916 octets), lue sans modification. Son empreinte SHA-256 et ses métadonnées complètes sont dans [import.json](import.json).

L’archive contient exactement cinq fichiers :

- `Idle/rotations/south.png`
- `Idle/rotations/east.png`
- `Idle/rotations/north.png`
- `Idle/rotations/west.png`
- `metadata.json`

Les quatre PNG sont en 48 × 48 px, avec transparence binaire (alpha 0 ou 255). Il y a **une seule frame par orientation**, aucune frame temporelle, aucune durée et aucun clip d’animation (`frames.animations = {}`). « Idle » désigne ici l’état exporté, pas une animation de lévitation. L’inspection visuelle confirme un drone sans jambes, un propulseur cyan, quatre orientations cardinales et aucune ombre au sol.

Les limites opaques sont (7,4)–(39,44) au sud/nord et (11,4)–(35,44) sur les côtés. L’ancrage commun (23,44) centre les silhouettes et garde la même hauteur de référence dans toutes les orientations.

## Assets intégrés

Dans `public/assets/characters/robot/` :

- `rotations/{south,east,north,west}.png` : copies byte pour byte des quatre PNG originaux.
- `idle.png` : spritesheet RGBA **192 × 48 px**, quatre cellules de 48 × 48, dans l’ordre sud, est, nord, ouest. Les pixels de chaque cellule sont identiques au PNG décodé correspondant.
- `source-metadata.json` : copie exacte des métadonnées originales.
- `animations.json` : profil de rendu, orientations, dimensions, ancrage et paramètres de lévitation/ombre. Aucune marche ou frame intermédiaire inventée.

Aucun redimensionnement, détourage, miroir, retouche de palette ou réencodage des PNG originaux. Les assets humains et leur renderer restent inchangés.

Régénération depuis la racine du dépôt :

```bash
python3 scripts/import-robot.py
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test-import-robot.py
```

Options : `--source ZIP`, `--output DIR`, `--preview DIR`. Pillow était déjà utilisé dans le projet ; aucune dépendance nouvelle. Le script ne peut pas écrire dans le dossier source, vérifie l’empreinte de l’archive avant/après et refuse de passer silencieusement sur une future animation réelle : celle-ci devra être inspectée avant d’ajouter une oscillation procédurale.

## Rendu

`RobotRenderer` est distinct du renderer des humains. Il utilise une seule texture Phaser et un objet Image par robot, sans lecteur de marche, animation Phaser, timer, tween ou texture générée à chaque rendu.

- Canevas affiché : **32 × 32 px monde**, comparable à celui des humains. Corps visible d’environ 26,7 px de haut ; silhouette de côté plus étroite, comme dans la source.
- Filtrage explicite NEAREST ; transparence d’origine ; ancrage et échelle constants pour les quatre cellules.
- Orientation d’après le déplacement interpolé, avec l’hystérésis cardinale existante. À l’arrêt, dernière orientation conservée, sans rotation automatique vers un poste de travail.
- Lévitation visuelle : hauteur moyenne de **3 px**, amplitude **±1,25 px**, période de **2,4 s**. La phase continue au passage mouvement/arrêt. Elle ne modifie aucun champ du modèle et n’est pas sauvegardée.
- Ombre : ellipse noire **12 × 4 px**, alpha **0,22**, projetée à une position fixe au sol, sous les bâtiments et les personnages.
- Cargaison : décalage graphique associé au corps flottant, avec les ressources et quantités existantes. Aucun changement de production ou de transport.
- Sélection : cercle existant au sol ; zone de clic fixe couvrant l’enveloppe du drone et l’ancien point de clic au sol. Elle suit uniquement la position interpolée, jamais la phase de lévitation ni l’orientation.
- Pause/masquage/rechargement : les anciennes positions graphiques sont recalées sans transformer une reprise en changement de direction. La phase de lévitation est purement locale au rendu.
- Sprite absent ou invalide : repli historique sur une éventuelle texture robot statique, puis sur la forme géométrique existante. Les commandes restent disponibles.

## Validation

```bash
npm run build
npm test
npx playwright test tests/robot-sprite.spec.ts
```

Les tests ciblés couvrent les quatre orientations en déplacement réel puis à l’arrêt, les changements de direction, le maintien de la dernière orientation, l’absence de marche, les phases de lévitation, la sélection indépendante de la phase, les cargaisons, l’ombre, la non-mutation de la sauvegarde, le rechargement et le repli sans spritesheet. Les identités des images et textures sont conservées ; zéro timer et zéro animation de robot.

Captures Chromium : `moving-*.png`, `idle-*.png`, `zoom-*.png`. Zooms vérifiés : **0,2 / 0,5 / 1 / 1,5 / 2 / 3**. Les mêmes images incluent un humain pour comparer la taille. [Planche source](rotations-board.png), [contrôles visuels](visual-checks.json).

## Limites graphiques

La source ne propose pas de diagonales ni d’animation temporelle ; seules les quatre vues disponibles sont utilisées. La lévitation est une translation visuelle discrète, sans déformation animée du propulseur ou des bras. À faible zoom, les détails disparaissent naturellement ; le filtrage nearest évite le flou. La réduction du canevas 48 px vers 32 px échantillonne les détails, tout en conservant les PNG source en pleine résolution. Les vues latérales sont naturellement plus étroites : l’échelle et le canevas ne changent pas entre orientations.
