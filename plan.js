// Page « Plan et actions à venir » (ajoutée le 04/12/2026) : navigation entre les deux pages du site,
// vue macro (une ligne par projet sur 13 semaines, base Jalons) et vue micro (le fil des actions et des
// jalons, du retard à « plus tard ») ; la vue « Backlog » (09/12/2026) est dessinée par backlog.js. Les calculs sont dans pilotage.js (PC.plan et PC.fil) ; ce fichier
// ne fait que dessiner, avec les outils de app.js (el, C, statut, cocherAction…).

dash.calc('plan', { title: 'Plan daté', description: 'Une ligne par projet sur 13 semaines : périodes, jalons, phases en cours et jalons sans date (base Jalons).', inputs: ['projets', 'jalons', 'actions'], fn: (p, j, a) => [PC.plan(p, j, a)] });
dash.calc('fil', { title: 'Fil des actions', description: 'Actions datées et jalons, du retard à « plus tard », puis les actions sans date.', inputs: ['actions', 'jalons', 'projets'], fn: (a, j, p) => [PC.fil(a, j, p)] });

const PA = {
  JOURS: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  MOIS: ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
  jjmm: (d) => d.slice(8, 10) + '/' + d.slice(5, 7),
  jjmmaa: (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4),
  jourSem: (d) => PA.JOURS[new Date(d + 'T00:00:00Z').getUTCDay()],
  court: (t, n) => (String(t).length > n ? String(t).slice(0, n - 1).trimEnd() + '…' : String(t)),
  ctx: null,
  // Largeur d'un texte en pixels, pour éviter que les étiquettes des jalons se chevauchent.
  largeur(texte, police = '12px ui-sans-serif, system-ui, sans-serif') {
    if (!PA.ctx) { try { PA.ctx = document.createElement('canvas').getContext('2d'); } catch (e) { PA.ctx = null; } }
    if (!PA.ctx) return String(texte).length * 6.6;
    PA.ctx.font = police;
    return PA.ctx.measureText(String(texte)).width;
  },
};
PP.planVue = (() => { try { const v = localStorage.getItem('pilotage.planVue'); return v === 'micro' || v === 'backlog' ? v : 'macro'; } catch (e) { return 'macro'; } })();
PP.planFiltre = '';

// Une couleur par projet : couleurProjet (app.js), la même sur tout le site.

