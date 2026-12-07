// Pilotage des projets : calculs et dessins.

// Les calculs du pilotage sont dans pilotage.js, partagés avec Geri (mêmes références A1, A2…).
const PC = window.PILOTAGE_CALCULS;

// Revenus (règle du porteur, 07/12/2026) : le chiffre mis en avant est le revenu gagné, versé ou pas
// encore (une commission Amazon gagnée compte dès qu'elle est gagnée) ; le versé (lignes « Encaissé »,
// « Remboursé » en négatif) est montré en petit. Les lignes de tes propres achats sont écartées.
// Calcul dans pilotage.js (PC.syntheseRevenus).
dash.calc('revenu_par_projet', {
  title: 'Revenu par projet',
  description: 'Revenu gagné de chaque projet (versé ou pas encore), au total et sur les 30 derniers jours, dont le versé, et premier euro.',
  inputs: ['projets', 'revenus'],
  fn: (projets, revenus) => {
    const R = PC.syntheseRevenus(revenus);
    return projets.map((projet) => {
      const x = R.par_projet[projet.id] || {};
      return {
        id: projet.id,
        projet: projet.projet,
        // Le chiffre mis en avant est le gagné, versé ou pas encore (règle du porteur, 07/12/2026).
        revenu_cumule: x.gagne_total || 0,
        revenu_30j: x.gagne_total_30j || 0,
        verse: x.encaisse || 0,
        gagne: x.gagne || 0,
        premier_euro: !!x.premier_euro,
        objectif_mensuel: projet.objectif_mensuel ?? null,
      };
    });
  },
});

dash.calc('kpi', {
  title: 'Indicateurs du portefeuille',
  description: 'Revenu gagné, versé ou pas encore (total, 30 derniers jours et les 30 précédents), dont le versé, projets au premier euro, décisions en attente et prises, projet le plus proche du premier euro, avancement moyen, tâches planifiées actives.',
  inputs: ['projets', 'revenus'],
  fn: (projets, revenus) => {
    const R = PC.syntheseRevenus(revenus);
    const avecRevenu = new Set(R.projets_premier_euro);
    const sansRevenu = projets
      .filter((projet) => !avecRevenu.has(projet.id) && projet.decision !== 'Arrêter' && projet.statut !== 'Arrêté')
      .sort((a, b) => Number(b.avancement) - Number(a.avancement));
    const nom = (id) => { const p = projets.find((x) => x.id === id); return p ? p.nom_court || p.projet : id; };
    return [{
      // Revenu gagné (versé ou pas encore) en avant, le versé à part (règle du porteur, 07/12/2026).
      total: R.gagne_total,
      total_30j: R.gagne_total_30j,
      total_30j_precedents: R.gagne_total_30j_prec,
      verse: R.encaisse,
      verse_30j: R.encaisse_30j,
      gagne: R.gagne,
      gagne_projets: Object.keys(R.par_projet).filter((id) => R.par_projet[id].gagne_total > 0).map(nom),
      nb_projets: projets.length,
      nb_avec_revenu: projets.filter((projet) => avecRevenu.has(projet.id)).length,
      // Décision vide (« À décider ») ou laissée « À arbitrer » dans Notion : la décision reste à prendre.
      nb_a_decider: projets.filter((projet) => !projet.decision || projet.decision === 'À décider' || projet.decision === 'À arbitrer').length,
      proche_projet: sansRevenu.length ? sansRevenu[0].projet : null,
      proche_avancement: sansRevenu.length ? Number(sansRevenu[0].avancement) : null,
      avancement_moyen: projets.length ? Math.round(projets.reduce((t, projet) => t + (Number(projet.avancement) || 0), 0) / projets.length) : 0,
      nb_decides: projets.filter((projet) => projet.decision && projet.decision !== 'À décider' && projet.decision !== 'À arbitrer').length,
      nb_automatisations: projets.reduce((t, projet) => t + (Number(projet.automatisations) || 0), 0),
    }];
  },
});

dash.calc('revenu_mensuel', {
  title: 'Revenus par mois',
  description: 'Revenu gagné mois par mois, dont le versé et le pas encore versé.',
  inputs: ['revenus'],
  fn: (revenus) => PC.syntheseRevenus(revenus).mois.map((m) => ({ mois: m.mois, montant: m.total, verse: m.encaisse, gagne: m.gagne })),
});

