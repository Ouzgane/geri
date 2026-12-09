// Connexions du pilotage : Payhip, Plausible, GitHub, Ta liste, journal des décisions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import relais from '../src/index.js';
import { analyser, validerNotion, consignes } from '../src/consignes.js';
import { versLigne } from '../src/payhip.js';
import { lireIndicateurs, jourParis } from '../src/notion.js';
import { sitesPlausible } from '../src/releve.js';
import { depotsSuivis, suiviGithub } from '../src/github.js';

const JETON = 'a'.repeat(64);
const EMPREINTE = createHash('sha256').update(JETON).digest('hex');
const ORIGINE = 'https://ouzgane.github.io';
const sha = (s) => createHash('sha256').update(s).digest('hex');
const repJson = (o, statut = 200) => new Response(JSON.stringify(o), { status: statut });
const t = (s) => [{ plain_text: s }];

const BASES = { NOTION_CLE: 'secret_x', NOTION_SOURCE: 'projets-1', NOTION_MESURES: 'mesures-1', NOTION_ACTIONS: 'actions-1', NOTION_DECISIONS: 'decisions-1', NOTION_REVENUS: 'revenus-1' };
const envDe = (extra = {}) => ({ IA_FOURNISSEUR: 'cloudflare', ORIGINES: ORIGINE, JETON_EMPREINTE: EMPREINTE, ...extra });

function requete(corps, { jeton = JETON, origine = ORIGINE, methode = 'POST', chemin } = {}) {
  const h = { 'Content-Type': 'application/json' };
  if (origine) h.Origin = origine;
  if (jeton) h.Authorization = 'Bearer ' + jeton;
  return new Request('https://larmina-ia.exemple.workers.dev' + chemin, { method: methode, headers: h, body: methode === 'POST' ? JSON.stringify(corps) : undefined });
}

// Remplace fetch le temps d'un test ; « routeur » répond selon l'adresse.
async function avecFetch(routeur, fn) {
  const avant = globalThis.fetch;
  const vus = [];
  globalThis.fetch = async (url, init = {}) => {
    const corps = init.body ? JSON.parse(init.body) : null;
    vus.push({ url: String(url), methode: init.method || 'GET', corps, init });
    return routeur(String(url), init.method || 'GET', corps);
  };
  try { return await fn(vus); } finally { globalThis.fetch = avant; }
}

// ── Payhip ───────────────────────────────────────────────────────────────────
const VENTE = { id: 'ZGjVj5x4GN', email: 'acheteur@example.com', ip_address: '1.2.3.4', currency: 'EUR', price: 990, payment_type: 'card', stripe_fee: 48, payhip_fee: 33,
  items: [{ product_name: 'Livret KitVital', used_coupon: false }], date: 1763208000, type: 'paid' };

test('payhip : sans clé, signature fausse ou absente : refus, rien n’est écrit', async () => {
  await avecFetch(() => repJson({}), async (vus) => {
    const sansCle = await relais.fetch(requete(VENTE, { chemin: '/payhip', origine: null, jeton: null }), envDe(BASES));
    assert.equal(sansCle.status, 501);
    const env = envDe({ ...BASES, PAYHIP_CLE: 'cle-payhip' });
    assert.equal((await relais.fetch(requete({ ...VENTE, signature: 'faux' }, { chemin: '/payhip', origine: null, jeton: null }), env)).status, 401);
    assert.equal((await relais.fetch(requete(VENTE, { chemin: '/payhip', origine: null, jeton: null }), env)).status, 401);
    assert.equal((await relais.fetch(requete(VENTE, { chemin: '/payhip', methode: 'GET', origine: null, jeton: null }), env)).status, 405);
    assert.equal(vus.length, 0);
  });
});

