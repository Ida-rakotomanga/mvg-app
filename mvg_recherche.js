/* MVG — « Rechercher partout » : toutes les données, toutes les pages et leurs sections.
   Chargé en dernier. Les mots exacts passent d'abord ; la tolérance aux fautes ne sert que s'il n'y a rien. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof _rgSources !== 'function' || typeof nav !== 'function') return;
  var net = function (s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var court = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
  var bouton = function (p) { return document.querySelector('.sb-btn[onclick*="nav(\'' + p + '\'"]'); };
  var nomPage = function (p) { var b = bouton(p); return b ? b.textContent.replace(/^[^A-Za-zÀ-ÿ]+/, '').trim() : p; };

  // Ouvrir la page puis montrer l'élément cherché (déplie, fait défiler et entoure)
  function reveler(page, texte) {
    var essais = 0;
    (function chercher() {
      var racine = document.getElementById('page-' + page), t = net(texte).trim(), trouve = null;
      if (racine && t) {
        var w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT), n;
        while ((n = w.nextNode())) { var p = n.parentElement; if (p && !p.closest('select,script,style') && net(n.textContent).indexOf(t) >= 0) { trouve = p; break; } }
      }
      if (!trouve) { if (++essais < 6) setTimeout(chercher, 200); return; }
      for (var d = trouve.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      var cible = trouve.closest('tr,.trc-card,.inv-row,.card,.stock-item-card,.kpi,.sh,.fg') || trouve;
      cible.scrollIntoView({ block: 'center', behavior: 'smooth' });
      cible.style.outline = '2px solid var(--gd2)'; cible.style.outlineOffset = '2px';
      setTimeout(function () { cible.style.outline = ''; cible.style.outlineOffset = ''; }, 3500);
    })();
  }
  function aller(page, texte) { return function () { _rgGoPage(page); setTimeout(function () { reveler(page, texte); }, 120); }; }

  // Tout le texte d'un élément, y compris ses sous-listes (paiements, lignes, versements…)
  function texteDe(v, out, prof) {
    if (v == null || prof > 4) return out;
    if (typeof v === 'string') { if (v && v.indexOf('data:') !== 0) out.push(v.slice(0, 300)); }
    else if (typeof v === 'number') out.push(String(v));
    else if (Array.isArray(v)) v.forEach(function (x) { texteDe(x, out, prof + 1); });
    else if (typeof v === 'object') Object.keys(v).forEach(function (k) { if (!/^(id|logo|logoInit|photo|image)$|Id$/.test(k)) texteDe(v[k], out, prof + 1); });
    return out;
  }
  var TITRES = ['client', 'nom', 'stockItemNom', 'article', 'libelle', 'titre', 'desc', 'text', 'motif', 'name', 'personne', 'cat', 'ref', 'note', 'mois', 'date'];
  function titreDe(x) { if (typeof x !== 'object') return court(x, 60); for (var i = 0; i < TITRES.length; i++) if (x[TITRES[i]] && typeof x[TITRES[i]] !== 'object') return court(x[TITRES[i]], 60); return ''; }

  // Collections : [libellé, icône, page]. Les nouvelles collections inconnues sont cherchées aussi.
  var COL = {
    charges: ['Charges', '◑', 'charges'], enveloppes: ['Enveloppes', '◧', 'enveloppes'], employes: ['Employés', '🧑‍💼', 'employes'], renforts: ['Renforts', '🛠', 'renfort'], ateliersPartenaires: ['Ateliers partenaires', '🏭', 'atelier'],
    apports: ['Apports', '💰', 'caisse'], prelevements: ['Prélèvements', '💰', 'caisse'], reconciliations: ['Contrôles de caisse', '💰', 'params'], soldesDepart: ['Soldes de départ', '💰', 'params'],
    ordresProduction: ['Ordres de production', '⚙', 'stock'], 'stock.mouvements': ['Mouvements de stock', '▣', 'stock'], facturesHistorique: ['Factures', '🧾', 'factures'],
    tasks: ['Tâches & planning', '📅', 'planning'], customTasks: ['Tâches & planning', '📅', 'planning'], posts: ['Publications', '▲', 'kpi'], postes: ['Postes de l\'équipe', '🧑‍💼', 'employes'], porteurs: ['Porteurs d\'affaires', '📣', 'porteurs'],
    'trace.ops': ['Traçabilité argent', '📒', 'trace'], 'invAtelier.sessions': ['Inventaires validés', '🧰', 'inventaire'], 'tissus.validations': ['Achats de tissu confirmés', '🧶', 'tissus'],
    pointages: ['Pointage', '🕘', 'pointage'], tournees: ['Tournées', '🛵', 'tournees'], conges: ['Congés', '🌴', 'conges'], suppressions: ['Commandes supprimées', '🗑', 'commandes']
  };
  // Déjà traitées une par une (avec ouverture directe de la fiche) ou sans intérêt
  var IGNORE = { commandes: 1, clients: 1, prix: 1, ventesDirectes: 1, fournisseurs: 1, matieresPremieres: 1, hashtags: 1, facturesIndex: 1, facturesModif: 1, prets: 1, factureTemplate: 1, 'stock.items': 1, 'invAtelier.items': 1, 'tissus.refs': 1, 'tissus.pieces': 1 };

  function autres(S) {
    var listes = [];
    Object.keys(DB).forEach(function (k) {
      var v = DB[k];
      if (Array.isArray(v)) listes.push([k, v]);
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (s) { if (Array.isArray(v[s])) listes.push([k + '.' + s, v[s]]); });
    });
    listes.forEach(function (l) {
      var k = l[0]; if (IGNORE[k]) return;
      var c = COL[k] || COL[k.split('.')[0]] || ['Autres données', '•', 'accueil'];
      l[1].forEach(function (x) {
        if (x == null) return;
        var mots = texteDe(x, [], 0), t = titreDe(x); if (!mots.length) return;
        S.push({ g: c[0], ico: c[1], t: t || c[0], s: court(mots.filter(function (m) { return m !== t; }).slice(0, 5).join(' · '), 80), h: mots.join(' '), go: aller(c[2], t) });
      });
    });
  }
  function atelier(S) {
    ((DB.invAtelier || {}).items || []).forEach(function (i) {
      S.push({ g: 'Matériel & fournitures', ico: '🧰', t: i.nom || 'Article', s: (i.qty || 0) + ' ' + (i.unite || '') + (i.lieu ? ' · ' + i.lieu : ''), h: [i.nom, i.lieu, i.resp, i.fournisseur, i.note, i.type === 'm' ? 'matériel' : 'fourniture'].join(' '), go: function () { _rgGoPage('inventaire'); setTimeout(function () { if (window.invSearch) window.invSearch(i.nom); reveler('inventaire', i.nom); }, 150); } });
    });
    (DB.prets || []).forEach(function (s) {
      S.push({ g: 'Sorties & retours', ico: '↔️', t: (s.nom || '') + ' — ' + (s.personne || ''), s: s.date + (s.statut === 'ouvert' ? ' · à rendre' : ''), h: [s.nom, s.personne, s.remisPar, s.note, s.cmdId ? '#' + s.cmdId : '', s.date].join(' '), go: function () { _rgGoPage('sorties'); setTimeout(function () { window.tisVue('histo'); window.tisChercher(s.nom); var i = document.querySelector('#sor-root input[type=search]'); if (i) i.value = s.nom; }, 150); } });
    });
    var t = DB.tissus || {};
    (t.refs || []).forEach(function (r) {
      var n = [r.matiere, r.grammage ? r.grammage + ' g' : '', r.couleur].filter(Boolean).join(' ');
      var m = (t.pieces || []).filter(function (p) { return p.refId === r.id && p.longueur > 0; });
      S.push({ g: 'Tissus & chutes', ico: '🧶', t: n, s: m.length + ' morceau(x) : ' + m.map(function (p) { return p.longueur + ' m'; }).join(', '), h: 'tissu chute reste ' + n, go: aller('tissus', n) });
    });
    var f = DB.factureTemplate || {};
    S.push({ g: 'Réglages', ico: '⊕', t: 'Modèle de facture', s: f.nom || '', h: 'modele facture logo stat nif ' + texteDe(f, [], 0).join(' '), go: aller('params', 'facture') });
  }
  // Les pages du menu, et les titres / boutons / indicateurs qu'elles contiennent
  function pages(S) {
    document.querySelectorAll('.sb-btn[onclick^="nav("]').forEach(function (b) {
      var p = b.getAttribute('onclick').split("'")[1], nom = nomPage(p), racine = document.getElementById('page-' + p), vus = {};
      S.push({ g: 'Pages', ico: '📄', t: nom, s: 'Ouvrir la page', h: nom, go: aller(p, '') });
      if (!racine) return;
      racine.querySelectorAll('.sh-title,.card-title,.kpi-label,.table-title,h2,h3,summary,.lbl,th,button').forEach(function (e) {
        if (e.closest('tbody,select,.trc-card,.inv-row,.stock-item-card')) return;
        var txt = court(e.textContent, 70), cle = net(txt).replace(/[^a-z0-9]/g, '');
        if (cle.length < 4 || vus[cle]) return; vus[cle] = 1;
        S.push({ g: 'Sections & boutons', ico: '🔎', t: txt, s: 'dans ' + nom, h: txt, go: aller(p, txt.replace(/…$/, '')) });
      });
    });
  }

  var base = window._rgSources, cache = null;
  function sources() {
    if (cache) return cache;
    var S = [];
    try { S = base(); } catch (e) { console.error('recherche', e); }
    [atelier, autres, pages].forEach(function (f) { try { f(S); } catch (e) { console.error('recherche', e); } });
    return (cache = S);
  }
  window._rgSources = sources;

  window.rgRender = function () {
    var q = (document.getElementById('rg-q') || {}).value || '', box = document.getElementById('rg-res'); if (!box) return;
    _rgRes = [];
    if (!q.trim()) { box.innerHTML = '<div class="rg-empty">Tapez un mot : client, commande, matériel, dépense, personne, page, bouton…</div>'; return; }
    var mots = net(q).split(/[^a-z0-9#]+/).filter(Boolean), S = sources();
    var hits = S.filter(function (s) { var h = net(s.h), hc = h.replace(/[^a-z0-9]/g, ''); return mots.every(function (m) { return h.indexOf(m) >= 0 || hc.indexOf(m.replace(/#/g, '')) >= 0; }); });
    var approche = !hits.length;
    if (approche) hits = S.filter(function (s) { return smartMatch(s.h, q); });
    var groupes = {}; hits.forEach(function (x) { (groupes[x.g] = groupes[x.g] || []).push(x); });
    var html = approche && hits.length ? '<div class="rg-more">Aucun mot exact : résultats approchants</div>' : '';
    Object.keys(groupes).forEach(function (g) {
      var L = groupes[g]; html += '<div class="rg-g">' + _rlEsc(g) + ' <small>(' + L.length + ')</small></div>';
      L.slice(0, 8).forEach(function (x) { _rgRes.push(x); html += '<div class="rg-it" onclick="rgPick(' + (_rgRes.length - 1) + ')"><span>' + x.ico + '</span><div><b>' + _rlEsc(x.t) + '</b><small>' + _rlEsc(x.s) + '</small></div></div>'; });
      if (L.length > 8) html += '<div class="rg-more">+ ' + (L.length - 8) + ' autre(s) — ajoutez un mot pour préciser</div>';
    });
    box.innerHTML = html || '<div class="rg-empty">Aucun résultat</div>';
  };
  var ouvrir = window.openRechercheGlobale;
  window.openRechercheGlobale = function () { cache = null; return ouvrir.apply(this, arguments); };   // données relues à chaque ouverture
})();
