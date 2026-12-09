// Tests des calculs partagés du pilotage (pilotage.js) : node --test outils/pilotage.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const P = createRequire(import.meta.url)('../pilotage.js');
const JOUR = '2026-11-15';
const projets = [
  { id: 'kitvital', projet: 'KitVital', statut: 'Accéléré', decision: 'Accélérer', recommandation: 'Accélérer', indicateur_cle: 'Visites 30 j' },
  { id: 'sauvermonepargne', projet: 'sauvermonepargne.fr', statut: 'Accéléré', decision: 'Accélérer', recommandation: 'Maintenir', indicateur_cle: 'Visites 30 j', cible: 5000 },
  { id: 'growth-hiring', projet: 'Growth Hiring', statut: 'Actif', decision: 'Maintenir', recommandation: 'Maintenir', indicateur_cle: 'Reste à financer (€)', cible: 0, capital: 69000 },
  { id: 'super-app', projet: 'Super-app', statut: 'Analyse en cours', decision: null, recommandation: 'Mettre en pause' },
  { id: 'tablee', projet: 'Tablée', statut: 'En pause', decision: 'Mettre en pause', recommandation: 'Mettre en pause' },
];
const actions = [
  { id: '1', titre: 'Dépôt légal', projet_id: 'kitvital', qui: 'Toi', impact: 'Obligation', statut: 'À faire', echeance: '2026-11-12', ouverte: '2026-11-12' },
  { id: '2', titre: 'Comptes réseaux', projet_id: 'kitvital', qui: 'Toi', impact: 'Revenu', statut: 'À faire', echeance: '2026-11-13', ouverte: '2026-11-13' },
  { id: '3', titre: 'Trancher', projet_id: 'super-app', qui: 'Toi', impact: 'Décision', statut: 'À faire', ouverte: '2026-11-10' },
  { id: '4', titre: 'Crédit', projet_id: 'enage-cars', qui: 'Tiers', impact: 'Revenu', statut: 'À faire' },
  { id: '5', titre: 'Prix', projet_id: 'kitvital', qui: 'Toi', impact: 'Décision', statut: 'Fait', faite: '2026-11-14' },
];

test('ta liste : ordre, références, retard', () => {
  const l = P.liste(actions, projets, { jour: JOUR });
  assert.deepEqual(l.map((a) => `${a.ref} ${a.titre}`), ['A1 Comptes réseaux', 'A2 Trancher', 'A3 Dépôt légal', 'A4 Crédit']);
  assert.equal(l[2].retard, 3);
  const r = P.resumeListe(l);
  assert.deepEqual([r.toi, r.tiers, r.en_retard, r.retard_cumule], [3, 1, 2, 5]);
  assert.equal(r.plus_en_retard.titre, 'Dépôt légal');
  assert.equal(P.faites(actions, projets)[0].titre, 'Prix');
});

test('traction : progression, projection, cible en baisse', () => {
  const m = [
    { date: '2026-11-10', projet_id: 'sauvermonepargne', indicateur: 'Visites 30 j', valeur: 20, etape: 'Audience' },
    { date: '2026-11-15', projet_id: 'sauvermonepargne', indicateur: 'Visites 30 j', valeur: 39, etape: 'Audience' },
    { date: '2026-11-15', projet_id: 'growth-hiring', indicateur: 'Reste à financer (€)', valeur: 69000, etape: 'Dossier' },
  ];
  const t = P.traction(projets[1], m, { jour: JOUR });
  assert.equal(t.derniere.valeur, 39);
  assert.ok(Math.abs(t.progression - 39 / 5000) < 1e-9);
  assert.equal(t.horizon, 'au-delà de 3 ans');
  const vite = P.traction(projets[1], [m[0], { ...m[1], valeur: 2520 }], { jour: JOUR });
  assert.equal(vite.projection, '2026-11-20');
  const g = P.traction(projets[2], m);
  assert.equal(g.descend, true);
  assert.equal(g.progression, 0);
  assert.equal(P.traction(projets[0], m).derniere, null);
});

test('gouvernance et simulation', () => {
  const l = P.liste(actions, projets, { jour: JOUR });
  const g = P.gouvernance(projets, [{ projet_id: 'sauvermonepargne', date: '2026-11-10', titre: 'x', revue: '2026-11-14' }], l, { jour: JOUR });
  assert.equal(g.ouverts.length, 4);
  assert.equal(g.depasse, true);
  assert.deepEqual(g.ecarts.map((e) => [e.projet.id, e.depuis]), [['sauvermonepargne', 5]]);
  assert.equal(g.a_revoir.length, 1);
  assert.deepEqual(g.attente.map((p) => p.id), ['super-app']);
  assert.equal(g.capital, 69000);
  assert.deepEqual(P.simuler(projets, l, new Set(['kitvital'])), { ouverts: 3, actions: 1, liberees: 2, retard: 0, capital: 69000 });
});