test('payhip : une vente signée va dans Revenus, sans e-mail ni IP, une seule fois', async () => {
  const env = envDe({ ...BASES, PAYHIP_CLE: 'cle-payhip', PAYHIP_PROJET: 'kitvital' });
  let deja = false;
  await avecFetch((url, methode, corps) => {
    if (url.endsWith('/data_sources/revenus-1/query')) return repJson({ results: deja ? [{ id: 'r1' }] : [] });
    if (url.endsWith('/data_sources/projets-1/query')) return repJson({ results: [{ id: 'page-kitvital' }] });
    if (url.endsWith('/pages') && methode === 'POST') { deja = true; return repJson({ id: 'r1', url: 'https://notion.so/r1' }); }
    return repJson({}, 500);
  }, async (vus) => {
    const r = await relais.fetch(requete({ ...VENTE, signature: sha('cle-payhip') }, { chemin: '/payhip', origine: null, jeton: null }), env);
    assert.equal(r.status, 200, await r.clone().text());
    const creation = vus.find((v) => v.url.endsWith('/pages'));
    assert.deepEqual(creation.corps.parent, { type: 'data_source_id', data_source_id: 'revenus-1' });
    const p = creation.corps.properties;
    assert.equal(p['Montant (€)'].number, 9.9);
    assert.equal(p['Frais (€)'].number, 0.81);
    assert.equal(p['Réf transaction'].rich_text[0].text.content, 'payhip:ZGjVj5x4GN');
    assert.equal(p.Source.select.name, 'Payhip (automatique)');
    assert.equal(p['État'].select.name, 'Encaissé');
    assert.deepEqual(p.Projet.relation, [{ id: 'page-kitvital' }]);
    assert.equal(p.Date.date.start, '2025-11-15');
    assert.ok(!JSON.stringify(creation.corps).includes('acheteur@example.com'));
    assert.ok(!JSON.stringify(creation.corps).includes('1.2.3.4'));
    const vus1 = vus.length;
    const re = await relais.fetch(requete({ ...VENTE, signature: sha('cle-payhip') }, { chemin: '/payhip', origine: null, jeton: null }), env);
    assert.equal((await re.json()).doublon, true);
    assert.equal(vus.filter((v) => v.url.endsWith('/pages')).length, 1);
    assert.ok(vus.length > vus1);
  });
});

test('payhip : remboursement en ligne négative, devise étrangère sans montant en euros', () => {
  const r = versLigne({ ...VENTE, type: 'refunded', amount_refunded: 990, date_refunded: 1763294400 }, 'kitvital');
  assert.equal(r.montant, -9.9);
  assert.equal(r.etat, 'Remboursé');
  assert.equal(r.ref, 'payhip:ZGjVj5x4GN:remboursement');
  assert.equal(r.frais, undefined);
  const usd = versLigne({ ...VENTE, currency: 'USD' }, 'kitvital');
  assert.equal(usd.montant, null);
  assert.match(usd.note, /montant en USD : 9.9/);
  const test0 = versLigne({ ...VENTE, price: 0, items: [{ product_name: 'Livret', used_coupon: true }] }, 'kitvital');
  assert.equal(test0.montant, 0);
  assert.match(test0.note, /coupon/);
  assert.equal(versLigne({ ...VENTE, id: '../x' }, 'kitvital'), null);
});

// ── Ta liste ─────────────────────────────────────────────────────────────────
test('action : seule une page de la base Actions peut être cochée', async () => {
  const env = envDe(BASES);
  const ID = '419e1d65c5888176aaa4efed8a90c12d';
  let parent = 'autre-base';
  await avecFetch((url, methode) => {
    if (url.endsWith('/pages/' + ID) && methode === 'GET') return repJson({ id: ID, parent: { type: 'data_source_id', data_source_id: parent } });
    if (url.endsWith('/pages/' + ID) && methode === 'PATCH') return repJson({ id: ID, url: 'https://notion.so/' + ID });
    return repJson({}, 500);
  }, async (vus) => {
    assert.equal((await relais.fetch(requete({ id: ID, statut: 'Fait' }, { chemin: '/action' }), env)).status, 403);
    parent = 'actions-1';
    const r = await relais.fetch(requete({ id: ID, statut: 'Fait' }, { chemin: '/action' }), env);
    assert.equal(r.status, 200);
    const patch = vus.find((v) => v.methode === 'PATCH');
    assert.equal(patch.corps.properties.Statut.select.name, 'Fait');
    assert.equal(patch.corps.properties['Faite le'].date.start, jourParis());
    assert.equal((await relais.fetch(requete({ id: 'pas-un-id', statut: 'Fait' }, { chemin: '/action' }), env)).status, 400);
    assert.equal((await relais.fetch(requete({ id: ID, statut: 'Supprimée' }, { chemin: '/action' }), env)).status, 400);
    assert.equal((await relais.fetch(requete({ id: ID, statut: 'Fait' }, { chemin: '/action', jeton: 'c'.repeat(64) }), env)).status, 401);
  });
});

