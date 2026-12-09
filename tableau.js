// Page « Tableau » plus lisible (07/12/2026, demande du porteur) : chaque section et chaque bloc du
// briefing se replient d'un clic sur leur titre ; un sommaire collant mène à chaque section (menu
// déroulant sur un petit écran), avec « Tout replier » et « Tout déplier » ; le briefing et ta liste
// se filtrent par projet ; les lignes longues tiennent sur deux lignes, avec « plus ».
// L'état replié, les filtres et les lignes déjà vues restent dans ce navigateur (localStorage) ; sans
// lui, la page s'affiche dépliée et sans filtre. Les calculs (projet d'une ligne, filtres, alertes
// nouvelles) sont dans pilotage.js ; ce fichier ne fait que dessiner, avec les outils de app.js
// (el, C, PC, statut, couleurProjet, cocherAction…) et de detail.js (titreOuvrant, rendreCliquable).

const MEMOIRE = {
  lire(cle) {
    try { const v = JSON.parse(localStorage.getItem('pilotage.' + cle) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
  },
  ecrire(cle, v) {
    try { localStorage.setItem('pilotage.' + cle, JSON.stringify(v)); } catch (e) { /* mémoire du navigateur indisponible : la page reste utilisable */ }
  },
};
const QUIS = ['Toi', 'Session du projet', 'Tiers', 'Tout'];
const TB = {
  replis: MEMOIRE.lire('replis'),
  filtres: (() => {
    const f = MEMOIRE.lire('filtres'), b = f.briefing || {}, l = f.liste || {};
    return {
      briefing: { projet: typeof b.projet === 'string' ? b.projet : '', nouvelles: b.nouvelles === true, tri: b.tri === 'anciennete' ? 'anciennete' : 'rapport' },
      liste: { projet: typeof l.projet === 'string' ? l.projet : '', qui: QUIS.includes(l.qui) ? l.qui : 'Toi', retard: l.retard === true },
    };
  })(),
  vus: MEMOIRE.lire('vus'),
  recherche: '',
  deplies: new Set(), // lignes longues dépliées par « plus », le temps de la visite
  suite: false, // synthèse lue en entier
};
const hacher = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

// ---------- Données : repères des projets, lignes du briefing ----------
dash.calc('reperes', {
  title: 'Repères des projets', description: 'Noms, noms courts, identifiants et anciens noms de chaque projet, pour retrouver le projet d’une ligne.',
  inputs: ['projets'], fn: (p) => PC.reperesProjets(p, (window.PILOTAGE_IA || {}).anciensNoms || {}),
});
dash.calc('briefing', {
  title: 'Lignes du briefing', description: 'Ce qui a changé, arbitrages et points d’attention du dernier rapport, avec le projet de chaque ligne.',
  inputs: ['syntheses', 'reperes'], fn: (s, r) => [PC.lignesBriefing(s[0], s[1], r)],
});
const repere = (id) => (dash.data('reperes').data || []).find((r) => r.id === id) || null;
const nomProjet = (id) => (repere(id) || {}).nom || id || '—';

// Étiquette colorée du projet, au début de chaque ligne (même couleur que sur la page « Plan et actions »).
function etiquette(id) {
  const s = el('span', 'pl-etiq', nomProjet(id));
  s.style.setProperty('--c', couleurProjet(id));
  return s;
}

// ---------- Replier, déplier ----------
const SECTIONS = [...document.querySelectorAll('section[data-repli]')].map((s) => s.getAttribute('data-repli'));
const BLOCS = [...document.querySelectorAll('div[data-repli]')].map((s) => s.getAttribute('data-repli'));
const boutonRepli = (cle) => document.querySelector(`[data-repli-b="${cle}"]`);
const corpsDe = (cle) => { const b = boutonRepli(cle); return b ? document.getElementById(b.getAttribute('aria-controls')) : null; };
const estReplie = (cle) => !!TB.replis[cle];
function poserRepli(cle, replie) {
  const b = boutonRepli(cle);
  if (!b) return;
  b.setAttribute('aria-expanded', String(!replie));
  const corps = corpsDe(cle);
  if (corps) corps.hidden = replie;
  const boite = b.closest('[data-repli]');
  if (boite) boite.classList.toggle('pl-replie', replie);
  const lien = document.querySelector(`[data-som="${cle}"]`);
  if (lien) lien.classList.toggle('pl-som-replie', replie);
  if (replie) TB.replis[cle] = true; else delete TB.replis[cle];
}
// Un dessin ne se fait pas dans une partie cachée (dash-shim.js) : on redessine ce qu'on déplie.
function redessinerDans(n) {
  if (!n) return;
  new Set([...n.querySelectorAll('[data-draw]')].map((x) => x.getAttribute('data-draw'))).forEach((nom) => dash.draw(nom));
}
function replier(cle, replie) {
  poserRepli(cle, replie);
  MEMOIRE.ecrire('replis', TB.replis);
  if (!replie) redessinerDans(corpsDe(cle));
  dash.draw('tableau-etat');
}
document.querySelectorAll('[data-repli-b]').forEach((b) => {
  const cle = b.getAttribute('data-repli-b');
  poserRepli(cle, estReplie(cle));
  b.addEventListener('click', () => replier(cle, b.getAttribute('aria-expanded') === 'true'));
});

const annonce = document.getElementById('tableau-annonce');
const annoncer = (t) => { if (annonce) { annonce.textContent = ''; setTimeout(() => { annonce.textContent = t; }, 30); } };

// « Tout replier » replie les sections (chaque bloc du briefing garde son état) ; « Tout déplier »
// déplie les sections et les blocs.
document.querySelectorAll('[data-tout]').forEach((b) => b.addEventListener('click', () => {
  const replie = b.getAttribute('data-tout') === 'replier';
  (replie ? SECTIONS : SECTIONS.concat(BLOCS)).forEach((c) => poserRepli(c, replie));
  MEMOIRE.ecrire('replis', TB.replis);
  if (replie) {
    const premiere = document.getElementById(SECTIONS[0]);
    if (premiere && premiere.getBoundingClientRect().top < 0) premiere.scrollIntoView({ block: 'start' });
  } else if (window.PILOTAGE) window.PILOTAGE.toutDessiner();
  dash.draw('tableau-etat');
  annoncer(replie ? 'Toutes les sections sont repliées.' : 'Toutes les sections et tous les blocs sont dépliés.');
}));

// ---------- Sommaire collant ----------
const menuSommaire = document.getElementById('sommaire-menu');
const liensSommaire = document.querySelector('.pl-som-liens');
function allerA(cle) {
  if (estReplie(cle)) replier(cle, false);
  const s = document.getElementById(cle);
  if (!s) return;
  s.scrollIntoView({ behavior: mouvement() ? 'smooth' : 'auto', block: 'start' });
  const b = boutonRepli(cle);
  if (b) b.focus({ preventScroll: true });
  try { history.replaceState(null, '', '#' + cle); } catch (e) { /* adresse inchangée : sans conséquence */ }
}
document.querySelectorAll('[data-som]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); allerA(a.getAttribute('data-som')); }));
if (menuSommaire) menuSommaire.addEventListener('change', () => { if (menuSommaire.value) allerA(menuSommaire.value); });
// Section en cours de lecture : mise en avant dans le sommaire (et choisie dans le menu).
function marquerCourante(cle) {
  document.querySelectorAll('[data-som]').forEach((a) => {
    if (a.getAttribute('data-som') === cle) {
      a.setAttribute('aria-current', 'location');
      // Le lien reste visible dans la bande du sommaire, sans faire défiler la page.
      if (liensSommaire && (a.offsetLeft < liensSommaire.scrollLeft || a.offsetLeft + a.offsetWidth > liensSommaire.scrollLeft + liensSommaire.clientWidth)) {
        liensSommaire.scrollTo({ left: Math.max(0, a.offsetLeft - 16), behavior: mouvement() ? 'smooth' : 'auto' });
      }
    } else a.removeAttribute('aria-current');
  });
  if (menuSommaire) menuSommaire.value = cle || '';
}
if ('IntersectionObserver' in window) {
  const vues = new Map();
  const io = new IntersectionObserver((es) => {
    es.forEach((x) => vues.set(x.target.id, x.isIntersecting));
    marquerCourante(SECTIONS.find((c) => vues.get(c)) || '');
  }, { rootMargin: '-90px 0px -60% 0px' });
  SECTIONS.forEach((c) => { const s = document.getElementById(c); if (s) io.observe(s); });
}
// Arrivée sur une ancre (#ma-liste…) : la section visée s'ouvre.
{
  const ancre = decodeURIComponent(location.hash.slice(1));
  if (SECTIONS.includes(ancre) && estReplie(ancre)) poserRepli(ancre, false);
}

// ---------- Outils des filtres ----------
// Redessiner une barre de filtres sans perdre la touche active (clavier).
function garderFocus(n, rendre) {
  const a = document.activeElement;
  const ctrl = a && n.contains(a) && a.dataset ? a.dataset.ctrl : null;
  rendre();
  if (ctrl) { const x = n.querySelector(`[data-ctrl="${CSS.escape(ctrl)}"]`); if (x) x.focus({ preventScroll: true }); }
}
function groupePuces(libelle, items, actif, choisir, prefixe) {
  const g = el('div', 'pl-puces');
  g.setAttribute('role', 'group');
  g.setAttribute('aria-label', libelle);
  for (const it of items) {
    const b = el('button', 'pl-puce');
    b.type = 'button';
    b.dataset.ctrl = prefixe + ':' + (it.id || 'tous');
    b.setAttribute('aria-pressed', String(actif === it.id));
    if (it.id) { const i = el('i', 'pa-pastille'); i.style.background = couleurProjet(it.id); b.append(i); }
    b.append(document.createTextNode(it.nom), el('b', null, String(it.nb)));
    // Un second clic sur le projet choisi revient à « Tous ».
    b.addEventListener('click', () => choisir(it.id && actif === it.id ? '' : it.id));
    g.append(b);
  }
  return g;
}
function bascule(libelle, actif, nb, changer, ctrl) {
  const b = el('button', 'pl-puce pl-bascule');
  b.type = 'button';
  b.dataset.ctrl = ctrl;
  b.setAttribute('aria-pressed', String(actif));
  b.append(el('i', 'pl-case'), document.createTextNode(libelle));
  if (nb !== null && nb !== undefined) b.append(el('b', null, String(nb)));
  b.addEventListener('click', changer);
  return b;
}
function effacer(changer, ctrl) {
  const b = el('button', 'pl-effacer', 'Effacer les filtres');
  b.type = 'button';
  b.dataset.ctrl = ctrl;
  b.addEventListener('click', changer);
  return b;
}

// ---------- Lignes longues : deux lignes, puis « plus » ----------
// Chaque ligne repliable porte data-cle ; son texte est dans un ou plusieurs .pl-l-texte.
function plier(n) {
  n.querySelectorAll('[data-cle]').forEach((li) => {
    const cle = li.getAttribute('data-cle');
    const textes = [...li.querySelectorAll('.pl-l-texte')];
    if (!textes.length) return;
    const ouvert = TB.deplies.has(cle);
    li.classList.toggle('pl-deplie', ouvert);
    let b = li.querySelector('.pl-plus');
    const deborde = ouvert || textes.some((t) => t.scrollHeight > t.clientHeight + 2);
    if (!deborde) { if (b) b.remove(); return; }
    if (!b) {
      b = el('button', 'pl-plus');
      b.type = 'button';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const o = !TB.deplies.has(cle);
        if (o) TB.deplies.add(cle); else TB.deplies.delete(cle);
        li.classList.toggle('pl-deplie', o);
        b.textContent = o ? 'Réduire' : 'Lire la suite';
        b.setAttribute('aria-expanded', String(o));
      });
      const dernier = textes[textes.length - 1];
      (dernier.closest('button') || dernier).after(b);
    }
    // Les mêmes mots que pour la synthèse du briefing (revue d'interface, 07/12/2026).
    b.textContent = ouvert ? 'Réduire' : 'Lire la suite';
    b.setAttribute('aria-expanded', String(ouvert));
  });
}

// ---------- Briefing : synthèse sur deux lignes, « Lire la suite » ----------
const texteSynthese = document.getElementById('synthese-texte');
const boutonSuite = document.querySelector('.pl-suite');
function mesurerSuite() {
  if (!texteSynthese || !boutonSuite) return;
  boutonSuite.hidden = !TB.suite && !(texteSynthese.scrollHeight > texteSynthese.clientHeight + 2);
}
if (texteSynthese && boutonSuite) {
  boutonSuite.addEventListener('click', () => {
    TB.suite = !TB.suite;
    texteSynthese.classList.toggle('pl-2l', !TB.suite);
    boutonSuite.setAttribute('aria-expanded', String(TB.suite));
    boutonSuite.textContent = TB.suite ? 'Réduire' : 'Lire la suite';
    mesurerSuite();
  });
  new MutationObserver(() => requestAnimationFrame(mesurerSuite)).observe(texteSynthese, { childList: true, characterData: true, subtree: true });
  window.addEventListener('resize', () => requestAnimationFrame(mesurerSuite));
}

// ---------- Briefing : filtres et lignes ----------
function changerBriefing() {
  MEMOIRE.ecrire('filtres', TB.filtres);
  ['filtre-briefing', 'filtre-alertes', 's-changements', 's-arbitrages', 's-alertes', 'tableau-etat'].forEach((x) => dash.draw(x));
}
const briefing0 = () => kpi0(dash.data('briefing').data);

dash.draw('filtre-briefing', (n) => {
  if (statut('briefing') !== 'ok') { n.replaceChildren(); return; }
  const b = briefing0(), f = TB.filtres.briefing;
  const R = dash.data('reperes').data || [];
  if (f.projet && !R.some((r) => r.id === f.projet)) f.projet = '';
  const tout = [...b.changements, ...b.arbitrages, ...(f.nouvelles ? b.alertes.filter((a) => a.nouveau) : b.alertes)];
  if (!tout.length && !f.projet) { n.replaceChildren(); return; }
  const c = PC.compterProjets(tout);
  garderFocus(n, () => {
    const items = [{ id: '', nom: 'Tous', nb: tout.length }, ...R.filter((r) => c.get(r.id) || f.projet === r.id).map((r) => ({ id: r.id, nom: r.nom, nb: c.get(r.id) || 0 }))];
    const parts = [el('span', 'pl-filtres-l', 'Projet'), groupePuces('Filtrer le briefing par projet', items, f.projet, (id) => { f.projet = id; changerBriefing(); }, 'briefing')];
    if (f.projet || f.nouvelles) parts.push(effacer(() => { f.projet = ''; f.nouvelles = false; changerBriefing(); }, 'briefing:effacer'));
    n.replaceChildren(...parts);
  });
});

dash.draw('filtre-alertes', (n) => {
  if (statut('briefing') !== 'ok') { n.replaceChildren(); return; }
  const b = briefing0(), f = TB.filtres.briefing;
  if (!b.alertes.length) { n.replaceChildren(); return; }
  const nbNouvelles = b.alertes.filter((a) => a.nouveau && PC.garderProjet(f.projet)(a)).length;
  garderFocus(n, () => {
    const t = bascule('Nouvelles seulement', f.nouvelles, nbNouvelles, () => { f.nouvelles = !f.nouvelles; changerBriefing(); }, 'alertes:nouvelles');
    const lab = el('label', 'pl-tri');
    const sel = el('select', 'dash-select');
    sel.dataset.ctrl = 'alertes:tri';
    sel.append(new Option('ordre du rapport', 'rapport'), new Option('les plus anciennes d’abord', 'anciennete'));
    sel.value = f.tri;
    sel.addEventListener('change', () => { f.tri = sel.value; changerBriefing(); });
    lab.append(document.createTextNode('Ordre '), sel);
    n.replaceChildren(t, lab);
  });
});

function ligneBriefing(l, bloc, { numero = false, anim = false, i = 0 } = {}) {
  const li = el('li', anim ? 'hud-in' : null);
  if (anim) li.style.animationDelay = (0.2 + Math.min(i, 12) * 0.08) + 's';
  if (numero) li.setAttribute('data-n', String(l.n).padStart(2, '0'));
  li.setAttribute('data-cle', bloc + ':' + hacher(PC.plat(l.texte)));
  const t = el('span', 'pl-l-texte');
  l.projets.slice(0, 3).forEach((id) => t.append(etiquette(id)));
  if (l.projets.length > 3) t.append(el('span', 'pl-etiq pl-etiq-plus', '+' + (l.projets.length - 3)));
  if (l.nouveau) t.append(el('span', 'pl-nouveau', 'Nouveau'));
  // Le nom du projet n'est pas répété quand la ligne commence par lui : l'étiquette le dit déjà.
  const texte = l.projets[0] !== 'pilotage' ? PC.sansNomEnTete(l.texte, repere(l.projets[0])) : l.texte;
  const m = /\(\s*(\d+)\s*(e|er|ème)?\s*jour\s*\)/i.exec(texte);
  if (m) t.append(document.createTextNode(texte.slice(0, m.index)), el('span', 'pl-compteur', m[0].replace(/[()]/g, '')), document.createTextNode(texte.slice(m.index + m[0].length)));
  else t.append(document.createTextNode(texte));
  li.append(t);
  return li;
}
function nombreBloc(bloc, vus, total) {
  const n = document.querySelector(`[data-nb="${bloc}"]`);
  if (n) n.textContent = total ? (vus === total ? String(total) : `${vus} sur ${total}`) : '';
}
function dessinerBloc(n, bloc, { numero = false, cacherSiVide = false } = {}) {
  if (statut('briefing') !== 'ok') { n.replaceChildren(); return; }
  const b = briefing0(), f = TB.filtres.briefing;
  const toutes = b[bloc];
  if (cacherSiVide) vide(n, !toutes.length);
  const lignes = (bloc === 'alertes' ? PC.trierAlertes(toutes, f) : toutes).filter(PC.garderProjet(f.projet));
  nombreBloc(bloc, lignes.length, toutes.length);
  if (!lignes.length) {
    const t = !toutes.length ? 'Rien à signaler.' : f.projet ? `Rien pour ${nomProjet(f.projet)} ici.` : 'Aucune alerte nouvelle depuis le rapport précédent.';
    n.replaceChildren(el('li', 'pl-rien', t));
    return;
  }
  const anim = mouvement() && premiereFois('tb-' + bloc);
  n.replaceChildren(...lignes.map((l, i) => ligneBriefing(l, bloc, { numero, anim, i })));
  plier(n);
}
dash.draw('s-changements', (n) => dessinerBloc(n, 'changements', { cacherSiVide: true }));
dash.draw('s-arbitrages', (n) => dessinerBloc(n, 'arbitrages', { numero: true }));
dash.draw('s-alertes', (n) => dessinerBloc(n, 'alertes'));

// ---------- Ta liste : filtres et lignes ----------
const filtresListe = () => ({ ...TB.filtres.liste, recherche: TB.recherche });
function changerListe() {
  MEMOIRE.ecrire('filtres', TB.filtres);
  ['filtre-liste', 'filtre-liste-projets', 'liste-compte', 'ma-liste', 'liste-faite', 'tableau-etat'].forEach((x) => dash.draw(x));
}
const champRecherche = document.getElementById('liste-recherche');
if (champRecherche) {
  champRecherche.addEventListener('input', () => { TB.recherche = champRecherche.value; changerListe(); });
  champRecherche.addEventListener('keydown', (e) => { if (e.key === 'Escape' && champRecherche.value) { e.preventDefault(); champRecherche.value = ''; TB.recherche = ''; changerListe(); } });
}
function effacerListe() {
  Object.assign(TB.filtres.liste, { projet: '', qui: 'Toi', retard: false });
  TB.recherche = '';
  if (champRecherche) champRecherche.value = '';
  changerListe();
}
// Ouvre « Ta liste » sur un projet (chip « N actions pour toi » d'une fiche projet).
function montrerListeProjet(id) {
  Object.assign(TB.filtres.liste, { projet: id || '', qui: 'Toi', retard: false });
  TB.recherche = '';
  if (champRecherche) champRecherche.value = '';
  allerA('ma-liste');
  changerListe();
}

dash.draw('filtre-liste', (n) => {
  if (statut('liste') !== 'ok') { n.replaceChildren(); return; }
  const f = TB.filtres.liste, fc = PC.facettesListe(dash.data('liste').data, filtresListe());
  garderFocus(n, () => {
    const seg = el('div', 'hud-seg pl-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Qui doit agir');
    for (const q of QUIS) {
      const nb = q === 'Tout' ? [...fc.qui.values()].reduce((t, x) => t + x, 0) : fc.qui.get(q) || 0;
      const b = el('button', 'hud-seg-b', q);
      b.type = 'button';
      b.dataset.ctrl = 'qui:' + q;
      b.setAttribute('aria-pressed', String(f.qui === q));
      b.append(el('b', null, String(nb)));
      b.addEventListener('click', () => { f.qui = q; changerListe(); });
      seg.append(b);
    }
    n.replaceChildren(seg, bascule('En retard seulement', f.retard, fc.retard, () => { f.retard = !f.retard; changerListe(); }, 'liste:retard'));
  });
});

dash.draw('filtre-liste-projets', (n) => {
  if (statut('liste') !== 'ok') { n.replaceChildren(); return; }
  const l = dash.data('liste').data, f = TB.filtres.liste;
  const fc = PC.facettesListe(l, filtresListe());
  const total = [...fc.projets.values()].reduce((t, x) => t + x, 0);
  const R = dash.data('reperes').data || [];
  const items = [{ id: '', nom: 'Tous', nb: total }, ...R.filter((r) => fc.projets.get(r.id) || f.projet === r.id).map((r) => ({ id: r.id, nom: r.nom, nb: fc.projets.get(r.id) || 0 }))];
  // Un projet de la liste qui n'est pas (ou plus) dans la base Projets garde sa puce.
  for (const [id, nb] of fc.projets) if (!R.some((r) => r.id === id)) items.push({ id, nom: (l.find((a) => (a.projet_id || 'pilotage') === id) || {}).projet_nom || id, nb });
  garderFocus(n, () => n.replaceChildren(el('span', 'pl-filtres-l', 'Projet'), groupePuces('Filtrer ta liste par projet', items, f.projet, (id) => { f.projet = id; changerListe(); }, 'liste')));
});

dash.draw('liste-compte', (n) => {
  if (statut('liste') !== 'ok') { n.replaceChildren(); return; }
  const l = dash.data('liste').data, f = TB.filtres.liste;
  const fc = PC.facettesListe(l, filtresListe());
  const actifs = !!(f.projet || f.retard || f.qui !== 'Toi' || TB.recherche);
  garderFocus(n, () => {
    const parts = [document.createTextNode(`${pluriel(fc.affichees, 'action affichée', 'actions affichées')} sur ${l.length}`)];
    const quoi = [f.qui !== 'Tout' ? `qui : ${f.qui}` : '', f.projet ? nomProjet(f.projet) : '', f.retard ? 'en retard' : '', TB.recherche ? `« ${TB.recherche} »` : ''].filter(Boolean);
    if (quoi.length) parts.push(document.createTextNode(` (${quoi.join(', ')})`));
    if (actifs) parts.push(document.createTextNode(' · '), effacer(effacerListe, 'liste:effacer'));
    n.replaceChildren(...parts);
  });
});

dash.draw('ma-liste', (n) => {
  const s = statut('liste');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const meta = meta0();
  if (meta.bases && meta.bases.actions === 'erreur') { n.replaceChildren(el('p', 'hud-empty', 'La base Actions n’est pas lisible : partage-la avec l’intégration Notion de Geri.')); return; }
  const f = TB.filtres.liste;
  const l = PC.filtrerListe(dash.data('liste').data, filtresListe());
  if (!l.length) {
    const t = TB.recherche ? `Rien ne correspond à « ${TB.recherche} » dans cette vue.` : f.projet ? `Rien pour ${nomProjet(f.projet)} dans cette vue.`
      : f.qui === 'Toi' && !f.retard ? 'Rien ne t’attend pour l’instant.' : 'Rien dans cette vue.';
    n.replaceChildren(el('p', 'hud-empty', t));
    return;
  }
  const anim = mouvement() && premiereFois('ma-liste');
  n.replaceChildren(...l.map((a, i) => {
    const li = el('li', 'pl-item' + (a.retard > 0 ? ' pl-retard' : '') + (anim ? ' hud-in' : ''));
    if (anim) li.style.animationDelay = (Math.min(i, 20) * 0.03) + 's';
    li.id = 'action-' + a.ref;
    li.setAttribute('data-cle', 'action:' + (a.id || a.ref));
    const corps = el('div', 'pl-corps');
    const titre = titreOuvrant(a);
    const t = el('span', 'pl-l-texte');
    // « Scene Comet : dire quel compte… » → étiquette Scene Comet, puis « Dire quel compte… » (le titre entier reste dans le détail).
    t.append(etiquette(a.projet_id || 'pilotage'), document.createTextNode(PC.sansNomEnTete(a.titre, repere(a.projet_id || 'pilotage'))));
    titre.replaceChildren(t);
    const m = el('div', 'pl-meta');
    const imp = el('span', 'hud-chip pl-impact', a.impact || '—');
    imp.style.setProperty('--c', IMPACT_COUL[a.impact] || C.pause);
    m.append(imp);
    if (a.qui && a.qui !== 'Toi') m.append(el('span', 'hud-chip', a.qui));
    const q = quand(a);
    if (q) m.append(el('span', 'pl-quand' + (a.retard > 0 ? ' pl-quand-retard' : ''), q));
    // Priorité et dépendances (vue Backlog de la page « Plan et actions », 09/12/2026).
    const bl = window.BL && BL.infos(a.id);
    if (bl && bl.priorite) m.append(el('span', 'bl-type', bl.priorite));
    corps.append(titre, m);
    if (bl && bl.bloquee) corps.append(el('div', 'bl-attend-mini', 'Attend ' + bl.attend.filter((x) => !x.faite).map((x) => x.ref + (x.projet_id !== bl.projet_id ? ` (${x.projet_nom})` : '')).join(', ')));
    if (a.ou) { const ou = el('div', 'pl-ou'); ou.append(el('span', 'pl-l-texte', 'Où : ' + a.ou)); corps.append(ou); }
    rendreCliquable(li, a);
    const b = el('button', 'pl-fait', 'C’est fait');
    b.type = 'button';
    b.addEventListener('click', () => cocherAction(a, b, 'Fait', li));
    li.append(el('span', 'pl-ref', a.ref), corps, b);
    return li;
  }));
  plier(n);
});

// Fait ces 14 derniers jours (le relais ne lit pas plus loin), au filtre de projet de ta liste.
dash.draw('liste-faite', (n) => {
  if (statut('actions', 'projets') !== 'ok') { n.replaceChildren(); return; }
  const toutes = PC.faites(dash.data('actions').data, dash.data('projets').data);
  vide(n, !toutes.length);
  const p = TB.filtres.liste.projet;
  const f = p ? toutes.filter((a) => (a.projet_id || 'pilotage') === p) : toutes;
  const nb = n.closest('details') && n.closest('details').querySelector('[data-nb="faites"]');
  if (nb) nb.textContent = p ? `${f.length} sur ${toutes.length}` : String(toutes.length);
  if (!f.length) { n.replaceChildren(el('p', 'hud-empty', `Rien de fait pour ${nomProjet(p)} ces 14 derniers jours.`)); return; }
  n.replaceChildren(...f.map((a) => {
    const li = el('li', 'pl-item pl-item-fait');
    const corps = el('div', 'pl-corps');
    const t = el('div', 'pl-titre');
    t.append(etiquette(a.projet_id || 'pilotage'), document.createTextNode(a.titre));
    corps.append(t, el('div', 'pl-meta', `fait le ${jourLisible(a.faite, fmtJourCourt)}`));
    const b = el('button', 'pl-fait pl-rouvrir', 'Rouvrir');
    b.type = 'button';
    b.addEventListener('click', () => cocherAction(a, b, 'À faire', li));
    li.append(el('span', 'pl-ref', '✓'), corps, b);
    return li;
  }));
});

// ---------- État de la page : pastilles « nouveau depuis ta dernière visite », résumés ----------
// Une ligne est vue quand son bloc est déplié ; un bloc replié qui a des lignes jamais vues porte une
// pastille avec leur nombre (sur la section et dans le sommaire quand toute la section est repliée).
function pastille(selecteur, nb, titre) {
  document.querySelectorAll(selecteur).forEach((p) => {
    p.hidden = !(nb > 0);
    p.textContent = nb > 0 ? String(nb) : '';
    p.title = nb > 0 ? titre : '';
  });
}
function resume(cle, texte) {
  const n = document.querySelector(`[data-resume="${cle}"]`);
  if (n) n.textContent = texte || '';
}
dash.draw('tableau-etat', () => {
  let change = false;
  const marquer = (bloc, cles, visible) => {
    const vus = new Set(Array.isArray(TB.vus[bloc]) ? TB.vus[bloc] : []);
    const neufs = cles.filter((c) => !vus.has(c)).length;
    if (visible && cles.length && (neufs || vus.size !== new Set(cles).size)) { TB.vus[bloc] = [...new Set(cles)].slice(0, 300); change = true; }
    return visible ? 0 : neufs;
  };
  if (statut('briefing') === 'ok') {
    const b = briefing0();
    const revue = (dash.data('syntheses').data || []).find((s) => s.revue && s.date && PC.jours(s.date, PC.aujourdhui()) <= 7);
    const blocs = {
      changements: b.changements.map((l) => hacher(PC.plat(l.texte))),
      revue: revue ? lignesTexte(revue.revue).map((t) => hacher(PC.plat(t))) : [],
      arbitrages: b.arbitrages.map((l) => hacher(PC.plat(l.texte))),
      alertes: b.alertes.map((l) => hacher(PC.enteteAlerte(l.texte))),
    };
    const ouverte = !estReplie('synthese');
    let total = 0;
    for (const [bloc, cles] of Object.entries(blocs)) {
      const nb = marquer(bloc, cles, ouverte && !estReplie('bloc-' + bloc));
      pastille(`[data-pastille="${bloc}"]`, ouverte ? nb : 0, `${pluriel(nb, 'ligne nouvelle', 'lignes nouvelles')} depuis ta dernière lecture`);
      total += nb;
    }
    pastille('[data-pastille="synthese"]', ouverte ? 0 : total, `${pluriel(total, 'ligne nouvelle', 'lignes nouvelles')} dans le briefing depuis ta dernière lecture`);
    resume('synthese', `${pluriel(b.alertes.length, 'point d’attention', 'points d’attention')} · ${pluriel(b.arbitrages.length, 'arbitrage', 'arbitrages')} · ${pluriel(b.changements.length, 'changement', 'changements')}`);
  }
  if (statut('liste') === 'ok') {
    const l = dash.data('liste').data;
    const nb = marquer('liste', l.filter((a) => a.qui === 'Toi').map((a) => a.id || a.titre), !estReplie('ma-liste'));
    pastille('[data-pastille="ma-liste"]', nb, `${pluriel(nb, 'action nouvelle', 'actions nouvelles')} pour toi depuis ta dernière lecture`);
    const r = PC.resumeListe(l);
    resume('ma-liste', `${r.toi} pour toi · ${r.en_retard} en retard${r.retard_cumule ? ` (${r.retard_cumule} j cumulés)` : ''}`);
  }
  if (statut('gouv') === 'ok') {
    const g = kpi0(dash.data('gouv').data);
    resume('gouvernance', `${g.ouverts.length} / ${g.plafond} projets ouverts · ${pluriel(g.decisions_liste.length, 'décision t’attend', 'décisions t’attendent')}`);
  }
  if (statut('projets') === 'ok') {
    const p = dash.data('projets').data;
    resume('arbitrage', `${pluriel(p.length, 'projet', 'projets')} · ${pluriel(p.filter((x) => x.recommandation === 'À arbitrer').length, 'à arbitrer', 'à arbitrer')}`);
    resume('projets', `${pluriel(p.length, 'fiche', 'fiches')} · ${pluriel(p.filter(PC.ouvert).length, 'ouverte', 'ouvertes')}`);
  }
  if (statut('kpi') === 'ok') {
    const k = kpi0(dash.data('kpi').data);
    resume('revenus', `${euros(k.total)} gagnés · dont ${euros(k.verse)} ${Math.abs(Number(k.verse) || 0) >= 2 ? 'versés' : 'versé'}`);
  }
  if (statut('audience_stats') === 'ok') {
    const a = kpi0(dash.data('audience_stats').data);
    resume('audience', a.total && typeof a.total.v30 === 'number' ? `${nbFr(a.total.v30)} visites en 30 jours${typeof a.total.v7 === 'number' ? ` · ${nbFr(a.total.v7)} en 7 jours` : ''}` : '');
  }
  if (statut('rapports') === 'ok') {
    const jours = new Set((dash.data('rapports').data || []).map((r) => r.date)).size;
    resume('evolution', jours ? pluriel(jours, 'jour de rapport', 'jours de rapport') : '');
  }
  if (change) MEMOIRE.ecrire('vus', TB.vus);
});
