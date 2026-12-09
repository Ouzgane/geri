// Vue « Backlog » de la page « Plan et actions » (ajoutée le 09/12/2026, demande du porteur).
// Les actions à faire de chaque projet avec leur type (Stratégie, Commercial, Marketing, Dev, Tech,
// Admin), leur priorité (P1, P2, P3) et leurs dépendances (Attend / Débloque), lus dans la base Actions.
// En haut, la carte du portefeuille (projets × types) sert de filtre ; puis un bloc par projet ; sous
// chaque bloc, le fil des dépendances. Calculs : PC.backlog et PC.filtrerBacklog (pilotage.js).

dash.calc('backlog', { title: 'Backlog', description: 'Actions à faire par projet : type, priorité et dépendances (base Actions).', inputs: ['actions', 'projets'], fn: (a, p) => [PC.backlog(a, p)] });

const BL = {
  COURT: { 'Stratégie': 'Strat.', Commercial: 'Comm.', Marketing: 'Mark.', Dev: 'Dev', Tech: 'Tech', Admin: 'Admin', '': 'Non classé' },
  PRIO: { P1: 'Cette semaine, ou bloque un revenu', P2: 'Ce mois', P3: 'Quand il y a du temps', '': 'Sans priorité' },
  COL: 312, LIGNE: 76, NOEUD: 264, HAUT: 64,
  filtres: (() => {
    let grouper = 'priorite', projet = '';
    try {
      grouper = localStorage.getItem('pilotage.backlogGroupe') === 'type' ? 'type' : 'priorite';
      projet = localStorage.getItem('pilotage.backlogProjet') || '';
    } catch (e) { /* mémoire indisponible */ }
    return { type: null, priorite: '', projet, bloquees: false, grouper };
  })(),
  donnees: () => kpi0(dash.data('backlog').data),
  // Une action du backlog par son identifiant (pour la vue Micro, ta liste et le détail).
  infos(id) {
    if (!id || statut('backlog') !== 'ok') return null;
    const b = BL.donnees();
    for (const p of b.projets || []) for (const a of p.actions) if (a.id === id) return a;
    return null;
  },
  court: (t, n) => (String(t).length > n ? String(t).slice(0, n - 1).trimEnd() + '…' : String(t)),
};
window.BL = BL;
// Le titre sans le nom du projet en tête (« Scene Comet : tourner… » → « Tourner… ») : le bloc le dit déjà.
const blTitre = (titre, projetId) => (typeof repere === 'function' ? PC.sansNomEnTete(titre, repere(projetId)) : titre);

const blRedessiner = () => dash.draw('plan-backlog');
const blActif = () => { const f = BL.filtres; return f.type !== null || !!f.priorite || !!f.projet || f.bloquees; };
// Le projet choisi (puces ou carte) reste dans le navigateur, comme le regroupement.
const blProjet = (id) => {
  BL.filtres.projet = id || '';
  try { if (id) localStorage.setItem('pilotage.backlogProjet', id); else localStorage.removeItem('pilotage.backlogProjet'); } catch (e) { /* mémoire indisponible */ }
};
const blEffacer = () => { Object.assign(BL.filtres, { type: null, priorite: '', bloquees: false }); blProjet(''); blRedessiner(); };

// Une référence (A12) qui ouvre le détail de l'action ; le titre et le projet en info-bulle.
function blRef(x, projetCourant) {
  if (x.faite) {
    const s = el('span', 'bl-dep-fait', '✓ ' + BL.court(x.titre, 40));
    s.title = `${x.titre} (${x.projet_nom}), faite${x.le ? ' le ' + PA.jjmm(x.le) : ''}`;
    return s;
  }
  const b = el('button', 'bl-ref');
  b.type = 'button';
  b.title = `${x.ref} · ${x.titre} (${x.projet_nom})`;
  b.append(el('span', 'bl-ref-code', x.ref));
  if (x.projet_id !== projetCourant) {
    const i = el('i', 'pa-pastille');
    i.style.background = couleurProjet(x.projet_id);
    b.append(i, document.createTextNode(x.projet_nom));
  }
  b.addEventListener('click', () => { const a = BL.infos(x.id); if (a) ouvrirDetail(a); });
  return b;
}