test('Geri : FAIT et journal de décision lus et validés', () => {
  const brut = 'Bravo.\nFAIT: {"action":"a3"}\nFAIT: {"action":"A3"}\nFAIT: {"action":"x"}\nNOTION: {"projet":"kitvital","decision":"Accélérer","raison":"Lancement du 20/11","revue":"2026-12-01","objectif_mensuel":"300 €"}\nSUGGESTIONS: Et après ?';
  const a = analyser(brut);
  assert.deepEqual(a.faits, [{ action: 'A3' }]);
  assert.deepEqual(a.actions[0], { projet: 'kitvital', champs: { decision: 'Accélérer', objectif_mensuel: 300 }, journal: { raison: 'Lancement du 20/11', revue: '2026-12-01' } });
  assert.equal(a.texte, 'Bravo.');
  // Sans décision, pas de journal ; critère et date acceptés.
  assert.deepEqual(validerNotion({ projet: 'kitvital', critere_arret: 'Moins de 3 ventes', date_critere: '2026-12-31', raison: 'x' }), { projet: 'kitvital', champs: { critere_arret: 'Moins de 3 ventes', date_critere: '2026-12-31' } });
  assert.equal(validerNotion({ projet: 'kitvital', objectif_mensuel: -5 }), null);
  assert.match(consignes({ nom: 'Geri', date: 'lundi', contexte: '', notion: true, liste: true }), /FAIT: \{"action":"A3"\}/);
  assert.doesNotMatch(consignes({ nom: 'Geri', date: 'lundi', contexte: '', notion: true, liste: false }), /FAIT:/);
});

test('notion : une décision confirmée entre aussi au journal des décisions', async () => {
  const env = envDe(BASES);
  await avecFetch((url, methode) => {
    if (url.endsWith('/data_sources/projets-1/query')) return repJson({ results: [{ id: 'page-kv', url: 'https://notion.so/page-kv' }] });
    if (url.endsWith('/pages/page-kv')) return repJson({ id: 'page-kv', url: 'https://notion.so/page-kv' });
    if (url.endsWith('/pages') && methode === 'POST') return repJson({ id: 'd1', url: 'https://notion.so/d1' });
    return repJson({}, 500);
  }, async (vus) => {
    const r = await relais.fetch(requete({ projet: 'kitvital', projet_nom: 'KitVital', champs: { decision: 'Accélérer' }, journal: { raison: 'Lancement', attendu: 'Premières ventes' } }, { chemin: '/notion' }), env);
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.equal(j.journal.ok, true);
    const d = vus.find((v) => v.url.endsWith('/pages') && v.methode === 'POST').corps;
    assert.equal(d.parent.data_source_id, 'decisions-1');
    assert.equal(d.properties['Décision'].title[0].text.content, 'KitVital : Accélérer');
    assert.equal(d.properties.Choix.select.name, 'Accélérer');
    assert.equal(d.properties.Raison.rich_text[0].text.content, 'Lancement');
    assert.equal(d.properties['Revoir le'].date.start, jourParis(new Date(), 14));
    assert.equal(d.properties.Source.select.name, 'Geri');
  });
});

