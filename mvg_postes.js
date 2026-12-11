/* MVG — Postes des employés.
   DB.postes = [{id, nom, domaine, heures, taches}]   (liste modifiable : ajouter, renommer, supprimer)
   employé : postes:[ids] (plusieurs possibles = mutualisation), posteHist:[{date, de, a, motif}], telephone
   Raccordements : fiche employé, page Employés (badges, filtre, masse salariale par domaine, gestion des postes),
   pointage (heures/semaine selon le poste), production (employés conseillés par étape), tournées (coursier),
   congés / salaires (poste à côté du nom), toutes les listes de noms (poste affiché en suggestion). */
(function () {
  'use strict';
  if (typeof DB === 'undefined') return;
  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var N = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  var FM = function (n) { return typeof fmt === 'function' ? fmt(n) : Math.round(n) + ' Ar'; };
  var auj = function () { return typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10); };

  var DOMAINES = { direction: '🎯 Encadrement', production: '🧵 Production', vente: '🛍 Vente', logistique: '🛵 Livraison', entretien: '🧹 Entretien', autre: '• Autre' };
  var MOTIFS = ['Recrutement', 'Promotion', 'Poste en plus (mutualisation)', 'Changement de poste', 'Correction'];
  // taches = mots des étapes de production pour lesquelles le poste est conseillé
  var DEFAUT = [
    { id: 'chef', nom: 'Chef d\'atelier', domaine: 'direction', heures: 40, taches: 'contrôle qualité vérification coupe patron organisation' },
    { id: 'modeliste', nom: 'Modéliste', domaine: 'production', heures: 40, taches: 'patron modèle gradation prototype toile coupe mesure' },
    { id: 'tailleur', nom: 'Tailleur / couturier', domaine: 'production', heures: 40, taches: 'couture assemblage montage retouche coupe col manche ourlet' },
    { id: 'couturiere', nom: 'Couturière', domaine: 'production', heures: 40, taches: 'couture assemblage montage retouche ourlet finition col manche' },
    { id: 'petitemain', nom: 'Petite main', domaine: 'production', heures: 48, taches: 'finition repassage bouton fil pliage emballage étiquette nettoyage' },
    { id: 'pao', nom: 'PAO / impression', domaine: 'production', heures: 48, taches: 'impression sérigraphie flocage transfert maquette design pao logo broderie sublimation' },
    { id: 'vendeuse', nom: 'Vendeuse', domaine: 'vente', heures: 48, taches: 'vente emballage' },
    { id: 'coursier', nom: 'Coursier', domaine: 'logistique', heures: 48, taches: 'livraison course achat' },
    { id: 'menage', nom: 'Femme de ménage', domaine: 'entretien', heures: 48, taches: 'ménage nettoyage' }
  ];
  // Postes demandés pour l'équipe actuelle (appliqués une seule fois, si l'employé n'a pas encore de poste)
  var EQUIPE = [
    { nom: 'Harijaona', postes: ['tailleur'] },
    { nom: 'Andry', postes: ['chef', 'modeliste', 'tailleur'] },
    { nom: 'Hoby', postes: ['vendeuse'] },
    { nom: 'Fotsy kely', postes: ['coursier'] },
    { nom: 'Finoana', postes: ['petitemain', 'pao'] },
    { nom: 'Marovavy', postes: ['menage'] },
    { nom: 'Seillah', postes: ['couturiere'] }
  ];

  function postes() {
    if (!Array.isArray(DB.postes)) DB.postes = DEFAUT.map(function (p) { return Object.assign({}, p); });
    return DB.postes;
  }
  function poste(id) { return postes().find(function (p) { return p.id === id; }); }
  function emps() { return DB.employes || []; }
  function idsDe(e) { return (e && Array.isArray(e.postes) ? e.postes : []).filter(poste); }
  function nomsPostes(e) { return idsDe(e).map(function (id) { return poste(id).nom; }); }
  function libPostes(e) { var n = nomsPostes(e); return n.length ? n.join(', ') : ''; }
  function heuresDe(ids) { var h = 0; ids.forEach(function (id) { var p = poste(id); if (p && p.heures > h) h = p.heures; }); return h || 0; }
  var sansMr = function (s) { return N(s).replace(/^(mr|m|mme|mlle|monsieur|madame)\s+/, ''); };
  function memePersonne(a, b) {
    var x = sansMr(a), y = sansMr(b); if (!x || !y) return false; if (x === y) return true;
    var tx = x.split(' '), ty = y.split(' ');
    return tx.every(function (t) { return ty.indexOf(t) >= 0; }) || ty.every(function (t) { return tx.indexOf(t) >= 0; });
  }
  function empDeNom(nom) { var L = emps().filter(function (e) { return memePersonne(e.nom, nom); }); return L.length === 1 ? L[0] : null; }
  function historiser(e, avant, motif) {
    var de = avant.map(function (id) { return (poste(id) || {}).nom || id; }), a = nomsPostes(e);
    if (de.join('|') === a.join('|')) return;
    (e.posteHist = e.posteHist || []).push({ date: auj(), de: de, a: a, motif: motif || (de.length ? 'Changement de poste' : 'Recrutement') });
  }
  function appliquerHeures(e) { var h = heuresDe(idsDe(e)); if (h === 40 || h === 48) e.heuresHebdo = h; }

  // ── Mise en place : postes de l'équipe actuelle ──
  function initEquipe() {
    postes(); var ch = false;
    EQUIPE.forEach(function (q) {
      var e = empDeNom(q.nom); if (!e || Array.isArray(e.postes)) return;
      e.postes = q.postes.slice(); historiser(e, [], 'Mise en place des postes'); ch = true;
    });
    if (ch && typeof save === 'function') save();
  }
  function manquants() {
    var ign = DB.postesIgnores || [];
    return EQUIPE.filter(function (q) { return !emps().some(function (e) { return memePersonne(e.nom, q.nom); }) && ign.indexOf(q.nom) < 0; });
  }
  window.posAjouterManquants = function () {
    var L = manquants(); if (!L.length) return;
    if (!confirm('Créer ' + L.length + ' employé(s) : ' + L.map(function (q) { return q.nom; }).join(', ') + ' ?\nSalaire à 0 : complétez-le ensuite avec « ✎ Modifier ».')) return;
    if (!DB.employes) DB.employes = [];
    L.forEach(function (q) {
      var e = { id: uid('emp'), nom: q.nom === 'Andry' ? 'Mr Andry' : q.nom, salaireBase: 0, typeVersement: 'mensuel', versements: [], postes: q.postes.slice() };
      historiser(e, [], 'Mise en place des postes'); appliquerHeures(e); DB.employes.push(e);
    });
    save(); rendre();
  };
  window.posIgnorerManquants = function () { DB.postesIgnores = (DB.postesIgnores || []).concat(manquants().map(function (q) { return q.nom; })); save(); rendre(); };

  // ── Fonctions partagées avec les autres modules ──
  window.empPostes = function (e) { return nomsPostes(e); };
  window.empPosteTxt = function (e) { var l = libPostes(e); return l ? ' · ' + l : ''; };
  window.empParPoste = function (pid) { return emps().filter(function (e) { return idsDe(e).indexOf(pid) >= 0; }); };
  // Options d'un <select> d'employés : d'abord ceux dont le poste convient à l'étape
  window.empOptions = function (selId, etape) {
    var mots = N(etape).split(' ').filter(function (m) { return m.length > 2; });
    var ok = function (e) { return mots.length && idsDe(e).some(function (id) { var t = N(poste(id).taches + ' ' + poste(id).nom); return mots.some(function (m) { return t.indexOf(m) >= 0 || t.indexOf(m.slice(0, 5)) >= 0; }); }); };
    var o = function (e) { return '<option value="' + E(e.id) + '"' + (e.id === selId ? ' selected' : '') + '>' + E(e.nom) + '</option>'; };
    var A = emps().filter(ok), B = emps().filter(function (e) { return !ok(e); });
    if (!A.length) return emps().map(o).join('');
    return '<optgroup label="Conseillés (poste)">' + A.map(o).join('') + '</optgroup><optgroup label="Autres">' + B.map(o).join('') + '</optgroup>';
  };
  // Listes de noms à taper (datalist) : le poste s'affiche à côté du nom
  document.addEventListener('focusin', function (ev) {
    var i = ev.target, id = i && i.getAttribute && i.getAttribute('list'); if (!id) return;
    var dl = $(id); if (!dl) return;
    Array.prototype.forEach.call(dl.options, function (op) { if (op.label && op.label !== op.value) return; var e = emps().find(function (x) { return x.nom === op.value; }); var l = e && libPostes(e); if (l) op.label = l; });
  });

  // ── Fiche employé : postes, téléphone, motif ──
  function champs() {
    if ($('emp-postes')) return;
    var g = $('modal-employe') && $('modal-employe').querySelector('.form-grid'); if (!g) return;
    var d = document.createElement('div'); d.className = 'fg full';
    d.innerHTML = '<label class="lbl">Poste(s) — cochez-en plusieurs si la personne cumule</label><div id="emp-postes" style="display:flex;flex-wrap:wrap;gap:6px"></div>' +
      '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><input class="inp" id="emp-poste-new" placeholder="Nouveau poste (ex. Brodeuse)" style="flex:1;min-width:150px"><button type="button" class="btn-sm" id="emp-poste-add">+ Créer ce poste</button></div>' +
      '<div id="emp-motif-box" style="display:none;margin-top:6px"><label class="lbl">Motif du changement</label><select class="inp" id="emp-motif">' + MOTIFS.map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select></div>' +
      '<div id="emp-hist" style="font-size:10.5px;color:var(--tx3);margin-top:6px"></div>';
    var t = document.createElement('div'); t.className = 'fg';
    t.innerHTML = '<label class="lbl">Téléphone</label><input class="inp" id="emp-tel" type="tel" placeholder="034 …">';
    g.insertBefore(d, g.children[1] || null); g.insertBefore(t, d);
    $('emp-poste-add').onclick = function () {
      var n = $('emp-poste-new').value.trim(); if (!n) return;
      var ex = postes().find(function (p) { return N(p.nom) === N(n); });
      if (!ex) { ex = { id: 'p' + Date.now().toString(36), nom: n, domaine: 'production', heures: 40, taches: n }; postes().push(ex); }
      var coches = lireCoches(); if (coches.indexOf(ex.id) < 0) coches.push(ex.id);
      $('emp-poste-new').value = ''; dessinerCoches(coches);
    };
  }
  var _avant = [];
  function lireCoches() { return Array.prototype.filter.call(document.querySelectorAll('#emp-postes input'), function (c) { return c.checked; }).map(function (c) { return c.value; }); }
  function dessinerCoches(sel) {
    $('emp-postes').innerHTML = postes().map(function (p) {
      return '<label class="stock-filter-chip' + (sel.indexOf(p.id) >= 0 ? ' active' : '') + '" style="cursor:pointer"><input type="checkbox" value="' + E(p.id) + '"' + (sel.indexOf(p.id) >= 0 ? ' checked' : '') + ' style="display:none">' + E(p.nom) + '</label>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#emp-postes input'), function (c) {
      c.onchange = function () { c.parentNode.classList.toggle('active', c.checked); var id = $('employe-edit-id').value; $('emp-motif-box').style.display = id && lireCoches().sort().join() !== _avant.slice().sort().join() ? '' : 'none'; };
    });
  }
  var _open = window.openModalEmploye;
  if (typeof _open === 'function') window.openModalEmploye = function (id) {
    _open.apply(this, arguments); champs(); if (!$('emp-postes')) return;
    var e = id ? emps().find(function (x) { return x.id === id; }) : null;
    _avant = idsDe(e); dessinerCoches(_avant); $('emp-tel').value = e ? e.telephone || '' : '';
    $('emp-motif-box').style.display = 'none'; $('emp-motif').value = 'Promotion';
    $('emp-hist').innerHTML = e && e.posteHist && e.posteHist.length ? '<b>Historique :</b> ' + e.posteHist.slice().reverse().map(function (h) { return E(h.date) + ' — ' + E(h.motif) + ' : ' + (h.de.length ? E(h.de.join(', ')) + ' → ' : '') + E(h.a.join(', ') || 'aucun poste'); }).join(' · ') : '';
  };
  var _save = window.saveEmploye;
  if (typeof _save === 'function') window.saveEmploye = function () {
    var id = ($('employe-edit-id') || {}).value || '', n = emps().length, sel = $('emp-postes') ? lireCoches() : null, tel = $('emp-tel') ? $('emp-tel').value.trim() : null;
    var motif = id ? ($('emp-motif') || {}).value : 'Recrutement';
    var r = _save.apply(this, arguments);
    var e = id ? emps().find(function (x) { return x.id === id; }) : (emps().length > n ? emps()[emps().length - 1] : null);
    if (e && sel) {
      var avant = idsDe(e); e.postes = sel; historiser(e, avant, motif);
      if (!id || !e.heuresHebdo) appliquerHeures(e);   // un poste en plus ne change pas les heures déjà réglées
      if (tel !== null) { if (tel) e.telephone = tel; else delete e.telephone; }
      // le coursier des tournées suit le poste
      if (DB.tournees && DB.tournees.coursier && sel.indexOf('coursier') >= 0 && !DB.tournees.coursier.nom) DB.tournees.coursier = { nom: e.nom, tel: e.telephone || '' };
      save(); rendre();
    }
    return r;
  };

  // ── Page Employés : badges, filtre par poste, masse salariale par domaine, gestion des postes ──
  var ST = { filtre: '' };
  function salaire(e) { return e.salaireBase || 0; }
  function blocPostes() {
    var L = postes(), mq = manquants();
    var h = '';
    if (mq.length) h += '<div class="card" style="padding:10px 14px;border-color:var(--am2)"><b>👥 Employés pas encore enregistrés :</b> ' + mq.map(function (q) { return E(q.nom) + ' <span style="color:var(--tx3)">(' + q.postes.map(function (id) { return (poste(id) || {}).nom; }).join(', ') + ')</span>'; }).join(' · ') +
      '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn-sm gold" onclick="posAjouterManquants()">+ Les ajouter avec leur poste</button><button class="btn-sm" onclick="posIgnorerManquants()">Ignorer</button></div></div>';
    // masse salariale par domaine
    var dom = {}; emps().forEach(function (e) { var ids = idsDe(e), d = ids.length ? poste(ids[0]).domaine : 'autre'; (dom[d] = dom[d] || { n: 0, s: 0 }); dom[d].n++; dom[d].s += salaire(e); });
    var tot = emps().reduce(function (s, e) { return s + salaire(e); }, 0);
    h += '<div class="card" style="padding:10px 14px"><b>💼 Masse salariale par domaine</b> <span style="font-size:10.5px;color:var(--tx3)">(selon le 1er poste de chacun)</span><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:8px;font-size:12px">' +
      Object.keys(DOMAINES).filter(function (d) { return dom[d]; }).map(function (d) { return '<div style="background:var(--s3);border-radius:var(--r8);padding:7px 9px"><div style="color:var(--tx3);font-size:10.5px">' + DOMAINES[d] + ' · ' + dom[d].n + ' pers.</div><b>' + FM(dom[d].s) + '</b>' + (tot ? ' <span style="color:var(--tx3)">' + Math.round(dom[d].s / tot * 100) + ' %</span>' : '') + '</div>'; }).join('') + '</div></div>';
    // liste des postes
    h += '<details class="card" style="padding:10px 14px"' + (ST.ouvert ? ' open' : '') + ' ontoggle="posOuvert(this.open)"><summary style="cursor:pointer;font-weight:700">🧩 Postes (' + L.length + ') — ajouter, renommer, supprimer</summary><div class="table-wrap" style="margin-top:8px"><table style="width:100%;font-size:12px;border-collapse:collapse"><thead><tr style="color:var(--tx3);font-size:10px;text-align:left"><th style="padding:4px">Poste</th><th style="padding:4px">Domaine</th><th style="padding:4px">h / sem.</th><th style="padding:4px">Étapes de production conseillées (mots)</th><th style="padding:4px">Qui</th><th></th></tr></thead><tbody>' +
      L.map(function (p, i) {
        var qui = window.empParPoste(p.id).map(function (e) { return E(e.nom); }).join(', ');
        return '<tr style="border-top:1px solid var(--br)"><td style="padding:4px"><input class="inp pos-f" data-i="' + i + '" data-k="nom" value="' + E(p.nom) + '" style="min-width:130px"></td>' +
          '<td style="padding:4px"><select class="inp pos-f" data-i="' + i + '" data-k="domaine">' + Object.keys(DOMAINES).map(function (d) { return '<option value="' + d + '"' + (p.domaine === d ? ' selected' : '') + '>' + DOMAINES[d] + '</option>'; }).join('') + '</select></td>' +
          '<td style="padding:4px"><select class="inp pos-f" data-i="' + i + '" data-k="heures"><option' + (p.heures === 40 ? ' selected' : '') + '>40</option><option' + (p.heures === 48 ? ' selected' : '') + '>48</option></select></td>' +
          '<td style="padding:4px"><input class="inp pos-f" data-i="' + i + '" data-k="taches" value="' + E(p.taches || '') + '" style="min-width:180px"></td>' +
          '<td style="padding:4px;color:var(--tx2)">' + (qui || '<span style="color:var(--tx3)">personne</span>') + '</td>' +
          '<td style="padding:4px"><button class="btn-sm danger" onclick="posSuppr(' + i + ')" ' + (qui ? 'disabled title="Retirez d\'abord ce poste aux employés"' : '') + ' style="padding:2px 8px">🗑</button></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><input class="inp" id="pos-new" placeholder="Nouveau poste" style="flex:1;min-width:150px"><button class="btn-sm" onclick="posAjouter()">+ Ajouter</button><button class="btn-sm gold" onclick="posEnregistrer()">Enregistrer les postes</button></div>' +
      '<div style="font-size:10.5px;color:var(--tx3);margin-top:4px">Renommer un poste le change pour tout le monde. Les heures servent au pointage des nouveaux employés ; les mots servent à proposer les bonnes personnes pour chaque étape de production.</div></details>';
    // filtre
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">' + [['', 'Tous']].concat(L.filter(function (p) { return window.empParPoste(p.id).length; }).map(function (p) { return [p.id, p.nom]; })).map(function (f) { return '<button class="stock-filter-chip' + (ST.filtre === f[0] ? ' active' : '') + '" onclick="posFiltre(\'' + E(f[0]) + '\')">' + E(f[1]) + '</button>'; }).join('') + '</div>';
    return h;
  }
  window.posOuvert = function (o) { ST.ouvert = o; };
  window.posFiltre = function (f) { ST.filtre = f; rendre(); };
  window.posAjouter = function () { var n = $('pos-new').value.trim(); if (!n) return; if (postes().some(function (p) { return N(p.nom) === N(n); })) return showToast('Ce poste existe déjà', 2500); postes().push({ id: 'p' + Date.now().toString(36), nom: n, domaine: 'production', heures: 40, taches: n }); ST.ouvert = true; save(); rendre(); };
  window.posSuppr = function (i) { var p = postes()[i]; if (!p || window.empParPoste(p.id).length) return; if (!confirm('Supprimer le poste « ' + p.nom + ' » ?')) return; postes().splice(i, 1); ST.ouvert = true; save(); rendre(); };
  window.posEnregistrer = function () {
    Array.prototype.forEach.call(document.querySelectorAll('.pos-f'), function (f) { var p = postes()[+f.getAttribute('data-i')], k = f.getAttribute('data-k'); if (!p) return; var v = f.value.trim(); if (k === 'heures') v = +v === 48 ? 48 : 40; if (k === 'nom' && !v) return; p[k] = v; });
    ST.ouvert = true; save(); showToast('Postes enregistrés ✓', 2000); rendre();
  };
  function rendre() { var p = $('page-employes'); if (p && p.classList.contains('active') && window.renderEmployes) window.renderEmployes(); }
  var _rend = window.renderEmployes;
  if (typeof _rend === 'function') window.renderEmployes = function () {
    var r = _rend.apply(this, arguments);
    var list = $('emp-list'); if (!list) return r;
    var box = $('pos-bloc'); if (!box) { box = document.createElement('div'); box.id = 'pos-bloc'; box.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:8px'; list.parentNode.insertBefore(box, list); }
    box.innerHTML = blocPostes();
    // badges sur les cartes (même ordre que DB.employes) + filtre
    Array.prototype.forEach.call(list.children, function (card, i) {
      var e = emps()[i]; if (!e) return;
      if (ST.filtre && idsDe(e).indexOf(ST.filtre) < 0) { card.style.display = 'none'; return; }
      var t = card.querySelector(':scope > div > div > div'); if (!t || card.querySelector('.pos-badges')) return;
      var b = document.createElement('div'); b.className = 'pos-badges'; b.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;margin:3px 0';
      b.innerHTML = idsDe(e).length ? idsDe(e).map(function (id) { return '<span style="font-size:10.5px;background:var(--s3);border:1px solid var(--gd);color:var(--gd2);border-radius:10px;padding:1px 8px">' + E(poste(id).nom) + '</span>'; }).join('') + (e.telephone ? '<span style="font-size:10.5px;color:var(--tx3)">📞 ' + E(e.telephone) + '</span>' : '')
        : '<button class="btn-sm" onclick="openModalEmploye(\'' + E(e.id) + '\')" style="padding:1px 8px;font-size:10px;color:var(--am2)">⚠ Donner un poste</button>';
      t.parentNode.insertBefore(b, t.nextSibling);
    });
    return r;
  };

  initEquipe();
})();