// ---------- Outils partagés ----------
const PP = { pole: '', tri: 'potentiel', ouverts: new Set(), deja: new Set() };
const C = { cyan: '#4de3ff', cyan2: '#9befff', ok: '#3dffb0', warn: '#ffbe4d', bad: '#ff4f6e', pause: '#8b93b8', violet: '#b48cff', text: '#dcf6ff', muted: '#84a7bd' };
const SERIES = ['#4de3ff', '#ff5fd2', '#ffbe4d', '#3dffb0', '#b48cff', '#ff8a3d', '#38f0d0', '#ff6b8b', '#7aa7ff', '#e6ff5c'];
const mouvement = () => !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const survol = () => !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
const premiereFois = (cle) => { if (PP.deja.has(cle)) return false; PP.deja.add(cle); return true; };
const frNum = d3.formatLocale({ decimal: ',', thousands: ' ', grouping: [3], currency: ['', ' €'] });
const frTemps = d3.timeFormatLocale({
  dateTime: '%A %e %B %Y à %X', date: '%d/%m/%Y', time: '%H:%M:%S', periods: ['', ''],
  days: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  shortDays: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  shortMonths: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
});
const parseJour = d3.utcParse('%Y-%m-%d');
const fmtJourLong = frTemps.utcFormat('%A %-d %B %Y');
const fmtJour = frTemps.utcFormat('%-d %b %Y');
const fmtJourCourt = frTemps.utcFormat('%-d %b');
const fmtMois = frTemps.utcFormat('%b %Y');
const euros = (v) => {
  const n = Number(v) || 0;
  return frNum.format(Number.isInteger(n) ? '$,.0f' : '$,.2f')(n);
};
const jourLisible = (s, f = fmtJour) => { const d = parseJour(String(s ?? '')); return d ? f(d) : '—'; };
// Une couleur par projet, dans l'ordre de la base Projets : la même partout (étiquettes du briefing et
// de ta liste, page « Plan et actions », trajectoires, détail d'une action). « Pilotage » est en gris.
const couleurProjet = (id) => {
  const ids = (dash.data('projets').data || []).map((p) => p.id);
  const i = ids.indexOf(id);
  return i < 0 ? C.pause : SERIES[i % SERIES.length];
};
const RECO = { 'Accélérer': C.ok, 'Maintenir': C.cyan, 'À arbitrer': C.warn, 'Mettre en pause': C.pause, 'Arrêter': C.bad };
const DYN = { 'En hausse': C.ok, 'Stable': C.cyan, 'Au ralenti': C.warn, 'Au point mort': C.bad };
const recoCouleur = (r) => RECO[r] || C.pause;
const dynCouleur = (d) => DYN[d] || C.pause;
const statut = (...ids) => {
  for (const id of ids) { const s = dash.data(id).status; if (s !== 'ok') return s; }
  return 'ok';
};
const el = (tag, cls, texte) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (texte !== undefined && texte !== null) n.textContent = String(texte);
  return n;
};
const messageEtat = (s) => el('p', 'hud-empty', s === 'loading' ? 'Chargement des données…' : s === 'error' ? 'Échec du chargement' : s === 'connect' ? '' : '—');
const largeurTexte = (node, texte) => {
  let w = 0;
  try { w = node.getComputedTextLength ? node.getComputedTextLength() : 0; } catch (e) { w = 0; }
  return w || String(texte).length * 7;
};
const marquer = (n, source, champ, ou) => {
  n.setAttribute('data-source', source);
  n.setAttribute('data-field', champ);
  if (ou) n.setAttribute('data-where', ou);
  return n;
};
const ouId = (id) => 'id=' + encodeURIComponent(id);
const lignesTexte = (v) => String(v ?? '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
// « 11,42 € versés », « 0 € versé ».
const verses = (v) => `${euros(v)} ${Math.abs(Number(v) || 0) >= 2 ? 'versés' : 'versé'}`;
// Lignes d'infobulle sur le revenu d'un projet : le gagné, puis le versé et le pas encore versé.
const lignesRevenu = (r) => [`Revenu gagné : ${euros(r ? r.revenu_cumule : 0)}`,
  `Dont ${verses(r ? r.verse : 0)}${r && r.gagne > 0 ? `, ${euros(r.gagne)} à verser` : ''}`];
const derniersRapports = (rapports) => {
  const parProjet = new Map();
  for (const r of rapports) {
    const prev = parProjet.get(r.projet_id);
    if (!prev || String(r.date) > String(prev.date)) parProjet.set(r.projet_id, r);
  }
  return parProjet;
};
const infobulle = (conteneur) => {
  const tip = el('div', 'pp-tip');
  tip.hidden = true;
  conteneur.appendChild(tip);
  return {
    montrer(event, titre, lignes) {
      tip.replaceChildren(el('b', null, titre), ...lignes.map((l) => el('span', null, l)));
      tip.hidden = false;
      const [px, py] = d3.pointer(event, conteneur);
      const w = conteneur.clientWidth;
      const tw = tip.offsetWidth || 220;
      tip.style.left = Math.max(0, Math.min(w - tw, px + 14)) + 'px';
      tip.style.top = Math.max(0, py + 16) + 'px';
    },
    cacher() { tip.hidden = true; },
  };
};
const lueur = (svg, id, ecart = 3) => {
  const f = svg.append('defs').append('filter').attr('id', id).attr('x', '-50%').attr('y', '-50%').attr('width', '200%').attr('height', '200%');
  f.append('feGaussianBlur').attr('stdDeviation', ecart).attr('result', 'b');
  const m = f.append('feMerge');
  m.append('feMergeNode').attr('in', 'b');
  m.append('feMergeNode').attr('in', 'SourceGraphic');
  return `url(#${id})`;
};
const axeStyle = (g) => { g.selectAll('path,line').style('stroke', 'rgba(77,227,255,.28)'); g.selectAll('text').attr('font-size', null).attr('font-family', null); };
const TAPES = new WeakMap();
const taper = (n, texte, cle) => {
  const prev = TAPES.get(n);
  if (prev) { clearInterval(prev); TAPES.delete(n); }
  if (!mouvement() || !premiereFois(cle)) { n.textContent = texte; return; }
  let i = 0;
  const pas = Math.max(1, Math.ceil(texte.length / 110));
  n.textContent = '';
  const id = setInterval(() => {
    i += pas;
    n.textContent = texte.slice(0, i);
    if (i >= texte.length) { clearInterval(id); TAPES.delete(n); }
  }, 18);
  TAPES.set(n, id);
};

// Bascule hologramme / vue plane (contrôle fixe : attributs seulement).
document.querySelectorAll('[data-vue]').forEach((b) => {
  b.addEventListener('click', () => {
    const vue = b.getAttribute('data-vue');
    document.querySelectorAll('[data-vue]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('[data-vue-panel]').forEach((p) => { p.hidden = p.getAttribute('data-vue-panel') !== vue; });
    dash.draw(vue === 'plan' ? 'matrice' : 'holo');
  });
});

// Sur un téléphone, la matrice s'ouvre en vue plane : l'hologramme y est trop petit pour être lu (revue d'interface, 07/12/2026).
if (window.matchMedia && window.matchMedia('(max-width: 560px)').matches) {
  document.querySelectorAll('[data-vue]').forEach((x) => x.setAttribute('aria-pressed', String(x.getAttribute('data-vue') === 'plan')));
  document.querySelectorAll('[data-vue-panel]').forEach((p) => { p.hidden = p.getAttribute('data-vue-panel') !== 'plan'; });
}

// Tri des fiches (contrôle fixe).
document.querySelectorAll('.pp-tri').forEach((sel) => {
  sel.addEventListener('change', () => { PP.tri = sel.value; dash.draw('cartes'); });
});

// ---------- Textes ----------
const texte = (nom, ids, valeur, tape) => {
  dash.draw(nom, (n) => {
    const s = statut(...ids);
    if (s === 'loading') { n.classList.add('dash-skeleton'); n.textContent = '—'; return; }
    n.classList.remove('dash-skeleton');
    if (s !== 'ok') { n.textContent = '—'; return; }
    const v = valeur(...ids.map((id) => dash.data(id).data));
    const t = v === null || v === undefined || v === '' ? '—' : String(v);
    if (tape) taper(n, t, nom); else n.textContent = t;
  });
};
const kpi0 = (k) => (Array.isArray(k) && k.length ? k[0] : {});
const synth0 = (s) => (Array.isArray(s) && s.length ? s[0] : {});

texte('date-rapport', ['syntheses'], (s) => jourLisible(synth0(s).date, fmtJourLong));
texte('lede-proche', ['kpi'], (k) => kpi0(k).proche_projet);
texte('lede-proche-av', ['kpi'], (k) => (kpi0(k).proche_avancement == null ? null : kpi0(k).proche_avancement + ' %'));
texte('lede-dec', ['kpi'], (k) => kpi0(k).nb_a_decider);
texte('k-30j', ['kpi'], (k) => euros(kpi0(k).total_30j));
texte('k-nbrev', ['kpi'], (k) => kpi0(k).nb_avec_revenu);
texte('k-nb', ['kpi'], (k) => kpi0(k).nb_projets);
texte('k-dec', ['kpi'], (k) => kpi0(k).nb_a_decider);
texte('k-decides', ['kpi'], (k) => kpi0(k).nb_decides);
texte('k-avmoy', ['kpi'], (k) => (kpi0(k).avancement_moyen == null ? null : kpi0(k).avancement_moyen + ' %'));
texte('k-auto', ['kpi'], (k) => kpi0(k).nb_automatisations);
texte('s-titre', ['syntheses'], (s) => synth0(s).titre);
texte('s-texte', ['syntheses'], (s) => synth0(s).synthese, true);

// Phrase d'accueil sur le revenu : le gagné en avant, le versé en petit (règle du porteur, 07/12/2026).
dash.draw('lede-revenu', (n) => {
  const s = statut('kpi');
  if (s !== 'ok') { n.textContent = s === 'loading' ? '' : '—'; return; }
  const k = kpi0(dash.data('kpi').data);
  const parts = Number(k.total) !== 0
    ? [document.createTextNode('Revenu gagné : '), el('b', null, euros(k.total)),
      document.createTextNode(` au total${k.gagne_projets.length ? ' (' + k.gagne_projets.join(', ') + ')' : ''}, dont ${euros(k.total_30j)} sur les 30 derniers jours. `),
      el('small', 'pl-verse', `Versé : ${euros(k.verse)}.`)]
    : [document.createTextNode('Aucun revenu gagné pour l’instant.')];
  parts.push(document.createTextNode(' '));
  n.replaceChildren(...parts);
});

// Le versé, en petit sous le revenu gagné.
dash.draw('k-verse', (n) => {
  const k = statut('kpi') === 'ok' ? kpi0(dash.data('kpi').data) : null;
  if (!k) { n.textContent = ''; return; }
  n.replaceChildren(document.createTextNode(`Dont ${verses(k.verse)}${Number(k.gagne) > 0 ? `, ${euros(k.gagne)} à verser` : ''}`));
});

dash.draw('k-30j-delta', (n) => {
  if (statut('kpi') !== 'ok') { n.textContent = '—'; return; }
  const k = kpi0(dash.data('kpi').data);
  const ecart = (Number(k.total_30j) || 0) - (Number(k.total_30j_precedents) || 0);
  n.replaceChildren();
  const v = el('b', null, ecart === 0 ? 'Stable' : (ecart > 0 ? '+' : '−') + euros(Math.abs(ecart)));
  v.style.color = ecart > 0 ? C.ok : ecart < 0 ? C.bad : C.muted;
  n.append(v, document.createTextNode(' par rapport aux 30 jours précédents'));
});

// ---------- Cœur : revenu cumulé et jauges ----------
dash.draw('reacteur', (n) => {
  const s = statut('kpi');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const k = kpi0(dash.data('kpi').data);
  const nb = Math.max(1, Number(k.nb_projets) || 0);
  n.replaceChildren();
  const S = Math.max(240, Math.min(420, n.clientWidth || 360));
  const c = S / 2;
  const svg = d3.select(n).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${S} ${S}`).style('max-width', S + 'px').style('margin', '0 auto')
    .attr('role', 'img').attr('aria-label', `Revenu cumulé ${euros(k.total)}. Projets qui rapportent ${k.nb_avec_revenu} sur ${k.nb_projets}. Avancement moyen ${k.avancement_moyen} %. Décisions prises ${k.nb_decides} sur ${k.nb_projets}.`);
  const glow = lueur(svg, 'hud-glow-core', 4);
  const grad = svg.select('defs').append('radialGradient').attr('id', 'hud-core-grad');
  grad.append('stop').attr('offset', '0%').attr('stop-color', C.cyan).attr('stop-opacity', 0.45);
  grad.append('stop').attr('offset', '55%').attr('stop-color', C.cyan).attr('stop-opacity', 0.08);
  grad.append('stop').attr('offset', '100%').attr('stop-color', C.cyan).attr('stop-opacity', 0);
  const g = svg.append('g').attr('transform', `translate(${c},${c})`);
  // Anneaux décoratifs
  g.append('g').attr('class', 'hud-spin').append('circle').attr('r', S * 0.47).style('fill', 'none').style('stroke', C.cyan).style('stroke-opacity', 0.35).attr('stroke-dasharray', '2 7');
  g.append('circle').attr('r', S * 0.44).style('fill', 'none').style('stroke', C.cyan).style('stroke-opacity', 0.14);
  const ticks = g.append('g').attr('class', 'hud-spin-rev');
  ticks.append('circle').attr('r', S * 0.425).style('fill', 'none').style('stroke', 'none');
  d3.range(72).forEach((i) => {
    const a = (i / 72) * 2 * Math.PI, r1 = S * 0.405, r2 = S * (i % 6 === 0 ? 0.43 : 0.418);
    ticks.append('line').attr('x1', Math.cos(a) * r1).attr('y1', Math.sin(a) * r1).attr('x2', Math.cos(a) * r2).attr('y2', Math.sin(a) * r2)
      .style('stroke', C.cyan).style('stroke-opacity', i % 6 === 0 ? 0.7 : 0.3);
  });
  const fast = g.append('g').attr('class', 'hud-spin-fast');
  fast.append('circle').attr('r', S * 0.385).style('fill', 'none').style('stroke', 'none');
  fast.append('path').attr('d', d3.arc()({ innerRadius: S * 0.38, outerRadius: S * 0.385, startAngle: 0, endAngle: Math.PI / 3 })).style('fill', C.cyan2).style('opacity', 0.8).attr('filter', glow);
  fast.append('path').attr('d', d3.arc()({ innerRadius: S * 0.38, outerRadius: S * 0.385, startAngle: Math.PI, endAngle: Math.PI * 1.2 })).style('fill', C.cyan2).style('opacity', 0.5);
  // Jauges de données
  const jauges = [
    { r: S * 0.345, v: (Number(k.nb_avec_revenu) || 0) / nb, col: C.ok, champ: 'nb_avec_revenu' },
    { r: S * 0.295, v: (Number(k.avancement_moyen) || 0) / 100, col: C.cyan, champ: 'avancement_moyen' },
    { r: S * 0.245, v: (Number(k.nb_decides) || 0) / nb, col: C.violet, champ: 'nb_decides' },
  ];
  const ep = S * 0.026;
  const anim = mouvement() && premiereFois('reacteur');
  for (const j of jauges) {
    g.append('circle').attr('r', j.r).style('fill', 'none').style('stroke', j.col).style('stroke-opacity', 0.12).style('stroke-width', ep);
    const arc = d3.arc().innerRadius(j.r - ep / 2).outerRadius(j.r + ep / 2).cornerRadius(ep / 2).startAngle(0);
    const p = g.append('path').style('fill', j.col).attr('filter', glow);
    marquer(p.node(), 'kpi', j.champ, null);
    p.node().setAttribute('data-row', '0');
    const fin = Math.max(0.0001, Math.min(1, j.v)) * 2 * Math.PI;
    if (anim) {
      p.attr('d', arc({ endAngle: 0.0001 })).transition().delay(200).duration(1500).ease(d3.easeCubicOut)
        .attrTween('d', () => (t) => arc({ endAngle: 0.0001 + (fin - 0.0001) * t }));
    } else {
      p.attr('d', arc({ endAngle: fin }));
    }
    if (j.v <= 0) g.append('circle').attr('cx', 0).attr('cy', -j.r).attr('r', ep / 2).style('fill', j.col).attr('class', 'hud-glowdot');
  }
  // Noyau
  g.append('circle').attr('class', 'hud-breathe').attr('r', S * 0.2).style('fill', 'url(#hud-core-grad)');
  g.append('circle').attr('r', S * 0.19).style('fill', 'rgba(3,14,26,.7)').style('stroke', C.cyan).style('stroke-opacity', 0.5);
  g.append('text').attr('y', -S * 0.06).attr('text-anchor', 'middle').style('fill', C.muted).style('font-size', Math.round(S * 0.028) + 'px').style('letter-spacing', '.2em').text('REVENU CUMULÉ');
  const val = g.append('text').attr('y', S * 0.03).attr('text-anchor', 'middle').style('fill', '#ffffff').style('font-size', Math.round(S * 0.085) + 'px')
    .attr('filter', glow).text(euros(k.total));
  marquer(val.node(), 'kpi', 'total', null);
  val.node().setAttribute('data-row', '0');
  const sous = g.append('text').attr('y', S * 0.085).attr('text-anchor', 'middle').style('fill', C.cyan).style('font-size', Math.round(S * 0.03) + 'px').style('letter-spacing', '.08em');
  sous.text((Number(k.nb_avec_revenu) || 0) > 0 ? `${k.nb_avec_revenu} PROJET(S) EN REVENU` : 'EN ATTENTE DU 1ER EURO');
});

// ---------- Hologramme 3D ----------
dash.draw('holo', {
  mount(n) {
    const wrap = el('div', 'hud-holo-wrap');
    const cv = document.createElement('canvas');
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Hologramme : chaque projet est une colonne. Position au sol selon l\'avancement vers le revenu régulier et l\'effort restant, hauteur selon le potentiel à 12 mois, couleur selon la recommandation.');
    wrap.appendChild(cv);
    const msg = el('div', 'hud-holo-msg');
    msg.hidden = true;
    n.append(wrap, msg);
    const st = { n, cv, msg, ctx: cv.getContext ? cv.getContext('2d') : null, tip: infobulle(n), angle: -0.55, pitch: 0.55,
      drag: null, hover: null, pts: [], projets: [], revenus: new Map(), w: 0, h: 0, dpr: 1, raf: 0, t0: 0, visible: true, anim: mouvement() };
    const touche = (e) => {
      if (!st.pts.length) return null;
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, dmin = 26;
      for (const p of st.pts) { const d = Math.hypot(p.sx - x, p.sy - y); if (d < dmin) { dmin = d; best = p; } }
      return best;
    };
    cv.addEventListener('pointerdown', (e) => { st.drag = { x: e.clientX, y: e.clientY, a: st.angle, p: st.pitch }; if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (st.drag) {
        st.angle = st.drag.a + (e.clientX - st.drag.x) * 0.008;
        if (e.pointerType === 'mouse') st.pitch = Math.max(0.2, Math.min(1.15, st.drag.p + (e.clientY - st.drag.y) * 0.004));
        st.tip.cacher();
        if (!st.anim) rendreHolo(st, performance.now());
        return;
      }
      const p = touche(e);
      st.hover = p ? p.p.id : null;
      if (p) {
        const r = st.revenus.get(p.p.id);
        st.tip.montrer(e, p.p.projet, [
          `Recommandation : ${p.p.recommandation || '—'}`,
          `Ta décision : ${p.p.decision || '—'}`,
          `Avancement ${p.p.avancement} % · potentiel ${p.p.potentiel}/5 · effort ${p.p.effort}/5`,
          ...lignesRevenu(r),
        ]);
      } else st.tip.cacher();
      if (!st.anim) rendreHolo(st, performance.now());
    });
    const fin = () => { st.drag = null; };
    cv.addEventListener('pointerup', fin);
    cv.addEventListener('pointercancel', fin);
    cv.addEventListener('pointerleave', () => { st.hover = null; st.tip.cacher(); if (!st.anim) rendreHolo(st, performance.now()); });
    if (window.IntersectionObserver) {
      st.io = new IntersectionObserver((es) => { st.visible = es.some((x) => x.isIntersecting); });
      st.io.observe(cv);
    }
    if (st.ctx && st.anim) {
      const boucle = (t) => {
        if (!st.t0) st.t0 = t;
        if (st.visible && st.w) { if (!st.drag) st.angle += 0.0022; rendreHolo(st, t); }
        st.raf = requestAnimationFrame(boucle);
      };
      st.raf = requestAnimationFrame(boucle);
    }
    return st;
  },
  update(n, st) {
    const s = statut('projets', 'revenu_par_projet');
    st.projets = s === 'ok' ? dash.data('projets').data : [];
    st.revenus = s === 'ok' ? new Map((dash.data('revenu_par_projet').data || []).map((r) => [r.id, r])) : new Map();
    if (!st.ctx) { st.msg.hidden = false; st.msg.textContent = 'Affichage 3D indisponible sur cet appareil : passe en vue plane.'; return; }
    st.msg.hidden = s === 'ok';
    st.msg.textContent = s === 'loading' ? 'Chargement des données…' : s === 'error' ? 'Échec du chargement' : '';
    const w = n.clientWidth || 0;
    if (!w) return;
    const h = Math.round(Math.max(320, Math.min(500, w * 0.58)));
    st.dpr = Math.min(2, window.devicePixelRatio || 1);
    st.w = w; st.h = h;
    st.cv.width = Math.round(w * st.dpr); st.cv.height = Math.round(h * st.dpr);
    st.cv.style.height = h + 'px';
    rendreHolo(st, performance.now());
  },
  unmount(n, st) {
    if (st.raf) cancelAnimationFrame(st.raf);
    if (st.io) st.io.disconnect();
  },
});

function rendreHolo(st, t) {
  const { ctx, w, h, dpr } = st;
  if (!ctx || !w) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.6, f = Math.min(w * 1.05, h * 1.7);
  const ca = Math.cos(st.angle), sa = Math.sin(st.angle), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
  const proj = (x, y, z) => {
    const X = x * ca - z * sa, Z = x * sa + z * ca;
    const Y2 = y * cp + Z * sp, Z2 = Z * cp - y * sp;
    const s = f / (3.4 + Z2);
    return { x: cx + X * s, y: cy - Y2 * s, s, d: Z2 };
  };
  const ligne = (a, b, couleur, largeur = 1) => { ctx.strokeStyle = couleur; ctx.lineWidth = largeur; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  const sol = (r, x0 = 0, z0 = 0) => { ctx.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; const p = proj(x0 + Math.cos(a) * r, 0, z0 + Math.sin(a) * r); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); } };
  // Grille au sol
  for (let i = 0; i <= 8; i++) {
    const v = -1 + i * 0.25, fort = i % 4 === 0;
    ligne(proj(v, 0, -1), proj(v, 0, 1), `rgba(77,227,255,${fort ? 0.32 : 0.13})`);
    ligne(proj(-1, 0, v), proj(1, 0, v), `rgba(77,227,255,${fort ? 0.32 : 0.13})`);
  }
  // Onde au sol
  if (st.anim) {
    const k = ((t - st.t0) % 4200) / 4200;
    sol(0.15 + k * 1.3);
    ctx.strokeStyle = `rgba(77,227,255,${0.35 * (1 - k)})`; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // Graduations et axes
  ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = 'rgba(132,167,189,.95)';
  ctx.textAlign = 'center';
  [0, 50, 100].forEach((v) => { const p = proj(-1 + v / 50, 0, -1.13); ctx.fillText(v + ' %', p.x, p.y); });
  const ax = proj(0, 0, -1.3); ctx.fillStyle = C.cyan; ctx.fillText('Avancement →', ax.x, ax.y);
  const az = proj(-1.28, 0, 0); ctx.fillText('Effort ↗', az.x, az.y);
  // Colonnes
  const entree = st.anim ? Math.min(1, Math.max(0, (t - st.t0 - 150) / 1300)) : 1;
  const hauteur = 1 - Math.pow(1 - entree, 3);
  const vus = new Map();
  const items = st.projets.map((p) => {
    const cle = `${p.avancement}|${p.effort}`;
    const k = vus.get(cle) || 0; vus.set(cle, k + 1);
    const x = -1 + (Math.max(0, Math.min(100, Number(p.avancement) || 0)) / 50) + k * 0.07;
    const z = -1 + ((Math.max(1, Math.min(5, Number(p.effort) || 1)) - 1) / 2) + k * 0.07;
    const y = (0.12 + ((Math.max(1, Math.min(5, Number(p.potentiel) || 1)) - 1) / 4) * 0.95) * hauteur;
    const base = proj(x, 0, z), haut = proj(x, y, z);
    return { p, x, z, y, base, haut, d: base.d };
  }).sort((a, b) => b.d - a.d);
  st.pts = [];
  // Étiquettes : à droite du sommet, sinon à gauche, sinon décalées vers le bas, pour ne jamais se chevaucher (07/12/2026).
  const places = [];
  const chevauche = (b) => places.some((q) => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y);
  const placer = (it, r) => {
    ctx.font = '500 12px ui-sans-serif, system-ui, sans-serif';
    const w1 = ctx.measureText(it.p.nom_court || it.p.projet).width;
    ctx.font = '10px ui-monospace, Menlo, Consolas, monospace';
    const w = Math.max(w1, ctx.measureText(`${it.p.avancement}% · P${it.p.potentiel} · E${it.p.effort}`).width) + 4;
    const h = 28;
    for (let k = 0; k < 6; k++) {
      for (const cote of [1, -1]) {
        const x = cote > 0 ? it.haut.x + r + 6 : it.haut.x - r - 6 - w;
        const b = { x, y: it.haut.y - 14 + k * 15, w, h, cote };
        if (!chevauche(b)) { places.push(b); return b; }
      }
    }
    const b = { x: it.haut.x + r + 6, y: it.haut.y - 14, w, h, cote: 1 };
    places.push(b);
    return b;
  };
  // Les sommets des colonnes sont des obstacles : une étiquette ne passe pas sur la sphère d'un autre projet.
  for (const it of items) { const r = Math.max(4, it.haut.s * 0.05) + 2; places.push({ x: it.haut.x - r, y: it.haut.y - r, w: 2 * r, h: 2 * r }); }
  for (const it of [...items].sort((a, b) => a.haut.y - b.haut.y)) it.etiq = placer(it, Math.max(4, it.haut.s * 0.05));
  for (const it of items) {
    const col = recoCouleur(it.p.recommandation);
    const actif = st.hover === it.p.id;
    // anneau au sol
    sol(0.07, it.x, it.z);
    ctx.strokeStyle = col; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
    // ombre projetée au sol (ligne vers l'axe)
    ligne(it.base, proj(it.x, 0, -1), 'rgba(77,227,255,.08)');
    // colonne
    const gr = ctx.createLinearGradient(it.base.x, it.base.y, it.haut.x, it.haut.y);
    gr.addColorStop(0, col + '10'); gr.addColorStop(1, col + 'ee');
    ctx.save();
    ctx.shadowColor = col; ctx.shadowBlur = actif ? 26 : 14;
    ctx.strokeStyle = gr; ctx.lineWidth = Math.max(2.5, it.base.s * (actif ? 0.05 : 0.034)); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(it.base.x, it.base.y); ctx.lineTo(it.haut.x, it.haut.y); ctx.stroke();
    // sphère au sommet
    const r = Math.max(4, it.haut.s * (actif ? 0.07 : 0.05));
    const rg = ctx.createRadialGradient(it.haut.x - r * 0.3, it.haut.y - r * 0.3, r * 0.1, it.haut.x, it.haut.y, r);
    rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, col); rg.addColorStop(1, col + '22');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(it.haut.x, it.haut.y, r, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
    // étiquette, à la place que placer() lui a trouvée ; un trait la relie au sommet quand elle en est écartée
    const e = it.etiq;
    const ex = e.cote > 0 ? e.x : e.x + e.w;
    if (Math.abs(e.y + 14 - it.haut.y) > 2) ligne({ x: it.haut.x, y: it.haut.y }, { x: ex - e.cote * 2, y: e.y + 8 }, 'rgba(220,246,255,.25)');
    ctx.textAlign = e.cote > 0 ? 'left' : 'right';
    ctx.font = `${actif ? 600 : 500} 12px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = actif ? '#ffffff' : 'rgba(220,246,255,.92)';
    ctx.fillText(it.p.nom_court || it.p.projet, ex, e.y + 12);
    ctx.font = '10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = col;
    ctx.fillText(`${it.p.avancement}% · P${it.p.potentiel} · E${it.p.effort}`, ex, e.y + 25);
    st.pts.push({ p: it.p, sx: it.haut.x, sy: it.haut.y });
  }
}

// ---------- Vue plane ----------
dash.draw('matrice', (n) => {
  const s = statut('projets', 'revenu_par_projet');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const projets = dash.data('projets').data;
  const revenus = new Map((dash.data('revenu_par_projet').data || []).map((r) => [r.id, r]));
  n.replaceChildren();
  const W = Math.max(280, n.clientWidth || 600);
  const H = Math.round(Math.max(300, Math.min(440, W * 0.62)));
  const m = { top: 14, right: 18, bottom: 46, left: 46 };
  const x = d3.scaleLinear([0, 100], [m.left, W - m.right]);
  const y = d3.scaleLinear([0.5, 5.5], [H - m.bottom, m.top]);
  const svg = d3.select(n).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Matrice d\'arbitrage : potentiel de revenu à 12 mois selon l\'avancement vers le revenu régulier, un point par projet');
  const glow = lueur(svg, 'hud-glow-plan', 3);
  const xm = x(50), ym = y(3);
  svg.append('g').selectAll('line').data([[xm, m.top, xm, H - m.bottom], [m.left, ym, W - m.right, ym]]).join('line')
    .attr('x1', (d) => d[0]).attr('y1', (d) => d[1]).attr('x2', (d) => d[2]).attr('y2', (d) => d[3])
    .style('stroke', 'rgba(77,227,255,.35)').attr('stroke-dasharray', '4 4');
  const quads = [
    { t: 'Pousser', x: W - m.right - 6, y: m.top + 14, a: 'end' },
    { t: 'Investir ou trancher', x: m.left + 6, y: m.top + 14, a: 'start' },
    { t: 'Entretenir', x: W - m.right - 6, y: H - m.bottom - 8, a: 'end' },
    { t: 'Mettre de côté', x: m.left + 6, y: H - m.bottom - 8, a: 'start' },
  ];
  svg.append('g').selectAll('text').data(quads).join('text').attr('class', 'pp-quad')
    .attr('x', (d) => d.x).attr('y', (d) => d.y).attr('text-anchor', (d) => d.a).text((d) => d.t);
  const ax = svg.append('g').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).tickValues([0, 25, 50, 75, 100]).tickFormat((d) => d + ' %').tickSizeOuter(0));
  const ay = svg.append('g').attr('transform', `translate(${m.left},0)`)
    .call(d3.axisLeft(y).tickValues([1, 2, 3, 4, 5]).tickFormat(d3.format('d')).tickSizeOuter(0));
  [ax, ay].forEach(axeStyle);
  svg.append('text').attr('x', (m.left + W - m.right) / 2).attr('y', H - 8).attr('text-anchor', 'middle').text(W < 420 ? 'Avancement (revenu régulier)' : 'Avancement vers le revenu régulier');
  svg.append('text').attr('transform', `translate(12,${(m.top + H - m.bottom) / 2}) rotate(-90)`).attr('text-anchor', 'middle').text('Potentiel à 12 mois (1 à 5)');
  const vus = new Map();
  const pts = projets.map((p) => {
    const cle = `${p.avancement}|${p.potentiel}`;
    const k = vus.get(cle) || 0; vus.set(cle, k + 1);
    return { p, cx: x(Number(p.avancement) || 0) + k * 9, cy: y(Number(p.potentiel) || 1) - k * 9 };
  });
  const tip = infobulle(n);
  const g = svg.append('g');
  const points = g.selectAll('circle').data(pts).join('circle')
    .attr('cx', (d) => d.cx).attr('cy', (d) => d.cy).attr('r', 7)
    .style('fill', (d) => recoCouleur(d.p.recommandation)).attr('filter', glow).style('cursor', 'pointer');
  points.each(function (d) { marquer(this, 'projets', 'avancement', ouId(d.p.id)); });
  const boites = pts.map((d) => ({ x0: d.cx - 8, x1: d.cx + 8, y0: d.cy - 8, y1: d.cy + 8 }));
  const chevauche = (b) => boites.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  for (const d of pts) {
    const t = g.append('text').attr('class', 'pp-lbl').text(d.p.nom_court || d.p.projet);
    const w = largeurTexte(t.node(), d.p.nom_court || d.p.projet);
    const essais = [[11, 4], [-11 - w, 4], [-w / 2, -12], [-w / 2, 20], [11, 18], [11, -10]];
    let choix = essais[0];
    for (const e of essais) {
      const bx = d.cx + e[0];
      if (bx + w > W - 2 || bx < 2) continue;
      const b = { x0: bx, x1: bx + w, y0: d.cy + e[1] - 11, y1: d.cy + e[1] + 3 };
      if (!chevauche(b)) { choix = e; break; }
    }
    const bx = Math.max(2, Math.min(W - w - 2, d.cx + choix[0]));
    t.attr('x', bx).attr('y', d.cy + choix[1]);
    boites.push({ x0: bx, x1: bx + w, y0: d.cy + choix[1] - 11, y1: d.cy + choix[1] + 3 });
  }
  points.on('pointerenter pointermove', (event, d) => {
    const r = revenus.get(d.p.id);
    tip.montrer(event, d.p.projet, [
      `Recommandation : ${d.p.recommandation || '—'}`,
      `Ta décision : ${d.p.decision || '—'}`,
      `Avancement ${d.p.avancement} % · potentiel ${d.p.potentiel}/5 · effort ${d.p.effort}/5`,
      ...lignesRevenu(r),
    ]);
  }).on('pointerleave', () => tip.cacher());
});