// ── Lectures ─────────────────────────────────────────────────────────────────
test('projets : mesures, actions, décisions et revenus servis ; une base illisible ne bloque rien', async () => {
  const env = envDe({ ...BASES, PLAUSIBLE_CLE: 'p', PLAUSIBLE_SITES: 'deswatts|deswatts.fr|kitvital' });
  const pg = (id, props) => ({ object: 'page', id, url: 'https://notion.so/' + id, properties: props });
  await avecFetch((url) => {
    if (url.includes('/projets-1/')) return repJson({ results: [pg('p1', { Projet: { title: t('KitVital') }, Id: { rich_text: t('KitVital') }, 'Indicateur clé': { rich_text: t('Visites 30 j') }, 'Cible indicateur': { number: 5000 } })] });
    if (url.includes('/mesures-1/')) return repJson({ results: [pg('m1', { Date: { date: { start: '2026-11-15' } }, 'Projet id': { rich_text: t('kitvital') }, Indicateur: { rich_text: t('Visites 30 j') }, Valeur: { number: 69 }, 'Étape entonnoir': { select: { name: 'Audience' } }, Source: { select: { name: 'Plausible' } } }), pg('m2', { Date: { date: null } })] });
    if (url.includes('/actions-1/')) return repJson({ results: [pg('a1', { Action: { title: t('Dépôt légal') }, 'Projet id': { rich_text: t('kitvital') }, Qui: { select: { name: 'Toi' } }, Impact: { select: { name: 'Obligation' } }, Statut: { select: { name: 'À faire' } }, 'Échéance': { date: { start: '2026-11-12' } },
      Type: { select: { name: 'Admin' } }, 'Priorité': { select: { name: 'P1' } }, Attend: { relation: [{ id: 'a0' }] }, 'Débloque': { relation: [] } })] });
    if (url.includes('/decisions-1/')) return repJson({ message: 'Could not find' }, 404);
    if (url.includes('/revenus-1/')) return repJson({ results: [pg('r1', { 'Libellé': { title: t('Vente') }, Date: { date: { start: '2026-11-16' } }, 'Montant (€)': { number: 9.9 }, 'Projet id': { rich_text: t('kitvital') }, Source: { select: { name: 'Payhip (automatique)' } }, 'Réf transaction': { rich_text: t('payhip:X') } })] });
    return repJson({ results: [] });
  }, async (vus) => {
    const r = await relais.fetch(requete(null, { methode: 'GET', chemin: '/projets' }), env);
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.equal(j.projets[0].id, 'kitvital');
    assert.equal(j.projets[0].cible, 5000);
    assert.deepEqual(j.mesures, [{ date: '2026-11-15', projet_id: 'kitvital', indicateur: 'Visites 30 j', valeur: 69, etape: 'Audience', source: 'Plausible', note: '' }]);
    assert.equal(j.actions[0].titre, 'Dépôt légal');
    assert.equal(j.actions[0].echeance, '2026-11-12');
    // Backlog (09/12/2026) : type, priorité, dépendances.
    assert.equal(j.actions[0].typologie, 'Admin');
    assert.equal(j.actions[0].priorite, 'P1');
    assert.deepEqual(j.actions[0].attend, ['a0']);
    assert.deepEqual(j.actions[0].debloque, []);
    assert.deepEqual(j.decisions, []);
    assert.equal(j.revenus[0].montant, 9.9);
    assert.equal(j.revenus[0].ref, 'payhip:X');
    assert.deepEqual(j.bases, { mesures: 'ok', actions: 'ok', decisions: 'erreur', revenus: 'ok', jalons: 'absent' });
    assert.deepEqual(j.connexions, { payhip: false, plausible: true, github: false, plausible_sites: [{ projet: 'deswatts', site: 'deswatts.fr', rattache: 'kitvital' }] });
    const filtreActions = vus.find((v) => v.url.includes('/actions-1/')).corps.filter;
    assert.equal(filtreActions.or[0].select.equals, 'À faire');
  });
});

test('indicateurs du rapport : clé=valeur, nombres reconnus', () => {
  assert.deepEqual(lireIndicateurs('retard_cumule=37; actions_toi=21\nfiabilite=82 %; plafond=3/5; x'), { retard_cumule: 37, actions_toi: 21, fiabilite: 82, plafond: '3/5' });
});

// ── Plausible ────────────────────────────────────────────────────────────────
// Faux Plausible : jours avec visites (les jours en « 5 » sans visite), agrégats, objectifs, classements.
function fauxPlausible(corps) {
  if (corps.site_id === 'sauvermonepargne.fr') return repJson({ error: 'Plan sans API' }, 402);
  const dims = corps.dimensions || [];
  if (dims[0] === 'time:day') {
    const [du, au] = corps.date_range;
    const res = [];
    for (let d = new Date(du + 'T00:00:00Z'); d <= new Date(au + 'T00:00:00Z'); d = new Date(d.getTime() + 86400000)) {
      const j = d.toISOString().slice(0, 10);
      if (j.endsWith('5')) continue;
      const v = j >= '2026-10-17' ? 3 : 1;
      res.push({ dimensions: [j], metrics: [v, v + 1, 2 * v] });
    }
    return repJson({ results: res });
  }
  if (dims[0] === 'event:goal') return repJson({ results: [{ dimensions: ['Clic marchand'], metrics: [1] }, { dimensions: ['Clic livret'], metrics: [4] }, { dimensions: ['A'], metrics: [2] }, { dimensions: ['B'], metrics: [0] }] });
  if (dims[0] === 'visit:source') return corps.order_by ? repJson({ error: 'order_by' }, 400) : repJson({ results: [{ dimensions: ['Direct / None'], metrics: [5] }, { dimensions: ['Google'], metrics: [9] }] });
  if (dims[0] === 'event:page') return repJson({ results: [{ dimensions: ['/livret'], metrics: [7] }, { dimensions: ['/'], metrics: [12] }] });
  return repJson({ results: [{ metrics: [corps.date_range[0] === '2026-10-17' ? 57 : 35], dimensions: [] }] });
}

