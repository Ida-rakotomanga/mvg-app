/* MVG — Retours clients (perte). Trois cas :
   solde  = le client ne veut pas payer le reste (on garde ce qu'il a versé),
   remb   = le client est remboursé (tout ou partie),
   refaite = le client attend une fabrication conforme (commande liée à 0 Ar).
   Sur la commande : c.retours[], c.reductionRetour, c.recupRetour, c.retourClos, c.refaites[] ; sur la refaite : c.refaiteDe. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof editCommande !== 'function') return;
  var E = _rlEsc;
  var RAISONS = { nonsatisf: 'Client non satisfait', defaut: 'Défaut de fabrication', erreur: 'Erreur de taille / couleur / modèle', autre: 'Autre' };
  var CAS = { solde: 'Il ne veut pas payer le solde', remb: 'Il est remboursé', refaite: 'Il attend une fabrication conforme (refaite gratuite)' };
  var CAS_COURT = { solde: 'Solde abandonné', remb: 'Remboursé', refaite: 'Refaite gratuite' };
  var PIECES = { rebut: 'Rebut (inutilisable)', stock: 'Remise en stock', retouche: 'À retoucher', client: 'Laissée au client (trop cher à récupérer)' };

  function cmd(id) { return DB.commandes.find(function (c) { return c.id === id; }); }
  function copie(x) { return JSON.parse(JSON.stringify(x)); }

  function creerRefaite(c, r) {
    var n = copie(c);
    Object.keys(n).forEach(function (k) { if (/^fact/i.test(k)) delete n[k]; });
    n.id = nextFreeCmdId();
    n.montant = 0; n.acompte = 0; n.versements = []; n.remises = []; n.totalRemises = 0; n.budgetPaiements = []; n.production = {};
    n.statut = 'confirmed'; n.date = today(); n.createdAt = today(); n.dateLivraison = ''; n.historiqueStatuts = [];
    delete n.retours; delete n.refaites; delete n.retourClos; delete n.recupRetour; delete n.reductionRetour;
    n.refaiteDe = c.id;
    n.lignes = (n.lignes || []).map(function (l) { l.pu = 0; l.caTotal = 0; l.benefUnit = -(l.coutUnit || 0); l.benefTotal = -(l.coutTotal || 0); return l; });
    n.benefTotal = -(n.coutTotal || 0);
    n.notes = '↻ Refaite gratuitement de la commande #' + c.id + ' (' + (RAISONS[r.raison] || 'retour client') + ')' + (c.notes ? '\n' + c.notes : '');
    DB.commandes.push(n);
    return n;
  }

  // ch = {cas, raison, resp, note, articles, piece, recup, rembourse}
  function appliquer(id, ch) {
    var c = cmd(id); if (!c) return null;
    var now = new Date(), date = localISO(now), heure = now.toTimeString().slice(0, 5);
    var recu = _recuCmd(c);
    var r = { id: uid('rt'), date: date, heure: heure, cas: ch.cas, raison: ch.raison, resp: ch.resp || '', note: ch.note || '', articles: ch.articles || '', piece: ch.piece,
      recup: ch.piece === 'stock' ? Math.max(0, Math.round(ch.recup || 0)) : 0, rembourse: 0, caPerdu: 0, coutPerdu: 0,
      avant: { montant: c.montant || 0, acompte: c.acompte || 0, statut: c.statut, versements: copie(c.versements || []), recupRetour: c.recupRetour || 0, reductionRetour: c.reductionRetour || 0, retourClos: !!c.retourClos, hist: (c.historiqueStatuts || []).length } };
    if (ch.cas === 'remb') r.rembourse = Math.min(recu, Math.max(0, Math.round(ch.rembourse || 0)));
    if (ch.cas !== 'refaite') {
      if (r.rembourse > 0) {
        c.versements = (c.versements || []).slice();
        if (!c.versements.length && c.acompte) c.versements.push({ id: uid('vc'), montant: c.acompte, date: c.date || date, type: 'acompte_initial' });
        c.versements.push({ id: uid('vc') + '_ret', montant: -r.rembourse, date: date, heure: heure, type: 'retour_remb', retourId: r.id });
        c.acompte = Math.max(0, (c.acompte || 0) - r.rembourse);
      }
      var nouveau = Math.min(c.montant || 0, Math.max(0, c.acompte || 0));
      r.caPerdu = (c.montant || 0) - nouveau;
      c.reductionRetour = (c.reductionRetour || 0) + r.caPerdu;
      c.montant = nouveau;
      c.retourClos = true;
      if (c.statut !== 'delivered' && c.statut !== 'soldee') { c.statut = 'delivered'; (c.historiqueStatuts = c.historiqueStatuts || []).push({ statut: 'delivered', date: date, heure: heure }); }
    }
    r.coutPerdu = Math.max(0, (c.coutTotal || 0) - r.recup);
    c.recupRetour = (c.recupRetour || 0) + r.recup;
    c.retours = (c.retours || []).concat([r]);
    if (ch.cas === 'refaite') { var n = creerRefaite(c, r); r.refaiteId = n.id; c.refaites = (c.refaites || []).concat([n.id]); }
    r.apresNv = (c.versements || []).length;
    if (typeof _autoSoldee === 'function') _autoSoldee();
    return r;
  }

  function annuler(id, rid) {
    var c = cmd(id); if (!c) return 'Commande introuvable.';
    var rs = c.retours || [], r = rs.find(function (x) { return x.id === rid; });
    if (!r) return 'Retour introuvable.';
    if (rs[rs.length - 1] !== r) return 'Annulez d\'abord le retour le plus récent.';
    if ((c.versements || []).length !== r.apresNv) return 'Des paiements ont été ajoutés depuis : corrigez à la main.';
    if (r.refaiteId) {
      var n = cmd(r.refaiteId);
      if (n) {
        if ((n.acompte || 0) > 0 || (n.budgetPaiements || []).length || ((n.production || {}).etapes || []).length) return 'La commande refaite #' + n.id + ' est déjà avancée (paiements, achats ou production) : supprimez-la d\'abord.';
        DB.commandes = DB.commandes.filter(function (x) { return x.id !== n.id; });
      }
      c.refaites = (c.refaites || []).filter(function (x) { return x !== r.refaiteId; });
    }
    var a = r.avant;
    c.montant = a.montant; c.acompte = a.acompte; c.statut = a.statut; c.versements = copie(a.versements);
    c.recupRetour = a.recupRetour; c.reductionRetour = a.reductionRetour; c.retourClos = a.retourClos;
    if (c.historiqueStatuts) c.historiqueStatuts.length = Math.min(c.historiqueStatuts.length, a.hist);
    c.retours = rs.filter(function (x) { return x !== r; });
    if (!c.retours.length) { delete c.retours; delete c.refaites; }
    return '';
  }

  // ── Fenêtre ──
  function fermer() { var o = document.getElementById('modal-retour'); if (o) o.remove(); }
  function sel(name) { var x = document.querySelector('input[name="' + name + '"]:checked'); return x ? x.value : ''; }
  function lire(recu) {
    var ch = { cas: sel('rt-cas'), raison: (document.getElementById('rt-raison') || {}).value || '', resp: document.getElementById('rt-resp').value.trim(), note: document.getElementById('rt-note').value.trim(),
      articles: document.getElementById('rt-art').value.trim(), piece: sel('rt-piece'), recup: parseFloat(document.getElementById('rt-recup').value) || 0, rembourse: 0 };
    if (!ch.cas) return { err: 'Choisissez ce que fait le client.' };
    if (!ch.raison) return { err: 'Choisissez la raison du retour.' };
    if (!ch.piece) return { err: 'Indiquez ce que devient la pièce.' };
    if (ch.cas === 'remb') {
      var v = document.getElementById('rt-montant').value, n = Math.round(parseFloat(v));
      if (v === '' || !(n >= 0)) return { err: 'Indiquez la somme rendue au client.' };
      if (n > recu) return { err: 'La somme ne peut pas dépasser l\'argent reçu (' + fmt(recu) + ').' };
      ch.rembourse = n;
    }
    return ch;
  }
  function ouvrir(id) {
    var c = cmd(id); if (!c) return;
    var recu = _recuCmd(c), reste = Math.max(0, (c.montant || 0) - recu);
    fermer();
    var o = document.createElement('div'); o.className = 'overlay open'; o.id = 'modal-retour'; o.style.zIndex = '1200';
    var rad = function (n, v, t, off, ch) { return '<label style="display:block;padding:5px 0;font-size:13px;' + (off ? 'opacity:.45' : '') + '"><input type="radio" name="' + n + '" value="' + v + '" ' + (off ? 'disabled ' : '') + (ch ? 'checked ' : '') + '> ' + t + '</label>'; };
    var deja = (c.retours || []).map(function (r) {
      return '<div style="font-size:11px;color:var(--tx3);padding:3px 0">↩ ' + E(r.date) + ' — ' + E(CAS_COURT[r.cas]) + ' · ' + E(RAISONS[r.raison] || '') + (r.rembourse ? ' · rendu ' + fmt(r.rembourse) : '') +
        ' <button class="btn-sm" data-undo="' + E(r.id) + '" style="padding:1px 6px;font-size:10px">Annuler ce retour</button></div>';
    }).join('');
    var emps = (DB.employes || []).map(function (e) { return '<option value="' + E(e.nom) + '">'; }).join('');
    o.innerHTML = '<div class="modal" style="width:520px">' +
      '<div class="modal-title">↩ Retour client — commande #' + E(c.id) + ' · ' + E(c.client || '') + '</div>' +
      '<div style="font-size:12px;color:var(--tx3);margin-bottom:6px">Montant ' + fmt(c.montant || 0) + ' · reçu ' + fmt(recu) + ' · reste ' + fmt(reste) + '</div>' + (deja ? '<div style="margin-bottom:6px">' + deja + '</div>' : '') +
      '<label class="lbl">Que fait le client ? *</label>' +
      rad('rt-cas', 'solde', CAS.solde + (reste > 0 ? ' (solde de ' + fmt(reste) + ' abandonné)' : ' — rien à payer'), !(reste > 0)) +
      rad('rt-cas', 'remb', CAS.remb + (recu > 0 ? '' : ' — rien reçu'), !(recu > 0)) +
      rad('rt-cas', 'refaite', CAS.refaite) +
      '<div id="rt-remb-box" style="display:none;margin:4px 0"><label class="lbl">Somme rendue au client (Ar) *</label><input type="number" class="inp" id="rt-montant" min="0" max="' + recu + '" value="' + recu + '"></div>' +
      '<div class="form-grid" style="margin-top:6px">' +
      '<div class="fg"><label class="lbl">Raison *</label><select class="inp" id="rt-raison"><option value="">— Choisir —</option>' + Object.keys(RAISONS).map(function (k) { return '<option value="' + k + '">' + RAISONS[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="fg"><label class="lbl">Responsable (facultatif)</label><input class="inp" id="rt-resp" list="rt-emps" placeholder="Employé, fournisseur…"><datalist id="rt-emps">' + emps + '</datalist></div>' +
      '<div class="fg full"><label class="lbl">Articles concernés</label><input class="inp" id="rt-art" value="' + E(c.articles || '') + '"></div></div>' +
      '<label class="lbl" style="margin-top:6px">Que devient la pièce ? *</label>' +
      rad('rt-piece', 'rebut', PIECES.rebut, false, true) + rad('rt-piece', 'stock', PIECES.stock) + rad('rt-piece', 'retouche', PIECES.retouche) + rad('rt-piece', 'client', PIECES.client) +
      '<div id="rt-recup-box" style="display:none;margin:4px 0"><label class="lbl">Valeur récupérée (Ar) — ce que la pièce vaut à nouveau</label><input type="number" class="inp" id="rt-recup" min="0" value="' + Math.round(c.coutTotal || 0) + '"></div>' +
      '<input type="hidden" id="rt-recup-h"><label class="lbl" style="margin-top:6px">Précision (facultatif)</label><input class="inp" id="rt-note">' +
      '<div id="rt-apercu" style="margin:10px 0;font-size:13px"></div>' +
      '<div class="modal-actions"><button class="btn-sm" id="rt-non">Fermer</button><button class="btn-sm danger" id="rt-oui" style="margin-left:auto">Enregistrer le retour</button></div></div>';
    document.body.appendChild(o);
    function maj() {
      var cas = sel('rt-cas'), piece = sel('rt-piece');
      document.getElementById('rt-remb-box').style.display = cas === 'remb' ? '' : 'none';
      document.getElementById('rt-recup-box').style.display = piece === 'stock' ? '' : 'none';
      var ap = document.getElementById('rt-apercu'), ch = lire(recu);
      if (ch.err) { ap.innerHTML = '<span style="color:var(--tx3)">' + E(ch.err) + '</span>'; return; }
      var avant = getCaisse().nette, reel = DB, apres, r;
      try { DB = copie(reel); r = appliquer(id, ch); apres = getCaisse().nette; } finally { DB = reel; }
      ap.innerHTML = 'Caisse nette : <b>' + fmt(avant) + '</b> → <b style="color:var(--gd2)">' + fmt(apres) + '</b><br>' +
        '<span style="color:var(--rd2)">Chiffre d\'affaires perdu : <b>' + fmt(r.caPerdu) + '</b> · Coût de fabrication perdu : <b>' + fmt(r.coutPerdu) + '</b></span>' +
        (ch.cas === 'refaite' ? '<br><span style="font-size:11px;color:var(--tx3)">Une commande « refaite » à 0 Ar est créée : ses achats et sa main-d\'œuvre s\'ajoutent aux coûts. Le client paie le solde à la livraison.</span>' : '');
    }
    o.addEventListener('input', maj); o.addEventListener('change', maj);
    o.addEventListener('click', function (e) {
      if (e.target === o) { fermer(); return; }
      var u = e.target.getAttribute && e.target.getAttribute('data-undo');
      if (u) {
        if (!confirm('Annuler ce retour et remettre la commande comme avant ?')) return;
        var err = annuler(id, u);
        if (err) { alert(err); return; }
        save(); fermer(); renderCommandes(); showToast('↩ Retour annulé', 3000);
      }
    });
    document.getElementById('rt-non').onclick = fermer;
    document.getElementById('rt-oui').onclick = function () {
      var ch = lire(recu);
      if (ch.err) { document.getElementById('rt-apercu').innerHTML = '<span style="color:var(--rd2)">⚠ ' + E(ch.err) + '</span>'; return; }
      var r = appliquer(id, ch);
      save(); fermer();
      try { closeModal('modal-commande'); document.getElementById('cmd-edit-id').value = ''; } catch (e) {}
      if (typeof updateSidebar === 'function') updateSidebar();
      renderCommandes();
      showToast('↩ Retour enregistré' + (r.refaiteId ? ' — commande refaite #' + r.refaiteId + ' créée' : ''), 5000);
    };
    maj();
  }
  window.retourClient = ouvrir;
  window.rtRetours = { appliquer: appliquer, annuler: annuler };

  // Pastille dans la liste des commandes
  window.rtBadge = function (c) {
    var b = '';
    if ((c.retours || []).length) b += ' <span title="Retour client enregistré" style="font-size:9px;background:var(--rd);color:#fff;padding:1px 5px;border-radius:4px">↩ Retour</span>';
    if (c.refaiteDe) b += ' <span title="Refaite gratuitement" style="font-size:9px;background:var(--am);color:#000;padding:1px 5px;border-radius:4px">↻ Refaite de #' + E(c.refaiteDe) + '</span>';
    return b;
  };

  // Carte « Pertes sur retours » dans Bénéfices
  function carte() {
    var host = document.getElementById('benef-kpis'); if (!host) return;
    var el = document.getElementById('rt-benef');
    if (!el) { el = document.createElement('div'); el.id = 'rt-benef'; host.parentNode.insertBefore(el, host.nextSibling); }
    var borne = borneDebut(_benefPeriode), rows = [];
    DB.commandes.forEach(function (c) { (c.retours || []).forEach(function (r) { if (parseVenteDate(r.date) >= borne) rows.push({ c: c, r: r }); }); });
    if (!rows.length) { el.innerHTML = ''; return; }
    var S = function (f) { return rows.reduce(function (s, x) { return s + (x.r[f] || 0); }, 0); };
    var par = {}; rows.forEach(function (x) { var k = RAISONS[x.r.raison] || 'Autre'; par[k] = (par[k] || 0) + 1; });
    el.innerHTML = '<div style="background:var(--s3);border:1px solid var(--br);border-radius:var(--r8);padding:12px;margin:10px 0">' +
      '<div style="font-weight:700;color:var(--rd2);margin-bottom:6px">↩ Pertes sur retours clients <span style="font-weight:400;font-size:11px;color:var(--tx3)">(' + rows.length + ' retour(s) sur la période — déjà comptées dans la marge)</span></div>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px"><div>Chiffre d\'affaires perdu<br><b style="color:var(--rd2)">' + fmt(S('caPerdu')) + '</b></div><div>dont argent rendu<br><b>' + fmt(S('rembourse')) + '</b></div><div>Coût de fabrication perdu<br><b style="color:var(--rd2)">' + fmt(S('coutPerdu')) + '</b></div><div>Valeur récupérée<br><b style="color:var(--gr3)">' + fmt(S('recup')) + '</b></div></div>' +
      '<div style="font-size:11px;color:var(--tx3);margin-top:6px">Raisons : ' + Object.keys(par).map(function (k) { return E(k) + ' × ' + par[k]; }).join(' · ') + '</div>' +
      '<div style="margin-top:6px;font-size:11px">' + rows.map(function (x) {
        return '<div style="padding:2px 0;color:var(--tx2)">#' + E(x.c.id) + ' ' + E(x.c.client || '') + ' — ' + E(CAS_COURT[x.r.cas]) + ' · ' + E(RAISONS[x.r.raison] || '') + (x.r.resp ? ' · resp. ' + E(x.r.resp) : '') + ' · ' + E(PIECES[x.r.piece] || '') + ' · perte ' + fmt(x.r.caPerdu + x.r.coutPerdu) + '</div>';
      }).join('') + '</div></div>';
  }
  var _rb = window.renderBenefices;
  if (typeof _rb === 'function') {
    window.renderBenefices = function () { _rb.apply(this, arguments); try { carte(); } catch (e) { console.error(e); } };
    if (typeof RENDERS !== 'undefined') RENDERS.benefices = window.renderBenefices;
  }
})();