test('revenus : fusion sans doublon, un pour un', () => {
  const r = P.fusionnerRevenus(
    [{ date: '2026-11-16', projet_id: 'kitvital', montant: '9,9', note: 'vente' }, { date: '2026-11-17', projet_id: 'kitvital', montant: 9.9, note: 'payhip:C' }],
    [{ date: '2026-11-16', projet_id: 'kitvital', montant: 9.9, ref: 'payhip:A' }, { date: '2026-11-16', projet_id: 'kitvital', montant: 9.9, ref: 'payhip:B' }, { date: '2026-11-17', projet_id: 'kitvital', montant: 9.9, ref: 'payhip:C' }],
    projets,
  );
  assert.equal(r.length, 3);
  assert.equal(r.filter((x) => x.source).length, 1);
});

test('alertes nouvelles et sources', () => {
  assert.deepEqual([...P.alertesNouvelles('GitHub refusé (3e jour)\nNouvelle', 'GitHub refusé (2e jour)')], ['Nouvelle']);
  assert.equal(P.alertesNouvelles('a', null).size, 0);
  const s = P.sources({ syntheses: [{ date: JOUR }], mesures: [{ source: 'Plausible', date: '2026-11-10' }], connexions: { plausible: true } }, { jour: JOUR });
  assert.equal(s.find((x) => x.cle === 'rapport').etat, 'ok');
  assert.equal(s.find((x) => x.cle === 'plausible').etat, 'vieux');
  assert.equal(s.find((x) => x.cle === 'payhip').etat, 'eteint');
});

// ── Audience des sites ───────────────────────────────────────────────────────
test('audience : périodes complètes, progression, tendance, projection vers la cible', () => {
  const jour = '2026-11-17';
  const serie = (f) => Array.from({ length: 91 }, (_, i) => { const n = 90 - i; return { date: P.ajouterJours(jour, -n), visites: f(n), visiteurs: f(n), pages: 2 * f(n) }; });
  const a = { lu_le: '2026-11-17T08:00:00Z', sites: [
    { site: 'kitvital.fr', projet: 'kitvital', jours: serie((n) => (n === 0 ? 3 : n <= 30 ? 4 : 2)), sources: [{ nom: 'Google', visiteurs: 9 }], pages: [{ chemin: '/', visiteurs: 12 }], erreur: null },
    { site: 'sauvermonepargne.fr', projet: 'sauvermonepargne', jours: serie((n) => 91 - n), sources: [], pages: [], erreur: null },
    { site: 'deswatts.fr', projet: 'deswatts', rattache: 'kitvital', jours: [], sources: [], pages: [], erreur: 'Plausible 402' },
  ] };
  const config = [{ site: 'kitvital.fr', projet: 'kitvital' }, { site: 'sauvermonepargne.fr', projet: 'sauvermonepargne' }, { site: 'deswatts.fr', projet: 'deswatts', rattache: 'kitvital' }];
  const mesures = [
    { date: '2026-11-17', projet_id: 'deswatts', indicateur: 'Visites 30 j', valeur: 6, source: 'Plausible' },
    { date: '2026-11-17', projet_id: 'deswatts', indicateur: 'Visites 30 j (préc.)', valeur: 3, source: 'Plausible' },
    { date: '2026-11-16', projet_id: 'deswatts', indicateur: 'Visites 30 j', valeur: 99, source: 'Plausible' },
  ];
  const r = P.audience({ audience: a, mesures, projets, sites: config }, { jour });
  assert.equal(r.source, 'plausible');
  assert.deepEqual(r.sites.map((s) => s.site), ['kitvital.fr', 'sauvermonepargne.fr', 'deswatts.fr']);
  const [kv, sme, dw] = r.sites;
  assert.deepEqual([kv.v30, kv.v30p, kv.v7, kv.v7p, kv.aujourdhui], [120, 60, 28, 28, 3]);
  assert.equal(kv.var30.sens, 'hausse');
  assert.equal(kv.var30.pct, 1);
  assert.equal(kv.var7.sens, 'stable');
  assert.equal(kv.tendance.sens, 'stable');
  assert.equal(kv.serie.length, 90);
  assert.equal(kv.serie.at(-1).date, '2026-11-16');
  assert.equal(kv.serie.at(-1).moyenne, 4);
  assert.equal(kv.meilleur.date, '2026-10-18');
  assert.equal(kv.cible, null);
  assert.equal(kv.analyse[0], 'kitvital.fr : 120 visites sur 30 jours, +100 % par rapport aux 30 jours précédents (60).');
  assert.ok(kv.analyse.includes('Principale source : Google ; page la plus vue : /.'));
  assert.deepEqual([sme.v30, sme.v30p], [2265, 1365]);
  assert.equal(sme.tendance.sens, 'hausse');
  assert.equal(Math.round(sme.tendance.pct_semaine * 100), 9);
  assert.equal(sme.cible.valeur, 5000);
  assert.equal(sme.cible.projection, '2027-02-16');
  assert.match(sme.analyse.at(-1), /^Cible de 5 000 visites sur 30 jours : 45 % atteints, à ce rythme, atteinte vers février 2027\.$/);
  assert.equal(dw.source, 'mesures');
  assert.deepEqual([dw.v30, dw.v30p], [6, 3]);
  assert.equal(dw.var30.sens, 'faible');
  assert.equal(dw.rattache_nom, 'KitVital');
  assert.match(dw.analyse[0], /trop peu de visites/);
  assert.equal(r.total.v30, 2391);
  assert.equal(r.total.v30p, 1428);
  assert.equal(r.total.var30.sens, 'hausse');
  assert.equal(r.total.v7, null);
  assert.equal(r.total.serie.at(-1).visites, 4 + 90);
  assert.equal(Math.round(sme.part * 100), 95);
  assert.deepEqual(r.analyse.slice(0, 2), ['2 391 visites sur 30 jours sur 3 sites, +67 % par rapport aux 30 jours précédents (1 428).', 'sauvermonepargne.fr en apporte 95 %.']);
  assert.equal(r.analyse[2], 'Plus forte progression : kitvital.fr (+100 %).');
  assert.deepEqual(r.total.nouveaux, []);
  // Un site lancé pendant la période : la hausse du total vient de lui ; variation à périmètre constant.
  const lance = P.audience({ audience: { sites: [a.sites[0], { ...a.sites[1], jours: serie((n) => (n <= 30 ? 1 : 0)) }] }, projets, sites: config.slice(0, 2) }, { jour });
  assert.deepEqual(lance.total.nouveaux, ['sauvermonepargne.fr']);
  assert.equal(lance.total.lancement_domine, false);
  assert.equal(lance.total.var30_constant.pct, 1);
  assert.equal(lance.analyse[1], "sauvermonepargne.fr n'avait aucune visite les 30 jours précédents ; il apporte 30 visites. À périmètre constant (kitvital.fr) : 120 visites, +100 % (60).");
  const domine = P.audience({ audience: { sites: [{ ...a.sites[0], jours: serie((n) => (n === 0 ? 0 : 2)) }, { ...a.sites[1], jours: serie((n) => (n <= 30 ? 5 : 0)) }] }, projets, sites: config.slice(0, 2) }, { jour });
  assert.equal(domine.total.lancement_domine, true);
  assert.equal(domine.analyse[1], "sauvermonepargne.fr n'avait aucune visite les 30 jours précédents : la hausse du total vient d'abord de son lancement. À périmètre constant (kitvital.fr) : 60 visites, stable (60).");
});

