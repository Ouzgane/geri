# Pilotage des projets

Site : [ouzgane.github.io/geri](https://ouzgane.github.io/geri/) (dépôt Ouzgane/geri, appelé larmina jusqu'au 15 novembre 2026 ; l'ancienne adresse ouzgane.github.io/larmina ne répond plus).

Version en ligne du tableau de pilotage du portefeuille de projets : revenus, briefing du jour, matrice d'arbitrage en 3D, fiches projets et trajectoires. Une assistante, Geri (prononcé « Jéri »), répond aux questions sur le tableau, par écrit et à voix haute.

**Tu veux ton propre GERI ?** Suis [PARTAGER.md](PARTAGER.md) : une copie sur ton compte GitHub, avec tes projets dans ton Notion, installée depuis le navigateur en une demi-heure.

## Règle primordiale : pilotage seulement

Ce dépôt, le site et le projet Claude « GERI » servent uniquement au pilotage et au suivi des projets : lire leur état, le tenir à jour dans Notion, aider à arbitrer. Toute action sur un projet (contenu, code, site, tâche planifiée, compte) se mène dans l'espace de ce projet, jamais ici, et deux projets ne se mélangent jamais dans une même session (règle du porteur du 15 novembre 2026, détaillée dans `CLAUDE.md`). Geri applique la même règle : elle recommande et dit dans quel projet agir, elle n'agit pas.

## Confidentialité

- Ce dépôt est public, mais il ne contient **aucune donnée lisible**. Les données sont dans `donnees/pilotage.chiffre.json`, chiffrées en AES-GCM 256 bits avec une clé dérivée du mot de passe (PBKDF2-SHA256, 310 000 itérations, sel et vecteur aléatoires à chaque publication).
- La page les déchiffre dans le navigateur. Le mot de passe n'est ni dans ce dépôt ni envoyé à un serveur. S'il est mémorisé (« Se souvenir sur cet appareil »), il reste dans ce navigateur, et le bouton « Verrouiller » l'efface.
- Le site demande aux moteurs de recherche de ne pas l'indexer (`robots.txt` et balise `noindex`).

## Mise à jour

Le site lit Notion en direct, par le relais de Geri (`GET /projets`, jeton requis) : à l'ouverture, au retour sur l'onglet, toutes les 2 minutes et après chaque enregistrement par Geri. L'en-tête indique l'heure de la dernière synchronisation.

- Base **Projets** : décision, statut et objectif toujours repris ; les autres champs dès que la fiche a été modifiée après la publication de la copie chiffrée. Un projet créé dans Notion apparaît aussitôt. Une fiche se reconnaît d'abord à son Id, puis à son nom : renommée dans Notion, elle garde sa ligne sous son nouveau nom (avant le 07/12/2026, « Vidéos IA » devenue « Scene Comet » et « Super-app » devenue « Irsal » apparaissaient deux fois).
- Base **Rapports du matin** : briefing du jour (titre, synthèse, arbitrages, alertes), ce qui a changé depuis la veille, revue du dimanche, indicateurs du pilotage, avancement de chaque projet jour après jour et journal des encaissements.
- Base **Mesures** : relevés datés de l'indicateur clé et de l'entonnoir de chaque projet (audience, intention, vente, dossier). Écrite chaque matin par le relais (Plausible) et par le rapport du matin.
- Base **Actions** : « Ta liste », ce qui attend ta main ou celle d'un tiers, avec l'espace du projet où le mener. « C'est fait » sur le site la coche ici. Depuis le 09/12/2026, chaque action a aussi un Type, une Priorité et ses dépendances (Attend / Débloque), montrés par la vue « Backlog ».
- Base **Décisions** : journal de tes décisions (choix, raison, résultat attendu, date de revue). Geri y écrit chaque décision que tu confirmes.
- Base **Revenus** : les ventes Payhip y arrivent seules ; le site les ajoute au journal des encaissements du rapport, sans doublon. Son État sépare l'encaissé (« Encaissé », « Remboursé » en négatif) du gagné pas encore versé (« Gagné (non versé) », par exemple une commission Amazon avant paiement) : deux chiffres, jamais additionnés (voir « Page Tableau plus lisible »).
- Base **Jalons** : le plan daté de chaque projet (jalons, périodes, phases en cours, ce qui n'est pas encore daté), affiché sur la page « Plan et actions ». Tenue chaque matin par le rapport à partir du plan global des fiches.

Chaque matin, la tâche planifiée « Pilotage des projets : rapport quotidien » met à jour le tableau de bord dans Claude et écrit le rapport du jour dans ces deux bases : il apparaît sur le site sans republier la copie chiffrée. Une tâche planifiée n'a accès qu'aux dépôts GitHub de la conversation où elle a été créée, et ce réglage ne se modifie pas ensuite : la tâche a été recréée le 2 décembre 2026 depuis une session du projet Claude « GERI » qui avait les dépôts des projets (pare-72h, epargne-site, scene-comet, trading5, tablee), qu'elle lit sans y écrire ; geri et kitvital-actualites, publics, sont lus par git clone. Pour lui donner un nouveau dépôt, il faut la recréer de la même façon. Elle ne lit ni Plausible, ni Payhip, ni KDP, ni Partenaires Amazon : ces chiffres viennent des sessions de travail, notés et datés dans le journal des fiches.

Geri accueille avec le rapport le plus récent lu dans Notion (elle attend cette lecture 5 secondes au plus). « Décisions en attente » et « … attend ta décision » comptent les projets dont la Décision est vide ou « À arbitrer » ; Geri signale aussi les projets où la recommandation du rapport diffère de la décision prise.

La copie chiffrée (`donnees/pilotage.chiffre.json`) sert de base de départ et de secours si Notion ne répond pas. Publication manuelle, à partir des quatre fichiers du tableau de bord (`projets.json`, `rapports.json`, `syntheses.json`, `revenus.csv`) copiés dans `clair/`, un dossier ignoré par Git :

```sh
PILOTAGE_MDP='…' node outils/publier.mjs clair
PILOTAGE_MDP='…' node outils/verifier.mjs
```

Pour changer de mot de passe : republier avec le nouveau, mettre à jour la tâche planifiée, puis l'empreinte de l'assistant (voir plus bas).

## Ta liste, gouvernance et traction (15 novembre 2026)

- **Ta liste** (section 02 et indicateur « Ta liste » autour de Geri) : les actions à faire, triées par qui doit agir, par impact (revenu, décision, obligation, vérification), puis par retard. Chacune a une référence (A1, A2…) que Geri connaît : « j'ai fait A3 » propose une carte à confirmer. À côté : les pull requests ouvertes et les échecs de workflows des 7 derniers jours, lus sur GitHub.
- **Gouvernance** (section 03) : projets ouverts face au plafond (`plafondProjets` dans `config.js`, 3 par défaut), décisions qui t'attendent, écarts entre recommandation et décision, décisions arrivées à leur date de revue, objectifs et critères d'arrêt fixés, capital en jeu. Un simulateur montre ce que libérerait la mise en pause d'un projet (rien n'est écrit). La fraîcheur de chaque source est affichée.
- **Traction** (dans chaque fiche) : l'indicateur clé du projet, sa cible, sa courbe et, dès 3 jours de relevés, la date où la cible serait atteinte à ce rythme ; puis l'entonnoir audience → intention → vente.
- **Briefing** : « Ce qui a changé depuis hier », la revue du dimanche, et les alertes marquées « Nouveau » ou avec leur nombre de jours (repliables et filtrables depuis le 07/12, voir plus bas).
- Les calculs sont dans `pilotage.js`, partagés par le tableau et par Geri ; tests : `node --test outils/pilotage.test.mjs`.

## Audience des sites (17 novembre 2026)

Le deuxième indicateur après le revenu : indicateur « Visites des sites · 30 j » juste après « Revenu encaissé », et section 06 « Audience des sites ».

- Sites suivis : `PLAUSIBLE_SITES` dans `relais/wrangler.toml` (`projet|domaine|fiche de rattachement`) : kitvital.fr, sauvermonepargne.fr, deswatts.fr (rattaché à la fiche KitVital). Chaque site garde sa couleur, dans cet ordre.
- Progression : 30 et 7 derniers jours complets comparés aux 30 et 7 jours précédents ; sous 10 visites, la variation n'est pas commentée. Tendance : pente des 4 dernières semaines, en % par semaine. Cible : celle de la fiche quand son indicateur clé porte sur les visites (sauvermonepargne.fr), avec la date d'atteinte à ce rythme.
- Courbe des visites par jour (moyenne sur 7 jours en trait épais), 30 ou 90 jours, survol jour par jour, données en tableau, sources et pages les plus vues.
- Geri reçoit la même analyse (partie « AUDIENCE DES SITES ») et la cite à l'accueil après le revenu. Sans lecture directe de Plausible, le site et Geri reprennent le relevé du matin de « Mesures ».

## Page Tableau plus lisible (7 décembre 2026)

Demande du porteur du 07/12 (action « Session GERI (dépôt geri) : page principale plus lisible… » de la base Actions).

- **Replier, déplier** : chaque section (Briefing du jour, Ta liste, Gouvernance, Matrice d'arbitrage, Flux de revenus, Audience des sites, Projets, Trajectoires) se replie d'un clic ou d'Entrée sur son titre (bouton `aria-expanded`, cible de 44 px) ; repliée, elle garde une ligne de résumé (« 21 pour toi · 9 en retard »). Dans le briefing, chaque bloc se replie aussi (ce qui a changé, revue, arbitrages, points d'attention) et la synthèse tient sur deux lignes avec « Lire la suite ».
- **Sommaire collant** en haut de la page : une ancre par section, la section en cours mise en avant, « Tout replier » (les sections) et « Tout déplier » (sections et blocs) ; sous 390 px, un menu déroulant.
- **Pastilles** : un bloc ou une section repliés qui ont des lignes jamais vues portent leur nombre (dans le sommaire aussi). Une ligne est vue quand son bloc est déplié ; pour les points d'attention, c'est leur en-tête qui compte, pour ta liste, les actions qui t'attendent.
- **Filtres par projet** au-dessus du briefing (ce qui a changé, arbitrages, points d'attention) et de ta liste, avec le nombre de lignes de chaque puce ; une puce sans ligne est masquée. Le projet d'une ligne se repère à son nom, son nom court, son identifiant, son nom sans parenthèse ou un ancien nom (`anciensNoms` dans `config.js`) ; une ligne qui cite plusieurs projets est sous chacun, une ligne sans projet sous « Pilotage ». Points d'attention : « Nouvelles seulement » et tri par ancienneté (compteur « Ne jour »). Ta liste : qui agit (Toi, Session du projet, Tiers, Tout), « En retard seulement », recherche dans le texte (sans accents, référence A12 comprise). « Effacer les filtres » remet tout à zéro ; le bouton « N actions pour toi » d'une fiche projet ouvre ta liste filtrée sur ce projet.
- **Lisibilité** : le projet en étiquette colorée au début de chaque ligne (une couleur par projet, la même dans le briefing, ta liste, les trajectoires et la page « Plan et actions » ; le nom n'est pas répété quand la ligne commence par lui) ; les lignes longues tiennent sur deux lignes, puis « plus ». « Nouveau » compare une alerte à celles de la veille par son en-tête (le texte avant le premier « : »), pas mot à mot ; une alerte dont le compteur « Ne jour » dépasse 1 n'est jamais nouvelle.
- **Mémoire** : l'état replié, les filtres et les lignes vues restent dans ce navigateur (`localStorage`, clés `pilotage.replis`, `pilotage.filtres`, `pilotage.vus`) ; sans elle, la page s'affiche dépliée et sans filtre.
- **Revenus (choix du porteur du 07/12)** : le chiffre mis en avant est le **revenu gagné**, versé ou pas encore (une commission Amazon compte dès qu'elle est gagnée) ; le **versé** (lignes « Encaissé », remboursements déduits) est montré en petit (« dont 0 € versé »). Dans la section 05, la barre entière est le gagné : le versé en plein, le pas encore versé hachuré. À son versement, une commission passe de « Gagné (non versé) » à « Encaissé » sur la même ligne : rien n'est compté deux fois. Les lignes des propres achats du porteur (« achats du porteur » dans le libellé ou la note : un test) n'entrent dans aucun montant (au 07/12 : 11,42 € gagnés pour KitVital, 0 € versé ; les 4,42 € de ses achats sont écartés). **Premier euro** : une ligne « Encaissé » ou « Gagné (non versé) » positive, hors ses propres achats. Geri et le rapport du matin donnent les mêmes chiffres.
- **Matrice, correctif du 07/12** : l'axe s'appelle « Avancement vers le revenu régulier » (l'avancement suit le barème du rapport : lancé sans revenu 50 à 70 %, premiers revenus 70 à 90 %, rentable 90 à 100 %).
- Calculs : `pilotage.js` (`syntheseRevenus`, `reperesProjets`, `projetsDeLigne`, `lignesBriefing`, `alertesNouvelles`, `filtrerListe`, `facettesListe`…, testés dans `outils/pilotage.test.mjs`) ; dessin et mémoire : `tableau.js`.

### Interface calmée (revue d'interface du 7 décembre 2026)

Revue faite à la demande du porteur ; il a gardé le thème de nuit, la grande sphère de Geri au centre et toutes les animations. Règles qui en restent :

- **Lumière** : pas de halo hors Geri (sphère, panneau, mise en avant d'un panneau) et la matrice d'arbitrage. Les panneaux sont une surface sombre (`--hud-surface`) avec un filet clair (`--hud-filet`, `--hud-filet2`) ; leurs coins cyan n'apparaissent que quand Geri montre un panneau.
- **Couleur** : le cyan est l'accent (revenu gagné, action en cours, sélection, focus). Un projet est un point de sa couleur suivi de son nom ; une recommandation, un voyant suivi d'un mot ; une action en retard, un filet rouge à gauche ; une tuile en alerte, son chiffre en ambre. Le revenu est cyan : versé en plein, à verser hachuré.
- **Texte** : casse de phrase partout (plus de libellés en majuscules espacées), police sans empattement pour les libellés, les phrases et les gros chiffres (chiffres tabulaires) ; la chasse fixe reste aux références (A1), aux dates courtes et aux graduations. Les notes de section tiennent sur une ligne, le détail est dans « Comment lire ce tableau ».
- **Fiches projets** : un seul voyant (la recommandation), l'étape et la dynamique écrites, une barre d'avancement simple, potentiel et effort en « 3/5 ».
- **Matrice** : dans l'hologramme, les étiquettes s'écartent des autres étiquettes et des sphères ; sur un téléphone (560 px et moins), la matrice s'ouvre en vue plane.
- **Trajectoires** : sans filtre de halo, qui effaçait une ligne parfaitement plate (Growth Hiring à 30 % sur toute la période).
- Geri et l'assistant (`geri-*`, `ia-*`) n'ont pas été touchés.

## Plan et actions à venir (4 décembre 2026)

Deuxième page du site, ouverte par le lien « Plan et actions » en haut (adresse `…/geri/#plan`) ; « Tableau de bord » ramène au reste.

- **Macro · 13 semaines** : une ligne par projet Actif ou Accéléré (et par tout projet qui a des jalons), du lundi de la semaine en cours à 13 semaines plus loin. On y voit les périodes datées (barres), les jalons (losanges), les phases en cours sans fin datée (trait pointillé), ce qui arrive après la fenêtre (à droite) et la colonne « Sans date ». Les projets en pause, en analyse ou à arbitrer sans jalon sont listés dessous avec leur prochaine étape. « N actions à faire → » ouvre la vue micro filtrée sur le projet.
- **Micro · jour par jour** : les actions de « Ta liste » (mêmes références A1, A2…, bouton « C'est fait ») et les jalons, groupés en retard, aujourd'hui, demain, cette semaine, semaine prochaine, plus tard, puis les actions sans date (repliées). Un filtre par projet en haut.
- Données : base Notion **Jalons** (`NOTION_JALONS`, lue par `GET /projets`) et base **Actions**. Le rapport du matin tient les jalons à partir du plan global des fiches et n'invente aucune date : ce qui n'est pas daté reste dans « Sans date ». Geri reçoit le même plan (partie « PLAN DATÉ »).
- **Détail d'une action** : un clic sur une action (page « Plan et actions » ou « Ta liste ») ouvre un panneau avec ce qu'il faut faire, lu dans sa page Notion à l'ouverture (consignes, adresses, contexte ; `GET /action?id=` du relais, seulement pour une page de la base Actions), où la mener, l'échéance, d'où elle vient, « C'est fait » et le lien vers Notion. Un clic sur un jalon montre ses dates, sa note et sa source. Code : `detail.js`.
- Calculs : `PC.plan` et `PC.fil` dans `pilotage.js` (testés dans `outils/pilotage.test.mjs`) ; dessin : `plan.js`. La vue choisie (macro ou micro) est gardée dans le navigateur.
- Une copie de GERI installée avant le 04/12/2026 obtient la base Jalons en relançant le workflow « Installer GERI ».

## Backlog par projet (9 décembre 2026)

Troisième vue de la page « Plan et actions » (« Backlog · par projet », à côté de Macro et Micro), demandée par le porteur le 09/12 : le backlog de chaque projet avec le type de tâche, la priorité et les dépendances.

- **Données** : trois propriétés de la base Notion **Actions**, ajoutées le 09/12. **Type** : Stratégie (décider, fixer un cap), Commercial (vendre, prospecter, financer), Marketing (audience, réseaux, référencement, presse), Dev (code et pull requests), Tech (serveurs, comptes, réglages d'outils), Admin (juridique, compta, banque, formalités). **Priorité** : P1 (cette semaine, ou bloque un revenu), P2 (ce mois), P3 (quand il y a du temps). **Attend** : les actions à faire avant celle-ci (relation vers la base elle-même ; **Débloque** en est l'inverse, tenu par Notion). Les 47 actions ouvertes du 09/12 ont été classées par la session ; les dépendances viennent de leur texte (« une fois… », « dès que… », « avant l'ouverture »). Le rapport du matin classe les nouvelles et ne change jamais une valeur déjà posée : ce que tu corriges dans Notion reste.
- **Carte du portefeuille** : projets en lignes, types en colonnes, le nombre d'actions par case (plus la case est claire, plus il y en a ; « P1 » quand elle en contient), puis Total, P1 et Attendent. Un clic sur un projet, un type ou une case filtre les blocs dessous ; un second clic l'enlève.
- **Filtres** : projet (une puce par projet, avec le nombre d'actions sous les autres filtres ; le même choix qu'un clic sur un nom de la carte ; gardé dans le navigateur, clé `pilotage.backlogProjet`, ajouté le 09/12 à la demande du porteur), priorité (P1, P2, P3), « Attendent une autre action », et « Grouper par » priorité ou type (gardé dans le navigateur, clé `pilotage.backlogGroupe`). « Effacer les filtres » remet tout à zéro.
- **Un bloc par projet** (le plus de P1 d'abord, Pilotage en dernier) : décision, comptes, puis les actions rangées par priorité (ou par type), avec leur référence (mêmes A1, A2… que ta liste), leur type, qui agit, l'échéance ou le retard, « Attend A31 » (en ambre tant qu'elle n'est pas faite) et « Débloque A6 ». Une action qui attend encore est en pointillés. Le nom du projet en tête du titre n'est pas répété ; le titre entier est dans le détail. Un clic ouvre le détail, avec une partie « Dépendances ».
- **Fil des dépendances**, sous chaque bloc qui en a : les actions reliées, de gauche (n'attend rien) à droite ; un point cyan pour ce qui est prêt et débloque la suite, un cercle vide pour ce qui attend, gris pour ce qui est déjà fait (lu sur 14 jours). Un lien vers un autre projet apparaît chez les deux, avec le point de couleur de l'autre projet.
- **Ailleurs** : la vue Micro et ta liste montrent la priorité (et le type dans Micro) et « Attend A31 » ; Geri reçoit la priorité, le type et les dépendances de chaque action, plus une partie « BACKLOG », et cite d'abord ce qui débloque la suite.
- Calculs : `PC.backlog` et `PC.filtrerBacklog` dans `pilotage.js` (testés dans `outils/pilotage.test.mjs`) ; dessin : `backlog.js`. Le relais sert Type sous le nom `typologie` (« type » distingue déjà une action d'un jalon dans le plan), `priorite`, `attend` et `debloque`.
- Une copie de GERI installée avant le 09/12/2026 reçoit Type, Priorité et Attend (et Débloque) sur sa base Actions en relançant le workflow « Installer GERI » : seules les propriétés absentes sont ajoutées. Sans elles, la vue range tout sous « Non classé ».

## Connexions du pilotage

Toutes lisent sans rien modifier dans les projets ; seules les bases Notion du pilotage reçoivent des écritures. Chaque clé est un secret GitHub de ce dépôt (Settings → Secrets and variables → Actions), posé dans le relais au déploiement : après avoir ajouté ou changé une clé, relancer le workflow « Relais IA » (Actions → Relais IA → Run workflow). Sans clé, la connexion reste éteinte et le site l'indique.

| Connexion | Secret | Ce qu'elle fait |
|---|---|---|
| Payhip | `PAYHIP_CLE` (clé API, Settings → Developer) | Payhip envoie un webhook signé à chaque vente ou remboursement vers `…workers.dev/payhip` ; le relais vérifie la signature (SHA-256 de la clé) et inscrit la ligne dans « Revenus », sans e-mail ni IP de l'acheteur, sans doublon. L'adresse se règle dans le compte Payhip (Settings → Developer → Webhook URL, événements paid et refunded). |
| Plausible | `PLAUSIBLE_CLE` (clé « Stats API », lecture seule) | Chaque matin (5 h 17, 5 h 19 et 5 h 21 UTC, un passage par site de `PLAUSIBLE_SITES`, ordre de `RELEVE_CRONS`), le relais écrit dans « Mesures », sur des jours complets jusqu'à la veille : visites 30 j et 7 j avec leurs périodes précédentes, visiteurs 30 j et 7 j, pages vues 30 j, visites et visiteurs de la veille, 3 premiers objectifs sur 7 j. `POST /releve?site=…` relance un site à la demande. `GET /audience` sert au site les visites jour par jour sur 90 jours, les sources et les pages (Plausible lu en direct, pas de copie). |
| GitHub | `GH_LECTURE` (jeton fin en lecture : Contents, Pull requests, Actions ; GitHub refuse les noms en `GITHUB_…`, le relais le reçoit sous le nom `GITHUB_LECTURE`) | `GET /suivi` lit les dépôts de `GITHUB_DEPOTS` : pull requests ouvertes, dernier commit, échecs récents (gardé 10 minutes). |
| Google Drive | aucun (connecteur du rapport du matin) | Dossier « GERI : relevés à déposer » : tu y déposes les exports qu'aucun agent ne peut lire (KDP, Partenaires Amazon) ; le rapport du matin les reporte dans « Mesures ». |

Les nouvelles bases (Mesures, Actions, Décisions, Revenus, Jalons) doivent être partagées avec l'intégration Notion de Geri, comme Projets et Rapports du matin ; sinon le site affiche « base non lisible » et le reste fonctionne.

## Assistant IA

On écrit à l'assistant, il répond par écrit et à voix haute, et propose des relances à cliquer. Il n'utilise jamais le micro. La voix est la synthèse vocale du navigateur, elle ne coûte rien ; le bouton haut-parleur la coupe. Une voix féminine française est choisie automatiquement parmi celles de l'appareil ; `voixNom` dans `config.js` en impose une. Sur Mac, la meilleure (Audrey ou Aurélie, en qualité Premium) s'installe dans Réglages Système → Accessibilité → Contenu énoncé → Voix du système → Gérer les voix.

```
navigateur ──(question + résumé des données)──▶ relais Cloudflare ──▶ modèle
```

- Le **relais** (`relais/`) est un petit Cloudflare Worker. Il garde les clés, choisit le modèle et lui donne ses consignes. Le site ne connaît que l'adresse du relais : **changer de modèle ne touche pas au site**.
- **Accès** : le navigateur dérive un jeton du mot de passe (PBKDF2, 310 000 itérations) ; le relais n'en connaît que l'empreinte (`JETON_EMPREINTE`). Sans le mot de passe, le relais refuse tout. Il n'accepte aussi que les appels venant de `ouzgane.github.io`.
- **Données** : à chaque question, le navigateur envoie un résumé des données déchiffrées (environ 11 000 caractères). Le relais ne stocke rien.

### Voix, sous-titres et sphère

- La voix est **Piper « Siwis »**, une voix féminine française générée directement dans le navigateur, sans compte ni coût. Au premier usage, le navigateur télécharge environ 90 Mo (voix 63 Mo, moteur et prononciation), puis les garde en cache. Si elle ne peut pas se charger, Geri utilise la voix du système. Réglages dans `config.js` : `voixPiper` (`fr_FR-siwis-low`, plus légère) et `voixVitesse`.
- Ce que Geri dit s'affiche aussi **sous la sphère, mot à mot**, comme des sous-titres, même voix coupée. Le texte reste dans le chat.
- La sphère suit le **vrai niveau sonore** de la voix ; les indicateurs évoqués s'allument au fil de la phrase.

### Musique (Spotify)

Demande « mets du jazz », « de quoi me concentrer » ou colle un lien Spotify : le lecteur Spotify s'ouvre sous la sphère. Morceaux complets si tu es connecté à Spotify dans ce navigateur, extraits de 30 secondes sinon. La musique se met en pause quand Geri parle. Les playlists proposées se règlent dans `config.js` (`playlists`).

### Notion

Quand tu annonces une décision ou un changement (« je mets Tablée en pause jusqu'en janvier »), Geri propose une carte **« Enregistrer dans Notion »** : rien n'est écrit sans ton clic. Champs modifiables : Décision, Statut, Prochaine étape, Échéance, Blocages, Résumé, Objectif revenu mensuel, Critère d'arrêt et Date du critère, dans la base **Projets** de la page « Pilotage des projets ». Une décision confirmée entre aussi au journal **Décisions**, avec sa raison et le résultat attendu si tu les as dits, et une date de revue (14 jours par défaut). Quand tu dis avoir fait une action de ta liste, Geri propose une carte **« C'est fait »**. Le tableau se met à jour aussitôt ; le rapport du matin reprend ces valeurs depuis Notion.

Mise en service : créer une intégration Notion interne (notion.so/profile/integrations, droits « lire » et « modifier le contenu »), lui donner accès aux bases « Projets » et « Rapports du matin » (onglet « Content access »), mettre son secret dans le secret GitHub `NOTION_CLE`, puis relancer le workflow « Relais IA ». Les identifiants des deux bases sont `NOTION_SOURCE` et `NOTION_RAPPORTS` dans `relais/wrangler.toml`.

### Modèle actuel

Cloudflare Workers AI, modèle `@cf/openai/gpt-oss-120b`. Gratuit dans la limite de 10 000 neurones par jour, soit environ 50 à 60 questions par jour avec ce modèle. Au-delà, l'assistant l'annonce et reprend le lendemain (0 h UTC) : aucun frais possible sur le plan gratuit. Cloudflare n'utilise pas les requêtes pour entraîner des modèles.

### Changer de modèle

Tout se règle dans `relais/wrangler.toml`. On pousse, le relais se redéploie seul.

1. Changer `IA_FOURNISSEUR` (et `IA_MODELE` pour un autre modèle que celui par défaut).
2. Hors Cloudflare : ajouter la clé du fournisseur dans le secret GitHub `IA_CLE`.

| `IA_FOURNISSEUR` | Modèle par défaut | Clé `IA_CLE` | Remarque |
|---|---|---|---|
| `cloudflare` | `@cf/openai/gpt-oss-120b` | aucune | Autre choix économique : `@cf/google/gemma-4-26b-a4b-it`, environ 3 fois plus de questions par jour. |
| `anthropic` | `claude-haiku-5-5` | console.anthropic.com | Payant à l'usage. |
| `openai` | `gpt-5-mini` | platform.openai.com | Payant à l'usage. |
| `mistral` | `mistral-small-latest` | console.mistral.ai | Payant à l'usage, hébergé en Europe. |
| `groq` | `openai/gpt-oss-120b` | console.groq.com | Gratuit avec limites. |
| `gemini` | `gemini-flash-latest` | aistudio.google.com | Offre gratuite : Google peut utiliser les échanges pour améliorer ses produits. |
| `openrouter` | `openai/gpt-oss-120b` | openrouter.ai | Des centaines de modèles avec une seule clé. |
| `compatible` | à indiquer | selon le service | Toute API compatible OpenAI : renseigner aussi `IA_URL` (…/chat/completions). |

Avec Cloudflare, si gpt-oss renvoie une réponse inutilisable (son raisonnement qui fuit, ou une réponse en anglais), le relais repose la question à un modèle de secours, `@cf/mistralai/mistral-small-3.1-24b-instruct` par défaut, réglable avec `IA_MODELE_SECOURS` (« aucun » pour le désactiver).

Les noms de modèles par défaut changent avec le temps : en cas d'erreur, vérifier le nom exact chez le fournisseur et le mettre dans `IA_MODELE`. Pour ajouter un fournisseur : une ligne dans `PRESETS` (`relais/src/fournisseurs.js`).

### Mise en service (une seule fois)

1. Compte Cloudflare gratuit sur dash.cloudflare.com. Ouvrir une fois **Workers & Pages** pour choisir le sous-domaine `….workers.dev`.
2. **Account ID** : visible dans **Workers & Pages**, colonne de droite.
3. **Jeton d'API** : My Profile → API Tokens → Create Token → modèle **Edit Cloudflare Workers**, puis ajouter la permission **Account · Workers AI · Read**.
4. Dans GitHub, dépôt geri (ex-larmina) → Settings → Secrets and variables → Actions : créer `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.
5. Onglet Actions → **Relais IA** → Run workflow. Le workflow teste le relais, le déploie, puis écrit son adresse dans `config.js` : le site est branché.

### Vérifier

```sh
cd relais && npm test                          # tests du relais, sans réseau
curl https://larmina-ia.<sous-domaine>.workers.dev/   # fournisseur et modèle actifs
```

Si le mot de passe du site change : `PILOTAGE_MDP='…' node outils/empreinte-ia.mjs`, recopier la valeur dans `JETON_EMPREINTE`, pousser.

## Fichiers

- `index.html` : la page, son écran d'accès et le panneau de l'assistant.
- `app.js` : calculs et dessins, repris du tableau de bord Claude, plus la gouvernance, la traction, les revenus (encaissé et gagné non versé) et une couleur par projet (`couleurProjet`).
- `pilotage.js` : calculs partagés par le tableau et Geri (liste et références, traction, gouvernance, sources, simulation, fusion et états des revenus, projet de chaque ligne du briefing et filtres, plan daté et fil des actions, backlog).
- `tableau.js` : la page Tableau plus lisible (sections et blocs repliables, sommaire collant, filtres du briefing et de ta liste, lignes longues, pastilles, mémoire du navigateur).
- `plan.js` : la page « Plan et actions » (navigation entre les pages, vues macro et micro).
- `backlog.js` : la vue « Backlog » de la page « Plan et actions » (carte projets × types, blocs par projet, fils des dépendances).
- `detail.js` : le panneau de détail d'une action ou d'un jalon.
- `dash-shim.js` : fournit les données déchiffrées à `app.js`.
- `acces.js` : téléchargement, déchiffrement et mémorisation du mot de passe.
- `geri.js` : la sphère de Geri au centre de la page, ses ondes quand elle parle, et la mise en lumière des indicateurs qu'elle évoque.
- `assistant.js` : le chat, les relances, les cartes Notion et le résumé des données envoyé au relais.
- `voix.js`, `voix-worker.js` : la voix Piper (synthèse hors de la page, lecture et niveau sonore).
- `musique.js` : le lecteur Spotify.
- `config.js` : adresse du relais, nom de l'assistante, sa prononciation et sa voix, plafond de projets ouverts, anciens noms des projets.
- `relais/` : le relais IA (Cloudflare Worker) et ses tests : `src/notion.js` (lectures et écritures Notion), `src/payhip.js` (ventes), `src/releve.js` (Plausible), `src/github.js` (suivi en lecture).
- `.github/workflows/relais.yml` : déploiement automatique du relais (dans une copie, avec les réglages de `perso/relais.json`, appliqués par `outils/appliquer-perso.mjs`).
- `.github/workflows/installer.yml`, `outils/installer.mjs`, `outils/notion-bases.mjs` : installation d'une copie sur un autre compte (voir `PARTAGER.md`) ; ne s'exécutent pas sur ce dépôt.
- `perso/` : réglages propres à une copie (écrits par l'installation). Ici, `perso/site.js` est vide d'effet.
- `modeles/rapport-du-matin.md` : texte générique du rapport du matin, rempli pour chaque copie dans `perso/rapport-du-matin.md`.
- `vendor/` : D3, onnxruntime-web et piper-phonemize (voir `vendor/LICENCES.md`).
- `outils/` : publication et vérification du fichier chiffré, empreinte de l'assistant, installation d'une copie (Node 20 ou plus, sans dépendance) ; tests : `node --test outils/*.test.mjs`.
