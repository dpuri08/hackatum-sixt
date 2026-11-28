# SIXT ORBIT

Un concierge de location de voitures, avec une page d’accueil en React et un backend FastAPI. La photo de studio, la police et le site compilé sont inclus.

## Ouvrir le site sous Windows

1. Décompressez entièrement le ZIP dans le dossier de votre choix.
2. Ouvrez le dossier `SIXT-ORBIT` et double-cliquez sur **LANCER.cmd**.
3. Gardez la fenêtre du lanceur ouverte pendant l’utilisation. Le site s’ouvre dans votre navigateur. Vous pouvez aussi copier l’adresse affichée par le lanceur.

Le premier démarrage nécessite Python 3.12 ou plus récent et une connexion Internet pour installer les composants dans le dossier local `.venv`. Si nécessaire, installez-le depuis [python.org](https://www.python.org/downloads/). Les lancements suivants utilisent l’environnement déjà préparé. Pour arrêter le serveur, appuyez sur Ctrl+C dans sa fenêtre.

Sous macOS ou Linux, ouvrez un terminal dans ce dossier et exécutez `python3 lancer.py`. L’adresse habituelle est `http://127.0.0.1:8765`. Le lanceur indique le port retenu si celui-ci est déjà occupé.

## Essayer

Choisissez **Airport pickup**, puis saisissez **4 people** et **3 bags**. Le backend conserve le contexte du trajet pendant la conversation et conseille une catégorie de véhicule. Vous pouvez également écrire en français. Le bouton **Speak** utilise la dictée du navigateur lorsqu’elle est disponible et autorisée.

Le mode local utilise des règles pour les trajets en ville, en famille, au ski ou à l’aéroport. Les tarifs, le stock et les réservations réels nécessitent une intégration au service de location. Les liens de navigation ouvrent le concierge. Les conversations restent en mémoire pendant l’exécution du serveur.

## Dossiers

- `frontend/src/` contient les pages React, les composants, les styles et le client de conversation.
- `frontend/public/` contient le visuel automobile recréé pour ce projet et la police Inter Tight avec sa licence.
- `frontend/dist/` contient la version prête à ouvrir via le lanceur.
- `backend/app/` contient l’API FastAPI, le moteur local et les connecteurs optionnels.
- `backend/tests/` contient les vérifications de l’API.

## Modifier le frontend

Avec Node.js 24 installé, ouvrez un terminal dans `frontend` et lancez ces commandes.

```sh
npm ci
npm run build
npm run lint
```

Le lanceur sert ensuite le contenu de `frontend/dist`. Pour le développement avec rechargement automatique, lancez le backend sur le port 8000 (`python lancer.py --port 8000 --no-browser`), puis `npm run dev` dans `frontend`. Vite transmet les requêtes `/api` au backend.

## Mode IA connecté facultatif

Si vous avez accès à la passerelle SIXT et au serveur MCP de test, copiez `backend/.env.example` vers `backend/.env`, renseignez la clé et le modèle de votre environnement, puis relancez le serveur. La clé reste côté serveur. Le projet démarre en mode local lorsque cette clé est vide.

## Vérifier le backend

Depuis `backend`, dans un environnement Python activé, exécutez `python -m pip install -r requirements-dev.txt`, puis `python -m pytest -q`. L’API expose aussi `/api/health` et la documentation interactive `/docs`.
