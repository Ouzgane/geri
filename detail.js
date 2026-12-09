// Détail d'une action ou d'un jalon (ajouté le 04/12/2026). Un clic sur une ligne de « Ta liste »
// ou de la page « Plan et actions » ouvre ce panneau. Les champs viennent des données déjà chargées ;
// le contenu de la page Notion de l'action (consignes, adresses, contexte) est lu par le relais à
// l'ouverture (GET /action?id=). Rien n'est écrit, sauf par le bouton « C'est fait ».

const AD = {
  dialog: document.getElementById('action-detail'),
  courant: null,
  JOURS: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  MOIS: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  date(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) return '';
    const j = new Date(d + 'T00:00:00Z');
    return `${AD.JOURS[j.getUTCDay()]} ${j.getUTCDate()} ${AD.MOIS[j.getUTCMonth()]} ${j.getUTCFullYear()}`;
  },
};

// Segments { t, g, i, c, l } du relais → nœuds DOM (jamais de HTML interprété).
function adSegments(segs) {
  return (segs || []).map((s) => {
    let n = document.createTextNode(s.t);
    if (s.c) { const c = el('code'); c.append(n); n = c; }
    if (s.i) { const e = el('em'); e.append(n); n = e; }
    if (s.g) { const b = el('b'); b.append(n); n = b; }
    if (s.l && /^(https?:\/\/|mailto:)/i.test(s.l)) {
      const a = el('a');
      a.href = s.l;
      if (!s.l.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      a.append(n);
      n = a;
    }
    return n;
  });
}

// Blocs du relais → paragraphes, titres, listes (les puces qui se suivent forment une liste).
function adBlocs(blocs) {
  const sortie = [];
  let liste = null, typeListe = null;
  for (const b of blocs || []) {
    const enListe = b.type === 'li' || b.type === 'ol' || b.type === 'todo';
    if (!enListe) { liste = null; typeListe = null; }
    if (enListe) {
      if (!liste || typeListe !== b.type) {
        liste = el(b.type === 'ol' ? 'ol' : 'ul', b.type === 'todo' ? 'ad-todo' : null);
        typeListe = b.type;
        sortie.push(liste);
      }
      const li = el('li', b.type === 'todo' && b.fait ? 'ad-coche' : null);
      if (b.type === 'todo') li.append(el('span', 'ad-case', b.fait ? '☑' : '☐'));
      li.append(...adSegments(b.texte));
      if (b.enfants && b.enfants.length) li.append(...adBlocs(b.enfants));
      liste.append(li);
      continue;
    }
    if (b.type === 'sep') { sortie.push(el('hr')); continue; }
    if (b.type === 'p' && !(b.texte || []).length) continue;
    const n = el(b.type === 'h' ? 'h4' : b.type === 'citation' ? 'blockquote' : b.type === 'code' ? 'pre' : 'p');
    n.append(...adSegments(b.texte));
    sortie.push(n);
    if (b.enfants && b.enfants.length) sortie.push(...adBlocs(b.enfants));
  }
  return sortie;
}

const adSection = (titre, ...contenu) => {
  const s = el('section', 'ad-section');
  s.append(el('h3', 'ad-h', titre), ...contenu);
  return s;
};

function ouvrirDetail(item) {
  const d = AD.dialog;
  if (!d || !item) return;
  const estJalon = item.type === 'jalon';
  AD.courant = item.id || item.titre;
  const cle = AD.courant;

  // En-tête : projet, impact ou état, référence, quand.
  const meta = document.getElementById('ad-meta');
  const nom = el('span', 'pa-projet');
  const pastille = el('i', 'pa-pastille');
  pastille.style.background = typeof couleurProjet === 'function' ? couleurProjet(item.projet_id) : C.cyan;
  nom.append(pastille, document.createTextNode(item.projet_nom || item.projet_id || '—'));
  const puces = [nom];
  if (estJalon) puces.push(el('span', 'hud-chip', 'Jalon · ' + String(item.etat || 'À venir').toLowerCase()));
  else {
    const imp = el('span', 'hud-chip pl-impact', item.impact || '—');
    imp.style.setProperty('--c', IMPACT_COUL[item.impact] || C.pause);
    puces.push(imp);
    if (item.ref) puces.push(el('span', 'pa-ref', item.ref));
    if (item.qui && item.qui !== 'Toi') puces.push(el('span', 'hud-chip', item.qui));
    // Priorité et type (vue Backlog, 09/12/2026).
    const bl = window.BL && BL.infos(item.id);
    if (bl && (bl.priorite || bl.typologie)) puces.push(el('span', 'bl-type', [bl.priorite, bl.typologie].filter(Boolean).join(' · ')));
  }
  meta.replaceChildren(...puces);
  document.getElementById('ad-titre').textContent = estJalon && item.moment === 'fin' ? 'Fin : ' + item.titre : item.titre;

  // Corps.
  const corps = document.getElementById('ad-corps');
  const quand = el('p', 'ad-quand');
  if (estJalon) {
    const debut = item.debut || item.date, fin = item.fin || (item.moment === 'fin' ? item.date : null);
    quand.textContent = fin && debut ? `Du ${AD.date(debut)} au ${AD.date(fin)}` : debut ? `Le ${AD.date(debut)}` : 'Pas encore daté';
  } else if (item.retard > 0) {
    quand.textContent = `${item.retard} jour${item.retard > 1 ? 's' : ''} de retard : échéance du ${AD.date(item.echeance)}`;
    quand.classList.add('ad-retard');
  } else if (item.echeance) {
    quand.textContent = (item.dans === 0 ? 'À faire aujourd’hui, ' : item.dans === 1 ? 'À faire demain, ' : 'Échéance : ') + AD.date(item.echeance);
  } else quand.textContent = 'Sans échéance' + (item.age !== null && item.age !== undefined ? ` · ouverte il y a ${item.age} jour${item.age > 1 ? 's' : ''}` : '');
  const blocs = [quand];
  let consignes = null, ou = null;
  if (!estJalon) {
    // Ce que l'action attend et ce qu'elle débloque (base Actions : Attend / Débloque).
    const bl = window.BL && BL.infos(item.id);
    if (bl && (bl.attend.length || bl.debloque.length)) {
      const deps = el('div', 'bl-deps');
      if (bl.attend.length) {
        const a = el('span', 'bl-dep' + (bl.bloquee ? ' bl-dep-attend' : ''));
        a.append(el('span', 'bl-dep-l', bl.bloquee ? 'Attend' : 'Attendait'), ...bl.attend.map((x) => blRef(x, bl.projet_id)));
        deps.append(a);
      }
      if (bl.debloque.length) {
        const d2 = el('span', 'bl-dep');
        d2.append(el('span', 'bl-dep-l', 'Débloque'), ...bl.debloque.map((x) => blRef(x, bl.projet_id)));
        deps.append(d2);
      }
      blocs.push(adSection('Dépendances', deps));
    }
    if (item.ou) { ou = el('p', 'ad-ou', item.ou); blocs.push(adSection('Où la mener', ou)); }
    consignes = el('div', 'ad-consignes');
    consignes.append(el('p', 'ad-attente', 'Lecture du détail dans Notion…'));
    blocs.push(adSection('Ce qu’il faut faire', consignes));
  } else if (item.note) blocs.push(adSection('Note', el('p', null, item.note)));
  const source = el('p', 'ad-source', item.source || '—');
  blocs.push(adSection(estJalon ? 'D’où vient la date' : 'D’où vient cette action', source));
  corps.replaceChildren(...blocs);

  // Pied : C'est fait, lien Notion.
  const pied = document.getElementById('ad-pied');
  const boutons = [];
  if (!estJalon && item.id && item.statut === 'À faire') {
    const b = el('button', 'pl-fait', 'C’est fait');
    b.type = 'button';
    const err = el('span', 'pl-err');
    b.addEventListener('click', async () => {
      if (!window.ASSISTANT || !window.ASSISTANT.cocher) return;
      b.disabled = true; b.textContent = 'Enregistrement…'; err.textContent = '';
      try {
        await window.ASSISTANT.cocher(item.id, 'Fait');
        b.textContent = 'Fait ✓';
        setTimeout(() => { if (AD.courant === cle) d.close(); }, 700);
      } catch (e) {
        b.disabled = false; b.textContent = 'C’est fait';
        err.textContent = e && e.message === 'Failed to fetch' ? 'Relais injoignable.' : (e && e.message) || 'Échec.';
      }
    });
    boutons.push(b, err);
  }
  if (/^https:\/\//.test(item.url || '')) {
    const a = el('a', 'ad-notion', 'Ouvrir dans Notion ↗');
    a.href = item.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    boutons.push(a);
  }
  pied.replaceChildren(...boutons);

  if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
  d.querySelector('.ad-fermer').focus();

  // Contenu de la page Notion, lu par le relais.
  if (!estJalon && consignes) {
    if (!item.id || !window.ASSISTANT || !window.ASSISTANT.detailAction) {
      consignes.replaceChildren(el('p', 'ad-attente', 'Détail indisponible hors connexion au relais.'));
      return;
    }
    window.ASSISTANT.detailAction(item.id).then((det) => {
      if (AD.courant !== cle) return;
      if (det.ou_riche && det.ou_riche.length && ou) ou.replaceChildren(...adSegments(det.ou_riche));
      if (det.source_riche && det.source_riche.length) source.replaceChildren(...adSegments(det.source_riche));
      const noeuds = adBlocs(det.blocs);
      consignes.replaceChildren(...(noeuds.length ? noeuds : [el('p', 'ad-attente', 'Pas de consigne détaillée dans la fiche de l’action : son titre dit ce qu’il faut faire.')]));
    }).catch((e) => {
      if (AD.courant !== cle) return;
      consignes.replaceChildren(el('p', 'ad-attente ad-retard', 'Détail indisponible : ' + ((e && e.message) || 'erreur') + '. Ouvre l’action dans Notion.'));
    });
  }
}

if (AD.dialog) {
  AD.dialog.querySelector('.ad-fermer').addEventListener('click', () => AD.dialog.close());
  // Un clic sur le fond (hors de la boîte) ferme le panneau.
  AD.dialog.addEventListener('click', (e) => { if (e.target === AD.dialog) AD.dialog.close(); });
  AD.dialog.addEventListener('close', () => { AD.courant = null; });
}

// Le titre d'une ligne, en vrai bouton (clavier compris) qui ouvre le détail.
function titreOuvrant(item) {
  const b = el('button', 'pl-titre ad-titre-bouton', item.titre);
  b.type = 'button';
  b.setAttribute('aria-haspopup', 'dialog');
  b.addEventListener('click', () => ouvrirDetail(item));
  return b;
}
// Toute la ligne est cliquable, sauf ses boutons et ses liens (« C'est fait », titre déjà ouvrant).
function rendreCliquable(li, item) {
  li.classList.add('ad-cliquable');
  li.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    if (window.getSelection && String(window.getSelection()).length) return;
    ouvrirDetail(item);
  });
}