// Ligne « Attend A31, A40 · Débloque A33 » sous le titre d'une action.
function blDependances(a, projetCourant) {
  if (!a.attend.length && !a.debloque.length) return null;
  const d = el('div', 'bl-deps');
  if (a.attend.length) {
    const s = el('span', 'bl-dep' + (a.bloquee ? ' bl-dep-attend' : ''));
    s.append(el('span', 'bl-dep-l', a.bloquee ? 'Attend' : 'Attendait'));
    a.attend.forEach((x) => s.append(blRef(x, projetCourant)));
    d.append(s);
  }
  if (a.debloque.length) {
    const s = el('span', 'bl-dep');
    s.append(el('span', 'bl-dep-l', 'Débloque'));
    a.debloque.forEach((x) => s.append(blRef(x, projetCourant)));
    d.append(s);
  }
  return d;
}

function blLigne(a, projetCourant, grouper) {
  const li = el('li', 'bl-item' + (a.bloquee ? ' bl-item-bloquee' : '') + (a.retard > 0 ? ' pa-item-retard' : ''));
  const prio = el('span', 'bl-prio bl-' + (a.priorite || 'p0').toLowerCase(), a.priorite || '—');
  prio.title = a.priorite ? `${a.priorite} : ${BL.PRIO[a.priorite].toLowerCase()}` : 'Sans priorité';
  const corps = el('div', 'pl-corps');
  const meta = el('div', 'pl-meta');
  meta.append(el('span', 'pa-ref', a.ref));
  if (grouper === 'priorite') meta.append(el('span', 'bl-type', a.typologie || 'Non classé'));
  else meta.append(el('span', 'bl-type', a.priorite ? `${a.priorite} · ${BL.PRIO[a.priorite].toLowerCase()}` : 'Sans priorité'));
  if (a.qui && a.qui !== 'Toi') meta.append(el('span', null, a.qui));
  const q = quand(a);
  if (q) meta.append(el('span', 'pl-quand' + (a.retard > 0 ? ' pl-quand-retard' : ''), q));
  const titre = titreOuvrant(a);
  titre.textContent = blTitre(a.titre, a.projet_id);
  titre.title = a.titre;
  corps.append(titre, meta);
  const deps = blDependances(a, projetCourant);
  if (deps) corps.append(deps);
  rendreCliquable(li, a);
  li.append(prio, corps);
  if (a.id) {
    const b = el('button', 'pl-fait', 'C’est fait');
    b.type = 'button';
    b.addEventListener('click', () => cocherAction(a, b, 'Fait', li));
    li.append(b);
  } else li.append(el('span'));
  return li;
}

