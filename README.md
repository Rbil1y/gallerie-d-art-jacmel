# Gallerie d’art de Jacmel — « La maison aux persiennes »

Site de la galerie : Jacmel en miniature ; on descend dans ses rues jusqu’à la galerie, on ouvre ses persiennes, la
lumière réelle de Jacmel entre, les œuvres sont au mur.
Vite + React 19 + TypeScript, `motion` pour le mouvement, `lenis` pour le défilement.

```bash
npm install
npm run dev        # http://localhost:5173 (génère d’abord les images)
npm test           # soleil, horaires, typographie
npm run build      # build de production (servi à la racine de galeridajakmel.aylab.co)
```

## Remplacer les photographies

Toutes les images partent de `assets/photos/<slug>.jpg`. Au `dev` et au `build`, `scripts/build-images.mjs`
fabrique les versions web (AVIF + WebP, 640/1280/2048/3200 px, aperçu flou) dans `public/img/gen/`.

1. Déposez votre photo dans `assets/photos/` **sous le même nom** que celle qu’elle remplace
   (ex. `baie.jpg` pour « Lumière sur la baie »), ou avec un nouveau nom.
2. Nouveau nom ? Mettez à jour le champ `image` dans `src/content/artworks.ts` (œuvres),
   `src/content/artists.ts` (ateliers) ou `src/content/journal.ts` (carnets).
3. Œuvre : vérifiez `hCm` × `lCm` (hauteur × largeur réelles, en cm) — l’accrochage et la vue
   « À l’échelle » en dépendent, et le ratio doit correspondre à la photo.
4. `npm run images` (ou relancez `npm run dev`).
5. Retirez la ligne correspondante de `src/content/credits.ts` si l’image Wikimedia n’est plus utilisée.

`npm run photos:fetch` retélécharge les photographies Wikimedia Commons d’origine (crédits et licences
dans `src/content/credits.ts`, affichés dans le colophon).

`npm run maquette` reconstruit la maquette 3D du seuil depuis OpenStreetMap (`public/maquette/`). Puis,
serveur de développement lancé, `npm run maquette:affiches` retire ses affiches et `npm run images` les publie.

`npm run textures` recuit les matières de la façade (bois peint, enduit, ombre de palmes) dans
`src/assets/textures/`. Inutile tant qu’on ne change pas ces matières : les fichiers sont versionnés.

## Le seuil et sa façade

Le défilement du seuil (`src/sections/Seuil.tsx`, constantes `P`) descend dans la maquette 3D jusqu’à la rue, face à la
galerie, puis ouvre sa porte. La façade est faite deux fois, et les deux doivent se confondre :

- la façade du DOM (`src/components/Doors.tsx`, `src/styles/persiennes.css`, classe `.doors--monde`), posée sur la maison
  par une matrice calculée depuis la caméra (`facade()` dans `src/maquette/scene.ts`) ; à l’arrivée elle remplit l’écran ;
- son double peint sur un canevas (`src/maquette/facade.ts`), la texture de la maison vue de loin.

L’ouverture est écrite pièce par pièce dans `src/lib/porte.ts`. La Maison attend derrière la porte, immobile, pendant tout
le seuil (`.passage` dans `src/styles/seuil.css`), puis reprend le défilement. Sans 3D (pas encore prête, petit appareil,
économie de données), c’est l’affiche qui grandit jusqu’à la maison, et la porte s’ouvre pareil.

Les deux façades lisent leurs mesures dans `src/lib/facade.ts`. Changer une mesure de `persiennes.css` (porte, enseigne,
lanternes, marches) demande de la reporter dans `src/maquette/facade.ts`, sinon le passage de l’une à l’autre se verra.

## Derrière la porte : la marche le long du mur

Passé la porte, l’écran reste en place et le défilement fait marcher le long d’un seul mur (`src/sections/Mur.tsx`,
`src/styles/mur.css`) : le fer de Lasirèn dans l’axe de la porte, la maison, les quatre salles, la baie.

- `src/lib/marche.ts` : du défilement à la place du visiteur (pas égal, ralenti devant chaque œuvre, recul selon sa taille).
- `src/state/marche.tsx` : mesure le mur, écrit sa place à chaque image, ne garde peint que ce qui est proche, et pose les
  ancres (`#salle-2`, `#piece-004`…) que vise la navigation.
- Mouvement réduit, ou écran de moins de 520 px de haut : pas de marche, les mêmes pièces de haut en bas (`.mur--pose`).
- Le fer détouré vient de `npm run detourage` (`src/assets/fer/`, versionné) : à relancer si `lasiren.jpg` change ; ses
  retouches à la main sont en tête du script.

Une œuvre s’ouvre sur le mur de sa salle (`src/components/Viewer.tsx`) ; on s’en approche à la molette, au doigt ou au clavier
(`src/lib/loupe.ts`), jusqu’à la définition de la photographie : 3200 px de large ou plus donnent le meilleur zoom.

## Hors du site

`npm run partage` (serveur de développement lancé) refait l’image qui s’affiche quand on partage le lien, l’icône de téléphone et la
porte fermée de la page 404 (`public/`, versionnés). À relancer si la façade ou l’entrée changent.

## Contenu

- `src/content/artworks.ts` : les huit pièces, les quatre salles et leurs textes.
- `src/content/site.ts` : adresse, exposition (sans date de fin, l’accrochage est permanent), manifeste, accès.
- `src/lib/jacmel.ts` : horaires d’ouverture (et ce que l’en-tête en dit).
- `src/lib/sun.ts` : position du soleil au-dessus de Jacmel (lumière, ombres, thème de nuit).

## Mouvement réduit

Le site respecte la préférence « réduire les animations » du système (sous Windows : Paramètres >
Accessibilité > Effets visuels > Effets d’animation). Dans ce cas, rien ne se déplace : la ville se fond dans la façade,
les battants s’effacent sur la salle, et les révélations sont immédiates. Pour montrer le mouvement complet quand même, ajoutez
`?motion=full` à l’adresse (mémorisé pour l’onglet).
