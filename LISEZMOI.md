# La Gazette des Foulées — site de Noël

Un journal 3D à feuilleter (site statique : HTML, CSS, JavaScript, aucune dépendance, aucun build).
Au milieu du journal, une page se déchire et s'envole : c'est celle qui se trouve dans l'enveloppe physique.

## Mettre en ligne sur Vercel

Le dossier est prêt tel quel. Il n'y a rien à compiler.

**Option 1 — ligne de commande (la plus rapide)**

```powershell
cd "Noel Deauville"
npx vercel          # première fois : connexion + questions (tout valider, "Other" comme framework)
npx vercel --prod   # publie sur l'adresse définitive
```

**Option 2 — via GitHub**

1. Mets le dossier `Noel Deauville` dans un dépôt GitHub.
2. Sur vercel.com : *Add New → Project*, importe le dépôt.
3. Framework Preset : **Other**. Build Command et Output Directory : laisser vides. Deploy.

Ensuite, génère un QR code vers l'adresse obtenue pour la carte (n'importe quel générateur de QR code fait l'affaire).

## Personnaliser

| Ce que tu veux | Comment |
|---|---|
| Prénom de la personne dans l'édito et la page de fin | Ajouter `?pour=Camille` à l'adresse : `https://ton-site.vercel.app/?pour=Camille` |
| Signature de l'édito | Ajouter `&de=Jean-Baptiste` (par défaut : « Le Père Noël ») |
| Date du compte à rebours | `content.js`, en haut : `CONFIG.eventDate` (**à vérifier : 14 nov. 2027 est la date indicative de Finishers, non confirmée**) |
| Textes, courses, dates | `content.js` (objet `RACES` et fonction `buildPages`) |
| Couleurs, tailles | `style.css` |

Une adresse par personne (avec son prénom) rend la carte plus personnelle.

## Où est la page qui s'envole ?

C'est la page 8, une page « surprise » volontairement neutre : elle ne contient **aucune information sur la vraie course** (ni nom, ni lieu, ni date). Le site publié ne mentionne donc nulle part où se trouve le cadeau ; tout est dans l'enveloppe physique.

Elle se déclenche toute seule quand on arrive dessus et dure environ une seconde : déchirure, envol, puis plus rien. Aucun morceau ne reste dans le journal (les pages 8 et 9 n'existent plus, la suite est « p. 7 · 10 »). Le sommaire cache la ligne sous un bandeau noir, puis y ajoute « dans l'enveloppe ».

Le fichier `LISEZMOI.md` lui-même n'est pas publié (voir `.vercelignore`).

## Tester en local

```powershell
cd "Noel Deauville"
python -m http.server 4173
```

Puis ouvrir http://127.0.0.1:4173. Deux paramètres de test : `?p=4` (ouvre directement sur la page qui va s'envoler) et `&slow=4` (animations 4 fois plus lentes).

## Données

Courses, dates (éditions 2027) et dénivelés : finishers.com. Les dates marquées « à confirmer » sont provisoires côté Finishers : à vérifier sur les sites officiels. Les textes sont des reformulations, les illustrations sont dessinées à la main en SVG, les polices (Instrument Serif, Inter Tight, DM Mono) sont hébergées dans `fonts/` sous licence OFL.