// Le fil des dépendances : une colonne par profondeur, de gauche (n'attend rien) à droite.
function blFil(ch, projetCourant) {
  const cadre = el('div', 'bl-fil-cadre');
  const fil = el('div', 'bl-fil');
  const W = (ch.colonnes - 1) * BL.COL + BL.NOEUD, H = (ch.lignes - 1) * BL.LIGNE + BL.HAUT;
  fil.style.width = W + 'px';
  fil.style.height = H + 'px';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'bl-fil-traits');
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('aria-hidden', 'true');
  // Une pointe de flèche, définie une fois par fil.
  const defs = document.createElementNS(NS, 'defs');
  const pointe = document.createElementNS(NS, 'marker');
  const idPointe = 'bl-pointe-' + Math.random().toString(36).slice(2, 8);
  for (const [k, v] of [['id', idPointe], ['viewBox', '0 0 8 8'], ['refX', '7'], ['refY', '4'], ['markerWidth', '7'], ['markerHeight', '7'], ['orient', 'auto']]) pointe.setAttribute(k, v);
  const tri = document.createElementNS(NS, 'path');
  tri.setAttribute('d', 'M0,0 L8,4 L0,8 z');
  tri.setAttribute('class', 'bl-pointe');
  pointe.append(tri);
  defs.append(pointe);
  svg.append(defs);
  const H2 = BL.HAUT / 2;
  const pos = new Map(ch.noeuds.map((n) => [n.cle, { x: n.profondeur * BL.COL, y: n.rang * BL.LIGNE, n }]));
  for (const e of ch.aretes) {
    const a = pos.get(e.de), b = pos.get(e.vers);
    if (!a || !b) continue;
    const x1 = a.x + BL.NOEUD, y1 = a.y + H2, x2 = b.x - 2, y2 = b.y + H2;
    const mx = (x1 + x2) / 2;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
    p.setAttribute('class', 'bl-trait' + (a.n.etat === 'faite' ? ' bl-trait-fait' : ''));
    p.setAttribute('marker-end', `url(#${idPointe})`);
    svg.append(p);
  }
  fil.append(svg);
  for (const { x, y, n } of pos.values()) {
    const b = el('button', 'bl-noeud bl-noeud-' + n.etat + (n.projet_id !== projetCourant ? ' bl-noeud-ailleurs' : ''));
    b.type = 'button';
    b.style.left = x + 'px';
    b.style.top = y + 'px';
    b.style.width = BL.NOEUD + 'px';
    b.style.height = BL.HAUT + 'px';
    const etat = n.etat === 'faite' ? 'faite' : n.etat === 'bloquee' ? 'attend une autre action' : 'prête, débloque la suite';
    b.title = `${n.ref ? n.ref + ' · ' : ''}${n.titre} (${n.projet_nom}) : ${etat}`;
    const haut = el('span', 'bl-noeud-haut');
    haut.append(el('i', 'bl-point'), el('span', 'bl-noeud-ref', n.ref || '✓'));
    if (n.priorite) haut.append(el('span', 'bl-noeud-prio', n.priorite));
    if (n.projet_id !== projetCourant) {
      const i = el('i', 'pa-pastille');
      i.style.background = couleurProjet(n.projet_id);
      haut.append(i, el('span', 'bl-noeud-projet', n.projet_nom));
    }
    b.append(haut, el('span', 'bl-noeud-t', blTitre(n.titre, n.projet_id)));
    if (n.ref) b.addEventListener('click', () => { const a = BL.infos(n.id); if (a) ouvrirDetail(a); });
    else b.disabled = true;
    fil.append(b);
  }
  cadre.append(fil);
  return cadre;
}

