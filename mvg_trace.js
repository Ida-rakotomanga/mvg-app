/* MVG — Traçabilité de l'argent : argent confié (courses), sortie rapide, petite caisse.
   Données : DB.trace = {ops:[], petite:[], caisse:[]}
   - petite : mouvements de la petite caisse (+ entrée, - sortie)
   - caisse : mouvements de la caisse principale (repris par le relevé de caisse)
   - les achats justifiés deviennent des charges variables (ou des achats de commande), marqués horsCaisse. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof nav !== 'function') return;

  // <<TRC-CORE
  var MOTIFS = ['Fil', 'Aiguilles', 'Tissu', 'Mercerie', 'Emballage', 'Transport', 'Carburant', 'Crédit téléphone', 'Réparation', 'Autre'];
  function T(db) {
    if (!db.trace || typeof db.trace !== 'object') db.trace = {};
    ['ops', 'petite', 'caisse'].forEach(function (k) { if (!Array.isArray(db.trace[k])) db.trace[k] = []; });
    return db.trace;
  }
  function r0(n) { n = Math.round(+n || 0); return n; }
  function soldePetite(db) { return T(db).petite.reduce(function (s, m) { return s + (m.montant || 0); }, 0); }
  function petiteMv(db, montant, lib, op, meta) { if (montant) T(db).petite.push({ id: meta.uid('pc'), date: meta.date, heure: meta.heure, montant: montant, lib: lib, opId: op ? op.id : '' }); }
  function caisseMv(db, debit, credit, lib, op, meta) { if (debit || credit) T(db).caisse.push({ id: meta.uid('tc'), date: meta.date, heure: meta.heure, debit: debit, credit: credit, lib: lib, opId: op.id, ref: op.personne || '' }); }
  // Sortie d'argent : la petite caisse d'abord ; ce qui manque vient de la caisse principale.
  function sortir(db, montant, lib, op, meta) {
    var p = Math.min(montant, Math.max(0, soldePetite(db))), c = montant - p;
    petiteMv(db, -p, lib, op, meta); caisseMv(db, c, 0, lib, op, meta);
    op.partPetite = (op.partPetite || 0) + p; op.partCaisse = (op.partCaisse || 0) + c;
    return { petite: p, caisse: c };
  }
  // Argent qui revient : rembourse d'abord la part prise dans la caisse principale, le reste retourne à la petite caisse.
  function rentrer(db, montant, lib, op, meta) {
    var dispo = Math.max(0, (op.partCaisse || 0) - (op.renduCaisse || 0)), c = Math.min(montant, dispo), p = montant - c;
    caisseMv(db, 0, c, lib, op, meta); petiteMv(db, p, lib, op, meta);
    op.renduCaisse = (op.renduCaisse || 0) + c;
    return { petite: p, caisse: c };
  }
  function addDepense(db, op, a, meta) {
    var cmd = a.cmdId ? (db.commandes || []).find(function (c) { return String(c.id) === String(a.cmdId); }) : null;
    var lib = a.lib || a.motif || 'Achat';
    if (a.cmdId && !cmd) a.cmdId = '';
    if (cmd) { if (!cmd.budgetPaiements) cmd.budgetPaiements = []; cmd.budgetPaiements.push({ article: lib, montant: a.montant, date: meta.date, heure: meta.heure, trace: op.id, horsCaisse: true }); }
    else { if (!db.charges) db.charges = []; db.charges.unshift({ id: meta.uid('ch'), type: 'variable', cat: a.motif || 'Autre', desc: lib + (op.personne ? ' — ' + op.personne : ''), montant: a.montant, date: meta.date, heure: meta.heure, trace: op.id, horsCaisse: true }); }
    if (a.invId && a.qte > 0) {
      var it = ((db.invAtelier || {}).items || []).find(function (i) { return i.id === a.invId; });
      if (it) { it.qty = Math.round(((it.qty || 0) + a.qte) * 100) / 100; it.dateCompte = meta.date; a.invNom = it.nom; }
    }
  }
  function nouvelleOp(db, type, d, meta) {
    var op = { id: meta.uid('op'), type: type, date: meta.date, heure: meta.heure, personne: d.personne || '', remisPar: d.remisPar || '', motif: d.motif || '', montant: r0(d.montant), statut: 'clos', achats: [], partPetite: 0, partCaisse: 0 };
    T(db).ops.push(op); return op;
  }
  function opAlim(db, d, meta) {
    var m = r0(d.montant); if (!m) return { err: 'Montant obligatoire' };
    if (m < 0 && -m > soldePetite(db)) return { err: 'La petite caisse ne contient pas assez' };
    var op = nouvelleOp(db, 'alim', d, meta), lib = m > 0 ? 'Alimentation de la petite caisse' : 'Retour de la petite caisse vers la caisse';
    petiteMv(db, m, lib, op, meta); caisseMv(db, m > 0 ? m : 0, m < 0 ? -m : 0, lib, op, meta);
    return { op: op };
  }
  function opRapide(db, d, meta) {
    var m = r0(d.montant); if (m <= 0) return { err: 'Montant obligatoire' };
    if (!d.personne) return { err: 'Indiquez la personne' };
    var op = nouvelleOp(db, 'rapide', d, meta);
    var a = { lib: d.lib || d.motif || 'Achat', motif: d.motif || 'Autre', montant: m, cmdId: d.cmdId || '', invId: d.invId || '', qte: +d.qte || 0, recu: !!d.recu, num: d.num || '' };
    op.achats = [a]; sortir(db, m, 'Sortie rapide — ' + a.lib + ' (' + op.personne + ')', op, meta); addDepense(db, op, a, meta);
    return { op: op };
  }
  function opAvance(db, d, meta) {
    var m = r0(d.montant); if (m <= 0) return { err: 'Montant obligatoire' };
    if (!d.personne) return { err: 'Indiquez la personne' };
    var op = nouvelleOp(db, 'avance', d, meta); op.statut = 'ouvert'; op.retourPrevu = d.retourPrevu || meta.date;
    sortir(db, m, 'Argent confié à ' + op.personne + (op.motif ? ' — ' + op.motif : ''), op, meta);
    return { op: op };
  }
  function ecartDe(montant, achats, monnaie) { return r0(montant) - achats.reduce(function (s, a) { return s + r0(a.montant); }, 0) - r0(monnaie); }
  function opRetour(db, id, d, meta) {
    var op = T(db).ops.find(function (o) { return o.id === id; });
    if (!op || op.statut !== 'ouvert') return { err: 'Cette avance n\'est plus ouverte' };
    var achats = (d.achats || []).filter(function (a) { return r0(a.montant) > 0; }).map(function (a) { return { lib: a.lib || a.motif || 'Achat', motif: a.motif || 'Autre', montant: r0(a.montant), cmdId: a.cmdId || '', invId: a.invId || '', qte: +a.qte || 0, recu: !!a.recu, num: a.num || '' }; });
    var monnaie = Math.max(0, r0(d.monnaie)), ecart = ecartDe(op.montant, achats, monnaie);
    if (ecart > 0 && !String(d.motifEcart || '').trim()) return { err: 'Il manque de l\'argent : indiquez le motif de l\'écart' };
    op.achats = achats; op.monnaie = monnaie; op.recuPar = d.recuPar || ''; op.dateRetour = meta.date; op.heureRetour = meta.heure; op.statut = 'clos';
    if (monnaie) rentrer(db, monnaie, 'Monnaie rendue par ' + op.personne, op, meta);
    achats.forEach(function (a) { addDepense(db, op, a, meta); });
    op.ecart = ecart; op.motifEcart = ecart ? String(d.motifEcart || '').trim() : '';
    if (ecart < 0 && d.rembourser) { sortir(db, -ecart, 'Remboursement à ' + op.personne, op, meta); op.regle = -ecart; op.ecart = 0; }
    return { op: op };
  }
  // Solder un écart plus tard : la personne rend l'argent manquant, ou on lui rembourse ce qu'elle a avancé.
  function opRegulariser(db, id, meta) {
    var op = T(db).ops.find(function (o) { return o.id === id; });
    if (!op || !op.ecart || op.statut !== 'clos') return { err: 'Rien à régulariser' };
    if (op.ecart > 0) rentrer(db, op.ecart, 'Écart rendu par ' + op.personne, op, meta);
    else sortir(db, -op.ecart, 'Remboursement à ' + op.personne, op, meta);
    op.regle = Math.abs(op.ecart); op.dateRegle = meta.date; op.ecart = 0; return { op: op };
  }
  // Annulation : rien n'est effacé du journal ; des écritures inverses sont ajoutées.
  function opAnnuler(db, id, motif, meta) {
    var t = T(db), op = t.ops.find(function (o) { return o.id === id; });
    if (!op || op.statut === 'annule') return { err: 'Déjà annulée' };
    if (!String(motif || '').trim()) return { err: 'Motif obligatoire' };
    var netP = t.petite.filter(function (m) { return m.opId === id; }).reduce(function (s, m) { return s + m.montant; }, 0);
    var netC = t.caisse.filter(function (m) { return m.opId === id; }).reduce(function (s, m) { return s + (m.credit || 0) - (m.debit || 0); }, 0);
    petiteMv(db, -netP, 'Annulation — ' + motif, op, meta); caisseMv(db, netC > 0 ? netC : 0, netC < 0 ? -netC : 0, 'Annulation — ' + motif, op, meta);
    db.charges = (db.charges || []).filter(function (c) { return c.trace !== id; });
    (db.commandes || []).forEach(function (c) { if (c.budgetPaiements) c.budgetPaiements = c.budgetPaiements.filter(function (p) { return p.trace !== id; }); });
    (op.achats || []).forEach(function (a) { if (a.invId && a.qte > 0) { var it = ((db.invAtelier || {}).items || []).find(function (i) { return i.id === a.invId; }); if (it) it.qty = Math.max(0, Math.round(((it.qty || 0) - a.qte) * 100) / 100); } });
    op.statut = 'annule'; op.annulMotif = String(motif).trim(); op.dateAnnul = meta.date; op.ecart = 0; return { op: op };
  }
  function enRetard(op, date, heure) { return op.statut === 'ouvert' && (op.retourPrevu < date || (op.retourPrevu === date && heure >= '17:00')); }
  // Commande supprimée : ses achats tracés restent des dépenses (en charges variables) ; si elle revient, ils y retournent.
  function reclasser(db) {
    if (!db || !db.trace) return;
    var voulu = {};
    T(db).ops.forEach(function (op) {
      if (op.statut === 'annule') return;
      (op.achats || []).forEach(function (a, i) {
        if (!a.cmdId) return;
        var present = (db.commandes || []).some(function (c) { return String(c.id) === String(a.cmdId) && (c.budgetPaiements || []).some(function (p) { return p.trace === op.id; }); });
        if (!present) voulu['orph_' + op.id + '_' + i] = { op: op, a: a };
      });
    });
    var L = db.charges || [], garde = L.filter(function (c) { return !c.orphCmd || voulu[c.id]; });
    garde.forEach(function (c) { delete voulu[c.id]; });
    var ajout = Object.keys(voulu).map(function (id) {
      var op = voulu[id].op, a = voulu[id].a;
      return { id: id, type: 'variable', cat: a.motif || 'Autre', desc: (a.lib || 'Achat') + ' — ex-commande #' + a.cmdId + (op.personne ? ' — ' + op.personne : ''), montant: a.montant, date: op.dateRetour || op.date, heure: op.heureRetour || op.heure, trace: op.id, horsCaisse: true, orphCmd: String(a.cmdId) };
    });
    if (ajout.length || garde.length !== L.length) db.charges = ajout.concat(garde);
  }
  // Commande supprimée et achats « jamais payés » : on les retire et l'argent revient dans la caisse
  function retirerAchats(db, cmdId, meta) {
    var retires = [];
    T(db).ops.slice().forEach(function (op) {
      if (op.statut === 'annule') return;
      var ici = function (a) { return String(a.cmdId) === String(cmdId); };
      var L = (op.achats || []).filter(ici); if (!L.length) return;
      retires.push(op.id);
      if (op.type === 'rapide') { opAnnuler(db, op.id, 'Commande #' + cmdId + ' supprimée', meta); return; }
      var total = L.reduce(function (s, a) { return s + a.montant; }, 0);
      L.forEach(function (a) { if (a.invId && a.qte > 0) { var it = ((db.invAtelier || {}).items || []).find(function (i) { return i.id === a.invId; }); if (it) it.qty = Math.max(0, Math.round(((it.qty || 0) - a.qte) * 100) / 100); } });
      rentrer(db, total, 'Achat annulé — commande #' + cmdId + ' supprimée', op, meta);
      op.monnaie = (op.monnaie || 0) + total;
      op.achats = op.achats.filter(function (a) { return !ici(a); });
    });
    return retires;
  }
  // Argent réellement sorti pour une opération (monnaie rendue déduite)
  function netOp(db, id) {
    var t = T(db);
    return t.caisse.filter(function (m) { return m.opId === id; }).reduce(function (s, m) { return s + (m.debit || 0) - (m.credit || 0); }, 0) -
      t.petite.filter(function (m) { return m.opId === id; }).reduce(function (s, m) { return s + m.montant; }, 0);
  }
  // TRC-CORE>>

  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FM = function (n) { return (typeof fmt === 'function' ? fmt(n) : Math.round(n) + ' Ar').replace(/[  ]/g, ' '); };
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  function meta() { var d = new Date(); return { date: d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()), heure: p2(d.getHours()) + ':' + p2(d.getMinutes()), uid: function (p) { return typeof uid === 'function' ? uid(p) : p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } }; }
  function ok(m) { if (typeof showToast === 'function') showToast(m, 4000); }
  function persister() { if (typeof save === 'function') save(); try { if (typeof updateSidebar === 'function') updateSidebar(); } catch (e) { } render(); majPoint(); }
  function ops() { return T(DB).ops; }
  function noms() {
    var s = {}; (DB.employes || []).concat(DB.renforts || []).forEach(function (x) { if (x.nom) s[x.nom] = 1; });
    ops().forEach(function (o) { if (o.personne) s[o.personne] = 1; if (o.remisPar) s[o.remisPar] = 1; });
    return Object.keys(s).sort();
  }
  var LS_MOI = 'mvg_trace_moi';
  function moi() { try { return localStorage.getItem(LS_MOI) || ''; } catch (e) { return ''; } }
  function setMoi(v) { try { if (v) localStorage.setItem(LS_MOI, v); } catch (e) { } }
  var TYPES = { avance: '💵 Argent confié', rapide: '⚡ Sortie rapide', alim: '🏦 Petite caisse' };
  var ST = { vue: 'encours', qui: '', type: '', q: '' };

  /* ── Fenêtres de saisie ── */
  function fermer() { var o = $('modal-trc'); if (o) o.remove(); }
  window.trcFermer = fermer;
  function fenetre(titre, corps, boutonLib, action) {
    fermer(); var o = document.createElement('div'); o.className = 'overlay open'; o.id = 'modal-trc';
    o.innerHTML = '<div class="modal" style="width:560px"><div class="modal-title">' + titre + '</div>' + corps + '<datalist id="trc-noms">' + noms().map(function (n) { return '<option value="' + E(n) + '">'; }).join('') + '</datalist><div class="modal-actions"><button class="btn-sm" onclick="trcFermer()">Annuler</button><button class="btn-sm gold" id="trc-ok">' + boutonLib + '</button></div></div>';
    document.body.appendChild(o); $('trc-ok').onclick = action;
  }
  function champ(lbl, html, full) { return '<div class="fg' + (full ? ' full' : '') + '"><label class="lbl">' + lbl + '</label>' + html + '</div>'; }
  function inpNom(id, val) { return '<input class="inp" id="' + id + '" list="trc-noms" value="' + E(val || '') + '" placeholder="Nom">'; }
  function optMotifs(sel) { return MOTIFS.map(function (m) { return '<option' + (m === sel ? ' selected' : '') + '>' + m + '</option>'; }).join(''); }
  function optCmd() { return '<option value="">— aucune —</option>' + (DB.commandes || []).filter(function (c) { return ['delivered', 'soldee', 'cancelled'].indexOf(c.statut) < 0; }).map(function (c) { return '<option value="' + E(c.id) + '">#' + E(c.id) + ' · ' + E(c.client || '') + '</option>'; }).join(''); }
  function optInv() { return '<option value="">— ne pas ajouter —</option>' + ((DB.invAtelier || {}).items || []).slice().sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), 'fr'); }).map(function (i) { return '<option value="' + E(i.id) + '">' + E(i.nom) + ' (' + (i.qty || 0) + ' ' + E(i.unite || '') + ')</option>'; }).join(''); }
  var v = function (id) { var e = $(id); return e ? String(e.value).trim() : ''; };
  var nb = function (id) { return parseFloat(String(v(id)).replace(/\s/g, '').replace(',', '.')) || 0; };
  function infoSource() { var s = soldePetite(DB); return '<div class="mvg-note">Petite caisse : <b>' + FM(s) + '</b>. Elle est utilisée en premier ; ce qui manque est pris dans la caisse principale.</div>'; }
  function fin(res, msg) { if (res.err) return ok('⚠ ' + res.err); fermer(); persister(); ok(msg); }

  window.trcRapide = function () {
    fenetre('⚡ Sortie rapide', infoSource() + '<div class="form-grid">' +
      champ('Montant (Ar) *', '<input class="inp" id="trc-montant" type="number" min="0" inputmode="numeric" style="font-size:20px;font-weight:700">', true) +
      '<div class="fg full"><label class="lbl">Motif</label><div id="trc-chips" style="display:flex;flex-wrap:wrap;gap:5px">' + MOTIFS.map(function (m, i) { return '<button type="button" class="btn-sm' + (i === 0 ? ' gold' : '') + '" onclick="trcChip(this)">' + m + '</button>'; }).join('') + '</div></div>' +
      champ('Précision (facultatif)', '<input class="inp" id="trc-lib" placeholder="Ex : 3 bobines de fil noir">', true) +
      champ('Qui a pris l\'argent ? *', inpNom('trc-personne')) + champ('Saisi / remis par', inpNom('trc-remis', moi())) +
      champ('Pour une commande ?', '<select class="inp" id="trc-cmd">' + optCmd() + '</select>', true) +
      champ('Ajouter à l\'inventaire', '<select class="inp" id="trc-inv">' + optInv() + '</select>') + champ('Quantité achetée', '<input class="inp" id="trc-qte" type="number" min="0" step="any">') +
      champ('Reçu', '<label style="font-size:12px"><input type="checkbox" id="trc-recu"> reçu fourni</label>') + champ('N° du reçu', '<input class="inp" id="trc-num">') + '</div>',
      'Enregistrer la sortie', function () {
        var chip = document.querySelector('#trc-chips .gold'); setMoi(v('trc-remis'));
        if (window.tisAvantAchat && v('trc-personne') && nb('trc-montant') > 0 && /tissu|jersey|coton|wax/i.test((chip ? chip.textContent : '') + ' ' + v('trc-lib')) && !window.tisAvantAchat(v('trc-cmd'), 'Sortie rapide d\'argent')) return;
        fin(opRapide(DB, { montant: nb('trc-montant'), motif: chip ? chip.textContent : 'Autre', lib: v('trc-lib'), personne: v('trc-personne'), remisPar: v('trc-remis'), cmdId: v('trc-cmd'), invId: v('trc-inv'), qte: nb('trc-qte'), recu: $('trc-recu').checked, num: v('trc-num') }, meta()), '💸 Sortie enregistrée');
      });
  };
  window.trcChip = function (b) { Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.remove('gold'); }); b.classList.add('gold'); };

  window.trcAvance = function () {
    var m = meta();
    fenetre('💵 Confier de l\'argent', infoSource() + '<div class="form-grid">' +
      champ('Montant remis (Ar) *', '<input class="inp" id="trc-montant" type="number" min="0" inputmode="numeric" style="font-size:20px;font-weight:700">', true) +
      champ('À qui ? *', inpNom('trc-personne')) + champ('Remis par', inpNom('trc-remis', moi())) +
      champ('Pour quoi faire ?', '<input class="inp" id="trc-motif" placeholder="Ex : courses fil et fermetures">', true) +
      champ('Retour attendu le', '<input class="inp" id="trc-retour" type="date" value="' + m.date + '">') + '</div>',
      'Remettre l\'argent', function () { setMoi(v('trc-remis')); if (window.tisAvantAchat && v('trc-personne') && nb('trc-montant') > 0 && /tissu|jersey|coton|wax/i.test(v('trc-motif')) && !window.tisAvantAchat('', 'Argent confié pour du tissu')) return; fin(opAvance(DB, { montant: nb('trc-montant'), personne: v('trc-personne'), remisPar: v('trc-remis'), motif: v('trc-motif'), retourPrevu: v('trc-retour') }, meta()), '💵 Argent confié — à justifier au retour'); });
  };

  var _nl = 0;
  function ligneAchat() {
    var i = ++_nl;
    return '<div class="trc-l" data-i="' + i + '"><input class="inp" id="a-lib' + i + '" placeholder="Article acheté"><input class="inp" id="a-mt' + i + '" type="number" min="0" placeholder="Montant" oninput="trcEcart()"><select class="inp" id="a-motif' + i + '">' + optMotifs('Mercerie') + '</select>' +
      '<select class="inp" id="a-cmd' + i + '" title="Commande concernée">' + optCmd().replace('— aucune —', 'Pas de commande') + '</select><select class="inp" id="a-inv' + i + '" title="Ajouter à l\'inventaire">' + optInv().replace('— ne pas ajouter —', 'Pas d\'inventaire') + '</select><input class="inp" id="a-qte' + i + '" type="number" min="0" step="any" placeholder="Qté">' +
      '<label style="font-size:11px"><input type="checkbox" id="a-recu' + i + '"> reçu</label><input class="inp" id="a-num' + i + '" placeholder="N° reçu"></div>';
  }
  function lireAchats() { return Array.prototype.map.call(document.querySelectorAll('#trc-lignes .trc-l'), function (d) { var i = d.getAttribute('data-i'); return { lib: v('a-lib' + i), montant: nb('a-mt' + i), motif: v('a-motif' + i), cmdId: v('a-cmd' + i), invId: v('a-inv' + i), qte: nb('a-qte' + i), recu: $('a-recu' + i).checked, num: v('a-num' + i) }; }); }
  window.trcLigne = function () { $('trc-lignes').insertAdjacentHTML('beforeend', ligneAchat()); };
  window.trcEcart = function () {
    var el = $('trc-ecart'); if (!el) return; var m = +el.getAttribute('data-montant'), e = ecartDe(m, lireAchats(), nb('trc-monnaie'));
    el.innerHTML = e === 0 ? '<b style="color:#56d364">✓ Le compte est juste</b>' : e > 0 ? '<b style="color:#f85149">Il manque ' + FM(e) + '</b>' : '<b style="color:#e3b341">La personne a avancé ' + FM(-e) + ' de sa poche</b>';
    $('trc-ec-m').style.display = e > 0 ? '' : 'none'; $('trc-ec-r').style.display = e < 0 ? '' : 'none';
  };
  window.trcRetour = function (id) {
    var op = ops().find(function (o) { return o.id === id; }); if (!op) return; _nl = 0;
    fenetre('↩ Retour de ' + E(op.personne) + ' — ' + FM(op.montant) + ' confiés', '<div id="trc-lignes">' + ligneAchat() + '</div><button type="button" class="btn-sm" onclick="trcLigne()">+ Ajouter un achat</button>' +
      '<div class="form-grid" style="margin-top:8px">' + champ('Monnaie rendue (Ar)', '<input class="inp" id="trc-monnaie" type="number" min="0" oninput="trcEcart()">') + champ('Monnaie reçue par', inpNom('trc-recupar', moi())) + '</div>' +
      '<div id="trc-ecart" data-montant="' + op.montant + '" style="margin:8px 0;font-size:14px"></div>' +
      '<div id="trc-ec-m" style="display:none"><label class="lbl">Motif de l\'écart *</label><input class="inp" id="trc-motifecart" placeholder="Ex : transport sans reçu, argent perdu…"></div>' +
      '<div id="trc-ec-r" style="display:none"><label style="font-size:12px"><input type="checkbox" id="trc-remb" checked> Rembourser la personne maintenant</label></div>',
      'Clôturer', function () { setMoi(v('trc-recupar')); fin(opRetour(DB, id, { achats: lireAchats(), monnaie: nb('trc-monnaie'), recuPar: v('trc-recupar'), motifEcart: v('trc-motifecart'), rembourser: $('trc-remb').checked }, meta()), '✅ Retour enregistré'); });
    trcEcart();
  };
  window.trcAlim = function (sens) {
    fenetre(sens > 0 ? '🏦 Alimenter la petite caisse' : '↩ Remettre dans la caisse principale', '<div class="mvg-note">Petite caisse actuelle : <b>' + FM(soldePetite(DB)) + '</b>.</div><div class="form-grid">' + champ('Montant (Ar) *', '<input class="inp" id="trc-montant" type="number" min="0" style="font-size:20px;font-weight:700">', true) + champ('Fait par', inpNom('trc-personne', moi()), true) + '</div>',
      'Valider', function () { var m = Math.abs(nb('trc-montant')); setMoi(v('trc-personne')); fin(opAlim(DB, { montant: sens > 0 ? m : -m, personne: v('trc-personne') }, meta()), '🏦 Petite caisse mise à jour'); });
  };
  window.trcRegulariser = function (id) {
    var op = ops().find(function (o) { return o.id === id; }); if (!op) return;
    if (!confirm(op.ecart > 0 ? op.personne + ' rend maintenant ' + FM(op.ecart) + ' ?' : 'Rembourser maintenant ' + FM(-op.ecart) + ' à ' + op.personne + ' ?')) return;
    fin(opRegulariser(DB, id, meta()), 'Écart régularisé ✓');
  };
  window.trcAnnuler = function (id) {
    var m = prompt('Annuler cette opération ?\nElle reste visible dans le journal et les montants sont inversés.\n\nMotif de l\'annulation :', ''); if (m === null) return;
    fin(opAnnuler(DB, id, m, meta()), 'Opération annulée');
  };

  /* ── Page ── */
  function css() {
    if ($('trc-css')) return; var s = document.createElement('style'); s.id = 'trc-css';
    s.textContent = '.trc-bar{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0;align-items:center}.trc-card{background:var(--s2);border:1px solid var(--br);border-radius:var(--r8);padding:10px 12px;margin:8px 0;font-size:12px}.trc-top{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.trc-mt{font-family:var(--mono);font-size:16px;font-weight:700}.trc-sub{color:var(--tx3);font-size:11px;margin-top:2px}' +
      '.trc-l{display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:5px;border:1px solid var(--br);border-radius:var(--r8);padding:7px;margin-bottom:6px;align-items:center}.trc-l .inp{padding:4px 6px;font-size:12px;min-width:0}@media(max-width:560px){.trc-l{grid-template-columns:1fr 1fr}}' +
      '#trc-fab{position:fixed;right:18px;bottom:78px;z-index:150;width:52px;height:52px;border-radius:50%;border:none;background:var(--gd);color:#111;font-size:23px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.45)}@media print{#trc-fab{display:none}}';
    document.head.appendChild(s);
  }
  function carte(op) {
    var m = meta(), retard = enRetard(op, m.date, m.heure);
    var etat = op.statut === 'annule' ? '<span style="color:var(--tx3)">✖ Annulée : ' + E(op.annulMotif) + '</span>' : op.statut === 'ouvert' ? '<span style="color:' + (retard ? '#f85149' : '#e3b341') + '">' + (retard ? '⏰ En retard' : '⏳ À justifier') + ' (retour prévu ' + E(op.retourPrevu) + ')</span>' : op.ecart > 0 ? '<span style="color:#f85149">⚠ Manque ' + FM(op.ecart) + ' : ' + E(op.motifEcart) + '</span>' : op.ecart < 0 ? '<span style="color:#e3b341">À rembourser : ' + FM(-op.ecart) + '</span>' : '<span style="color:#56d364">✓ Réglé</span>';
    var src = op.type === 'alim' ? '' : 'petite caisse ' + FM(op.partPetite || 0) + ' · caisse principale ' + FM(op.partCaisse || 0);
    var achats = (op.achats || []).map(function (a) { return '<div>• ' + E(a.lib) + ' : <b>' + FM(a.montant) + '</b>' + (a.cmdId ? ' · commande #' + E(a.cmdId) : '') + (a.invNom ? ' · +' + a.qte + ' ' + E(a.invNom) : '') + (a.recu ? ' · reçu ' + E(a.num) : ' · sans reçu') + '</div>'; }).join('');
    return '<div class="trc-card"' + (op.statut === 'annule' ? ' style="opacity:.55"' : '') + '><div class="trc-top"><div><b>' + TYPES[op.type] + '</b> — ' + E(op.personne || '—') + (op.motif && op.type === 'avance' ? ' · ' + E(op.motif) : '') + '</div><div class="trc-mt">' + FM(op.montant) + '</div></div>' +
      '<div class="trc-sub">' + E(op.date) + ' à ' + E(op.heure) + (op.remisPar ? ' · remis par ' + E(op.remisPar) : '') + (src ? ' · ' + src : '') + '</div>' + (achats ? '<div style="margin-top:5px">' + achats + '</div>' : '') +
      (op.dateRetour ? '<div class="trc-sub">Retour le ' + E(op.dateRetour) + ' à ' + E(op.heureRetour) + ' · monnaie rendue ' + FM(op.monnaie || 0) + (op.recuPar ? ' (reçue par ' + E(op.recuPar) + ')' : '') + '</div>' : '') +
      '<div class="trc-bar" style="margin:6px 0 0">' + etat + '<span style="flex:1"></span>' + (op.statut === 'ouvert' ? '<button class="btn-sm gold" onclick="trcRetour(\'' + E(op.id) + '\')">↩ Retour / justifier</button>' : '') + (op.statut === 'clos' && op.ecart ? '<button class="btn-sm" onclick="trcRegulariser(\'' + E(op.id) + '\')">Régulariser</button>' : '') + (op.statut !== 'annule' ? '<button class="btn-sm danger" onclick="trcAnnuler(\'' + E(op.id) + '\')">Annuler</button>' : '') + '</div></div>';
  }
  function filtres(o) {
    var q = ST.q.toLowerCase();
    if (ST.qui && o.personne !== ST.qui) return false; if (ST.type && o.type !== ST.type) return false;
    return !q || (o.personne + ' ' + o.motif + ' ' + o.date + ' ' + (o.achats || []).map(function (a) { return a.lib + ' ' + a.motif; }).join(' ')).toLowerCase().indexOf(q) >= 0;
  }
  function render() {
    var root = $('trc-root'); if (!root) return;
    var L = ops().slice().reverse(), ouverts = L.filter(function (o) { return o.statut === 'ouvert'; }), ecarts = L.filter(function (o) { return o.statut === 'clos' && o.ecart; }), s = soldePetite(DB), m = meta();
    var dehors = ouverts.reduce(function (t, o) { return t + o.montant; }, 0), duJour = L.filter(function (o) { return o.date === m.date && o.statut !== 'annule' && o.type !== 'alim'; }).reduce(function (t, o) { return t + netOp(DB, o.id); }, 0);
    var kpi = function (c, l, val, sub) { return '<div class="kpi ' + c + '" style="cursor:default"><div class="kpi-label">' + l + '</div><div class="kpi-val ' + c + '">' + val + '</div><div class="kpi-sub">' + sub + '</div></div>'; };
    var h = '<div class="kpi-grid">' + kpi('gr', '🏦 Petite caisse', FM(s), 'disponible') + kpi('am', 'Argent dehors', FM(dehors), ouverts.length + ' avance(s) à justifier') + kpi('rd', 'Écarts non réglés', ecarts.length, 'à régulariser') + kpi('bl', 'Sorti aujourd\'hui', FM(duJour), 'monnaie rendue déduite') + '</div>' +
      '<div class="trc-bar"><button class="btn-sm gold" onclick="trcRapide()">⚡ Sortie rapide</button><button class="btn-sm gold" onclick="trcAvance()">💵 Confier de l\'argent</button><button class="btn-sm" onclick="trcAlim(1)">🏦 Alimenter la petite caisse</button><button class="btn-sm" onclick="trcAlim(-1)">↩ Remettre en caisse</button></div>' +
      '<div class="trc-bar">' + [['encours', '⏳ En cours (' + (ouverts.length + ecarts.length) + ')'], ['journal', '📒 Journal'], ['personnes', '👤 Par personne'], ['petite', '🏦 Petite caisse']].map(function (t) { return '<button class="btn-sm' + (ST.vue === t[0] ? ' gold' : '') + '" onclick="trcVue(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>';
    if (ST.vue === 'encours') h += (ouverts.concat(ecarts)).map(carte).join('') || '<div class="trc-card" style="text-align:center;color:var(--tx3)">✓ Rien en attente : tout est justifié.</div>';
    else if (ST.vue === 'journal') {
      h += '<div class="trc-bar"><input class="inp" id="trc-q" placeholder="🔎 Chercher" value="' + E(ST.q) + '" oninput="trcFiltre(\'q\',this.value)" style="flex:1;min-width:140px"><select class="inp" onchange="trcFiltre(\'qui\',this.value)" style="width:auto"><option value="">Toutes les personnes</option>' + noms().map(function (n) { return '<option' + (ST.qui === n ? ' selected' : '') + '>' + E(n) + '</option>'; }).join('') + '</select><select class="inp" onchange="trcFiltre(\'type\',this.value)" style="width:auto"><option value="">Tous les types</option>' + Object.keys(TYPES).map(function (k) { return '<option value="' + k + '"' + (ST.type === k ? ' selected' : '') + '>' + TYPES[k] + '</option>'; }).join('') + '</select><button class="btn-sm" onclick="trcCsv()">⬇ Excel (CSV)</button></div><div id="trc-liste">' + (L.filter(filtres).map(carte).join('') || '<div class="trc-card" style="color:var(--tx3)">Aucune opération.</div>') + '</div>';
    } else if (ST.vue === 'personnes') {
      var par = {}; L.filter(function (o) { return o.type !== 'alim' && o.statut !== 'annule'; }).forEach(function (o) { var x = par[o.personne] || (par[o.personne] = { n: 0, total: 0, dehors: 0, manque: 0, du: 0 }); x.n++; x.total += o.montant; if (o.statut === 'ouvert') x.dehors += o.montant; if (o.ecart > 0) x.manque += o.ecart; if (o.ecart < 0) x.du -= o.ecart; });
      h += Object.keys(par).sort().map(function (n) { var x = par[n]; return '<div class="trc-card"><div class="trc-top"><b>👤 ' + E(n) + '</b><button class="btn-sm" onclick="trcPersonne(this)" data-n="' + E(n) + '">Voir ses opérations</button></div><div class="trc-sub">' + x.n + ' opération(s) · ' + FM(x.total) + ' au total</div><div style="margin-top:4px">' + (x.dehors ? '<span style="color:#e3b341">À justifier : ' + FM(x.dehors) + '</span> ' : '') + (x.manque ? '<span style="color:#f85149">· Manque : ' + FM(x.manque) + '</span> ' : '') + (x.du ? '· On lui doit : ' + FM(x.du) : '') + (!x.dehors && !x.manque && !x.du ? '<span style="color:#56d364">✓ Rien en attente</span>' : '') + '</div></div>'; }).join('') || '<div class="trc-card" style="color:var(--tx3)">Aucune opération.</div>';
    } else {
      var solde = 0, rows = T(DB).petite.map(function (x) { solde += x.montant; return { x: x, s: solde }; }).reverse();
      h += rows.length ? '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Libellé</th><th style="text-align:right">Montant</th><th style="text-align:right">Solde</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + E(r.x.date) + ' ' + E(r.x.heure) + '</td><td>' + E(r.x.lib) + '</td><td style="text-align:right;color:' + (r.x.montant < 0 ? '#f85149' : '#56d364') + '">' + (r.x.montant > 0 ? '+' : '−') + FM(Math.abs(r.x.montant)) + '</td><td style="text-align:right">' + FM(r.s) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="trc-card" style="color:var(--tx3)">La petite caisse n\'a pas encore été alimentée. Sans elle, les sorties sont prises dans la caisse principale.</div>';
    }
    root.innerHTML = h;
  }
  window.trcVue = function (x) { ST.vue = x; render(); };
  window.trcFiltre = function (k, val) { ST[k] = val; if (k === 'q') { var l = $('trc-liste'); if (l) l.innerHTML = ops().slice().reverse().filter(filtres).map(carte).join('') || '<div class="trc-card">Aucune opération.</div>'; } else render(); };
  window.trcPersonne = function (b) { ST.qui = b.getAttribute('data-n'); ST.type = ''; ST.q = ''; ST.vue = 'journal'; render(); };
  window.trcCsv = function () {
    var rows = [['Date', 'Heure', 'Type', 'Personne', 'Remis par', 'Motif', 'Montant', 'Achats', 'Monnaie rendue', 'Reçue par', 'Écart', 'État']];
    ops().filter(filtres).forEach(function (o) { rows.push([o.date, o.heure, TYPES[o.type], o.personne, o.remisPar, o.motif, o.montant, (o.achats || []).map(function (a) { return a.lib + ' ' + a.montant; }).join(' | '), o.monnaie || 0, o.recuPar || '', o.ecart || 0, o.statut]); });
    var q = function (x) { x = x == null ? '' : x; if (typeof x === 'string' && typeof csvSafe === 'function') x = csvSafe(x); return '"' + String(x).replace(/"/g, '""') + '"'; };
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(function (r) { return r.map(q).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'tracabilite_argent_' + meta().date + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ── Branchements ── */
  function attention() { var m = meta(); return ops().filter(function (o) { return enRetard(o, m.date, m.heure) || (o.statut === 'clos' && o.ecart); }); }
  function majPoint() { try { var d = $('dot-trace'); if (d) d.style.display = attention().length ? 'block' : 'none'; } catch (e) { } }
  window.renderTrace = function () { render(); };
  window.trcRetirerAchats = function (db, cmdId) { return retirerAchats(db, cmdId, meta()); };
  (function () {
    css();
    var ref = document.querySelector('.sb-btn[onclick*="\'caisse\'"]'); if (ref) { var b = document.createElement('button'); b.className = 'sb-btn'; b.setAttribute('onclick', "nav('trace',this)"); b.innerHTML = '<span class="ic">📒</span>Traçabilité argent<span class="sb-dot" id="dot-trace" style="display:none"></span>'; ref.parentNode.insertBefore(b, ref.nextSibling); }
    if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES.trace = 'Traçabilité de l\'argent';
    if (typeof RENDERS !== 'undefined') RENDERS.trace = window.renderTrace;
    var p = document.createElement('div'); p.className = 'page'; p.id = 'page-trace'; p.innerHTML = '<div class="sh"><span class="sh-title">📒 Traçabilité de l\'argent</span></div><div id="trc-root"></div>';
    var host = $('page-caisse') ? $('page-caisse').parentNode : document.body; host.appendChild(p);
    var f = document.createElement('button'); f.id = 'trc-fab'; f.title = 'Sortie rapide d\'argent'; f.textContent = '💸'; f.onclick = function () { window.trcRapide(); }; document.body.appendChild(f);
  })();
  var _ra = window.renderAccueil;
  if (typeof _ra === 'function') {
    window.renderAccueil = function () {
      _ra.apply(this, arguments); majPoint();
      try { var a = attention(), box = $('alerts-container'); if (a.length && box) box.insertAdjacentHTML('beforeend', '<div class="alert danger clickable" onclick="goto_(\'trace\')"><span style="font-size:14px;flex-shrink:0;margin-top:1px">📒</span><div><strong>' + a.length + ' sortie(s) d\'argent à régulariser</strong>' + a.slice(0, 4).map(function (o) { return E(o.personne) + ' (' + FM(o.statut === 'ouvert' ? o.montant : Math.abs(o.ecart)) + ')'; }).join(', ') + '</div></div>'); } catch (e) { }
    };
    if (typeof RENDERS !== 'undefined') RENDERS.accueil = window.renderAccueil;
  }
  var _save = window.save;
  if (typeof _save === 'function') window.save = function () { try { reclasser(DB); } catch (e) { console.error('traçabilité', e); } return _save.apply(this, arguments); };
  try { reclasser(DB); } catch (e) { }
  majPoint(); setInterval(majPoint, 5 * 60 * 1000);
})();