test('audience : sans historique, relevés de Mesures ; site sans mesure signalé ; règle du bruit', () => {
  const mesures = [
    { date: '2026-11-17', projet_id: 'kitvital', indicateur: 'Visites 30 j', valeur: 80, source: 'Plausible' },
    { date: '2026-11-17', projet_id: 'kitvital', indicateur: 'Visites 30 j (préc.)', valeur: 100, source: 'Plausible' },
    { date: '2026-11-17', projet_id: 'kitvital', indicateur: 'Visites 7 j', valeur: 20, source: 'Plausible' },
    { date: '2026-11-17', projet_id: 'kitvital', indicateur: 'Visites 7 j (préc.)', valeur: 0, source: 'Plausible' },
    { date: '2026-11-16', projet_id: 'kitvital', indicateur: 'Visites (jour)', valeur: 5, source: 'Plausible' },
    { date: '2026-11-17', projet_id: 'kitvital', indicateur: 'Visites 30 j', valeur: 1, source: 'Relevé hebdomadaire' },
  ];
  const r = P.audience({ mesures, projets, sites: [{ site: 'kitvital.fr', projet: 'kitvital' }, { site: 'neuf.fr', projet: 'neuf' }] }, { jour: '2026-11-17' });
  assert.equal(r.source, 'mesures');
  const [kv, neuf] = r.sites;
  assert.equal(kv.var30.sens, 'baisse');
  assert.equal(kv.var30.pct, -0.2);
  assert.equal(kv.var7.sens, 'nouveau');
  assert.equal(kv.serie.length, 1);
  assert.equal(kv.analyse[1], 'Sur 7 jours : 20, contre aucune la semaine précédente.');
  assert.equal(neuf.v30, null);
  assert.equal(neuf.analyse[0], "neuf.fr : pas encore de mesure d'audience.");
  assert.equal(r.total.v30, 80);
  assert.deepEqual(r.analyse, ['80 visites sur 30 jours sur 1 site, −20 % par rapport aux 30 jours précédents (100).']);
  assert.equal(P.variation(9, 4).sens, 'faible');
  assert.equal(P.variation(104, 100).sens, 'stable');
  assert.equal(P.variation(5, null), null);
  assert.equal(P.audience({}, { jour: '2026-11-17' }).source, null);
});

