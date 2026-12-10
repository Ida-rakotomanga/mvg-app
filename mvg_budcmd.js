/* MVG — Budget de fabrication directement dans la fiche commande,
   raccourci vers Budget (et retour), pastille « à payer » dans la liste des commandes. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof getBudgetTotaux !== 'function') return;
  var E = _rlEsc;
  function $(id) { return document.getElementById(id); }
  function cmd(id) { return DB.commandes.find(function (c) { return c.id === id; }); }
  var _ouvert = false, _tm = null;

  // La commande telle qu'elle est dans le formulaire (lignes non encore enregistrées comprises)
  function cmdFormulaire() {
    var id = ($('cmd-edit-id') || {}).value || '';
    var c = id ? cmd(id) : null;
    var lignes = (typeof _cmdLignes !== 'undefined' ? _cmdLignes : []).map(function (l) { return Object.assign({}, l); });
    var ext = !!($('cmd-prod-externe') || {}).checked;
    var pu = parseFloat(($('cmd-cout-extern') || {}).value) || 0;
    var qty = lignes.reduce(function (s, l) { return s + (l.qty || 1); }, 0);
    return Object.assign({}, c || {}, { id: id, lignes: lignes, prodType: ext ? 'externe' : 'interne', moeExternePU: ext ? pu : 0,
      moeExterneTotal: ext ? Math.round(pu * qty) : 0, moeExterneNom: ext ? (($('cmd-extern-nom') || {}).value || '').trim() : '',
      budgetPaiements: c ? (c.budgetPaiements || []) : [] });
  }

  function bloc() {
    var el = $('bd-cmd-bloc');
    if (!el) {
      var tot = document.querySelector('#modal-commande .ligne-cmd-total'); if (!tot) return;
      el = document.createElement('div'); el.id = 'bd-cmd-bloc';
      el.style.cssText = 'margin-top:8px;padding:9px 12px;background:var(--s3);border:1px solid var(--br);border-radius:var(--r8);font-size:12px';
      tot.parentNode.insertBefore(el, tot.nextSibling);
    }
    return el;
  }

  function rendre() {
    var el = bloc(); if (!el) return;
    var c = cmdFormulaire(), t = getBudgetTotaux(c), enreg = !!(c.id && cmd(c.id));
    if (!t.lignes.length && !t.totalPaye) {
      el.innerHTML = '<span style="color:var(--tx3)">💰 Budget de fabrication : choisissez un produit de Prix & Marges pour le calculer.</span>';
      return;
    }
    var col = t.totalPrevu === 0 ? 'var(--tx3)' : t.pct >= 100 ? 'var(--gr3)' : t.pct >= 50 ? 'var(--am2)' : 'var(--rd2)';
    var titre = enreg ? '💰 Budget de fabrication' : '💰 Budget estimé';
    var html = '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<b style="color:var(--tx)">' + titre + '</b>' +
      '<span style="font-family:var(--mono);color:var(--tx2)">Prévu <b style="color:var(--gd2)">' + fmt(t.totalPrevu) + '</b> · Payé <b style="color:var(--gr3)">' + fmt(t.totalPaye) + '</b> · Reste <b style="color:' + (t.reste > 0 ? 'var(--rd2)' : 'var(--gr3)') + '">' + fmt(t.reste) + '</b></span>' +
      '<span style="margin-left:auto;display:flex;gap:6px">' +
      '<button type="button" class="btn-sm" id="bd-toggle" style="padding:2px 8px;font-size:10px">' + (_ouvert ? 'Masquer ▴' : 'Détail ▾') + '</button>' +
      (enreg ? '<button type="button" class="btn-sm" id="bd-aller" style="padding:2px 8px;font-size:10px">Voir dans Budget →</button>' : '') + '</span></div>' +
      '<div style="height:5px;background:var(--s2);border-radius:4px;overflow:hidden;margin-top:6px"><div style="width:' + Math.min(100, t.pct) + '%;height:100%;background:' + col + '"></div></div>';
    var resume = enreg && window.planResumeCmd ? window.planResumeCmd(cmd(c.id)) : '';
    if (resume) html += '<div style="font-size:11px;color:var(--tx2);margin-top:5px">🧵 Matières : ' + E(resume) + '</div>';
    if (_ouvert) {
      html += '<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:11.5px"><thead><tr style="color:var(--tx3);font-size:9.5px;text-transform:uppercase">' +
        '<td style="padding:4px 2px">Article</td><td style="padding:4px 2px;text-align:right">Prévu</td><td style="padding:4px 2px;text-align:right">Payé</td><td></td></tr></thead><tbody>' +
        t.lignes.map(function (l) {
          var reste = l.totalPrevu - l.montantPaye;
          var aPayer = enreg && !l.horsListe && (!l.paye || (!l.manuel && reste > 0));
          var act = aPayer ? '<button type="button" class="btn-sm gold" data-payer="' + E(l.article) + '" data-reste="' + Math.max(0, reste) + '" style="padding:2px 9px;font-size:10px">Payer</button>'
            : (l.paye && !l.manuel ? '<span style="font-size:9.5px;color:var(--tx3)">via Traçabilité</span>' : (l.paye ? '<span style="font-size:10px;color:var(--gr3)">✓</span>' : ''));
          return '<tr style="border-top:1px solid var(--br)"><td style="padding:5px 2px;color:var(--tx)">' + E(l.article) + (l.qtyTotal ? ' <span style="color:var(--tx3);font-family:var(--mono)">×' + (Math.round(l.qtyTotal * 100) / 100) + '</span>' : '') + '</td>' +
            '<td style="padding:5px 2px;text-align:right;font-family:var(--mono);color:var(--gd2)">' + (l.totalPrevu ? fmt(l.totalPrevu) : '—') + '</td>' +
            '<td style="padding:5px 2px;text-align:right;font-family:var(--mono);color:' + (l.paye ? 'var(--gr3)' : 'var(--tx3)') + '">' + (l.paye ? fmt(l.montantPaye) : '—') + '</td>' +
            '<td style="padding:5px 2px;text-align:right;white-space:nowrap">' + act + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (enreg ? '' : '<div style="font-size:10.5px;color:var(--tx3);margin-top:4px">Enregistrez la commande pour pouvoir payer les achats.</div>');
    }
    el.innerHTML = html;
  }
  function plusTard() { clearTimeout(_tm); _tm = setTimeout(function () { try { rendre(); } catch (e) { console.error(e); } }, 120); }

  // Clics dans l'encadré
  document.addEventListener('click', function (e) {
    var el = $('bd-cmd-bloc'); if (!el || !el.contains(e.target)) return;
    if (e.target.id === 'bd-toggle') { _ouvert = !_ouvert; rendre(); return; }
    if (e.target.id === 'bd-aller') { allerBudget($('cmd-edit-id').value); return; }
    var art = e.target.getAttribute('data-payer');
    if (art !== null) {
      openModalBudgetPay($('cmd-edit-id').value, art, parseFloat(e.target.getAttribute('data-reste')) || 0);
    }
  });
  // Toute modification du formulaire met l'encadré à jour
  var mc = $('modal-commande');
  if (mc) { ['input', 'change', 'click'].forEach(function (ev) { mc.addEventListener(ev, function (e) { if (!$('bd-cmd-bloc') || !$('bd-cmd-bloc').contains(e.target)) plusTard(); }); }); }
  // La fenêtre de paiement passe au-dessus de la fiche commande
  var mbp = $('modal-budget-pay'); if (mbp) mbp.style.zIndex = '1250';

  function wrap(nom, apres) {
    var f = window[nom]; if (typeof f !== 'function') return;
    window[nom] = function () { var r = f.apply(this, arguments); try { apres.apply(this, arguments); } catch (e) { console.error(e); } return r; };
  }
  wrap('editCommande', function () { _ouvert = false; rendre(); });
  wrap('dupliquerCommande', function () { _ouvert = false; rendre(); });
  wrap('saveBudgetPay', function () { if (mc && mc.classList.contains('open')) rendre(); });
  wrap('deleteBudgetPay', function () { if (mc && mc.classList.contains('open')) rendre(); });
  var plus = document.querySelector("[onclick=\"openModal('modal-commande')\"]");
  if (plus) plus.addEventListener('click', function () { _ouvert = false; setTimeout(rendre, 0); });

  // ── Raccourci vers la page Budget ──
  function allerBudget(id) {
    if (!id) return;
    try { closeModal('modal-commande'); } catch (e) {}
    var f = $('budget-filtre-statut'); if (f) f.value = '';
    if (typeof setBudgetView === 'function') _budgetView = 'cmd';
    _budgetSelectId = id;
    goto_('budget');
    setTimeout(function () {
      var b = document.querySelector('#budget-list [onclick="selectBudgetCmd(\'' + id + '\')"]');
      var card = b && b.closest('.card');
      if (!card) { showToast('Cette commande n\'a pas encore de budget (aucun produit Prix & Marges).', 4000); return; }
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      card.style.boxShadow = '0 0 0 2px var(--gd2)';
      setTimeout(function () { card.style.boxShadow = ''; }, 2500);
    }, 80);
  }
  window.allerBudget = allerBudget;

  // Lien « ← Retour à la commande » sur la carte ouverte de la page Budget
  wrap('renderBudget', function () {
    if (!_budgetSelectId) return;
    var b = document.querySelector('#budget-list [onclick="selectBudgetCmd(\'' + _budgetSelectId + '\')"]');
    var card = b && b.closest('.card'); if (!card || card.querySelector('.bd-retour')) return;
    var d = document.createElement('div'); d.className = 'bd-retour'; d.style.cssText = 'padding:8px 16px;border-top:1px solid var(--br)';
    d.innerHTML = '<button type="button" class="btn-sm" style="padding:3px 10px;font-size:11px">← Retour à la commande #' + E(_budgetSelectId) + '</button>';
    var id = _budgetSelectId;
    d.firstChild.onclick = function () { editCommande(id); };
    card.appendChild(d);
  });
  if (typeof RENDERS !== 'undefined') RENDERS.budget = window.renderBudget;

  // Pastille dans la liste des commandes
  window.bdPastille = function (c) {
    if (c.statut === 'cancelled') return '';
    var t; try { t = getBudgetTotaux(c); } catch (e) { return ''; }
    if (!t.totalPrevu && !t.totalPaye) return '';
    var txt = t.reste > 0 ? '🧵 ' + fmt(t.reste) + ' à payer' : '✓ achats payés';
    return '<div onclick="allerBudget(\'' + E(c.id) + '\')" title="Voir le budget de fabrication" style="cursor:pointer;font-size:10.5px;margin-top:2px;color:' + (t.reste > 0 ? 'var(--am2)' : 'var(--gr3)') + '">' + txt + '</div>';
  };
})();
