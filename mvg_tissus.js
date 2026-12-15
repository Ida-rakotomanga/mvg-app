/* MVG — Tissus & chutes + sorties / retours de tissu, matériel et fournitures.
   DB.tissus = {refs:[], pieces:[], metrages:{prixId:{m, matieres:[]}}, choix:{cmdId:{prixId:refId}}, validations:[]}
   DB.prets  = sorties (tissu / matériel / fourniture) avec leurs retours.
   Règle : chaque reste est un morceau SÉPARÉ, jamais additionné avec un autre. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof nav !== 'function') return;

  // <<TIS-CORE
  var EPS = 1e-9;
  function r2(n) { return Math.round((+n || 0) * 100) / 100; }
  function T(db) {
    if (!db.tissus || typeof db.tissus !== 'object') db.tissus = {};
    var t = db.tissus;
    ['refs', 'pieces', 'validations'].forEach(function (k) { if (!Array.isArray(t[k])) t[k] = []; });
    ['metrages', 'choix'].forEach(function (k) { if (!t[k] || typeof t[k] !== 'object') t[k] = {}; });
    if (!Array.isArray(db.prets)) db.prets = [];
    return t;
  }
  function refDe(db, id) { return T(db).refs.find(function (r) { return r.id === id; }); }
  function nomRef(db, id) { var r = refDe(db, id); return r ? [r.matiere, r.grammage ? r.grammage + ' g' : '', r.couleur].filter(Boolean).join(' ') : 'Tissu inconnu'; }
  function dispo(db) { return T(db).pieces.filter(function (p) { return p.longueur > EPS; }); }
  function copiePool(db) { return dispo(db).map(function (p) { return { id: p.id, refId: p.refId, longueur: p.longueur, irregulier: !!p.irregulier, par: p.par, date: p.date, source: p.source }; }); }
  // Combien de pièces peut-on couper dans les restes ? Un article = un seul morceau.
  function verifier(pool, besoin, nb, refId) {
    var L = pool.filter(function (p) { return p.longueur > EPS && (!refId || p.refId === refId); });
    var reguliers = L.filter(function (p) { return !p.irregulier; }).sort(function (a, b) { return a.longueur - b.longueur; });
    var reste = nb, utilisees = [];
    reguliers.forEach(function (p) {
      if (reste <= 0) return;
      var n = Math.min(reste, Math.floor(p.longueur / besoin + EPS)); if (n < 1) return;
      utilisees.push({ p: p, n: n, avant: p.longueur }); p.longueur = r2(p.longueur - n * besoin); reste -= n;
    });
    return { couvert: nb - reste, nb: nb, besoin: besoin, utilisees: utilisees,
      petits: reguliers.filter(function (p) { return p.longueur > EPS && p.longueur < besoin - EPS && !utilisees.some(function (u) { return u.p === p; }); }),
      irreguliers: L.filter(function (p) { return p.irregulier; }) };
  }
  // Métrage d'une pièce : celui saisi dans « Métrage par article », sinon estimé depuis la ligne tissu de Prix & Marges
  function metrageSaisi(db, prixId) { var m = T(db).metrages[prixId]; return m && m.m > 0 ? m.m : 0; }
  function metrageEstime(db, prixId) {
    var p = (db.prix || []).find(function (x) { return x.id === prixId; }); if (!p) return 0;
    var l = (p.matieres || []).find(function (m) { return /tissu|jersey|coton|wax|denim|molleton|polaire|satin|piqu|lin\b/i.test(m.article || '') && !/thermocollant|entoilage|\bfil\b/i.test(m.article || '') && m.qty > 0 && m.qty <= 10; });
    return l ? r2(l.qty) : 0;
  }
  function metrageDe(db, prixId) { return metrageSaisi(db, prixId) || metrageEstime(db, prixId); }
  function compatible(db, prixId, refId) {
    var m = T(db).metrages[prixId], r = refDe(db, refId);
    if (m && m.matieres && m.matieres.length) return !!r && m.matieres.indexOf(r.matiere) >= 0;
    // Sans précision : si le nom du tissu dans Prix & Marges cite une matière connue (« Tissu piqué »), on ne propose que celle-là
    var p = (db.prix || []).find(function (x) { return x.id === prixId; }), n = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
    var noms = (p && p.matieres || []).map(function (x) { return n(x.article); }).join(' | ');
    var FAB = ['jersey', 'coton', 'pique', 'wax', 'denim', 'jean', 'molleton', 'polaire', 'satin', 'lin', 'lycra', 'polyester', 'gabardine', 'popeline', 'velours', 'toile', 'drill'];
    var cites = FAB.filter(function (w) { return new RegExp('\\b' + w).test(noms); });
    T(db).refs.forEach(function (x) { var mt = n(x.matiere); if (mt && noms.indexOf(mt) >= 0 && cites.indexOf(mt) < 0) cites.push(mt); });
    return !cites.length || (!!r && cites.some(function (w) { return n(r.matiere).indexOf(w) >= 0 || w.indexOf(n(r.matiere)) >= 0; }));
  }
  // Pour chaque article d'une commande : ce que les restes couvrent
  function verifierCommande(db, cmd, choix, pool) {
    pool = pool || copiePool(db); choix = choix || (T(db).choix[cmd.id] || {});
    var par = {};
    (cmd.lignes || []).forEach(function (l) { if (l.prixId) par[l.prixId] = (par[l.prixId] || 0) + (l.qty || 1); });
    return Object.keys(par).map(function (prixId) {
      var prod = (db.prix || []).find(function (p) { return p.id === prixId; }), besoin = metrageDe(db, prixId), refId = choix[prixId] || '';
      var o = { prixId: prixId, nom: prod ? prod.nom : 'Article', qty: par[prixId], besoin: besoin, refId: refId };
      if (besoin) {
        var filtre = refId ? pool : pool.filter(function (p) { return compatible(db, prixId, p.refId); });
        o.v = verifier(filtre, besoin, par[prixId], refId);
      }
      return o;
    });
  }
  function possibles(db, piece, prixDe) {
    return (db.prix || []).map(function (p) {
      var b = metrageDe(db, p.id); if (!b || !compatible(db, p.id, piece.refId)) return null;
      var n = Math.floor(piece.longueur / b + EPS); if (n < 1) return null;
      var prix = Math.round(prixDe(p) || 0);
      return { prod: p, n: n, besoin: b, prix: prix, total: n * prix };
    }).filter(Boolean).sort(function (a, b) { return b.total - a.total; });
  }
  function ajouterPiece(db, d, meta) {
    var l = r2(d.longueur);
    if (!d.refId) return { err: 'Choisissez le tissu' };
    if (!(l > 0)) return { err: 'Indiquez la longueur en mètres' };
    var p = { id: meta.uid('tp'), refId: d.refId, longueur: l, irregulier: !!d.irregulier, source: d.source || 'achat', date: meta.date, heure: meta.heure, par: d.par || '', recuPar: d.recuPar || '', sortieId: d.sortieId || '' };
    T(db).pieces.push(p); return { piece: p };
  }
  function nouveauPret(db, d, meta) {
    var s = { id: meta.uid('pr'), type: d.type, date: meta.date, heure: meta.heure, personne: d.personne, remisPar: d.remisPar || '', cmdId: d.cmdId || '', retourPrevu: d.retourPrevu || meta.date, qty: r2(d.qty), statut: 'ouvert', retours: [] };
    T(db); db.prets.push(s); return s;
  }
  function sortirTissu(db, d, meta) {
    var q = r2(d.qty);
    if (!d.personne) return { err: 'Indiquez la personne' };
    if (!(q > 0)) return { err: 'Indiquez les mètres pris' };
    var piece = d.pieceId ? T(db).pieces.find(function (p) { return p.id === d.pieceId; }) : null;
    var refId = piece ? piece.refId : d.refId;
    if (!refId) return { err: 'Choisissez le tissu' };
    if (piece && q > piece.longueur + EPS) return { err: 'Ce morceau ne fait que ' + piece.longueur + ' m' };
    var s = nouveauPret(db, Object.assign({}, d, { type: 'tissu', qty: q }), meta);
    s.refId = refId; s.pieceId = piece ? piece.id : ''; s.nom = nomRef(db, refId);
    if (piece) piece.longueur = r2(piece.longueur - q);
    return { sortie: s };
  }
  function itemInv(db, id) { return ((db.invAtelier || {}).items || []).find(function (i) { return i.id === id; }); }
  function sortirObjet(db, d, meta) {
    var it = itemInv(db, d.itemId), q = r2(d.qty);
    if (!d.personne) return { err: 'Indiquez la personne' };
    if (!it) return { err: 'Choisissez l\'article' };
    if (!(q > 0)) return { err: 'Indiquez la quantité' };
    var s = nouveauPret(db, Object.assign({}, d, { type: it.type === 'm' ? 'materiel' : 'fourniture', qty: q }), meta);
    s.itemId = it.id; s.nom = it.nom; s.unite = it.unite || '';
    if (s.type === 'fourniture') {   // consommable : sort du stock, retour facultatif
      s.deduit = Math.min(q, it.qty || 0); it.qty = r2((it.qty || 0) - s.deduit); s.statut = 'clos';
    }
    return { sortie: s };
  }
  function dejaRendu(s) { return r2(s.retours.reduce(function (t, r) { return t + (r.qty || 0) + (r.abime || 0) + (r.perdu || 0); }, 0)); }
  function retourner(db, id, d, meta) {
    T(db);
    var s = db.prets.find(function (x) { return x.id === id; });
    if (!s || s.statut === 'annule') return { err: 'Sortie introuvable' };
    var ret = { date: meta.date, heure: meta.heure, par: d.par || s.personne, recuPar: d.recuPar || '', qty: r2(d.qty), abime: r2(d.abime), perdu: r2(d.perdu), irregulier: !!d.irregulier, note: d.note || '' };
    if (ret.qty < 0 || ret.abime < 0 || ret.perdu < 0) return { err: 'Quantité négative impossible' };
    var total = r2(ret.qty + ret.abime + ret.perdu), reste = r2(s.qty - dejaRendu(s));
    if (total > reste + EPS) return { err: 'Il ne reste que ' + reste + ' à rendre' };
    if (s.type === 'tissu') {
      if (s.statut !== 'ouvert') return { err: 'Cette sortie est déjà clôturée' };
      if (ret.qty > 0) { var a = ajouterPiece(db, { refId: s.refId, longueur: ret.qty, irregulier: ret.irregulier, source: 'retour', par: ret.par, recuPar: ret.recuPar, sortieId: s.id }, meta); ret.pieceId = a.piece.id; }
      s.statut = 'clos';
    } else {
      if (!(total > 0)) return { err: 'Indiquez la quantité rendue' };
      var it = itemInv(db, s.itemId);
      if (it && s.type === 'materiel') { if (ret.abime > 0) it.etat = 'À réparer'; if (ret.perdu > 0) it.qty = r2(Math.max(0, (it.qty || 0) - ret.perdu)); }
      if (it && s.type === 'fourniture') it.qty = r2((it.qty || 0) + ret.qty);
      if (s.type === 'materiel' && total >= reste - EPS) s.statut = 'clos';
    }
    s.retours.push(ret); return { sortie: s };
  }
  function annulerSortie(db, id) {
    T(db);
    var s = db.prets.find(function (x) { return x.id === id; });
    if (!s || s.statut === 'annule') return { err: 'Déjà annulée' };
    if (s.retours.length) return { err: 'Un retour est déjà noté : impossible d\'annuler' };
    if (s.type === 'tissu' && s.pieceId) { var p = T(db).pieces.find(function (x) { return x.id === s.pieceId; }); if (p) p.longueur = r2(p.longueur + s.qty); }
    if (s.type === 'fourniture') { var it = itemInv(db, s.itemId); if (it) it.qty = r2((it.qty || 0) + (s.deduit || 0)); }
    s.statut = 'annule'; return { sortie: s };
  }
  function enRetard(s, date, heure) { return s.statut === 'ouvert' && (s.retourPrevu < date || (s.retourPrevu === date && heure >= '17:00')); }
  // TIS-CORE>>

  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FM = function (n) { return typeof fmt === 'function' ? fmt(n) : Math.round(n) + ' Ar'; };
  var M = function (n) { return String(r2(n)).replace('.', ',') + ' m'; };
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  function meta() { var d = new Date(); return { date: d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()), heure: p2(d.getHours()) + ':' + p2(d.getMinutes()), uid: function (p) { return typeof uid === 'function' ? uid(p) : p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } }; }
  function jour(d) { var p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : d; }
  function ok(m) { if (typeof toast === 'function') toast(m); else if (typeof showToast === 'function') showToast(m); }
  function prixDe(p) { try { return calcProduit(p).prixVente; } catch (e) { return 0; } }
  function origine(p) { return (p.source === 'retour' ? 'rendu par ' + (p.par || '?') : p.source === 'chute' ? 'chute' : 'acheté') + ' le ' + jour(p.date); }
  function descPiece(p) { return M(p.longueur) + ' ' + nomRef(DB, p.refId) + (p.irregulier ? ' (irrégulier)' : '') + ' — ' + origine(p); }
  function noms() {
    var s = {}; (DB.employes || []).concat(DB.renforts || []).forEach(function (x) { if (x.nom) s[x.nom] = 1; });
    (DB.prets || []).forEach(function (o) { if (o.personne) s[o.personne] = 1; if (o.remisPar) s[o.remisPar] = 1; });
    return Object.keys(s).sort();
  }
  function moi() { try { return localStorage.getItem('mvg_trace_moi') || ''; } catch (e) { return ''; } }
  function setMoi(v) { try { if (v) localStorage.setItem('mvg_trace_moi', v); } catch (e) { } }
  var ST = { vue: 'encours', vueT: 'stock', choix: {}, qui: '' };

  /* ── Fenêtres ── */
  function fermer() { var o = $('modal-tis'); if (o) o.remove(); }
  window.tisFermer = fermer;
  function fenetre(titre, corps, lib, action) {
    fermer(); var o = document.createElement('div'); o.className = 'overlay open'; o.id = 'modal-tis';
    o.innerHTML = '<div class="modal" style="width:520px"><div class="modal-title">' + titre + '</div>' + corps + '<datalist id="tis-noms">' + noms().map(function (n) { return '<option value="' + E(n) + '">'; }).join('') + '</datalist><div class="modal-actions"><button class="btn-sm" onclick="tisFermer()">Annuler</button><button class="btn-sm gold" id="tis-ok">' + lib + '</button></div></div>';
    document.body.appendChild(o); $('tis-ok').onclick = action;
  }
  function champ(lbl, html, full) { return '<div class="fg' + (full ? ' full' : '') + '"><label class="lbl">' + lbl + '</label>' + html + '</div>'; }
  function inpNom(id, val) { return '<input class="inp" id="' + id + '" list="tis-noms" value="' + E(val || '') + '" placeholder="Nom">'; }
  function inpNb(id, val) { return '<input class="inp" id="' + id + '" type="number" min="0" step="any" inputmode="decimal" value="' + (val == null ? '' : val) + '">'; }
  var v = function (id) { var e = $(id); return e ? String(e.value).trim() : ''; };
  var nb = function (id) { return parseFloat(v(id).replace(/\s/g, '').replace(',', '.')) || 0; };
  function optRefs(sel) { return '<option value="">— Choisir le tissu —</option>' + T(DB).refs.map(function (r) { return '<option value="' + E(r.id) + '"' + (r.id === sel ? ' selected' : '') + '>' + E(nomRef(DB, r.id)) + '</option>'; }).join(''); }
  function optCmd() { return '<option value="">— aucune —</option>' + (DB.commandes || []).filter(function (c) { return ['delivered', 'soldee', 'cancelled'].indexOf(c.statut) < 0; }).map(function (c) { return '<option value="' + E(c.id) + '">#' + E(c.id) + ' · ' + E(c.client || '') + '</option>'; }).join(''); }
  function fin(res, msg) { if (res.err) return ok('⚠ ' + res.err); fermer(); persister(); ok(msg); }
  function persister() { if (typeof save === 'function') save(); rendreTout(); majPoint(); }
  function rendreTout() { renderSorties(); renderTissus(); }

  window.tisRef = function (apres) {
    fenetre('🧵 Nouveau tissu', '<div class="form-grid">' + champ('Matière *', '<input class="inp" id="tis-mat" list="tis-matl" placeholder="Jersey, coton, wax…"><datalist id="tis-matl">' + matieres().map(function (m) { return '<option value="' + E(m) + '">'; }).join('') + '</datalist>') + champ('Grammage (g)', inpNb('tis-gr')) + champ('Couleur *', '<input class="inp" id="tis-coul" placeholder="Noir">', true) + '</div>', 'Créer', function () {
      var mat = v('tis-mat'), c = v('tis-coul'); if (!mat || !c) return ok('⚠ Matière et couleur obligatoires');
      var r = { id: meta().uid('tr'), matiere: mat, grammage: nb('tis-gr') || '', couleur: c };
      T(DB).refs.push(r); fermer(); persister(); ok('Tissu créé ✓'); if (typeof apres === 'function') apres(r.id);
    });
  };
  function matieres() { var s = {}; T(DB).refs.forEach(function (r) { s[r.matiere] = 1; }); return Object.keys(s).sort(); }

  window.tisAjouter = function () {
    if (!T(DB).refs.length) return window.tisRef(function () { window.tisAjouter(); });
    fenetre('➕ Ajouter du tissu au stock', '<div class="form-grid">' + champ('Tissu *', '<select class="inp" id="tis-refid">' + optRefs() + '</select>', true) + champ('Longueur (m) *', inpNb('tis-long')) + champ('Provenance', '<select class="inp" id="tis-src"><option value="achat">Achat</option><option value="chute">Chute / reste</option></select>') + champ('Saisi par', inpNom('tis-par', moi())) + champ('Forme', '<label style="font-size:12px"><input type="checkbox" id="tis-irr"> morceau irrégulier</label>') + '</div>', 'Ajouter', function () {
      setMoi(v('tis-par')); fin(ajouterPiece(DB, { refId: v('tis-refid'), longueur: nb('tis-long'), source: v('tis-src'), par: v('tis-par'), irregulier: $('tis-irr').checked }, meta()), 'Tissu ajouté au stock ✓');
    });
  };
  window.tisSortie = function (pieceId) {
    var m = meta(), L = dispo(DB);
    fenetre('🧵 Sortie de tissu', '<div class="form-grid">' +
      champ('Morceau pris *', '<select class="inp" id="tis-piece" onchange="tisPieceChange()"><option value="">Tissu qui vient d\'être acheté (pas encore en stock)</option>' + L.map(function (p) { return '<option value="' + E(p.id) + '"' + (p.id === pieceId ? ' selected' : '') + '>' + E(descPiece(p)) + '</option>'; }).join('') + '</select>', true) +
      '<div class="fg full" id="tis-refbox"><label class="lbl">Quel tissu ? *</label><div style="display:flex;gap:6px"><select class="inp" id="tis-refid">' + optRefs() + '</select><button type="button" class="btn-sm" onclick="tisRef(function(){tisSortie()})">+ Nouveau</button></div></div>' +
      champ('Mètres pris *', inpNb('tis-qte')) + champ('Retour du reste prévu le', '<input class="inp" type="date" id="tis-retour" value="' + m.date + '">') +
      champ('Qui prend ? *', inpNom('tis-pers')) + champ('Remis par', inpNom('tis-remis', moi())) + champ('Pour une commande ?', '<select class="inp" id="tis-cmd">' + optCmd() + '</select>', true) + '</div>', 'Enregistrer la sortie', function () {
        setMoi(v('tis-remis'));
        fin(sortirTissu(DB, { pieceId: v('tis-piece'), refId: v('tis-refid'), qty: nb('tis-qte'), personne: v('tis-pers'), remisPar: v('tis-remis'), cmdId: v('tis-cmd'), retourPrevu: v('tis-retour') }, meta()), 'Sortie enregistrée — noter le reste au retour');
      });
    window.tisPieceChange();
  };
  window.tisPieceChange = function () {
    var id = v('tis-piece'), p = T(DB).pieces.find(function (x) { return x.id === id; });
    $('tis-refbox').style.display = p ? 'none' : '';
    if (p) $('tis-qte').value = p.longueur;
  };
  window.tisObjet = function () {
    var items = ((DB.invAtelier || {}).items || []).slice().sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), 'fr'); }), m = meta();
    var opt = function (type, lib) { return '<optgroup label="' + lib + '">' + items.filter(function (i) { return (i.type === 'm') === (type === 'm'); }).map(function (i) { return '<option value="' + E(i.id) + '">' + E(i.nom) + ' (' + (i.qty || 0) + ' ' + E(i.unite || '') + ')</option>'; }).join('') + '</optgroup>'; };
    fenetre('✂️ Sortie matériel ou fournitures', '<div class="mvg-note">Le matériel doit être rendu. Les fournitures (fil, aiguilles…) sortent du stock ; leur retour est facultatif.</div><div class="form-grid">' +
      champ('Article *', '<select class="inp" id="tis-item" onchange="tisItemChange()"><option value="">— Choisir —</option><option value="__nouveau">➕ Nouvel article (pas dans la liste)…</option>' + opt('m', 'Matériel (à rendre)') + opt('f', 'Fournitures') + '</select>', true) +
      '<div class="fg full" id="tis-neuf" style="display:none"><div class="form-grid">' +
      champ('Nom du nouvel article *', '<input class="inp" id="tis-n-nom" placeholder="Ex : Fil à coudre rouge">', true) +
      champ('Type', '<select class="inp" id="tis-n-type"><option value="f">Fourniture (consommable)</option><option value="m">Matériel (à rendre)</option></select>') +
      champ('Unité', '<input class="inp" id="tis-n-unite" placeholder="pièce, bobine, mètre…">') +
      champ('Département', '<select class="inp" id="tis-n-cat">' + (window.invCategories || []).map(function (c) { return '<option value="' + E(c.id) + '"' + (c.id === 'couture' ? ' selected' : '') + '>' + E(c.ico + ' ' + c.nom) + '</option>'; }).join('') + '</select>') +
      champ('Quantité possédée au total', '<input class="inp" id="tis-n-stock" type="number" min="0" step="any" inputmode="decimal" placeholder="vide = la quantité prise">') +
      '</div></div>' +
      champ('Quantité *', inpNb('tis-qte', 1)) + champ('Retour prévu le', '<input class="inp" type="date" id="tis-retour" value="' + m.date + '">') +
      champ('Qui prend ? *', inpNom('tis-pers')) + champ('Remis par', inpNom('tis-remis', moi())) + champ('Pour une commande ?', '<select class="inp" id="tis-cmd">' + optCmd() + '</select>', true) + '</div>', 'Enregistrer la sortie', function () {
        setMoi(v('tis-remis'));
        var itemId = v('tis-item');
        if (itemId === '__nouveau') {
          var nom = v('tis-n-nom'), q = nb('tis-qte');
          if (!nom) return ok('⚠ Indiquez le nom du nouvel article');
          if (!v('tis-pers')) return ok('⚠ Indiquez la personne');
          if (!(q > 0)) return ok('⚠ Indiquez la quantité');
          if (items.some(function (i) { return String(i.nom).trim().toLowerCase() === nom.toLowerCase(); })) return ok('⚠ « ' + nom + ' » existe déjà : choisissez-le dans la liste');
          if (typeof window.invCreer !== 'function') return ok('⚠ Inventaire indisponible');
          itemId = window.invCreer({ nom: nom, type: v('tis-n-type'), unite: v('tis-n-unite'), cat: v('tis-n-cat'), qty: v('tis-n-stock') === '' ? q : Math.max(0, nb('tis-n-stock')) }).id;
        }
        fin(sortirObjet(DB, { itemId: itemId, qty: nb('tis-qte'), personne: v('tis-pers'), remisPar: v('tis-remis'), cmdId: v('tis-cmd'), retourPrevu: v('tis-retour') }, meta()), 'Sortie enregistrée ✓');
      });
  };
  window.tisItemChange = function () { $('tis-neuf').style.display = v('tis-item') === '__nouveau' ? '' : 'none'; if (v('tis-item') === '__nouveau') $('tis-n-nom').focus(); };
  window.tisRetour = function (id) {
    var s = (DB.prets || []).find(function (x) { return x.id === id; }); if (!s) return;
    var reste = r2(s.qty - dejaRendu(s)), qui = champ('Rendu par', inpNom('tis-par', s.personne)) + champ('Reçu par', inpNom('tis-recu', moi()));
    var corps = s.type === 'tissu' ?
      '<div class="mvg-note">' + E(s.personne) + ' a pris ' + M(s.qty) + ' de ' + E(s.nom) + '.</div><div class="form-grid">' + champ('Mètres rendus * (0 si tout utilisé)', inpNb('tis-qte'), true) + champ('Forme du reste', '<label style="font-size:12px"><input type="checkbox" id="tis-irr"> morceau irrégulier (étroit, en biais)</label>', true) + qui + '</div>' :
      '<div class="mvg-note">' + E(s.personne) + ' doit encore ' + reste + ' ' + E(s.nom) + '.</div><div class="form-grid">' + champ(s.type === 'materiel' ? 'Rendu en bon état' : 'Quantité rendue', inpNb('tis-qte', s.type === 'materiel' ? reste : '')) + (s.type === 'materiel' ? champ('Rendu abîmé', inpNb('tis-abime')) + champ('Perdu', inpNb('tis-perdu')) : '') + qui + champ('Remarque', '<input class="inp" id="tis-note">', true) + '</div>';
    fenetre('↩ Retour', corps, 'Valider le retour', function () {
      if (s.type === 'tissu' && v('tis-qte') === '') return ok('⚠ Notez les mètres rendus (0 si rien)');
      setMoi(v('tis-recu'));
      fin(retourner(DB, id, { qty: nb('tis-qte'), abime: nb('tis-abime'), perdu: nb('tis-perdu'), par: v('tis-par'), recuPar: v('tis-recu'), irregulier: $('tis-irr') ? $('tis-irr').checked : false, note: v('tis-note') }, meta()), '✅ Retour enregistré');
    });
  };
  window.tisAnnuler = function (id) { if (confirm('Annuler cette sortie ? Le stock est remis comme avant.')) fin(annulerSortie(DB, id), 'Sortie annulée'); };

  /* ── Page Sorties & retours ── */
  function carte(s) {
    var m = meta(), retard = enRetard(s, m.date, m.heure), tissu = s.type === 'tissu';
    var q = function (n) { return tissu ? M(n) : r2(n) + (s.unite ? ' ' + E(s.unite) : ''); };
    var etat = s.statut === 'annule' ? '<span style="color:var(--tx3)">✖ Annulée</span>' : s.statut === 'ouvert' ? '<span style="color:' + (retard ? '#f85149' : '#e3b341') + '">' + (retard ? '⏰ En retard' : '⏳ À rendre') + ' (prévu ' + jour(s.retourPrevu) + ')</span>' : '<span style="color:#56d364">✓ ' + (s.type === 'fourniture' && !s.retours.length ? 'Sorti du stock' : 'Clôturé') + '</span>';
    var rets = s.retours.map(function (r) { return '<div class="trc-sub">↩ ' + jour(r.date) + ' à ' + E(r.heure) + ' · rendu par ' + E(r.par) + (r.recuPar ? ', reçu par ' + E(r.recuPar) : '') + ' : <b>' + q(r.qty) + '</b>' + (r.abime ? ' · ' + r.abime + ' abîmé(s)' : '') + (r.perdu ? ' · ' + r.perdu + ' perdu(s)' : '') + (tissu ? ' · utilisé : <b>' + M(s.qty - r.qty) + '</b>' : '') + (r.note ? ' · ' + E(r.note) : '') + '</div>'; }).join('');
    var btn = (s.statut === 'ouvert' || (s.type === 'fourniture' && s.statut === 'clos' && dejaRendu(s) < s.qty)) ? '<button class="btn-sm' + (s.statut === 'ouvert' ? ' gold' : '') + '" onclick="tisRetour(\'' + E(s.id) + '\')">↩ Retour</button>' : '';
    return '<div class="trc-card"' + (s.statut === 'annule' ? ' style="opacity:.55"' : '') + '><div class="trc-top"><div><b>' + (tissu ? '🧵' : s.type === 'materiel' ? '✂️' : '📦') + ' ' + E(s.nom) + '</b> — ' + E(s.personne) + (s.cmdId ? ' · commande #' + E(s.cmdId) : '') + '</div><div class="trc-mt">' + q(s.qty) + '</div></div><div class="trc-sub">' + jour(s.date) + ' à ' + E(s.heure) + (s.remisPar ? ' · remis par ' + E(s.remisPar) : '') + '</div>' + rets +
      '<div class="trc-bar" style="margin:6px 0 0">' + etat + '<span style="flex:1"></span>' + btn + (s.statut !== 'annule' && !s.retours.length ? '<button class="btn-sm danger" onclick="tisAnnuler(\'' + E(s.id) + '\')">Annuler</button>' : '') + '</div></div>';
  }
  var onglets = function (liste, actif, fn) { return '<div class="trc-bar">' + liste.map(function (t) { return '<button class="btn-sm' + (actif === t[0] ? ' gold' : '') + '" onclick="' + fn + '(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>'; };
  var vide = function (t) { return '<div class="trc-card" style="text-align:center;color:var(--tx3)">' + t + '</div>'; };
  function renderSorties() {
    var root = $('sor-root'); if (!root) return; T(DB);
    var L = DB.prets.slice().reverse(), ouv = L.filter(function (s) { return s.statut === 'ouvert'; });
    var h = '<div class="trc-bar"><button class="btn-sm gold" onclick="tisSortie()">🧵 Sortie de tissu</button><button class="btn-sm gold" onclick="tisObjet()">✂️ Sortie matériel / fournitures</button></div>' +
      onglets([['encours', '⏳ À rendre (' + ouv.length + ')'], ['histo', '📒 Historique'], ['personnes', '👤 Par personne']], ST.vue, 'tisVue');
    if (ST.vue === 'encours') h += ouv.map(carte).join('') || vide('✓ Rien à rendre.');
    else if (ST.vue === 'histo') h += (ST.qui ? '<div class="trc-bar">Filtre : <b>' + E(ST.qui) + '</b> <button class="btn-sm" onclick="tisQui(\'\')">Tout voir</button></div>' : '') + (L.filter(function (s) { return !ST.qui || s.personne === ST.qui; }).map(carte).join('') || vide('Aucune sortie.'));
    else {
      var par = {}; L.forEach(function (s) { if (s.statut === 'annule') return; var x = par[s.personne] || (par[s.personne] = { n: 0, du: [] }); x.n++; if (s.statut === 'ouvert') x.du.push((s.type === 'tissu' ? M(s.qty) + ' ' : r2(s.qty - dejaRendu(s)) + ' × ') + s.nom); });
      h += Object.keys(par).sort().map(function (n) { var x = par[n]; return '<div class="trc-card"><div class="trc-top"><b>👤 ' + E(n) + '</b><button class="btn-sm" onclick="tisQui(this.getAttribute(\'data-n\'))" data-n="' + E(n) + '">Voir</button></div><div class="trc-sub">' + x.n + ' sortie(s)</div><div style="color:' + (x.du.length ? '#e3b341' : '#56d364') + '">' + (x.du.length ? 'Doit rendre : ' + E(x.du.join(' · ')) : '✓ Rien à rendre') + '</div></div>'; }).join('') || vide('Aucune sortie.');
    }
    root.innerHTML = h;
  }
  window.tisVue = function (x) { ST.vue = x; ST.qui = ''; renderSorties(); };
  window.tisQui = function (n) { ST.qui = n; ST.vue = 'histo'; renderSorties(); };

  /* ── Page Tissus & chutes ── */
  function renderTissus() {
    var root = $('tis-root'); if (!root) return;
    var t = T(DB), L = dispo(DB);
    var h = '<div class="trc-bar"><button class="btn-sm gold" onclick="tisAjouter()">➕ Ajouter du tissu</button><button class="btn-sm" onclick="tisRef()">🧵 Nouveau type de tissu</button></div>' +
      onglets([['stock', '📦 Stock (' + L.length + ')'], ['idees', '💡 Que faire avec les restes ?'], ['metrage', '📏 Métrage par article'], ['liste', '🧵 Liste des tissus'], ['valid', '✔ Achats confirmés']], ST.vueT, 'tisVueT');
    if (ST.vueT === 'stock') {
      var gr = {}; L.forEach(function (p) { (gr[p.refId] || (gr[p.refId] = [])).push(p); });
      h += Object.keys(gr).map(function (ref) { return '<div class="trc-card"><b>🧵 ' + E(nomRef(DB, ref)) + '</b> <span class="trc-sub">' + gr[ref].length + ' morceau(x), comptés séparément</span>' + gr[ref].sort(function (a, b) { return b.longueur - a.longueur; }).map(function (p) { return '<div class="trc-bar" style="margin:6px 0 0;border-top:1px solid var(--br);padding-top:6px"><b class="trc-mt">' + M(p.longueur) + '</b><span class="trc-sub">' + E(origine(p)) + (p.irregulier ? ' · irrégulier' : '') + '</span><span style="flex:1"></span><button class="btn-sm" onclick="tisSortie(\'' + E(p.id) + '\')">Sortir</button><button class="btn-sm" onclick="tisCorriger(\'' + E(p.id) + '\')">✎</button></div>'; }).join('') + '</div>'; }).join('') || vide('Aucun tissu en stock. Les restes rendus par l\'atelier apparaissent ici.');
    } else if (ST.vueT === 'idees') {
      if (!(DB.prix || []).some(function (p) { return metrageDe(DB, p.id); })) h += vide('Renseignez d\'abord l\'onglet « Métrage par article ».');
      else h += L.slice().sort(function (a, b) { return b.longueur - a.longueur; }).map(function (p) {
        var idees = possibles(DB, p, prixDe);
        return '<div class="trc-card"><b>' + E(descPiece(p)) + '</b>' + (p.irregulier ? '<div style="color:#e3b341">⚠ Irrégulier : vérifiez la forme à la main.</div>' : '') + (idees.length ? idees.map(function (i) { return '<div style="display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--br);padding:4px 0"><span>' + i.n + ' × ' + E(i.prod.nom) + ' <span class="trc-sub">(' + M(i.besoin) + ' pièce)</span></span><span style="font-family:var(--mono)">' + FM(i.total) + '</span></div>'; }).join('') + '<div class="trc-sub">Montants = prix de vente possible. Choisissez UNE ligne par morceau.</div>' : '<div class="trc-sub">Aucun article assez petit pour ce morceau.</div>') + '</div>';
      }).join('') || vide('Aucun reste en stock.');
    } else if (ST.vueT === 'metrage') {
      var mats = matieres();
      h += '<div class="mvg-note">Mètres de tissu pour UNE pièce. Créez un article par taille dans Prix &amp; Marges (T-shirt 2 ans, 4 ans, M…). Laissez les tissus décochés si tous conviennent.</div>' + ((DB.prix || []).slice().sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), 'fr'); }).map(function (p) {
        var m = t.metrages[p.id] || {};
        return '<div class="trc-card" data-p="' + E(p.id) + '"><div class="trc-top" style="align-items:center"><b>' + E(p.nom || 'Sans nom') + '</b><span><input class="inp" type="number" min="0" step="0.05" inputmode="decimal" style="width:90px" value="' + (m.m || '') + '" placeholder="' + (metrageEstime(DB, p.id) ? '≈ ' + String(metrageEstime(DB, p.id)).replace('.', ',') : '0,00') + '" onchange="tisMetrage(this)"> m</span>' + (!m.m && metrageEstime(DB, p.id) ? '<span class="trc-sub" style="width:100%">Estimé depuis Prix &amp; Marges (' + M(metrageEstime(DB, p.id)) + ') — déjà utilisé ; saisissez une valeur pour le corriger.</span>' : '') + '</div>' + (mats.length ? '<div class="trc-sub">' + mats.map(function (x) { return '<label style="margin-right:10px"><input type="checkbox" value="' + E(x) + '"' + ((m.matieres || []).indexOf(x) >= 0 ? ' checked' : '') + ' onchange="tisMetrage(this)"> ' + E(x) + '</label>'; }).join('') + '</div>' : '') + '</div>';
      }).join('') || vide('Aucun article dans Prix & Marges.'));
    } else if (ST.vueT === 'liste') {
      h += t.refs.map(function (r) { var n = L.filter(function (p) { return p.refId === r.id; }).length; return '<div class="trc-card"><div class="trc-top"><b>' + E(nomRef(DB, r.id)) + '</b><span class="trc-sub">' + n + ' morceau(x)</span><button class="btn-sm danger" onclick="tisSupprRef(\'' + E(r.id) + '\')">×</button></div></div>'; }).join('') || vide('Aucun tissu créé.');
    } else h += t.validations.slice().reverse().map(function (x) { return '<div class="trc-card"><b>' + jour(x.date) + ' à ' + E(x.heure) + '</b> — ' + E(x.contexte) + (x.cmdId ? ' · commande #' + E(x.cmdId) : '') + '<div class="trc-sub">Acheté malgré : ' + E(x.restes) + '</div></div>'; }).join('') || vide('Aucun achat confirmé malgré un reste.');
    root.innerHTML = h;
  }
  window.tisVueT = function (x) { ST.vueT = x; renderTissus(); };
  window.tisMetrage = function (el) {
    var card = el.closest('[data-p]'), id = card.getAttribute('data-p');
    var m = parseFloat(String(card.querySelector('input[type=number]').value).replace(',', '.')) || 0;
    var mats = Array.prototype.filter.call(card.querySelectorAll('input[type=checkbox]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    T(DB).metrages[id] = { m: r2(m), matieres: mats }; save(); ok('Métrage enregistré ✓');
  };
  window.tisCorriger = function (id) {
    var p = T(DB).pieces.find(function (x) { return x.id === id; }); if (!p) return;
    var n = prompt('Longueur réelle de ce morceau en mètres (0 = jeté ou utilisé) :', p.longueur); if (n === null) return;
    var l = parseFloat(String(n).replace(',', '.')); if (!(l >= 0)) return ok('⚠ Valeur invalide');
    p.longueur = r2(l); persister(); ok('Stock corrigé ✓');
  };
  window.tisSupprRef = function (id) {
    if (dispo(DB).some(function (p) { return p.refId === id; }) || (DB.prets || []).some(function (s) { return s.refId === id && s.statut === 'ouvert'; })) return ok('⚠ Ce tissu a encore du stock ou une sortie ouverte');
    if (!confirm('Retirer ce tissu de la liste ?')) return;
    T(DB).refs = T(DB).refs.filter(function (r) { return r.id !== id; }); persister();
  };

  /* ── Vérification avant achat ── */
  function phrase(o) {
    if (!o.besoin) return { niv: 'info', t: o.nom + ' : métrage inconnu, restes non vérifiés pour l\'instant (à compléter plus tard dans Tissus & chutes → Métrage par article).' };
    var est = !metrageSaisi(DB, o.prixId) ? ' (métrage estimé depuis Prix & Marges : ' + M(o.besoin) + ' par pièce)' : '';
    var r = o.v, irr = r.irreguliers.length ? ' ' + r.irreguliers.length + ' reste(s) irrégulier(s) à vérifier à la main.' : '';
    var src = r.utilisees.map(function (u) { return M(u.avant) + ' ' + nomRef(DB, u.p.refId) + ' (' + origine(u.p) + ')'; }).join(', ');
    var choisir = o.refId ? '' : ' Choisissez le tissu pour confirmer la couleur.';
    if (r.couvert >= o.qty) return { niv: 'ok', t: o.nom + ' × ' + o.qty + ' : reste disponible, achat inutile — ' + src + '.' + choisir + est };
    if (r.couvert > 0) return { niv: 'ok', t: o.nom + ' : les restes font ' + r.couvert + ' pièce(s), achetez pour ' + (o.qty - r.couvert) + ' seulement — ' + src + '.' + choisir + est };
    if (r.petits.length) return { niv: 'petit', t: o.nom + ' : des restes existent (' + r.petits.map(function (p) { return M(p.longueur); }).join(', ') + ') mais trop petits pour ' + M(o.besoin) + ' par pièce.' + irr + est };
    return { niv: irr ? 'petit' : 'rien', t: o.nom + ' : aucun reste utilisable.' + irr + est };
  }
  window.tisAvantAchat = function (cmdId, contexte) {
    var restes = [], t = T(DB);
    if (!dispo(DB).length) return true;
    var cmd = cmdId ? (DB.commandes || []).find(function (c) { return String(c.id) === String(cmdId); }) : null;
    var lignes = cmd ? verifierCommande(DB, cmd) : [];
    if (cmd && lignes.length && lignes.every(function (o) { return o.besoin; })) restes = lignes.filter(function (o) { return o.v.couvert > 0; }).map(function (o) { return phrase(o).t; });
    else restes = dispo(DB).sort(function (a, b) { return b.longueur - a.longueur; }).slice(0, 8).map(descPiece);
    if (!restes.length) return true;
    if (!confirm('🧵 VÉRIFIEZ LE STOCK AVANT D\'ACHETER\n\n• ' + restes.join('\n• ') + '\n\nAcheter quand même ?')) return false;
    var m = meta();
    t.validations.push({ id: m.uid('va'), date: m.date, heure: m.heure, cmdId: cmdId || '', contexte: contexte || 'Achat', restes: restes.join(' | ') });
    return true;
  };
  var estTissu = function (a) { return /tissu|jersey|coton|wax|denim|molleton|polaire|satin/i.test(a || '') && !/thermocollant|entoilage|\bfil\b/i.test(a || ''); };
  var _bp = window.saveBudgetPay;
  if (typeof _bp === 'function') window.saveBudgetPay = function () {
    if (estTissu(($('bp-article') || {}).value) && !window.tisAvantAchat(($('bp-cmd-id') || {}).value, 'Budget : ' + $('bp-article').value)) return;
    return _bp.apply(this, arguments);
  };

  /* ── Dans la fiche commande ── */
  function blocCommande() {
    var cont = $('cmd-lignes-container'); if (!cont) return;
    var box = $('tis-bloc-cmd'); if (!box) { box = document.createElement('div'); box.id = 'tis-bloc-cmd'; cont.parentNode.insertBefore(box, cont.nextSibling); }
    var lignes = (typeof _cmdLignes !== 'undefined' ? _cmdLignes : []).filter(function (l) { return l.prixId; });
    if (!lignes.length) { box.innerHTML = ''; return; }
    T(DB);
    var res = verifierCommande(DB, { id: v('cmd-edit-id'), lignes: lignes }, ST.choix);
    var col = { ok: '#56d364', petit: '#e3b341', info: 'var(--tx3)', rien: 'var(--tx3)' };
    box.innerHTML = '<div style="border:1px solid var(--br);border-radius:var(--r8);padding:8px 10px;margin:6px 0;font-size:12px"><b>🧵 Tissu et restes en stock</b>' + res.map(function (o) {
      var p = phrase(o);
      return '<div style="margin-top:6px"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span>' + E(o.nom) + '</span><select class="inp" style="width:auto;padding:2px 6px;font-size:11px" data-p="' + E(o.prixId) + '" onchange="tisChoix(this)">' + optRefs(o.refId) + '</select></div><div style="color:' + col[p.niv] + '">' + E(p.t) + '</div></div>';
    }).join('') + (T(DB).refs.length ? '' : '<div class="trc-sub">Créez vos tissus dans Production &amp; Stock → Tissus &amp; chutes.</div>') + '</div>';
  }
  window.tisMetrageInfo = function (prixId) { return { saisi: metrageSaisi(DB, prixId), estime: metrageEstime(DB, prixId) }; };
  window.tisCouverture = function (ids) {
    var pool = copiePool(DB), res = {};
    (ids || []).forEach(function (id) {
      var c = (DB.commandes || []).find(function (x) { return x.id === id; }); if (!c) return;
      verifierCommande(DB, c, null, pool).forEach(function (o) { if (o.v && o.v.couvert) res[id + '|' + o.prixId] = o.v.couvert; });
    });
    return res;
  };
  window.tisCopierChoix = function (id) { ST.choix = Object.assign({}, T(DB).choix[id] || {}); blocCommande(); };
  window.tisChoix = function (sel) { ST.choix[sel.getAttribute('data-p')] = sel.value; blocCommande(); };
  var _ult = window.updateLigneTotaux;
  if (typeof _ult === 'function') window.updateLigneTotaux = function () { var r = _ult.apply(this, arguments); try { blocCommande(); } catch (e) { console.error('tissus', e); } return r; };
  var _op = window.onProduitSelect;
  if (typeof _op === 'function') window.onProduitSelect = function () { var r = _op.apply(this, arguments); try { blocCommande(); } catch (e) { } return r; };
  function chargerChoix() { ST.choix = Object.assign({}, T(DB).choix[v('cmd-edit-id')] || {}); blocCommande(); }
  var _ilc = window.initLignesCmd;
  if (typeof _ilc === 'function') window.initLignesCmd = function () { ST.choix = Object.assign({}, T(DB).choix[v('cmd-edit-id')] || {}); return _ilc.apply(this, arguments); };
  var _ec = window.editCommande;
  if (typeof _ec === 'function') window.editCommande = function () { var r = _ec.apply(this, arguments); try { chargerChoix(); } catch (e) { } return r; };
  var _sc = window.saveCommande;
  if (typeof _sc === 'function') window.saveCommande = function () {
    var editId = v('cmd-edit-id'), avant = (DB.commandes || []).map(function (c) { return c.id; }), choix = Object.assign({}, ST.choix);
    var r = _sc.apply(this, arguments);
    try {
      var mo = $('modal-commande'); if (mo && mo.classList.contains('open')) return r;
      var cmd = (DB.commandes || []).find(function (c) { return editId ? c.id === editId : avant.indexOf(c.id) < 0; });
      if (!cmd) return r;
      if (Object.keys(choix).length) { T(DB).choix[cmd.id] = choix; save(); }
      if (['new', 'confirmed', 'production'].indexOf(cmd.statut) >= 0 && verifierCommande(DB, cmd).some(function (o) { return o.v && o.v.couvert > 0; })) setTimeout(function () { ok('🧵 Un reste de tissu en stock peut servir à la commande #' + cmd.id + ' : vérifiez avant d\'acheter', 8000); }, 900);
    } catch (e) { console.error('tissus', e); }
    return r;
  };

  /* ── « À financer avant production » ── */
  var _cb = window.cmdBesoinRender;
  if (typeof _cb === 'function') window.cmdBesoinRender = function () {
    var r = _cb.apply(this, arguments);
    try {
      var det = document.querySelector('#cmd-besoin details'); if (!det || !dispo(DB).length) return r;
      var pool = copiePool(DB), L = [];
      (DB.commandes || []).filter(function (c) {
        if (c.statut === 'new' || c.statut === 'confirmed') return true;
        if (c.statut !== 'production') return false;
        var a = ((c.production || {}).etapes || []).find(function (e) { return e.cle === 'achat'; }); return !!a && a.statut !== 'done';
      }).forEach(function (c) { verifierCommande(DB, c, null, pool).forEach(function (o) { if (o.v && o.v.couvert > 0) L.push('#' + c.id + ' — ' + phrase(o).t); }); });
      if (!L.length) return r;
      det.querySelector('summary').insertAdjacentHTML('beforeend', ' <span style="color:#56d364">· 🧵 restes disponibles</span>');
      det.insertAdjacentHTML('beforeend', '<div style="margin-top:8px;font-size:12px;color:#56d364"><b>🧵 Avant d\'acheter, utilisez les restes :</b>' + L.map(function (x) { return '<div>• ' + E(x) + '</div>'; }).join('') + '</div>');
    } catch (e) { console.error('tissus', e); }
    return r;
  };

  /* ── Branchements ── */
  function attention() { var m = meta(); return (DB.prets || []).filter(function (s) { return enRetard(s, m.date, m.heure); }); }
  function majPoint() { try { var d = $('dot-sorties'); if (d) d.style.display = attention().length ? 'block' : 'none'; } catch (e) { } }
  window.renderSorties = renderSorties; window.renderTissus = renderTissus;
  (function () {
    var host = $('page-caisse') ? $('page-caisse').parentNode : document.body;
    var menu = document.querySelector('.sb-grp[data-grp="production"] .sb-gb');
    [['sorties', '↔️', 'Sorties & retours', 'sor-root'], ['tissus', '🧶', 'Tissus & chutes', 'tis-root']].forEach(function (x) {
      if (menu) { var b = document.createElement('button'); b.className = 'sb-btn'; b.setAttribute('onclick', "nav('" + x[0] + "',this)"); b.innerHTML = '<span class="ic">' + x[1] + '</span>' + x[2] + (x[0] === 'sorties' ? '<span class="sb-dot" id="dot-sorties" style="display:none"></span>' : ''); menu.appendChild(b); }
      var p = document.createElement('div'); p.className = 'page'; p.id = 'page-' + x[0]; p.innerHTML = '<div class="sh"><span class="sh-title">' + x[1] + ' ' + x[2] + '</span></div><div id="' + x[3] + '"></div>'; host.appendChild(p);
      if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES[x[0]] = x[2];
    });
    if (typeof RENDERS !== 'undefined') { RENDERS.sorties = renderSorties; RENDERS.tissus = renderTissus; }
  })();
  var _ra = window.renderAccueil;
  if (typeof _ra === 'function') {
    window.renderAccueil = function () {
      _ra.apply(this, arguments); majPoint();
      try { var a = attention(), box = $('alerts-container'); if (a.length && box) box.insertAdjacentHTML('beforeend', '<div class="alert danger clickable" onclick="goto_(\'sorties\')"><span style="font-size:14px;flex-shrink:0;margin-top:1px">↔️</span><div><strong>' + a.length + ' retour(s) en retard</strong>' + a.slice(0, 4).map(function (s) { return E(s.personne) + ' (' + E(s.nom) + ')'; }).join(', ') + '</div></div>'); } catch (e) { }
    };
    if (typeof RENDERS !== 'undefined') RENDERS.accueil = window.renderAccueil;
  }
  T(DB); majPoint(); setInterval(majPoint, 5 * 60 * 1000);
})();