// ---------- Flux de revenus ----------
// Par projet : la barre entière est le revenu gagné ; le versé en trait plein (remboursements
// déduits), le pas encore versé hachuré à sa suite, l'objectif mensuel en trait orange.
// Les projets sans aucune ligne tiennent sur une phrase.
dash.draw('rev-projets', (n) => {
  const s = statut('projets', 'revenu_par_projet');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const projets = new Map(dash.data('projets').data.map((p) => [p.id, p]));
  const tous = dash.data('revenu_par_projet').data || [];
  const avec = tous.filter((r) => r.revenu_cumule !== 0 || r.gagne > 0 || Number(r.objectif_mensuel) > 0)
    .sort((a, b) => (b.revenu_cumule - a.revenu_cumule) || (b.verse - a.verse) || ((projets.get(b.id)?.potentiel || 0) - (projets.get(a.id)?.potentiel || 0)));
  const sans = tous.filter((r) => !avec.includes(r));
  const max = Math.max(1, ...avec.map((r) => Math.max(0, r.verse) + Math.max(0, r.gagne)), ...avec.map((r) => Number(r.objectif_mensuel) || 0));
  const parts = [];
  const tip = infobulle(n);
  if (avec.length) {
    const box = el('div', 'hud-rows');
    avec.forEach((r, i) => {
      const p = projets.get(r.id) || {};
      const ligne = el('div', 'hud-rowbar');
      const piste = el('div', 'hud-track pl-rev-piste');
      const enc = Math.max(0, r.verse);
      const barre = el('i');
      barre.style.width = (100 * enc / max) + '%';
      piste.appendChild(barre);
      if (r.gagne > 0) {
        const g = el('i', 'pl-gagne');
        g.style.left = (100 * enc / max) + '%';
        g.style.width = (100 * r.gagne / max) + '%';
        piste.appendChild(g);
      }
      piste.style.setProperty('--d', (i * 0.3).toFixed(1) + 's');
      if (Number(r.objectif_mensuel) > 0) {
        const obj = el('em');
        obj.style.left = (100 * Number(r.objectif_mensuel) / max) + '%';
        piste.appendChild(obj);
      }
      const val = el('span', 'hud-num pl-rev-val');
      val.append(marquer(el('b', null, euros(r.revenu_cumule)), 'revenu_par_projet', 'revenu_cumule', ouId(r.id)));
      val.append(el('small', 'pl-verse', 'dont ' + verses(r.verse)));
      const nom = el('span', 'pl-rev-nom');
      const pastille = el('i', 'pa-pastille'); pastille.style.background = couleurProjet(r.id);
      nom.append(pastille, document.createTextNode(p.nom_court || r.projet));
      ligne.append(nom, piste, val);
      ligne.addEventListener('pointermove', (event) => tip.montrer(event, r.projet, [
        ...lignesRevenu(r),
        `Gagné sur 30 jours : ${euros(r.revenu_30j)}`,
        `Objectif mensuel : ${Number(r.objectif_mensuel) > 0 ? euros(r.objectif_mensuel) : 'non fixé'}`,
        r.premier_euro ? 'Premier euro : oui' : 'Premier euro : pas encore',
      ]));
      ligne.addEventListener('pointerleave', () => tip.cacher());
      box.appendChild(ligne);
    });
    parts.push(box);
    const leg = el('div', 'hud-legend pl-rev-legende');
    const cle = (cls, t) => { const sp = el('span'); sp.append(el('i', cls), document.createTextNode(t)); return sp; };
    if (avec.some((r) => r.verse > 0)) leg.append(cle('pl-cle-enc', 'Gagné et versé'));
    if (avec.some((r) => r.gagne > 0)) leg.append(cle('pl-cle-gagne', 'Gagné, pas encore versé'));
    if (avec.some((r) => Number(r.objectif_mensuel) > 0)) leg.append(cle('pl-cle-obj', 'Objectif mensuel'));
    parts.push(leg);
  } else {
    const flat = el('div', 'hud-flat');
    flat.append(el('i'), el('span', null, 'En attente du premier euro'));
    parts.push(flat);
  }
  if (sans.length) parts.push(el('p', 'hud-note pl-rev-sans', `Sans revenu ni gain enregistré : ${sans.map((r) => projets.get(r.id)?.nom_court || r.projet).join(', ')}.`));
  n.replaceChildren(...parts);
});

