/* MVG — Imprévus de production : matière en plus, erreur, transport, panne…
   Chaque imprévu s'ajoute au coût réel de la commande (marge juste), sort de la caisse (ou de l'argent confié, ou plus tard),
   peut être refacturé au client (à sa demande) ou rester à la charge de l'atelier (sa faute / imprévu).
   Sans commande : charge variable « Imprévu ». Les surplus de matière qui reviennent proposent de corriger Prix & Marges. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof getBudgetTotaux !== 'function') return;
  var E = _rlEsc;
  function $(id) { return document.getElementById(id); }
  function cmd(id) { return DB.commandes.find(function (c) { return c.id === id; }); }
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var NB = function (n) { return String(r2(n)).replace('.', ','); };

  var TYPES = {
    matiere: ['🧵', 'Matière en plus', 'atelier'],
    coupe: ['✂️', 'Erreur de coupe / tissu gâché', 'atelier'],
    impression: ['🖨', 'Impression ratée', 'atelier'],
    retouche: ['🔁', 'Retouche / reprise', 'atelier'],
    modif: ['✏️', 'Modification demandée par le client', 'client'],
    transport: ['🚚', 'Transport / livraison', 'atelier'],
    prix: ['🛒', 'Hausse de prix fournisseur', 'atelier'],
    rupture: ['🔄', 'Rupture → matière de remplacement', 'atelier'],
    panne: ['🔧', 'Panne machine / réparation', 'atelier'],
    delestage: ['⚡', 'Délestage / carburant groupe', 'atelier'],
    heures: ['⏰', 'Heures sup / renfort urgent', 'atelier'],
    emballage: ['📦', 'Emballage en plus', 'atelier'],
    frais: ['📱', 'Frais Mobile Money / transfert', 'atelier'],
    geste: ['🎁', 'Geste commercial (remise au client)', 'atelier'],
    autre: ['❓', 'Autre', 'atelier']
  };
  var QUI = { atelier: 'Atelier — pas refacturé (notre faute ou imprévu)', client: 'Client — refacturé (à sa demande)', partage: 'Partagé — le client paie une partie' };
  var PAIE = { caisse: 'Payé maintenant avec la caisse', confie: 'Déjà payé avec de l\'argent confié (Traçabilité) / petite caisse', plustard: 'À payer plus tard' };
  function lib(x) { var t = TYPES[x.type] || TYPES.autre; return t[0] + ' ' + (x.desc || t[1]); }

  // ── Données ──
  function payeDe(c, x) { return (c.budgetPaiements || []).some(function (p) { return p.imprevuId === x.id; }); }
  function totaux(c) {
    c.coutImprevus = (c.imprevus || []).reduce(function (s, x) { return s + (x.type === 'geste' ? 0 : x.montant || 0); }, 0);
    c.supplementImprevus = (c.imprevus || []).reduce(function (s, x) { return s + (x.type === 'geste' ? -(x.montant || 0) : x.partClient || 0); }, 0);
  }
  function payer(c, x, mode) {
    if (x.type === 'geste' || !(x.montant > 0) || payeDe(c, x)) return;
    (c.budgetPaiements = c.budgetPaiements || []).push({ article: '⚠ Imprévu — ' + (x.desc || TYPES[x.type][1]), montant: x.montant, date: today(), heure: _hmNow(), imprevuId: x.id, horsCaisse: mode === 'confie' || undefined });
  }
  function ajouter(cmdId, x) {
    x.id = uid('imp'); x.date = x.date || today(); x.heure = _hmNow();
    if (!cmdId) {
      if (!DB.charges) DB.charges = [];
      DB.charges.unshift({ id: uid('ch'), type: 'variable', cat: 'Imprévu', desc: '⚠ ' + (x.desc || TYPES[x.type][1]), montant: x.montant, date: x.date, heure: x.heure, horsCaisse: x.paie === 'confie' || undefined, imprevu: { id: x.id, type: x.type, resp: x.resp || '' } });
      return x;
    }
    var c = cmd(cmdId); if (!c) return null;
    (c.imprevus = c.imprevus || []).push(x);
    var avant = c.supplementImprevus || 0; totaux(c);
    c.montant = Math.max(0, (c.montant || 0) + (c.supplementImprevus - avant));
    if (x.paie !== 'plustard') payer(c, x, x.paie);
    if (x.appris) apprendre([x]);
    if (typeof _autoSoldee === 'function') _autoSoldee();
    return x;
  }
  function retirer(cmdId, id) {
    if (!cmdId) { DB.charges = (DB.charges || []).filter(function (ch) { return !(ch.imprevu && ch.imprevu.id === id); }); return; }
    var c = cmd(cmdId); if (!c) return;
    var avant = c.supplementImprevus || 0;
    c.imprevus = (c.imprevus || []).filter(function (x) { return x.id !== id; });
    c.budgetPaiements = (c.budgetPaiements || []).filter(function (p) { return p.imprevuId !== id; });
    totaux(c); c.montant = Math.max(0, (c.montant || 0) + (c.supplementImprevus - avant));
    if (typeof _autoSoldee === 'function') _autoSoldee();
  }
  // Matière en plus pour le plan d'achat
  window.impMatieres = function (c) {
    return (c.imprevus || []).filter(function (x) { return x.type === 'matiere' && x.article && x.qtyPiece > 0; })
      .map(function (x) { return { article: x.article, q: r2(x.qtyPiece * (x.pieces || 1)), montant: x.montant || 0, paye: payeDe(c, x) }; });
  };

  // ── Apprentissage : surplus de matière qui revient → corriger Prix & Marges ──
  function suggestions() {
    var g = {};
    DB.commandes.forEach(function (c) {
      (c.imprevus || []).forEach(function (x) {
        if (x.type !== 'matiere' || !x.prixId || !x.article || !(x.qtyPiece > 0) || x.appris) return;
        var k = x.prixId + '|' + cleArticle(x.article); (g[k] = g[k] || []).push(x);
      });
    });
    return Object.keys(g).filter(function (k) { return g[k].length >= 2; }).map(function (k) {
      var L = g[k], p = (DB.prix || []).find(function (q) { return q.id === L[0].prixId; }); if (!p) return null;
      var m = (p.matieres || []).find(function (q) { return cleArticle(q.article) === cleArticle(L[0].article); });
      return { k: k, L: L, p: p, m: m, plus: r2(L.reduce(function (s, x) { return s + x.qtyPiece; }, 0) / L.length) };
    }).filter(Boolean);
  }
  function apprendre(L) {
    var x = L[0], p = (DB.prix || []).find(function (q) { return q.id === x.prixId; }); if (!p || !x.article) return false;
    var plus = r2(L.reduce(function (s, y) { return s + y.qtyPiece; }, 0) / L.length);
    var m = (p.matieres || []).find(function (q) { return cleArticle(q.article) === cleArticle(x.article); });
    if (m) m.qty = r2((m.qty || 0) + plus);
    else (p.matieres = p.matieres || []).push({ article: x.article, pu: x.pu || 0, qty: plus });
    L.forEach(function (y) { y.appris = true; });
    return true;
  }
  window.impAppliquer = function (k) {
    var s = suggestions().find(function (z) { return z.k === k; }); if (!s) return;
    if (!confirm('Prix & Marges — « ' + s.p.nom + ' » : ' + s.L[0].article + ' passe de ' + NB(s.m ? s.m.qty : 0) + ' à ' + NB((s.m ? s.m.qty : 0) + s.plus) + ' par pièce.\nLes prochaines commandes et le Plan d\'achat en tiendront compte. Continuer ?')) return;
    apprendre(s.L); save(); showToast('✓ Prix & Marges corrigé', 3000);
  };

  // ── Fenêtre « ⚠ Imprévu » ──
  function fermer() { var o = $('modal-imprevu'); if (o) o.remove(); }
  function matieresDe(c) {
    var L = [];
    (c && c.lignes || []).forEach(function (l) {
      var p = l.prixId && (DB.prix || []).find(function (q) { return q.id === l.prixId; }); if (!p) return;
      (p.matieres || []).forEach(function (m) { L.push({ prixId: p.id, prod: p.nom, article: m.article || 'Divers', pu: m.pu || 0, qty: m.qty || 0, pieces: l.qty || 1 }); });
    });
    return L;
  }
  function ouvrir(cmdId, type0) {
    fermer();
    var actives = DB.commandes.filter(function (c) { return c.statut !== 'cancelled' && c.statut !== 'soldee'; });
    if (cmdId && !actives.some(function (c) { return c.id === cmdId; })) { var c0 = cmd(cmdId); if (c0) actives.unshift(c0); }
    var o = document.createElement('div'); o.className = 'overlay open'; o.id = 'modal-imprevu'; o.style.zIndex = '1250';
    var rad = function (n, v, t, ch) { return '<label style="display:block;padding:4px 0;font-size:13px"><input type="radio" name="' + n + '" value="' + v + '"' + (ch ? ' checked' : '') + '> ' + t + '</label>'; };
    var emps = (DB.employes || []).map(function (e) { return '<option value="' + E(e.nom) + '">'; }).join('') + (DB.fournisseurs || []).map(function (f) { return '<option value="' + E(f.nom) + '">'; }).join('');
    o.innerHTML = '<div class="modal" style="width:520px">' +
      '<div class="modal-title">⚠ Imprévu</div>' +
      '<div class="form-grid">' +
      '<div class="fg full"><label class="lbl">Commande concernée</label><select class="inp" id="imp-cmd"><option value="">— Général (pas de commande précise) —</option>' +
      actives.map(function (c) { return '<option value="' + E(c.id) + '"' + (c.id === cmdId ? ' selected' : '') + '>#' + E(c.id) + ' ' + E(c.client || '') + ' — ' + E((c.articles || '').slice(0, 40)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="fg full"><label class="lbl">Type *</label><select class="inp" id="imp-type">' + Object.keys(TYPES).map(function (k) { return '<option value="' + k + '">' + TYPES[k][0] + ' ' + TYPES[k][1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="fg full" id="imp-mat-box"><label class="lbl">Quelle matière ?</label><select class="inp" id="imp-mat"></select>' +
      '<div style="display:flex;gap:8px;margin-top:6px;align-items:center;flex-wrap:wrap;font-size:12px"><span>En plus par pièce</span><input class="inp" type="number" id="imp-qp" min="0" step="0.05" inputmode="decimal" style="width:90px" placeholder="0,20"><span id="imp-u"></span><span>×</span><input class="inp" type="number" id="imp-pcs" min="1" step="1" style="width:80px"><span>pièce(s)</span></div>' +
      '<label style="display:block;font-size:11.5px;margin-top:6px"><input type="checkbox" id="imp-appris"> Ce sera nécessaire à chaque fois : corriger Prix &amp; Marges maintenant</label></div>' +
      '<div class="fg full"><label class="lbl">Précision (facultatif)</label><input class="inp" id="imp-desc" placeholder="Ex. taxi en plus, aiguilles cassées…"></div>' +
      '<div class="fg"><label class="lbl" id="imp-mt-lbl">Montant (Ar) *</label><input class="inp" type="number" id="imp-mt" min="0" inputmode="numeric"></div>' +
      '<div class="fg"><label class="lbl">Responsable (facultatif)</label><input class="inp" id="imp-resp" list="imp-emps" placeholder="Employé, fournisseur…"><datalist id="imp-emps">' + emps + '</datalist></div>' +
      '</div>' +
      '<div id="imp-qui-box"><label class="lbl" style="margin-top:6px">Qui paie ?</label>' + rad('imp-qui', 'atelier', QUI.atelier, true) + rad('imp-qui', 'client', QUI.client) + rad('imp-qui', 'partage', QUI.partage) +
      '<div id="imp-part-box" style="display:none"><label class="lbl">Part refacturée au client (Ar)</label><input class="inp" type="number" id="imp-part" min="0"></div></div>' +
      '<div id="imp-paie-box"><label class="lbl" style="margin-top:6px">Paiement</label>' + rad('imp-paie', 'caisse', PAIE.caisse, true) + rad('imp-paie', 'confie', PAIE.confie) + '<span id="imp-pt">' + rad('imp-paie', 'plustard', PAIE.plustard) + '</span></div>' +
      '<div id="imp-apercu" style="margin:10px 0;font-size:12.5px"></div>' +
      '<div class="modal-actions"><button class="btn-sm" id="imp-non">Fermer</button><button class="btn-sm gold" id="imp-oui" style="margin-left:auto">Enregistrer l\'imprévu</button></div></div>';
    document.body.appendChild(o);
    var mtManuel = false, quiManuel = false;
    function sel(n) { var x = o.querySelector('input[name="' + n + '"]:checked'); return x ? x.value : ''; }
    function remplirMat() {
      var c = cmd($('imp-cmd').value), L = matieresDe(c), s = $('imp-mat');
      s.innerHTML = L.map(function (m, i) { return '<option value="' + i + '">' + E(m.article) + (L.length > 1 ? ' — ' + E(m.prod) : '') + ' (' + NB(m.qty) + ' prévu par pièce)</option>'; }).join('') + '<option value="autre">Autre matière (écrire dans Précision)</option>';
      s._L = L; var m = L[0]; $('imp-pcs').value = m ? m.pieces : 1;
    }
    function lire() {
      var c = cmd($('imp-cmd').value), type = $('imp-type').value, x = { type: type, desc: $('imp-desc').value.trim(), resp: $('imp-resp').value.trim() };
      x.montant = Math.round(parseFloat($('imp-mt').value) || 0);
      if (type === 'matiere') {
        var s = $('imp-mat'), m = s.value === 'autre' ? null : (s._L || [])[+s.value];
        x.qtyPiece = parseFloat(String($('imp-qp').value).replace(',', '.')) || 0; x.pieces = parseInt($('imp-pcs').value, 10) || 1;
        if (m) { x.article = m.article; x.prixId = m.prixId; x.pu = m.pu; x.appris = $('imp-appris').checked; }
        else if (x.desc) x.article = x.desc;
        if (!x.desc && m) x.desc = NB(x.qtyPiece * x.pieces) + ' ' + ((window.planUnite && window.planUnite(m.article)) || '') + ' de ' + m.article + ' en plus';
      }
      x.qui = c && type !== 'geste' ? sel('imp-qui') : 'atelier';
      x.partClient = x.qui === 'client' ? x.montant : x.qui === 'partage' ? Math.min(x.montant, Math.round(parseFloat($('imp-part').value) || 0)) : 0;
      x.paie = type === 'geste' ? 'aucun' : sel('imp-paie') || 'caisse';
      if (!c && x.paie === 'plustard') x.paie = 'caisse';
      if (!(x.montant > 0)) return { err: type === 'geste' ? 'Indiquez le montant de la remise.' : 'Indiquez le montant (même estimé).' };
      return { c: c, x: x };
    }
    function maj(e) {
      var id = e && e.target && e.target.id;
      if (id === 'imp-mt') mtManuel = true;
      if (e && e.target && e.target.name === 'imp-qui') quiManuel = true;
      if (id === 'imp-cmd') remplirMat();
      var c = cmd($('imp-cmd').value), type = $('imp-type').value;
      if (!quiManuel && (id === 'imp-type' || !e)) { var q = o.querySelector('input[name="imp-qui"][value="' + TYPES[type][2] + '"]'); if (q) q.checked = true; }
      $('imp-mat-box').style.display = type === 'matiere' && c ? '' : 'none';
      $('imp-qui-box').style.display = c && type !== 'geste' ? '' : 'none';
      $('imp-paie-box').style.display = type === 'geste' ? 'none' : '';
      $('imp-pt').style.display = c ? '' : 'none';
      $('imp-part-box').style.display = sel('imp-qui') === 'partage' ? '' : 'none';
      $('imp-mt-lbl').textContent = type === 'geste' ? 'Remise accordée au client (Ar) *' : 'Montant (Ar) *';
      if (type === 'matiere' && c) {
        var s = $('imp-mat'), m = s.value === 'autre' ? null : (s._L || [])[+s.value];
        $('imp-u').textContent = m && window.planUnite ? window.planUnite(m.article) : '';
        var qp = parseFloat(String($('imp-qp').value).replace(',', '.')) || 0, pcs = parseInt($('imp-pcs').value, 10) || 1;
        if (m && !mtManuel && qp > 0) $('imp-mt').value = Math.round(qp * pcs * m.pu);
      }
      var r = lire(), ap = $('imp-apercu');
      if (r.err) { ap.innerHTML = '<span style="color:var(--tx3)">' + E(r.err) + '</span>'; return; }
      var x = r.x, t = [];
      if (x.type === 'geste') t.push('Le client paiera <b>' + fmt(x.montant) + '</b> de moins. Rien ne sort de la caisse.');
      else {
        t.push('Coût réel ' + (c ? 'de la commande' : '(charge variable « Imprévu »)') + ' : <b style="color:var(--rd2)">+' + fmt(x.montant) + '</b>');
        if (x.partClient) t.push('Refacturé au client : <b style="color:var(--gr3)">+' + fmt(x.partClient) + '</b> sur son montant à payer');
        t.push(x.paie === 'plustard' ? 'Rien ne sort de la caisse pour l\'instant (bouton « Payer » plus tard).' : x.paie === 'confie' ? 'Justifie de l\'argent déjà confié (pas de nouvelle sortie de caisse).' : 'Sortie de caisse : <b>' + fmt(x.montant) + '</b>');
      }
      ap.innerHTML = t.join('<br>');
    }
    o.addEventListener('input', maj); o.addEventListener('change', maj);
    o.addEventListener('click', function (e) { if (e.target === o) fermer(); });
    $('imp-non').onclick = fermer;
    $('imp-oui').onclick = function () {
      var r = lire();
      if (r.err) { $('imp-apercu').innerHTML = '<span style="color:var(--rd2)">⚠ ' + E(r.err) + '</span>'; return; }
      ajouter(r.c ? r.c.id : '', r.x); save(); fermer();
      rendreBloc(); showToast('⚠ Imprévu enregistré : ' + fmt(r.x.montant), 3500);
    };
    remplirMat(); if (type0 && TYPES[type0]) $('imp-type').value = type0; maj();
  }
  window.impOuvrir = ouvrir;

  // ── Encadré dans la fiche commande ──
  function bloc() {
    var el = $('imp-cmd-bloc');
    if (!el) {
      var ref = $('bd-cmd-bloc') || document.querySelector('#modal-commande .ligne-cmd-total'); if (!ref) return null;
      el = document.createElement('div'); el.id = 'imp-cmd-bloc';
      el.style.cssText = 'margin-top:8px;padding:8px 12px;background:var(--s3);border:1px solid var(--br);border-radius:var(--r8);font-size:12px';
      ref.parentNode.insertBefore(el, ref.nextSibling);
    } else { var b = $('bd-cmd-bloc'); if (b && el.previousSibling !== b) b.parentNode.insertBefore(el, b.nextSibling); }
    return el;
  }
  function rendreBloc() {
    var mc = $('modal-commande'); if (!mc || !mc.classList.contains('open')) return;
    var el = bloc(); if (!el) return;
    var id = ($('cmd-edit-id') || {}).value || '', c = id && cmd(id);
    if (!c) { el.innerHTML = '<span style="color:var(--tx3)">⚠ Imprévus : enregistrez d\'abord la commande.</span>'; return; }
    var L = c.imprevus || [], prevu = c.coutTotal || getBudgetTotaux(c).totalPrevu || 0, cout = c.coutImprevus || 0;
    var h = '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="color:var(--tx)">⚠ Imprévus</b>' +
      (L.length ? '<span style="font-family:var(--mono);color:var(--tx2)">Prévu ' + fmt(prevu) + ' · Imprévus <b style="color:var(--rd2)">+' + fmt(cout) + '</b>' + (prevu ? ' (' + Math.round(cout / prevu * 100) + ' %)' : '') + ' · Coût réel <b style="color:var(--gd2)">' + fmt(prevu + cout) + '</b>' + (c.supplementImprevus ? ' · ' + (c.supplementImprevus > 0 ? 'refacturé +' : 'remise ') + fmt(Math.abs(c.supplementImprevus)) : '') + '</span>' : '<span style="color:var(--tx3)">aucun</span>') +
      '<button type="button" class="btn-sm" data-imp-new="1" style="margin-left:auto;padding:2px 9px;font-size:10.5px">⚠ Imprévu</button></div>';
    h += L.map(function (x) {
      var paye = payeDe(c, x), etat = x.type === 'geste' ? '<span style="color:var(--tx3)">remise</span>' : paye ? '<span style="color:var(--gr3)">✓ payé</span>' : '<button type="button" class="btn-sm gold" data-imp-pay="' + E(x.id) + '" style="padding:1px 8px;font-size:10px">Payer</button>';
      return '<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--br);padding:4px 0;margin-top:4px;flex-wrap:wrap;font-size:11.5px"><span style="flex:1;min-width:150px;color:var(--tx)">' + E(lib(x)) + ' <span style="color:var(--tx3)">' + E(x.date) + (x.resp ? ' · ' + E(x.resp) : '') + (x.partClient ? ' · client ' + fmt(x.partClient) : '') + '</span></span>' +
        '<b style="font-family:var(--mono);color:var(--rd2)">' + fmt(x.montant) + '</b>' + etat + '<button type="button" class="btn-sm" data-imp-del="' + E(x.id) + '" title="Annuler cet imprévu" style="padding:1px 6px;font-size:10px">×</button></div>';
    }).join('');
    el.innerHTML = h;
  }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var id = ($('cmd-edit-id') || {}).value || '';
    if (t.getAttribute('data-imp-new')) { ouvrir(id); return; }
    var p = t.getAttribute('data-imp-pay');
    if (p) {
      var c = cmd(id), x = c && (c.imprevus || []).find(function (z) { return z.id === p; }); if (!x) return;
      if (!confirm('Payer ' + fmt(x.montant) + ' avec la caisse pour « ' + (x.desc || TYPES[x.type][1]) + ' » ?')) return;
      payer(c, x, 'caisse'); save(); rendreBloc(); showToast('✓ Imprévu payé', 2500); return;
    }
    var d = t.getAttribute('data-imp-del');
    if (d) {
      if (!confirm('Annuler cet imprévu ? Son paiement et sa refacturation sont retirés (une correction de Prix & Marges déjà faite reste).')) return;
      retirer(id, d); save(); rendreBloc(); return;
    }
    var g = t.getAttribute('data-impg-del');
    if (g) { if (!confirm('Annuler cet imprévu général ? La charge est retirée.')) return; var cc = t.getAttribute('data-c') || ''; retirer(cc, g); save(); return; }
  });
  function wrap(nom, apres) {
    var f = window[nom]; if (typeof f !== 'function') return;
    window[nom] = function () { var r = f.apply(this, arguments); try { apres.apply(this, arguments); } catch (e) { console.error(e); } return r; };
  }
  wrap('editCommande', function () { setTimeout(rendreBloc, 0); });
  wrap('dupliquerCommande', function () { setTimeout(rendreBloc, 0); });
  wrap('saveBudgetPay', rendreBloc);
  wrap('deleteBudgetPay', rendreBloc);
  var plus = document.querySelector("[onclick=\"openModal('modal-commande')\"]");
  if (plus) plus.addEventListener('click', function () { setTimeout(rendreBloc, 0); });

  // ── Carte « Imprévus » dans Bénéfices ──
  function tous(borne) {
    var L = [];
    DB.commandes.forEach(function (c) { (c.imprevus || []).forEach(function (x) { if (!borne || parseVenteDate(x.date) >= borne) L.push({ c: c, x: x }); }); });
    (DB.charges || []).forEach(function (ch) { if (ch.imprevu && (!borne || parseVenteDate(ch.date) >= borne)) L.push({ c: null, ch: ch, x: { id: ch.imprevu.id, type: ch.imprevu.type, desc: String(ch.desc || '').replace(/^⚠ /, ''), montant: ch.montant, date: ch.date, resp: ch.imprevu.resp, partClient: 0 } }); });
    return L.sort(function (a, b) { return String(b.x.date).localeCompare(String(a.x.date)); });
  }
  function carte() {
    var host = $('benef-kpis'); if (!host) return;
    var el = $('imp-benef');
    if (!el) { el = document.createElement('div'); el.id = 'imp-benef'; var rt = $('rt-benef'); (rt || host).parentNode.insertBefore(el, (rt || host).nextSibling); }
    var L = tous(borneDebut(_benefPeriode)), S = suggestions();
    var cout = L.reduce(function (s, r) { return s + (r.x.type === 'geste' ? 0 : r.x.montant || 0); }, 0);
    var refa = L.reduce(function (s, r) { return s + (r.x.partClient || 0); }, 0);
    var gestes = L.reduce(function (s, r) { return s + (r.x.type === 'geste' ? r.x.montant || 0 : 0); }, 0);
    var par = {}; L.forEach(function (r) { var k = r.x.type; par[k] = par[k] || { n: 0, m: 0 }; par[k].n++; par[k].m += r.x.montant || 0; });
    var pc = {}; L.forEach(function (r) { if (r.c) { pc[r.c.id] = pc[r.c.id] || { c: r.c, m: 0 }; pc[r.c.id].m += r.x.type === 'geste' ? 0 : r.x.montant || 0; } });
    var top = Object.keys(pc).map(function (k) { return pc[k]; }).sort(function (a, b) { return b.m - a.m; }).slice(0, 3);
    var h = '<div style="background:var(--s3);border:1px solid var(--br);border-radius:var(--r8);padding:12px;margin:10px 0">' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><b style="color:var(--am2)">⚠ Imprévus de production</b><span style="font-size:11px;color:var(--tx3)">(' + L.length + ' sur la période — déjà comptés dans la marge)</span><button class="btn-sm" onclick="impOuvrir(\'\')" style="margin-left:auto;padding:2px 9px;font-size:10.5px">⚠ Imprévu</button></div>';
    if (L.length) {
      h += '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px"><div>Coût des imprévus<br><b style="color:var(--rd2)">' + fmt(cout) + '</b></div><div>Refacturé aux clients<br><b style="color:var(--gr3)">' + fmt(refa) + '</b></div><div>Gestes commerciaux<br><b>' + fmt(gestes) + '</b></div><div>Perte nette<br><b style="color:var(--rd2)">' + fmt(cout - refa + gestes) + '</b></div></div>' +
        '<div style="font-size:11px;color:var(--tx3);margin-top:6px">Par type : ' + Object.keys(par).sort(function (a, b) { return par[b].m - par[a].m; }).map(function (k) { return TYPES[k][0] + ' ' + E(TYPES[k][1]) + ' × ' + par[k].n + ' (' + fmt(par[k].m) + ')'; }).join(' · ') + '</div>' +
        (top.length ? '<div style="font-size:11px;color:var(--tx3);margin-top:3px">Commandes les plus touchées : ' + top.map(function (t) { return '#' + E(t.c.id) + ' ' + E(t.c.client || '') + ' (' + fmt(t.m) + ')'; }).join(' · ') + '</div>' : '') +
        '<div style="margin-top:6px;font-size:11px">' + L.slice(0, 12).map(function (r) {
          return '<div style="padding:2px 0;color:var(--tx2)">' + E(r.x.date) + ' — ' + E(lib(r.x)) + (r.c ? ' · #' + E(r.c.id) + ' ' + E(r.c.client || '') : ' · général') + (r.x.resp ? ' · resp. ' + E(r.x.resp) : '') + ' · <b>' + fmt(r.x.montant) + '</b>' +
            (r.c ? '' : ' <button class="btn-sm" data-impg-del="' + E(r.x.id) + '" style="padding:0 6px;font-size:10px">×</button>') + '</div>';
        }).join('') + (L.length > 12 ? '<div style="color:var(--tx3)">… et ' + (L.length - 12) + ' autre(s)</div>' : '') + '</div>';
    } else h += '<div style="font-size:11.5px;color:var(--tx3)">Aucun imprévu sur la période.</div>';
    if (S.length) h += '<div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--br);font-size:11.5px"><b>💡 À corriger dans Prix &amp; Marges</b>' + S.map(function (s) {
      return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:3px 0"><span style="flex:1">' + s.L.length + ' fois +' + NB(s.plus) + ' de ' + E(s.L[0].article) + ' par pièce sur « ' + E(s.p.nom) + ' » : passer de ' + NB(s.m ? s.m.qty : 0) + ' à ' + NB((s.m ? s.m.qty : 0) + s.plus) + ' ?</span><button class="btn-sm gold" onclick="impAppliquer(\'' + E(s.k) + '\')" style="padding:1px 8px;font-size:10px">Appliquer</button></div>';
    }).join('') + '</div>';
    el.innerHTML = h + '</div>';
  }
  wrap('renderBenefices', carte);
  if (typeof RENDERS !== 'undefined') RENDERS.benefices = window.renderBenefices;

  // ── Bouton dans Traçabilité ──
  wrap('renderTrace', function () {
    var bar = document.querySelector('#trc-root .trc-bar'); if (!bar || bar.querySelector('.imp-trc')) return;
    var b = document.createElement('button'); b.className = 'btn-sm imp-trc'; b.textContent = '⚠ Imprévu'; b.onclick = function () { ouvrir(''); };
    bar.appendChild(b);
  });
  if (typeof RENDERS !== 'undefined' && RENDERS.trace) RENDERS.trace = window.renderTrace;

  // Toute sauvegarde met l'encadré à jour s'il est visible
  wrap('save', function () { setTimeout(rendreBloc, 0); });
})();