// ── Plan et actions à venir ────────────────────────────────────────────────
const AUJ = '2026-12-04'; // un vendredi
const projetsPlan = [
  { id: 'kitvital', projet: 'KitVital', statut: 'Accéléré', decision: 'Accélérer', avancement: 70 },
  { id: 'videos-ia', projet: 'Vidéos IA', statut: 'Accéléré', decision: 'Accélérer', avancement: 50 },
  { id: 'growth-hiring', projet: 'Growth Hiring', statut: 'Actif', decision: 'À arbitrer', avancement: 30 },
  { id: 'enage-cars', projet: 'Enage Cars', statut: 'Actif', decision: 'Maintenir', avancement: 38 },
  { id: 'trader5', projet: 'Trader 5.0', statut: 'En pause', decision: 'Mettre en pause', avancement: 35 },
  { id: 'ancien', projet: 'Ancien', statut: 'Arrêté', decision: 'Arrêter', avancement: 10 },
];
const jalonsPlan = [
  { id: 'j1', titre: 'Passage en clients réels', projet_id: 'videos-ia', debut: '2026-12-03', fin: '2027-01-31', etat: 'En cours' },
  { id: 'j2', titre: 'Ouverture aux fondateurs', projet_id: 'videos-ia', debut: '2026-12-15', etat: 'À venir' },
  { id: 'j3', titre: 'Première vidéo publiée', projet_id: 'videos-ia', debut: '2026-12-10', etat: 'À venir' },
  { id: 'j4', titre: 'Test Meta', projet_id: 'kitvital', debut: '2026-12-02', fin: '2026-12-08', etat: 'En cours' },
  { id: 'j5', titre: 'Acquisition', projet_id: 'kitvital', etat: 'En cours' },
  { id: 'j6', titre: '3 ventes Amazon', projet_id: 'kitvital', debut: '2027-05-02', etat: 'À venir' },
  { id: 'j7', titre: 'Revue de ta décision', projet_id: 'growth-hiring', debut: '2026-12-17', etat: 'À venir' },
  { id: 'j8', titre: 'Décision d’achat', projet_id: 'growth-hiring', etat: 'À venir' },
  { id: 'j9', titre: 'Déjà fait', projet_id: 'kitvital', debut: '2026-12-01', etat: 'Fait' },
  { id: 'j10', titre: 'Abandonné', projet_id: 'enage-cars', debut: '2026-12-20', etat: 'Abandonné' },
  { id: 'j11', titre: 'Mesure du test', projet_id: 'kitvital', debut: '2026-12-05', etat: 'À venir' },
];
const actionsPlan = [
  { id: 'a1', titre: 'Dépôt légal BnF', projet_id: 'kitvital', qui: 'Toi', impact: 'Obligation', statut: 'À faire', echeance: '2026-11-12' },
  { id: 'a2', titre: 'Proposition financière', projet_id: 'growth-hiring', qui: 'Toi', impact: 'Revenu', statut: 'À faire', echeance: '2026-11-24' },
  { id: 'a3', titre: 'Publication intégrée', projet_id: 'videos-ia', qui: 'Toi', impact: 'Revenu', statut: 'À faire', echeance: '2026-12-04' },
  { id: 'a4', titre: 'Cible prioritaire', projet_id: 'videos-ia', qui: 'Toi', impact: 'Décision', statut: 'À faire', echeance: '2026-12-05' },
  { id: 'a5', titre: 'Paiement Stripe', projet_id: 'videos-ia', qui: 'Toi', impact: 'Revenu', statut: 'À faire', echeance: '2026-12-09' },
  { id: 'a6', titre: 'Trois vérifications', projet_id: 'enage-cars', qui: 'Toi', impact: 'Vérification', statut: 'À faire' },
  { id: 'a7', titre: 'Date de reprise', projet_id: 'trader5', qui: 'Toi', impact: 'Décision', statut: 'À faire' },
  { id: 'a8', titre: 'Questions au comptable', projet_id: 'enage-cars', qui: 'Toi', impact: 'Vérification', statut: 'À faire' },
  { id: 'a9', titre: 'Déjà faite', projet_id: 'kitvital', qui: 'Toi', impact: 'Revenu', statut: 'Fait', echeance: '2026-12-04' },
];

test('plan : fenêtre de 13 semaines, couloirs et classement des jalons', () => {
  const p = P.plan(projetsPlan, jalonsPlan, actionsPlan, { jour: AUJ });
  assert.equal(p.debut, '2026-11-30');
  assert.equal(p.fin, '2027-02-28');
  assert.equal(p.semaines.length, 13);
  // Accélérer d'abord (par avancement), puis Maintenir, À arbitrer ; Trader 5.0 (en pause, sans jalon) à part ; Arrêté écarté.
  assert.deepEqual(p.couloirs.map((c) => c.id), ['kitvital', 'videos-ia', 'enage-cars', 'growth-hiring']);
  assert.deepEqual(p.autres.map((c) => c.id), ['trader5']);
  const kv = p.couloirs[0], v = p.couloirs[1], gh = p.couloirs[3];
  assert.deepEqual(kv.periodes.map((x) => x.titre), ['Test Meta']);
  assert.deepEqual(kv.phases.map((x) => x.titre), ['Acquisition']);
  assert.deepEqual(kv.jalons.map((x) => x.titre), ['Déjà fait', 'Mesure du test']);
  assert.deepEqual(kv.au_dela.map((x) => x.titre), ['3 ventes Amazon']);
  assert.deepEqual(v.jalons.map((x) => x.debut), ['2026-12-10', '2026-12-15']);
  assert.deepEqual(gh.sans_date.map((x) => x.titre), ['Décision d’achat']);
  assert.equal(p.couloirs[2].jalons.length, 0, 'un jalon abandonné ne s’affiche pas');
  assert.equal(kv.actions, 1);
});