// Par mois : la barre entière est le revenu gagné ; le versé en plein, le pas encore versé hachuré au-dessus.
dash.draw('rev-mois', (n) => {
  const s = statut('revenu_mensuel');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const mois = (dash.data('revenu_mensuel').data || []).filter((d) => d.montant !== 0 || d.verse !== 0 || d.gagne !== 0);
  if (!mois.length) {
    const vide = el('div', 'hud-flat');
    vide.append(el('i'), el('span', null, 'En attente du premier euro gagné'));
    n.replaceChildren(vide);
    return;
  }
  n.replaceChildren();
  const W = Math.max(280, n.clientWidth || 600), H = 230;
  const m = { top: 12, right: 12, bottom: 28, left: 62 };
  const x = d3.scaleBand(mois.map((d) => d.mois), [m.left, W - m.right]).padding(0.3);
  const haut = (d) => Math.max(0, d.verse) + Math.max(0, d.gagne);
  const y = d3.scaleLinear([Math.min(0, d3.min(mois, (d) => d.verse)), d3.max(mois, haut) || 1], [H - m.bottom, m.top]).nice();
  const svg = d3.select(n).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Revenus par mois, en euros : ' + mois.map((d) => `${fmtMois(parseJour(d.mois + '-01'))}, ${euros(d.montant)} gagnés dont ${verses(d.verse)}`).join(' ; '));
  // Le revenu porte l'accent cyan : versé en plein, à verser hachuré (revue d'interface, 07/12/2026).
  const defs = svg.append('defs');
  const hach = defs.append('pattern').attr('id', 'pl-hachures').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)');
  hach.append('rect').attr('width', 6).attr('height', 6).style('fill', 'rgba(77,227,255,.1)');
  hach.append('rect').attr('width', 2.5).attr('height', 6).style('fill', C.cyan);
  svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => euros(v)).tickSize(-(W - m.left - m.right)))
    .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'rgba(77,227,255,.1)'); g.selectAll('text').attr('font-size', null).attr('font-family', null); });
  const pas = Math.ceil(mois.length / Math.max(1, Math.floor((W - m.left) / 70)));
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).tickValues(mois.map((d) => d.mois).filter((_, i) => i % pas === 0)).tickFormat((v) => fmtMois(parseJour(v + '-01'))).tickSizeOuter(0))
    .call(axeStyle);
  // Des barres de 64 px au plus, centrées sur leur mois (deux mois ne font pas deux murs).
  const bw = Math.min(x.bandwidth(), 64), bx = (d) => x(d.mois) + (x.bandwidth() - bw) / 2;
  const tip = infobulle(n);
  const anim = mouvement() && premiereFois('rev-mois');
  const montrer = (event, d) => tip.montrer(event, fmtMois(parseJour(d.mois + '-01')), [`Gagné : ${euros(d.montant)}`, `Dont ${verses(d.verse)}${d.gagne > 0 ? `, ${euros(d.gagne)} à verser` : ''}`]);
  const g = svg.append('g');
  const bars = g.selectAll('rect.pl-enc').data(mois).join('rect').attr('class', 'pl-enc')
    .attr('x', bx).attr('width', bw).attr('rx', 3)
    .style('fill', C.cyan)
    .each(function (d) { marquer(this, 'revenu_mensuel', 'montant', 'mois=' + encodeURIComponent(d.mois)); });
  const gagnes = g.selectAll('rect.pl-gag').data(mois.filter((d) => d.gagne > 0)).join('rect').attr('class', 'pl-gag')
    .attr('x', bx).attr('width', bw).attr('rx', 3)
    .style('fill', 'url(#pl-hachures)').style('stroke', C.cyan).style('stroke-width', 1)
    .each(function (d) { marquer(this, 'revenu_mensuel', 'montant', 'mois=' + encodeURIComponent(d.mois)); })
    .attr('y', (d) => y(Math.max(0, d.verse) + d.gagne)).attr('height', (d) => Math.abs(y(Math.max(0, d.verse)) - y(Math.max(0, d.verse) + d.gagne)));
  [bars, gagnes].forEach((b) => b.on('pointerenter pointermove', montrer).on('pointerleave', () => tip.cacher()));
  if (anim) {
    bars.attr('y', y(0)).attr('height', 0).transition().duration(900).delay((d, i) => i * 80).ease(d3.easeCubicOut)
      .attr('y', (d) => y(Math.max(0, d.verse))).attr('height', (d) => Math.abs(y(0) - y(d.verse)));
    gagnes.style('opacity', 0).transition().delay(700).duration(500).style('opacity', 1);
  } else {
    bars.attr('y', (d) => y(Math.max(0, d.verse))).attr('height', (d) => Math.abs(y(0) - y(d.verse)));
  }
});

// ---------- Filtre par pôle ----------
dash.draw('filtre-pole', (sel) => {
  const d = dash.data('projets');
  const poles = d.status === 'ok' ? [...new Set(d.data.map((p) => p.pole).filter(Boolean))].sort() : [];
  sel.replaceChildren(new Option('Tous', ''), ...poles.map((p) => new Option(p, p)));
  sel.value = poles.includes(PP.pole) ? PP.pole : '';
  sel.onchange = () => { PP.pole = sel.value; dash.draw('cartes'); };
});