test('relevé Plausible : périodes en cours et précédentes, jours complets, ligne du jour mise à jour', async () => {
  const env = envDe({ ...BASES, PLAUSIBLE_CLE: 'cle-plausible', PLAUSIBLE_SITES: 'kitvital|kitvital.fr; faux site; sauvermonepargne|sauvermonepargne.fr; deswatts|deswatts.fr|kitvital' });
  assert.deepEqual(sitesPlausible(env).map((x) => [x.projet, x.rattache]), [['kitvital', null], ['sauvermonepargne', null], ['deswatts', 'kitvital']]);
  const maintenant = new Date('2026-11-16T05:17:00Z');
  await avecFetch((url, methode, corps) => {
    if (url === 'https://plausible.io/api/v2/query') return fauxPlausible(corps);
    if (url.endsWith('/data_sources/projets-1/query')) return repJson({ results: [{ id: 'page-kv' }] });
    if (url.endsWith('/data_sources/mesures-1/query')) {
      const date = corps.filter.and[0].date.equals;
      return repJson({ results: date === '2026-11-16' ? [{ object: 'page', id: 'm-exist', properties: { Indicateur: { rich_text: t('Visites 30 j') } } }] : [] });
    }
    if (url.endsWith('/pages/m-exist') || url.endsWith('/pages')) return repJson({ id: 'ok' });
    return repJson({}, 500);
  }, async (vus) => {
    const { releverPlausible } = await import('../src/releve.js');
    const r = await releverPlausible(env, { maintenant, rang: 0 });
    assert.equal(r.date, '2026-11-16');
    assert.deepEqual(r.sites.map((x) => [x.site, x.ok, x.ecrites]), [['kitvital.fr', true, 12]]);
    const ecrits = vus.filter((v) => /\/pages(\/m-exist)?$/.test(v.url));
    assert.equal(ecrits.filter((v) => v.methode === 'PATCH').length, 1);
    const par = Object.fromEntries(ecrits.map((v) => [v.corps.properties.Indicateur.rich_text[0].text.content, v.corps.properties]));
    // 30 jours complets jusqu'au 15/11 (17/10 → 15/11) ; 25/10, 05/11 et 15/11 sans visite ; 4 visites par jour.
    assert.equal(par['Visites 30 j'].Valeur.number, 27 * 4);
    assert.equal(par['Visites 30 j (préc.)'].Valeur.number, 27 * 2);
    assert.equal(par['Visites 7 j'].Valeur.number, 6 * 4);
    assert.equal(par['Visites 7 j (préc.)'].Valeur.number, 6 * 4);
    assert.equal(par['Visiteurs 30 j'].Valeur.number, 57);
    assert.equal(par['Visiteurs 7 j'].Valeur.number, 35);
    assert.equal(par['Pages vues 30 j'].Valeur.number, 27 * 6);
    assert.equal(par['Visiteurs (jour)'].Date.date.start, '2026-11-15');
    assert.equal(par['Visiteurs (jour)'].Valeur.number, 0);
    assert.equal(par['Objectif « Clic livret » 7 j']['Étape entonnoir'].select.name, 'Intention');
    assert.ok(!par['Objectif « B » 7 j']);
    const jours = vus.find((v) => v.corps && (v.corps.dimensions || [])[0] === 'time:day').corps;
    assert.deepEqual(jours.date_range, ['2026-09-17', '2026-11-15']);
    assert.equal(vus.find((v) => v.url.includes('plausible')).init.headers.Authorization, 'Bearer cle-plausible');
    const deux = await releverPlausible(env, { maintenant, site: 'sauvermonepargne.fr' });
    assert.equal(deux.ok, false);
    assert.match(deux.sites[0].erreur, /402/);
    assert.equal((await releverPlausible(env, { maintenant, site: 'inconnu.fr' })).raison, 'Aucun site à relever.');
  });
  const sans = await (await import('../src/releve.js')).releverPlausible(envDe(BASES));
  assert.equal(sans.ok, false);
});

