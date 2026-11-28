# Frontend SIXT ORBIT

L’accueil et la conversation restent ensemble dans `src/pages/HomePage.tsx`. L’ancienne URL `/chat` redirige vers `/`.
Le visuel 3D utilise `public/models/porsche-911.glb`. Le premier clic centre la saisie avec la voiture en dessous. L’envoi, ou un nouveau clic sur le micro dans cette vue, fait glisser la voiture vers le bas (600 ms), puis descendre la saisie (700 ms). La scène 3D est démontée une fois masquée pour libérer ses ressources. Le bouton Paint reste supprimé.

Avec Node.js 24, utilisez `npm ci` pour installer les dépendances et `npm run dev` pour démarrer Vite. Le backend de développement écoute sur le port 8000. Après une modification, `npm run build` actualise la version servie par le lanceur Windows.

## Nuage d’idées et intégration backend

Le parcours avec la petite voiture et `/journey-demo` ont été retirés. `IdeaCloud` dessine une forme organique, puis des branches et des cartes à l’arrivée de la réponse. La dictée reste dans le champ : l’utilisateur envoie explicitement le texte pour lancer l’analyse. Un micro non pris en charge ne déclenche pas la deuxième transition.

Le frontend ne déduit pas les idées du prompt. Pour obtenir une branche par idée, le backend peut envoyer cet événement dans le flux SSE existant :

```text
event: ideas
data: {"type":"ideas","ideas":[{"id":"destination","title":"Destination","description":"Your destination and travel details."},{"id":"vehicle","title":"Vehicle","description":"The suggested vehicle category."}]}

```

Les identifiants sont uniques et non vides, les titres non vides, les descriptions sont des chaînes (Markdown accepté). Les événements mal formés sont ignorés. Les idées sont rattachées à la réponse courante et révélées à la fin du flux, pas pendant les fragments de texte. Les réponses précédentes restent dans le store ; le nuage montre la dernière analyse.

Sans événement `ideas`, la réponse textuelle réelle est affichée comme une seule branche. Aucune fausse analyse ni étape métier n’est générée. Le backend actuel n’est pas modifié. Les erreurs sont affichées avec un bouton pour réessayer ; une nouvelle conversation efface les idées et restaure l’accueil.

L’interface respecte le réglage système « réduire les animations ». Les cartes disposent de leur propre zone défilante pour rester lisibles sur mobile et avec des réponses longues.

Le test navigateur `.codex/check-ideas.mjs` remplace l’ancien test de transition. Il nécessite Vite sur le port 5179 et une instance Chrome de test avec `--remote-debugging-port=9239`. Il simule les réponses SSE et le micro sans modifier le backend ; il vérifie la séquence, le format mobile, les erreurs et la réduction des animations. Il ne teste pas une dictée réelle.