// ---------- Fiches projets ----------
dash.draw('cartes', (n) => {
  const s = statut('projets', 'rapports', 'revenu_par_projet');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const revenus = new Map((dash.data('revenu_par_projet').data || []).map((r) => [r.id, r]));
  const derniers = derniersRapports(dash.data('rapports').data || []);
  let projets = dash.data('projets').data.filter((p) => !PP.pole || p.pole === PP.pole);
  const cle = {
    potentiel: (p) => [Number(p.potentiel) || 0, Number(p.avancement) || 0],
    avancement: (p) => [Number(p.avancement) || 0, Number(p.potentiel) || 0],
    revenu: (p) => [Number(revenus.get(p.id)?.revenu_cumule) || 0, Number(p.avancement) || 0],
    activite: (p) => [String(p.derniere_activite || ''), Number(p.potentiel) || 0],
  }[PP.tri] || ((p) => [0, 0]);
  projets = [...projets].sort((a, b) => {
    const ka = cle(a), kb = cle(b);
    return ka[0] < kb[0] ? 1 : ka[0] > kb[0] ? -1 : ka[1] < kb[1] ? 1 : ka[1] > kb[1] ? -1 : 0;
  });
  const anim = mouvement() && premiereFois('cartes');
  const incliner = mouvement() && survol();
  const cartes = projets.map((p, idx) => {
    const ou = ouId(p.id);
    const col = recoCouleur(p.recommandation);
    const c = el('article', 'hud-card' + (anim ? ' hud-in' : ''));
    c.id = 'projet-' + p.id;
    c.style.setProperty('--c', col);
    if (anim) c.style.animationDelay = (idx * 0.07) + 's';
    if (incliner) {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
        c.style.transform = `rotateX(${(-dy * 7).toFixed(2)}deg) rotateY(${(dx * 9).toFixed(2)}deg) translateZ(6px)`;
        c.style.setProperty('--mx', ((dx + 0.5) * 100).toFixed(1) + '%');
        c.style.setProperty('--my', ((dy + 0.5) * 100).toFixed(1) + '%');
      });
      c.addEventListener('pointerleave', () => { c.style.transform = ''; c.style.removeProperty('--mx'); c.style.removeProperty('--my'); });
    }
    const top = el('div', 'hud-card-top');
    top.append(marquer(el('h3', null, p.projet), 'projets', 'projet', ou), marquer(el('span', 'hud-tag', p.pole), 'projets', 'pole', ou));
    const chips = el('div', 'hud-chips');
    const reco = el('span', 'hud-chip hud-chip-reco');
    reco.append(el('i'), marquer(el('span', null, p.recommandation || '—'), 'projets', 'recommandation', ou));
    reco.firstChild.style.background = col;
    // Un seul voyant par fiche, celui de la recommandation ; la dynamique est écrite (revue d'interface, 07/12/2026).
    const dyn = el('span', 'hud-chip hud-chip-dyn');
    dyn.append(marquer(el('span', null, p.dynamique || '—'), 'projets', 'dynamique', ou));
    chips.append(reco, marquer(el('span', 'hud-chip', p.etape || '—'), 'projets', 'etape', ou), dyn);
    const prog = el('div', 'hud-prog');
    const segs = el('div', 'hud-segs');
    const allumes = Math.round(Math.max(0, Math.min(100, Number(p.avancement) || 0)) / 5);
    for (let i = 0; i < 20; i++) {
      const sg = el('i', i < allumes ? 'on' : null);
      if (anim && i < allumes) sg.style.animationDelay = (0.3 + idx * 0.07 + i * 0.03) + 's';
      segs.appendChild(sg);
    }
    const pct = el('span', 'hud-pct');
    pct.append(marquer(el('span', null, p.avancement), 'projets', 'avancement', ou), document.createTextNode(' %'));
    prog.append(segs, pct);
    const trac = blocTraction(p, col);
    const siennes = statut('liste') === 'ok' ? dash.data('liste').data.filter((a) => a.projet_id === p.id && a.qui === 'Toi') : [];
    if (siennes.length) {
      const enRetard = siennes.filter((a) => a.retard > 0).length;
      const ch = el('a', 'hud-chip pl-chip-liste' + (enRetard ? ' pl-chip-retard' : ''), `${siennes.length} action${siennes.length > 1 ? 's' : ''} pour toi${enRetard ? ` · ${enRetard} en retard` : ''}`);
      ch.href = '#ma-liste';
      // Ouvre « Ta liste » filtrée sur ce projet (tableau.js).
      ch.addEventListener('click', (e) => { if (typeof montrerListeProjet === 'function') { e.preventDefault(); montrerListeProjet(p.id); } });
      chips.appendChild(ch);
    }
    const kv = el('dl', 'hud-kv');
    const ligne = (label, valeur, cible = kv) => { cible.append(el('dt', null, label)); const d = el('dd'); d.append(valeur); cible.append(d); };
    ligne('Décision', marquer(el('span', null, p.decision || '—'), 'projets', 'decision', ou));
    const rv = revenus.get(p.id) || {};
    const revenu = el('span');
    revenu.append(marquer(el('span', 'hud-num', euros(rv.revenu_cumule)), 'revenu_par_projet', 'revenu_cumule', ou));
    if (Number(rv.revenu_cumule)) revenu.append(document.createTextNode(Math.abs(rv.revenu_cumule) >= 2 ? ' gagnés' : ' gagné'), el('small', 'pl-verse', ` · dont ${verses(rv.verse)}`));
    ligne('Revenu', revenu);
    const pot = el('span');
    pot.append(marquer(el('span', null, p.potentiel), 'projets', 'potentiel', ou), document.createTextNode('/5'));
    ligne('Potentiel', pot);
    const eff = el('span');
    eff.append(marquer(el('span', null, p.effort), 'projets', 'effort', ou), document.createTextNode('/5'));
    ligne('Effort', eff);
    ligne('Suite', marquer(el('span', null, p.prochaine_etape || '—'), 'projets', 'prochaine_etape', ou));
    if (p.blocages) ligne('Blocage', marquer(el('span', 'hud-blk', p.blocages), 'projets', 'blocages', ou));
    ligne('Activité', marquer(el('span', null, jourLisible(p.derniere_activite)), 'projets', 'derniere_activite', ou));
    const det = el('details');
    det.open = PP.ouverts.has(p.id);
    det.addEventListener('toggle', () => { if (det.open) PP.ouverts.add(p.id); else PP.ouverts.delete(p.id); });
    det.appendChild(el('summary', null, 'Détails'));
    const kv2 = el('dl', 'hud-kv');
    ligne('En bref', marquer(el('span', null, p.resume || '—'), 'projets', 'resume', ou), kv2);
    ligne('Revenu prévu', marquer(el('span', null, p.modele_revenu || '—'), 'projets', 'modele_revenu', ou), kv2);
    const r = derniers.get(p.id);
    if (r) {
      ligne('Rapport', document.createTextNode(jourLisible(r.date)), kv2);
      ligne('Récemment', el('span', null, r.fait || '—'), kv2);
    }
    if (p.echeance) ligne('Échéance', marquer(el('span', null, jourLisible(p.echeance)), 'projets', 'echeance', ou), kv2);
    ligne('Tâches', marquer(el('span', null, p.automatisations ?? 0), 'projets', 'automatisations', ou), kv2);
    ligne('Objectif', el('span', null, typeof p.objectif_mensuel === 'number' ? euros(p.objectif_mensuel) + ' par mois' : 'pas encore fixé'), kv2);
    ligne('Critère d’arrêt', el('span', p.critere_arret ? null : 'hud-blk', p.critere_arret ? p.critere_arret + (p.date_critere ? ' (vérifié le ' + jourLisible(p.date_critere) + ')' : '') : 'pas encore fixé'), kv2);
    if (typeof p.couts_mensuels === 'number') ligne('Coûts', el('span', null, euros(p.couts_mensuels) + ' par mois · net 30 j : ' + euros((Number(revenus.get(p.id)?.revenu_30j) || 0) - p.couts_mensuels)), kv2);
    if (typeof p.capital === 'number') ligne('Capital en jeu', el('span', 'hud-num', euros(p.capital)), kv2);
    const journal = statut('decisions') === 'ok' ? (dash.data('decisions').data || []).filter((d) => d.projet_id === p.id).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] : null;
    if (journal) ligne('Décidé', el('span', null, `${journal.choix || '—'} le ${jourLisible(journal.date, fmtJourCourt)}${journal.raison ? ' : ' + journal.raison : ''}${journal.revue ? ' · à revoir le ' + jourLisible(journal.revue, fmtJourCourt) : ''}`), kv2);
    if (/^https:\/\//.test(String(p.lien || ''))) {
      const a = el('a', null, p.lien_libelle || p.lien);
      a.href = p.lien; a.target = '_blank'; a.rel = 'noopener noreferrer';
      ligne('Lien', a, kv2);
    }
    det.appendChild(kv2);
    c.append(top, chips, prog);
    if (trac) c.append(trac);
    c.append(kv, det);
    return c;
  });
  n.replaceChildren(...(cartes.length ? cartes : [el('p', 'hud-empty', 'Aucun projet dans ce pôle.')]));
});

// ---------- Trajectoires ----------
dash.draw('evolution', (n) => {
  const s = statut('rapports', 'projets');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const noms = new Map(dash.data('projets').data.map((p) => [p.id, p.nom_court || p.projet]));
  const rapports = (dash.data('rapports').data || [])
    .map((r) => ({ ...r, d: parseJour(String(r.date)), v: Number(r.avancement) }))
    .filter((r) => r.d && Number.isFinite(r.v));
  if (!rapports.length) { n.replaceChildren(el('p', 'hud-empty', 'Pas encore de rapport.')); return; }
  n.replaceChildren();
  const series = d3.groups(rapports, (r) => r.projet_id).map(([id, pts]) => ({ id, nom: noms.get(id) || pts[0].projet, pts: pts.sort((a, b) => a.d - b.d) }));
  const couleur = new Map(series.map((sr) => [sr.id, couleurProjet(sr.id)]));
  const W = Math.max(280, n.clientWidth || 600), H = Math.round(Math.max(260, Math.min(360, W * 0.5)));
  const m = { top: 12, right: 16, bottom: 30, left: 44 };
  let [d0, d1] = d3.extent(rapports, (r) => r.d);
  if (+d0 === +d1) { d0 = d3.utcDay.offset(d0, -3); d1 = d3.utcDay.offset(d1, 3); }
  const x = d3.scaleUtc([d0, d1], [m.left, W - m.right]);
  const y = d3.scaleLinear([0, 100], [H - m.bottom, m.top]);
  const svg = d3.select(n).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Avancement de chaque projet, rapport après rapport, en pourcentage');
  svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).tickValues([0, 25, 50, 75, 100]).tickFormat((v) => v + ' %').tickSize(-(W - m.left - m.right)))
    .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'rgba(77,227,255,.1)'); g.selectAll('text').attr('font-size', null).attr('font-family', null); });
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).ticks(d3.utcDay.every(Math.max(1, Math.ceil(d3.utcDay.count(d0, d1) / Math.max(2, Math.floor((W - m.left) / 90)))))).tickFormat((v) => fmtJourCourt(v)).tickSizeOuter(0))
    .call(axeStyle);
  const trace = d3.line().x((r) => x(r.d)).y((r) => y(r.v));
  const tip = infobulle(n);
  const anim = mouvement() && premiereFois('evolution');
  for (const sr of series) {
    const col = couleur.get(sr.id);
    if (sr.pts.length > 1) {
      // Sans halo : un filtre SVG sur une ligne parfaitement plate (hauteur nulle) la fait disparaître (07/12/2026).
      const p = svg.append('path').datum(sr.pts).attr('d', trace).style('fill', 'none').style('stroke', col).style('stroke-width', 2);
      const L = p.node().getTotalLength ? p.node().getTotalLength() : 0;
      if (anim && L) p.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L).transition().duration(1400).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0);
    }
    const der = sr.pts[sr.pts.length - 1];
    svg.append('circle').attr('class', 'hud-glowdot').attr('cx', x(der.d)).attr('cy', y(der.v)).attr('r', 9).style('fill', col).style('opacity', 0.25);
    svg.append('g').selectAll('circle').data(sr.pts).join('circle')
      .attr('cx', (r) => x(r.d)).attr('cy', (r) => y(r.v)).attr('r', 4)
      .style('fill', col)
      .each(function (r) { marquer(this, 'rapports', 'avancement', 'date=' + encodeURIComponent(r.date) + '&projet_id=' + encodeURIComponent(r.projet_id)); })
      .on('pointerenter pointermove', (event, r) => tip.montrer(event, sr.nom, [jourLisible(r.date), `Avancement : ${r.v} %`, `Recommandation : ${r.recommandation || '—'}`]))
      .on('pointerleave', () => tip.cacher());
  }
  const leg = el('div', 'hud-legend');
  leg.style.marginTop = '12px';
  for (const sr of series) {
    const sp = el('span');
    const d = el('i', 'hud-dot'); d.style.background = couleur.get(sr.id);
    sp.append(d, document.createTextNode(sr.nom));
    leg.appendChild(sp);
  }
  n.appendChild(leg);
});