test('audience : 90 jours complets, sources et pages triées, un site en erreur ne bloque pas les autres', async () => {
  const env = envDe({ ...BASES, PLAUSIBLE_CLE: 'cle-plausible', PLAUSIBLE_SITES: 'kitvital|kitvital.fr; sauvermonepargne|sauvermonepargne.fr; deswatts|deswatts.fr|kitvital' });
  assert.equal((await relais.fetch(requete(null, { methode: 'GET', chemin: '/audience' }), envDe(BASES))).status, 501);
  await avecFetch((url, methode, corps) => fauxPlausible(corps), async () => {
    const r = await relais.fetch(requete(null, { methode: 'GET', chemin: '/audience' }), env);
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.sites.length, 3);
    const kv = j.sites[0];
    assert.equal(kv.erreur, null);
    assert.equal(kv.jours.length, 91);
    assert.equal(kv.jours[0].date, j.du);
    assert.equal(kv.jours.at(-1).date, j.au);
    assert.ok(kv.jours.filter((x) => x.date.endsWith('5')).every((x) => x.visites === 0));
    assert.deepEqual(kv.sources.map((x) => x.nom), ['Google', 'Direct / None']);
    assert.deepEqual(kv.pages.map((x) => x.chemin), ['/', '/livret']);
    assert.match(j.sites[1].erreur, /402/);
    assert.deepEqual(j.sites[1].jours, []);
    assert.equal(j.sites[2].rattache, 'kitvital');
    assert.equal((await relais.fetch(requete(null, { methode: 'GET', chemin: '/audience', jeton: 'c'.repeat(64) }), env)).status, 401);
  });
});

test('relevé : chaque passage programmé relève son site, un passage inconnu relève tout', async () => {
  const env = envDe({ ...BASES, PLAUSIBLE_CLE: 'p', PLAUSIBLE_SITES: 'a|a.fr; b|b.fr; c|c.fr' });
  const passer = async (evenement) => {
    const appels = [];
    await avecFetch((url, methode, corps) => { if (corps && corps.site_id) appels.push(corps.site_id); return repJson({ results: [] }); }, async () => {
      let attendu = null;
      await relais.scheduled(evenement, env, { waitUntil: (p) => { attendu = p; } });
      await attendu;
    });
    return [...new Set(appels)];
  };
  assert.deepEqual(await passer({ cron: '19 5 * * *' }), ['b.fr']);
  assert.deepEqual(await passer({}), ['a.fr', 'b.fr', 'c.fr']);
  let p = null;
  await relais.scheduled({}, envDe(BASES), { waitUntil: (x) => { p = x; } });
  assert.ok(p && typeof p.then === 'function');
  await p;
});

// ── GitHub ───────────────────────────────────────────────────────────────────
test('suivi GitHub : pull requests ouvertes, dernier commit et échecs récents, en lecture seule', async () => {
  const env = envDe({ ...BASES, GITHUB_LECTURE: 'ghp_lecture', GITHUB_PROPRIETAIRE: 'Ouzgane', GITHUB_DEPOTS: 'pare-72h=kitvital; ../x=y; trading5=trader5' });
  assert.equal(depotsSuivis(env).length, 2);
  assert.equal((await relais.fetch(requete(null, { methode: 'GET', chemin: '/suivi' }), envDe(BASES))).status, 501);
  const recent = new Date(Date.now() - 86400000).toISOString();
  await avecFetch((url, methode) => {
    assert.equal(methode, 'GET');
    if (url.includes('/trading5/')) return repJson({ message: 'Not Found' }, 404);
    if (url.includes('/pulls')) return repJson([{ number: 17, title: 'Nouveau guide', created_at: '2026-11-12T05:55:00Z', html_url: 'https://github.com/o/r/pull/17', draft: false }]);
    if (url.includes('/commits')) return repJson([{ commit: { message: 'Rédaction\n\ncorps', committer: { date: '2026-11-15T13:00:00Z' } }, html_url: 'https://github.com/o/r/commit/1' }]);
    if (url.includes('/actions/runs')) return repJson({ workflow_runs: [{ name: 'Demande', conclusion: 'failure', created_at: recent, html_url: 'u' }, { name: 'Vieux', conclusion: 'failure', created_at: '2026-01-01T00:00:00Z' }] });
    return repJson({}, 500);
  }, async (vus) => {
    const r = await relais.fetch(requete(null, { methode: 'GET', chemin: '/suivi' }), env);
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.depots[0].prs[0].numero, 17);
    assert.equal(j.depots[0].dernier_commit.message, 'Rédaction');
    assert.equal(j.depots[0].echecs.length, 1);
    assert.equal(j.depots[1].erreur, 'GitHub 404');
    assert.ok(vus.every((v) => v.init.headers.Authorization === 'Bearer ghp_lecture'));
    assert.ok(vus.every((v) => v.url.startsWith('https://api.github.com/repos/Ouzgane/')));
  });
});

