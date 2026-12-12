/* ============================================================================
   MVG — sécurité des données : sauvegardes automatiques, imports sûrs,
   annulation des suppressions + corbeille.
   Chargé en dernier (après mvg_options.js et mvg_mobile.js).
   ========================================================================== */
(function () {
  'use strict';

  var BK_KEY = 'mvg_backups', BK_MAX = 6, EXP_KEY = 'mvg_last_export', DAILY_KEY = 'mvg_last_daily_bk';

  function $(id) { return document.getElementById(id); }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function toast(m, d) { try { showToast(m, d || 3500); } catch (e) { /* ignore */ } }
  function fmtDT(ts) { return ts ? new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function resume(d) {
    d = d || {};
    return (d.commandes ? d.commandes.length : 0) + ' commandes · ' + (d.clients ? d.clients.length : 0) + ' clients · ' +
      (d.ventesDirectes ? d.ventesDirectes.length : 0) + ' ventes · ' + ((d.stock && d.stock.items) ? d.stock.items.length : 0) + ' articles stock';
  }

  /* ───────────── 1. Sauvegardes locales (6 dernières) ───────────── */
  function lireBk() { try { var a = JSON.parse(localStorage.getItem(BK_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function ecrireBk(a) {
    while (true) {
      try { localStorage.setItem(BK_KEY, JSON.stringify(a)); return true; }
      catch (e) { if (a.length <= 1) { try { localStorage.removeItem(BK_KEY); } catch (e2) { /* ignore */ } return false; } a.shift(); }
    }
  }
  function snapshotBackup(why, dataObj) {
    try {
      var txt = JSON.stringify(dataObj || DB);
      var a = lireBk();
      if (a.length && a[a.length - 1].data === txt) return false;          // identique à la précédente : inutile
      var d = dataObj || DB;
      a.push({ ts: Date.now(), why: why || 'Sauvegarde', n: resume(d), data: txt });
      while (a.length > BK_MAX) a.shift();
      return ecrireBk(a);
    } catch (e) { return false; }
  }
  window.snapshotBackup = snapshotBackup;

  function restaurerBk(i) {
    var a = lireBk(), b = a[i]; if (!b) return;
    if (!confirm('Restaurer la sauvegarde du ' + fmtDT(b.ts) + ' (' + b.why + ') ?\n' + b.n + '\n\nVos données actuelles seront d’abord mises de côté (vous pourrez revenir en arrière).')) return;
    var d; try { d = JSON.parse(b.data); } catch (e) { alert('Cette sauvegarde est illisible.'); return; }
    snapshotBackup('Avant restauration', DB);
    d._mod = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { alert('Impossible d’écrire les données.'); return; }
    location.reload();
  }
  function telechargerBk(i) {
    var b = lireBk()[i]; if (!b) return;
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b.data], { type: 'application/json' }));
    a.download = 'mvg_sauvegarde_' + new Date(b.ts).toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  }
  window.mvgRestaurerBk = restaurerBk; window.mvgTelechargerBk = telechargerBk;

  /* ───────────── 2. Imports sûrs ───────────── */
  function validerMVG(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return 'Ce fichier n’est pas une sauvegarde MVG.';
    if (!Array.isArray(d.tasks)) return 'Fichier MVG non reconnu (liste de tâches absente).';
    var listes = ['commandes', 'clients', 'ventesDirectes', 'charges', 'prix', 'employes', 'enveloppes', 'fournisseurs'];
    for (var i = 0; i < listes.length; i++) { if (d[listes[i]] != null && !Array.isArray(d[listes[i]])) return 'Fichier endommagé : « ' + listes[i] + ' » est illisible.'; }
    if (d.stock != null && (typeof d.stock !== 'object' || (d.stock.items != null && !Array.isArray(d.stock.items)))) return 'Fichier endommagé : le stock est illisible.';
    return '';
  }
  function importDataSur(e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function (ev) {
      var d;
      try { d = JSON.parse(ev.target.result); } catch (x) { alert('Erreur de lecture : ce fichier n’est pas un JSON valide.'); e.target.value = ''; return; }
      var err = validerMVG(d);
      if (err) { alert(err + '\nAucune donnée n’a été modifiée.'); e.target.value = ''; return; }
      var ok = confirm('IMPORTER CE FICHIER ?\n\n' +
        'Fichier : ' + resume(d) + '\n' +
        'Actuel   : ' + resume(DB) + '\n\n' +
        'Cela REMPLACE toutes vos données actuelles. Une copie de sécurité de vos données actuelles est faite automatiquement (menu 💾 pour revenir en arrière).');
      if (!ok) { e.target.value = ''; return; }
      snapshotBackup('Avant import de fichier', DB);
      d._mod = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (x) { alert('Impossible d’enregistrer (mémoire pleine ?). Rien n’a changé.'); e.target.value = ''; return; }
      alert('Import réussi ✓\n' + resume(d));
      location.reload();
    };
    r.readAsText(f);
  }
  window.importData = importDataSur;

  // Imports partiels (clients, prix, caisse, fournisseurs, matières, main-d'œuvre) : copie de sécurité avant
  ['importClientsJSON', 'importPrixJSON', 'importCaisseJSON', 'importFournisseursJSON', 'importMOJSON', 'importMatieresJSON'].forEach(function (n) {
    var o = window[n]; if (typeof o !== 'function') return;
    window[n] = function () { snapshotBackup('Avant ' + n.replace('import', 'import ').replace('JSON', ''), DB); return o.apply(this, arguments); };
  });
  (function () {
    var o = window.executeMvgReset; if (typeof o !== 'function') return;
    window.executeMvgReset = function () { snapshotBackup('Avant réinitialisation', DB); return o.apply(this, arguments); };
  })();

  // Export : mémorise la date (rappel hebdomadaire)
  (function () {
    var o = window.exportData; if (typeof o !== 'function') return;
    window.exportData = function () { try { localStorage.setItem(EXP_KEY, String(Date.now())); } catch (e) { /* ignore */ } var r = o.apply(this, arguments); majBtn(); return r; };
  })();

  /* ───────────── 3. Panneau « Sauvegardes » ───────────── */
  function panneau() {
    var o = $('modal-bk');
    if (!o) {
      o = document.createElement('div'); o.className = 'overlay'; o.id = 'modal-bk';
      o.innerHTML = '<div class="modal" style="width:560px"><div class="modal-title">💾 Sauvegardes</div><div id="bk-body"></div></div>';
      o.addEventListener('click', function (e) { if (e.target === o) o.classList.remove('open'); });
      document.body.appendChild(o);
    }
    var last = parseInt(localStorage.getItem(EXP_KEY) || '0', 10), a = lireBk(), html = '';
    html += '<div class="mvg-box"><div style="font-weight:700;margin-bottom:4px">Fichier de sécurité</div><div class="mvg-note">Dernier export sur fichier : <b>' + (last ? fmtDT(last) : 'jamais') + '</b>. Conservez-le hors de l’appareil (Fichiers, e-mail, clé USB).</div>' +
      '<div style="margin-top:8px"><button class="btn-sm gold" onclick="exportData()">⬇ Exporter maintenant</button></div></div>';
    html += '<div class="mvg-note" style="margin:8px 0 4px"><b>Copies automatiques sur cet appareil</b> (avant chaque import, fusion de synchro, réinitialisation, et 1 fois par jour) — les ' + BK_MAX + ' dernières :</div>';
    if (!a.length) html += '<div class="mvg-note">Aucune copie pour le moment.</div>';
    for (var i = a.length - 1; i >= 0; i--) {
      html += '<div class="mvg-box" style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div><b>' + fmtDT(a[i].ts) + '</b> — ' + h(a[i].why) + '<div class="mvg-note">' + h(a[i].n) + '</div></div>' +
        '<div style="display:flex;gap:6px"><button class="btn-sm" onclick="mvgTelechargerBk(' + i + ')">⬇ Fichier</button><button class="btn-sm" onclick="mvgRestaurerBk(' + i + ')">↩ Restaurer</button></div></div>';
    }
    var tr = lireTr();
    html += '<div class="mvg-note" style="margin:12px 0 4px"><b>🗑 Corbeille</b> (suppressions des ' + TR_DAYS + ' derniers jours)' + (tr.length ? ' <a href="#" onclick="mvgViderCorbeille();return false">vider</a>' : '') + '</div>';
    if (!tr.length) html += '<div class="mvg-note">Vide.</div>';
    for (var j = tr.length - 1; j >= 0; j--) {
      html += '<div class="mvg-box" style="display:flex;gap:8px;align-items:center;justify-content:space-between"><div><b>' + h(LIBS[tr[j].col] || tr[j].col) + '</b> — ' + h(tr[j].titre) + '<div class="mvg-note">supprimé le ' + fmtDT(tr[j].ts) + '</div></div>' +
        '<button class="btn-sm" onclick="mvgRestaurerCorbeille(' + j + ')">♻ Remettre</button></div>';
    }
    html += '<div style="text-align:right;margin-top:8px"><button class="btn-sm" onclick="document.getElementById(\'modal-bk\').classList.remove(\'open\')">Fermer</button></div>';
    $('bk-body').innerHTML = html; o.classList.add('open');
  }
  window.mvgOpenSauvegardes = panneau;

  function majBtn() {
    var b = $('mvg-bk-btn'); if (!b) return;
    var last = parseInt(localStorage.getItem(EXP_KEY) || '0', 10), vieux = !last || (Date.now() - last) > 7 * 864e5;
    b.style.borderColor = vieux ? 'var(--am2, #e3a008)' : '';
    b.title = vieux ? 'Pas d’export depuis plus de 7 jours' : 'Sauvegardes';
  }
  function injecterBtn(n) {
    if ($('mvg-bk-btn')) return;
    var right = document.querySelector('.topbar-right');
    if (!right) { if (n < 20) setTimeout(function () { injecterBtn(n + 1); }, 300); return; }
    var b = document.createElement('button'); b.id = 'mvg-bk-btn'; b.className = 'btn-sm'; b.textContent = '💾'; b.onclick = panneau;
    var s = $('mvg-sync-btn'); if (s && s.parentNode === right) right.insertBefore(b, s); else right.appendChild(b);
    majBtn();
  }


  /* ───────────── 5. Fusion de deux versions (synchro entre appareils) ─────────────
     Comparaison à 3 : « base » = dernière version commune, « local » = cet appareil, « remote » = cloud.
     Ce qui n'a changé que d'un côté est repris tel quel ; ce qui a changé des deux côtés est fusionné
     élément par élément (clé : id). Si le même champ a changé des deux côtés, la version la plus récente gagne. */
  function canon(v) {
    if (v === undefined) return 'u';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  function eq(a, b) { return a === b || canon(a) === canon(b); }
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function isIdList(a) { return Array.isArray(a) && a.length > 0 && a.every(function (x) { return isObj(x) && x.id != null; }); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  // Les listes sans identifiant (achats, statuts…) en reçoivent un, identique sur chaque appareil, pour s'additionner au lieu de s'écraser
  function numeroter(liste, prefixe, cles) {
    var vu = {};
    (liste || []).forEach(function (x) {
      if (!x || x.id != null) return;
      var k = prefixe + '|' + cles.map(function (c) { return x[c] || ''; }).join('|');
      vu[k] = (vu[k] || 0) + 1; x.id = k + '|' + vu[k];
    });
  }
  function avecIds(d) {
    if (!d) return d;
    var o = clone(d);
    (o.commandes || []).forEach(function (c) { numeroter(c.budgetPaiements, 'bp', ['article', 'date', 'heure']); numeroter(c.historiqueStatuts, 'hs', ['statut', 'date', 'heure']); });
    numeroter(o.soldesDepart, 'sd', ['mois']); numeroter(o.reconciliations, 'rc', ['mois']);
    return o;
  }

  function mergeDB(base, local, remote) {
    base = avecIds(base); local = avecIds(local); remote = avecIds(remote);
    var st = { conflits: 0, renum: [], ajoutsDistants: 0, suppressions: 0 };
    var win = ((local && local._mod) || 0) >= ((remote && remote._mod) || 0) ? 'l' : 'r';
    var ctxIds = {};

    function mergeList(b, l, r, path) {
      b = Array.isArray(b) ? b : null;
      var bm = {}, lm = {}, rm = {}, ids = [], seen = {};
      (b || []).forEach(function (x) { bm[x.id] = x; });
      l.forEach(function (x) { lm[x.id] = x; if (!seen[x.id]) { seen[x.id] = 1; ids.push(x.id); } });
      r.forEach(function (x) { rm[x.id] = x; if (!seen[x.id]) { seen[x.id] = 1; ids.push(x.id); } });
      var out = [], extra = [];
      ids.forEach(function (id) {
        var bi = bm[id], li = lm[id], ri = rm[id];
        if (li && ri) {
          if (eq(li, ri)) out.push(clone(li));
          else if (b && !bi && path === 'commandes') {          // même n° créé sur deux appareils : on renumérote celui de cet appareil
            extra.push({ renum: li }); out.push(clone(ri));
          } else out.push(m3(bi, li, ri, path + '/' + id));
        } else if (li && !ri) {
          if (b && bi && eq(li, bi)) st.suppressions++;           // supprimé ailleurs, inchangé ici : on supprime
          else out.push(clone(li));
        } else if (!li && ri) {
          if (b && bi && eq(ri, bi)) st.suppressions++;           // supprimé ici, inchangé ailleurs : reste supprimé
          else { out.push(clone(ri)); if (!bi) st.ajoutsDistants++; }
        }
      });
      extra.forEach(function (e) {
        var used = {}; out.forEach(function (x) { used[String(x.id)] = 1; });
        var n = 1; out.forEach(function (x) { var k = parseInt(x.id, 10); if (!isNaN(k) && k >= n) n = k + 1; });
        var o = clone(e.renum); st.renum.push(o.id + ' → ' + n); o.id = String(n); out.push(o);
      });
      // ordre : celui de cet appareil puis les nouveautés
      return out;
    }

    function m3(b, l, r, path) {
      if (eq(l, r)) return clone(l);
      if (b === undefined && l === undefined) return clone(r);   // ajouté seulement ailleurs
      if (b === undefined && r === undefined) return clone(l);   // ajouté seulement ici
      if (b !== undefined && eq(l, b)) return clone(r);
      if (b !== undefined && eq(r, b)) return clone(l);
      // modifié des deux côtés
      if (Array.isArray(l) && Array.isArray(r) && (isIdList(l) || l.length === 0) && (isIdList(r) || r.length === 0) && (l.length || r.length) && isIdList(l.length ? l : r)) {
        return mergeList(b, l, r, path);
      }
      if (isObj(l) && isObj(r)) {
        var out = {}, keys = {}, bb = isObj(b) ? b : {};
        Object.keys(l).concat(Object.keys(r)).forEach(function (k) { keys[k] = 1; });
        Object.keys(keys).forEach(function (k) {
          if (k === '_mod') return;
          var v = m3(bb[k], l[k], r[k], path ? path + '/' + k : k);
          if (v !== undefined) out[k] = v;
        });
        return out;
      }
      st.conflits++;
      return clone(win === 'l' ? l : r);
    }

    var res = m3(base || undefined, local, remote, '');
    if (!isObj(res)) res = clone(local);
    // numérotation : jamais en dessous du plus grand n° existant
    var mx = Math.max(local.nextCmdId || 1, remote.nextCmdId || 1);
    (res.commandes || []).forEach(function (c) { var k = parseInt(c.id, 10); if (!isNaN(k) && k >= mx) mx = k + 1; });
    res.nextCmdId = mx;
    // acompte = somme des versements
    (res.commandes || []).forEach(function (c) { if ((c.versements || []).length) c.acompte = c.versements.reduce(function (s, v) { return s + (v.montant || 0); }, 0); });
    res._mod = Date.now();
    return { data: res, stats: st };
  }
  window.MVGMerge = { merge: mergeDB, eq: eq };

  /* ───────────── 6. Suppressions annulables (30 s) + corbeille ───────────── */
  var TR_KEY = 'mvg_trash', TR_MAX = 60, TR_DAYS = 30, undo = null, undoTimer = null;
  var LIBS = { commandes: 'Commande', clients: 'Client', fournisseurs: 'Fournisseur', matieresPremieres: 'Matière première', renforts: 'Renfort', ateliersPartenaires: 'Atelier', ventesDirectes: 'Vente directe', employes: 'Employé', charges: 'Charge', enveloppes: 'Enveloppe', prix: 'Produit (prix & marges)', apports: 'Apport', prelevements: 'Prélèvement', ordresProduction: 'Ordre de production', 'stock.items': 'Article de stock', 'stock.mouvements': 'Mouvement de stock' };
  function lireTr() { try { var a = JSON.parse(localStorage.getItem(TR_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function ecrireTr(a) { while (true) { try { localStorage.setItem(TR_KEY, JSON.stringify(a)); return; } catch (e) { if (a.length <= 1) { try { localStorage.removeItem(TR_KEY); } catch (e2) { /* ignore */ } return; } a.shift(); } } }
  function liste(d, col) { var p = col.split('.'), o = d; for (var i = 0; i < p.length; i++) { o = o && o[p[i]]; } return Array.isArray(o) ? o : null; }
  function titreItem(col, it) {
    var t = it.client || it.nom || it.article || it.libelle || it.motif || it.desc || '';
    if (col === 'commandes') {
      t = '#' + it.id + ' ' + (it.client || '') + (it.montant ? ' (' + Math.round(it.montant) + ' Ar)' : '');
      var s = (DB.suppressions || []).filter(function (x) { return x.cmdId === it.id; }).pop();
      if (s && s.raison) t += ' — ' + s.raison + (s.note ? ' : ' + s.note : '');
    }
    return String(t || it.id);
  }
  function versCorbeille(avant, apres, now) {
    var tr = lireTr(), n = 0;
    Object.keys(LIBS).forEach(function (col) {
      var A = liste(avant, col), B = liste(apres, col); if (!A) return;
      var ids = {}; (B || []).forEach(function (x) { if (x && x.id != null) ids[x.id] = 1; });
      A.forEach(function (x) { if (x && x.id != null && !ids[x.id]) { tr.push({ ts: now, col: col, titre: titreItem(col, x), item: x }); n++; } });
    });
    tr = tr.filter(function (e) { return Date.now() - e.ts < TR_DAYS * 864e5; });
    while (tr.length > TR_MAX) tr.shift();
    ecrireTr(tr); return n;
  }
  function barreAnnuler(msg) {
    var old = document.getElementById('mvg-undo'); if (old) old.remove(); clearTimeout(undoTimer);
    var d = document.createElement('div'); d.id = 'mvg-undo';
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:10000;background:var(--s2,#1b1d21);color:var(--tx,#eee);border:1px solid var(--gd,#c9a24a);border-radius:12px;padding:10px 14px;font-size:13px;display:flex;gap:12px;align-items:center;box-shadow:0 10px 40px rgba(0,0,0,.6);max-width:92vw';
    d.innerHTML = '<span>' + h(msg) + '</span><button class="btn-sm gold" id="mvg-undo-btn">↩ Annuler</button>';
    document.body.appendChild(d);
    document.getElementById('mvg-undo-btn').onclick = annulerSuppression;
    undoTimer = setTimeout(function () { var e = document.getElementById('mvg-undo'); if (e) e.remove(); undo = null; }, 30000);
  }
  function remplacerDB(d) {
    Object.keys(DB).forEach(function (k) { delete DB[k]; });
    Object.assign(DB, d);
    save();
  }
  function annulerSuppression() {
    var u = undo; var e = document.getElementById('mvg-undo'); if (e) e.remove(); clearTimeout(undoTimer); if (!u) return;
    if (JSON.stringify(DB) !== u.apres && !confirm('D\u2019autres modifications ont été faites depuis la suppression. L\u2019annulation les retirera aussi. Continuer ?')) return;
    var d = JSON.parse(u.avant);
    // la corbeille ne doit plus contenir ce qu'on vient de remettre
    var tr = lireTr().filter(function (t) { return t.ts !== u.ts; }); ecrireTr(tr);
    remplacerDB(d); undo = null; toast('↩ Suppression annulée ✓');
  }
  function envelopper(nom, libelle) {
    var o = window[nom]; if (typeof o !== 'function') return;
    window[nom] = function () {
      var avant; try { avant = JSON.stringify(DB); } catch (e) { return o.apply(this, arguments); }
      var r = o.apply(this, arguments);
      try {
        var apres = JSON.stringify(DB);
        if (apres !== avant) {
          var ts = Date.now(), n = versCorbeille(JSON.parse(avant), DB, ts);
          undo = { avant: avant, apres: apres, ts: ts };
          barreAnnuler(libelle + ' supprimé(e).' + (n ? ' (gardé 30 jours dans 💾 Corbeille)' : ''));
        }
      } catch (e) { /* ignore */ }
      return r;
    };
  }
  [['deleteCommande', 'Commande'], ['deleteClient', 'Client'], ['deleteFournisseur', 'Fournisseur'], ['deleteMO', 'Fiche'], ['deleteMatiere', 'Matière'],
   ['deleteVente', 'Vente'], ['deletePrixProduit', 'Produit'], ['deletePrixProduitDirect', 'Produit'], ['deleteStockItem', 'Article'],
   ['deleteEmploye', 'Employé'], ['deleteChargeTx', 'Charge'], ['deletePrelevement', 'Prélèvement'], ['deleteApport', 'Apport'],
   ['deleteEnv', 'Enveloppe'], ['deletePaiementEnvFromModal', 'Paiement'], ['deletePaiementEnv', 'Paiement'], ['supprimerVersement', 'Versement'],
   ['deleteReleveRow', 'Ligne'], ['deleteConge', 'Congé'], ['deleteBudgetPay', 'Budget'], ['deletePostFromModal', 'Post'],
   ['deleteSoldeDepart', 'Solde'], ['deleteReconciliation', 'Rapprochement']].forEach(function (p) { envelopper(p[0], p[1]); });

  function restaurerCorbeille(i) {
    var tr = lireTr(), e = tr[i]; if (!e) return;
    var L = liste(DB, e.col); if (!L) { alert('Impossible de remettre cet élément (section introuvable).'); return; }
    if (L.some(function (x) { return String(x.id) === String(e.item.id); })) { alert('Un élément avec ce numéro existe déjà.'); return; }
    if (e.col === 'commandes' && DB.commandes.some(function (c) { return String(c.id) === String(e.item.id); })) return;
    L.push(e.item); tr.splice(i, 1); ecrireTr(tr); save(); toast('♻ Remis : ' + e.titre); panneau();
  }
  window.mvgRestaurerCorbeille = restaurerCorbeille;
  window.mvgViderCorbeille = function () { if (confirm('Vider la corbeille définitivement ?')) { ecrireTr([]); panneau(); } };
  /* ───────────── 4. Démarrage : copie quotidienne + rappel hebdo ───────────── */
  setTimeout(function () {
    try {
      var vide = !(DB.commandes && DB.commandes.length) && !(DB.clients && DB.clients.length) && !(DB.ventesDirectes && DB.ventesDirectes.length);
      if (!vide && localStorage.getItem(DAILY_KEY) !== today()) { snapshotBackup('Copie quotidienne', DB); localStorage.setItem(DAILY_KEY, today()); }
      var last = parseInt(localStorage.getItem(EXP_KEY) || '0', 10);
      if (!vide && (!last || Date.now() - last > 7 * 864e5)) toast('💾 Pensez à exporter une sauvegarde (bouton 💾 en haut)', 6000);
    } catch (e) { /* ignore */ }
    injecterBtn(0);
  }, 2500);
  injecterBtn(0);
})();