// ---------- Pilotage : ta liste, gouvernance, traction (ajouté le 15/11/2026) ----------
const plafondProjets = () => Number((window.PILOTAGE_IA || {}).plafondProjets) || 3;
const nombreFr = (v) => (typeof v === 'number' ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(v) : '—');
const valeurMesure = (indicateur, v) => (/€/.test(String(indicateur)) ? euros(v) : nombreFr(v));
const meta0 = () => kpi0(dash.data('meta').data);
const vide = (n, oui) => { const b = n.closest('.pl-bloc'); if (b) b.classList.toggle('pl-vide', !!oui); };

dash.calc('liste', { title: 'Ta liste', description: 'Actions à faire, triées : ce qui t’attend, impact sur le revenu, retard, échéance.', inputs: ['actions', 'projets'], fn: (a, p) => PC.liste(a, p) });
dash.calc('liste_resume', { title: 'Résumé de ta liste', description: 'Actions qui t’attendent, en retard, retard cumulé.', inputs: ['liste'], fn: (l) => [PC.resumeListe(l)] });
dash.calc('gouv', { title: 'Gouvernance', description: 'Projets ouverts, décisions en attente, écarts, revues.', inputs: ['projets', 'decisions', 'liste'], fn: (p, d, l) => [PC.gouvernance(p, d, l, { plafond: plafondProjets() })] });

texte('k-liste', ['liste_resume'], (r) => kpi0(r).toi);
texte('k-liste-retard', ['liste_resume'], (r) => kpi0(r).en_retard);
texte('k-liste-cumul', ['liste_resume'], (r) => (kpi0(r).retard_cumule == null ? null : kpi0(r).retard_cumule + ' j'));

const IMPACT_COUL = { Revenu: C.ok, 'Décision': C.warn, Obligation: C.bad, 'Vérification': C.pause };
const quand = (a) => (a.retard > 0 ? `${a.retard} j de retard` : a.dans === 0 ? 'aujourd’hui' : a.dans === 1 ? 'demain' : a.dans !== null ? `dans ${a.dans} j` : a.age !== null ? `ouverte il y a ${a.age} j` : '');

async function cocherAction(a, bouton, statutCible, ligne) {
  if (!window.ASSISTANT || !window.ASSISTANT.cocher) return;
  const avant = bouton.textContent;
  bouton.disabled = true;
  bouton.textContent = 'Enregistrement…';
  try {
    await window.ASSISTANT.cocher(a.id, statutCible);
  } catch (e) {
    bouton.disabled = false;
    bouton.textContent = avant;
    let err = ligne.querySelector('.pl-err');
    if (!err) { err = el('span', 'pl-err'); ligne.appendChild(err); }
    err.textContent = e && e.message === 'Failed to fetch' ? 'Relais injoignable.' : (e && e.message) || 'Échec.';
  }
}

// Pull requests ouvertes et échecs récents, lus sur GitHub par le relais (lecture seule).
dash.draw('prs-attente', (n) => {
  if (statut('meta') !== 'ok') { n.replaceChildren(); return; }
  const meta = meta0();
  const suivi = kpi0(dash.data('suivi').data);
  if (!meta.connexions || !meta.connexions.github) { n.replaceChildren(el('p', 'hud-note', 'Suivi GitHub éteint : il s’allume avec le secret GitHub GH_LECTURE (jeton en lecture seule), puis le workflow « Relais IA » relancé.')); return; }
  if (!suivi.depots) { n.replaceChildren(el('p', 'hud-note', 'Lecture de GitHub…')); return; }
  const noms = new Map((dash.data('projets').data || []).map((p) => [p.id, p.nom_court || p.projet]));
  const lignes = [];
  for (const d of suivi.depots) {
    const ligneAlerte = (t) => { const li = el('li', 'pl-item pl-retard'); const c = el('div', 'pl-corps'); c.append(el('div', 'pl-titre', t)); li.append(el('span', 'pl-ref', '!'), c); return li; };
    if (d.erreur) { lignes.push(ligneAlerte(`${d.depot} : lecture refusée (${d.erreur})`)); continue; }
    for (const pr of d.prs || []) {
      const li = el('li', 'pl-item');
      const age = pr.ouverte_le ? PC.jours(String(pr.ouverte_le).slice(0, 10), PC.aujourdhui()) : null;
      const a = el('a', 'pl-titre', `n° ${pr.numero} · ${pr.titre}`);
      if (/^https:\/\/github\.com\//.test(pr.url || '')) { a.href = pr.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      const corps = el('div', 'pl-corps');
      corps.append(a, el('div', 'pl-meta', `${noms.get(d.projet_id) || d.projet_id} · ${d.depot}${age !== null ? ` · ouverte il y a ${age} j` : ''}${pr.brouillon ? ' · brouillon' : ''}`));
      li.append(el('span', 'pl-ref', 'PR'), corps);
      lignes.push(li);
    }
    for (const e of d.echecs || []) lignes.push(ligneAlerte(`${d.depot} : échec de « ${e.nom} » le ${jourLisible(String(e.date).slice(0, 10), fmtJourCourt)}`));
  }
  n.replaceChildren(...(lignes.length ? lignes : [el('p', 'hud-empty', 'Aucune pull request ouverte, aucun échec sur 7 jours.')]));
});

// ---------- Briefing : revue de la semaine (ce qui a changé, arbitrages et alertes : tableau.js) ----------
dash.draw('s-revue', (n) => {
  if (statut('syntheses') !== 'ok') { n.replaceChildren(); return; }
  const recentes = (dash.data('syntheses').data || []).filter((s) => s.revue && s.date && PC.jours(s.date, PC.aujourdhui()) <= 7);
  const r = recentes[0];
  vide(n, !r);
  if (!r) { n.replaceChildren(); return; }
  n.replaceChildren(el('p', 'pl-revue-date', 'Revue du ' + jourLisible(r.date, fmtJourLong)), ...lignesTexte(r.revue).map((t) => el('p', 'pl-revue-l', t)));
});

// ---------- Gouvernance ----------
const finPhrase = (t) => String(t).replace(/\.\.$/, '.');
const tuile = (label, valeur, sous, alerte) => {
  const d = el('div', 'pl-tuile' + (alerte ? ' pl-tuile-alerte' : ''));
  d.append(el('div', 'hud-pod-label', label), el('div', 'pl-tuile-val', valeur));
  (Array.isArray(sous) ? sous : [sous]).filter(Boolean).forEach((x) => d.append(el('div', 'pl-tuile-sous', finPhrase(x))));
  return d;
};

dash.draw('gouv', (n) => {
  const s = statut('gouv', 'liste_resume');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const g = kpi0(dash.data('gouv').data), r = kpi0(dash.data('liste_resume').data);
  const nom = (p) => p.nom_court || p.projet;
  const dp = r.decision_plus_ancienne;
  const tuiles = [
    tuile('Projets ouverts', `${g.ouverts.length} / ${g.plafond}`, [g.ouverts.map(nom).join(', ') || '—', g.depasse ? `Plafond dépassé de ${g.ouverts.length - g.plafond} : un projet à mettre en pause ?` : 'Dans le plafond.'], g.depasse),
    tuile('Décisions qui t’attendent', String(g.decisions_liste.length + g.attente.filter((p) => !g.decisions_liste.some((a) => a.projet_id === p.id)).length),
      dp ? `La plus ancienne : ${dp.titre} (${dp.projet_nom}), ouverte il y a ${dp.age} j.` : 'Aucune.', dp && dp.age > 7),
    tuile('Recommandation ≠ décision', String(g.ecarts.length), g.ecarts.map((e) => `${nom(e.projet)} : tu as décidé ${e.projet.decision}${e.decision ? ' le ' + jourLisible(e.decision.date, fmtJourCourt) : ''}, le rapport propose ${e.projet.recommandation}${e.depuis !== null ? ` (${e.depuis} j)` : ''}.`), g.ecarts.length > 0),
    tuile('Décisions à revoir', String(g.a_revoir.length), g.a_revoir.length ? g.a_revoir.map((d) => `${d.titre} : revue prévue le ${jourLisible(d.revue, fmtJourCourt)}.`) : g.prochaine_revue ? `Prochaine revue le ${jourLisible(g.prochaine_revue.revue, fmtJourCourt)} (${g.prochaine_revue.titre}).` : 'Aucune revue prévue.', g.a_revoir.length > 0),
  ];
  const ouverts = g.ouverts.length;
  const pied = el('p', 'hud-note pl-gouv-pied');
  pied.textContent = `Objectif de revenu fixé : ${ouverts - g.sans_objectif.length} projet${ouverts - g.sans_objectif.length > 1 ? 's' : ''} ouvert${ouverts - g.sans_objectif.length > 1 ? 's' : ''} sur ${ouverts}. Critère d’arrêt : ${ouverts - g.sans_critere.length} sur ${ouverts}.`
    + (g.criteres_echus.length ? ` Critère à vérifier aujourd’hui : ${g.criteres_echus.map(nom).join(', ')}.` : '')
    + ` Capital en jeu sur les projets ouverts : ${euros(g.capital)}.` + (g.couts ? ` Coûts mensuels suivis : ${euros(g.couts)}.` : ' Coûts mensuels : pas encore relevés.');
  const grille = el('div', 'pl-tuiles');
  grille.append(...tuiles);
  n.replaceChildren(grille, pied);
});

const ETAT_SOURCE = { ok: ['à jour', C.ok], vieux: ['ancien', C.warn], attente: ['pas encore de relevé', C.muted], eteint: ['éteint', C.pause], erreur: ['erreur', C.bad] };
dash.draw('sources', (n) => {
  if (statut('meta', 'syntheses') !== 'ok') { n.replaceChildren(); return; }
  const meta = meta0();
  const liste = PC.sources({ syntheses: dash.data('syntheses').data, mesures: dash.data('mesures').data, revenus: dash.data('revenus').data,
    suivi: kpi0(dash.data('suivi').data), connexions: meta.connexions, bases: meta.bases });
  const syn = synth0(dash.data('syntheses').data);
  const fiab = syn.indicateurs && syn.indicateurs.fiabilite;
  const nonVerif = lignesTexte(syn.alertes).filter((l) => /non v[ée]rifiable|refus[ée]|inaccessible|illisible/i.test(l)).length;
  const ul = el('ul', 'pl-sources');
  for (const s of liste) {
    const [lib, col] = ETAT_SOURCE[s.etat] || ETAT_SOURCE.attente;
    const li = el('li');
    const d = el('i', 'hud-dot'); d.style.background = col;
    li.append(d, el('span', 'pl-source-nom', s.nom), el('span', 'pl-source-etat', lib + (s.date ? ' · ' + jourLisible(s.date, fmtJourCourt) : '') + (s.note ? ' · ' + s.note : '')));
    ul.appendChild(li);
  }
  let ligne = null;
  if (meta.connexions && meta.connexions.plausible && window.ASSISTANT && window.ASSISTANT.relever) {
    const b = el('button', 'pl-fait pl-relever', 'Relever l’audience maintenant');
    b.type = 'button';
    const msg = el('span', 'pl-relever-msg', PP.releve || '');
    b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = 'Relevé en cours…';
      try {
        const r = await window.ASSISTANT.relever();
        PP.releve = r.raison ? r.raison : (r.sites || []).map((x) => `${x.site} : ${x.ok ? x.ecrites + ' mesures' : 'erreur (' + x.erreur + ')'}`).join(' · ');
      } catch (e) { PP.releve = 'Échec : ' + (e.message === 'Failed to fetch' ? 'relais injoignable' : e.message); }
      dash.draw('sources');
    });
    ligne = el('div', 'pl-relever-ligne');
    ligne.append(b, msg);
  }
  const tete = el('p', 'hud-note');
  tete.textContent = typeof fiab === 'number' ? `Fiabilité du rapport du jour : ${fiab} % des sources lues.` : nonVerif ? `Rapport du jour : ${nonVerif} point${nonVerif > 1 ? 's' : ''} non vérifiable${nonVerif > 1 ? 's' : ''} signalé${nonVerif > 1 ? 's' : ''}.` : 'Rapport du jour : aucune source signalée comme illisible.';
  n.replaceChildren(tete, ul, ...(ligne ? [ligne] : []));
});