// Carte du portefeuille : projets en lignes, types en colonnes. Un clic sur un nom, un type ou une
// case filtre les blocs dessous ; un second clic enlève le filtre.
function blCarte(b) {
  const f = BL.filtres;
  const cadre = el('div', 'bl-carte-cadre');
  const t = el('table', 'bl-carte');
  const cols = el('colgroup');
  cols.append(el('col', 'bl-col-nom'), ...b.types.map(() => el('col')), el('col', 'bl-col-somme'), el('col', 'bl-col-somme'), el('col', 'bl-col-somme'));
  t.append(cols);
  const max = Math.max(1, ...b.projets.flatMap((p) => b.types.map((ty) => p.par_type[ty].n)));
  const tete = el('tr');
  tete.append(el('th', 'bl-carte-coin', 'Projet'));
  for (const ty of b.types) {
    const th = el('th');
    th.scope = 'col';
    const bt = el('button', 'bl-carte-b', BL.COURT[ty]);
    bt.type = 'button';
    bt.title = ty ? `Filtrer : ${ty}` : 'Filtrer : actions sans type';
    bt.setAttribute('aria-pressed', String(f.type === ty && !f.projet));
    bt.addEventListener('click', () => { const on = f.type === ty && !f.projet; f.type = on ? null : ty; blProjet(''); blRedessiner(); });
    th.append(bt);
    tete.append(th);
  }
  tete.append(el('th', 'bl-carte-somme', 'Total'), el('th', 'bl-carte-somme', 'P1'), el('th', 'bl-carte-somme', 'Attendent'));
  const thead = el('thead');
  thead.append(tete);
  const tbody = el('tbody');
  for (const p of b.projets) {
    const tr = el('tr');
    if (f.projet === p.id) tr.classList.add('bl-carte-choisi');
    const th = el('th');
    th.scope = 'row';
    const bn = el('button', 'bl-carte-b bl-carte-nom');
    bn.type = 'button';
    bn.setAttribute('aria-pressed', String(f.projet === p.id && f.type === null));
    const i = el('i', 'pa-pastille');
    i.style.background = couleurProjet(p.id);
    bn.append(i, document.createTextNode(p.nom));
    bn.addEventListener('click', () => { const on = f.projet === p.id && f.type === null; blProjet(on ? '' : p.id); f.type = null; blRedessiner(); });
    th.append(bn);
    tr.append(th);
    for (const ty of b.types) {
      const c = p.par_type[ty];
      const td = el('td');
      if (c.n) {
        const bc = el('button', 'bl-carte-b bl-case');
        bc.type = 'button';
        bc.style.setProperty('--x', (c.n / max).toFixed(2));
        bc.title = `${p.nom} · ${ty || 'sans type'} : ${c.n} action${c.n > 1 ? 's' : ''}${c.p1 ? `, dont ${c.p1} en P1` : ''}`;
        bc.setAttribute('aria-pressed', String(f.projet === p.id && f.type === ty));
        bc.append(document.createTextNode(String(c.n)));
        if (c.p1) bc.append(el('span', 'bl-case-p1', 'P1'));
        bc.addEventListener('click', () => { const on = f.projet === p.id && f.type === ty; blProjet(on ? '' : p.id); f.type = on ? null : ty; blRedessiner(); });
        td.append(bc);
      } else td.append(el('span', 'bl-case-vide', '·'));
      tr.append(td);
    }
    tr.append(el('td', 'bl-carte-somme', String(p.total)), el('td', 'bl-carte-somme' + (p.p1 ? ' bl-fort' : ''), p.p1 ? String(p.p1) : '·'),
      el('td', 'bl-carte-somme', p.bloquees ? String(p.bloquees) : '·'));
    tbody.append(tr);
  }
  const pied = el('tr');
  pied.append(el('th', 'bl-carte-coin', 'Total'));
  for (const ty of b.types) pied.append(el('td', 'bl-carte-somme', String(b.projets.reduce((s, p) => s + p.par_type[ty].n, 0))));
  pied.append(el('td', 'bl-carte-somme', String(b.resume.total)), el('td', 'bl-carte-somme bl-fort', String(b.resume.p1)), el('td', 'bl-carte-somme', String(b.resume.bloquees)));
  const tfoot = el('tfoot');
  tfoot.append(pied);
  t.append(thead, tbody, tfoot);
  cadre.append(t);
  return cadre;
}

// Filtre par projet (09/12/2026, demande du porteur) : une puce par projet, avec le nombre d'actions
// sous les autres filtres (priorité, type, « attendent ») ; une puce sans action est masquée, sauf
// celle du projet choisi. Le même choix que le clic sur un nom de la carte.
function blProjets(b) {
  const f = BL.filtres;
  const ligne = el('div', 'bl-filtre-ligne');
  ligne.append(el('span', 'bl-filtre-l', 'Projet'));
  const groupe = el('div', 'pa-filtres bl-puces');
  groupe.setAttribute('role', 'group');
  groupe.setAttribute('aria-label', 'Filtrer par projet');
  const sous = PC.filtrerBacklog(b, { type: f.type === null ? '' : f.type === '' ? '-' : f.type, priorite: f.priorite, bloquees: f.bloquees });
  const nb = new Map(sous.map((p) => [p.id, p.actions.length]));
  const puce = (id, texte, n) => {
    const bt = el('button', 'pa-filtre');
    bt.type = 'button';
    bt.setAttribute('aria-pressed', String(f.projet === id));
    if (id) { const i = el('i', 'pa-pastille'); i.style.background = couleurProjet(id); bt.append(i); }
    bt.append(document.createTextNode(texte), el('b', null, String(n)));
    bt.addEventListener('click', () => { blProjet(f.projet === id ? '' : id); blRedessiner(); });
    return bt;
  };
  groupe.append(puce('', 'Tous les projets', sous.reduce((t, p) => t + p.actions.length, 0)));
  for (const p of b.projets) if (nb.get(p.id) || f.projet === p.id) groupe.append(puce(p.id, p.nom, nb.get(p.id) || 0));
  ligne.append(groupe);
  return ligne;
}

