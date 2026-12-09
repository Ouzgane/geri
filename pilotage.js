// Calculs du pilotage partagés par le tableau (app.js) et par Geri (assistant.js) :
// ta liste et ses références (A1, A2…), traction et entonnoir, gouvernance, fraîcheur des sources,
// simulation d'arbitrage, fusion et états des revenus, projet de chaque ligne du briefing et filtres
// de la page. Fonctions pures, sans dessin ni réseau.
(function (racine) {
  const JOUR = 86400000;
  const aujourdhui = (d = new Date()) => d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const valide = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  // Nombre de jours de a à b (b − a), dates AAAA-MM-JJ.
  const jours = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / JOUR);
  const ajouterJours = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * JOUR).toISOString().slice(0, 10);
  const IMPACT = { Revenu: 0, 'Décision': 1, Obligation: 2, 'Vérification': 3 };
  const QUI = { Toi: 0, Tiers: 1, 'Session du projet': 2 };
  const OUVERTS = new Set(['Actif', 'Accéléré', 'Analyse en cours']);
  const enAttente = (d) => !d || d === 'À décider' || d === 'À arbitrer';
  const nomDe = (projets) => {
    const m = new Map((projets || []).map((p) => [p.id, p.nom_court || p.projet]));
    return (id) => (id === 'pilotage' ? 'Pilotage' : m.get(id) || id || '—');
  };

  // ── Ta liste ───────────────────────────────────────────────────────────────
  // Ordre : ce qui t'attend d'abord, puis par impact sur le revenu, retard, échéance proche, ancienneté.
  function liste(actions, projets, { jour = aujourdhui() } = {}) {
    const nom = nomDe(projets);
    const l = (actions || []).filter((a) => a && a.titre && a.statut === 'À faire').map((a) => {
      const retard = valide(a.echeance) ? Math.max(0, jours(a.echeance, jour)) : 0;
      return {
        ...a,
        projet_nom: nom(a.projet_id),
        retard,
        dans: valide(a.echeance) && jours(jour, a.echeance) >= 0 ? jours(jour, a.echeance) : null,
        age: valide(a.ouverte) ? Math.max(0, jours(a.ouverte, jour)) : null,
      };
    });
    l.sort((x, y) => (QUI[x.qui] ?? 3) - (QUI[y.qui] ?? 3) || (IMPACT[x.impact] ?? 4) - (IMPACT[y.impact] ?? 4)
      || y.retard - x.retard || (x.dans ?? 1e9) - (y.dans ?? 1e9) || (y.age ?? -1) - (x.age ?? -1) || String(x.titre).localeCompare(String(y.titre)));
    l.forEach((a, i) => { a.ref = 'A' + (i + 1); });
    return l;
  }

  function faites(actions, projets) {
    const nom = nomDe(projets);
    return (actions || []).filter((a) => a && a.statut === 'Fait').map((a) => ({ ...a, projet_nom: nom(a.projet_id) }))
      .sort((a, b) => String(b.faite || '').localeCompare(String(a.faite || '')));
  }

  function resumeListe(l) {
    const toi = (l || []).filter((a) => a.qui === 'Toi');
    const retard = toi.filter((a) => a.retard > 0);
    const plusVieille = (xs) => xs.filter((a) => a.age !== null).sort((a, b) => b.age - a.age)[0] || null;
    const decisions = toi.filter((a) => a.impact === 'Décision');
    return {
      toi: toi.length,
      tiers: (l || []).filter((a) => a.qui === 'Tiers').length,
      en_retard: retard.length,
      retard_cumule: retard.reduce((t, a) => t + a.retard, 0),
      plus_ancienne: plusVieille(toi),
      plus_en_retard: retard.slice().sort((a, b) => b.retard - a.retard)[0] || null,
      decisions: decisions.length,
      decision_plus_ancienne: plusVieille(decisions),
      prochaine: toi.filter((a) => a.dans !== null).sort((a, b) => a.dans - b.dans)[0] || null,
    };
  }

  // ── Traction ───────────────────────────────────────────────────────────────
  const ETAPES = ['Audience', 'Intention', 'Vente', 'Revenu', 'Dossier'];
  function traction(projet, mesures, { jour = aujourdhui() } = {}) {
    const siennes = (mesures || []).filter((m) => m && m.projet_id === projet.id && valide(m.date) && typeof m.valeur === 'number')
      .sort((a, b) => a.date.localeCompare(b.date));
    const dernieres = new Map();
    for (const m of siennes) dernieres.set(m.indicateur, m);
    const etapes = ETAPES.map((e) => ({ etape: e, mesures: [...dernieres.values()].filter((m) => (m.etape || 'Audience') === e) })).filter((x) => x.mesures.length);
    const cle = projet.indicateur_cle || null;
    const cible = typeof projet.cible === 'number' ? projet.cible : null;
    const serie = cle ? siennes.filter((m) => m.indicateur === cle) : [];
    const derniere = serie[serie.length - 1] || null;
    let progression = null, pente = null, projection = null, horizon = null;
    // Cible en baisse (reste à financer → 0) ou en hausse (visites → 5 000).
    const descend = derniere && cible !== null ? cible < serie[0].valeur : false;
    if (derniere && cible !== null) {
      if (!descend) progression = cible > 0 ? Math.max(0, Math.min(1, derniere.valeur / cible)) : 1;
      else progression = Math.max(0, Math.min(1, (serie[0].valeur - derniere.valeur) / (serie[0].valeur - cible)));
    }
    if (serie.length >= 2 && jours(serie[0].date, derniere.date) >= 3) {
      pente = (derniere.valeur - serie[0].valeur) / jours(serie[0].date, derniere.date);
      if (cible !== null) {
        const reste = cible - derniere.valeur;
        if (reste === 0) projection = derniere.date;
        else if (pente !== 0 && Math.sign(reste) === Math.sign(pente)) {
          const n = Math.ceil(reste / pente);
          if (n <= 3 * 365) projection = ajouterJours(derniere.date, n);
          else horizon = 'au-delà de 3 ans';
        } else horizon = 'pas de progression';
      }
    }
    return { cle, cible, serie, derniere, descend, progression, pente, projection, horizon, etapes, age: derniere ? jours(derniere.date, jour) : null };
  }

  // ── Gouvernance ────────────────────────────────────────────────────────────
  const ouvert = (p) => OUVERTS.has(p.statut) || (!p.statut && (p.decision === 'Accélérer' || p.decision === 'Maintenir'));
  function gouvernance(projets, decisions, l, { jour = aujourdhui(), plafond = 3 } = {}) {
    projets = projets || [];
    const journal = (decisions || []).filter((d) => valide(d.date));
    const derniere = (id) => journal.filter((d) => d.projet_id === id).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
    const ouverts = projets.filter(ouvert);
    const attente = projets.filter((p) => enAttente(p.decision));
    const ecarts = projets.filter((p) => p.recommandation && !enAttente(p.decision) && p.decision !== 'Arrêter' && p.recommandation !== p.decision)
      .map((p) => { const d = derniere(p.id); return { projet: p, decision: d, depuis: d ? jours(d.date, jour) : null }; });
    const aRevoir = journal.filter((d) => valide(d.revue) && d.revue <= jour && !d.bilan).sort((a, b) => a.revue.localeCompare(b.revue));
    const prochaineRevue = journal.filter((d) => valide(d.revue) && d.revue > jour && !d.bilan).sort((a, b) => a.revue.localeCompare(b.revue))[0] || null;
    const decisionsListe = (l || []).filter((a) => a.qui === 'Toi' && a.impact === 'Décision');
    const sansObjectif = ouverts.filter((p) => typeof p.objectif_mensuel !== 'number');
    const sansCritere = ouverts.filter((p) => !p.critere_arret);
    const criteresEchus = projets.filter((p) => p.critere_arret && valide(p.date_critere) && p.date_critere <= jour);
    const capital = ouverts.reduce((t, p) => t + (typeof p.capital === 'number' ? p.capital : 0), 0);
    const couts = projets.reduce((t, p) => t + (typeof p.couts_mensuels === 'number' ? p.couts_mensuels : 0), 0);
    return { ouverts, plafond, depasse: ouverts.length > plafond, attente, ecarts, a_revoir: aRevoir, prochaine_revue: prochaineRevue,
      decisions_liste: decisionsListe, sans_objectif: sansObjectif, sans_critere: sansCritere, criteres_echus: criteresEchus, capital, couts, derniere };
  }

  // Ce que donnerait la mise en pause de certains projets (ensemble d'identifiants).
  function simuler(projets, l, pauses) {
    const p = pauses instanceof Set ? pauses : new Set(pauses || []);
    const ouverts = (projets || []).filter(ouvert);
    const restants = ouverts.filter((x) => !p.has(x.id));
    const toi = (l || []).filter((a) => a.qui === 'Toi');
    const gardees = toi.filter((a) => !p.has(a.projet_id));
    return {
      ouverts: restants.length,
      actions: gardees.length,
      liberees: toi.length - gardees.length,
      retard: gardees.reduce((t, a) => t + (a.retard || 0), 0),
      capital: restants.reduce((t, x) => t + (typeof x.capital === 'number' ? x.capital : 0), 0),
    };
  }

  // ── Fraîcheur des sources ──────────────────────────────────────────────────
  function sources({ syntheses, mesures, revenus, suivi, connexions, bases } = {}, { jour = aujourdhui() } = {}) {
    const c = connexions || {}, b = bases || {};
    const der = (src) => (mesures || []).filter((m) => m.source === src && valide(m.date)).map((m) => m.date).sort().pop() || null;
    const etat = (date, max, branche = true) => (!branche ? 'eteint' : !date ? 'attente' : jours(date, jour) <= max ? 'ok' : 'vieux');
    const rapport = (syntheses || []).map((s) => s.date).filter(valide).sort().pop() || null;
    const payhip = (revenus || []).filter((r) => /payhip/i.test(String(r.source || '')) && valide(r.date)).map((r) => r.date).sort().pop() || null;
    const gh = suivi && suivi.lu_le ? String(suivi.lu_le).slice(0, 10) : null;
    const ghErreurs = suivi && Array.isArray(suivi.depots) ? suivi.depots.filter((d) => d.erreur).length : 0;
    return [
      { cle: 'rapport', nom: 'Rapport du matin', date: rapport, etat: etat(rapport, 1) },
      { cle: 'plausible', nom: 'Plausible (audience du jour)', date: der('Plausible'), etat: b.mesures === 'erreur' ? 'erreur' : etat(der('Plausible'), 2, !!c.plausible) },
      { cle: 'hebdo', nom: 'Relevé hebdomadaire KitVital', date: der('Relevé hebdomadaire'), etat: etat(der('Relevé hebdomadaire'), 8) },
      { cle: 'payhip', nom: 'Payhip (ventes en direct)', date: payhip, etat: b.revenus === 'erreur' ? 'erreur' : c.payhip ? 'ok' : 'eteint', note: c.payhip ? (payhip ? 'dernière vente reçue' : 'aucune vente reçue') : '' },
      { cle: 'github', nom: 'GitHub (dépôts des projets)', date: gh, etat: !c.github ? 'eteint' : ghErreurs ? 'erreur' : etat(gh, 1), note: ghErreurs ? `${ghErreurs} dépôt${ghErreurs > 1 ? 's' : ''} refusé${ghErreurs > 1 ? 's' : ''}` : '' },
      { cle: 'drive', nom: 'Dossier de dépôt Drive (KDP, Amazon)', date: der('Dépôt Drive'), etat: etat(der('Dépôt Drive'), 35) },
    ];
  }

  // ── Revenus : encaissé et gagné non versé (07/12/2026) ─────────────────────
  // État d'une ligne de la base Revenus : « Encaissé », « Remboursé » (compté en négatif) ou
  // « Gagné (non versé) » (une commission gagnée qu'un partenaire n'a pas encore payée : pas un
  // encaissement). Une ligne sans État (journal du tableau de bord, anciennes lignes) est encaissée.
  const nombre = (v) => {
    const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[\s  ]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  function etatRevenu(r) {
    const e = String((r && r.etat) || '').toLowerCase();
    if (/non vers|^gagn/.test(e)) return 'gagne';
    if (/rembours/.test(e)) return 'rembourse';
    return 'encaisse';
  }
  const montantRevenu = (r) => { const n = nombre(r && r.montant); return etatRevenu(r) === 'rembourse' ? -Math.abs(n) : n; };
  // Tes propres achats (règle du porteur, 07/12/2026) : la ligne le dit dans son libellé ou sa note
  // (« achats du porteur »). C'était un test : ces lignes sont écartées de tous les montants et ne
  // donnent pas le premier euro (Amazon ne rémunère pas les achats par ses propres liens).
  const ACHAT_PORTEUR = /achats?\s+du\s+porteur|propres\s+achats/i;
  const achatDuPorteur = (r) => !!r && (r.porteur === true || ACHAT_PORTEUR.test([r.libelle, r.note].filter(Boolean).join(' ')));
  const centimes = (x) => Math.round(x * 100) / 100;

  // Revenus au total, par projet et par mois (règle du porteur, 07/12/2026) :
  // - gagne_total, le chiffre mis en avant : tout ce qui est gagné, versé ou pas encore ;
  // - encaisse, le versé (Encaissé, Remboursé en négatif), montré en petit ;
  // - gagne, la part gagnée pas encore versée (État « Gagné (non versé) »).
  // Une commission passe de « Gagné (non versé) » à « Encaissé » à son versement : la même ligne,
  // jamais deux, donc l'addition ne compte rien deux fois.
  // Premier euro : une ligne « Encaissé » positive, ou une ligne « Gagné (non versé) » positive.
  // Les lignes de tes propres achats sont écartées partout.
  function syntheseRevenus(revenus, { jour = aujourdhui() } = {}) {
    const d30 = ajouterJours(jour, -30), d60 = ajouterJours(jour, -60);
    const vide = () => ({ encaisse: 0, encaisse_30j: 0, encaisse_30j_prec: 0, gagne: 0, gagne_30j: 0, gagne_30j_prec: 0, lignes: 0, premier_euro: false });
    const total = vide(), parProjet = {}, parMois = new Map();
    let ecartees = 0;
    for (const r of revenus || []) {
      if (!r) continue;
      if (achatDuPorteur(r)) { ecartees++; continue; }
      const etat = etatRevenu(r), m = montantRevenu(r), d = String(r.date || '');
      const cle = etat === 'gagne' ? 'gagne' : 'encaisse';
      const cibles = [total];
      if (r.projet_id) cibles.push(parProjet[r.projet_id] || (parProjet[r.projet_id] = vide()));
      for (const c of cibles) {
        c.lignes++;
        c[cle] += m;
        if (d >= d30) c[cle + '_30j'] += m; else if (d >= d60) c[cle + '_30j_prec'] += m;
        if (etat !== 'rembourse' && m > 0) c.premier_euro = true;
      }
      if (/^\d{4}-\d{2}/.test(d)) {
        const k = d.slice(0, 7);
        const x = parMois.get(k) || { mois: k, encaisse: 0, gagne: 0 };
        x[cle] += m;
        parMois.set(k, x);
      }
    }
    const finir = (c) => {
      c.gagne_total = c.encaisse + c.gagne;
      c.gagne_total_30j = c.encaisse_30j + c.gagne_30j;
      c.gagne_total_30j_prec = c.encaisse_30j_prec + c.gagne_30j_prec;
      for (const k of Object.keys(c)) if (typeof c[k] === 'number') c[k] = centimes(c[k]);
      return c;
    };
    finir(total);
    Object.values(parProjet).forEach(finir);
    return {
      ...total,
      lignes_ecartees: ecartees,
      par_projet: parProjet,
      projets_premier_euro: Object.keys(parProjet).filter((id) => parProjet[id].premier_euro),
      mois: [...parMois.values()].map((x) => { x.total = x.encaisse + x.gagne; for (const k of ['encaisse', 'gagne', 'total']) x[k] = centimes(x[k]); return x; })
        .sort((a, b) => a.mois.localeCompare(b.mois)),
    };
  }

  // ── Revenus : journal du tableau de bord + base Notion « Revenus », sans doublon ──
  // Une ligne Notion est déjà dans le journal si sa référence y figure, ou si une ligne du journal
  // a la même date, le même projet et le même montant (appariement un pour un). L'État vient de la
  // base Notion, qui fait foi (07/12/2026), même quand la ligne est déjà dans le journal.
  function fusionnerRevenus(journal, notion, projets) {
    const nom = nomDe(projets);
    const base = (journal || []).map((r) => ({ ...r }));
    const libres = base.map(() => true);
    const sortie = base.slice();
    for (const r of notion || []) {
      if (!r || !valide(r.date) || typeof r.montant !== 'number') continue;
      let i = r.ref ? base.findIndex((x, k) => libres[k] && String(x.note || '').includes(r.ref)) : -1;
      if (i < 0) i = base.findIndex((x, k) => libres[k] && x.date === r.date && x.projet_id === r.projet_id && Math.abs(Number(String(x.montant).replace(',', '.')) - r.montant) < 0.005);
      if (i >= 0) {
        libres[i] = false;
        if (r.etat) base[i].etat = r.etat;
        if (achatDuPorteur(r)) base[i].porteur = true;
        continue;
      }
      sortie.push({ date: r.date, projet_id: r.projet_id, projet: nom(r.projet_id), montant: r.montant, type: r.type || '', note: [r.libelle, r.ref].filter(Boolean).join(' · '),
        source: r.source || 'Notion', etat: r.etat || 'Encaissé', porteur: achatDuPorteur(r) });
    }
    return sortie.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  // ── Audience des sites : deuxième indicateur après le revenu ───────────────
  // Source : l'historique Plausible du relais (/audience, jour par jour) ; à défaut, les relevés
  // quotidiens de la base Mesures (Visites 30 j, 7 j et leurs périodes précédentes).
  // Jours complets seulement (jusqu'à hier) : la journée en cours est mise à part.
  const BRUIT = 10; // sous 10 visites sur les deux périodes comparées, une variation ne dit rien
  const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const jourCourt = (d) => (valide(d) ? `${+d.slice(8, 10)} ${MOIS_COURT[+d.slice(5, 7) - 1]}` : '—');
  const moisLong = (d) => (valide(d) ? `${MOIS_FR[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '—');
  const entier = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const pctFr = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + String(Math.abs(Math.round(x * 100))) + ' %';

  function variation(a, b) {
    if (typeof a !== 'number' || typeof b !== 'number') return null;
    const pct = b > 0 ? (a - b) / b : null;
    const sens = Math.max(a, b) < BRUIT ? 'faible' : b === 0 ? 'nouveau' : Math.abs(pct) < 0.05 ? 'stable' : pct > 0 ? 'hausse' : 'baisse';
    return { actuel: a, precedent: b, ecart: a - b, pct, sens };
  }
  const PERIODES = { 30: ['aux 30 jours précédents', 'les 30 jours précédents'], 7: ['à la semaine précédente', 'la semaine précédente'] };
  const phraseVariation = (v, duree) => {
    if (!v) return '';
    const [rapport, avant] = PERIODES[duree];
    if (v.sens === 'faible') return ' (trop peu de visites pour parler de progression)';
    if (v.sens === 'nouveau') return `, contre aucune ${avant}`;
    if (v.sens === 'stable') return `, stable par rapport ${rapport} (${entier(v.precedent)})`;
    return `, ${pctFr(v.pct)} par rapport ${rapport} (${entier(v.precedent)})`;
  };
  // Pente des moindres carrés d'une série de nombres (par pas).
  const pente = (ys) => {
    const n = ys.length;
    if (n < 2) return 0;
    const mx = (n - 1) / 2, my = ys.reduce((t, y) => t + y, 0) / n;
    let num = 0, den = 0;
    ys.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) * (i - mx); });
    return den ? num / den : 0;
  };

  function siteDepuisJours(s, jour) {
    const hier = ajouterJours(jour, -1);
    const par = new Map((s.jours || []).filter((x) => x && valide(x.date)).map((x) => [x.date, x]));
    const val = (n, cle = 'visites') => { const x = par.get(ajouterJours(jour, -n)); return x ? Number(x[cle]) || 0 : 0; };
    const somme = (de, a, cle) => { let t = 0; for (let n = de; n >= a; n--) t += val(n, cle); return t; };
    const premier = [...par.keys()].sort()[0] || hier;
    const profondeur = Math.max(0, jours(premier, jour)); // nombre de jours complets connus
    const serie = [];
    for (let n = Math.min(90, profondeur); n >= 1; n--) {
      const d = ajouterJours(jour, -n);
      const x = par.get(d) || {};
      serie.push({ date: d, visites: Number(x.visites) || 0, visiteurs: Number(x.visiteurs) || 0, pages: Number(x.pages) || 0 });
    }
    serie.forEach((x, i) => { x.moyenne = i >= 6 ? serie.slice(i - 6, i + 1).reduce((t, y) => t + y.visites, 0) / 7 : null; });
    const v30 = somme(30, 1), v7 = somme(7, 1);
    const v30p = profondeur >= 60 ? somme(60, 31) : null, v7p = profondeur >= 14 ? somme(14, 8) : null;
    // Tendance : pente des visites par jour sur 4 semaines, rapportée à la moyenne, par semaine.
    const quatre = serie.slice(-28).map((x) => x.visites);
    const moy = quatre.length ? quatre.reduce((t, y) => t + y, 0) / quatre.length : 0;
    const total28 = quatre.reduce((t, y) => t + y, 0);
    const parSemaine = moy > 0 && quatre.length >= 14 ? (pente(quatre) * 7) / moy : null;
    const tendance = { pct_semaine: parSemaine, sens: quatre.length < 14 ? 'court' : total28 < 2 * BRUIT ? 'faible' : parSemaine === null ? 'stable' : parSemaine > 0.05 ? 'hausse' : parSemaine < -0.05 ? 'baisse' : 'stable' };
    // Cumul glissant sur 30 jours, jour après jour (pour la projection vers une cible).
    const cumul = [];
    for (let n = 28; n >= 1; n--) if (profondeur >= n + 29) { let t = 0; for (let k = n; k < n + 30; k++) t += val(k); cumul.push(t); }
    const meilleur = serie.slice(-30).reduce((m, x) => (x.visites > (m ? m.visites : 0) ? x : m), null);
    const aujourdhuiEnCours = par.get(jour) ? Number(par.get(jour).visites) || 0 : null;
    return { v30, v30p, v7, v7p, visiteurs30: somme(30, 1, 'visiteurs'), pages30: somme(30, 1, 'pages'), serie, tendance, cumul, meilleur, aujourdhui: aujourdhuiEnCours, dernier_jour: hier, profondeur };
  }

  function siteDepuisMesures(projet, mesures) {
    const siennes = (mesures || []).filter((m) => m && m.projet_id === projet && m.source === 'Plausible' && valide(m.date) && typeof m.valeur === 'number')
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!siennes.length) return null;
    const der = (ind) => { const l = siennes.filter((m) => m.indicateur === ind); return l.length ? l[l.length - 1] : null; };
    const v30 = der('Visites 30 j');
    if (!v30) return null;
    const meme = (ind) => { const m = der(ind); return m && m.date === v30.date ? m.valeur : null; };
    const serie = siennes.filter((m) => m.indicateur === 'Visites (jour)').map((m) => ({ date: m.date, visites: m.valeur, visiteurs: null, pages: null, moyenne: null }));
    return { v30: v30.valeur, v30p: meme('Visites 30 j (préc.)'), v7: meme('Visites 7 j'), v7p: meme('Visites 7 j (préc.)'), visiteurs30: meme('Visiteurs 30 j'), pages30: meme('Pages vues 30 j'),
      serie, tendance: { pct_semaine: null, sens: 'court' }, cumul: [], meilleur: null, aujourdhui: null, dernier_jour: ajouterJours(v30.date, -1), profondeur: 0, releve_le: v30.date };
  }

  function audience({ audience: a, mesures, projets, sites: config } = {}, { jour = aujourdhui() } = {}) {
    const fiches = new Map((projets || []).map((p) => [p.id, p]));
    const nomProjet = (id) => { const p = fiches.get(id); return p ? p.nom_court || p.projet : id; };
    // Liste et ordre des sites : ceux du relais (ordre de PLAUSIBLE_SITES), sinon ceux de l'historique.
    const declares = (Array.isArray(config) ? config : []).filter((x) => x && typeof x === 'object' && x.site);
    const lus = a && Array.isArray(a.sites) ? a.sites : [];
    const liste = declares.length ? declares.map((d) => ({ ...d, ...(lus.find((x) => x.site === d.site) || {}) })) : lus.slice();
    if (!liste.length) {
      // Sans relais : les projets qui ont des relevés Plausible dans Mesures.
      [...new Set((mesures || []).filter((m) => m && m.source === 'Plausible').map((m) => m.projet_id))].filter(Boolean).forEach((p) => liste.push({ site: p, projet: p }));
    }
    const sites = liste.map((s, ordre) => {
      const viaJours = Array.isArray(s.jours) && s.jours.length && !s.erreur;
      const st = viaJours ? siteDepuisJours(s, jour) : siteDepuisMesures(s.projet, mesures);
      const nom = s.site;
      const base = { site: s.site, projet: s.projet || null, rattache: s.rattache || null, nom, ordre,
        projet_nom: s.projet && fiches.has(s.projet) ? nomProjet(s.projet) : null, rattache_nom: s.rattache ? nomProjet(s.rattache) : null,
        source: viaJours ? 'plausible' : st ? 'mesures' : null, erreur: s.erreur || null,
        sources: Array.isArray(s.sources) ? s.sources : [], pages: Array.isArray(s.pages) ? s.pages : [] };
      if (!st) return { ...base, v30: null, v30p: null, v7: null, v7p: null, var30: null, var7: null, serie: [], tendance: null, analyse: [`${nom} : pas encore de mesure d'audience${s.erreur ? ' (' + s.erreur + ')' : ''}.`] };
      const fiche = s.projet ? fiches.get(s.projet) : null;
      let cible = null;
      if (fiche && typeof fiche.cible === 'number' && /visite/i.test(String(fiche.indicateur_cle || ''))) {
        const c = { valeur: fiche.cible, progression: fiche.cible > 0 ? Math.min(1, st.v30 / fiche.cible) : 1, projection: null, horizon: null };
        const p = pente(st.cumul);
        if (st.v30 >= fiche.cible) c.horizon = 'atteinte';
        else if (st.cumul.length < 14) c.horizon = null;
        else if (p > 0) { const n = Math.ceil((fiche.cible - st.v30) / p); if (n <= 3 * 365) c.projection = ajouterJours(st.dernier_jour, n); else c.horizon = 'au-delà de 3 ans'; }
        else c.horizon = 'pas de progression';
        cible = c;
      }
      const var30 = variation(st.v30, st.v30p), var7 = variation(st.v7, st.v7p);
      const analyse = [`${nom} : ${entier(st.v30)} visite${st.v30 > 1 ? 's' : ''} sur 30 jours${phraseVariation(var30, 30)}.`];
      if (typeof st.v7 === 'number') analyse.push(`Sur 7 jours : ${entier(st.v7)}${phraseVariation(var7, 7)}.`);
      const t = st.tendance;
      if (t && t.sens === 'hausse') analyse.push(`Tendance sur 4 semaines : en hausse, environ ${pctFr(t.pct_semaine)} par semaine.`);
      else if (t && t.sens === 'baisse') analyse.push(`Tendance sur 4 semaines : en baisse, environ ${pctFr(t.pct_semaine)} par semaine.`);
      else if (t && t.sens === 'stable') analyse.push('Tendance sur 4 semaines : stable.');
      else if (t && t.sens === 'faible') analyse.push('Tendance sur 4 semaines : trop peu de visites pour en dégager une.');
      if (st.meilleur && st.meilleur.visites > 0) analyse.push(`Meilleur jour sur 30 jours : le ${jourCourt(st.meilleur.date)} (${entier(st.meilleur.visites)} visite${st.meilleur.visites > 1 ? 's' : ''}).`);
      const src = base.sources[0], pg = base.pages[0];
      if (src || pg) analyse.push([src ? `Principale source : ${src.nom}` : '', pg ? `page la plus vue : ${pg.chemin}` : ''].filter(Boolean).join(' ; ') + '.');
      if (cible) {
        const ou = cible.horizon === 'atteinte' ? 'atteinte' : cible.projection ? `à ce rythme, atteinte vers ${moisLong(cible.projection)}` : cible.horizon ? `à ce rythme : ${cible.horizon}` : 'projection dès 6 semaines d’historique';
        analyse.push(`Cible de ${entier(cible.valeur)} visites sur 30 jours : ${Math.round(cible.progression * 100)} % atteints, ${ou}.`);
      }
      if (s.rattache) analyse.push(`Rattaché à la fiche ${base.rattache_nom}.`);
      return { ...base, ...st, var30, var7, cible, analyse };
    });
    // Portefeuille : somme des sites mesurés.
    const mesures30 = sites.filter((s) => typeof s.v30 === 'number');
    const somme = (cle) => (mesures30.length && mesures30.every((s) => typeof s[cle] === 'number') ? mesures30.reduce((t, s) => t + s[cle], 0) : null);
    const total = { v30: somme('v30'), v30p: somme('v30p'), v7: somme('v7'), v7p: somme('v7p'), aujourdhui: somme('aujourdhui') };
    total.var30 = variation(total.v30, total.v30p);
    total.var7 = variation(total.v7, total.v7p);
    mesures30.forEach((s) => { s.part = total.v30 > 0 ? s.v30 / total.v30 : null; });
    const dates = [...new Set(sites.flatMap((s) => (s.source === 'plausible' ? s.serie.map((x) => x.date) : [])))].sort();
    total.serie = dates.map((d) => ({ date: d, visites: sites.reduce((t, s) => t + ((s.serie.find((x) => x.date === d) || {}).visites || 0), 0) }));
    total.serie.forEach((x, i) => { x.moyenne = i >= 6 ? total.serie.slice(i - 6, i + 1).reduce((t, y) => t + y.visites, 0) / 7 : null; });
    const analyse = [];
    if (typeof total.v30 === 'number') {
      analyse.push(`${entier(total.v30)} visite${total.v30 > 1 ? 's' : ''} sur 30 jours sur ${mesures30.length} site${mesures30.length > 1 ? 's' : ''}${phraseVariation(total.var30, 30)}.`);
      // Sites sans aucune visite la période d'avant (lancés entre-temps) : la hausse du total vient d'eux ;
      // on donne aussi la variation à périmètre constant.
      const nouveaux = mesures30.filter((s) => s.var30 && s.var30.sens === 'nouveau');
      const anciens = mesures30.filter((s) => typeof s.v30p === 'number' && s.v30p > 0);
      total.nouveaux = nouveaux.map((s) => s.nom);
      total.var30_constant = nouveaux.length && anciens.length ? variation(anciens.reduce((t, s) => t + s.v30, 0), anciens.reduce((t, s) => t + s.v30p, 0)) : null;
      const apport = nouveaux.reduce((t, s) => t + s.v30, 0);
      const hausse = typeof total.v30p === 'number' ? total.v30 - total.v30p : null;
      total.lancement_domine = !!(nouveaux.length && hausse > 0 && apport >= hausse / 2);
      if (nouveaux.length) {
        const noms = nouveaux.map((s) => s.nom).join(' et ');
        const k = total.var30_constant;
        const pl = nouveaux.length > 1;
        analyse.push(`${noms} ${pl ? "n'avaient" : "n'avait"} aucune visite les 30 jours précédents`
          + (total.lancement_domine ? ` : la hausse du total vient d'abord de ${pl ? 'leur' : 'son'} lancement.` : ` ; ${pl ? 'ils apportent' : 'il apporte'} ${entier(apport)} visite${apport > 1 ? 's' : ''}.`)
          + (k ? ` À périmètre constant (${anciens.map((s) => s.nom).join(', ')}) : ${entier(k.actuel)} visites${k.sens === 'faible' ? ', volume trop faible pour conclure' : k.sens === 'stable' ? `, stable (${entier(k.precedent)})` : `, ${pctFr(k.pct)} (${entier(k.precedent)})`}.` : ''));
      }
      const tete = mesures30.slice().sort((x, y) => y.v30 - x.v30)[0];
      if (tete && mesures30.length > 1 && total.v30 > 0) analyse.push(`${tete.nom} en apporte ${Math.round(tete.part * 100)} %.`);
      const lisibles = mesures30.length > 1 ? mesures30.filter((s) => s.var30 && (s.var30.sens === 'hausse' || s.var30.sens === 'baisse')) : [];
      const haut = lisibles.filter((s) => s.var30.sens === 'hausse').sort((x, y) => y.var30.pct - x.var30.pct)[0];
      const bas = lisibles.filter((s) => s.var30.sens === 'baisse').sort((x, y) => x.var30.pct - y.var30.pct)[0];
      if (haut) analyse.push(`Plus forte progression : ${haut.nom} (${pctFr(haut.var30.pct)}).`);
      if (bas) analyse.push(`En recul : ${bas.nom} (${pctFr(bas.var30.pct)}).`);
    }
    const via = sites.some((s) => s.source === 'plausible') ? 'plausible' : sites.some((s) => s.source === 'mesures') ? 'mesures' : null;
    return { source: via, jour, dernier_jour: ajouterJours(jour, -1), sites, total, analyse, lu_le: (a && a.lu_le) || null };
  }

  // ── Briefing : alertes nouvelles, projet de chaque ligne, filtres (07/12/2026) ──
  // Texte réduit à ses lettres et chiffres, sans accents ni majuscules : « Vidéos IA » → « videos ia ».
  const plat = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const COMPTEUR = /\(\s*(\d+)\s*(?:e|er|ème)?\s*jour\s*\)/i;
  const COMPTEURS = /\(\s*\d+\s*(?:e|er|ème)?\s*jour\s*\)/gi;
  // Compteur « (3e jour) » d'une alerte : 3 ; null sans compteur.
  const jourAlerte = (s) => { const m = COMPTEUR.exec(String(s || '')); return m ? Number(m[1]) : null; };
  // En-tête d'une alerte : le texte avant le premier « : » (« Échéances, KitVital »), compteur ignoré.
  const enteteAlerte = (s) => {
    const t = String(s || '').replace(COMPTEURS, ' ');
    const i = t.indexOf(':');
    return plat(i > 0 ? t.slice(0, i) : t);
  };
  // Alertes nouvelles depuis le rapport précédent : comparées par leur en-tête, pas mot à mot (une
  // reformulation ne compte pas comme nouvelle). Une alerte qui porte un compteur de 2 jours ou plus
  // n'est jamais nouvelle, même si son en-tête a changé (« Vidéos IA, échéances » → « Échéances, Scene Comet »).
  function alertesNouvelles(actuelles, precedentes) {
    if (precedentes === null || precedentes === undefined) return new Set();
    const avant = new Set(String(precedentes).split(/\n+/).map(enteteAlerte).filter(Boolean));
    return new Set(String(actuelles || '').split(/\n+/).map((s) => s.trim())
      .filter((s) => s && !avant.has(enteteAlerte(s)) && !((jourAlerte(s) || 1) > 1)));
  }

  // Repères de chaque projet pour le retrouver dans une ligne : son nom, son nom court, son
  // identifiant, son nom sans parenthèse (« Growth Hiring (reprise) » → « Growth Hiring ») et ses
  // anciens noms ({ 'videos-ia': ['Vidéos IA'] }). « Pilotage » (l'outil lui-même) a les siens.
  const MOTIFS_PILOTAGE = ['pilotage', 'geri', 'larmina'];
  function reperesProjets(projets, anciens = {}) {
    const r = (projets || []).filter((p) => p && p.id).map((p) => {
      const noms = [p.projet, p.nom_court, p.id, String(p.projet || '').replace(/\([^)]*\)/g, ' '), ...((anciens && Array.isArray(anciens[p.id])) ? anciens[p.id] : [])];
      return { id: p.id, nom: p.nom_court || p.projet || p.id, motifs: [...new Set(noms.map(plat).filter((m) => m.length >= 3))] };
    });
    if (!r.some((x) => x.id === 'pilotage')) r.push({ id: 'pilotage', nom: 'Pilotage', motifs: MOTIFS_PILOTAGE.slice() });
    return r;
  }
  // Projets cités par une ligne, dans l'ordre où elle les nomme ; une ligne sans projet va sous « pilotage ».
  function projetsDeLigne(texte, reperes) {
    const t = ` ${plat(texte)} `;
    const vus = [];
    for (const r of reperes || []) {
      const pos = Math.min(...r.motifs.map((m) => { const i = t.indexOf(` ${m} `); return i < 0 ? Infinity : i; }));
      if (pos < Infinity) vus.push([pos, r.id]);
    }
    return vus.length ? vus.sort((a, b) => a[0] - b[0]).map((x) => x[1]) : ['pilotage'];
  }
  // « KitVital : la page… » → « La page… » quand l'étiquette du projet est déjà affichée devant.
  function sansNomEnTete(texte, repere) {
    const t = String(texte || '');
    const m = /^([^:,;]{2,60}?)\s*[:,]\s+(?=\S)/.exec(t);
    if (!m || !repere || !repere.motifs.includes(plat(m[1]))) return t;
    const reste = t.slice(m[0].length);
    return reste.charAt(0).toUpperCase() + reste.slice(1);
  }

  // Lignes du briefing (une par retour à la ligne), avec leur rang, leurs projets et, pour les
  // alertes, « nouvelle » et le compteur de jours.
  function lignesBriefing(synthese, precedente, reperes) {
    const lignes = (v) => String(v || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const s = synthese || {};
    const nouvelles = alertesNouvelles(s.alertes, precedente ? precedente.alertes : null);
    const fab = (texte, i) => ({ texte, n: i + 1, projets: projetsDeLigne(texte, reperes) });
    return {
      changements: lignes(s.changements).map(fab),
      arbitrages: lignes(s.arbitrages).map(fab),
      alertes: lignes(s.alertes).map((t, i) => ({ ...fab(t, i), nouveau: nouvelles.has(t), jour: jourAlerte(t) })),
    };
  }
  // Nombre de lignes par projet (une ligne qui cite deux projets compte pour chacun).
  function compterProjets(lignes) {
    const c = new Map();
    for (const l of lignes || []) for (const id of l.projets || []) c.set(id, (c.get(id) || 0) + 1);
    return c;
  }
  const garderProjet = (projet) => (l) => !projet || (l.projets || []).includes(projet);
  // Points d'attention : nouvelles seulement, ordre du rapport ou ancienneté (compteur « Ne jour »).
  function trierAlertes(alertes, { nouvelles = false, tri = 'rapport' } = {}) {
    const a = (alertes || []).filter((x) => !nouvelles || x.nouveau);
    if (tri === 'anciennete') a.sort((x, y) => (y.jour || 1) - (x.jour || 1) || x.n - y.n);
    return a;
  }

  // Ta liste : projet, qui, en retard seulement, recherche dans le texte (tous les mots, sans accents).
  // « sauf » ignore un des filtres (pour compter les lignes de chaque puce).
  function filtrerListe(l, { projet = '', qui = 'Toi', retard = false, recherche = '' } = {}, sauf = '') {
    const mots = plat(recherche).split(' ').filter(Boolean);
    return (l || []).filter((a) => (sauf === 'projet' || !projet || (a.projet_id || 'pilotage') === projet)
      && (sauf === 'qui' || !qui || qui === 'Tout' || a.qui === qui)
      && (sauf === 'retard' || !retard || a.retard > 0)
      && (!mots.length || ((t) => mots.every((m) => t.includes(m)))(plat([a.ref, a.titre, a.projet_nom, a.ou, a.impact, a.qui, a.source].filter(Boolean).join(' ')))));
  }
  function facettesListe(l, filtres = {}) {
    const compte = (xs, cle) => { const c = new Map(); for (const a of xs) { const k = cle(a); c.set(k, (c.get(k) || 0) + 1); } return c; };
    return {
      projets: compte(filtrerListe(l, filtres, 'projet'), (a) => a.projet_id || 'pilotage'),
      qui: compte(filtrerListe(l, filtres, 'qui'), (a) => a.qui || ''),
      retard: filtrerListe(l, filtres, 'retard').filter((a) => a.retard > 0).length,
      affichees: filtrerListe(l, filtres).length,
    };
  }

  // ── Plan et actions à venir (page « Plan et actions » du site) ───────────────
  // Jalons de la base « Jalons » : un jour (jalon), un début et une fin (période), une phase
  // « En cours » sans fin datée, ou rien (pas encore daté).
  const RANG_DECISION = { 'Accélérer': 0, 'Maintenir': 1, 'À arbitrer': 2, 'Mettre en pause': 4, 'Arrêter': 5 };
  const rangDecision = (d) => (d in RANG_DECISION ? RANG_DECISION[d] : 3);
  const lundi = (d) => ajouterJours(d, -((new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay() + 6) % 7));
  const parDebut = (a, b) => String(a.debut || '').localeCompare(String(b.debut || '')) || String(a.titre).localeCompare(String(b.titre));

  // Vue macro : une ligne par projet, sur « semaines » semaines à partir du lundi de la semaine en cours.
  // Un projet Actif ou Accéléré a toujours sa ligne ; les autres seulement s'ils ont des jalons.
  function plan(projets, jalons, actions, { jour = aujourdhui(), semaines = 13 } = {}) {
    const debut = lundi(jour), fin = ajouterJours(debut, semaines * 7 - 1);
    const nom = nomDe(projets);
    const parProjet = new Map();
    for (const j of jalons || []) {
      if (!j || !j.titre || !j.projet_id || j.etat === 'Abandonné') continue;
      if (!parProjet.has(j.projet_id)) parProjet.set(j.projet_id, []);
      parProjet.get(j.projet_id).push(j);
    }
    const aFaire = new Map();
    for (const a of actions || []) if (a && a.statut === 'À faire' && a.projet_id) aFaire.set(a.projet_id, (aFaire.get(a.projet_id) || 0) + 1);
    const couloirs = [], autres = [];
    for (const p of projets || []) {
      if (!p || !p.id || p.statut === 'Arrêté' || p.decision === 'Arrêter') continue;
      const av = Number(p.avancement);
      const c = {
        id: p.id, nom: nom(p.id), decision: p.decision || null, statut: p.statut || null, etape: p.etape || null,
        avancement: p.avancement !== null && p.avancement !== undefined && p.avancement !== '' && Number.isFinite(av) ? av : null,
        prochaine_etape: p.prochaine_etape || '', actions: aFaire.get(p.id) || 0,
        periodes: [], jalons: [], phases: [], sans_date: [], au_dela: [],
      };
      for (const j of parProjet.get(p.id) || []) {
        const d = valide(j.debut) ? j.debut : null, f = valide(j.fin) && valide(j.debut) && j.fin >= j.debut ? j.fin : null;
        const e = { id: j.id || null, titre: j.titre, etat: j.etat || 'À venir', debut: d, fin: f, source: j.source || '', note: j.note || '', url: j.url || null };
        if (d && f) {
          if (f >= debut && d <= fin) c.periodes.push(e);
          else if (d > fin && e.etat !== 'Fait') c.au_dela.push(e);
        } else if (e.etat === 'En cours') c.phases.push(e);
        else if (d) {
          if (d >= debut && d <= fin) c.jalons.push(e);
          else if (d > fin && e.etat !== 'Fait') c.au_dela.push(e);
        } else if (e.etat !== 'Fait') c.sans_date.push(e);
      }
      for (const k of ['periodes', 'jalons', 'phases', 'au_dela']) c[k].sort(parDebut);
      const visible = c.periodes.length + c.jalons.length + c.phases.length + c.sans_date.length + c.au_dela.length > 0;
      (p.statut === 'Actif' || p.statut === 'Accéléré' || visible ? couloirs : autres).push(c);
    }
    const ordre = (a, b) => rangDecision(a.decision) - rangDecision(b.decision) || (b.avancement ?? -1) - (a.avancement ?? -1) || String(a.nom).localeCompare(String(b.nom));
    couloirs.sort(ordre);
    autres.sort(ordre);
    return { jour, debut, fin, jours: semaines * 7, semaines: Array.from({ length: semaines }, (_, k) => ajouterJours(debut, 7 * k)), couloirs, autres };
  }

  // Vue micro : les actions datées et les jalons, du retard à « plus tard » ; puis les actions sans date.
  function fil(actions, jalons, projets, { jour = aujourdhui() } = {}) {
    const nom = nomDe(projets);
    const l = liste(actions, projets, { jour });
    const items = [];
    for (const a of l) if (valide(a.echeance)) items.push({ ...a, type: 'action', date: a.echeance });
    for (const j of jalons || []) {
      if (!j || !j.titre || j.etat === 'Abandonné' || j.etat === 'Fait') continue;
      const base = { type: 'jalon', id: j.id || null, titre: j.titre, projet_id: j.projet_id || null, projet_nom: nom(j.projet_id), etat: j.etat || 'À venir', url: j.url || null, source: j.source || '', note: j.note || '' };
      if (valide(j.debut) && valide(j.fin) && j.fin >= j.debut) {
        if (j.debut >= jour) items.push({ ...base, date: j.debut, fin: j.fin, moment: 'debut' });
        else if (j.fin >= jour) items.push({ ...base, date: j.fin, debut: j.debut, moment: 'fin' });
      } else if (valide(j.debut) && j.debut >= jour && j.etat !== 'En cours') items.push({ ...base, date: j.debut, moment: 'jour' });
    }
    const dimanche = ajouterJours(lundi(jour), 6), lundiSuivant = ajouterJours(dimanche, 1), dimancheSuivant = ajouterJours(dimanche, 7);
    const groupes = [
      { cle: 'retard', titre: 'En retard', items: [] },
      { cle: 'auj', titre: 'Aujourd’hui', du: jour, items: [] },
      { cle: 'demain', titre: 'Demain', du: ajouterJours(jour, 1), items: [] },
      { cle: 'semaine', titre: 'Cette semaine', du: ajouterJours(jour, 2), au: dimanche, items: [] },
      { cle: 'prochaine', titre: 'Semaine prochaine', du: lundiSuivant, au: dimancheSuivant, items: [] },
      { cle: 'plus_tard', titre: 'Plus tard', du: ajouterJours(dimancheSuivant, 1), items: [] },
    ];
    const g = Object.fromEntries(groupes.map((x) => [x.cle, x]));
    for (const it of items) {
      const n = jours(jour, it.date);
      if (it.type === 'action' && it.retard > 0) g.retard.items.push(it);
      else if (n < 0) continue;
      else if (n === 0) g.auj.items.push(it);
      else if (n === 1) g.demain.items.push(it);
      else if (it.date <= dimanche) g.semaine.items.push(it);
      else if (it.date <= dimancheSuivant) g.prochaine.items.push(it);
      else g.plus_tard.items.push(it);
    }
    const parImpact = (x, y) => (QUI[x.qui] ?? 3) - (QUI[y.qui] ?? 3) || (IMPACT[x.impact] ?? 4) - (IMPACT[y.impact] ?? 4);
    g.retard.items.sort((x, y) => y.retard - x.retard || parImpact(x, y) || String(x.titre).localeCompare(String(y.titre)));
    for (const x of groupes.slice(1)) x.items.sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? 0 : a.type === 'action' ? -1 : 1) || parImpact(a, b) || String(a.titre).localeCompare(String(b.titre)));
    const sansDate = new Map();
    for (const a of l) {
      if (valide(a.echeance)) continue;
      const k = a.projet_id || '';
      if (!sansDate.has(k)) sansDate.set(k, { projet_id: a.projet_id || null, projet_nom: a.projet_nom, actions: [] });
      sansDate.get(k).actions.push(a);
    }
    const sans_date = [...sansDate.values()].sort((a, b) => b.actions.length - a.actions.length || String(a.projet_nom).localeCompare(String(b.projet_nom)));
    const dans7 = items.filter((it) => it.type === 'action' && !(it.retard > 0) && jours(jour, it.date) >= 1 && jours(jour, it.date) <= 7).length;
    const prochain = items.filter((it) => it.type === 'jalon' && it.moment !== 'fin' && it.date >= jour).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
    return {
      jour, groupes: groupes.filter((x) => x.items.length), sans_date,
      resume: {
        total: l.length, en_retard: g.retard.items.length, aujourdhui: g.auj.items.filter((x) => x.type === 'action').length,
        sept_jours: dans7, sans_date: sans_date.reduce((t, x) => t + x.actions.length, 0),
        prochain_jalon: prochain ? { titre: prochain.titre, date: prochain.date, projet_nom: prochain.projet_nom, dans: jours(jour, prochain.date) } : null,
      },
    };
  }

  // ── Backlog (09/12/2026) : type, priorité et dépendances des actions, projet par projet ─────────
  // Base Actions : Type (six valeurs, servi sous le nom « typologie » : « type » distingue déjà une
  // action d'un jalon dans le plan), Priorité (P1, P2, P3) et Attend (actions à faire avant celle-ci ;
  // Débloque, dans Notion, en est l'inverse). Une action attend encore tant qu'une de celles qu'elle
  // attend est « À faire » ; une action attendue déjà faite (lue sur 14 jours) compte comme levée, une
  // action attendue introuvable (faite il y a plus longtemps, abandonnée) n'est plus montrée.
  const TYPES = ['Stratégie', 'Commercial', 'Marketing', 'Dev', 'Tech', 'Admin'];
  const PRIORITES = ['P1', 'P2', 'P3'];
  const rangPrio = (p) => { const i = PRIORITES.indexOf(p); return i < 0 ? 3 : i; };
  const cleId = (id) => String(id || '').replace(/-/g, '').toLowerCase();
  const numRef = (r) => Number(String(r || '').replace(/\D/g, '')) || 1e9;

  function backlog(actions, projets, { jour = aujourdhui() } = {}) {
    const nom = nomDe(projets);
    const fiches = new Map((projets || []).map((p) => [p.id, p]));
    const l = liste(actions, projets, { jour });
    const connues = new Map((actions || []).filter((a) => a && a.id).map((a) => [cleId(a.id), a]));
    const ouvertes = new Map(l.filter((a) => a.id).map((a) => [cleId(a.id), a]));
    const resumeDe = (a, faite) => ({ id: a.id, ref: faite ? null : a.ref, titre: a.titre, projet_id: a.projet_id || 'pilotage', projet_nom: nom(a.projet_id || 'pilotage'), faite, le: faite ? a.faite || null : null });
    const items = l.map((a) => {
      const vus = new Set();
      const attend = [];
      for (const id of Array.isArray(a.attend) ? a.attend : []) {
        const k = cleId(id);
        if (!k || vus.has(k) || k === cleId(a.id)) continue;
        vus.add(k);
        const o = ouvertes.get(k), c = connues.get(k);
        if (o) attend.push(resumeDe(o, false));
        else if (c && c.statut === 'Fait') attend.push(resumeDe(c, true));
      }
      attend.sort((x, y) => Number(x.faite) - Number(y.faite) || numRef(x.ref) - numRef(y.ref));
      return {
        ...a,
        projet_id: a.projet_id || 'pilotage',
        projet_nom: nom(a.projet_id || 'pilotage'),
        typologie: TYPES.includes(a.typologie) ? a.typologie : null,
        priorite: PRIORITES.includes(a.priorite) ? a.priorite : null,
        attend,
        bloquee: attend.some((x) => !x.faite),
        debloque: [],
      };
    });
    const parCle = new Map(items.filter((a) => a.id).map((a) => [cleId(a.id), a]));
    for (const b of items) for (const x of b.attend) if (!x.faite && parCle.has(cleId(x.id))) parCle.get(cleId(x.id)).debloque.push(resumeDe(b, false));
    for (const a of items) a.debloque.sort((x, y) => numRef(x.ref) - numRef(y.ref));
    const ordre = (x, y) => rangPrio(x.priorite) - rangPrio(y.priorite) || Number(x.bloquee) - Number(y.bloquee) || y.retard - x.retard
      || (x.dans ?? 1e9) - (y.dans ?? 1e9) || y.debloque.length - x.debloque.length || (IMPACT[x.impact] ?? 4) - (IMPACT[y.impact] ?? 4) || numRef(x.ref) - numRef(y.ref);

    // Fils des dépendances : composantes reliées par « Attend » (actions ouvertes, et celles déjà faites
    // qu'une action ouverte attendait). Profondeur : 0 pour une action qui n'attend rien, sinon un de plus
    // que la plus profonde de celles qu'elle attend.
    const noeuds = new Map();
    const voisins = new Map();
    const relier = (u, v) => { for (const [p, q] of [[u, v], [v, u]]) { if (!voisins.has(p)) voisins.set(p, new Set()); voisins.get(p).add(q); } };
    const aretes = [];
    for (const a of items) {
      const k = cleId(a.id);
      if (!a.attend.length) continue;
      noeuds.set(k, a);
      for (const x of a.attend) {
        const kx = cleId(x.id);
        if (!noeuds.has(kx)) noeuds.set(kx, parCle.get(kx) || { ...x, etat_fait: true });
        relier(kx, k);
        aretes.push({ de: kx, vers: k });
      }
    }
    const profondeur = new Map();
    const prof = (k, pile = new Set()) => {
      if (profondeur.has(k)) return profondeur.get(k);
      if (pile.has(k)) return 0; // boucle dans Notion : on la coupe ici
      pile.add(k);
      const n = noeuds.get(k);
      const avant = n && Array.isArray(n.attend) && !n.etat_fait ? n.attend.map((x) => cleId(x.id)).filter((x) => noeuds.has(x)) : [];
      const d = avant.length ? 1 + Math.max(...avant.map((x) => prof(x, pile))) : 0;
      pile.delete(k);
      profondeur.set(k, d);
      return d;
    };
    const chaines = [];
    const vu = new Set();
    for (const k of noeuds.keys()) {
      if (vu.has(k)) continue;
      const comp = [];
      const file = [k];
      vu.add(k);
      while (file.length) {
        const u = file.shift();
        comp.push(u);
        for (const v of voisins.get(u) || []) if (!vu.has(v)) { vu.add(v); file.push(v); }
      }
      const ns = comp.map((c) => {
        const n = noeuds.get(c);
        const fait = !!n.etat_fait || n.faite === true;
        return { id: n.id, ref: fait ? null : n.ref, titre: n.titre, projet_id: n.projet_id || 'pilotage', projet_nom: n.projet_nom || nom(n.projet_id || 'pilotage'),
          priorite: fait ? null : n.priorite || null, etat: fait ? 'faite' : n.bloquee ? 'bloquee' : 'prete', profondeur: prof(c), cle: c };
      });
      ns.sort((x, y) => x.profondeur - y.profondeur || rangPrio(x.priorite) - rangPrio(y.priorite) || numRef(x.ref) - numRef(y.ref));
      const rangs = new Map();
      for (const n of ns) { n.rang = rangs.get(n.profondeur) || 0; rangs.set(n.profondeur, n.rang + 1); }
      const dans = new Set(comp);
      chaines.push({
        noeuds: ns,
        aretes: aretes.filter((e) => dans.has(e.de) && dans.has(e.vers)).map((e) => ({ de: e.de, vers: e.vers })),
        colonnes: Math.max(...ns.map((n) => n.profondeur)) + 1,
        lignes: Math.max(...[...rangs.values()]),
        projets: [...new Set(ns.map((n) => n.projet_id))],
      });
    }
    chaines.sort((a, b) => b.noeuds.length - a.noeuds.length || numRef(a.noeuds[0].ref) - numRef(b.noeuds[0].ref));

    // Un bloc par projet.
    const groupes = new Map();
    for (const a of items) {
      if (!groupes.has(a.projet_id)) groupes.set(a.projet_id, []);
      groupes.get(a.projet_id).push(a);
    }
    const blocs = [...groupes.entries()].map(([id, xs]) => {
      xs.sort(ordre);
      const f = fiches.get(id) || {};
      const par_type = {};
      for (const t of [...TYPES, '']) par_type[t] = { n: 0, p1: 0 };
      for (const a of xs) { const t = par_type[a.typologie || '']; t.n++; if (a.priorite === 'P1') t.p1++; }
      return {
        id, nom: nom(id), decision: f.decision || null, statut: f.statut || null,
        total: xs.length,
        p1: xs.filter((a) => a.priorite === 'P1').length,
        bloquees: xs.filter((a) => a.bloquee).length,
        en_retard: xs.filter((a) => a.retard > 0).length,
        par_type,
        actions: xs,
        chaines: chaines.filter((c) => c.projets.includes(id)),
      };
    });
    blocs.sort((a, b) => Number(a.id === 'pilotage') - Number(b.id === 'pilotage') || b.p1 - a.p1 || b.total - a.total || String(a.nom).localeCompare(String(b.nom)));
    const nonClassees = items.filter((a) => !a.typologie).length;
    return {
      jour,
      types: nonClassees ? [...TYPES, ''] : TYPES.slice(),
      priorites: PRIORITES.slice(),
      projets: blocs,
      chaines,
      resume: {
        total: items.length,
        projets: blocs.length,
        p1: items.filter((a) => a.priorite === 'P1').length,
        bloquees: items.filter((a) => a.bloquee).length,
        debloquantes: items.filter((a) => a.debloque.length).length,
        non_classees: nonClassees,
        sans_priorite: items.filter((a) => !a.priorite).length,
        entre_projets: aretes.filter((e) => { const a = noeuds.get(e.de), b = noeuds.get(e.vers); return a && b && (a.projet_id || 'pilotage') !== (b.projet_id || 'pilotage'); }).length,
      },
    };
  }

  // Filtres de la vue Backlog : type ('' = tous, '-' = non classé), priorité ('' = toutes, '-' = sans),
  // projet, actions bloquées seulement. Les blocs vides disparaissent ; les comptes restent ceux du filtre.
  function filtrerBacklog(b, { type = '', priorite = '', projet = '', bloquees = false } = {}) {
    const garde = (a) => (!type || (type === '-' ? !a.typologie : a.typologie === type))
      && (!priorite || (priorite === '-' ? !a.priorite : a.priorite === priorite))
      && (!bloquees || a.bloquee);
    return (b.projets || []).filter((p) => !projet || p.id === projet).map((p) => {
      const actions = p.actions.filter(garde);
      return { ...p, actions, affichees: actions.length };
    }).filter((p) => p.actions.length);
  }

  const api = { aujourdhui, jours, ajouterJours, liste, faites, resumeListe, traction, gouvernance, simuler, sources, fusionnerRevenus, alertesNouvelles, ouvert, enAttente,
    audience, variation, jourCourt, moisLong, plan, fil, lundi, backlog, filtrerBacklog, TYPES, PRIORITES,
    etatRevenu, montantRevenu, achatDuPorteur, syntheseRevenus,
    plat, jourAlerte, enteteAlerte, reperesProjets, projetsDeLigne, sansNomEnTete, lignesBriefing, compterProjets, garderProjet, trierAlertes, filtrerListe, facettesListe };
  racine.PILOTAGE_CALCULS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