// Simulateur : « si je mets en pause… » (rien n'est écrit).
PP.pauses = new Set();
dash.draw('simulateur', (n) => {
  const s = statut('projets', 'liste');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const projets = dash.data('projets').data, l = dash.data('liste').data;
  const ouverts = projets.filter(PC.ouvert);
  for (const id of [...PP.pauses]) if (!ouverts.some((p) => p.id === id)) PP.pauses.delete(id);
  const avant = PC.simuler(projets, l, new Set()), apres = PC.simuler(projets, l, PP.pauses);
  const puces = el('div', 'pl-simu-puces');
  for (const p of ouverts) {
    const b = el('button', 'hud-seg-b pl-simu-b', p.nom_court || p.projet);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(PP.pauses.has(p.id)));
    b.addEventListener('click', () => { if (PP.pauses.has(p.id)) PP.pauses.delete(p.id); else PP.pauses.add(p.id); dash.draw('simulateur'); });
    puces.appendChild(b);
  }
  const fl = (a, b, f = (x) => x) => (a === b ? String(f(a)) : `${f(a)} → ${f(b)}`);
  const res = el('dl', 'hud-kv pl-simu-res');
  const ligne = (k, v) => { res.append(el('dt', null, k), el('dd', null, v)); };
  ligne('Projets ouverts', fl(avant.ouverts, apres.ouverts) + ` (plafond ${plafondProjets()})`);
  ligne('Actions qui t’attendent', fl(avant.actions, apres.actions) + (apres.liberees ? ` (${apres.liberees} libérée${apres.liberees > 1 ? 's' : ''})` : ''));
  ligne('Retard cumulé', fl(avant.retard, apres.retard, (x) => x + ' j'));
  ligne('Capital en jeu', fl(avant.capital, apres.capital, euros));
  n.replaceChildren(el('p', 'hud-note', PP.pauses.size ? 'Projets mis en pause dans la simulation :' : 'Touche un projet pour simuler sa mise en pause. Rien n’est enregistré : pour décider, dis-le à Geri.'), puces, res);
});

// ---------- Traction dans les fiches ----------
const sparkline = (serie, couleur) => {
  const W = 120, H = 28;
  const svg = d3.create('svg').attr('class', 'pl-spark').attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Évolution : ' + serie.map((m) => `${jourLisible(m.date, fmtJourCourt)} ${m.valeur}`).join(', '));
  const x = d3.scaleUtc(d3.extent(serie, (m) => parseJour(m.date)), [2, W - 2]);
  const ext = d3.extent(serie, (m) => m.valeur);
  const y = d3.scaleLinear(ext[0] === ext[1] ? [ext[0] - 1, ext[1] + 1] : ext, [H - 3, 3]);
  svg.append('path').attr('d', d3.line().x((m) => x(parseJour(m.date))).y((m) => y(m.valeur))(serie)).style('fill', 'none').style('stroke', couleur).style('stroke-width', 1.6);
  const d = serie[serie.length - 1];
  svg.append('circle').attr('cx', x(parseJour(d.date))).attr('cy', y(d.valeur)).attr('r', 2.6).style('fill', couleur);
  return svg.node();
};

function blocTraction(p, couleur) {
  const tr = PC.traction(p, dash.data('mesures').data || []);
  if (!tr.cle && !tr.etapes.length) return null;
  const bloc = el('div', 'pl-trac');
  if (tr.cle) {
    const tete = el('div', 'pl-trac-tete');
    tete.append(el('span', 'pl-trac-nom', tr.cle), el('b', 'pl-trac-val', tr.derniere ? valeurMesure(tr.cle, tr.derniere.valeur) : '—'));
    if (tr.cible !== null) tete.append(el('span', 'pl-trac-cible', (tr.descend ? 'objectif ' : '/ ') + valeurMesure(tr.cle, tr.cible)));
    bloc.appendChild(tete);
    if (tr.progression !== null) {
      const t = el('div', 'hud-track pl-trac-barre');
      const i = el('i'); i.style.width = (tr.progression * 100).toFixed(1) + '%';
      t.appendChild(i);
      bloc.appendChild(t);
    }
    const bas = el('div', 'pl-trac-bas');
    if (tr.serie.length >= 2) bas.appendChild(sparkline(tr.serie, couleur));
    const sous = [];
    if (tr.derniere) sous.push('relevé du ' + jourLisible(tr.derniere.date, fmtJourCourt));
    else sous.push('pas encore de relevé');
    if (p.premier_euro) sous.push('premier euro estimé : ' + p.premier_euro);
    else if (tr.projection) sous.push('à ce rythme, cible le ' + jourLisible(tr.projection));
    else if (tr.horizon) sous.push('à ce rythme : ' + tr.horizon);
    else if (tr.derniere) sous.push('tendance dès 3 jours de relevés');
    bas.appendChild(el('span', 'pl-trac-sous', sous.join(' · ')));
    bloc.appendChild(bas);
  }
  if (tr.etapes.length) {
    const ent = el('div', 'pl-ent');
    for (const e of tr.etapes) {
      const c = el('div', 'pl-ent-etape');
      c.appendChild(el('span', 'pl-ent-nom', e.etape));
      e.mesures.slice(0, 3).forEach((m) => c.appendChild(el('span', 'pl-ent-m', `${m.indicateur} : ${valeurMesure(m.indicateur, m.valeur)}`)));
      ent.appendChild(c);
    }
    bloc.appendChild(ent);
  }
  return bloc;
}

// ---------- Audience des sites (ajoutée le 17/11/2026) : deuxième indicateur après le revenu ----------
// Calculs dans pilotage.js (partagés avec Geri). Une couleur fixe par site, dans l'ordre de
// PLAUSIBLE_SITES : la couleur suit le site, jamais son rang. Palette validée sur le fond sombre
// (luminosité, daltonisme, contraste) pour trois sites ; au-delà, les noms restent écrits.
const SITES_COULEURS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767'];
const couleurSite = (s) => SITES_COULEURS[s.ordre % SITES_COULEURS.length];
const nbFr = (v) => (typeof v === 'number' ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v) : '—');
const moyFr = (v) => (typeof v === 'number' ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(v) : '—');
const pctSigne = (p) => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(Math.round(p * 100)) + ' %';
PP.audJours = 30;

dash.calc('audience_stats', {
  title: 'Audience des sites',
  description: 'Visites Plausible des sites, jours complets jusqu’à hier : 30 et 7 derniers jours, périodes précédentes, tendance, cible.',
  inputs: ['audience', 'mesures', 'projets', 'meta'],
  fn: (a, m, p, meta) => [PC.audience({ audience: a[0], mesures: m, projets: p, sites: (kpi0(meta).connexions || {}).plausible_sites })],
});
const audience0 = () => kpi0(dash.data('audience_stats').data);

// Variation lisible : flèche + texte (jamais la couleur seule).
const deltaVisites = (v, apres) => {
  const sp = el('span', 'pl-aud-delta');
  if (!v) { sp.textContent = '—'; return sp; }
  const [t, col] = v.sens === 'faible' ? ['volume faible', C.muted] : v.sens === 'nouveau' ? ['▲ nouveau', C.ok] : v.sens === 'stable' ? ['= stable', C.muted]
    : [(v.sens === 'hausse' ? '▲ ' : '▼ ') + pctSigne(v.pct), v.sens === 'hausse' ? C.ok : C.bad];
  const b = el('b', null, t);
  b.style.color = col;
  sp.append(b);
  if (apres) sp.append(document.createTextNode(' ' + apres));
  return sp;
};

texte('k-visites', ['audience_stats'], (a) => nbFr(kpi0(a).total && kpi0(a).total.v30));
dash.draw('k-visites-sub', (n) => {
  if (statut('audience_stats') !== 'ok') { n.textContent = '—'; return; }
  const a = audience0();
  if (!a.source) { n.textContent = 'Audience pas encore relevée'; return; }
  const t = a.total;
  const nouveaux = t.lancement_domine ? (t.nouveaux || []).length : 0;
  n.replaceChildren(deltaVisites(t.var30, 'vs 30 j préc.' + (nouveaux ? ` (${nouveaux} site${nouveaux > 1 ? 's' : ''} lancé${nouveaux > 1 ? 's' : ''} depuis)` : '')));
  if (typeof t.v7 === 'number') n.append(document.createTextNode(' · 7 j : '), el('b', null, nbFr(t.v7)), document.createTextNode(' '), deltaVisites(t.var7));
});