function blFiltres(b) {
  const f = BL.filtres;
  const barre = el('div', 'bl-filtres');
  const toutes = b.projets.flatMap((p) => p.actions);
  const nb = (pr) => toutes.filter((a) => (pr === '-' ? !a.priorite : a.priorite === pr)).length;
  const groupe = el('div', 'pa-filtres bl-puces');
  groupe.setAttribute('role', 'group');
  groupe.setAttribute('aria-label', 'Filtrer par priorité');
  const puce = (val, texte, n) => {
    const bt = el('button', 'pa-filtre');
    bt.type = 'button';
    bt.setAttribute('aria-pressed', String(f.priorite === val));
    bt.append(document.createTextNode(texte), el('b', null, String(n)));
    bt.addEventListener('click', () => { f.priorite = f.priorite === val ? '' : val; blRedessiner(); });
    return bt;
  };
  groupe.append(puce('', 'Toutes', toutes.length));
  for (const pr of b.priorites) if (nb(pr)) groupe.append(puce(pr, pr, nb(pr)));
  if (nb('-')) groupe.append(puce('-', 'Sans priorité', nb('-')));
  const att = el('button', 'pa-filtre');
  att.type = 'button';
  att.setAttribute('aria-pressed', String(f.bloquees));
  att.append(document.createTextNode('Attendent une autre action'), el('b', null, String(b.resume.bloquees)));
  att.addEventListener('click', () => { f.bloquees = !f.bloquees; blRedessiner(); });
  groupe.append(att);
  const seg = el('div', 'hud-seg bl-seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Grouper les actions de chaque projet');
  seg.append(el('span', 'bl-seg-l', 'Grouper par'));
  for (const [v, t] of [['priorite', 'Priorité'], ['type', 'Type']]) {
    const bt = el('button', 'hud-seg-b', t);
    bt.type = 'button';
    bt.setAttribute('aria-pressed', String(f.grouper === v));
    bt.addEventListener('click', () => {
      f.grouper = v;
      try { localStorage.setItem('pilotage.backlogGroupe', v); } catch (e) { /* mémoire indisponible */ }
      blRedessiner();
    });
    seg.append(bt);
  }
  const ligne = el('div', 'bl-filtre-ligne');
  ligne.append(el('span', 'bl-filtre-l', 'Priorité'), groupe);
  barre.append(ligne, seg);
  return barre;
}

