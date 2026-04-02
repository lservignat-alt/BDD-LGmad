/**
 * catalogue-db.js — Moteur IndexedDB LGm@d
 * Base de données locale persistante pour le catalogue produits.
 */

const DB_NAME    = 'lgmad-catalogue';
const DB_VERSION = 1;
const STORE      = 'produits';

/* ------------------------------------------------------------------ */
/*  Ouverture / initialisation de la base                              */
/* ------------------------------------------------------------------ */

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'reference' });
        store.createIndex('categorie', 'categorie', { unique: false });
      }
    };

    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror   = (e) => reject(e.target.error);
  });
}

/* ------------------------------------------------------------------ */
/*  CRUD produits                                                       */
/* ------------------------------------------------------------------ */

/** Ajoute ou remplace un produit (upsert par référence). */
async function upsertProduit(produit) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).put(produit);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/** Retourne tous les produits. */
async function getAllProduits() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/** Retourne un produit par référence. */
async function getProduit(reference) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(reference);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/** Supprime un produit par référence. */
async function deleteProduit(reference) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).delete(reference);
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}

/** Supprime TOUS les produits. */
async function clearAllProduits() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).clear();
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}

/** Compte le nombre de produits. */
async function countProduits() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/* ------------------------------------------------------------------ */
/*  Import CSV                                                          */
/* ------------------------------------------------------------------ */

/**
 * Colonnes attendues (insensibles à la casse, espaces tolérés) :
 *   reference | nom | prix_ttc | base_lppr | categorie | badges | image_url
 *
 * Retourne { inserted, updated, errors[] }
 */
async function importCSV(csvText) {
  const lines  = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const result = { inserted: 0, updated: 0, errors: [] };

  if (lines.length < 2) {
    result.errors.push('Le fichier CSV est vide ou ne contient pas de données.');
    return result;
  }

  /* Lecture de l'en-tête */
  const headers = parseCSVLine(lines[0]).map(h =>
    h.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
  );

  const COL = {
    reference : findCol(headers, ['reference', 'ref', 'r_f_rence']),
    nom       : findCol(headers, ['nom', 'nom_produit', 'name', 'libelle']),
    prix_ttc  : findCol(headers, ['prix_ttc', 'prix', 'price', 'tarif_ttc']),
    base_lppr : findCol(headers, ['base_lppr', 'lppr', 'remboursement']),
    categorie : findCol(headers, ['categorie', 'cat_gorie', 'category', 'parcours']),
    badges    : findCol(headers, ['badges', 'badge', 'type', 'modes']),
    image_url   : findCol(headers, ['image_url', 'image', 'photo', 'visuel']),
    code_lppr   : findCol(headers, ['code_lppr', 'code_lppr', 'lppr_code']),
    description : findCol(headers, ['description', 'desc', 'texte']),
    points_forts: findCol(headers, ['points_forts', 'points_fort', 'avantages']),
    expert      : findCol(headers, ['expert', 'mot_expert', 'conseil_expert']),
    specs       : findCol(headers, ['specs', 'caracteristiques', 'caracteristiques_techniques']),
    documents   : findCol(headers, ['documents', 'docs', 'fichiers']),
    recommande  : findCol(headers, ['recommande', 'recommended', 'mise_en_avant', 'vedette']),
  };

  if (COL.reference === -1) {
    result.errors.push('Colonne "reference" introuvable dans le CSV.');
    return result;
  }
  if (COL.nom === -1) {
    result.errors.push('Colonne "nom" introuvable dans le CSV.');
    return result;
  }

  const existingRefs = new Set(
    (await getAllProduits()).map(p => p.reference)
  );

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    try {
      const cols = parseCSVLine(line);

      const reference = get(cols, COL.reference);
      const nom       = get(cols, COL.nom);

      if (!reference || !nom) {
        result.errors.push(`Ligne ${i + 1} ignorée : référence ou nom manquant.`);
        continue;
      }

      const produit = {
        reference,
        nom,
        prix_ttc    : parseFloat(get(cols, COL.prix_ttc, '0').replace(',', '.')) || 0,
        base_lppr   : parseFloat(get(cols, COL.base_lppr, '0').replace(',', '.')) || 0,
        code_lppr   : get(cols, COL.code_lppr, ''),
        categorie   : get(cols, COL.categorie, ''),
        badges      : parseBadges(get(cols, COL.badges, '')),
        image_url   : get(cols, COL.image_url, ''),
        description : get(cols, COL.description, ''),
        points_forts: get(cols, COL.points_forts, ''),
        expert      : get(cols, COL.expert, ''),
        specs       : parseSpecs(get(cols, COL.specs, '')),
        documents   : parseDocs(get(cols, COL.documents, '')),
        recommande  : parseRecommande(get(cols, COL.recommande, '')),
        imported_at : new Date().toISOString(),
      };

      const isUpdate = existingRefs.has(reference);
      await upsertProduit(produit);

      if (isUpdate) result.updated++;
      else          result.inserted++;

    } catch (err) {
      result.errors.push(`Ligne ${i + 1} : ${err.message}`);
    }
  }

  return result;
}

/* ------------------------------------------------------------------ */
/*  Helpers internes                                                    */
/* ------------------------------------------------------------------ */

function findCol(headers, candidates) {
  for (const c of candidates) {
    const i = headers.indexOf(c);
    if (i !== -1) return i;
  }
  return -1;
}

function get(cols, idx, fallback = '') {
  if (idx === -1 || idx >= cols.length) return fallback;
  return (cols[idx] || '').trim();
}

function parseBadges(raw) {
  return raw
    .split(/[,;|/]/)
    .map(b => b.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Recommande : accepte oui/yes/1/true (insensible à la casse)
 */
function parseRecommande(raw) {
  if (!raw) return false;
  return ['oui','yes','1','true','x'].includes(raw.trim().toLowerCase());
}

/**
 * Specs format : "Hauteur réglable:79 à 100 cm|Poids:9,8 kg"
 * Returns [{label, valeur}]
 */
function parseSpecs(raw) {
  if (!raw) return [];
  return raw.split('|').map(s => {
    const [label, valeur] = s.split(':');
    return { label: (label||'').trim(), valeur: (valeur||'').trim() };
  }).filter(s => s.label && s.valeur);
}

/**
 * Docs format : "Fiche technique:https://url.com|Manuel:https://url2.com"
 * Returns [{label, url}]
 */
function parseDocs(raw) {
  if (!raw) return [];
  return raw.split('|').map(d => {
    const [label, url] = d.split(':');
    return { label: (label||'').trim(), url: (url||'').trim() };
  }).filter(d => d.label);
}

/** Parseur CSV simple : gère les guillemets doubles. */
function parseCSVLine(line) {
  const result = [];
  let current  = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch   = line[i];
    const next = line[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') { current += '"'; i++; }
      else if (ch === '"')            { inQuotes = false; }
      else                            { current += ch; }
    } else {
      if (ch === '"')       { inQuotes = true; }
      else if (ch === '|')  { result.push(current); current = ''; }
      else                  { current += ch; }
    }
  }
  result.push(current);
  return result;
}

/* ------------------------------------------------------------------ */
/*  Export global                                                       */
/* ------------------------------------------------------------------ */

/** Retourne uniquement les produits marqués recommandés. */
async function getProduitsRecommandes() {
  const all = await getAllProduits();
  return all.filter(p => p.recommande === true);
}

window.CatalogueDB = {
  openDB,
  upsertProduit,
  getAllProduits,
  getProduit,
  deleteProduit,
  clearAllProduits,
  countProduits,
  importCSV,
  getProduitsRecommandes,
};