test('fil : du retard à plus tard, puis les actions sans date', () => {
  const f = P.fil(actionsPlan, jalonsPlan, projetsPlan, { jour: AUJ });
  const vue = Object.fromEntries(f.groupes.map((g) => [g.cle, g.items.map((x) => x.titre)]));
  assert.deepEqual(vue.retard, ['Dépôt légal BnF', 'Proposition financière']);
  assert.deepEqual(vue.auj, ['Publication intégrée']);
  assert.deepEqual(vue.demain, ['Cible prioritaire', 'Mesure du test']);
  assert.equal(vue.semaine, undefined, 'vendredi : rien entre après-demain et dimanche');
  assert.deepEqual(vue.prochaine, ['Test Meta', 'Paiement Stripe', 'Première vidéo publiée']);
  assert.deepEqual(vue.plus_tard, ['Ouverture aux fondateurs', 'Revue de ta décision', 'Passage en clients réels', '3 ventes Amazon']);
  const finMeta = f.groupes.find((g) => g.cle === 'prochaine').items[0];
  assert.equal(finMeta.moment, 'fin');
  assert.deepEqual(f.sans_date.map((g) => [g.projet_id, g.actions.length]), [['enage-cars', 2], ['trader5', 1]]);
  assert.deepEqual(f.resume, { total: 8, en_retard: 2, aujourdhui: 1, sept_jours: 2, sans_date: 3,
    prochain_jalon: { titre: 'Mesure du test', date: '2026-12-05', projet_nom: 'KitVital', dans: 1 } });
  // Les références sont celles de « Ta liste ».
  assert.ok(f.groupes[0].items.every((a) => /^A\d+$/.test(a.ref)));
});

// ── Page Tableau plus lisible et correctifs de chiffres (07/12/2026) ──────────
// Les lignes ci-dessous reprennent la forme du rapport du 07/12 et de la base Revenus ce jour-là.
const projets0712 = [
  { id: 'growth-hiring', projet: 'Growth Hiring (reprise)' },
  { id: 'enage-cars', projet: 'Enage Cars' },
  { id: 'videos-ia', projet: 'Scene Comet' },
  { id: 'sauvermonepargne', projet: 'sauvermonepargne.fr' },
  { id: 'kitvital', projet: 'KitVital' },
  { id: 'copilote', projet: 'Copilote d’investissement' },
  { id: 'tablee', projet: 'Tablée' },
  { id: 'trader5', projet: 'Trader 5.0' },
  { id: 'super-app', projet: 'Irsal' },
];

test('revenus : gagné en avant, versé à part, achats du porteur écartés', () => {
  const notion = [
    { date: '2026-11-09', projet_id: 'kitvital', montant: 4.42, etat: 'Gagné (non versé)', ref: 'amazon-partenaires:2026-11-08-09',
      libelle: 'Commissions Amazon Partenaires : 7 articles (achats du porteur) expédiés les 08 et 09/11 (gagnées, non versées, retirables)' },
    { date: '2026-11-15', projet_id: 'kitvital', montant: 0, etat: 'Encaissé', ref: 'payhip:6B7rykbwzr', libelle: 'Vente Payhip : Le livret des urgences KitVital (PDF)' },
    { date: '2026-12-06', projet_id: 'kitvital', montant: 11.42, etat: 'Gagné (non versé)', ref: 'amazon-partenaires:2026-12-06',
      libelle: 'Commission Amazon Partenaires : 1 article à 228,32 € commandé le 05/12, expédié le 06/12 (gagnée, non versée)',
      note: 'À confirmer par le porteur : achat d’un client, ni le sien ni celui d’un proche.' },
  ];
  const r = P.fusionnerRevenus([], notion, projets0712);
  assert.deepEqual(r.map((x) => [x.etat, x.porteur]), [['Gagné (non versé)', true], ['Encaissé', false], ['Gagné (non versé)', false]]);
  const s = P.syntheseRevenus(r, { jour: '2026-12-07' });
  // Au 07/12 : 11,42 € gagnés (la commission d'un client), 0 € versé ; les 4,42 € de tes propres
  // achats (un test) sont écartés de tous les montants (règle du porteur, 07/12/2026).
  assert.equal(s.gagne_total, 11.42);
  assert.equal(s.encaisse, 0);
  assert.equal(s.gagne, 11.42);
  assert.equal(s.gagne_total_30j, 11.42);
  assert.equal(s.lignes_ecartees, 1);
  assert.equal(s.par_projet.kitvital.gagne_total, 11.42);
  assert.deepEqual(s.projets_premier_euro, ['kitvital'], 'la commission d’un client donne le premier euro');
  assert.deepEqual(s.mois, [{ mois: '2026-11', encaisse: 0, gagne: 0, total: 0 }, { mois: '2026-12', encaisse: 0, gagne: 11.42, total: 11.42 }]);
  // Les seuls achats du porteur ne comptent pour rien.
  const seul = P.syntheseRevenus([r[0]], { jour: '2026-12-07' });
  assert.deepEqual([seul.gagne_total, seul.projets_premier_euro], [0, []]);
  // Remboursé compte en négatif, même saisi en positif ; une ligne sans État est encaissée.
  const v = P.syntheseRevenus([
    { date: '2026-12-01', projet_id: 'kitvital', montant: '9,90' },
    { date: '2026-12-02', projet_id: 'kitvital', montant: 9.9, etat: 'Remboursé' },
    { date: '2026-10-20', projet_id: 'kitvital', montant: 5, etat: 'Encaissé' },
    { date: '2026-10-25', projet_id: 'kitvital', montant: 3, etat: 'Gagné (non versé)' },
  ], { jour: '2026-12-07' });
  assert.deepEqual([v.encaisse, v.encaisse_30j, v.encaisse_30j_prec, v.par_projet.kitvital.premier_euro], [5, 0, 5, true]);
  // Le gagné total additionne le versé et le pas encore versé, aussi sur 30 jours et les 30 d'avant.
  assert.deepEqual([v.gagne_total, v.gagne_total_30j, v.gagne_total_30j_prec, v.gagne_30j_prec], [8, 0, 8, 3]);
  // Une commission versée passe de « Gagné (non versé) » à « Encaissé » : elle ne compte qu'une fois.
  const verse = P.syntheseRevenus([{ ...notion[2], etat: 'Encaissé' }], { jour: '2026-12-07' });
  assert.deepEqual([verse.gagne_total, verse.encaisse, verse.gagne], [11.42, 11.42, 0]);
  // L'État de la base Notion l'emporte sur une ligne déjà présente dans le journal.
  const j = P.fusionnerRevenus([{ date: '2026-12-06', projet_id: 'kitvital', montant: '11,42', note: 'commission' }], [notion[2]], projets0712);
  assert.equal(j.length, 1);
  assert.equal(P.etatRevenu(j[0]), 'gagne');
});