// ── Copie de GERI : aucune valeur du propriétaire d'origine par défaut ───────
test('sans GITHUB_PROPRIETAIRE ni PAYHIP_PROJET : rien n’est lu chez un autre compte, ni rattaché à un autre projet', async () => {
  await avecFetch(() => { throw new Error('aucun appel attendu'); }, async (vus) => {
    const s = await suiviGithub({ GITHUB_LECTURE: 'x', GITHUB_DEPOTS: 'site=mon-site' });
    assert.deepEqual(s.depots.map((d) => d.erreur), ['GITHUB_PROPRIETAIRE manquant']);
    assert.equal(vus.length, 0);
  });
  assert.equal(versLigne({ ...VENTE }, '').projet_id, '');
});

// ── Jalons (page « Plan et actions ») ───────────────────────────────────────
test('projets : les jalons sont lus avec leur période, et la base reste facultative', async () => {
  const jalon = (id, titre, date, etat) => ({ object: 'page', id, url: 'https://notion.so/' + id, properties: {
    Jalon: { title: t(titre) }, 'Projet id': { rich_text: t('Videos-IA') }, Date: { date }, 'État': { select: etat ? { name: etat } : null },
    Source: { rich_text: t('Fiche') }, Note: { rich_text: [] },
  } });
  const routeur = (jalonsEnPanne) => (url) => {
    if (url.endsWith('/data_sources/projets-1/query')) return repJson({ results: [{ object: 'page', id: 'p1', properties: { Projet: { title: t('Vidéos IA') }, Id: { rich_text: t('videos-ia') } } }] });
    if (url.endsWith('/data_sources/jalons-1/query')) return jalonsEnPanne ? repJson({ message: 'x' }, 404) : repJson({ results: [
      jalon('j1', 'Passage en clients réels', { start: '2026-12-03', end: '2027-01-31' }, 'En cours'),
      jalon('j2', 'Ouverture aux fondateurs', { start: '2026-12-15', end: null }, 'À venir'),
      jalon('j3', 'Ancienne piste', { start: '2026-11-01', end: null }, 'Abandonné'),
      jalon('j4', 'Décision à venir', null, 'À venir'),
    ] });
    return repJson({ results: [] });
  };
  const env = envDe({ ...BASES, NOTION_JALONS: 'jalons-1' });
  await avecFetch(routeur(false), async () => {
    const j = await (await relais.fetch(requete(null, { chemin: '/projets', methode: 'GET' }), env)).json();
    assert.equal(j.bases.jalons, 'ok');
    assert.deepEqual(j.jalons.map((x) => [x.titre, x.projet_id, x.debut, x.fin, x.etat]), [
      ['Passage en clients réels', 'videos-ia', '2026-12-03', '2027-01-31', 'En cours'],
      ['Ouverture aux fondateurs', 'videos-ia', '2026-12-15', null, 'À venir'],
      ['Décision à venir', 'videos-ia', null, null, 'À venir'],
    ]);
  });
  await avecFetch(routeur(true), async () => {
    const r = await relais.fetch(requete(null, { chemin: '/projets', methode: 'GET' }), env);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.bases.jalons, 'erreur');
    assert.deepEqual(j.jalons, []);
    assert.equal(j.projets.length, 1);
  });
  await avecFetch(routeur(false), async () => {
    const j = await (await relais.fetch(requete(null, { chemin: '/projets', methode: 'GET' }), envDe(BASES))).json();
    assert.equal(j.bases.jalons, 'absent');
  });
});

