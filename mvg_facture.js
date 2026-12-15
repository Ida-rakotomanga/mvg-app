/* MVG — Facture modifiable à la main avant impression.
   Tout le texte de l'aperçu est modifiable ; les totaux et la somme en lettres suivent les quantités et les prix.
   Les modifications sont gardées dans DB.facturesModif[commande|type] : la commande, les prix et les coûts ne changent JAMAIS. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof genererFacture !== 'function') return;
  var $ = function (id) { return document.getElementById(id); };
  var zone = $('fact-print-zone'); if (!zone) return;
  var cle = '', type = 'facture', modifiee = false, tm = null;

  var css = document.createElement('style');
  css.textContent = '#fact-print-zone [contenteditable]{outline:none;border-radius:3px;cursor:text}' +
    '#fact-print-zone [contenteditable]:hover{background:#fffbe6}#fact-print-zone [contenteditable]:focus{background:#fffbe6;box-shadow:0 0 0 1px #b8860b}' +
    '.fact-x{float:right;margin-left:6px;border:none;background:none;color:#b00;cursor:pointer;font-size:14px;line-height:1;user-select:none}' +
    '#fact-edit-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 16px;border-bottom:1px solid var(--br);font-size:11.5px;color:var(--tx2)}' +
    // Sur téléphone, les boutons et l'en-tête passent à la ligne au lieu de sortir de l'écran
    '@media screen and (max-width:600px){#modal-facture .modal>div:first-child,#modal-facture .modal>div:first-child>div,.fact-header{flex-wrap:wrap;gap:8px}}' +
    '@media print{#fact-edit-bar,.fact-x{display:none!important}#fact-print-zone [contenteditable]{background:none!important;box-shadow:none!important}#fact-somme-lettres{background:none!important;border:none!important}}';
  document.head.appendChild(css);
  var barre = document.createElement('div'); barre.id = 'fact-edit-bar';
  zone.parentNode.insertBefore(barre, zone);

  var nombre = function (t) { var s = String(t || ''), n = parseInt(s.replace(/[^\d]/g, ''), 10) || 0; return /^\s*[-−]/.test(s) ? -n : n; };
  var ar = function (n) { return Math.round(n).toLocaleString('fr-FR') + ' Ar'; };
  var cmdDe = function () { var id = cle.split('|')[0]; return DB.commandes.find(function (c) { return String(c.id) === id; }); };
  var signature = function (c) { return String(c.createdAt || c.date || '') + '|' + String(c.client || ''); };
  var etatCmd = function (c) { return [c.montant || 0, c.acompte || 0, (c.lignes || []).map(function (l) { return l.article + ':' + l.qty + ':' + l.pu; }).join(';')].join('|'); };

  // ── Rendre modifiable ──
  function editable(el) { el.setAttribute('contenteditable', 'plaintext-only'); if (!el.isContentEditable) el.setAttribute('contenteditable', 'true'); }
  function preparer() {
    zone.querySelectorAll('*').forEach(function (el) {
      if (el.closest('[contenteditable]') || el.matches('img,button,table,thead,tbody,tr')) return;
      var texte = Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
      if (texte || el.matches('.fact-psub,.fact-pname')) editable(el);
    });
    zone.querySelectorAll('.fact-table tbody tr').forEach(boutonLigne);
    var T = zone.querySelectorAll('.fact-totals .fact-tr');
    Array.prototype.forEach.call(T, function (tr, i) {
      var v = tr.lastElementChild; v.setAttribute('data-r', tr.classList.contains('final') ? 'final' : i === 0 ? 'sub' : 'acompte'); editable(v);
    });
    zone.querySelectorAll('.fact-table tbody tr').forEach(function (tr) { if (tr.cells.length === 4) tr.cells[3].setAttribute('data-v', nombre(tr.cells[3].textContent)); });
  }
  function boutonLigne(tr) {
    if (tr.cells.length !== 4 || tr.querySelector('.fact-x')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'fact-x'; b.textContent = '×'; b.title = 'Retirer cette ligne'; b.setAttribute('contenteditable', 'false');
    tr.cells[0].insertBefore(b, tr.cells[0].firstChild);
  }

  // ── Calculs d'affichage (la commande n'est pas touchée) ──
  var champ = function (r) { return zone.querySelector('[data-r="' + r + '"]'); };
  function majFinal() {
    var sub = champ('sub'), fin = champ('final'), ac = champ('acompte'); if (!sub || !fin) return;
    var a = ac ? Math.abs(nombre(ac.textContent)) : 0;
    fin.textContent = ar(type === 'facture' ? Math.max(0, nombre(sub.textContent) - a) : nombre(sub.textContent));
    majLettres();
  }
  function majLettres() {
    var fin = champ('final'), l = $('fact-somme-lettres'); if (fin && l && typeof _nombreEnLettres === 'function') l.textContent = _nombreEnLettres(nombre(fin.textContent));
  }
  // Une ligne change : le sous-total bouge de la différence (les remises ou suppléments déjà appliqués restent)
  function ajusterSousTotal(diff) { var sub = champ('sub'); if (!sub || !diff) return; sub.textContent = ar(Math.max(0, nombre(sub.textContent) + diff)); majFinal(); }
  function ligneChangee(tr, colonne) {
    var total = tr.cells[3];
    if (colonne !== 3) total.textContent = ar((parseFloat(tr.cells[1].textContent.replace(',', '.')) || 0) * nombre(tr.cells[2].textContent));
    var neuf = nombre(total.textContent), vieux = +total.getAttribute('data-v') || 0;
    total.setAttribute('data-v', neuf); ajusterSousTotal(neuf - vieux);
  }

  // ── Garder les modifications ──
  function propre(html) {
    var t = document.createElement('template'); t.innerHTML = html;
    t.content.querySelectorAll('script,iframe,object,embed,link,meta,style,form').forEach(function (e) { e.remove(); });
    t.content.querySelectorAll('*').forEach(function (e) { Array.prototype.slice.call(e.attributes).forEach(function (a) { if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) e.removeAttribute(a.name); }); });
    return t.innerHTML;
  }
  function enregistrer() {
    clearTimeout(tm); tm = null;
    var c = cmdDe(); if (!c || !modifiee) return;
    var copie = zone.cloneNode(true);
    copie.querySelectorAll('img').forEach(function (i) { i.setAttribute('data-logo', '1'); i.setAttribute('src', ''); });   // le logo n'est pas recopié
    if (!DB.facturesModif) DB.facturesModif = {};
    DB.facturesModif[cle] = { html: copie.innerHTML, sig: signature(c), etat: etatCmd(c), date: today() };
    save(); bandeau();
  }
  function changement() { modifiee = true; clearTimeout(tm); tm = setTimeout(enregistrer, 700); }

  function bandeau() {
    var c = cmdDe(), m = (DB.facturesModif || {})[cle], change = m && c && m.etat !== etatCmd(c);
    barre.innerHTML = '<span style="flex:1;min-width:180px">' + (m ? '✏️ <b>Modifiée à la main</b> — la commande, les prix et les coûts ne changent pas.' + (change ? ' <b style="color:var(--rd2)">⚠ La commande a changé depuis.</b>' : '') : '✏️ Touchez un texte ou un chiffre pour le modifier. La commande ne change pas.') + '</span>' +
      '<button type="button" class="btn-sm" data-f="ligne" style="padding:3px 10px;font-size:11px">+ Ligne</button>' +
      (m ? '<button type="button" class="btn-sm" data-f="original" style="padding:3px 10px;font-size:11px">↺ Revenir à l\'original</button>' : '');
  }
  barre.addEventListener('click', function (e) {
    var a = e.target.getAttribute('data-f');
    if (a === 'ligne') {
      var corps = zone.querySelector('.fact-table tbody'); if (!corps) return;
      var tr = document.createElement('tr');
      ['Nouvel article', '1', '0 Ar', '0 Ar'].forEach(function (t, i) { var td = document.createElement('td'); td.textContent = t; td.setAttribute('style', 'font-size:11px;' + (i === 1 ? 'text-align:center' : i ? 'text-align:right;font-family:monospace' : 'font-family:sans-serif')); editable(td); tr.appendChild(td); });
      tr.cells[3].setAttribute('data-v', '0'); corps.appendChild(tr); boutonLigne(tr); changement();
    } else if (a === 'original') {
      if (!confirm('Effacer vos modifications et reprendre la facture d\'après la commande ?')) return;
      clearTimeout(tm); tm = null; modifiee = false; delete DB.facturesModif[cle]; save();
      var p = cle.split('|'); genererFacture(p[0], p[1]);
    }
  });
  zone.addEventListener('click', function (e) {
    if (!e.target.classList.contains('fact-x')) return;
    var tr = e.target.closest('tr'), v = nombre(tr.cells[3].textContent); tr.remove(); ajusterSousTotal(-v); changement();
  });
  zone.addEventListener('input', function (e) {
    var el = e.target.nodeType === 1 ? e.target : e.target.parentNode;
    var td = el.closest('.fact-table tbody td'), r = el.closest('[data-r]');
    if (td && td.parentNode.cells.length === 4 && td.cellIndex > 0) ligneChangee(td.parentNode, td.cellIndex);
    else if (r) { var k = r.getAttribute('data-r'); if (k === 'final') majLettres(); else majFinal(); }
    changement();
  });
  // Remise en forme « 12 000 Ar » quand on quitte un montant
  zone.addEventListener('focusout', function (e) {
    var el = e.target, td = el.closest('.fact-table tbody td');
    if (td && td.cellIndex >= 2 && td.parentNode.cells.length === 4) el.textContent = ar(nombre(el.textContent));
    else if (el.hasAttribute('data-r')) { var n = Math.abs(nombre(el.textContent)); el.textContent = (el.getAttribute('data-r') === 'acompte' ? '− ' : '') + ar(n); }
    if (tm) enregistrer();
  });

  // ── Branchements ──
  var generer = window.genererFacture;
  window.genererFacture = function (cmdId, t) {
    if (tm) enregistrer();
    var r = generer.apply(this, arguments);
    var c = DB.commandes.find(function (x) { return x.id === cmdId; }); if (!c) return r;
    type = t || 'facture'; cle = cmdId + '|' + type; modifiee = false;
    var m = (DB.facturesModif || {})[cle];
    if (m && m.sig === signature(c)) {
      var logo = (DB.factureTemplate || {}).logo || '';
      zone.innerHTML = propre(m.html);
      zone.querySelectorAll('img[data-logo]').forEach(function (i) { i.setAttribute('src', String(logo).trim()); });
      modifiee = true;
    } else { if (m) delete DB.facturesModif[cle]; preparer(); }
    bandeau();
    return r;
  };
  var imprimer = window.imprimerFacture;
  window.imprimerFacture = function () { if (tm) enregistrer(); if (document.activeElement && zone.contains(document.activeElement)) document.activeElement.blur(); return imprimer.apply(this, arguments); };
  var fermer = window.closeModal;
  window.closeModal = function (id) { if (id === 'modal-facture' && tm) enregistrer(); return fermer.apply(this, arguments); };
})();