test('alertes nouvelles : par en-tête, compteur de jours respecté', () => {
  const hier = 'Échéances, KitVital : mesure finale du test Meta le 09/12 à 10 h ; lot Instagram à valider (23e jour)\n'
    + 'Vidéos IA, échéances : aujourd’hui 06/12, la chaîne YouTube (3e jour)\nTa liste : 55 actions t’attendent';
  const auj = 'Échéances, KitVital : mesure finale le 09/12 ; lot Instagram fait, mais encore « à valider » (24e jour)\n'
    + 'Échéances, Scene Comet : aujourd’hui, premiers envois aux 50 prospects (4e jour)\n'
    + 'Site de pilotage : le total des revenus additionne les lignes « Gagné (non versé) »\nTa liste : 49 actions t’attendent';
  assert.deepEqual([...P.alertesNouvelles(auj, hier)], ['Site de pilotage : le total des revenus additionne les lignes « Gagné (non versé) »']);
  assert.equal(P.enteteAlerte('Échéances, KitVital (3e jour) : x'), 'echeances kitvital');
  assert.equal(P.jourAlerte('GitHub refusé (12e jour)'), 12);
  assert.equal(P.jourAlerte('Sans compteur'), null);
});

test('briefing : projet de chaque ligne, anciens noms, Pilotage par défaut, filtres', () => {
  const R = P.reperesProjets(projets0712, { 'videos-ia': ['raphael-video'] });
  const de = (t) => P.projetsDeLigne(t, R);
  assert.deepEqual(de('KitVital, 07/12 : PR n° 46 fusionnée'), ['kitvital']);
  assert.deepEqual(de('Vidéos IA, 05/12 : 8 des 9 PR fusionnées'), ['videos-ia'], 'ancien nom tiré de l’identifiant');
  assert.deepEqual(de('Trancher la super-app : ta décision est vide'), ['super-app']);
  assert.deepEqual(de('Proposition financière de Growth Hiring reportée'), ['growth-hiring']);
  assert.deepEqual(de('Maintenir sauvermonepargne.fr : 117 visites'), ['sauvermonepargne']);
  assert.deepEqual(de('Trader 5.0 : pause gardée'), ['trader5']);
  assert.deepEqual(de('Échéances, Scene Comet : la chaîne YouTube de KitVital à connecter'), ['videos-ia', 'kitvital'], 'deux projets, dans l’ordre du texte');
  assert.deepEqual(de('Retard de GitHub sur les workflows programmés'), ['pilotage']);
  assert.deepEqual(de('Site de pilotage : correctifs à faire dans une session GERI'), ['pilotage']);
  assert.deepEqual(de('raphael-video : renommé'), ['videos-ia'], 'ancien nom donné en réglage');
  const kv = R.find((x) => x.id === 'kitvital');
  assert.equal(P.sansNomEnTete('KitVital, 07/12 : PR n° 46 fusionnée', kv), '07/12 : PR n° 46 fusionnée');
  assert.equal(P.sansNomEnTete('KitVital : la page est en ligne', kv), 'La page est en ligne');
  assert.equal(P.sansNomEnTete('Échéances, KitVital : x', kv), 'Échéances, KitVital : x');

  const b = P.lignesBriefing(
    { changements: 'KitVital, 07/12 : a\nScene Comet, 07/12 : b', arbitrages: 'Accélérer KitVital\nTrancher Irsal', alertes: 'Échéances, KitVital : x (24e jour)\nSite de pilotage : y' },
    { alertes: 'Échéances, KitVital : z (23e jour)' }, R);
  assert.deepEqual(b.alertes.map((a) => [a.n, a.nouveau, a.jour, a.projets]), [[1, false, 24, ['kitvital']], [2, true, null, ['pilotage']]]);
  const tout = [...b.changements, ...b.arbitrages, ...b.alertes];
  assert.deepEqual([...P.compterProjets(tout)], [['kitvital', 3], ['videos-ia', 1], ['super-app', 1], ['pilotage', 1]]);
  assert.deepEqual(b.arbitrages.filter(P.garderProjet('super-app')).map((x) => x.n), [2], 'le rang du rapport est gardé');
  assert.deepEqual(P.trierAlertes(b.alertes, { nouvelles: true }).map((a) => a.n), [2]);
  assert.deepEqual(P.trierAlertes([{ n: 1, jour: 2 }, { n: 2, jour: null }, { n: 3, jour: 24 }], { tri: 'anciennete' }).map((a) => a.n), [3, 1, 2]);
});

