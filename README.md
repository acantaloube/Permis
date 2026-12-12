# Révision Permis B – Vérifications en 3D

Application de révision des vérifications du permis B. Elle reprend **les 100 fiches de la banque officielle** (DSR, version du 1er janvier 2018) : vérifications intérieures/extérieures, questions de sécurité routière et premiers secours.
Les vérifications « Montrez… / Actionnez… / Vérifiez… » se font **directement dans des scènes 3D interactives** ; les autres questions se font en **saisie libre** avec analyse sémantique, comme à l'examen.

## Sommaire

- [Fonctionnement](#fonctionnement)
- [Fonctionnalités](#fonctionnalités)
- [Lancement](#lancement)
- [Structure du projet](#structure-du-projet)
- [Déploiement Netlify (avec Gemini)](#déploiement-netlify-avec-gemini)
- [Configuration Gemini](#configuration-gemini)
- [Dépannage (Troubleshooting)](#dépannage-troubleshooting)

---

## Fonctionnement

- **Ordre vraiment aléatoire par défaut** : à chaque ouverture (et à chaque changement de filtre), la série est mélangée avec un Fisher–Yates alimenté par `crypto.getRandomValues` (sans biais). Toutes les questions passent une fois avant de recommencer.
- **100 fiches, 156 questions distinctes** : chaque fiche officielle compte 3 questions, mais beaucoup se répètent d'une fiche à l'autre. Chaque question n'apparaît donc qu'une fois dans les séries d'entraînement.
- **Vérifications en 3D** : 56 des 62 vérifications VI/VE se répondent en montrant ou en actionnant l'élément dans la scène (habitacle, compartiment moteur, extérieur du véhicule). Les 6 autres (couleur d'un voyant, sécurité enfant, appui-tête, attaches Isofix, plaque de pression) se répondent par écrit. Une erreur affiche ce que vous avez réellement touché, pour apprendre en explorant.
- **Saisie libre** pour la sécurité routière et les premiers secours, analysée par Gemini en production, avec repli automatique sur une analyse par mots-clés tolérante (accents, pluriels, fautes de frappe).
- **Examen blanc** : une des 100 fiches officielles tirée au sort = sa vérification + sa question de sécurité routière + sa question de premiers secours, notée sur 3.

## Fonctionnalités

| Fonctionnalité | Description |
|----------------|-------------|
| Scène habitacle | Vue conducteur : molette de réglage des feux, commodos (feux de route, essuie-glaces avant et arrière, régulateur / limiteur), levier de réglage du volant, rétroviseur jour/nuit, boîte à gants (gilet, carte grise, assurance, constat, éthylotest, clé d'airbag passager), combiné avec 12 voyants, dégivrage, recyclage, feux de détresse, feu de brouillard arrière… |
| Scène moteur | Capot à ouvrir, refermer et vérifier : lave-glace, liquide de refroidissement et de frein (repères MINI/MAXI), jauge et bouchon d'huile, batterie, accès aux ampoules avant… |
| Scène extérieur | Véhicule garé le long d'un trottoir : pneus (flanc, repère TWI), plaques, clignotants, feux de croisement / de route / diurnes / stop / recul / brouillard, catadioptres, éclairage de plaque, trappe à carburant, gicleurs, coffre qui s'ouvre (triangle, accès aux ampoules arrière)… |
| Scène route | Placement du triangle de pré-signalisation par glisser-déposer, avec mesure de distance |
| Tâches en plusieurs étapes | Ex. « Actionnez le dégivrage **puis** montrez le voyant », « Montrez les **deux** plaques » |
| Indice / Voir la réponse | L'indice guide sans donner la réponse ; la réponse est mise en évidence dans la scène |
| À retenir | Une courte explication après chaque question |
| Progression | Résultats enregistrés sur l'appareil (localStorage), filtre « À revoir », statistiques par catégorie |
| Filtres | Toutes, Intérieur, Extérieur, Sécurité, Secours, Vues 3D, À revoir |
| Thème | Sombre par défaut (bouton pour passer en clair, choix mémorisé), responsive mobile (glisser, pincer, boutons de zoom) |
| Raccourcis | `Entrée` valider · `Maj+Entrée` retour à la ligne · `→` ou `N` question suivante · `H` indice |

---

## Lancement

Site 100 % statique, **sans étape de build** (Three.js est chargé à la demande depuis jsDelivr via une import map).

```bash
npm start
```

Puis ouvrez [http://localhost:3000](http://localhost:3000).

- `?q=05-vi` ouvre directement une question (pratique pour tester une scène).
- `?mode=exam` ouvre directement l'examen blanc.

> **Note** : En local, la fonction Netlify (`/.netlify/functions/analyze-gemini`) n'est pas disponible. L'app utilisera toujours l'analyse par **mots-clés**. Pour tester Gemini, déployez sur Netlify (ou utilisez `netlify dev`).

> **Exemple Netlify** : [projet test](https://nimble-churros-b2b44c.netlify.app/)

---

## Structure du projet

```
Permis/
├── index.html                 # Page + import map Three.js
├── styles.css                 # Design (thèmes clair/sombre)
├── src/
│   ├── app.js                 # Contrôleur : séries, examen, rendu, feedback
│   ├── deck.js                # Mélange aléatoire non biaisé (crypto)
│   ├── grading.js             # Analyse Gemini + repli mots-clés
│   ├── progress.js            # Progression locale (localStorage)
│   └── three/
│       ├── viewer.js          # Moteur 3D : caméra, sélection, surbrillance, infobulles
│       ├── kit.js             # Matériaux, géométries, pictogrammes dessinés
│       ├── car.js             # Véhicule procédural partagé
│       └── scenes/            # cockpit.js, engine.js, exterior.js, road.js
├── data/
│   └── questions.json         # Banque de questions + interactions 3D
├── netlify/functions/
│   └── analyze-gemini.js      # Fonction serverless appelant l'API Gemini
└── netlify.toml
```

### Données

Chaque question dans `data/questions.json` contient :

- `question`, `expectedAnswer`, `keyPoints` (analyse mots-clés), `fiche` (première fiche où elle apparaît)
- `need` (optionnel) : nombre de `keyPoints` suffisants, pour les questions du type « Citez deux exemples »
- `explain` (optionnel) : le « À retenir » affiché après la réponse
- `interaction` (optionnel) : la version 3D de la question

```json
"interaction": {
  "scene": "cockpit",
  "steps": [
    { "targets": ["rearDefrostBtn"], "state": { "rearDefrost": true }, "prompt": "Étape 1 — actionnez le dégivrage" },
    { "targets": ["rearDefrostLight"], "prompt": "Étape 2 — montrez le voyant" }
  ],
  "hint": "Le bouton est sur la console centrale…"
}
```

- `init` (optionnel) : état de la scène au départ (ex. capot fermé `{ "hoodOpen": false }`)
- `targets` : identifiants d'éléments acceptés (un seul suffit, ou tous avec `"all": true`). Une même pièce peut servir à deux étapes de suite (ouvrir puis refermer le coffre).
- `state` : état à atteindre après l'action (ex. essuie-glaces en vitesse rapide `{ "wiper": 3 }`)
- Scène `road` : `"mode": "place"`, `range` (réussi) et `tolerance` (partiel) en mètres

Les identifiants disponibles sont les clés `parts` de chaque fichier `src/three/scenes/*.js`.

Le tableau `fiches` liste les 100 fiches officielles. Chaque fiche renvoie aux identifiants de sa vérification, de sa question de sécurité routière et de sa question de premiers secours :

```json
"fiches": [{ "n": 1, "verif": "01-vi", "qser": "01-qser", "secours": "01-secours" }, …]
```

---

## Déploiement Netlify (avec Gemini)

1. Créez un site Netlify à partir du dépôt GitHub.
2. Dans **Site settings → Environment variables**, ajoutez :
   - `GEMINI_API_KEY` : clé depuis [Google AI Studio](https://aistudio.google.com/app/apikey)
   - (optionnel) `GEMINI_MODEL` : modèle forcé, ex. `gemini-2.5-flash`
3. Déployez. Netlify publie le site et la fonction `/.netlify/functions/analyze-gemini`.

---

## Configuration Gemini

### Variables d'environnement

| Variable | Obligatoire | Description |
|----------|-------------|-------------|
| `GEMINI_API_KEY` | Oui | Clé API depuis Google AI Studio |
| `GEMINI_MODEL` | Non | Force un modèle (ex. `gemini-2.5-flash`). Si absente, plusieurs modèles sont essayés. |

### Modèles utilisés (ordre de fallback)

1. `gemini-2.5-flash`
2. `gemini-2.5-flash-lite`
3. `gemini-2.0-flash`
4. `gemini-1.5-flash`
5. `gemini-1.5-pro`

En cas de 404, le modèle suivant est essayé. En cas de 429 (quota), la fonction retente avec des délais (4 s, 8 s, 12 s).

---

## Dépannage (Troubleshooting)

### Toujours « Mots-clés » dans le feedback

**Causes possibles :**

1. **Test en local** : la fonction Netlify n'existe pas localement. Déployez sur Netlify pour tester Gemini.
2. **Clé manquante** : vérifiez que `GEMINI_API_KEY` est définie dans les variables d'environnement Netlify.
3. **Erreurs API** : regardez les logs Netlify (Functions → Logs) pour voir les erreurs.

### Erreur 404 (modèles non trouvés)

Les modèles `gemini-1.5-*` et `gemini-pro` peuvent être dépréciés selon votre compte.

**Solution :** définir `GEMINI_MODEL=gemini-2.5-flash` (ou `gemini-2.0-flash`) dans les variables Netlify.

### Erreur 429 (Too Many Requests)

Le quota gratuit Google AI Studio est d’environ **15 requêtes par minute**.

**Solutions :**
1. Attendre 1 minute avant de refaire une requête.
2. Activer la facturation sur le projet Google Cloud pour augmenter les limites.
3. L’app fait déjà des retries avec délais (4 s, 8 s, 12 s) avant de passer au fallback mots-clés.

### Timeout de la fonction

La fonction peut durer jusqu’à ~30 s en cas de retries 429. Si Netlify timeout (10 s gratuit, 26 s Pro), la fonction est coupée et l’app bascule sur les mots-clés.

**Solution :** réduire les retries ou augmenter le timeout Netlify (plan Pro).

### L’analyse mots-clés donne 100 % trop souvent

L’analyse par mots-clés compare la réponse aux `keyPoints` définis dans `questions.json`. Si la plupart des mots sont présents (même hors contexte), le score est élevé.

**Solution :** la qualité de l’analyse dépend de Gemini. En cas de 429/404, l’app utilise les mots-clés par défaut.

---

## Licence

Projet personnel – Banque officielle DSR/BRPCE.
