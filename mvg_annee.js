/* MVG — NOUVELLE ANNÉE : remet les chiffres à zéro en gardant le « fichier de base ».
   GARDÉ : clients, fournisseurs, matières & prix, catalogue Prix & Marges, stock (quantités actuelles),
           inventaire atelier, tissus (catalogue + pièces), employés (fiche, congés), enveloppes (réglages),
           porteurs, renforts, répertoire, postes, réglages, marque, modèle de facture, tâches, notes, contenus.
   EFFACÉ : commandes, ventes, charges, caisse, versements, apports, capital, prélèvements, KPI, factures
            (historique + numérotation), traçabilité argent, pointages, paiements des enveloppes,
            mouvements de stock (la quantité actuelle devient le stock de départ), tournées faites,
            sorties déjà rendues.  Sorties encore à rendre : gardées.
   La fonction est pure (elle modifie l'objet reçu, ne touche ni l'écran ni le stockage) pour pouvoir être testée. */
(function (root) {
  'use strict';

  function qteStock(db, item) {
    var q = item.qtyInit || 0;
    ((db.stock && db.stock.mouvements) || []).filter(function (m) { return m.itemId === item.id && !m.annule; })
      .sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); })
      .forEach(function (m) {
        if (m.type === 'entree' || m.type === 'initialisation') q += m.qty;
        else if (m.type === 'sortie') q -= m.qty;
        else if (m.type === 'ajustement') q = m.qtyApres != null ? m.qtyApres : q + (m.delta || 0);
      });
    return q;
  }

  function nouvelleAnnee(db) {
    var r = { commandes: (db.commandes || []).length, stockItems: 0 };

    // Stock : la quantité actuelle devient le stock de départ, l'historique est vidé
    if (db.stock && Array.isArray(db.stock.items)) {
      db.stock.items.forEach(function (it) { it.qtyInit = qteStock(db, it); });
      r.stockItems = db.stock.items.length;
      db.stock.mouvements = [];
    }

    // Enveloppes : on garde le réglage (nom, objectif, %), on vide les paiements
    (db.enveloppes || []).forEach(function (e) { e.paiements = []; });

    // Employés : on garde la fiche et les congés, on vide les salaires versés
    (db.employes || []).forEach(function (e) { e.versements = []; });

    // Sorties de matériel : on garde celles qui ne sont pas rendues, sans lien avec une commande effacée
    if (Array.isArray(db.prets)) {
      db.prets = db.prets.filter(function (s) { return s.statut === 'ouvert'; }).map(function (s) { s.cmdId = ''; return s; });
    }
    if (db.tissus) { db.tissus.choix = {}; db.tissus.validations = []; }
    if (db.invAtelier) db.invAtelier.sessions = [];
    if (db.tournees) { db.tournees.liste = []; db.tournees.plans = {}; }

    // Tout ce qui est chiffré
    db.commandes = []; db.nextCmdId = 1; db.annulations = []; db.suppressions = [];
    db.ventesDirectes = [];
    db.ventesRapides = { ventes_store: [], ventes_facebook: [], ventes_instagram: [], commandes: [] };
    db.charges = []; db.prelevements = []; db.apports = []; db.capital = 0;
    db.kpi = {}; db.reconciliations = []; db.soldesDepart = [];
    db.facturesHistorique = []; db.facturesIndex = {}; db.facturesModif = {};
    db.ordresProduction = []; db.planPaniers = [];
    db.trace = { ops: [], petite: [], caisse: [] };
    db.pointages = []; db.routine = {};
    return r;
  }

  root.nouvelleAnnee = nouvelleAnnee;
  if (typeof module !== 'undefined' && module.exports) module.exports = { nouvelleAnnee: nouvelleAnnee };
  if (typeof document === 'undefined' || typeof DB === 'undefined') return;

  /* ───────────── Fenêtre de confirmation ───────────── */
  var MOT = 'NOUVELLE ANNEE';
  function annee() { return new Date().getFullYear(); }

  window.ouvrirNouvelleAnnee = function () {
    fermer();
    var o = document.createElement('div'); o.id = 'modal-annee';
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px';
    o.innerHTML = '<div style="background:var(--s2,#1c1c1c);color:var(--tx,#eee);border:1px solid var(--br,#444);border-radius:10px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:16px;font-size:13px;line-height:1.5">' +
      '<div style="font-size:16px;font-weight:700;margin-bottom:8px">📅 Nouvelle année ' + annee() + '</div>' +
      '<div style="margin-bottom:8px">Repart à zéro comme une application neuve, <b>sans perdre vos fiches</b>.</div>' +
      '<div style="background:var(--s3,#262626);border-radius:8px;padding:8px 10px;margin-bottom:8px"><b style="color:#5cb85c">✔ GARDÉ</b><br>Clients, fournisseurs, matières et prix, Prix & Marges, stock (quantités actuelles = stock de départ), inventaire atelier, tissus, employés (fiche et congés), enveloppes (réglages), porteurs, renforts, répertoire, réglages, modèle de facture, sorties de matériel pas encore rendues.</div>' +
      '<div style="background:var(--s3,#262626);border-radius:8px;padding:8px 10px;margin-bottom:8px"><b style="color:#e55">✖ EFFACÉ</b><br>Commandes et leur numérotation (repart à 1), ventes, charges, caisse et capital, versements de salaires, apports, prélèvements, paiements des enveloppes, KPI, factures (historique et numéros), traçabilité argent, pointages, historique du stock, tournées faites.</div>' +
      '<div style="margin-bottom:8px">Avant l\'effacement, l\'app <b>télécharge une sauvegarde</b> (fichier .json) et en garde une copie sur cet appareil. Si la synchro est active, les autres appareils seront mis à jour aussi.</div>' +
      '<label style="display:block;margin-bottom:4px">Pour confirmer, tapez <b>' + MOT + '</b> :</label>' +
      '<input id="annee-conf" autocomplete="off" style="width:100%;box-sizing:border-box;padding:8px;border-radius:6px;border:1px solid var(--br,#555);background:var(--s3,#262626);color:inherit;margin-bottom:10px">' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn-sm" onclick="fermerNouvelleAnnee()">Annuler</button>' +
      '<button id="annee-go" class="btn-sm danger" disabled style="opacity:.4" onclick="executerNouvelleAnnee()">Remettre à zéro pour ' + annee() + '</button></div>' +
      '<div id="annee-msg" style="margin-top:8px;color:#e55"></div></div>';
    document.body.appendChild(o);
    var inp = document.getElementById('annee-conf');
    inp.addEventListener('input', function () {
      var ok = inp.value.trim().toUpperCase().replace(/É/g, 'E') === MOT, b = document.getElementById('annee-go');
      b.disabled = !ok; b.style.opacity = ok ? '1' : '.4';
    });
    setTimeout(function () { inp.focus(); }, 100);
  };
  function fermer() { var o = document.getElementById('modal-annee'); if (o) o.remove(); }
  window.fermerNouvelleAnnee = fermer;

  window.executerNouvelleAnnee = function () {
    var msg = document.getElementById('annee-msg');
    try {
      if (typeof snapshotBackup === 'function') snapshotBackup('Avant nouvelle année ' + annee(), DB);
      if (typeof exportData === 'function') exportData();          // fichier de sauvegarde téléchargé
      var r = nouvelleAnnee(DB);
      save();
      fermer();
      if (typeof showToast === 'function') showToast('✓ Nouvelle année ' + annee() + ' : ' + r.commandes + ' commande(s) archivée(s) dans la sauvegarde, stock et fiches conservés', 8000);
      setTimeout(function () { location.reload(); }, 1800);
    } catch (e) {
      if (msg) msg.textContent = 'Échec : ' + e.message + ' — rien n\'a été enregistré, la page se recharge.';
      console.error(e); setTimeout(function () { location.reload(); }, 2500);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
