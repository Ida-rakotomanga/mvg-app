/* MVG — Porteurs d'affaires (sources des commandes : pages ou comptes Facebook / Instagram — pas des employés).
   DB.porteurs = [{id, nom, type:'page'|'perso'|'', reseau:'facebook'|'instagram'|'deux'|'autre'|''}] ; commande.porteurId.
   Choix dans la fiche commande (obligatoire pour une nouvelle commande), badge dans la liste, page de statistiques. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof nav !== 'function') return;
  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var N = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); };
  var FM = function (n) { return typeof fmt === 'function' ? fmt(Math.round(n)) : Math.round(n) + ' Ar'; };
  var DIRECT = 'direct';
  var TYPES = { '': 'Type à préciser', page: 'Page', perso: 'Compte perso', revendeur: 'Revendeur', boutique: 'Boutique' };
  var RESEAUX = { '': 'Réseau à préciser', facebook: 'Facebook', instagram: 'Instagram', deux: 'Facebook + Insta', autre: 'Autre' };

  var BASE = [['fahendrena', 'Fahendrena Hope'], ['ida', 'Ida Rakotomanga'], ['faniry', 'Faniry Finaritra'], ['store', 'Store']];
  // Première version de la liste (Fahendrena / Hope / Fy) : on la remet à jour, sans perdre les commandes déjà attribuées
  function corriger() {
    var L = DB.porteurs; if (!Array.isArray(L) || !L.some(function (p) { return p.id === 'hope' || p.id === 'fy'; })) return;
    var remplace = { hope: 'fahendrena', fy: 'faniry' };
    (DB.commandes || []).forEach(function (c) { if (remplace[c.porteurId]) c.porteurId = remplace[c.porteurId]; });
    var nv = BASE.map(function (x) { var anc = L.find(function (p) { return p.id === x[0]; }) || L.find(function (p) { return remplace[p.id] === x[0]; }) || {}; return { id: x[0], nom: x[1], type: anc.type || '', reseau: anc.reseau || '' }; });
    DB.porteurs = nv.concat(L.filter(function (p) { return !remplace[p.id] && !BASE.some(function (x) { return x[0] === p.id; }); }));
    if (typeof save === 'function') save();
  }
  function liste() {
    if (!Array.isArray(DB.porteurs)) DB.porteurs = BASE.map(function (x) { return { id: x[0], nom: x[1], type: '', reseau: '' }; });
    return DB.porteurs;
  }
  function porteur(id) { return id === DIRECT ? { id: DIRECT, nom: 'Direct / autre', type: '', reseau: 'autre' } : liste().find(function (p) { return p.id === id; }); }
  function cmds() { return DB.commandes || []; }
  function cmd(id) { return cmds().find(function (c) { return String(c.id) === String(id); }); }
  function sousTitre(p) { return [p.type ? TYPES[p.type] : '', p.reseau && p.id !== DIRECT ? RESEAUX[p.reseau] : ''].filter(Boolean).join(' · '); }
  window.porNom = function (c) { var p = c && porteur(c.porteurId); return p ? p.nom : ''; };
  window.porBadge = function (c) {
    var n = window.porNom(c);
    return n ? '<span style="display:inline-block;margin-left:6px;font-size:9.5px;border:1px solid var(--br);border-radius:9px;padding:0 6px;color:var(--cy2,var(--tx2));vertical-align:middle" title="Porteur d\'affaire">📣 ' + E(n) + '</span>' : '';
  };
  function options(sel, vide) {
    return '<option value="">' + vide + '</option>' + liste().map(function (p) { var s = sousTitre(p); return '<option value="' + E(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + E(p.nom) + (s ? ' (' + E(s) + ')' : '') + '</option>'; }).join('') +
      '<option value="' + DIRECT + '"' + (sel === DIRECT ? ' selected' : '') + '>Direct / autre (bouche-à-oreille…)</option><option value="__nouveau">+ Nouveau porteur / revendeur…</option>';
  }

  function creer(nom, type) {
    nom = String(nom || '').trim(); if (!nom) return null;
    var ex = liste().find(function (p) { return N(p.nom) === N(nom); }); if (ex) return ex;
    var p = { id: 'po' + Date.now().toString(36) + liste().length, nom: nom, type: type || '', reseau: '' }; liste().push(p); save(); return p;
  }
  // « + Nouveau porteur » dans une liste déroulante : on demande le nom et on le choisit
  function choisirNouveau(s, vide) {
    if (s.value !== '__nouveau') return true;
    var p = creer(prompt('Nom du nouveau porteur ou revendeur (page, compte, boutique…) :', ''));
    s.innerHTML = options(p ? p.id : '', vide);
    return !!p;
  }
  // Anciennes commandes (avant les porteurs) : Fahendrena Hope par défaut, modifiable
  function anciennes() {
    if (DB.porteursDefautFait || !cmds().length || !porteur('fahendrena')) return;
    cmds().forEach(function (c) { if (!c.porteurId) c.porteurId = 'fahendrena'; });
    DB.porteursDefautFait = true; save();
  }

  // ── Fiche commande ──
  var _auto = false;
  function champ() {
    if ($('cmd-porteur')) return;
    var ph = $('cmd-phone') && $('cmd-phone').closest('.fg'); if (!ph) return;
    var d = document.createElement('div'); d.className = 'fg full';
    d.innerHTML = '<label class="lbl">📣 Porteur d\'affaire (d\'où vient la commande) *</label><select class="inp" id="cmd-porteur"></select><div id="cmd-porteur-aide" style="font-size:10.5px;color:var(--tx3);margin-top:2px"></div>';
    ph.parentNode.insertBefore(d, ph.nextSibling);
    $('cmd-porteur').onchange = function () { choisirNouveau(this, '— Choisir —'); _auto = false; $('cmd-porteur-aide').textContent = ''; this.style.borderColor = ''; };
    if ($('cmd-client')) $('cmd-client').addEventListener('blur', function () { setTimeout(proposer, 200); });
    if ($('cmd-client-select')) $('cmd-client-select').addEventListener('change', function () { setTimeout(proposer, 50); });
  }
  // Client déjà venu : on propose le porteur de sa dernière commande (modifiable)
  function proposer() {
    var s = $('cmd-porteur'); if (!s || ($('cmd-edit-id') || {}).value || (s.value && !_auto)) return;
    var nom = N(($('cmd-client') || {}).value), der = null;
    if (nom) cmds().forEach(function (c) { if (c.porteurId && N(c.client) === nom && (!der || String(c.date || '') >= String(der.date || ''))) der = c; });
    if (der) { s.value = der.porteurId; _auto = true; $('cmd-porteur-aide').textContent = 'Proposé : ce client est venu par « ' + window.porNom(der) + ' » la dernière fois.'; }
    else if (_auto) { s.value = ''; _auto = false; $('cmd-porteur-aide').textContent = ''; }
  }
  function remplir(c) {
    champ(); var s = $('cmd-porteur'); if (!s) return;
    s.innerHTML = options(c ? c.porteurId || '' : '', '— Choisir —'); s.style.borderColor = ''; _auto = false; $('cmd-porteur-aide').textContent = '';
  }
  function wrap(nom, apres) {
    var f = window[nom]; if (typeof f !== 'function') return;
    window[nom] = function () { var r = f.apply(this, arguments); try { apres.apply(this, arguments); } catch (e) { console.error(e); } return r; };
  }
  wrap('editCommande', function (id) { remplir(cmd(id)); });
  wrap('dupliquerCommande', function (id) { remplir(cmd(id)); });
  var plus = document.querySelector("[onclick=\"openModal('modal-commande')\"]");
  if (plus) plus.addEventListener('click', function () { remplir(null); });

  var _sc = window.saveCommande;
  if (typeof _sc === 'function') window.saveCommande = function () {
    var s = $('cmd-porteur'), id = ($('cmd-edit-id') || {}).value || '', val = s ? s.value : '', avant = id ? cmd(id) : null, n = cmds().length, last = cmds()[n - 1];
    if (s && !id && !val && (($('cmd-client') || {}).value || '').trim()) {
      s.style.borderColor = 'var(--rd2)'; s.scrollIntoView({ block: 'center' });
      $('cmd-porteur-aide').textContent = '⚠ Indiquez le porteur d\'affaire avant d\'enregistrer (ou « Direct / autre »).';
      if (typeof showToast === 'function') showToast('📣 Choisissez le porteur d\'affaire', 3000);
      return;
    }
    var r = _sc.apply(this, arguments);
    try {
      var apres = id ? cmd(id) : (cmds().length > n ? cmds()[cmds().length - 1] : null);
      if (apres && (apres !== avant || !id) && apres !== last) {
        var v = val || (avant && avant.porteurId) || '';
        if (v) apres.porteurId = v; else delete apres.porteurId;
        save();
      }
    } catch (e) { console.error(e); }
    return r;
  };

  // ── Page statistiques ──
  var ST = { periode: 'tout', ouvert: false, voir: '', nb: 20 };
  function dansPeriode(c) {
    var d = String(c.date || c.createdAt || ''), a = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10);
    return ST.periode === 'mois' ? d.indexOf(a.slice(0, 7)) === 0 : ST.periode === 'annee' ? d.indexOf(a.slice(0, 4)) === 0 : true;
  }
  function stats() {
    var marges = {}; try { getMargeNette('').detail.forEach(function (x) { if (x.type === 'commande') marges[x.id] = x.margeBrute; }); } catch (e) { }
    var premier = {}; cmds().filter(function (c) { return c.statut !== 'cancelled'; }).sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); }).forEach(function (c) { var k = N(c.client); if (k && !premier[k]) premier[k] = c; });
    var L = liste().map(function (p) { return p.id; }).concat([DIRECT, '']), par = {};
    L.forEach(function (id) { par[id] = { id: id, n: 0, ca: 0, paye: 0, marge: 0, nMarge: 0, nouveaux: 0, annul: 0 }; });
    cmds().filter(dansPeriode).forEach(function (c) {
      var x = par[porteur(c.porteurId) ? c.porteurId : ''];
      if (c.statut === 'cancelled') { x.annul++; return; }
      x.n++; x.ca += c.montant || 0; x.paye += Math.min(c.montant || 0, c.acompte || 0);
      if (marges[c.id] !== undefined) { x.marge += marges[c.id]; x.nMarge++; }
      if (premier[N(c.client)] === c) x.nouveaux++;
    });
    return L.map(function (id) { return par[id]; });
  }
  var nomDe = function (id) { return id ? porteur(id).nom : '⚠ Non renseigné'; };
  window.renderPorteurs = function () {
    var root = $('por-root'); if (!root) return;
    var S = stats(), connus = S.filter(function (x) { return x.id; }).sort(function (a, b) { return b.ca - a.ca || b.n - a.n; });
    var tot = S.reduce(function (s, x) { return s + x.ca; }, 0), totN = S.reduce(function (s, x) { return s + x.n; }, 0), sans = S[S.length - 1];
    var avec = connus.filter(function (x) { return x.n; }), meilleurCA = avec[0], plusCmd = avec.slice().sort(function (a, b) { return b.n - a.n; })[0], plusNv = avec.slice().sort(function (a, b) { return b.nouveaux - a.nouveaux; })[0];
    var kpi = function (c, l, v, sub) { return '<div class="kpi ' + c + '" style="cursor:default"><div class="kpi-label">' + l + '</div><div class="kpi-val ' + c + '" style="font-size:18px">' + v + '</div><div class="kpi-sub">' + sub + '</div></div>'; };
    var h = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' + [['mois', 'Ce mois'], ['annee', 'Cette année'], ['tout', 'Tout']].map(function (p) { return '<button class="stock-filter-chip' + (ST.periode === p[0] ? ' active' : '') + '" onclick="porPeriode(\'' + p[0] + '\')">' + p[1] + '</button>'; }).join('') + '<button class="btn-sm gold" style="margin-left:auto" onclick="porNouveau()">+ Nouveau porteur / revendeur</button><button class="btn-sm" onclick="porCsv()">⬇ Excel</button></div>';
    h += '<div class="kpi-grid">' + kpi('gd', '🏆 Meilleur chiffre', meilleurCA ? E(nomDe(meilleurCA.id)) : '—', meilleurCA ? FM(meilleurCA.ca) : 'aucune commande') +
      kpi('cy', '📦 Plus de commandes', plusCmd ? E(nomDe(plusCmd.id)) : '—', plusCmd ? plusCmd.n + ' commande(s)' : '') +
      kpi('gr', '🆕 Plus de nouveaux clients', plusNv && plusNv.nouveaux ? E(nomDe(plusNv.id)) : '—', plusNv && plusNv.nouveaux ? plusNv.nouveaux + ' nouveau(x)' : '') +
      kpi(sans.n ? 'am' : 'gr', 'Sans porteur', sans.n, sans.n ? 'à compléter ci-dessous' : 'tout est renseigné') + '</div>';
    var td = 'padding:6px;border-top:1px solid var(--br)', num = td + ';text-align:right;white-space:nowrap';
    h += '<div class="card" style="padding:10px 12px;margin-top:8px"><b>Classement des canaux</b><div class="table-wrap" style="overflow-x:auto;margin-top:6px"><table style="width:100%;border-collapse:collapse;font-size:12px;min-width:720px"><thead><tr style="color:var(--tx3);font-size:10px;text-transform:uppercase;text-align:left">' +
      ['Porteur', 'Commandes', 'Chiffre d\'affaires', 'Part', 'Panier moyen', 'Encaissé', 'Marge brute (soldées)', 'Nouveaux clients', 'Annulées'].map(function (t, i) { return '<th style="padding:4px 6px' + (i ? ';text-align:right' : '') + '">' + t + '</th>'; }).join('') + '</tr></thead><tbody>' +
      connus.concat(sans.n || sans.annul ? [sans] : []).map(function (x) {
        var p = x.id ? porteur(x.id) : null, part = tot ? Math.round(x.ca / tot * 100) : 0;
        return '<tr><td style="' + td + ';min-width:170px"><b style="cursor:pointer;text-decoration:underline dotted" onclick="porVoir(\'' + E(x.id || '-') + '\')">' + E(nomDe(x.id)) + '</b>' + (p && sousTitre(p) ? ' <span style="color:var(--tx3);font-size:10px">' + E(sousTitre(p)) + '</span>' : '') + '<div style="height:5px;background:var(--s3);border-radius:3px;margin-top:3px"><div style="height:100%;width:' + part + '%;background:var(--gd);border-radius:3px"></div></div></td>' +
          '<td style="' + num + '">' + x.n + '</td><td style="' + num + ';font-weight:700">' + FM(x.ca) + '</td><td style="' + num + '">' + part + ' %</td><td style="' + num + '">' + (x.n ? FM(x.ca / x.n) : '—') + '</td><td style="' + num + ';color:var(--gr3)">' + FM(x.paye) + '</td><td style="' + num + '">' + (x.nMarge ? FM(x.marge) : '—') + '</td><td style="' + num + '">' + x.nouveaux + '</td><td style="' + num + '">' + x.annul + '</td></tr>';
      }).join('') + '<tr style="font-weight:700"><td style="' + td + '">Total</td><td style="' + num + '">' + totN + '</td><td style="' + num + '">' + FM(tot) + '</td><td style="' + td + '" colspan="6"></td></tr></tbody></table></div></div>';
    // commandes d'un porteur : changer la source
    if (ST.voir) {
      var vid = ST.voir === '-' ? '' : ST.voir, LC = cmds().filter(function (c) { return (porteur(c.porteurId) ? c.porteurId : '') === vid && dansPeriode(c); }).slice().reverse();
      h += '<div class="card" id="por-voir" style="padding:10px 12px;margin-top:8px;border-color:var(--gd)"><div style="display:flex;justify-content:space-between;gap:8px"><b>Commandes de ' + E(nomDe(vid)) + ' (' + LC.length + ')</b><button class="btn-sm" onclick="porVoir(\'\')">Fermer</button></div><div style="font-size:10.5px;color:var(--tx3)">Changez le porteur dans la liste : c\'est enregistré tout de suite.</div>' +
        LC.slice(0, ST.nb).map(function (c) { return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--br);padding:5px 0;margin-top:4px;font-size:12px"><span style="flex:1;min-width:170px">#' + E(c.id) + ' <b>' + E(c.client || '') + '</b> · ' + E(c.date || '') + ' · ' + FM(c.montant || 0) + '</span><select class="inp por-assign" data-id="' + E(c.id) + '" style="width:auto;max-width:100%">' + options(vid, '— Choisir —') + '</select></div>'; }).join('') +
        (LC.length > ST.nb ? '<button class="btn-sm" style="margin-top:6px" onclick="porPlus()">Voir plus (' + (LC.length - ST.nb) + ')</button>' : '') + '</div>';
    }
    // par réseau et par type
    var groupe = function (cle, libs) {
      var g = {}; connus.forEach(function (x) { if (!x.n || x.id === DIRECT) return; var k = porteur(x.id)[cle] || ''; g[k] = g[k] || { n: 0, ca: 0 }; g[k].n += x.n; g[k].ca += x.ca; });
      return Object.keys(g).map(function (k) { return '<div style="display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--br);padding:4px 0"><span>' + E(libs[k]) + '</span><span>' + g[k].n + ' cmd · <b>' + FM(g[k].ca) + '</b></span></div>'; }).join('') || '<div style="color:var(--tx3)">Pas encore de données.</div>';
    };
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-top:8px;font-size:12px"><div class="card" style="padding:10px 12px"><b>Par réseau</b>' + groupe('reseau', RESEAUX) + '</div><div class="card" style="padding:10px 12px"><b>Page ou compte perso</b>' + groupe('type', TYPES) + '</div></div>';
    // commandes à compléter
    var aFaire = cmds().filter(function (c) { return c.statut !== 'cancelled' && !porteur(c.porteurId) && dansPeriode(c); }).slice().reverse();
    if (aFaire.length) h += '<div class="card" style="padding:10px 12px;margin-top:8px;border-color:var(--am2)"><b>✍ Commandes sans porteur (' + aFaire.length + ')</b> <span style="font-size:10.5px;color:var(--tx3)">choisissez, c\'est enregistré tout de suite</span>' +
      aFaire.slice(0, 40).map(function (c) { return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--br);padding:5px 0;margin-top:4px;font-size:12px"><span style="flex:1;min-width:170px">#' + E(c.id) + ' <b>' + E(c.client || '') + '</b> · ' + E(c.date || '') + ' · ' + FM(c.montant || 0) + '</span><select class="inp por-assign" data-id="' + E(c.id) + '" style="width:auto;max-width:100%">' + options('', '— Choisir —') + '</select></div>'; }).join('') +
      (aFaire.length > 40 ? '<div style="color:var(--tx3);font-size:11px">+ ' + (aFaire.length - 40) + ' autres (elles apparaîtront au fur et à mesure).</div>' : '') + '</div>';
    // gestion de la liste
    h += '<details class="card" style="padding:10px 12px;margin-top:8px"' + (ST.ouvert ? ' open' : '') + ' ontoggle="porOuvert(this.open)"><summary style="cursor:pointer;font-weight:700">⚙ Mes porteurs d\'affaires (' + liste().length + ')</summary>' +
      liste().map(function (p, i) {
        var utilise = cmds().some(function (c) { return c.porteurId === p.id; });
        var sel = function (k, libs) { return '<select class="inp por-f" data-i="' + i + '" data-k="' + k + '" style="width:auto">' + Object.keys(libs).map(function (v) { return '<option value="' + v + '"' + (p[k] === v ? ' selected' : '') + '>' + libs[v] + '</option>'; }).join('') + '</select>'; };
        return '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><input class="inp por-f" data-i="' + i + '" data-k="nom" value="' + E(p.nom) + '" style="flex:1;min-width:150px">' + sel('type', TYPES) + sel('reseau', RESEAUX) + '<button class="btn-sm danger" onclick="porSuppr(' + i + ')"' + (utilise ? ' disabled title="Utilisé par des commandes"' : '') + '>🗑</button></div>';
      }).join('') + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><input class="inp" id="por-new" placeholder="Nouvelle page ou nouveau compte" style="flex:1;min-width:150px"><button class="btn-sm" onclick="porAjouter()">+ Ajouter</button><button class="btn-sm gold" onclick="porEnregistrer()">Enregistrer</button></div></details>';
    root.innerHTML = h;
    Array.prototype.forEach.call(root.querySelectorAll('.por-assign'), function (s) { s.onchange = function () { if (!choisirNouveau(s, '— Choisir —')) return; var c = cmd(s.getAttribute('data-id')); if (c && s.value) { c.porteurId = s.value; save(); window.renderPorteurs(); } }; });
  };
  window.porVoir = function (id) { ST.voir = id; ST.nb = 20; window.renderPorteurs(); var v = $('por-voir'); if (v) v.scrollIntoView({ block: 'nearest' }); };
  window.porPlus = function () { ST.nb += 40; window.renderPorteurs(); };
  window.porNouveau = function () {
    var nom = prompt('Nom du nouveau porteur ou revendeur :', ''); if (!nom || !nom.trim()) return;
    var deja = liste().some(function (p) { return N(p.nom) === N(nom); }); if (deja) return showToast('Ce porteur existe déjà', 2500);
    var rev = confirm('Est-ce un REVENDEUR ?\n\nOK = revendeur · Annuler = page ou compte (à préciser ensuite)');
    creer(nom, rev ? 'revendeur' : ''); ST.ouvert = true; showToast('📣 « ' + nom.trim() + ' » ajouté', 2500); window.renderPorteurs();
  };
  window.porPeriode = function (p) { ST.periode = p; window.renderPorteurs(); };
  window.porOuvert = function (o) { ST.ouvert = o; };
  window.porAjouter = function () {
    var n = $('por-new').value.trim(); if (!n) return;
    if (liste().some(function (p) { return N(p.nom) === N(n); })) return showToast('Ce porteur existe déjà', 2500);
    liste().push({ id: 'po' + Date.now().toString(36), nom: n, type: '', reseau: '' }); ST.ouvert = true; save(); window.renderPorteurs();
  };
  window.porSuppr = function (i) { var p = liste()[i]; if (!p || !confirm('Supprimer « ' + p.nom + ' » ?')) return; liste().splice(i, 1); ST.ouvert = true; save(); window.renderPorteurs(); };
  window.porEnregistrer = function () {
    Array.prototype.forEach.call(document.querySelectorAll('.por-f'), function (f) { var p = liste()[+f.getAttribute('data-i')], k = f.getAttribute('data-k'); if (p && !(k === 'nom' && !f.value.trim())) p[k] = f.value.trim(); });
    ST.ouvert = true; save(); showToast('Porteurs enregistrés ✓', 2000); window.renderPorteurs();
  };
  window.porCsv = function () {
    var q = function (v) { v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['Porteur', 'Type', 'Réseau', 'Commandes', 'Chiffre d\'affaires', 'Encaissé', 'Marge brute soldées', 'Nouveaux clients', 'Annulées']].concat(stats().map(function (x) { var p = x.id ? porteur(x.id) : {}; return [nomDe(x.id), p.type ? TYPES[p.type] : '', p.reseau ? RESEAUX[p.reseau] : '', x.n, Math.round(x.ca), Math.round(x.paye), Math.round(x.marge), x.nouveaux, x.annul]; }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'porteurs_' + ST.periode + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  };

  corriger();
  anciennes();
  // ── Menu et page ──
  var ref = document.querySelector('.sb-btn[onclick*="\'clients\'"]');
  if (ref) { var b = document.createElement('button'); b.className = 'sb-btn'; b.setAttribute('onclick', "nav('porteurs',this)"); b.innerHTML = '<span class="ic">📣</span>Porteurs d\'affaires'; ref.parentNode.insertBefore(b, ref.nextSibling); }
  var p = document.createElement('div'); p.className = 'page'; p.id = 'page-porteurs';
  p.innerHTML = '<div class="sh"><span class="sh-title">📣 Porteurs d\'affaires — canaux de vente</span></div><div id="por-root"></div>';
  $('page-commandes').parentNode.appendChild(p);
  if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES.porteurs = 'Porteurs d\'affaires';
  if (typeof RENDERS !== 'undefined') RENDERS.porteurs = window.renderPorteurs;
  if (typeof renderCommandes === 'function' && $('page-commandes').classList.contains('active')) renderCommandes();
})();
