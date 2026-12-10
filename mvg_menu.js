/* MVG — Menu à groupes pliables + page « Employés » (RH). Chargé en dernier. */
(function () {
  'use strict';
  if (typeof nav !== 'function') return;
  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var KEY = 'mvg_menu_open';
  function lire() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function ecrire(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } }
  function groupes() { return Array.prototype.slice.call(document.querySelectorAll('.sb-grp')); }

  window.sbToggle = function (h) {
    var g = h.parentNode; g.classList.toggle('open');
    var o = lire() || {}; o[g.getAttribute('data-grp')] = g.classList.contains('open'); ecrire(o);
  };
  function ouvrirActif() {
    groupes().forEach(function (g) {
      var act = g.querySelector('.sb-btn.active');
      g.classList.toggle('has-active', !!act);
      if (act) g.classList.add('open');
    });
  }
  function pointsRouges() {
    groupes().forEach(function (g) {
      var d = Array.prototype.slice.call(g.querySelectorAll('.sb-dot')).some(function (x) { return x.style.display !== 'none'; });
      g.classList.toggle('dot', d);
    });
  }
  // état initial : mémorisé, sinon « Ventes & Clients » ouvert
  (function () {
    var o = lire();
    groupes().forEach(function (g) { var id = g.getAttribute('data-grp'); var v = o ? o[id] : id === 'ventes'; if (v) g.classList.add('open'); });
    ouvrirActif(); pointsRouges();
  })();
  var _nav = window.nav;
  window.nav = function () { var r = _nav.apply(this, arguments); try { ouvrirActif(); } catch (e) { } return r; };
  setInterval(pointsRouges, 2000);

  /* ── Page Employés ── */
  var FM = function (n) { return typeof fmt === 'function' ? fmt(n) : Math.round(n) + ' Ar'; };
  function buildPage() {
    if ($('page-employes')) return;
    var p = document.createElement('div'); p.className = 'page'; p.id = 'page-employes';
    p.innerHTML = '<div class="sh"><span class="sh-title">🧑‍💼 Employés</span><button class="btn-sm gold" onclick="openModalEmploye()" style="margin-left:10px">+ Ajouter un employé</button><button class="btn-sm" onclick="goto(\'conges\')" style="margin-left:6px">🌴 Congés</button><button class="btn-sm" onclick="goto(\'charges\')" style="margin-left:6px">💸 Salaires &amp; avances</button></div>' +
      '<div class="kpi-grid" id="emp-kpis"></div><div id="emp-list" style="display:flex;flex-direction:column;gap:10px;margin-top:8px"></div>';
    var host = $('page-conges') ? $('page-conges').parentNode : document.querySelector('.main') || document.body;
    host.appendChild(p);
  }
  window.renderEmployes = function () {
    var L = (DB.employes || []), mois = typeof moisCourant === 'function' ? moisCourant() : '';
    var base = 0, verse = 0, reste = 0, att = 0;
    var cards = L.map(function (emp) {
      var s = {}; try { s = getSalaireEtatMois(emp, mois); } catch (e) { s = { base: emp.salaireBase || 0, verseDeductible: 0, resteAPayer: emp.salaireBase || 0 }; }
      var c = {}; try { c = getSoldeConge(emp); } catch (e) { c = { solde: 0, pris: 0, acquis: 0 }; }
      var enAtt = (emp.conges || []).filter(function (x) { return x.statut === 'attente'; }).length;
      base += s.base || 0; verse += s.verseDeductible || 0; reste += s.resteAPayer || 0; att += enAtt;
      var pct = s.base > 0 ? Math.min(100, Math.round((s.verseDeductible || 0) / s.base * 100)) : 0;
      return '<div class="card" style="padding:12px 14px"><div style="display:flex;justify-content:space-between;align-items:start;gap:8px;flex-wrap:wrap">' +
        '<div><div style="font-weight:700;font-size:14px">' + E(emp.nom) + ' <span style="font-family:var(--mono);font-size:9px;color:var(--tx3);margin-left:6px">' + (emp.typeVersement === 'hebdo' ? 'Hebdomadaire' : 'Mensuel') + '</span></div>' +
        '<div style="font-family:var(--mono);font-size:10px;color:var(--tx3)">Salaire de base : ' + FM(s.base || 0) + (emp.dateEntree ? ' · entré le ' + E(emp.dateEntree) : '') + '</div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn-sm gold" onclick="openModalVersement(\'' + E(emp.id) + '\')" style="padding:3px 10px;font-size:10px">+ Versement</button><button class="btn-sm" onclick="openModalEmploye(\'' + E(emp.id) + '\')" style="padding:3px 8px;font-size:10px">✎ Modifier</button><button class="btn-sm" onclick="goto(\'conges\')" style="padding:3px 8px;font-size:10px">🌴 Congés</button></div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:10px 0 6px;font-family:var(--mono);font-size:11px">' +
        '<div><div style="color:var(--tx3);font-size:9px">Versé ce mois</div><div style="color:var(--gr3);font-weight:700">' + FM(s.verseDeductible || 0) + '</div></div>' +
        '<div><div style="color:var(--tx3);font-size:9px">Reste à payer</div><div style="color:' + ((s.resteAPayer || 0) > 0 ? 'var(--rd2)' : 'var(--gr3)') + ';font-weight:700">' + FM(s.resteAPayer || 0) + '</div></div>' +
        '<div><div style="color:var(--tx3);font-size:9px">Solde de congés</div><div style="font-weight:700">' + (Math.round((c.solde || 0) * 10) / 10) + ' j</div></div>' +
        '<div><div style="color:var(--tx3);font-size:9px">Congés en attente</div><div style="color:' + (enAtt ? 'var(--am2)' : 'var(--tx2)') + ';font-weight:700">' + enAtt + '</div></div></div>' +
        '<div style="height:6px;background:var(--s3);border-radius:4px;overflow:hidden"><div style="width:' + pct + '%;height:100%;background:' + (pct >= 100 ? 'var(--gr3)' : pct >= 50 ? 'var(--am2)' : 'var(--rd2)') + '"></div></div></div>';
    });
    var k = $('emp-kpis');
    if (k) k.innerHTML = [['cy', 'Effectif', L.length, 'employé(s)'], ['gd', 'Masse salariale', FM(base), 'base du mois'], ['gr', 'Versé ce mois', FM(verse), 'déduit du salaire'], ['am', 'Reste à payer', FM(reste), 'ce mois'], ['vi', 'Congés en attente', att, 'à valider']]
      .map(function (x) { return '<div class="kpi ' + x[0] + '" style="cursor:default"><div class="kpi-label">' + x[1] + '</div><div class="kpi-val ' + x[0] + '">' + x[2] + '</div><div class="kpi-sub">' + x[3] + '</div></div>'; }).join('');
    var el = $('emp-list');
    if (el) el.innerHTML = cards.length ? cards.join('') : '<div class="card" style="text-align:center;padding:22px"><div style="font-size:30px">🧑‍💼</div><div style="margin:6px 0;font-weight:700">Aucun employé enregistré</div><div class="mvg-note" style="margin-bottom:10px">Ajoutez vos employés pour suivre leurs salaires, avances et congés.</div><button class="btn-sm gold" onclick="openModalEmploye()">+ Ajouter un employé</button></div>';
  };
  buildPage();
  if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES.employes = 'Employés';
  if (typeof RENDERS !== 'undefined') RENDERS.employes = window.renderEmployes;
  // rafraîchir la page Employés après une modification faite via les fenêtres existantes
  function rafraichir() { var p = $('page-employes'); if (p && p.classList.contains('active')) { try { window.renderEmployes(); } catch (e) { } } }
  ['saveEmploye', 'deleteEmploye', 'renderCharges'].forEach(function (n) {
    var f = window[n]; if (typeof f !== 'function') return;
    window[n] = function () { var r = f.apply(this, arguments); rafraichir(); return r; };
  });
})();

