# Pilotage des projets (larmina) : règles pour Claude

Présentation du projet et mode d'emploi : README.md.

## Règle primordiale : un projet, un espace (règle du porteur, 15 novembre 2026, valable pour tous ses projets)
Cette règle passe avant toutes les autres, « zéro dette » comprise.
1. Larmina et le projet Claude « GERI » ne servent qu'au pilotage et au suivi : lire l'état des projets, le tenir à jour dans Notion (fiches, rapports du matin), aider le porteur à arbitrer. Aucune action sur un projet ne s'y mène : ni produire un contenu, ni modifier le dépôt, le site, une tâche planifiée, un document ou un compte d'un projet.
2. Une action sur un projet se mène dans l'espace de ce projet (son projet Claude, sa conversation, son dépôt). Depuis le pilotage, Claude dit dans quel projet la faire et la note dans la fiche Notion du projet ; il ne la fait pas, même si l'accès technique existe.
3. Jamais deux projets mélangés : une session, un projet. Une demande qui touche un autre projet est renvoyée à ce projet, en une phrase.
4. « Zéro dette » s'applique à l'intérieur du projet de la session : ce qui relève d'un autre projet n'est pas une dette du pilotage, c'est un point de suivi noté dans sa fiche.

## Zéro dette (règle du porteur, 11 novembre 2026, valable pour tous ses projets)
1. Ce que Claude peut faire lui-même, il le fait dans la session où il le repère : pas de « à faire plus tard », pas de renvoi au porteur d'une tâche que Claude sait faire (corriger une doc périmée, téléverser un fichier, mettre à jour un suivi, cocher une case dans un compte déjà ouvert).
2. Ne reste ouvert que ce qui exige le porteur (mot de passe, code de vérification, IBAN, carte, paiement, décision qui lui revient) ou un tiers (validation, réponse d'un support). Les décisions sont posées au porteur tout de suite, pas notées pour plus tard.
3. Chaque point ouvert est noté dans la note de suivi du projet avec sa raison exacte, l'action attendue et qui la fait.
4. Avant de clore une tâche : relire ce qu'elle a touché à la recherche de « à faire », « plus tard », « à confirmer », valeurs provisoires et documentation périmée, et les solder.

## Champs et bases du pilotage (15 novembre 2026)
- Au porteur seulement : Décision, Statut, Objectif revenu mensuel, Critère d'arrêt et Date du critère (base Projets). Claude ne les remplit jamais ; Geri les propose seulement quand le porteur les dicte, et il confirme.
- Bases sous « Pilotage des projets » : Projets, Rapports du matin, Mesures, Actions (« Ta liste »), Décisions (journal), Revenus, Jalons (plan daté de chaque projet, ajoutée le 04/12/2026 pour la page « Plan et actions »). Le relais écrit dans Mesures (Plausible), Revenus (webhook Payhip signé), Actions (clic « C'est fait ») et Décisions (décision confirmée).
- Audience des sites (17 novembre 2026) : deuxième indicateur après le revenu, partout (tableau, Geri, rapport du matin). Toujours sur des jours complets, période comparée à la précédente de même durée, pas de commentaire de variation sous 10 visites.
- Les connexions (Plausible, GitHub, Payhip) lisent les projets sans jamais y écrire. Régler un compte de projet (webhook Payhip, comptes de réseaux) reste une action du porteur, notée dans la fiche du projet.
- Revenus (choix du porteur, 7 décembre 2026) : le site, Geri et le rapport du matin mettent en avant le revenu gagné, versé ou pas encore (lignes « Encaissé » et « Gagné (non versé) », « Remboursé » en négatif), et montrent le versé (« Encaissé ») en petit. Une commission versée passe de « Gagné (non versé) » à « Encaissé » sur la même ligne : l'addition ne compte rien deux fois. Les lignes de ses propres achats (« achats du porteur » dans le libellé ou la note : un test) n'entrent dans aucun montant. Premier euro : une ligne « Encaissé » ou « Gagné (non versé) » positive, hors ses propres achats. L'avancement mesure la marche vers le revenu régulier, pas vers le premier euro.
- Page Tableau (7 décembre 2026) : sections et blocs du briefing repliables, filtres par projet, mémoire du navigateur ; détail dans README.md (« Page Tableau plus lisible »). Une section ajoutée à la page prend la même structure (`data-repli`, bouton `data-repli-b`, corps `.pl-repli-corps`) et un lien du sommaire.
- Backlog (9 décembre 2026, détail dans README.md, « Backlog par projet ») : la base Actions a Type (Stratégie, Commercial, Marketing, Dev, Tech, Admin), Priorité (P1 cette semaine ou bloque un revenu, P2 ce mois, P3 quand il y a du temps) et Attend (relation vers la base elle-même, Débloque en retour). Une action créée reçoit Type et Priorité, et Attend seulement si son texte dit qu'elle vient après une autre action ; une valeur déjà posée n'est jamais changée (le porteur corrige dans Notion). Le relais sert Type sous le nom `typologie`.
- Interface (revue du 7 décembre 2026, détail dans README.md, « Interface calmée ») : pas de halo hors Geri et la matrice ; surfaces `--hud-surface` et filets `--hud-filet` ; cyan réservé à l'accent ; projet = point de couleur et nom, recommandation = voyant et mot, retard = filet rouge ; casse de phrase, pas de libellés en majuscules espacées ; chasse fixe seulement pour références, dates courtes et graduations. Le porteur a gardé le thème de nuit, la grande sphère et les animations : ne pas les retirer sans sa demande.


## Copies de GERI pour d'autres personnes (22 novembre 2026)
- Le guide est `PARTAGER.md` : fork, quatre secrets, workflow « Installer GERI », GitHub Pages. Les réglages d'une copie vivent dans `perso/` (relais.json, site.js, données chiffrées), que l'original ne modifie jamais : « Sync fork » ne crée pas de conflit.
- Sur ce dépôt : ne jamais créer `perso/relais.json` ni donner d'effet à `perso/site.js` (le relais et le site passeraient en mode copie). Le workflow « Relais IA » reconnaît l'original à son propriétaire (Ouzgane) ; une copie non installée ne déploie rien.
- Toute nouvelle variable personnelle du relais (identifiant, compte, site) s'ajoute aussi à `PERSONNELS` dans `outils/appliquer-perso.mjs` ; une nouvelle base ou propriété Notion lue par le relais, à `outils/notion-bases.mjs` (un test le vérifie).
