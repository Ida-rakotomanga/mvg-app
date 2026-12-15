/* MVG — Inventaire de l'atelier (matériel & fournitures) — chargé après mvg_secure.js
   Données : DB.invAtelier = {items:[], sessions:[]}  (synchronisées comme le reste). */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof nav !== 'function') return;

  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var NB = function (n) { return (Math.round((n || 0) * 100) / 100).toLocaleString('fr-FR'); };
  var AR = function (n) { return (typeof fmt === 'function' ? fmt(n) : Math.round(n) + ' Ar').replace(/[  ]/g, ' '); };
  var today = function () { var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  var newId = function () { return typeof uid === 'function' ? uid('inv') : 'inv_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  /* ── Départements (catégories) ── */
  var CATS = [
    { id: 'coupe', ico: '✂️', nom: 'Coupe & traçage', dep: 'Production' },
    { id: 'couture', ico: '🧵', nom: 'Couture & machines', dep: 'Production' },
    { id: 'mercerie', ico: '🧷', nom: 'Mercerie & fournitures', dep: 'Achats' },
    { id: 'impression', ico: '🖨️', nom: 'Impression & personnalisation', dep: 'Production' },
    { id: 'finition', ico: '♨️', nom: 'Repassage & finitions', dep: 'Production' },
    { id: 'emballage', ico: '📦', nom: 'Emballage & expédition', dep: 'Logistique' },
    { id: 'outillage', ico: '🔧', nom: 'Outillage & maintenance', dep: 'Maintenance' },
    { id: 'mobilier', ico: '🪑', nom: 'Mobilier & rangement', dep: 'Atelier' },
    { id: 'bureau', ico: '🧾', nom: 'Bureau & comptabilité', dep: 'Compta / Admin' },
    { id: 'rh', ico: '👥', nom: 'RH, hygiène & sécurité', dep: 'RH' }
  ];
  var ETATS = ['Neuf', 'Bon', 'Usé', 'À réparer', 'Hors service'];

  /* [catégorie, nom, type (m = matériel durable, f = fourniture consommable), unité, seuil d'alerte] */
  var DEFAUT = [
    ['coupe', 'Ciseaux de tailleur', 'm', 'pièce'], ['coupe', 'Ciseaux à papier (patrons)', 'm', 'pièce'], ['coupe', 'Cutter rotatif', 'm', 'pièce'],
    ['coupe', 'Lames de rechange cutter rotatif', 'f', 'boîte', 1], ['coupe', 'Tapis de coupe', 'm', 'pièce'], ['coupe', 'Règle de couturière (60 cm)', 'm', 'pièce'],
    ['coupe', 'Équerre / règle courbe', 'm', 'pièce'], ['coupe', 'Mètre ruban', 'm', 'pièce'], ['coupe', 'Craie de tailleur', 'f', 'pièce', 3],
    ['coupe', 'Papier patron / papier kraft', 'f', 'rouleau', 1], ['coupe', 'Poids de coupe', 'm', 'pièce'], ['coupe', 'Épingles à tête', 'f', 'boîte', 2],
    ['coupe', 'Pinces à tissu (clips)', 'f', 'sachet', 1], ['coupe', 'Cranteuse / pince à cran', 'm', 'pièce'],
    ['couture', 'Machine à coudre droite (piqueuse)', 'm', 'pièce'], ['couture', 'Surjeteuse (overlock)', 'm', 'pièce'], ['couture', 'Machine recouvreuse', 'm', 'pièce'],
    ['couture', 'Machine boutonnière / zig-zag', 'm', 'pièce'], ['couture', 'Pied de biche universel', 'm', 'pièce'], ['couture', 'Pied de biche pour fermeture éclair', 'm', 'pièce'],
    ['couture', 'Pied de biche ourlet invisible', 'm', 'pièce'], ['couture', 'Pied de biche téflon / pied-de-biche cuir', 'm', 'pièce'], ['couture', 'Aiguilles machine (jersey / stretch)', 'f', 'boîte', 2],
    ['couture', 'Aiguilles machine (universelles)', 'f', 'boîte', 2], ['couture', 'Aiguilles à main', 'f', 'boîte', 1], ['couture', 'Canettes', 'f', 'pièce', 10],
    ['couture', 'Fil à coudre (noir)', 'f', 'bobine', 5], ['couture', 'Fil à coudre (blanc)', 'f', 'bobine', 5], ['couture', 'Fil à coudre (couleurs)', 'f', 'bobine', 10],
    ['couture', 'Cônes de fil surjeteuse', 'f', 'cône', 4], ['couture', 'Découvit (découd-vite)', 'm', 'pièce'], ['couture', 'Ciseaux à fils (petits)', 'm', 'pièce'],
    ['couture', 'Dés à coudre', 'm', 'pièce'], ['couture', 'Pelote d\'épingles', 'm', 'pièce'], ['couture', 'Enfile-aiguille', 'm', 'pièce'],
    ['mercerie', 'Fermetures éclair (20 cm)', 'f', 'pièce', 20], ['mercerie', 'Fermetures éclair (50 cm)', 'f', 'pièce', 10], ['mercerie', 'Fermetures éclair (60 cm) sac', 'f', 'pièce', 10],
    ['mercerie', 'Curseurs de fermeture', 'f', 'pièce', 20], ['mercerie', 'Boutons', 'f', 'pièce', 50], ['mercerie', 'Boutons-pression', 'f', 'pièce', 50],
    ['mercerie', 'Œillets métalliques', 'f', 'pièce', 50], ['mercerie', 'Élastique', 'f', 'mètre', 10], ['mercerie', 'Cordon / cordelette (capuche)', 'f', 'mètre', 10],
    ['mercerie', 'Bord-côte (poignets, col)', 'f', 'mètre', 5], ['mercerie', 'Sangle (bandoulière)', 'f', 'mètre', 10], ['mercerie', 'Boucles / mousquetons / anneaux', 'f', 'pièce', 20],
    ['mercerie', 'Velcro (auto-agrippant)', 'f', 'mètre', 5], ['mercerie', 'Étiquettes de marque MVG', 'f', 'pièce', 100], ['mercerie', 'Étiquettes de taille', 'f', 'pièce', 100],
    ['mercerie', 'Étiquettes d\'entretien', 'f', 'pièce', 100], ['mercerie', 'Vysiline / entoilage thermocollant', 'f', 'mètre', 5], ['mercerie', 'Biais / ruban de finition', 'f', 'mètre', 5],
    ['mercerie', 'Ruban gros-grain', 'f', 'mètre', 5], ['mercerie', 'Mousse / molleton d\'épaisseur (sac)', 'f', 'mètre', 2], ['mercerie', 'Doublure', 'f', 'mètre', 5],
    ['impression', 'Imprimante DTF', 'm', 'pièce'], ['impression', 'Film DTF (rouleau)', 'f', 'rouleau', 1], ['impression', 'Poudre thermocollante DTF', 'f', 'kg', 1],
    ['impression', 'Encres DTF (CMJN)', 'f', 'cartouche', 2], ['impression', 'Encre blanche DTF', 'f', 'cartouche', 2], ['impression', 'Presse à chaud', 'm', 'pièce'],
    ['impression', 'Four / plaque de séchage du film', 'm', 'pièce'], ['impression', 'Feuille téflon / papier de protection', 'f', 'pièce', 2], ['impression', 'Ruban thermique', 'f', 'rouleau', 2],
    ['impression', 'Cadres de sérigraphie', 'm', 'pièce'], ['impression', 'Racles de sérigraphie', 'm', 'pièce'], ['impression', 'Émulsion photosensible', 'f', 'pot', 1],
    ['impression', 'Encre sérigraphie / plastisol', 'f', 'pot', 2], ['impression', 'Flex / vinyle thermocollant', 'f', 'rouleau', 1], ['impression', 'Plotter de découpe', 'm', 'pièce'],
    ['impression', 'Papier transfert', 'f', 'paquet', 1], ['impression', 'Machine à broder', 'm', 'pièce'], ['impression', 'Fil à broder', 'f', 'bobine', 10],
    ['finition', 'Fer à repasser', 'm', 'pièce'], ['finition', 'Centrale vapeur', 'm', 'pièce'], ['finition', 'Table à repasser', 'm', 'pièce'],
    ['finition', 'Pattemouille / tissu de protection', 'm', 'pièce'], ['finition', 'Brosse / rouleau anti-peluches', 'f', 'pièce', 2], ['finition', 'Pistolet à étiquettes / fils de fixation', 'm', 'pièce'],
    ['finition', 'Pistolet détacheur / spray nettoyant', 'f', 'flacon', 1], ['finition', 'Cintres', 'f', 'pièce', 30], ['finition', 'Mannequin de couture', 'm', 'pièce'],
    ['emballage', 'Sachets plastique transparents', 'f', 'pièce', 100], ['emballage', 'Sachets d\'expédition (mailers)', 'f', 'pièce', 50], ['emballage', 'Boîtes en carton', 'f', 'pièce', 20],
    ['emballage', 'Papier de soie', 'f', 'paquet', 2], ['emballage', 'Ruban adhésif d\'emballage', 'f', 'rouleau', 3], ['emballage', 'Dévidoir de ruban adhésif', 'm', 'pièce'],
    ['emballage', 'Étiquettes autocollantes (adresses)', 'f', 'rouleau', 2], ['emballage', 'Cartes de remerciement / flyers', 'f', 'pièce', 100], ['emballage', 'Sacs cadeaux', 'f', 'pièce', 20],
    ['emballage', 'Scotch double face', 'f', 'rouleau', 2],
    ['outillage', 'Tournevis (jeu)', 'm', 'jeu'], ['outillage', 'Clés / pinces (jeu)', 'm', 'jeu'], ['outillage', 'Pince à œillets / pince à pressions', 'm', 'pièce'],
    ['outillage', 'Marteau', 'm', 'pièce'], ['outillage', 'Huile pour machine à coudre', 'f', 'flacon', 1], ['outillage', 'Pinceau / brosse de nettoyage machine', 'm', 'pièce'],
    ['outillage', 'Pied de biche (outil de démontage)', 'm', 'pièce'], ['outillage', 'Lampe de travail / lampe loupe', 'm', 'pièce'], ['outillage', 'Rallonges / multiprises', 'm', 'pièce'],
    ['outillage', 'Stabilisateur / onduleur', 'm', 'pièce'], ['outillage', 'Pièces de rechange (courroies, griffes)', 'f', 'pièce', 2],
    ['mobilier', 'Table de coupe', 'm', 'pièce'], ['mobilier', 'Tables de couture', 'm', 'pièce'], ['mobilier', 'Chaises de travail', 'm', 'pièce'],
    ['mobilier', 'Étagères de rangement', 'm', 'pièce'], ['mobilier', 'Bacs / caisses de rangement', 'm', 'pièce'], ['mobilier', 'Portant à vêtements', 'm', 'pièce'],
    ['mobilier', 'Miroir', 'm', 'pièce'], ['mobilier', 'Armoire / casier', 'm', 'pièce'],
    ['bureau', 'Papier A4 (ramettes)', 'f', 'ramette', 2], ['bureau', 'Stylos', 'f', 'pièce', 10], ['bureau', 'Marqueurs / feutres', 'f', 'pièce', 5],
    ['bureau', 'Cahiers / carnets de commandes', 'f', 'pièce', 2], ['bureau', 'Calculatrice', 'm', 'pièce'], ['bureau', 'Classeurs / chemises', 'f', 'pièce', 5],
    ['bureau', 'Agrafeuse + agrafes', 'm', 'pièce'], ['bureau', 'Tampon / cachet de l\'entreprise', 'm', 'pièce'], ['bureau', 'Cartouches d\'imprimante bureau', 'f', 'pièce', 1],
    ['bureau', 'Ordinateur / tablette', 'm', 'pièce'], ['bureau', 'Téléphone professionnel', 'm', 'pièce'], ['bureau', 'Carnet de factures / reçus', 'f', 'pièce', 2],
    ['rh', 'Trousse de premiers secours', 'm', 'pièce'], ['rh', 'Pansements / désinfectant', 'f', 'boîte', 1], ['rh', 'Extincteur', 'm', 'pièce'],
    ['rh', 'Masques de protection', 'f', 'boîte', 1], ['rh', 'Gants de protection', 'f', 'paire', 4], ['rh', 'Tabliers / blouses', 'm', 'pièce'],
    ['rh', 'Ventilateur / climatisation', 'm', 'pièce'], ['rh', 'Eau potable / gobelets', 'f', 'pack', 2], ['rh', 'Produits d\'entretien (balai, savon)', 'f', 'pièce', 2],
    ['rh', 'Poubelles / sacs poubelle', 'f', 'pièce', 10], ['rh', 'Registre / fiche de présence', 'f', 'pièce', 1]
  ];

  function D() { if (!DB.invAtelier || typeof DB.invAtelier !== 'object') DB.invAtelier = { items: [], sessions: [] }; if (!Array.isArray(DB.invAtelier.items)) DB.invAtelier.items = []; if (!Array.isArray(DB.invAtelier.sessions)) DB.invAtelier.sessions = []; return DB.invAtelier; }
  function catOf(id) { return CATS.find(function (c) { return c.id === id; }) || CATS[CATS.length - 1]; }
  function sauver() { if (typeof save === 'function') save(); }
  function ok(msg) { if (typeof showToast === 'function') showToast(msg, 4000); }

  var ST = { q: '', filtre: '', mode: false, compte: {}, histo: false };
  var OPEN_KEY = 'mvg_inv_open';
  function lireOpen() { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || 'null'); } catch (e) { return null; } }
  function ecrireOpen(o) { try { localStorage.setItem(OPEN_KEY, JSON.stringify(o)); } catch (e) { } }

  /* ── Calculs ── */
  function statutArt(it) {
    if (!it.dateCompte && !(it.type === 'm' && (it.etat === 'Hors service' || it.etat === 'À réparer'))) return { k: 'nc', t: 'À compter', c: '#8b949e' };
    if (it.type === 'f') {
      var s = it.seuil || 0;
      if (it.qty <= 0 && s > 0) return { k: 'rupture', t: 'Rupture', c: '#f85149' };
      if (s > 0 && it.qty <= s) return { k: 'bas', t: 'Stock bas', c: '#e3b341' };
      return { k: 'ok', t: 'OK', c: '#56d364' };
    }
    if (it.etat === 'Hors service') return { k: 'rempl', t: 'Hors service', c: '#f85149' };
    if (it.etat === 'À réparer') return { k: 'rempl', t: 'À réparer', c: '#e3b341' };
    if (it.qty <= 0) return { k: 'rupture', t: 'Manquant', c: '#f85149' };
    return { k: 'ok', t: it.etat || 'Bon', c: '#56d364' };
  }
  function aRacheter(it) { var s = statutArt(it); return s.k === 'rupture' || s.k === 'bas' || s.k === 'rempl'; }
  function qteRachat(it) { if (it.type !== 'f') return 1; return Math.max(1, (it.seuil || 0) * 2 - (it.qty || 0)); }
  function valeur(it) { return (it.qty || 0) * (it.prix || 0); }
  function filtreOk(it) {
    var q = ST.q.trim().toLowerCase();
    if (q && (it.nom + ' ' + (it.lieu || '') + ' ' + (it.resp || '') + ' ' + (it.fournisseur || '') + ' ' + catOf(it.cat).nom).toLowerCase().indexOf(q) < 0) return false;
    switch (ST.filtre) {
      case 'achat': return aRacheter(it);
      case 'm': return it.type === 'm';
      case 'f': return it.type === 'f';
      case 'repar': return it.type === 'm' && (it.etat === 'Usé' || it.etat === 'À réparer' || it.etat === 'Hors service');
      case 'noncompte': return !it.dateCompte;
    }
    return true;
  }

  /* ── Page ── */
  function css() {
    if ($('inv-css')) return; var s = document.createElement('style'); s.id = 'inv-css';
    s.textContent = '.inv-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}.inv-kpi{background:var(--s2);border:1px solid var(--br);border-radius:var(--r8);padding:9px 12px}.inv-kpi .k{font-size:10px;color:var(--tx3);text-transform:uppercase;letter-spacing:.05em}.inv-kpi .v{font-family:var(--mono);font-size:19px;font-weight:700;margin-top:2px}' +
      '.inv-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0}.inv-bar .inp{padding:5px 8px;font-size:12px}' +
      '.inv-cat{background:var(--s2);border:1px solid var(--br);border-radius:var(--r8);margin:8px 0;overflow:hidden}.inv-cat>summary{cursor:pointer;list-style:none;padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:600;font-size:13px}.inv-cat>summary::-webkit-details-marker{display:none}.inv-cat>summary::before{content:"▸";color:var(--gd);transition:transform .15s}.inv-cat[open]>summary::before{transform:rotate(90deg)}' +
      '.inv-dep{font-size:10px;font-weight:400;color:var(--tx3);border:1px solid var(--br);border-radius:10px;padding:1px 7px}.inv-sum{margin-left:auto;font-family:var(--mono);font-size:11px;font-weight:400;color:var(--tx2);display:flex;gap:8px;flex-wrap:wrap;align-items:center}.inv-badge{border-radius:10px;padding:1px 8px;font-size:10px;font-weight:600}' +
      '.inv-row{display:grid;grid-template-columns:minmax(160px,2fr) 150px 110px 90px auto;gap:8px;align-items:center;padding:7px 12px;border-top:1px solid var(--br);font-size:12px}.inv-row:hover{background:var(--s3)}.inv-nom{font-weight:600;word-break:break-word}.inv-meta{font-size:10px;color:var(--tx3);margin-top:1px}' +
      '.inv-step{display:flex;align-items:center;gap:4px}.inv-step button{width:26px;height:26px;border-radius:50%;border:1px solid var(--br2);background:var(--s3);color:var(--tx);cursor:pointer;font-size:14px;line-height:1}.inv-step button:hover{border-color:var(--gd);color:var(--gd2)}.inv-step input{width:64px;text-align:center;padding:4px;font-family:var(--mono)}.inv-act{display:flex;gap:4px;justify-content:flex-end}' +
      '.inv-ecart{font-family:var(--mono);font-weight:700}.inv-tag{font-size:10px;color:var(--tx3)}' +
      '@media(max-width:760px){.inv-row{grid-template-columns:1fr 1fr;gap:6px}.inv-row .inv-nom-c{grid-column:1/-1}.inv-sum{margin-left:0;width:100%}}';
    document.head.appendChild(s);
  }
  function buildPage() {
    if ($('page-inventaire')) return; css();
    var p = document.createElement('div'); p.className = 'page'; p.id = 'page-inventaire';
    p.innerHTML = '<div class="sh"><span class="sh-title">🧰 Inventaire de l\'atelier — matériel &amp; fournitures</span></div><div id="inv-root"></div>';
    var host = $('page-stock') ? $('page-stock').parentNode : (document.querySelector('.main') || document.body);
    host.appendChild(p);
  }

  function render() {
    var root = $('inv-root'); if (!root) return;
    var d = D(), items = d.items;
    var focus = document.activeElement && document.activeElement.id === 'inv-q';
    if (!items.length) {
      root.innerHTML = '<div class="card" style="text-align:center;padding:24px"><div style="font-size:34px">🧰</div><div style="font-size:15px;font-weight:700;margin:6px 0">Votre inventaire est vide</div>' +
        '<div class="mvg-note" style="max-width:520px;margin:0 auto 12px">Chargez la liste de départ (≈ ' + DEFAUT.length + ' articles de couture : ciseaux, pieds de biche, fermetures, vysiline, papier, fils, film DTF…) rangée par département, puis comptez ce que vous avez. Vous pourrez tout modifier, ajouter ou supprimer.</div>' +
        '<button class="btn-sm gold" onclick="invChargerDefaut()">📋 Charger la liste par défaut</button> <button class="btn-sm" onclick="invEdit()">➕ Ajouter un article</button></div>';
      return;
    }
    var vTot = 0, nAch = 0, nNon = 0; items.forEach(function (i) { vTot += valeur(i); if (aRacheter(i)) nAch++; if (!i.dateCompte) nNon++; });
    var last = d.sessions.length ? d.sessions[d.sessions.length - 1] : null;
    var html = '<div class="inv-kpis">' +
      kp('Articles', items.length, CATS.length + ' départements') + kp('Valeur estimée', AR(vTot), 'quantité × prix unitaire') +
      kp('À racheter / à traiter', nAch, nAch ? 'voir la liste d\'achats' : 'rien d\'urgent', nAch ? '#e3b341' : '') + kp('Jamais comptés', nNon, nNon ? 'à compter' : 'tout est compté', nNon ? '#e3b341' : '') +
      kp('Dernier inventaire', last ? last.date : '—', last ? (last.ecarts.length + ' écart(s) · ' + AR(last.valeurEcart)) : 'aucun encore') + '</div>';
    html += '<div class="inv-bar"><input class="inp" id="inv-q" placeholder="🔎 Chercher (nom, lieu, responsable…)" value="' + E(ST.q) + '" oninput="invSearch(this.value)" style="flex:1;min-width:170px">' +
      '<select class="inp" onchange="invFiltre(this.value)">' + [['', 'Tous les articles'], ['achat', '⚠ À racheter / à traiter'], ['m', 'Matériel'], ['f', 'Fournitures'], ['repar', 'Matériel usé / à réparer'], ['noncompte', 'Jamais comptés']].map(function (o) { return '<option value="' + o[0] + '"' + (ST.filtre === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<button class="btn-sm" onclick="invToutOuvrir(true)">⊞ Tout déplier</button><button class="btn-sm" onclick="invToutOuvrir(false)">⊟ Tout replier</button></div>';
    html += '<div class="inv-bar"><button class="btn-sm gold" onclick="invEdit()">➕ Ajouter</button>' +
      '<button class="btn-sm ' + (ST.mode ? 'gold' : '') + '" onclick="invMode()">' + (ST.mode ? '✖ Quitter le comptage' : '🧮 Faire l\'inventaire (comptage)') + '</button>' +
      (ST.mode ? '<button class="btn-sm gold" onclick="invValider()">✅ Valider le comptage</button><button class="btn-sm" onclick="invToutCorrect()" title="Marque tous les articles visibles comme comptés, sans écart">✓ Tout correct (visibles)</button>' : '') +
      '<button class="btn-sm" onclick="invAchats(false)">🛒 Liste d\'achats</button><button class="btn-sm" onclick="invAchats(true)">📤 Envoyer…</button>' +
      '<button class="btn-sm" onclick="invCsv()">⬇ Export Excel (CSV)</button><button class="btn-sm" onclick="invImprimer()">🖨 Fiche à imprimer</button>' +
      '<button class="btn-sm" onclick="invChargerDefaut()" title="Ajoute seulement les articles de la liste par défaut qui manquent">📋 Compléter avec la liste par défaut</button>' +
      '<button class="btn-sm" onclick="invHisto()">🕑 Historique (' + d.sessions.length + ')</button></div>';
    if (ST.mode) html += '<div class="mvg-note">Mode comptage : saisissez la quantité réellement comptée (ou ✓ si c\'est identique), puis « Valider le comptage ». Les écarts sont enregistrés et le stock est mis à jour.</div>';
    if (ST.histo) html += histoHtml(d);

    var saved = lireOpen(), q = ST.q.trim() !== '' || ST.filtre !== '', nbAff = 0;
    CATS.forEach(function (c) {
      var all = items.filter(function (i) { return i.cat === c.id; }), vis = all.filter(filtreOk);
      if (!all.length || (q && !vis.length)) return; nbAff++;
      var nA = all.filter(aRacheter).length, val = all.reduce(function (s, i) { return s + valeur(i); }, 0);
      var open = q ? true : (saved ? !!saved[c.id] : nA > 0);
      html += '<details class="inv-cat" data-cat="' + c.id + '"' + (open ? ' open' : '') + ' ontoggle="invToggle(this)"><summary><span style="font-size:17px">' + c.ico + '</span> ' + E(c.nom) + ' <span class="inv-dep">' + E(c.dep) + '</span>' +
        '<span class="inv-sum"><span>' + all.length + ' art.</span>' + (val ? '<span>' + AR(val) + '</span>' : '') + (nA ? '<span class="inv-badge" style="background:#e3b34133;color:#e3b341">⚠ ' + nA + ' à traiter</span>' : '<span class="inv-badge" style="background:#56d36422;color:#56d364">✓ OK</span>') + '</span></summary>' +
        (vis.length ? vis.map(rowHtml).join('') : '<div class="inv-row" style="color:var(--tx3)">Aucun article ne correspond au filtre.</div>') + '</details>';
    });
    if (!nbAff) html += '<div class="empty" style="padding:20px;text-align:center;color:var(--tx3)">Aucun résultat.</div>';
    root.innerHTML = html;
    if (focus) { var qi = $('inv-q'); if (qi) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); } }
  }
  function kp(k, v, s, col) { return '<div class="inv-kpi"><div class="k">' + k + '</div><div class="v"' + (col ? ' style="color:' + col + '"' : '') + '>' + E(v) + '</div><div class="inv-tag">' + E(s) + '</div></div>'; }

  function rowHtml(it) {
    var st = statutArt(it), id = E(it.id);
    var meta = [it.type === 'm' ? 'Matériel' : 'Fourniture', it.lieu ? '📍 ' + it.lieu : '', it.resp ? '👤 ' + it.resp : '', it.fournisseur ? '🏪 ' + it.fournisseur : '', it.dateCompte ? 'compté le ' + it.dateCompte : 'jamais compté'].filter(Boolean).map(E).join(' · ');
    var qte;
    if (ST.mode) {
      var cv = ST.compte[it.id];
      var diff = cv === undefined || cv === '' ? null : (parseFloat(cv) || 0) - (it.qty || 0);
      qte = '<div class="inv-step"><input class="inp" type="number" min="0" step="any" placeholder="' + NB(it.qty) + '" value="' + (cv === undefined ? '' : E(cv)) + '" oninput="invCompte(\'' + id + '\',this.value)" title="Quantité théorique : ' + NB(it.qty) + '"><button onclick="invCompte(\'' + id + '\',' + (it.qty || 0) + ',true)" title="Identique à la quantité théorique">✓</button></div>' +
        '<div class="inv-ecart" style="color:' + (diff === null ? 'var(--tx3)' : diff === 0 ? '#56d364' : '#f85149') + '">' + (diff === null ? 'attendu ' + NB(it.qty) : (diff === 0 ? 'OK' : (diff > 0 ? '+' : '') + NB(diff))) + '</div>';
    } else {
      qte = '<div class="inv-step"><button onclick="invAdj(\'' + id + '\',-1)" title="Retirer 1">−</button><input class="inp" type="number" min="0" step="any" value="' + (it.qty || 0) + '" onchange="invSet(\'' + id + '\',this.value)"><button onclick="invAdj(\'' + id + '\',1)" title="Ajouter 1">+</button></div>' +
        '<div style="font-size:11px;color:var(--tx3)">' + E(it.unite || '') + (it.type === 'f' && it.seuil ? ' · seuil ' + NB(it.seuil) : '') + '</div>';
    }
    var etat = it.type === 'm' ? '<select class="inp" style="padding:3px 5px;font-size:11px" onchange="invEtat(\'' + id + '\',this.value)">' + ETATS.map(function (e) { return '<option' + (it.etat === e || (!it.etat && e === 'Bon') ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>' : '<span class="inv-badge" style="background:' + st.c + '22;color:' + st.c + '">' + st.t + '</span>';
    return '<div class="inv-row"><div class="inv-nom-c"><div class="inv-nom">' + E(it.nom) + '</div><div class="inv-meta">' + meta + '</div></div>' + qte + etat +
      '<div style="font-family:var(--mono);font-size:11px;color:var(--tx2)">' + (it.prix ? AR(valeur(it)) : '<span style="color:var(--tx3)">prix ?</span>') + '</div>' +
      '<div class="inv-act"><button class="btn-sm" onclick="invEdit(\'' + id + '\')" title="Modifier">✎</button><button class="btn-sm danger" onclick="invSuppr(\'' + id + '\')" title="Supprimer">×</button></div></div>';
  }
  function histoHtml(d) {
    var L = d.sessions.slice().reverse();
    return '<div class="card" style="margin:8px 0;padding:8px 12px"><div style="font-weight:700;font-size:13px;margin-bottom:4px">🕑 Historique des inventaires</div>' + (L.length ? L.map(function (s) {
      return '<details style="margin:4px 0"><summary style="cursor:pointer;font-size:12px">' + E(s.date) + ' — ' + s.nb + ' article(s) comptés, ' + s.ecarts.length + ' écart(s), valeur de l\'écart : <b>' + AR(s.valeurEcart) + '</b>' + (s.resp ? ' — ' + E(s.resp) : '') + '</summary>' +
        (s.ecarts.length ? '<div class="table-wrap"><table><thead><tr><th>Article</th><th style="text-align:right">Théorique</th><th style="text-align:right">Compté</th><th style="text-align:right">Écart</th><th style="text-align:right">Valeur</th></tr></thead><tbody>' +
          s.ecarts.map(function (e) { return '<tr><td>' + E(e.nom) + '</td><td style="text-align:right">' + NB(e.theo) + '</td><td style="text-align:right">' + NB(e.compte) + '</td><td style="text-align:right;color:' + (e.diff < 0 ? '#f85149' : '#56d364') + '">' + (e.diff > 0 ? '+' : '') + NB(e.diff) + '</td><td style="text-align:right">' + AR(e.val) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="inv-tag" style="padding:4px 0">Aucun écart : tout correspondait.</div>') + '</details>';
    }).join('') : '<div class="inv-tag">Aucun inventaire validé pour l\'instant.</div>') + '</div>';
  }

  /* ── Actions ── */
  function find(id) { return D().items.find(function (i) { return i.id === id; }); }
  window.invSearch = function (v) { ST.q = v; render(); };
  window.invFiltre = function (v) { ST.filtre = v; render(); };
  window.invToggle = function (el) { var o = lireOpen() || {}; CATS.forEach(function (c) { if (o[c.id] === undefined) o[c.id] = false; }); o[el.getAttribute('data-cat')] = el.open; ecrireOpen(o); };
  window.invToutOuvrir = function (v) { var o = {}; CATS.forEach(function (c) { o[c.id] = v; }); ecrireOpen(o); ST.q = ''; ST.filtre = v ? ST.filtre : ''; render(); };
  window.invChargerDefaut = function () {
    var d = D(), have = {}; d.items.forEach(function (i) { have[cleNom(i.nom)] = 1; }); var n = 0;
    DEFAUT.forEach(function (x) {
      if (have[cleNom(x[1])]) return;
      d.items.push({ id: newId(), nom: x[1], cat: x[0], type: x[2], unite: x[3] || 'pièce', qty: 0, seuil: x[4] || 0, etat: x[2] === 'm' ? 'Bon' : '', prix: 0, lieu: '', resp: '', fournisseur: '', dateAchat: '', note: '', dateCompte: '' }); n++;
    });
    sauver(); render(); ok(n ? '🧰 ' + n + ' article(s) ajouté(s) — à compter maintenant' : 'La liste par défaut est déjà complète');
  };
  window.invAdj = function (id, delta) { var it = find(id); if (!it) return; it.qty = Math.max(0, Math.round(((it.qty || 0) + delta) * 100) / 100); it.dateCompte = today(); sauver(); render(); };
  window.invSet = function (id, v) { var it = find(id); if (!it) return; var n = parseFloat(String(v).replace(',', '.')); if (isNaN(n) || n < 0) { render(); return ok('Quantité invalide'); } it.qty = n; it.dateCompte = today(); sauver(); render(); };
  window.invEtat = function (id, v) { var it = find(id); if (!it) return; it.etat = v; sauver(); render(); };
  window.invSuppr = function (id) { var it = find(id); if (!it) return; if (!confirm('Supprimer « ' + it.nom + ' » de l\'inventaire ?')) return; var d = D(); d.items = d.items.filter(function (i) { return i.id !== id; }); sauver(); render(); ok('Article supprimé'); };

  /* Comptage */
  window.invMode = function () { ST.mode = !ST.mode; ST.compte = {}; render(); };
  window.invCompte = function (id, v, rerender) { ST.compte[id] = v; if (rerender) render(); else { /* maj de l'écart sans perdre le focus */ var it = find(id); if (!it) return; var inp = document.activeElement; var cell = inp && inp.parentNode && inp.parentNode.nextElementSibling; if (cell) { var diff = v === '' ? null : (parseFloat(v) || 0) - (it.qty || 0); cell.style.color = diff === null ? 'var(--tx3)' : diff === 0 ? '#56d364' : '#f85149'; cell.textContent = diff === null ? 'attendu ' + NB(it.qty) : (diff === 0 ? 'OK' : (diff > 0 ? '+' : '') + NB(diff)); } } };
  window.invToutCorrect = function () { D().items.filter(filtreOk).forEach(function (i) { if (ST.compte[i.id] === undefined || ST.compte[i.id] === '') ST.compte[i.id] = i.qty || 0; }); render(); };
  window.invValider = function () {
    var d = D(), ids = Object.keys(ST.compte).filter(function (k) { return ST.compte[k] !== '' && ST.compte[k] !== undefined; });
    if (!ids.length) return ok('Aucun article compté pour l\'instant');
    var ecarts = [], tot = 0;
    ids.forEach(function (id) { var it = find(id); if (!it) return; var c = parseFloat(String(ST.compte[id]).replace(',', '.')); if (isNaN(c) || c < 0) return; var diff = Math.round((c - (it.qty || 0)) * 100) / 100; if (diff !== 0) { var val = Math.round(diff * (it.prix || 0)); tot += val; ecarts.push({ nom: it.nom, theo: it.qty || 0, compte: c, diff: diff, val: val }); } });
    var resp = prompt('Validation de ' + ids.length + ' article(s) comptés, ' + ecarts.length + ' écart(s), valeur de l\'écart ' + AR(tot) + '.\n\nQui a fait ce comptage ? (facultatif — Annuler = ne pas valider)', ''); if (resp === null) return;
    ids.forEach(function (id) { var it = find(id); if (!it) return; var c = parseFloat(String(ST.compte[id]).replace(',', '.')); if (isNaN(c) || c < 0) return; it.qty = c; it.dateCompte = today(); });
    d.sessions.push({ id: newId(), date: today(), resp: String(resp).trim(), nb: ids.length, ecarts: ecarts, valeurEcart: tot });
    ST.mode = false; ST.compte = {}; ST.histo = true; sauver(); render(); ok('✅ Inventaire enregistré (' + ecarts.length + ' écart(s))');
  };
  window.invHisto = function () { ST.histo = !ST.histo; render(); };

  /* Liste d'achats / export / impression */
  function texteAchats() {
    var L = D().items.filter(aRacheter); if (!L.length) return '';
    var t = 'À racheter / à traiter — atelier (' + today() + ') :\n', tot = 0;
    CATS.forEach(function (c) { var l = L.filter(function (i) { return i.cat === c.id; }); if (!l.length) return; t += '\n' + c.ico + ' ' + c.nom + '\n'; l.forEach(function (i) { var st = statutArt(i); var q = i.type === 'f' ? qteRachat(i) + ' ' + (i.unite || '') : st.t; var v = i.type === 'f' && i.prix ? i.prix * qteRachat(i) : 0; tot += v; t += '- ' + i.nom + ' : ' + q + (v ? ' (≈ ' + AR(v) + ')' : '') + (i.fournisseur ? ' — ' + i.fournisseur : '') + '\n'; }); });
    if (tot) t += '\nTotal estimé : ' + AR(tot);
    return t;
  }
  window.invAchats = function (partage) {
    var t = texteAchats(); if (!t) return ok('Rien à racheter pour l\'instant ✓');
    if (partage && navigator.share) { navigator.share({ title: 'À racheter — atelier', text: t }).catch(function () { }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { ok(partage ? 'Partage indisponible ici : liste copiée' : 'Liste d\'achats copiée ✓'); }, function () { ok('Copie impossible'); });
    else { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); ok('Liste d\'achats copiée ✓'); }
  };
  function csvV(v) { v = String(v == null ? '' : v); if (typeof csvSafe === 'function') v = csvSafe(v); return '"' + v.replace(/"/g, '""') + '"'; }
  window.invCsv = function () {
    var rows = [['Département', 'Catégorie', 'Article', 'Type', 'Quantité', 'Unité', 'Seuil', 'État', 'Statut', 'Prix unitaire', 'Valeur', 'Lieu', 'Responsable', 'Fournisseur', 'Dernier comptage']];
    D().items.forEach(function (i) { var c = catOf(i.cat); rows.push([c.dep, c.nom, i.nom, i.type === 'm' ? 'Matériel' : 'Fourniture', i.qty || 0, i.unite || '', i.seuil || 0, i.etat || '', statutArt(i).t, i.prix || 0, valeur(i), i.lieu || '', i.resp || '', i.fournisseur || '', i.dateCompte || '']); });
    var txt = '﻿' + rows.map(function (r) { return r.map(csvV).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'inventaire_atelier_' + today() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  window.invImprimer = function () {
    var w = window.open('', '_blank'); if (!w) return ok('Fenêtre bloquée : autorisez les pop-ups pour imprimer');
    var h = '<html><head><meta charset="utf-8"><title>Fiche d\'inventaire</title><style>body{font-family:Arial,sans-serif;font-size:12px}h1{font-size:18px}h2{font-size:14px;margin:14px 0 4px;background:#eee;padding:3px 6px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #888;padding:4px 6px;text-align:left}th{background:#f4f4f4}.c{width:70px}@media print{h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body><h1>Fiche d\'inventaire — atelier — ' + E(today()) + '</h1><p>Compté par : ______________ &nbsp; Signature : ______________</p>';
    CATS.forEach(function (c) { var l = D().items.filter(function (i) { return i.cat === c.id; }); if (!l.length) return; h += '<h2>' + c.ico + ' ' + E(c.nom) + ' (' + E(c.dep) + ')</h2><table><tr><th>Article</th><th>Unité</th><th class="c">Théorique</th><th class="c">Compté</th><th>État / remarque</th></tr>' + l.map(function (i) { return '<tr><td>' + E(i.nom) + '</td><td>' + E(i.unite || '') + '</td><td>' + NB(i.qty) + '</td><td></td><td></td></tr>'; }).join('') + '</table>'; });
    h += '</body></html>'; w.document.open(); w.document.write(h); w.document.close(); setTimeout(function () { w.focus(); w.print(); }, 400);
  };

  /* Fiche article (ajout / modification) */
  window.invEdit = function (id) {
    var it = id ? find(id) : null, o = $('modal-inv-edit'); if (o) o.remove();
    o = document.createElement('div'); o.className = 'overlay open'; o.id = 'modal-inv-edit';
    var sel = function (arr, cur) { return arr.map(function (a) { return '<option value="' + E(a[0]) + '"' + (a[0] === cur ? ' selected' : '') + '>' + E(a[1]) + '</option>'; }).join(''); };
    var emps = (DB.employes || []).map(function (e) { return e.nom || e.name || ''; }).filter(Boolean), fours = (DB.fournisseurs || []).map(function (f) { return f.nom || ''; }).filter(Boolean);
    var v = it || { nom: '', cat: 'couture', type: 'f', unite: 'pièce', qty: 0, seuil: 0, etat: 'Bon', prix: 0, lieu: '', resp: '', fournisseur: '', dateAchat: '', note: '' };
    o.innerHTML = '<div class="modal" style="width:520px"><div class="modal-title">' + (it ? 'Modifier l\'article' : 'Nouvel article') + '</div><div class="form-grid">' +
      '<div class="fg full"><label class="lbl">Nom *</label><input class="inp" id="ie-nom" value="' + E(v.nom) + '" placeholder="Ex : Ciseaux de tailleur"></div>' +
      '<div class="fg"><label class="lbl">Département</label><select class="inp" id="ie-cat">' + sel(CATS.map(function (c) { return [c.id, c.ico + ' ' + c.nom + ' — ' + c.dep]; }), v.cat) + '</select></div>' +
      '<div class="fg"><label class="lbl">Type</label><select class="inp" id="ie-type">' + sel([['m', 'Matériel (durable)'], ['f', 'Fourniture (consommable)']], v.type) + '</select></div>' +
      '<div class="fg"><label class="lbl">Quantité</label><input class="inp" id="ie-qty" type="number" min="0" step="any" value="' + (v.qty || 0) + '"></div>' +
      '<div class="fg"><label class="lbl">Unité</label><input class="inp" id="ie-unite" value="' + E(v.unite || '') + '" placeholder="pièce, mètre, boîte…"></div>' +
      '<div class="fg"><label class="lbl">Seuil d\'alerte (fournitures)</label><input class="inp" id="ie-seuil" type="number" min="0" step="any" value="' + (v.seuil || 0) + '"></div>' +
      '<div class="fg"><label class="lbl">État (matériel)</label><select class="inp" id="ie-etat">' + sel(ETATS.map(function (e) { return [e, e]; }), v.etat || 'Bon') + '</select></div>' +
      '<div class="fg"><label class="lbl">Prix unitaire (Ar)</label><input class="inp" id="ie-prix" type="number" min="0" step="any" value="' + (v.prix || 0) + '"></div>' +
      '<div class="fg"><label class="lbl">Date d\'achat</label><input class="inp" id="ie-date" type="date" value="' + E(v.dateAchat || '') + '"></div>' +
      '<div class="fg"><label class="lbl">Emplacement</label><input class="inp" id="ie-lieu" value="' + E(v.lieu || '') + '" placeholder="Ex : Étagère 2, tiroir couture"></div>' +
      '<div class="fg"><label class="lbl">Responsable</label><input class="inp" id="ie-resp" list="ie-emps" value="' + E(v.resp || '') + '"><datalist id="ie-emps">' + emps.map(function (n) { return '<option value="' + E(n) + '">'; }).join('') + '</datalist></div>' +
      '<div class="fg full"><label class="lbl">Fournisseur habituel</label><input class="inp" id="ie-four" list="ie-fours" value="' + E(v.fournisseur || '') + '"><datalist id="ie-fours">' + fours.map(function (n) { return '<option value="' + E(n) + '">'; }).join('') + '</datalist></div>' +
      '<div class="fg full"><label class="lbl">Note</label><input class="inp" id="ie-note" value="' + E(v.note || '') + '"></div></div>' +
      '<div class="modal-actions"><button class="btn-sm" onclick="document.getElementById(\'modal-inv-edit\').remove()">Annuler</button><button class="btn-sm gold" onclick="invSave(\'' + E(id || '') + '\')">Enregistrer</button></div></div>';
    document.body.appendChild(o); var n = $('ie-nom'); if (n) n.focus();
  };
  // Création d'un article depuis une autre fenêtre (ex. « Sortie matériel ou fournitures »)
  window.invCategories = CATS;
  // Deux noms sont « les mêmes » sans tenir compte des majuscules, des accents, des espaces ni de la ponctuation
  var cleNom = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]/g, '') || String(s || '').trim(); };
  function doublon(nom, saufId) { var k = cleNom(nom); return D().items.find(function (i) { return i.id !== saufId && cleNom(i.nom) === k; }); }
  window.invDoublon = function (nom) { var i = doublon(nom); return i ? '« ' + i.nom + ' » existe déjà (' + catOf(i.cat).nom + ')' : ''; };
  window.invCreer = function (a) {
    var it = { id: newId(), nom: a.nom, cat: a.cat, type: a.type, qty: a.qty, unite: a.unite || 'pièce', seuil: 0, etat: a.type === 'm' ? 'Bon' : '', prix: 0, lieu: '', resp: '', fournisseur: '', dateAchat: '', note: '', dateCompte: today() };
    D().items.push(it);
    // son département sera déplié dans « Inventaire atelier », pour le retrouver tout de suite
    var o = lireOpen();
    if (!o) { o = {}; CATS.forEach(function (c) { o[c.id] = D().items.some(function (i) { return i.cat === c.id && aRacheter(i); }); }); }
    o[it.cat] = true; ecrireOpen(o);
    return it;
  };
  window.invSave = function (id) {
    var nom = ($('ie-nom').value || '').trim(); if (!nom) return ok('Le nom est obligatoire');
    var num = function (x) { var n = parseFloat(String($(x).value).replace(',', '.')); return isNaN(n) || n < 0 ? 0 : n; };
    var d = D(), it = id ? find(id) : null, isNew = !it; if (!it) it = { id: newId(), dateCompte: '' };
    // on ne bloque que si le nom est nouveau ou changé : un ancien doublon reste modifiable
    if ((isNew || cleNom(nom) !== cleNom(it.nom)) && doublon(nom, it.id)) return ok('⚠ ' + window.invDoublon(nom) + ' : enregistrement refusé');
    var oldQty = it.qty;
    Object.assign(it, { nom: nom, cat: $('ie-cat').value, type: $('ie-type').value, qty: num('ie-qty'), unite: $('ie-unite').value.trim() || 'pièce', seuil: num('ie-seuil'), etat: $('ie-type').value === 'm' ? $('ie-etat').value : '', prix: num('ie-prix'), dateAchat: $('ie-date').value, lieu: $('ie-lieu').value.trim(), resp: $('ie-resp').value.trim(), fournisseur: $('ie-four').value.trim(), note: $('ie-note').value.trim() });
    if (isNew) { it.dateCompte = it.qty > 0 ? today() : ''; d.items.push(it); } else if (oldQty !== it.qty) it.dateCompte = today();
    $('modal-inv-edit').remove(); sauver(); render(); ok('Article enregistré ✓');
  };

  /* ── Branchements : menu, titre, rendu, alerte accueil ── */
  window.renderInventaire = function () { render(); };
  (function () {
    var ref = document.querySelector('.sb-btn[onclick*="\'stock\'"]'); if (!ref) return;
    var b = document.createElement('button'); b.className = 'sb-btn'; b.setAttribute('onclick', "nav('inventaire',this)");
    b.innerHTML = '<span class="ic">🧰</span>Inventaire atelier<span class="sb-dot" id="dot-inventaire" style="display:none"></span>'; ref.parentNode.insertBefore(b, ref.nextSibling);
    if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES.inventaire = 'Inventaire de l\'atelier';
    if (typeof RENDERS !== 'undefined') RENDERS.inventaire = window.renderInventaire;
    buildPage();
  })();
  function majPoint() { try { var n = D().items.filter(aRacheter).length, dot = $('dot-inventaire'); if (dot) dot.style.display = n ? 'block' : 'none'; } catch (e) { } }
  var _ra = window.renderAccueil;
  if (typeof _ra === 'function') {
    window.renderAccueil = function () {
      _ra.apply(this, arguments); majPoint();
      try {
        var n = D().items.filter(aRacheter).length, box = $('alerts-container');
        if (n && box) box.insertAdjacentHTML('beforeend', '<div class="alert warn clickable" onclick="goto_(\'inventaire\')"><span style="font-size:14px;flex-shrink:0;margin-top:1px">🧰</span><div><strong>' + n + ' article(s) d\'atelier à racheter ou à traiter</strong>Cliquez pour voir l\'inventaire</div></div>');
      } catch (e) { }
    };
    if (typeof RENDERS !== 'undefined') RENDERS.accueil = window.renderAccueil;
  }
  majPoint();
})();