/* Boutons « tout en haut » / « tout en bas » : sur toutes les pages et dans les fenêtres ouvertes. */
(function () {
  'use strict';
  var st = document.createElement('style');
  st.textContent = '.mvg-hb{position:fixed;right:12px;top:50%;transform:translateY(-50%);z-index:1300;display:flex;flex-direction:column;gap:8px}' +
    '.mvg-hb button{width:40px;height:40px;border-radius:50%;border:1px solid var(--gd);background:var(--s2);color:var(--gd2);font-size:18px;line-height:1;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5);opacity:.85;display:none;padding:0}' +
    '.mvg-hb button:hover{opacity:1;background:var(--s3)}' +
    '@media print{.mvg-hb{display:none}}';
  document.head.appendChild(st);
  var box = document.createElement('div'); box.className = 'mvg-hb';
  box.innerHTML = '<button type="button" id="mvg-haut" title="Tout en haut" aria-label="Tout en haut">▲</button><button type="button" id="mvg-bas" title="Tout en bas" aria-label="Tout en bas">▼</button>';
  document.body.appendChild(box);
  var bH = box.firstChild, bB = box.lastChild;

  function defile(el) {
    if (!el) return false;
    if (el === document.scrollingElement) return el.scrollHeight > window.innerHeight + 5;
    var o = getComputedStyle(el).overflowY;
    return (o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 5 && el.offsetParent !== null;
  }
  // Ce qui défile : la fenêtre ouverte au premier plan, sinon la page
  function cible() {
    var ov = [].slice.call(document.querySelectorAll('.overlay.open, #modal-suppr, #modal-retour, .rg-ov, .dg-ov'))
      .filter(function (o) { return o.offsetParent !== null || getComputedStyle(o).position === 'fixed' && getComputedStyle(o).display !== 'none'; });
    if (ov.length) {
      var top = ov.sort(function (a, b) { return (parseInt(getComputedStyle(b).zIndex) || 0) - (parseInt(getComputedStyle(a).zIndex) || 0); })[0];
      var m = [top].concat([].slice.call(top.querySelectorAll('.modal, .rg-res, .dg-box'))).filter(defile);
      return m[0] || null;
    }
    var c = [].slice.call(document.querySelectorAll('.content')).filter(defile)[0];
    if (c) return c;
    return defile(document.scrollingElement) ? document.scrollingElement : null;
  }
  var _raf = 0;
  function maj() {
    _raf = 0;
    var el = cible();
    if (!el) { bH.style.display = bB.style.display = 'none'; return; }
    var y = el === document.scrollingElement ? window.scrollY : el.scrollTop;
    var h = el === document.scrollingElement ? window.innerHeight : el.clientHeight;
    bH.style.display = y > 80 ? 'block' : 'none';
    bB.style.display = y + h < el.scrollHeight - 80 ? 'block' : 'none';
  }
  function plusTard() { if (!_raf) _raf = requestAnimationFrame(maj); }
  function aller(bas) {
    var el = cible(); if (!el) return;
    var y = bas ? el.scrollHeight : 0;
    if (el === document.scrollingElement) window.scrollTo({ top: y, behavior: 'smooth' });
    else el.scrollTo({ top: y, behavior: 'smooth' });
  }
  bH.onclick = function () { aller(false); };
  bB.onclick = function () { aller(true); };
  document.addEventListener('scroll', plusTard, true);
  window.addEventListener('resize', plusTard);
  document.addEventListener('click', function () { setTimeout(plusTard, 250); }, true);
  document.addEventListener('keydown', function () { setTimeout(plusTard, 250); }, true);
  setInterval(maj, 1500);
  maj();
})();