// ── Détail d'une action (page « Plan et actions » et « Ta liste ») ──────────
test('action : le détail lit les champs et le contenu de la page, seulement dans la base Actions', async () => {
  const env = envDe(BASES);
  const ID = '429e1d65c58881dfbdf9fa0ea5ccb357';
  const rt = (texte, extra = {}) => ({ plain_text: texte, href: extra.href || null, annotations: { bold: !!extra.g, italic: false, code: !!extra.c } });
  let parent = 'actions-1';
  await avecFetch((url, methode) => {
    if (url.endsWith('/pages/' + ID) && methode === 'GET') return repJson({ id: '429e1d65-c588-81df-bdf9-fa0ea5ccb357', url: 'https://notion.so/' + ID, parent: { type: 'data_source_id', data_source_id: parent }, properties: {
      Action: { title: [rt('Indexation Google, lot 1 sur 5')] }, 'Projet id': { rich_text: t('kitvital') }, Qui: { select: { name: 'Toi' } }, Impact: { select: { name: 'Revenu' } },
      Statut: { select: { name: 'À faire' } }, 'Échéance': { date: { start: '2026-12-01' } }, 'Ouverte le': { date: { start: '2026-12-01' } },
      'Où la mener': { rich_text: [rt('Search Console', { href: 'https://search.google.com/search-console' }), rt(', propriété kitvital.fr')] }, Source: { rich_text: t('Session du 01/12') },
    } });
    if (url.includes('/blocks/429e1d65-c588-81df-bdf9-fa0ea5ccb357/children')) return repJson({ results: [
      { type: 'paragraph', paragraph: { rich_text: [rt('Pour chaque adresse : '), rt('Demander l’indexation', { g: true })] } },
      { type: 'bulleted_list_item', bulleted_list_item: { rich_text: [rt('https://kitvital.fr/kits/premiers-secours', { href: 'https://kitvital.fr/kits/premiers-secours' })] } },
      { type: 'bulleted_list_item', has_children: true, id: 'b2', bulleted_list_item: { rich_text: [rt('Lien piégé', { href: 'javascript:alert(1)' })] } },
      { type: 'image', image: {} },
      { type: 'to_do', to_do: { rich_text: [rt('Vérifier')], checked: true } },
    ], has_more: false });
    if (url.includes('/blocks/b2/children')) return repJson({ results: [{ type: 'bulleted_list_item', bulleted_list_item: { rich_text: [rt('sous-point')] } }] });
    return repJson({}, 500);
  }, async () => {
    const r = await relais.fetch(requete(null, { chemin: '/action?id=' + ID, methode: 'GET' }), env);
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.titre, 'Indexation Google, lot 1 sur 5');
    assert.equal(d.echeance, '2026-12-01');
    assert.deepEqual(d.ou_riche[0], { t: 'Search Console', l: 'https://search.google.com/search-console' });
    assert.deepEqual(d.blocs.map((b) => b.type), ['p', 'li', 'li', 'todo']);
    assert.deepEqual(d.blocs[0].texte[1], { t: 'Demander l’indexation', g: true });
    assert.equal(d.blocs[1].texte[0].l, 'https://kitvital.fr/kits/premiers-secours');
    assert.equal(d.blocs[2].texte[0].l, undefined, 'un lien javascript: n’est jamais servi');
    assert.deepEqual(d.blocs[2].enfants, [{ type: 'li', texte: [{ t: 'sous-point' }] }]);
    assert.equal(d.blocs[3].fait, true);
    parent = 'autre-base';
    assert.equal((await relais.fetch(requete(null, { chemin: '/action?id=' + ID, methode: 'GET' }), env)).status, 403);
    assert.equal((await relais.fetch(requete(null, { chemin: '/action?id=pas-un-id', methode: 'GET' }), env)).status, 400);
    assert.equal((await relais.fetch(requete(null, { chemin: '/action?id=' + ID, methode: 'GET', jeton: 'c'.repeat(64) }), env)).status, 401);
  });
});