dash.draw('plan-backlog', (n) => {
  const s = statut('backlog');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const meta = meta0();
  if (meta.bases && meta.bases.actions === 'erreur') { n.replaceChildren(el('p', 'pa-avis', 'La base Actions n’est pas lisible : partage-la avec l’intégration Notion de Geri.')); return; }
  const b = BL.donnees();
  const f = BL.filtres;
  if (f.projet && !b.projets.some((p) => p.id === f.projet)) blProjet('');
  if (!b.resume || !b.resume.total) { n.replaceChildren(el('p', 'hud-empty', 'Aucune action à faire.')); return; }
  const sortie = [];
  if (b.resume.non_classees === b.resume.total) sortie.push(el('p', 'pa-avis', 'Aucune action n’a encore de type ni de priorité : remplis Type, Priorité et Attend dans la base Notion « Actions ».'));

  // Résumé d'une ligne.
  const r = b.resume;
  const res = el('p', 'bl-resume');
  const nb = (v, t) => { const x = el('b', null, String(v)); return [x, document.createTextNode(t)]; };
  res.append(...nb(r.total, ` action${r.total > 1 ? 's' : ''} sur ${r.projets} projet${r.projets > 1 ? 's' : ''} · `), ...nb(r.p1, ' en P1 · '),
    ...nb(r.bloquees, r.bloquees > 1 ? ' attendent une autre action' : ' attend une autre action'));
  if (r.entre_projets) res.append(document.createTextNode(` · ${r.entre_projets} lien${r.entre_projets > 1 ? 's' : ''} entre projets`));
  if (r.non_classees && r.non_classees < r.total) res.append(document.createTextNode(` · ${r.non_classees} sans type`));
  sortie.push(res, blCarte(b), blProjets(b), blFiltres(b));

  // Ce que montre la vue.
  const vue = PC.filtrerBacklog(b, { type: f.type === null ? '' : f.type === '' ? '-' : f.type, priorite: f.priorite, projet: f.projet, bloquees: f.bloquees });
  if (blActif()) {
    const affichees = vue.reduce((t, p) => t + p.actions.length, 0);
    const quoi = [f.projet ? (b.projets.find((p) => p.id === f.projet) || {}).nom : '', f.type !== null ? (f.type || 'sans type') : '', f.priorite ? (f.priorite === '-' ? 'sans priorité' : f.priorite) : '', f.bloquees ? 'qui attendent' : ''].filter(Boolean);
    const ligne = el('p', 'bl-vue');
    const eff = el('button', 'bl-effacer', 'Effacer les filtres');
    eff.type = 'button';
    eff.addEventListener('click', blEffacer);
    ligne.append(document.createTextNode(`${affichees} action${affichees > 1 ? 's' : ''} affichée${affichees > 1 ? 's' : ''} sur ${r.total} (${quoi.join(', ')}) · `), eff);
    sortie.push(ligne);
  }
  if (!vue.length) sortie.push(el('p', 'hud-empty', 'Rien dans cette vue.'));

  for (const p of vue) {
    const bloc = el('section', 'bl-projet');
    const tete = el('div', 'bl-projet-tete');
    const nom = el('h3', 'pa-nom bl-projet-nom');
    const i = el('i', 'pa-pastille');
    i.style.background = couleurProjet(p.id);
    nom.append(i, document.createTextNode(p.nom));
    tete.append(nom);
    if (p.id !== 'pilotage') {
      const dec = el('span', 'hud-chip hud-chip-reco pa-dec', p.decision || 'Décision à prendre');
      dec.style.setProperty('--c', recoCouleur(p.decision || 'À arbitrer'));
      tete.append(dec);
    }
    const compte = [`${p.total} action${p.total > 1 ? 's' : ''}`, p.p1 ? `${p.p1} en P1` : '', p.bloquees ? `${p.bloquees} attend${p.bloquees > 1 ? 'ent' : ''}` : '', p.en_retard ? `${p.en_retard} en retard` : ''].filter(Boolean).join(' · ');
    tete.append(el('span', 'bl-projet-compte', p.actions.length < p.total ? `${p.actions.length} affichée${p.actions.length > 1 ? 's' : ''} sur ${compte}` : compte));
    bloc.append(tete);
    const cles = f.grouper === 'type' ? b.types : [...b.priorites, ''];
    for (const k of cles) {
      const xs = p.actions.filter((a) => (f.grouper === 'type' ? (a.typologie || '') : (a.priorite || '')) === k);
      if (!xs.length) continue;
      const g = el('div', 'bl-groupe');
      const gt = el('div', 'bl-groupe-tete');
      if (f.grouper === 'type') gt.append(el('h4', 'bl-groupe-titre', k || 'Non classé'));
      else gt.append(el('h4', 'bl-groupe-titre', k ? `${k} · ${BL.PRIO[k].toLowerCase()}` : 'Sans priorité'));
      gt.append(el('span', 'bl-groupe-n', String(xs.length)));
      const ul = el('ul', 'bl-items');
      xs.forEach((a) => ul.append(blLigne(a, p.id, f.grouper)));
      g.append(gt, ul);
      bloc.append(g);
    }
    if (p.chaines.length && !f.bloquees && !f.priorite && f.type === null) {
      const fils = el('div', 'bl-fils');
      fils.append(el('h4', 'bl-groupe-titre', p.chaines.length > 1 ? 'Fils des dépendances' : 'Fil des dépendances'));
      p.chaines.forEach((ch) => fils.append(blFil(ch, p.id)));
      bloc.append(fils);
    }
    sortie.push(bloc);
  }
  n.replaceChildren(...sortie);
});