test('ta liste : filtres par projet, qui, retard et recherche ; compteurs des puces', () => {
  const l = P.liste([
    { id: '1', titre: 'Faire le dépôt légal BnF du livre imprimé', projet_id: 'kitvital', qui: 'Toi', impact: 'Obligation', statut: 'À faire', echeance: '2026-11-12' },
    { id: '2', titre: 'Indexation Google, lot 2', projet_id: 'kitvital', qui: 'Toi', impact: 'Revenu', statut: 'À faire', echeance: '2026-12-02', ou: 'Search Console' },
    { id: '3', titre: 'Codes promo COMETE2', projet_id: 'videos-ia', qui: 'Toi', impact: 'Revenu', statut: 'À faire', echeance: '2026-12-09' },
    { id: '4', titre: 'Renseigner les comptes dans Payhip', projet_id: 'kitvital', qui: 'Session du projet', impact: 'Revenu', statut: 'À faire' },
    { id: '5', titre: 'Session GERI : page plus lisible', projet_id: 'pilotage', qui: 'Session du projet', impact: 'Vérification', statut: 'À faire' },
  ], projets0712, { jour: '2026-12-07' });
  const ids = (f) => P.filtrerListe(l, f).map((a) => a.id).sort();
  assert.deepEqual(ids({}), ['1', '2', '3'], 'par défaut : ce qui t’attend');
  assert.deepEqual(ids({ qui: 'Tout', projet: 'kitvital' }), ['1', '2', '4']);
  assert.deepEqual(ids({ qui: 'Session du projet' }), ['4', '5']);
  assert.deepEqual(ids({ retard: true }), ['1', '2']);
  assert.deepEqual(ids({ qui: 'Tout', recherche: 'depot LEGAL' }), ['1'], 'sans accents ni majuscules');
  assert.deepEqual(ids({ qui: 'Tout', recherche: 'search console' }), ['2'], 'cherche aussi dans « Où »');
  assert.deepEqual(ids({ qui: 'Tout', recherche: 'a3' }), [l.find((a) => a.ref === 'A3').id], 'par référence');
  const f = P.facettesListe(l, { qui: 'Toi', projet: 'kitvital' });
  assert.deepEqual([...f.projets], [['kitvital', 2], ['videos-ia', 1]]);
  assert.deepEqual([...f.qui], [['Toi', 2], ['Session du projet', 1]]);
  assert.equal(f.retard, 2);
  assert.equal(f.affichees, 2);
});