dash.draw('audience', (n) => {
  const s = statut('audience_stats');
  if (s !== 'ok') { n.replaceChildren(messageEtat(s)); return; }
  const a = audience0();
  if (!a.sites || !a.sites.length) { n.replaceChildren(el('p', 'hud-empty', 'Aucun site suivi : la clé Plausible n’est pas encore branchée sur le relais.')); return; }
  const sites = a.sites;
  const parts = [];

  // 1. Tuiles : tous les sites, puis chaque site.
  const tuiles = el('div', 'pl-tuiles pl-aud-tuiles');
  const tuile = (nom, couleur, v30, var30, v7, var7, sous) => {
    const t = el('div', 'pl-tuile');
    const tete = el('div', 'pl-aud-nom');
    if (couleur) { const p = el('i', 'pl-aud-pastille'); p.style.background = couleur; tete.appendChild(p); }
    tete.appendChild(el('span', null, nom));
    const ligne7 = el('span', 'pl-tuile-sous');
    ligne7.append(document.createTextNode('7 j : '), el('b', null, nbFr(v7)), document.createTextNode(' '), deltaVisites(var7));
    t.append(tete, el('span', 'pl-tuile-val', nbFr(v30)), deltaVisites(var30, 'vs 30 j préc.'), ligne7, ...sous.filter(Boolean).map((x) => el('span', 'pl-tuile-sous', x)));
    return t;
  };
  const tot = a.total;
  const k = tot.var30_constant;
  tuiles.appendChild(tuile('Tous les sites · 30 j', null, tot.v30, tot.var30, tot.v7, tot.var7, [
    k ? `À périmètre constant : ${k.sens === 'faible' ? 'volume faible' : k.sens === 'stable' ? 'stable' : pctSigne(k.pct)} (hors ${tot.nouveaux.join(', ')})` : null,
    typeof tot.aujourdhui === 'number' ? `Aujourd’hui (en cours) : ${nbFr(tot.aujourdhui)}` : null]));
  for (const x of sites) {
    tuiles.appendChild(tuile(x.nom, couleurSite(x), x.v30, x.var30, x.v7, x.var7, [
      typeof x.part === 'number' && sites.length > 1 ? `${Math.round(x.part * 100)} % des visites` : null,
      typeof x.aujourdhui === 'number' ? `Aujourd’hui (en cours) : ${nbFr(x.aujourdhui)}` : null,
      x.cible ? `Cible : ${nbFr(x.cible.valeur)} visites / 30 j (${Math.round(x.cible.progression * 100)} %)` : null,
      x.rattache_nom ? `Rattaché à ${x.rattache_nom}` : null,
      x.erreur ? 'Lecture directe impossible : ' + x.erreur : null,
      x.source === 'mesures' ? `Relevé du ${jourLisible(x.releve_le, fmtJourCourt)} (base Mesures)` : null,
    ]));
  }
  parts.push(tuiles);

  // 2. Courbe : visites par jour (trait fin) et moyenne sur 7 jours (trait épais), un trait par site.
  const avecSerie = sites.filter((x) => x.source === 'plausible' && x.serie.length);
  const tete = el('div', 'pl-aud-tete');
  tete.appendChild(el('h3', 'hud-h3', 'Visites par jour'));
  const seg = el('div', 'hud-seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Période affichée');
  for (const d of [30, 90]) {
    const b = el('button', 'hud-seg-b', d + ' jours');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(PP.audJours === d));
    b.addEventListener('click', () => { PP.audJours = d; dash.draw('audience'); });
    seg.appendChild(b);
  }
  tete.appendChild(seg);
  parts.push(tete);
  const zone = el('div', 'hud-chart pl-aud-courbe');
  parts.push(zone);
  const debut = PC.ajouterJours(a.jour, -PP.audJours);
  const series = avecSerie.map((x) => ({ x, pts: x.serie.filter((p) => p.date >= debut).map((p) => ({ ...p, d: parseJour(p.date) })) })).filter((sr) => sr.pts.length);

  // 3. Légende : chaque site, puis la clé des traits.
  const leg = el('div', 'hud-legend pl-aud-legende');
  for (const x of sites) {
    const sp = el('span');
    const p = el('i', 'pl-aud-pastille'); p.style.background = couleurSite(x);
    sp.append(p, document.createTextNode(x.nom));
    leg.appendChild(sp);
  }
  if (series.length) leg.append(el('span', 'pl-aud-cle', 'trait épais : moyenne sur 7 jours · trait fin : chaque jour'));
  parts.push(leg);

  // 4. Analyse de progression.
  const ana = el('div', 'pl-aud-analyse');
  ana.appendChild(el('h3', 'hud-h3', 'Analyse de progression'));
  const ulG = el('ul', 'hud-list');
  (a.analyse.length ? a.analyse : ['Pas encore assez de relevés pour comparer.']).forEach((t) => ulG.appendChild(el('li', null, t)));
  ana.appendChild(ulG);
  const grilleA = el('div', 'pl-aud-analyses');
  for (const x of sites) {
    const bloc = el('div', 'pl-aud-bloc');
    const nom = el('div', 'pl-aud-nom');
    const p = el('i', 'pl-aud-pastille'); p.style.background = couleurSite(x);
    nom.append(p, el('span', null, x.nom));
    const ul = el('ul', 'pl-aud-liste');
    x.analyse.forEach((t) => ul.appendChild(el('li', null, t)));
    bloc.append(nom, ul);
    grilleA.appendChild(bloc);
  }
  ana.appendChild(grilleA);
  parts.push(ana);

  // 5. Sources et pages, puis les données en tableau.
  if (sites.some((x) => x.sources.length || x.pages.length)) {
    const det = el('details', 'pl-aud-details');
    det.appendChild(el('summary', null, 'Sources et pages les plus vues (30 jours complets)'));
    const g = el('div', 'pl-aud-analyses');
    for (const x of sites) {
      if (!x.sources.length && !x.pages.length) continue;
      const b = el('div', 'pl-aud-bloc');
      b.appendChild(el('div', 'pl-aud-nom', x.nom));
      if (x.sources.length) b.appendChild(el('p', 'pl-tuile-sous', 'Sources : ' + x.sources.map((y) => `${y.nom} ${nbFr(y.visiteurs)}`).join(' · ')));
      if (x.pages.length) b.appendChild(el('p', 'pl-tuile-sous', 'Pages : ' + x.pages.map((y) => `${y.chemin} ${nbFr(y.visiteurs)}`).join(' · ')));
      g.appendChild(b);
    }
    det.appendChild(g);
    parts.push(det);
  }
  if (series.length) {
    const det = el('details', 'pl-aud-details');
    det.appendChild(el('summary', null, `Voir les données en tableau (${PP.audJours} jours)`));
    const boite = el('div', 'pl-table-boite');
    const table = el('table', 'pl-table');
    const thead = el('thead'), tr = el('tr');
    tr.append(el('th', null, 'Jour'), ...series.map((sr) => el('th', null, sr.x.nom)), ...(series.length > 1 ? [el('th', null, 'Total')] : []));
    thead.appendChild(tr);
    const tbody = el('tbody');
    const dates = [...new Set(series.flatMap((sr) => sr.pts.map((p) => p.date)))].sort().reverse();
    for (const d of dates) {
      const r = el('tr');
      const vals = series.map((sr) => (sr.pts.find((p) => p.date === d) || {}).visites || 0);
      r.append(el('td', null, jourLisible(d)), ...vals.map((v) => el('td', null, nbFr(v))), ...(series.length > 1 ? [el('td', null, nbFr(vals.reduce((t, v) => t + v, 0)))] : []));
      tbody.appendChild(r);
    }
    table.append(thead, tbody);
    boite.appendChild(table);
    det.appendChild(boite);
    parts.push(det);
  }
  const lu = a.lu_le ? new Date(a.lu_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null;
  parts.push(el('p', 'hud-note pl-aud-note', a.source === 'plausible'
    ? `Plausible, lu directement${lu ? ' à ' + lu : ''} : jours complets jusqu’au ${jourLisible(a.dernier_jour)} ; la journée en cours est à part. Une visite est une session : un visiteur qui revient le lendemain compte deux fois.`
    : 'Relevés du matin de la base Mesures (Plausible). La courbe jour par jour s’affiche dès que le relais lit Plausible directement.'));
  n.replaceChildren(...parts);
  dessinerAudience(zone, series, a);
});

function dessinerAudience(n, series, a) {
  if (!series.length) { n.replaceChildren(el('p', 'hud-empty', 'La courbe jour par jour arrive avec la lecture directe de Plausible.')); return; }
  const W = Math.max(280, n.clientWidth || 600), H = Math.round(Math.max(240, Math.min(340, W * 0.42)));
  const etiquettes = W >= 560 && series.length <= 4;
  const m = { top: 14, right: etiquettes ? 150 : 16, bottom: 30, left: 44 };
  const tous = series.flatMap((sr) => sr.pts);
  const [d0, d1] = d3.extent(tous, (p) => p.d);
  const x = d3.scaleUtc([d0, +d0 === +d1 ? d3.utcDay.offset(d1, 1) : d1], [m.left, W - m.right]);
  const y = d3.scaleLinear([0, Math.max(4, d3.max(tous, (p) => p.visites) || 0)], [H - m.bottom, m.top]).nice();
  const svg = d3.select(n).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', `Visites par jour de chaque site sur ${PP.audJours} jours, avec la moyenne sur 7 jours`);
  svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => nbFr(v)).tickSize(-(W - m.left - m.right)))
    .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'rgba(77,227,255,.1)'); g.selectAll('text').attr('font-size', null).attr('font-family', null); });
  const nbTicks = Math.max(2, Math.floor((W - m.left - m.right) / 120));
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(nbTicks).tickFormat((v) => fmtJourCourt(v)).tickSizeOuter(0)).call(axeStyle);
  const jourL = d3.line().x((p) => x(p.d)).y((p) => y(p.visites));
  const moyL = d3.line().defined((p) => p.moyenne !== null).x((p) => x(p.d)).y((p) => y(p.moyenne));
  const anim = mouvement() && premiereFois('audience-' + PP.audJours);
  for (const sr of series) {
    const col = couleurSite(sr.x);
    svg.append('path').datum(sr.pts).attr('d', jourL).style('fill', 'none').style('stroke', col).style('stroke-width', 1).style('stroke-opacity', 0.45);
    const p = svg.append('path').datum(sr.pts).attr('d', moyL).style('fill', 'none').style('stroke', col).style('stroke-width', 2).style('stroke-linecap', 'round');
    const L = p.node().getTotalLength ? p.node().getTotalLength() : 0;
    if (anim && L) p.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L).transition().duration(1200).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0);
  }
  // Étiquettes directes en bout de courbe (texte en encre neutre, trait de la couleur du site), écartées si elles se chevauchent.
  if (etiquettes) {
    const fins = series.map((sr) => { const der = sr.pts[sr.pts.length - 1]; const v = der.moyenne !== null ? der.moyenne : der.visites; return { sr, y0: y(v), y: y(v) }; }).sort((p, q) => p.y - q.y);
    for (let i = 1; i < fins.length; i++) if (fins[i].y - fins[i - 1].y < 14) fins[i].y = fins[i - 1].y + 14;
    const dep = fins.length ? fins[fins.length - 1].y - (H - m.bottom) : 0;
    if (dep > 0) fins.forEach((f) => { f.y -= dep; });
    const xe = W - m.right;
    for (const f of fins) {
      svg.append('path').attr('d', `M${xe + 2},${f.y0}L${xe + 10},${f.y}L${xe + 16},${f.y}`).style('fill', 'none').style('stroke', couleurSite(f.sr.x)).style('stroke-width', 2);
      svg.append('text').attr('x', xe + 20).attr('y', f.y).attr('dy', '0.35em').style('fill', C.text).style('font-size', '11px').style('font-family', 'var(--hud-mono)').text(f.sr.x.nom);
    }
  }
  // Survol : réticule vertical, points sur les moyennes, infobulle avec chaque site.
  const tip = infobulle(n);
  const reticule = svg.append('line').attr('y1', m.top).attr('y2', H - m.bottom).style('stroke', 'rgba(155,239,255,.55)').style('stroke-width', 1).style('display', 'none');
  const points = svg.append('g').style('display', 'none');
  const marques = series.map((sr) => points.append('circle').attr('r', 4).style('fill', couleurSite(sr.x)).style('stroke', '#071a2b').style('stroke-width', 2));
  const dates = [...new Set(tous.map((p) => p.date))].sort();
  svg.append('rect').attr('x', m.left).attr('y', m.top).attr('width', W - m.left - m.right).attr('height', H - m.top - m.bottom).style('fill', 'transparent')
    .on('pointerenter pointermove', (event) => {
      const [px] = d3.pointer(event);
      const cible = x.invert(px);
      const d = dates.reduce((best, s) => (Math.abs(parseJour(s) - cible) < Math.abs(parseJour(best) - cible) ? s : best), dates[0]);
      const dx = x(parseJour(d));
      reticule.attr('x1', dx).attr('x2', dx).style('display', null);
      points.style('display', null);
      let total = 0;
      const lignes = series.map((sr, i) => {
        const p = sr.pts.find((q) => q.date === d);
        if (!p) { marques[i].style('display', 'none'); return `${sr.x.nom} : —`; }
        total += p.visites;
        marques[i].style('display', null).attr('cx', dx).attr('cy', y(p.moyenne !== null ? p.moyenne : p.visites));
        return `${sr.x.nom} : ${nbFr(p.visites)} visite${p.visites > 1 ? 's' : ''}${p.moyenne !== null ? ' · moyenne 7 j ' + moyFr(p.moyenne) : ''}`;
      });
      if (series.length > 1) lignes.push(`Total : ${nbFr(total)}`);
      tip.montrer(event, jourLisible(d, fmtJourLong), lignes);
    })
    .on('pointerleave', () => { reticule.style('display', 'none'); points.style('display', 'none'); tip.cacher(); });
}