// ---------- Navigation entre les pages ----------
const pageCourante = () => (/^#plan(-|$)/.test(location.hash) ? 'plan' : 'tableau');
function montrerPage() {
  const page = pageCourante();
  document.querySelectorAll('[data-page]').forEach((n) => { n.hidden = n.getAttribute('data-page') !== page; });
  document.querySelectorAll('[data-page-lien]').forEach((a) => {
    if (a.getAttribute('data-page-lien') === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.title = page === 'plan' ? 'Plan et actions · Pilotage des projets' : 'Pilotage des projets';
  if (window.PILOTAGE && window.PILOTAGE.toutDessiner) window.PILOTAGE.toutDessiner();
}
window.addEventListener('hashchange', montrerPage);

// ---------- Macro, micro ou backlog (vue « Backlog » ajoutée le 09/12/2026 : backlog.js) ----------
function appliquerVuePlan() {
  document.querySelectorAll('[data-plan-vue]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-plan-vue') === PP.planVue)));
  document.querySelectorAll('[data-plan-panel]').forEach((n) => { n.hidden = n.getAttribute('data-plan-panel') !== PP.planVue; });
  dash.draw('plan-macro');
  dash.draw('plan-fil');
  dash.draw('plan-backlog');
}
function choisirVuePlan(vue, filtre) {
  PP.planVue = vue;
  if (filtre !== undefined) PP.planFiltre = filtre;
  try { localStorage.setItem('pilotage.planVue', vue); } catch (e) { /* mémoire du navigateur indisponible : sans conséquence */ }
  appliquerVuePlan();
}
document.querySelectorAll('[data-plan-vue]').forEach((b) => b.addEventListener('click', () => choisirVuePlan(b.getAttribute('data-plan-vue'))));
appliquerVuePlan();
montrerPage();

// ---------- En-tête de la page ----------
dash.draw('plan-lede', (n) => {
  const s = statut('fil');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  n.classList.remove('dash-skeleton');
  const r = kpi0(dash.data('fil').data).resume || {};
  const b = (t, cls) => el('b', cls, t);
  const parts = [document.createTextNode(`${r.total} action${r.total > 1 ? 's' : ''} à faire : `)];
  parts.push(b(`${r.en_retard} en retard`, r.en_retard ? 'pa-rouge' : null), document.createTextNode(', '));
  parts.push(b(`${r.aujourdhui} aujourd’hui`), document.createTextNode(`, ${r.sept_jours} dans les 7 jours et ${r.sans_date} sans date.`));
  const j = r.prochain_jalon;
  if (j) {
    const quand = j.dans === 0 ? 'aujourd’hui' : j.dans === 1 ? 'demain' : `le ${PA.jourSem(j.date)} ${PA.jjmm(j.date)} (J-${j.dans})`;
    parts.push(document.createTextNode(' Prochain jalon daté : '), b(`${j.titre} (${j.projet_nom}), ${quand}`), document.createTextNode('.'));
  }
  n.replaceChildren(...parts);
});

// ---------- Vue macro ----------
function etiquettesSansChevauchement(items, largeurPiste) {
  // items : { x, texte } ; renvoie le rang de chaque étiquette (0, 1, 2…) et son côté.
  const rangs = [];
  for (const it of items) {
    const w = PA.largeur(it.texte) + 14;
    let gauche = it.x - 6, droite = gauche + w;
    if (droite > largeurPiste) { droite = it.x + 6; gauche = droite - w; it.aDroite = true; }
    let r = 0;
    while (rangs[r] !== undefined && rangs[r] > gauche - 8) r++;
    rangs[r] = droite;
    it.rang = r;
  }
  return Math.max(0, rangs.length);
}

dash.draw('plan-macro', (n) => {
  const s = statut('plan');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const p = kpi0(dash.data('plan').data);
  const meta = meta0();
  const avis = [];
  if (meta.bases && meta.bases.jalons === 'erreur') avis.push(el('p', 'pa-avis', 'La base Jalons n’est pas lisible : partage-la avec l’intégration Notion de Geri (dans Notion : … → Connexions). Les lignes des projets restent affichées.'));
  if (meta.bases && meta.bases.jalons === 'absent') avis.push(el('p', 'pa-avis', 'Base Jalons pas encore branchée (NOTION_JALONS dans le relais) : seules les lignes des projets s’affichent.'));
  const pc = (d) => (PC.jours(p.debut, d) / p.jours) * 100;
  const pcBorne = (v) => Math.max(0, Math.min(100, v));
  const demiJour = 50 / p.jours;

  const grille = el('div', 'pa-grille');
  // Axe : mois et semaines.
  const tete = el('div', 'pa-ligne pa-tete');
  const axe = el('div', 'pa-axe');
  // Le mois du début de la fenêtre n'a son nom que s'il lui reste plus de 10 jours.
  const moisSuivant = (d) => PC.ajouterJours(d.slice(0, 8) + '28', 4).slice(0, 8) + '01';
  for (let d = PC.jours(p.debut, moisSuivant(p.debut)) > 10 ? p.debut : moisSuivant(p.debut); d <= p.fin; d = moisSuivant(d)) {
    const m = el('span', 'pa-mois', PA.MOIS[+d.slice(5, 7) - 1] + (d.slice(5, 7) === '01' || d === p.debut ? ' ' + d.slice(0, 4) : ''));
    m.style.left = pc(d) + '%';
    axe.append(m);
  }
  p.semaines.forEach((d) => { const w = el('span', 'pa-sem', PA.jjmm(d)); w.style.left = pc(d) + '%'; axe.append(w); });
  tete.append(el('div', 'pa-col-nom pa-tete-l', 'Projet'), axe, el('div', 'pa-col-sd pa-tete-l', 'Sans date'));
  grille.append(tete);

  const pistes = [];
  for (const c of p.couloirs) {
    const ligne = el('div', 'pa-ligne pa-couloir');
    const col = el('div', 'pa-col-nom');
    const nom = el('div', 'pa-nom');
    const pastille = el('i', 'pa-pastille');
    pastille.style.background = couleurProjet(c.id);
    nom.append(pastille, document.createTextNode(c.nom));
    const dec = el('span', 'hud-chip hud-chip-reco pa-dec', c.decision || 'Décision à prendre');
    dec.style.setProperty('--c', recoCouleur(c.decision || 'À arbitrer'));
    const etat = el('div', 'pa-etat', [c.etape, c.avancement !== null ? c.avancement + ' %' : null].filter(Boolean).join(' · ') || (c.statut || ''));
    const barre = el('div', 'pa-av');
    const rempli = el('i');
    rempli.style.width = (c.avancement || 0) + '%';
    rempli.style.background = couleurProjet(c.id);
    barre.append(rempli);
    col.append(nom, dec, etat, barre);
    if (c.actions) {
      const b = el('button', 'pa-lien-actions', `${c.actions} action${c.actions > 1 ? 's' : ''} à faire →`);
      b.type = 'button';
      b.addEventListener('click', () => choisirVuePlan('micro', c.id));
      col.append(b);
    }
    const piste = el('div', 'pa-piste');
    pistes.push({ piste, c });
    const sd = el('div', 'pa-col-sd');
    if (c.sans_date.length) {
      const ul = el('ul', 'pa-sd');
      c.sans_date.forEach((x) => {
        const li = el('li');
        li.append(titreOuvrant({ ...x, type: 'jalon', projet_id: c.id, projet_nom: c.nom }));
        ul.append(li);
      });
      sd.append(ul);
    } else sd.append(el('span', 'pa-rien', '—'));
    ligne.append(col, piste, sd);
    grille.append(ligne);
  }
  n.replaceChildren(...avis, grille);
  if (!p.couloirs.length) grille.append(el('p', 'hud-empty', 'Aucun projet actif pour l’instant.'));

  // Les pistes une fois en place : leur largeur sert à placer les étiquettes.
  for (const { piste, c } of pistes) {
    const W = piste.clientWidth || 800;
    const couleur = couleurProjet(c.id);
    const auj = el('i', 'pa-auj');
    auj.style.left = (pc(p.jour) + demiJour) + '%';
    auj.title = 'Aujourd’hui';
    piste.append(auj);
    let y = 4;
    // Ligne du haut : phases en cours (sans fin datée) et ce qui arrive après la fenêtre.
    if (c.phases.length || c.au_dela.length) {
      if (c.au_dela.length) {
        const a = c.au_dela[0];
        const t = el('span', 'pa-audela', `→ ${PA.jjmmaa(a.debut)} : ${PA.court(a.titre, 46)}${c.au_dela.length > 1 ? ` (+${c.au_dela.length - 1})` : ''}`);
        t.style.color = couleur;
        t.title = c.au_dela.map((x) => `${PA.jjmmaa(x.debut)} : ${x.titre}`).join('\n');
        piste.append(t);
      }
      if (c.phases.length) {
        const depart = Math.min(...c.phases.map((x) => (x.debut ? pcBorne(pc(x.debut)) : 0)));
        const texte = el('span', 'pa-phase-t', 'En cours : ' + c.phases.map((x) => x.titre).join(' · '));
        // Le texte commence après le trait d'aujourd'hui quand la phase a commencé avant.
        texte.style.left = `calc(${Math.max(depart, pc(p.jour) + demiJour)}% + 8px)`;
        texte.title = c.phases.map((x) => x.titre + (x.debut ? ` (depuis le ${PA.jjmm(x.debut)})` : '')).join('\n');
        if (c.au_dela.length) texte.style.right = (PA.largeur(piste.querySelector('.pa-audela').textContent, '10.5px ui-monospace, Menlo, monospace') + 20) + 'px';
        const trait = el('i', 'pa-phase');
        trait.style.left = depart + '%';
        trait.style.borderColor = couleur;
        piste.append(texte, trait);
      }
      y = 30;
    }
    // Périodes, en rangées si elles se chevauchent. Leur nom va dans la barre s'il y tient sans passer
    // sous un jalon ; sinon il rejoint les étiquettes des jalons.
    const rangees = [];
    const etiquettes = [];
    const xJalons = c.jalons.map((x) => ((pc(x.debut) + demiJour) / 100) * W);
    for (const x of c.periodes) {
      const g = pcBorne(pc(x.debut)), d = pcBorne(pc(PC.ajouterJours(x.fin, 1)));
      let r = 0;
      while (rangees[r] !== undefined && rangees[r] > g) r++;
      rangees[r] = d;
      const b = el('div', 'pa-periode' + (x.etat === 'Fait' ? ' pa-fait' : ''));
      b.style.left = g + '%';
      b.style.width = Math.max(0.6, d - g) + '%';
      b.style.top = (y + r * 24) + 'px';
      b.style.borderColor = couleur;
      b.style.background = `color-mix(in srgb, ${couleur} 26%, transparent)`;
      b.title = `${x.titre}, du ${PA.jjmm(x.debut)} au ${PA.jjmm(x.fin)} (${x.etat})${x.source ? '\n' + x.source : ''}`;
      b.classList.add('ad-cliquable');
      b.addEventListener('click', () => ouvrirDetail({ ...x, type: 'jalon', projet_id: c.id, projet_nom: c.nom }));
      const texte = `${x.titre}`;
      const gPx = (g / 100) * W, besoin = PA.largeur(texte, '11px ui-sans-serif, system-ui, sans-serif') + 14;
      if (((d - g) / 100) * W >= besoin && !xJalons.some((xj) => xj >= gPx - 8 && xj <= gPx + besoin + 8)) b.textContent = texte;
      else etiquettes.push({ x: (g / 100) * W, texte: `${PA.jjmm(x.debut)}→${PA.jjmm(x.fin)} ${PA.court(x.titre, 40)}`, couleur, titre: b.title, ouvrir: () => ouvrirDetail({ ...x, type: 'jalon', projet_id: c.id, projet_nom: c.nom }) });
      piste.append(b);
    }
    const hauteurBarres = Math.max(1, rangees.length) * 24;
    for (const x of c.jalons) {
      const pos = pc(x.debut) + demiJour;
      const j = el('i', 'pa-jalon' + (x.etat === 'Fait' ? ' pa-fait' : ''));
      j.style.left = pos + '%';
      j.style.top = (y + 4) + 'px';
      j.style.setProperty('--c', couleur);
      j.title = `${PA.jjmmaa(x.debut)} : ${x.titre} (${x.etat})${x.source ? '\n' + x.source : ''}`;
      const ouvrir = () => ouvrirDetail({ ...x, type: 'jalon', projet_id: c.id, projet_nom: c.nom });
      j.classList.add('ad-cliquable');
      j.addEventListener('click', ouvrir);
      piste.append(j);
      etiquettes.push({ x: (pos / 100) * W, texte: `${PA.jjmm(x.debut)} ${PA.court(x.titre, 44)}${x.etat === 'Fait' ? ' ✓' : ''}`, couleur, titre: j.title, date: PA.jjmm(x.debut), ouvrir });
    }
    etiquettes.sort((a, b) => a.x - b.x);
    const rangs = etiquettesSansChevauchement(etiquettes, W);
    const yEtiq = y + hauteurBarres + 4;
    for (const e of etiquettes) {
      const t = el('span', 'pa-etiq' + (e.aDroite ? ' pa-etiq-d' : ''));
      if (e.date) {
        const b = el('b', null, e.date);
        b.style.color = e.couleur;
        t.append(b, document.createTextNode(' ' + e.texte.slice(e.date.length + 1)));
      } else t.textContent = e.texte;
      t.title = e.titre;
      if (e.ouvrir) { t.classList.add('ad-cliquable'); t.addEventListener('click', e.ouvrir); }
      t.style.top = (yEtiq + e.rang * 18) + 'px';
      if (e.aDroite) t.style.right = (W - e.x - 6) + 'px'; else t.style.left = (e.x - 6) + 'px';
      piste.append(t);
    }
    piste.style.height = Math.max(64, yEtiq + rangs * 18 + 6) + 'px';
  }

  // Projets en pause, en analyse ou à arbitrer, sans jalon.
  if (p.autres.length) {
    const bloc = el('div', 'pa-autres');
    bloc.append(el('h3', 'hud-h3', `En pause, en analyse ou à arbitrer · ${p.autres.length}`));
    for (const c of p.autres) {
      const ligne = el('div', 'pa-autre');
      const nom = el('div', 'pa-nom');
      const pastille = el('i', 'pa-pastille');
      pastille.style.background = couleurProjet(c.id);
      nom.append(pastille, document.createTextNode(c.nom));
      const etat = el('div', 'pa-etat', [c.statut || 'Statut à fixer', c.decision ? 'décision : ' + c.decision.toLowerCase() : 'décision à prendre'].join(' · '));
      const suite = el('div', 'pa-autre-suite', PA.court(c.prochaine_etape || '—', 220));
      if (c.prochaine_etape) suite.title = c.prochaine_etape;
      const droite = el('div');
      if (c.actions) {
        const b = el('button', 'pa-lien-actions', `${c.actions} action${c.actions > 1 ? 's' : ''} →`);
        b.type = 'button';
        b.addEventListener('click', () => choisirVuePlan('micro', c.id));
        droite.append(b);
      }
      const gauche = el('div');
      gauche.append(nom, etat);
      ligne.append(gauche, suite, droite);
      bloc.append(ligne);
    }
    n.append(bloc);
  }
});

// ---------- Vue micro : le fil du temps ----------
const quandFil = (it, cle) => {
  if (cle === 'sd') return it.age !== null && it.age !== undefined ? `${it.age} j` : '—';
  if (cle === 'retard') return `${it.retard} j`;
  if (cle === 'auj') return 'auj.';
  if (cle === 'plus_tard') return `${PA.jourSem(it.date)} ${PA.jjmm(it.date)}`;
  return `${PA.jourSem(it.date)} ${it.date.slice(8, 10)}`;
};
const sousGroupe = (g) => {
  if (g.cle === 'retard') return '';
  if (g.cle === 'auj' || g.cle === 'demain') return `${PA.jourSem(g.du)} ${PA.jjmm(g.du)}`;
  if (g.au) return `du ${PA.jjmm(g.du)} au ${PA.jjmm(g.au)}`;
  return `à partir du ${PA.jjmm(g.du)}`;
};

function ligneAction(a, cle) {
  const li = el('li', 'pa-item' + (cle === 'retard' ? ' pa-item-retard' : ''));
  const quand = el('span', 'pa-quand', quandFil(a, cle));
  if (cle === 'sd' && a.age !== null && a.age !== undefined) quand.title = `Ouverte il y a ${a.age} jour${a.age > 1 ? 's' : ''}`;
  if (cle === 'retard') quand.title = `${a.retard} jour${a.retard > 1 ? 's' : ''} de retard (échéance du ${PA.jjmmaa(a.echeance)})`;
  li.append(quand);
  const corps = el('div', 'pl-corps');
  const meta = el('div', 'pl-meta');
  const nom = el('span', 'pa-projet');
  const pastille = el('i', 'pa-pastille');
  pastille.style.background = couleurProjet(a.projet_id);
  nom.append(pastille, document.createTextNode(a.projet_nom));
  const imp = el('span', 'hud-chip pl-impact', a.impact || '—');
  imp.style.setProperty('--c', IMPACT_COUL[a.impact] || C.pause);
  meta.append(nom, imp);
  if (a.qui && a.qui !== 'Toi') meta.append(el('span', 'hud-chip', a.qui));
  if (a.ref) meta.append(el('span', 'pa-ref', a.ref));
  // Priorité, type et dépendances (vue Backlog).
  const bl = window.BL && BL.infos(a.id);
  if (bl && (bl.priorite || bl.typologie)) meta.append(el('span', 'bl-type', [bl.priorite, bl.typologie].filter(Boolean).join(' · ')));
  corps.append(titreOuvrant(a), meta);
  if (bl && bl.bloquee) corps.append(el('div', 'bl-attend-mini', 'Attend ' + bl.attend.filter((x) => !x.faite).map((x) => `${x.ref} (${PA.court(x.titre, 40)}${x.projet_id !== bl.projet_id ? ', ' + x.projet_nom : ''})`).join(', ')));
  if (a.ou) corps.append(el('div', 'pl-ou', 'Où : ' + a.ou));
  li.append(corps);
  rendreCliquable(li, a);
  if (a.id) {
    const b = el('button', 'pl-fait', 'C’est fait');
    b.type = 'button';
    b.addEventListener('click', () => cocherAction(a, b, 'Fait', li));
    li.append(b);
  } else li.append(el('span'));
  return li;
}

function ligneJalon(j, cle) {
  const li = el('li', 'pa-item pa-item-jalon');
  li.append(el('span', 'pa-quand', quandFil(j, cle)));
  const corps = el('div', 'pl-corps');
  const titre = j.moment === 'fin' ? `Fin : ${j.titre}` : j.moment === 'debut' && j.fin ? `${j.titre} (jusqu’au ${PA.jjmm(j.fin)})` : j.titre;
  const t = el('button', 'pl-titre ad-titre-bouton');
  t.type = 'button';
  t.setAttribute('aria-haspopup', 'dialog');
  t.addEventListener('click', () => ouvrirDetail(j));
  const losange = el('i', 'pa-losange');
  losange.style.setProperty('--c', couleurProjet(j.projet_id));
  t.append(losange, document.createTextNode(titre));
  const meta = el('div', 'pl-meta');
  const nom = el('span', 'pa-projet');
  const pastille = el('i', 'pa-pastille');
  pastille.style.background = couleurProjet(j.projet_id);
  nom.append(pastille, document.createTextNode(j.projet_nom));
  meta.append(nom, el('span', 'hud-chip', 'Jalon · ' + j.etat.toLowerCase()));
  corps.append(t, meta);
  li.append(corps, el('span'));
  rendreCliquable(li, j);
  return li;
}

dash.draw('plan-fil', (n) => {
  const s = statut('fil');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const f = kpi0(dash.data('fil').data);
  const meta = meta0();
  const garde = (x) => !PP.planFiltre || x.projet_id === PP.planFiltre;
  const sortie = [];
  if (meta.bases && meta.bases.actions === 'erreur') sortie.push(el('p', 'pa-avis', 'La base Actions n’est pas lisible : partage-la avec l’intégration Notion de Geri.'));
  if (meta.bases && meta.bases.jalons === 'erreur') sortie.push(el('p', 'pa-avis', 'La base Jalons n’est pas lisible : seules les actions s’affichent.'));

  // Filtre par projet : une puce par projet qui a des actions ou des jalons à venir.
  const compte = new Map();
  for (const g of f.groupes) for (const x of g.items) compte.set(x.projet_id, (compte.get(x.projet_id) || 0) + (x.type === 'action' ? 1 : 0));
  for (const g of f.sans_date) compte.set(g.projet_id, (compte.get(g.projet_id) || 0) + g.actions.length);
  const noms = new Map();
  for (const g of f.groupes) for (const x of g.items) noms.set(x.projet_id, x.projet_nom);
  for (const g of f.sans_date) noms.set(g.projet_id, g.projet_nom);
  if (PP.planFiltre && !noms.has(PP.planFiltre)) PP.planFiltre = '';
  const filtres = el('div', 'pa-filtres');
  filtres.setAttribute('role', 'group');
  filtres.setAttribute('aria-label', 'Filtrer par projet');
  const puce = (id, texte, nombre) => {
    const b = el('button', 'pa-filtre');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(PP.planFiltre === id));
    if (id) { const i = el('i', 'pa-pastille'); i.style.background = couleurProjet(id); b.append(i); }
    b.append(document.createTextNode(texte), el('b', null, String(nombre)));
    b.addEventListener('click', () => { PP.planFiltre = id; dash.draw('plan-fil'); });
    return b;
  };
  filtres.append(puce('', 'Tous les projets', f.resume.total));
  [...compte.entries()].sort((a, b) => b[1] - a[1] || String(noms.get(a[0])).localeCompare(String(noms.get(b[0]))))
    .forEach(([id, nb]) => filtres.append(puce(id, noms.get(id) || id || '—', nb)));
  sortie.push(filtres);

  let rien = true;
  for (const g of f.groupes) {
    const items = g.items.filter(garde);
    if (!items.length) continue;
    rien = false;
    const bloc = el('section', 'pa-groupe pa-groupe-' + g.cle);
    const tete = el('div', 'pa-groupe-tete');
    const nbActions = items.filter((x) => x.type === 'action').length, nbJalons = items.length - nbActions;
    const sous = [sousGroupe(g), nbActions ? `${nbActions} action${nbActions > 1 ? 's' : ''}` : '', nbJalons ? `${nbJalons} jalon${nbJalons > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
    tete.append(el('h3', 'pa-groupe-titre', g.titre), el('span', 'pa-groupe-sous', sous));
    const ul = el('ul', 'pa-items');
    items.forEach((x) => ul.append(x.type === 'action' ? ligneAction(x, g.cle) : ligneJalon(x, g.cle)));
    bloc.append(tete, ul);
    sortie.push(bloc);
  }

  const sd = f.sans_date.filter(garde);
  if (sd.length) {
    rien = false;
    const total = sd.reduce((t, x) => t + x.actions.length, 0);
    const det = el('details', 'pa-groupe pa-groupe-sd');
    if (PP.planFiltre) det.open = true;
    const sum = el('summary', 'pa-groupe-tete');
    sum.append(el('h3', 'pa-groupe-titre', 'Sans date'), el('span', 'pa-groupe-sous', `${total} action${total > 1 ? 's' : ''}${sd.length > 1 ? ` · ${sd.length} projets` : ''}`));
    det.append(sum);
    const ul = el('ul', 'pa-items');
    sd.forEach((g) => g.actions.forEach((a) => ul.append(ligneAction(a, 'sd'))));
    det.append(ul);
    sortie.push(det);
  }
  if (rien) sortie.push(el('p', 'hud-empty', PP.planFiltre ? 'Rien à venir pour ce projet.' : 'Rien à venir.'));
  n.replaceChildren(...sortie);
});