test('backlog : type, priorité, dépendances, blocs par projet et fils', () => {
  const b = [
    { id: 'aaaa-1', titre: 'Vérifier les frais', projet_id: 'enage-cars', qui: 'Toi', impact: 'Vérification', statut: 'À faire', typologie: 'Commercial', priorite: 'P2' },
    { id: 'aaaa-2', titre: 'Décider de la flotte', projet_id: 'enage-cars', qui: 'Toi', impact: 'Décision', statut: 'À faire', typologie: 'Stratégie', priorite: 'P2', attend: ['aaaa1'] },
    { id: 'bbbb-1', titre: 'Fusionner 105', projet_id: 'videos-ia', qui: 'Toi', impact: 'Revenu', statut: 'À faire', typologie: 'Dev', priorite: 'P1', echeance: '2026-11-15' },
    { id: 'bbbb-2', titre: 'Avant l’ouverture', projet_id: 'videos-ia', qui: 'Toi', impact: 'Vérification', statut: 'À faire', typologie: 'Tech', priorite: 'P1' },
    { id: 'bbbb-3', titre: 'Prospection', projet_id: 'videos-ia', qui: 'Toi', impact: 'Revenu', statut: 'À faire', typologie: 'Commercial', priorite: 'P1', attend: ['bbbb-1', 'bbbb-2'] },
    { id: 'cccc-1', titre: 'Relancer les vidéos', projet_id: 'sauvermonepargne', qui: 'Toi', impact: 'Revenu', statut: 'À faire', typologie: 'Marketing', priorite: 'P2', attend: ['bbbb-1'] },
    { id: 'dddd-1', titre: 'Ranger Notion', projet_id: 'sauvermonepargne', qui: 'Session du projet', statut: 'Fait', faite: '2026-11-14', typologie: 'Tech' },
    { id: 'dddd-2', titre: 'Alléger la page', projet_id: 'trader5', qui: 'Session du projet', statut: 'À faire', typologie: 'Tech', priorite: 'P3', attend: ['dddd-1', 'zzzz-inconnue'] },
    { id: 'eeee-1', titre: 'Sans classement', projet_id: null, qui: 'Toi', impact: 'Décision', statut: 'À faire' },
  ];
  const bl = P.backlog(b, projets, { jour: JOUR });
  assert.deepEqual(bl.resume, { total: 8, projets: 5, p1: 3, bloquees: 3, debloquantes: 3, non_classees: 1, sans_priorite: 1, entre_projets: 2 });
  assert.deepEqual(bl.types, ['Stratégie', 'Commercial', 'Marketing', 'Dev', 'Tech', 'Admin', '']);
  // Projets : le plus de P1 d'abord, « Pilotage » en dernier.
  assert.deepEqual(bl.projets.map((p) => p.id), ['videos-ia', 'enage-cars', 'sauvermonepargne', 'trader5', 'pilotage']);
  const sc = bl.projets[0];
  assert.deepEqual([sc.total, sc.p1, sc.bloquees], [3, 3, 1]);
  assert.deepEqual(sc.par_type.Commercial, { n: 1, p1: 1 });
  // Dans un bloc : priorité, puis ce qui n'attend rien avant ce qui attend.
  assert.deepEqual(sc.actions.map((a) => a.titre), ['Fusionner 105', 'Avant l’ouverture', 'Prospection']);
  const fus = sc.actions[0], pro = sc.actions[2];
  assert.equal(pro.bloquee, true);
  assert.deepEqual(pro.attend.map((x) => x.titre), ['Fusionner 105', 'Avant l’ouverture']);
  assert.deepEqual(fus.debloque.map((x) => x.titre).sort(), ['Prospection', 'Relancer les vidéos']);
  // Une action attendue déjà faite lève le blocage ; une inconnue disparaît.
  const all = bl.projets.find((p) => p.id === 'trader5').actions[0];
  assert.equal(all.bloquee, false);
  assert.deepEqual(all.attend.map((x) => [x.titre, x.faite]), [['Ranger Notion', true]]);
  // Les tirets des identifiants Notion ne comptent pas.
  assert.equal(bl.projets.find((p) => p.id === 'enage-cars').actions[1].bloquee, true);
  // Fils : la chaîne de Scene Comet passe aussi chez sauvermonepargne.
  assert.equal(sc.chaines.length, 1);
  const ch = sc.chaines[0];
  assert.deepEqual(ch.projets.sort(), ['sauvermonepargne', 'videos-ia']);
  assert.deepEqual(ch.noeuds.map((n) => [n.titre, n.profondeur, n.etat]), [
    ['Fusionner 105', 0, 'prete'], ['Avant l’ouverture', 0, 'prete'], ['Prospection', 1, 'bloquee'], ['Relancer les vidéos', 1, 'bloquee']]);
  assert.equal(ch.colonnes, 2);
  assert.equal(ch.aretes.length, 3);
  assert.deepEqual(bl.projets.find((p) => p.id === 'trader5').chaines[0].noeuds.map((n) => n.etat), ['faite', 'prete']);
  // Filtres.
  assert.deepEqual(P.filtrerBacklog(bl, { priorite: 'P1' }).map((p) => [p.id, p.actions.length]), [['videos-ia', 3]]);
  assert.deepEqual(P.filtrerBacklog(bl, { bloquees: true }).map((p) => p.id), ['videos-ia', 'enage-cars', 'sauvermonepargne']);
  assert.deepEqual(P.filtrerBacklog(bl, { type: '-' }).map((p) => p.id), ['pilotage']);
  assert.deepEqual(P.filtrerBacklog(bl, { type: 'Tech', projet: 'videos-ia' }).map((p) => p.actions.map((a) => a.titre)), [['Avant l’ouverture']]);
  // Une boucle dans Notion ne fait pas planter le calcul.
  const boucle = P.backlog([{ id: 'x', titre: 'X', statut: 'À faire', attend: ['y'] }, { id: 'y', titre: 'Y', statut: 'À faire', attend: ['x'] }], [], { jour: JOUR });
  assert.equal(boucle.chaines.length, 1);
  assert.equal(boucle.resume.bloquees, 2);
});
