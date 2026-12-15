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
    var s = { id: meta.uid('pr'), type: d.type, date: meta.date, heure: meta.heure, personne: d.personne, remisPar: d.remisPar || '', cmdId: d.cmdId || '', retourPrevu: d.retourPrevu || meta.date, qty: r2(d.qty), note: d.note || '', statut: 'ouvert', retours: [] };
    T(db); db.prets.push(s); return s;
  }
  // Une sortie attend-elle un retour ? (par défaut : tissu et matériel oui, fournitures non)
  function aRendre(s) { return s.type === 'tissu' || (s.aRendre != null ? !!s.aRendre : s.type === 'materiel'); }
  function recalculer(s) {
    if (s.statut === 'annule') return;
    if (s.type === 'tissu') s.statut = s.retours.length ? 'clos' : 'ouvert';
    else s.statut = !aRendre(s) || dejaRendu(s) >= s.qty - EPS ? 'clos' : 'ouvert';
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
    s.aRendre = d.aRendre != null ? !!d.aRendre : it.type === 'm';
    if (s.type === 'fourniture') { s.deduit = Math.min(q, it.qty || 0); it.qty = r2((it.qty || 0) - s.deduit); }   // sort du stock
    recalculer(s);
    return { sortie: s };
  }
  function dejaRendu(s) { return r2(s.retours.reduce(function (t, r) { return t + (r.qty || 0) + (r.abime || 0) + (r.perdu || 0) + (r.utilise || 0); }, 0)); }
  function trouver(db, id) { T(db); return db.prets.find(function (x) { return x.id === id; }); }
  function retourner(db, id, d, meta) {
    var s = trouver(db, id);
    if (!s || s.statut === 'annule') return { err: 'Sortie introuvable' };
    var ret = { date: meta.date, heure: meta.heure, par: d.par || s.personne, recuPar: d.recuPar || '', qty: r2(d.qty), abime: r2(d.abime), perdu: r2(d.perdu), utilise: 0, irregulier: !!d.irregulier, note: d.note || '' };
    if (ret.qty < 0 || ret.abime < 0 || ret.perdu < 0) return { err: 'Quantité négative impossible' };
    var reste = r2(s.qty - dejaRendu(s));
    if (s.type === 'fourniture' && d.cloturer) ret.utilise = Math.max(0, r2(reste - ret.qty));
    var total = r2(ret.qty + ret.abime + ret.perdu + ret.utilise);
    if (total > reste + EPS) return { err: 'Il ne reste que ' + reste + ' à rendre' };
    if (s.type === 'tissu') {
      if (s.statut !== 'ouvert') return { err: 'Cette sortie est déjà clôturée' };
      if (ret.qty > 0) { var a = ajouterPiece(db, { refId: s.refId, longueur: ret.qty, irregulier: ret.irregulier, source: 'retour', par: ret.par, recuPar: ret.recuPar, sortieId: s.id }, meta); ret.pieceId = a.piece.id; }
    } else {
      if (!(total > 0)) return { err: 'Indiquez la quantité rendue' };
      var it = itemInv(db, s.itemId);
      if (it && s.type === 'materiel') {
        if (ret.abime > 0) { ret.etatAvant = it.etat || 'Bon'; it.etat = 'À réparer'; }
        if (ret.perdu > 0) { ret.perduDeduit = Math.min(ret.perdu, it.qty || 0); it.qty = r2((it.qty || 0) - ret.perduDeduit); }
      }
      if (it && s.type === 'fourniture') it.qty = r2((it.qty || 0) + ret.qty);
    }
    s.retours.push(ret); recalculer(s); return { sortie: s };
  }
  // Un reste de tissu rendu peut avoir resservi : dans ce cas on ne peut plus défaire son retour
  function resteUtilise(db, ret) {
    if (!ret.pieceId) return false;
    var p = T(db).pieces.find(function (x) { return x.id === ret.pieceId; });
    return !p || Math.abs(p.longueur - ret.qty) > EPS;
  }
  var MSG_RESTE = 'Le reste rendu a déjà resservi (ou été corrigé) : supprimez d\'abord la sortie qui l\'a utilisé';
  function annulerRetour(db, id, i) {
    var s = trouver(db, id); if (!s || !s.retours[i]) return { err: 'Retour introuvable' };
    var ret = s.retours[i];
    if (resteUtilise(db, ret)) return { err: MSG_RESTE };
    if (ret.pieceId) T(db).pieces = T(db).pieces.filter(function (p) { return p.id !== ret.pieceId; });
    var it = itemInv(db, s.itemId);
    if (it && s.type === 'materiel') {
      if (ret.perdu > 0) it.qty = r2((it.qty || 0) + (ret.perduDeduit != null ? ret.perduDeduit : ret.perdu));
      if (ret.abime > 0 && it.etat === 'À réparer') it.etat = ret.etatAvant || 'Bon';
    }
    if (it && s.type === 'fourniture') it.qty = r2(Math.max(0, (it.qty || 0) - (ret.qty || 0)));
    s.retours.splice(i, 1); recalculer(s); return { sortie: s };
  }
  // Supprime la sortie et remet le stock comme si elle n'avait jamais existé
  function supprimerSortie(db, id) {
    var s = trouver(db, id); if (!s) return { err: 'Sortie introuvable' };
    if (s.statut !== 'annule') {   // (une ancienne sortie « annulée » a déjà rendu son stock)
      if (s.retours.some(function (r) { return resteUtilise(db, r); })) return { err: MSG_RESTE };
      while (s.retours.length) annulerRetour(db, id, s.retours.length - 1);
      if (s.type === 'tissu' && s.pieceId) { var p = T(db).pieces.find(function (x) { return x.id === s.pieceId; }); if (p) p.longueur = r2(p.longueur + s.qty); }
      if (s.type === 'fourniture') { var it = itemInv(db, s.itemId); if (it) it.qty = r2((it.qty || 0) + (s.deduit || 0)); }
    }
    db.prets = db.prets.filter(function (x) { return x.id !== id; });
    return { sortie: s };
  }
  function modifierSortie(db, id, d) {
    var s = trouver(db, id); if (!s || s.statut === 'annule') return { err: 'Sortie introuvable' };
    var q = r2(d.qty), delta = r2(q - s.qty);
    if (!d.personne) return { err: 'Indiquez la personne' };
    if (!(q > 0)) return { err: 'Indiquez la quantité' };
    var rendu = s.type === 'tissu' ? (s.retours[0] ? s.retours[0].qty : 0) : dejaRendu(s);
    if (q < rendu - EPS) return { err: 'Déjà ' + rendu + ' rendu : annulez d\'abord le retour' };
    if (delta && s.type === 'tissu' && s.pieceId) {
      var p = T(db).pieces.find(function (x) { return x.id === s.pieceId; });
      if (p) { if (delta > p.longueur + EPS) return { err: 'Il ne reste que ' + p.longueur + ' m sur ce morceau' }; p.longueur = r2(p.longueur - delta); }
    }
    if (delta && s.type === 'fourniture') {
      var it = itemInv(db, s.itemId);
      if (it) {
        var x = delta > 0 ? Math.min(delta, it.qty || 0) : -Math.min(-delta, s.deduit || 0);
        it.qty = r2((it.qty || 0) - x); s.deduit = r2((s.deduit || 0) + x);
      }
    }
    Object.assign(s, { qty: q, personne: d.personne, remisPar: d.remisPar || '', cmdId: d.cmdId || '', date: d.date || s.date, retourPrevu: d.retourPrevu || s.retourPrevu, note: d.note || '' });
    if (s.type !== 'tissu' && d.aRendre != null) s.aRendre = !!d.aRendre;
    recalculer(s); return { sortie: s };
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
  var ST = { vue: 'encours', vueT: 'stock', choix: {}, qui: '', cherche: '' };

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
  // Toute action peut être annulée pendant 20 secondes (sorties, restes de tissu et stock de l'inventaire)
  var photo = function () { return JSON.stringify([DB.prets, T(DB).pieces, (DB.invAtelier || {}).items || null]); }, minuterie = null;
  function agir(msg, action) {
    T(DB); var avant = photo(), res = action();
    if (res && res.err) { ok('⚠ ' + res.err); return false; }
    fermer(); persister(); barreAnnuler(msg, avant, photo()); return true;
  }
  function barreAnnuler(msg, avant, apres) {
    var d = $('tis-undo'); if (d) d.remove(); clearTimeout(minuterie);
    d = document.createElement('div'); d.id = 'tis-undo';
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:10000;background:var(--s2,#1b1d21);color:var(--tx,#eee);border:1px solid var(--gd,#c9a24a);border-radius:12px;padding:10px 14px;font-size:13px;display:flex;gap:12px;align-items:center;box-shadow:0 10px 40px rgba(0,0,0,.6);width:max-content;max-width:92vw';
    d.innerHTML = '<span>' + E(msg) + ' ✓</span><button class="btn-sm gold">↩ Annuler</button>';
    d.querySelector('button').onclick = function () {
      d.remove();
      if (photo() !== apres) return ok('⚠ D\'autres changements ont été faits depuis : corrigez avec Modifier ou Supprimer');
      var a = JSON.parse(avant); DB.prets = a[0]; T(DB).pieces = a[1]; if (a[2]) DB.invAtelier.items = a[2];
      persister(); ok('↩ Annulé ✓');
    };
    document.body.appendChild(d); minuterie = setTimeout(function () { d.remove(); }, 20000);
  }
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
      setMoi(v('tis-par')); agir('Tissu ajouté au stock', function () { return ajouterPiece(DB, { refId: v('tis-refid'), longueur: nb('tis-long'), source: v('tis-src'), par: v('tis-par'), irregulier: $('tis-irr').checked }, meta()); });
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
        agir('Sortie enregistrée — noter le reste au retour', function () { return sortirTissu(DB, { pieceId: v('tis-piece'), refId: v('tis-refid'), qty: nb('tis-qte'), personne: v('tis-pers'), remisPar: v('tis-remis'), cmdId: v('tis-cmd'), retourPrevu: v('tis-retour') }, meta()); });
      });
    window.tisPieceChange();
  };
  window.tisPieceChange = function () {
    var id = v('tis-piece'), p = T(DB).pieces.find(function (x) { return x.id === id; });
    $('tis-refbox').style.display = p ? 'none' : '';
    if (p) $('tis-qte').value = p.longueur;
  };
  // Unité : une saisie comme « 1 » n'est pas une unité, on ne l'affiche pas
  var unite = function (u) { u = String(u || '').trim(); return /^[\d.,\s]*$/.test(u) ? '' : u; };
  window.tisObjet = function (pre) {
    pre = pre || {};
    var items = ((DB.invAtelier || {}).items || []).slice().sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), 'fr'); }), m = meta();
    var opt = function (type, lib) { return '<optgroup label="' + lib + '">' + items.filter(function (i) { return (i.type === 'm') === (type === 'm'); }).map(function (i) { return '<option value="' + E(i.id) + '"' + (i.id === pre.itemId ? ' selected' : '') + '>' + E(i.nom) + ' (' + (i.qty || 0) + ' ' + E(unite(i.unite)) + ')</option>'; }).join('') + '</optgroup>'; };
    var cmd = '<select class="inp" id="tis-cmd">' + optCmd() + '</select>';
    var lire = function (suite) {
      setMoi(v('tis-remis'));
      var d = { itemId: v('tis-item'), qty: nb('tis-qte'), personne: v('tis-pers'), remisPar: v('tis-remis'), cmdId: v('tis-cmd'), retourPrevu: v('tis-retour'), aRendre: $('tis-arendre').checked, note: v('tis-note') };
      var fait = agir('Sortie enregistrée', function () {
        if (d.itemId === '__nouveau') {
          var nom = v('tis-n-nom');
          if (!nom) return { err: 'Indiquez le nom du nouvel article' };
          if (!d.personne) return { err: 'Indiquez la personne' };
          if (!(d.qty > 0)) return { err: 'Indiquez la quantité' };
          if (items.some(function (i) { return String(i.nom).trim().toLowerCase() === nom.toLowerCase(); })) return { err: '« ' + nom + ' » existe déjà : choisissez-le dans la liste' };
          if (typeof window.invCreer !== 'function') return { err: 'Inventaire indisponible' };
          d.itemId = window.invCreer({ nom: nom, type: v('tis-n-type'), unite: unite(v('tis-n-unite')), cat: v('tis-n-cat'), qty: v('tis-n-stock') === '' ? d.qty : Math.max(0, nb('tis-n-stock')) }).id;
        }
        return sortirObjet(DB, d, meta());
      });
      if (fait && suite) window.tisObjet({ personne: d.personne, remisPar: d.remisPar, cmdId: d.cmdId, retourPrevu: d.retourPrevu });
    };
    fenetre('✂️ Sortie matériel ou fournitures', '<div class="form-grid">' +
      champ('Article *', '<select class="inp" id="tis-item" onchange="tisItemChange()"><option value="">— Choisir —</option><option value="__nouveau">➕ Nouvel article (pas dans la liste)…</option>' + opt('m', 'Matériel') + opt('f', 'Fournitures') + '</select><div class="trc-sub" id="tis-info"></div>', true) +
      '<div class="fg full" id="tis-neuf" style="display:none"><div class="form-grid">' +
      champ('Nom du nouvel article *', '<input class="inp" id="tis-n-nom" placeholder="Ex : Fil à coudre rouge">', true) +
      champ('Type', '<select class="inp" id="tis-n-type" onchange="tisTypeNeuf()"><option value="f">Fourniture (consommable)</option><option value="m">Matériel (durable)</option></select>') +
      champ('Unité', '<input class="inp" id="tis-n-unite" placeholder="pièce, bobine, mètre…">') +
      champ('Département', '<select class="inp" id="tis-n-cat">' + (window.invCategories || []).map(function (c) { return '<option value="' + E(c.id) + '"' + (c.id === 'couture' ? ' selected' : '') + '>' + E(c.ico + ' ' + c.nom) + '</option>'; }).join('') + '</select>') +
      champ('Quantité possédée au total', '<input class="inp" id="tis-n-stock" type="number" min="0" step="any" inputmode="decimal" placeholder="vide = la quantité prise">') +
      '</div></div>' +
      champ('Quantité *', inpNb('tis-qte', 1)) + champ('Retour', '<label style="font-size:12px;display:block;padding:8px 0"><input type="checkbox" id="tis-arendre" onchange="tisARendre()"> doit être rendu</label>') +
      '<div class="fg full" id="tis-datebox"><label class="lbl">Retour prévu le</label><input class="inp" type="date" id="tis-retour" value="' + (pre.retourPrevu || m.date) + '"></div>' +
      champ('Qui prend ? *', inpNom('tis-pers', pre.personne)) + champ('Remis par', inpNom('tis-remis', pre.remisPar || moi())) + champ('Pour une commande ?', cmd, true) + champ('Remarque', '<input class="inp" id="tis-note">', true) + '</div>', 'Enregistrer', function () { lire(false); });
    if (pre.cmdId) $('tis-cmd').value = pre.cmdId;
    var plus = document.createElement('button'); plus.className = 'btn-sm'; plus.textContent = 'Enregistrer + autre article'; plus.onclick = function () { lire(true); };
    $('tis-ok').parentNode.insertBefore(plus, $('tis-ok'));
    window.tisItemChange();
    if (pre.qty) $('tis-qte').value = pre.qty;
    if (pre.aRendre != null) { $('tis-arendre').checked = pre.aRendre; window.tisARendre(); }
  };
  window.tisItemChange = function () {
    var id = v('tis-item'), it = itemInv(DB, id), neuf = id === '__nouveau';
    $('tis-neuf').style.display = neuf ? '' : 'none';
    $('tis-arendre').checked = neuf ? v('tis-n-type') === 'm' : !!it && it.type === 'm';
    $('tis-info').textContent = !it ? '' : 'En stock : ' + (it.qty || 0) + ' ' + unite(it.unite) + (it.type === 'f' ? ' — sera retiré du stock' : '') + ((DB.prets || []).some(function (s) { return s.itemId === it.id && s.statut === 'ouvert'; }) ? ' · ⚠ déjà sorti : ' + DB.prets.filter(function (s) { return s.itemId === it.id && s.statut === 'ouvert'; }).map(function (s) { return s.personne + ' (' + r2(s.qty - dejaRendu(s)) + ')'; }).join(', ') : '');
    window.tisARendre();
    if (neuf) $('tis-n-nom').focus();
  };
  window.tisTypeNeuf = function () { $('tis-arendre').checked = v('tis-n-type') === 'm'; window.tisARendre(); };
  window.tisARendre = function () { $('tis-datebox').style.display = $('tis-arendre').checked ? '' : 'none'; };

  /* ── Retour, correction, suppression (tout peut être défait) ── */
  var par_id = function (id) { return (DB.prets || []).find(function (x) { return x.id === id; }); };
  window.tisRetour = function (id) {
    var s = par_id(id); if (!s) return;
    var reste = r2(s.qty - dejaRendu(s)), qui = champ('Rendu par', inpNom('tis-par', s.personne)) + champ('Reçu par', inpNom('tis-recu', moi())), corps;
    if (s.type === 'tissu') corps = '<div class="mvg-note">' + E(s.personne) + ' a pris ' + M(s.qty) + ' de ' + E(s.nom) + '.</div><div class="form-grid">' + champ('Mètres rendus * (0 si tout utilisé)', inpNb('tis-qte'), true) + champ('Forme du reste', '<label style="font-size:12px"><input type="checkbox" id="tis-irr"> morceau irrégulier (étroit, en biais)</label>', true) + qui + '</div>';
    else corps = '<div class="mvg-note">' + E(s.personne) + ' a encore ' + reste + ' ' + E(s.nom) + '.</div><div class="form-grid">' + champ(s.type === 'materiel' ? 'Rendu en bon état' : 'Quantité rendue (remise en stock)', inpNb('tis-qte', reste), s.type !== 'materiel') +
      (s.type === 'materiel' ? champ('Rendu abîmé', inpNb('tis-abime')) + champ('Perdu', inpNb('tis-perdu')) : aRendre(s) ? champ('Le reste', '<label style="font-size:12px"><input type="checkbox" id="tis-clot" checked> a été utilisé (clôturer)</label>', true) : '') + qui + champ('Remarque', '<input class="inp" id="tis-note">', true) + '</div>';
    fenetre('↩ Retour', corps, 'Valider le retour', function () {
      if (s.type === 'tissu' && v('tis-qte') === '') return ok('⚠ Notez les mètres rendus (0 si rien)');
      setMoi(v('tis-recu'));
      agir('Retour enregistré', function () { return retourner(DB, id, { qty: nb('tis-qte'), abime: nb('tis-abime'), perdu: nb('tis-perdu'), cloturer: $('tis-clot') ? $('tis-clot').checked : false, par: v('tis-par'), recuPar: v('tis-recu'), irregulier: $('tis-irr') ? $('tis-irr').checked : false, note: v('tis-note') }, meta()); });
    });
  };
  // En un geste : tout est rendu (matériel, fournitures) ou tout a été utilisé (tissu)
  window.tisTout = function (id) {
    var s = par_id(id); if (!s) return;
    agir(s.type === 'tissu' ? 'Noté : tout utilisé' : s.nom + ' : rendu', function () { return retourner(DB, id, { qty: s.type === 'tissu' ? 0 : r2(s.qty - dejaRendu(s)), recuPar: moi() }, meta()); });
  };
  window.tisToutPersonne = function (nom) {
    var L = DB.prets.filter(function (s) { return s.personne === nom && s.statut === 'ouvert' && s.type !== 'tissu'; });
    if (!L.length || !confirm(nom + ' a tout rendu en bon état ?\n\n• ' + L.map(function (s) { return r2(s.qty - dejaRendu(s)) + ' × ' + s.nom; }).join('\n• '))) return;
    agir('Retours de ' + nom + ' enregistrés', function () { var res; L.forEach(function (s) { res = retourner(DB, s.id, { qty: r2(s.qty - dejaRendu(s)), recuPar: moi() }, meta()); }); return res; });
  };
  window.tisDefaireRetour = function (id, i) {
    if (!confirm('Annuler ce retour ? La sortie redevient comme avant le retour.')) return;
    agir('Retour annulé', function () { return annulerRetour(DB, id, i); });
  };
  window.tisSupprimer = function (id) {
    var s = par_id(id); if (!s) return;
    if (!confirm('Supprimer la sortie « ' + s.nom + ' » (' + s.personne + ') ?' + (s.statut === 'annule' ? '' : '\nLe stock est remis comme avant cette sortie.'))) return;
    agir('Sortie supprimée', function () { return supprimerSortie(DB, id); });
  };
  window.tisARendreOui = function (id, oui) {
    var s = par_id(id); if (!s) return;
    agir(oui ? 'Ajouté à « À rendre »' : 'Retiré de « À rendre »', function () { return modifierSortie(DB, id, Object.assign({}, s, { aRendre: oui, retourPrevu: oui && s.retourPrevu < meta().date ? meta().date : s.retourPrevu })); });
  };
  window.tisModifier = function (id) {
    var s = par_id(id); if (!s) return;
    fenetre('✎ Modifier la sortie', '<div class="mvg-note">' + E(s.nom) + ' — pour changer d\'article, supprimez la sortie puis refaites-la.</div><div class="form-grid">' +
      champ(s.type === 'tissu' ? 'Mètres pris *' : 'Quantité *', inpNb('tis-qte', s.qty)) + champ('Sorti le', '<input class="inp" type="date" id="tis-date" value="' + E(s.date) + '">') +
      (s.type === 'tissu' ? '' : champ('Retour', '<label style="font-size:12px"><input type="checkbox" id="tis-arendre"' + (aRendre(s) ? ' checked' : '') + '> doit être rendu</label>', true)) +
      champ('Retour prévu le', '<input class="inp" type="date" id="tis-retour" value="' + E(s.retourPrevu) + '">', true) +
      champ('Qui a pris ? *', inpNom('tis-pers', s.personne)) + champ('Remis par', inpNom('tis-remis', s.remisPar)) + champ('Pour une commande ?', '<select class="inp" id="tis-cmd">' + optCmd() + '</select>', true) + champ('Remarque', '<input class="inp" id="tis-note" value="' + E(s.note || '') + '">', true) + '</div>', 'Enregistrer', function () {
        agir('Sortie modifiée', function () { return modifierSortie(DB, id, { qty: nb('tis-qte'), date: v('tis-date'), retourPrevu: v('tis-retour'), personne: v('tis-pers'), remisPar: v('tis-remis'), cmdId: v('tis-cmd'), note: v('tis-note'), aRendre: $('tis-arendre') ? $('tis-arendre').checked : null }); });
      });
    var sel = $('tis-cmd');
    if (s.cmdId && !Array.prototype.some.call(sel.options, function (o) { return o.value === s.cmdId; })) sel.insertAdjacentHTML('beforeend', '<option value="' + E(s.cmdId) + '">#' + E(s.cmdId) + '</option>');
    sel.value = s.cmdId || '';
  };
  window.tisReporter = function (id) {
    var s = par_id(id); if (!s) return;
    var plus = function (n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
    fenetre('📅 Reporter le retour', '<div class="mvg-note">' + E(s.nom) + ' — ' + E(s.personne) + '</div><div class="trc-bar">' + [['Demain', 1], ['Dans 3 jours', 3], ['Dans 1 semaine', 7]].map(function (x) { return '<button type="button" class="btn-sm" onclick="document.getElementById(\'tis-retour\').value=\'' + plus(x[1]) + '\'">' + x[0] + '</button>'; }).join('') + '</div><div class="form-grid">' + champ('Nouveau retour prévu le', '<input class="inp" type="date" id="tis-retour" value="' + plus(1) + '">', true) + '</div>', 'Enregistrer', function () {
      agir('Retour reporté', function () { return modifierSortie(DB, id, Object.assign({}, s, { retourPrevu: v('tis-retour') })); });
    });
  };
  window.tisRefaire = function (id) {
    var s = par_id(id); if (!s) return;
    if (s.type !== 'tissu') return window.tisObjet({ itemId: s.itemId, qty: s.qty, personne: s.personne, remisPar: s.remisPar, cmdId: s.cmdId, aRendre: aRendre(s) });
    window.tisSortie(); $('tis-refid').value = s.refId; $('tis-qte').value = s.qty; $('tis-pers').value = s.personne; $('tis-cmd').value = s.cmdId || '';
  };

  /* ── Page Sorties & retours ── */
  function carte(s) {
    var m = meta(), retard = enRetard(s, m.date, m.heure), tissu = s.type === 'tissu', ouvert = s.statut === 'ouvert', annule = s.statut === 'annule';
    var u = unite(s.unite), q = function (n) { return tissu ? M(n) : r2(n) + (u ? ' ' + E(u) : ''); };
    var b = function (lib, fn, cls) { return '<button class="btn-sm' + (cls ? ' ' + cls : '') + '" onclick="' + fn + '(\'' + E(s.id) + '\')">' + lib + '</button>'; };
    var etat = annule ? '<span style="color:var(--tx3)">✖ Annulée</span>'
      : ouvert ? '<span style="color:' + (retard ? '#f85149' : '#e3b341') + '">' + (retard ? '⏰ En retard' : '⏳ À rendre') + ' (prévu ' + jour(s.retourPrevu) + ')</span>'
      : '<span style="color:#56d364">✓ ' + (!aRendre(s) ? (s.type === 'fourniture' ? 'Consommé — aucun retour attendu' : 'Confié — aucun retour attendu') : 'Retour fait') + '</span>';
    var rets = s.retours.map(function (r, i) { return '<div class="trc-sub" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span>↩ ' + jour(r.date) + ' à ' + E(r.heure) + ' · rendu par ' + E(r.par) + (r.recuPar ? ', reçu par ' + E(r.recuPar) : '') + ' : <b>' + q(r.qty) + '</b>' + (r.abime ? ' · ' + r.abime + ' abîmé(s)' : '') + (r.perdu ? ' · ' + r.perdu + ' perdu(s)' : '') + (r.utilise ? ' · ' + q(r.utilise) + ' utilisé(s)' : '') + (tissu ? ' · utilisé : <b>' + M(s.qty - r.qty) + '</b>' : '') + (r.note ? ' · ' + E(r.note) : '') + '</span>' + (annule ? '' : '<button class="btn-sm" style="padding:1px 8px;font-size:10px" onclick="tisDefaireRetour(\'' + E(s.id) + '\',' + i + ')">annuler ce retour</button>') + '</div>'; }).join('');
    var act = '';
    if (ouvert) act += b(tissu ? '✓ Tout utilisé' : '✓ Tout rendu', 'tisTout', 'gold') + b(tissu ? '↩ Noter le reste' : '↩ Retour détaillé', 'tisRetour') + b('📅 Reporter', 'tisReporter');
    else if (!annule && !tissu && dejaRendu(s) < s.qty) act += b('↩ Retour', 'tisRetour') + '<button class="btn-sm" onclick="tisARendreOui(\'' + E(s.id) + '\',true)">⏳ À rendre</button>';
    if (ouvert && !tissu) act += '<button class="btn-sm" onclick="tisARendreOui(\'' + E(s.id) + '\',false)">Pas à rendre</button>';
    var gerer = (annule ? '' : b('✎ Modifier', 'tisModifier') + b('🔁 Refaire', 'tisRefaire')) + b('🗑', 'tisSupprimer', 'danger');
    return '<div class="trc-card"' + (annule ? ' style="opacity:.55"' : retard ? ' style="border-color:#f85149"' : '') + '><div class="trc-top"><div><b>' + (tissu ? '🧵' : s.type === 'materiel' ? '✂️' : '📦') + ' ' + E(s.nom) + '</b> — ' + E(s.personne) + (s.cmdId ? ' · commande #' + E(s.cmdId) : '') + '</div><div class="trc-mt">' + q(s.qty) + '</div></div><div class="trc-sub">' + jour(s.date) + ' à ' + E(s.heure) + (s.remisPar ? ' · remis par ' + E(s.remisPar) : '') + (s.note ? ' · ' + E(s.note) : '') + '</div>' + rets +
      '<div style="margin:6px 0">' + etat + '</div>' + (act ? '<div class="trc-bar" style="margin:0 0 6px">' + act + '</div>' : '') + '<div class="trc-bar" style="margin:0;justify-content:flex-end">' + gerer + '</div></div>';
  }
  var onglets = function (liste, actif, fn) { return '<div class="trc-bar">' + liste.map(function (t) { return '<button class="btn-sm' + (actif === t[0] ? ' gold' : '') + '" onclick="' + fn + '(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>'; };
  var vide = function (t) { return '<div class="trc-card" style="text-align:center;color:var(--tx3)">' + t + '</div>'; };
  var sansAccent = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  function listeSorties() {
    var box = $('sor-liste'); if (!box) return;
    var m = meta(), mot = sansAccent(ST.cherche);
    var L = DB.prets.slice().reverse().filter(function (s) { return (!ST.qui || s.personne === ST.qui) && (!mot || sansAccent([s.nom, s.personne, s.remisPar, s.note, s.cmdId ? '#' + s.cmdId : ''].join(' ')).indexOf(mot) >= 0); });
    var ouv = L.filter(function (s) { return s.statut === 'ouvert'; }).sort(function (a, b) { return String(a.retourPrevu).localeCompare(String(b.retourPrevu)); });
    var h = ST.qui ? '<div class="trc-bar">Personne : <b>' + E(ST.qui) + '</b> <button class="btn-sm" onclick="tisQui(\'\')">Tout voir</button></div>' : '';
    if (ST.vue === 'encours') h += ouv.map(carte).join('') || vide('✓ Rien à rendre.' + (L.length ? ' Les fournitures consommées sont dans l\'Historique.' : ''));
    else if (ST.vue === 'retard') h += ouv.filter(function (s) { return enRetard(s, m.date, m.heure); }).map(carte).join('') || vide('✓ Aucun retard.');
    else if (ST.vue === 'histo') h += L.map(carte).join('') || vide('Aucune sortie.');
    else {
      var par = {}; L.forEach(function (s) { if (s.statut === 'annule') return; var x = par[s.personne] || (par[s.personne] = { n: 0, du: [], objets: 0 }); x.n++; if (s.statut === 'ouvert') { x.du.push((s.type === 'tissu' ? M(s.qty) + ' ' : r2(s.qty - dejaRendu(s)) + ' × ') + s.nom); if (s.type !== 'tissu') x.objets++; } });
      h += Object.keys(par).sort().map(function (n) { var x = par[n]; return '<div class="trc-card"><div class="trc-top"><b>👤 ' + E(n) + '</b><span class="trc-sub">' + x.n + ' sortie(s)</span></div><div style="color:' + (x.du.length ? '#e3b341' : '#56d364') + ';margin:4px 0">' + (x.du.length ? 'Doit rendre : ' + E(x.du.join(' · ')) : '✓ Rien à rendre') + '</div><div class="trc-bar" style="margin:0"><button class="btn-sm" onclick="tisQui(this.getAttribute(\'data-n\'))" data-n="' + E(n) + '">Voir</button>' + (x.objets ? '<button class="btn-sm gold" onclick="tisToutPersonne(this.getAttribute(\'data-n\'))" data-n="' + E(n) + '">✓ Tout rendu</button>' : '') + '</div></div>'; }).join('') || vide('Aucune sortie.');
    }
    box.innerHTML = h;
  }
  function renderSorties() {
    var root = $('sor-root'); if (!root) return; T(DB);
    var m = meta(), ouv = DB.prets.filter(function (s) { return s.statut === 'ouvert'; }), tard = ouv.filter(function (s) { return enRetard(s, m.date, m.heure); }).length;
    root.innerHTML = '<div class="trc-bar"><button class="btn-sm gold" onclick="tisSortie()">🧵 Sortie de tissu</button><button class="btn-sm gold" onclick="tisObjet()">✂️ Sortie matériel / fournitures</button></div>' +
      onglets([['encours', '⏳ À rendre (' + ouv.length + ')'], ['retard', '⏰ En retard (' + tard + ')'], ['histo', '📒 Historique (' + DB.prets.length + ')'], ['personnes', '👤 Par personne']], ST.vue, 'tisVue') +
      '<input class="inp" type="search" placeholder="🔍 Chercher un article, une personne, une commande…" style="margin-bottom:10px" value="' + E(ST.cherche) + '" oninput="tisChercher(this.value)"><div id="sor-liste"></div>';
    listeSorties();
  }
  window.tisChercher = function (x) { ST.cherche = x; listeSorties(); };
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
