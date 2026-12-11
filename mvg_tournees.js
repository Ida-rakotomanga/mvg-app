/* MVG — Tournées du coursier : quartier + créneau dans la commande, ordre de passage automatique
   (retards d'abord, puis créneaux, regroupés par proximité), feuille WhatsApp, itinéraire Google Maps,
   suivi horodaté (livré / encaissé / absent), retour du coursier (argent, frais), historique et coût par zone. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof nav !== 'function') return;
  var E = _rlEsc;
  function $(id) { return document.getElementById(id); }
  function cmd(id) { return DB.commandes.find(function (c) { return c.id === id; }); }
  function N(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

  // Quartiers de Tana — position approximative (sert seulement à regrouper les livraisons proches)
  var QUARTIERS = {
    'Analakely': [-18.905, 47.525], 'Antaninarenina': [-18.910, 47.527], 'Ambatonakanga': [-18.911, 47.529], 'Isoraka': [-18.913, 47.523], 'Ambohijatovo': [-18.909, 47.530],
    'Tsaralalana': [-18.905, 47.521], 'Behoririka': [-18.900, 47.527], 'Antanimena': [-18.898, 47.522], 'Andravoahangy': [-18.893, 47.533], 'Ankadifotsy': [-18.897, 47.535],
    'Ankorondrano': [-18.880, 47.522], 'Andraharo': [-18.887, 47.509], 'Ivandry': [-18.875, 47.533], 'Analamahitsy': [-18.866, 47.553], 'Ambatobe': [-18.873, 47.566],
    'Ampasampito': [-18.892, 47.553], 'Ankatso': [-18.917, 47.557], 'Ambohipo': [-18.925, 47.556], 'Ambanidia': [-18.920, 47.538], 'Ambohimiandra': [-18.910, 47.540],
    'Mahamasina': [-18.920, 47.522], 'Anosy': [-18.921, 47.517], 'Ampefiloha': [-18.915, 47.511], 'Isotry': [-18.910, 47.509], '67 Ha': [-18.899, 47.508],
    'Andavamamba': [-18.913, 47.503], 'Anosibe': [-18.932, 47.505], 'Ankadimbahoaka': [-18.944, 47.527], 'Tanjombato': [-18.962, 47.526], 'Andoharanofotsy': [-18.983, 47.533],
    'Ambohimanarina': [-18.873, 47.508], 'Talatamaty': [-18.835, 47.474], 'Ivato': [-18.800, 47.480], 'Itaosy': [-18.920, 47.475], 'Ambohidratrimo': [-18.830, 47.440],
    'Ambohimangakely': [-18.895, 47.600], 'Alarobia': [-18.880, 47.515], 'Antsahavola': [-18.905, 47.532], 'Faravohitra': [-18.903, 47.530], 'Soarano': [-18.903, 47.519]
  };
  var HORS = 'Hors Tana / taxi-brousse';
  QUARTIERS['Ambodivona'] = [-18.891, 47.531];
  // Régions de Madagascar → chef-lieu et direction (quelle gare routière de Tana)
  var REGIONS = {
    'Analamanga': { ville: 'Antananarivo (province)', dir: 'nord' }, 'Vakinankaratra': { ville: 'Antsirabe', dir: 'sud' }, 'Itasy': { ville: 'Miarinarivo', dir: 'sud' }, 'Bongolava': { ville: 'Tsiroanomandidy', dir: 'sud' },
    'Amoron\'i Mania': { ville: 'Ambositra', dir: 'sud' }, 'Haute Matsiatra': { ville: 'Fianarantsoa', dir: 'sud' }, 'Vatovavy': { ville: 'Mananjary', dir: 'sud' }, 'Fitovinany': { ville: 'Manakara', dir: 'sud' },
    'Ihorombe': { ville: 'Ihosy', dir: 'sud' }, 'Atsimo-Atsinanana': { ville: 'Farafangana', dir: 'sud' }, 'Atsimo-Andrefana': { ville: 'Toliara', dir: 'sud' }, 'Androy': { ville: 'Ambovombe', dir: 'sud' },
    'Anosy': { ville: 'Taolagnaro (Fort-Dauphin)', dir: 'sud' }, 'Menabe': { ville: 'Morondava', dir: 'sud' }, 'Melaky': { ville: 'Maintirano', dir: 'nord' }, 'Boeny': { ville: 'Mahajanga', dir: 'nord' },
    'Sofia': { ville: 'Antsohihy', dir: 'nord' }, 'Betsiboka': { ville: 'Maevatanana', dir: 'nord' }, 'Diana': { ville: 'Antsiranana (Diego)', dir: 'nord' }, 'Sava': { ville: 'Sambava', dir: 'nord' },
    'Alaotra-Mangoro': { ville: 'Ambatondrazaka', dir: 'est' }, 'Atsinanana': { ville: 'Toamasina (Tamatave)', dir: 'est' }, 'Analanjirofo': { ville: 'Fénérive-Est', dir: 'est' }
  };
  var DIRS = { sud: 'Gare routière Sud / Ouest', nord: 'Gare routière Nord', est: 'Gare routière Est' };
  function regionDe(s) {
    var k = N(s); if (!k) return null;
    var r = Object.keys(REGIONS).find(function (n) { return N(n) === k || N(REGIONS[n].ville) === k || N(REGIONS[n].ville).split(' ')[0] === k.split(' ')[0] && k.length >= 4; });
    return r ? { nom: r, ville: REGIONS[r].ville, dir: REGIONS[r].dir } : null;
  }
  function gareDe(c) { var r = regionDe(c.region), d = r ? r.dir : 'sud'; return { dir: d, nom: DIRS[d], quartier: T().gares[d] }; }
  function depot(c) {
    if (c.livraison === 'livraison_region') { var g = gareDe(c); return g.nom + ' (' + g.quartier + ')'; }
    if (c.livraison === 'envoi_postal') return 'bureau de poste (' + T().poste + ')';
    return '';
  }
  // Nom de la destination, pour l'affichage
  function dest(c) {
    if (c.livraison === 'livraison_region') { var r = regionDe(c.region); return '🚌 ' + (c.region || 'région ?') + (r && N(r.nom) !== N(c.region) ? ' (' + r.nom + ')' : '') + ' → ' + depot(c); }
    if (c.livraison === 'envoi_postal') return '✉ ' + (c.region || 'ville ?') + ' → ' + depot(c);
    return zoneCmd(c) || (memo(c) || {}).zone || '';
  }

  function T() {
    var t = DB.tournees || (DB.tournees = {});
    t.coursier = t.coursier || { nom: '', tel: '' };
    if (!t.coursier.nom && window.empParPoste) { var ec = empParPoste('coursier')[0]; if (ec) t.coursier = { nom: ec.nom, tel: ec.telephone || '' }; }
    t.atelier = t.atelier || 'Analakely'; t.depart = t.depart || '08:30';
    t.zones = t.zones || []; t.liste = t.liste || []; t.plans = t.plans || {}; t.clients = t.clients || {}; t.tarifs = t.tarifs || {};
    t.gares = t.gares || { sud: 'Anosibe', nord: 'Ambodivona', est: 'Ampasampito' }; t.poste = t.poste || 'Antaninarenina'; t.fraisRegions = t.fraisRegions || {}; t.ordre = t.ordre || 'rapide';
    return t;
  }
  function zonesTout() {
    var L = Object.keys(QUARTIERS).map(function (n) { return { nom: n, pos: QUARTIERS[n] }; });
    T().zones.forEach(function (z) { var p = z.proche && QUARTIERS[z.proche]; L.push({ nom: z.nom, pos: p || null, ajout: true, proche: z.proche || '' }); });
    return L.sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); });
  }
  function zoneDe(nom) { var k = N(nom); return k ? zonesTout().find(function (z) { return N(z.nom) === k; }) : null; }
  // Quartier cité dans un texte (adresse, notes) — le plus long d'abord (« 67 Ha » avant « Ha »)
  function detecter(txt) {
    var s = ' ' + N(txt) + ' '; if (!s.trim()) return '';
    var z = zonesTout().slice().sort(function (a, b) { return b.nom.length - a.nom.length; }).find(function (z) { return s.indexOf(' ' + N(z.nom) + ' ') >= 0; });
    return z ? z.nom : '';
  }
  // Coordonnées dans un lien Google Maps / texte « -18.9,47.5 »
  function coords(lien) {
    var m = String(lien || '').match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
    return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
  }
  function zoneCmd(c) {
    if (c.livraison === 'livraison_region') return gareDe(c).quartier;
    if (c.livraison === 'envoi_postal') return T().poste;
    return c.zone || detecter((c.adresse || '') + ' ' + (c.notes || ''));
  }
  function cleClient(c) { return c.clientId || N(c.client); }
  function memo(c) { var k = cleClient(c); return k ? T().clients[k] : null; }
  function pos(c) {
    if (c.livraison === 'livraison_region' || c.livraison === 'envoi_postal') { var zz = zoneDe(zoneCmd(c)); return zz && zz.pos ? { p: zz.pos, precis: true, depot: true } : null; }
    if (c.geo && c.geo.length === 2) return { p: c.geo, precis: true };
    var p = coords(c.lienLoc) || coords(c.adresse); if (p) return { p: p, precis: true };
    var z = zoneDe(zoneCmd(c)); if (z && z.pos) return { p: z.pos, precis: false };
    var m = memo(c); if (m && m.geo) return { p: m.geo, precis: true, memo: true };
    z = m && zoneDe(m.zone); return z && z.pos ? { p: z.pos, precis: false, memo: true } : null;
  }
  // Distances par la route (OSRM, gratuit) mémorisées sur l'appareil ; sinon estimation à vol d'oiseau × 1,4
  var KR = 'mvg_routes', ROUTES = (function () { try { return JSON.parse(localStorage.getItem(KR) || '{}') || {}; } catch (e) { return {}; } })();
  function cp(p) { return p[0].toFixed(4) + ',' + p[1].toFixed(4); }
  function dist(a, b) { var k = cp(a) + '|' + cp(b); return ROUTES[k] !== undefined ? ROUTES[k] : km(a, b); }
  function connue(a, b) { return ROUTES[cp(a) + '|' + cp(b)] !== undefined; }
  function garderRoutes() { try { var k = Object.keys(ROUTES); if (k.length > 6000) k.slice(0, k.length - 6000).forEach(function (x) { delete ROUTES[x]; }); localStorage.setItem(KR, JSON.stringify(ROUTES)); } catch (e) {} }
  var _osrm = false, _panne = 0;   // service indisponible : on réessaie au plus toutes les 5 minutes
  function osrmOk() { return navigator.onLine && Date.now() - _panne > 300000; }
  function chargerDistances(P, fini) {
    if (_osrm || !osrmOk()) return;
    var U = []; P.forEach(function (p) { if (!U.some(function (q) { return cp(q) === cp(p); })) U.push(p); });
    if (U.length < 2 || U.length > 80) return;
    var manque = U.some(function (a) { return U.some(function (b) { return a !== b && !connue(a, b); }); }); if (!manque) return;
    _osrm = true;
    fetch('https://router.project-osrm.org/table/v1/driving/' + U.map(function (p) { return p[1].toFixed(5) + ',' + p[0].toFixed(5); }).join(';') + '?annotations=distance')
      .then(function (r) { return r.json(); }).then(function (j) {
        (j.distances || []).forEach(function (row, i) { row.forEach(function (d, k) { if (i !== k && d !== null) ROUTES[cp(U[i]) + '|' + cp(U[k])] = Math.round(d / 100) / 10; }); });
        garderRoutes(); _osrm = false; if (fini) fini();
      }).catch(function () { _osrm = false; _panne = Date.now(); });
  }
  function km(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(h)) * 1.4;   // × 1,4 : les rues ne vont pas en ligne droite
  }
  var VITESSE = 15, ARRET = 10;   // km/h en ville (embouteillages), minutes par livraison
  function hm(min) { min = Math.round(min); return String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
  function mn(h) { var m = String(h || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }
  function dPlus(d, n) { var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return localISO(x); }
  function telWa(t) { var d = String(t || '').replace(/\D/g, ''); if (!d) return ''; if (d.indexOf('261') === 0) return d; if (d.charAt(0) === '0') return '261' + d.slice(1); return d.length === 9 ? '261' + d : d; }
  function reste(c) { return Math.max(0, (c.montant || 0) - (c.acompte || 0)); }

  // ── Livraisons du jour ──
  var LIVREES = { delivered: 1, soldee: 1, cancelled: 1 };
  function aLivrer(c) { return !LIVREES[c.statut] && c.livraison !== 'retrait'; }
  function candidats(D) {
    var pl = T().plans[D] || {}, aj = pl.ajout || [], re = pl.retire || [];
    var dues = DB.commandes.filter(function (c) { return aLivrer(c) && c.dateLivraison && c.dateLivraison <= D; });
    var pretes = dues.filter(function (c) { return (c.statut === 'ready' || c.statut === 'shipped' || aj.indexOf(c.id) >= 0) && re.indexOf(c.id) < 0; });
    aj.forEach(function (id) { var c = cmd(id); if (c && aLivrer(c) && pretes.indexOf(c) < 0 && re.indexOf(id) < 0) pretes.push(c); });
    var pasPretes = dues.filter(function (c) { return pretes.indexOf(c) < 0 && re.indexOf(c.id) < 0; });
    var autres = DB.commandes.filter(function (c) { return aLivrer(c) && pretes.indexOf(c) < 0 && pasPretes.indexOf(c) < 0; });
    return { pretes: pretes, pasPretes: pasPretes, retirees: re.map(cmd).filter(Boolean), autres: autres };
  }
  function palier(c, D) {
    if (c.dateLivraison && c.dateLivraison < D) return 0;   // en retard
    var a = mn(c.creneauA), d = mn(c.creneauDe);
    if (a !== null && a <= 12 * 60) return 1;              // à livrer le matin
    if (a !== null || d !== null) return 2;                 // créneau l'après-midi
    return 3;                                               // sans heure
  }
  // Ordre : les retards d'abord (au plus proche), puis au fil de l'heure : un créneau qui va se fermer passe devant,
  // on évite d'attendre l'ouverture d'un créneau s'il y a une livraison sans heure à faire entre-temps, sinon au plus proche.
  function ordonner(L, D, ordreManuel) {
    var at = (zoneDe(T().atelier) || {}).pos || QUARTIERS.Analakely, ici = at, res = [], reste_ = L.slice();
    var t = T(), h = mn(t.depart) || 510;
    if (D === today()) { var now = new Date(); h = Math.max(h, now.getHours() * 60 + now.getMinutes()); }
    var dep = h, total = 0;
    function aller(c) {
      var p = pos(c), d = p ? dist(ici, p.p) : 3; total += d; h += d / VITESSE * 60;
      var de = mn(c.creneauDe), a = mn(c.creneauA), attente = de !== null && h < de ? de - h : 0;
      h += attente; var arr = h; h += ARRET; if (p) ici = p.p;
      res.push({ c: c, n: res.length + 1, eta: hm(arr), retard: a !== null && arr > a, enRetard: palier(c, D) === 0, pos: p, attente: attente });
    }
    function prendre(i) { return reste_.splice(i, 1)[0]; }
    (ordreManuel || []).forEach(function (id) { var i = reste_.findIndex(function (c) { return c.id === id; }); if (i >= 0) aller(prendre(i)); });
    var mode = T().ordre;
    if (mode === 'proche' || mode === 'loin') {   // retards d'abord, puis par distance depuis l'atelier
      var dA = function (c) { var p = pos(c); return p ? dist(at, p.p) : 99; };
      reste_.sort(function (x, y) { var r = (palier(x, D) === 0 ? 0 : 1) - (palier(y, D) === 0 ? 0 : 1); return r || (mode === 'proche' ? dA(x) - dA(y) : dA(y) - dA(x)); });
      while (reste_.length) aller(prendre(0));
    }
    while (reste_.length) {
      var best = -1, bs = Infinity;
      reste_.forEach(function (c, i) {
        var p = pos(c), tt = (p ? dist(ici, p.p) : 3) / VITESSE * 60, arr = h + tt, de = mn(c.creneauDe), a = mn(c.creneauA);
        var s = tt + (de !== null && arr < de ? (de - arr) * 2 : 0);          // attendre coûte cher
        if (palier(c, D) === 0) s -= 10000;                                       // retard : tout de suite
        else if (a !== null) { var marge = a - arr; s += marge < 45 ? -5000 + marge : marge > 180 ? 30 : 0; }   // créneau qui se ferme bientôt
        if (s < bs) { bs = s; best = i; }
      });
      aller(prendre(best));
    }
    var retourKm = dist(ici, at); total += retourKm;
    return { arrets: res, depart: hm(dep), retour: hm(h + retourKm / VITESSE * 60), km: Math.round(total * 10) / 10 };
  }

  // ── Coût moyen d'une livraison (historique) ──
  function couts() {
    var parZ = {}, n = 0, tot = 0;
    T().liste.forEach(function (tr) {
      if (!tr.retour) return;
      var liv = tr.arrets.filter(function (a) { return a.etat === 'livre'; }); if (!liv.length) return;
      var f = (tr.retour.frais || 0) + (tr.retour.carburant || 0), u = f / liv.length;
      tot += f; n += liv.length;
      liv.forEach(function (a) { var z = a.zone || '?'; parZ[z] = parZ[z] || { n: 0, f: 0 }; parZ[z].n++; parZ[z].f += u; });
    });
    return { moyen: n ? tot / n : 0, parZ: parZ, n: n };
  }
  function fraisEstime(c) { var k = couts(), z = k.parZ[zoneCmd(c)]; return z && z.n ? z.f / z.n : k.moyen; }

  // ── Itinéraire Google Maps (10 arrêts max par lien) ──
  function lieu(c) { var p = pos(c); if (p) return p.p[0].toFixed(5) + ',' + p.p[1].toFixed(5); var z = zoneCmd(c) || c.adresse || ''; return z && z !== HORS ? z + ', Antananarivo' : ''; }
  function liensMaps(arrets) {
    arrets = arrets.filter(function (a) { return lieu(a.c); }); if (!arrets.length) return [];
    var at = (zoneDe(T().atelier) || {}).pos || QUARTIERS.Analakely, o = at[0] + ',' + at[1], L = [], i = 0;
    while (i < arrets.length) {
      var lot = arrets.slice(i, i + 10), dest = lieu(lot[lot.length - 1].c), wp = lot.slice(0, -1).map(function (a) { return lieu(a.c); });
      L.push('https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' + encodeURIComponent(o) + '&destination=' + encodeURIComponent(dest) + (wp.length ? '&waypoints=' + encodeURIComponent(wp.join('|')) : ''));
      o = dest; i += 10;
    }
    return L;
  }
  function texteCoursier(D, R) {
    var t = T(), lignes = ['🛵 Tournée du ' + jourFr(D) + (t.coursier.nom ? ' — ' + t.coursier.nom : ''), 'Départ ' + R.depart + ' · ' + R.arrets.length + ' livraison(s) · ≈ ' + R.km + ' km', ''];
    R.arrets.forEach(function (a) {
      var c = a.c, r = reste(c);
      lignes.push(a.n + '. ' + (c.client || 'Client') + (a.enRetard ? ' (EN RETARD)' : '') + ' — ' + (dest(c) || '?') + ' · vers ' + a.eta + (c.creneauDe || c.creneauA ? ' (créneau ' + (c.creneauDe || '…') + '–' + (c.creneauA || '…') + ')' : ''));
      if (c.phone) lignes.push('   📞 ' + c.phone);
      if (c.adresse) lignes.push('   📍 ' + c.adresse);
      if (c.lienLoc) lignes.push('   🗺 ' + c.lienLoc);
      lignes.push('   📦 ' + (c.articles || '').replace(/<[^>]*>/g, ''));
      lignes.push(r > 0 ? '   💵 À ENCAISSER : ' + fmt(r) : '   ✓ Déjà payé, rien à encaisser');
      lignes.push('');
    });
    var tot = R.arrets.reduce(function (s, a) { return s + reste(a.c); }, 0);
    lignes.push('Total à encaisser : ' + fmt(tot));
    liensMaps(R.arrets).forEach(function (u, i, A) { lignes.push('Itinéraire' + (A.length > 1 ? ' ' + (i + 1) : '') + ' : ' + u); });
    return lignes.join('\n');
  }
  function jourFr(d) { try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return d; } }

  // ── Actions sur une livraison ──
  function versement(c, m) {
    if (!c.versements) c.versements = [];
    if (!c.versements.length && (c.acompte || 0) > 0) c.versements.push({ id: uid('vc'), montant: c.acompte, date: c.date || today(), heure: '00:00', type: 'acompte_initial' });
    var v = { id: uid('vc'), montant: m, date: today(), heure: _hmNow(), type: 'encaisse_coursier' };
    c.versements.push(v); c.acompte = (c.acompte || 0) + m; return v.id;
  }
  function statut(c, s) { c.statut = s; (c.historiqueStatuts = c.historiqueStatuts || []).push({ statut: s, date: today(), heure: _hmNow() }); }
  function enCours() { return T().liste.find(function (x) { return x.statut === 'en_cours'; }); }
  function arretDe(tr, id) { return tr.arrets.find(function (a) { return a.cmdId === id; }); }

  // ── Page ──
  var ST = { vue: 'jour', date: '' };
  function chip(v, t) { return '<button class="stock-filter-chip' + (ST.vue === v ? ' active' : '') + '" onclick="trnVue(\'' + v + '\')">' + t + '</button>'; }
  var CSS = 'background:var(--s3);border:1px solid var(--br);border-radius:var(--r8);padding:10px 12px;margin-bottom:8px';
  function render() {
    var root = $('trn-root'); if (!root) return;
    if (!ST.date) ST.date = today();
    var tr = enCours(), t = T();
    var h = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + chip('jour', '🗓 Préparer') + (tr ? chip('cours', '🛵 En cours (' + tr.arrets.filter(function (a) { return a.etat === 'attente'; }).length + ')') : '') + chip('hist', '📊 Historique') + chip('regl', '⚙ Coursier & quartiers') + '</div>';
    if (!t.coursier.nom && ST.vue !== 'regl') h += '<div style="' + CSS + ';font-size:12px">👤 Aucun coursier choisi. <button class="btn-sm" onclick="trnVue(\'regl\')" style="padding:2px 8px;font-size:11px">Choisir</button> <span style="color:var(--tx3)">(facultatif : la tournée fonctionne sans)</span></div>';
    if (ST.vue === 'cours' && tr) h += vueCours(tr);
    else if (ST.vue === 'hist') h += vueHist();
    else if (ST.vue === 'regl') h += vueRegl();
    else h += vueJour();
    root.innerHTML = h;
    if (ST.vue === 'jour') apresJour();
  }
  function apresJour() {
    var R = R0(), at = atelierPos();
    dessinerCarte('trn-carte', R, false);
    chargerDistances([at].concat(R.arrets.filter(function (a) { return a.pos; }).map(function (a) { return a.pos.p; })), function () { if (ST.vue === 'jour' && $('trn-root')) render(); });
  }
  function vueJour() {
    var D = ST.date, C = candidats(D), pl = T().plans[D] || {}, R = ordonner(C.pretes, D, pl.ordre), tr = enCours();
    var tot = R.arrets.reduce(function (s, a) { return s + reste(a.c); }, 0), frais = R.arrets.reduce(function (s, a) { return s + fraisEstime(a.c); }, 0);
    var h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input type="date" class="inp" style="width:auto" value="' + D + '" onchange="trnDate(this.value)">' +
      '<span style="font-size:12px;color:var(--tx2)">' + R.arrets.length + ' livraison(s) · départ ' + R.depart + ' · retour ≈ ' + R.retour + ' · ≈ ' + R.km + ' km · à encaisser <b style="color:var(--gr3)">' + fmt(tot) + '</b>' + (frais ? ' · frais estimés ≈ ' + fmt(frais) : '') + '</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:6px;font-size:12px"><span>Ordre :</span>' +
      [['rapide', '⚡ Le plus rapide'], ['proche', '↗ Du plus proche au plus loin'], ['loin', '↙ Du plus loin au plus proche']].map(function (o) { return '<button class="stock-filter-chip' + (T().ordre === o[0] ? ' active' : '') + '" onclick="trnOrdre(\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') +
      '<span style="margin-left:auto"></span>' + [['tableau', '📋 Tableau'], ['cartes', '🗂 Cartes']].map(function (o) { return '<button class="stock-filter-chip' + (vueListe() === o[0] ? ' active' : '') + '" onclick="trnListe(\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div style="font-size:11px;color:var(--tx3);margin-bottom:8px">' + (T().ordre === 'rapide' ? 'Ordre le plus rapide : ' : T().ordre === 'proche' ? 'Retards d\'abord, puis du plus proche au plus loin de l\'atelier. ' : 'Retards d\'abord, puis du plus loin au plus proche de l\'atelier. ') + '<span style="display:' + (T().ordre === 'rapide' ? 'inline' : 'none') + '">les retards d\'abord, puis au fil de l\'heure — un créneau qui va se fermer passe devant, les livraisons sans heure remplissent les temps morts, sinon la plus proche. Heures estimées (≈ ' + VITESSE + ' km/h + ' + ARRET + ' min par arrêt).</span>' + (pl.ordre ? ' <b>Ordre modifié à la main</b> — <span style="cursor:pointer;text-decoration:underline" onclick="trnAuto()">revenir à l\'ordre automatique</span>.' : '') + '</div>';
    if (R.arrets.length) {
      var P = [atelierPos()].concat(R.arrets.filter(function (a) { return a.pos; }).map(function (a) { return a.pos.p; })), tot_ = 0, ok_ = 0;
      P.forEach(function (a) { P.forEach(function (b) { if (a !== b) { tot_++; if (connue(a, b)) ok_++; } }); });
      var imp = R.arrets.filter(function (a) { return !a.pos || !a.pos.precis; }).length;
      h += '<div id="trn-carte" style="height:300px;border-radius:var(--r8);border:1px solid var(--br);margin-bottom:6px;background:var(--s3)"></div>' +
        '<div style="font-size:11px;color:var(--tx3);margin-bottom:8px">🛣 ' + (tot_ && ok_ === tot_ ? 'Distances réelles par la route (mémorisées)' : ok_ ? 'Distances par la route : ' + Math.round(ok_ / tot_ * 100) + ' % connues, le reste estimé' : osrmOk() ? 'Calcul des distances par la route…' : 'Distances estimées (pas de connexion au calcul d\'itinéraire : nouvel essai automatique plus tard)') +
        (imp ? ' · <span style="color:var(--am2)">' + imp + ' client(s) placé(s) au quartier seulement : « 📍 Placer » pour plus de précision</span>' : '') + '</div>';
    }
    if (!R.arrets.length) h += '<div style="' + CSS + ';text-align:center;color:var(--tx3)">Aucune commande prête à livrer pour cette date.</div>';
    if (R.arrets.length && vueListe() === 'tableau') h += tableauAdmin(R, D);
    else h += R.arrets.map(function (a, i) {
      var c = a.c, r = reste(c), z = dest(c);
      return '<div style="' + CSS + (a.enRetard ? ';border-left:3px solid var(--rd2)' : '') + '"><div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap">' +
        '<b style="font-size:16px;color:var(--gd2);min-width:22px">' + a.n + '</b><div style="flex:1;min-width:170px"><b style="color:var(--tx)">' + E(c.client || 'Client') + '</b> <span style="font-size:11px;color:var(--tx3)">#' + E(c.id) + '</span>' + (a.enRetard ? ' <span style="font-size:9.5px;background:var(--rd);color:#fff;padding:1px 5px;border-radius:4px">🔴 en retard (' + E(c.dateLivraison) + ')</span>' : '') +
        '<div style="font-size:11.5px;color:var(--tx2)">📍 ' + (z ? E(z) : '<span style="color:var(--am2)">quartier inconnu</span>') + (a.pos && a.pos.precis ? ' · position exacte' : '') + (c.adresse ? ' · ' + E(c.adresse) : '') + '</div>' +
        '<div style="font-size:11.5px;color:var(--tx2)">🕐 vers <b>' + a.eta + '</b>' + (c.creneauDe || c.creneauA ? ' · créneau ' + E(c.creneauDe || '…') + '–' + E(c.creneauA || '…') : '') + (a.retard ? ' <span style="color:var(--rd2)">⚠ après le créneau</span>' : '') + (a.attente > 0 ? ' <span style="color:var(--tx3)">(attend ' + Math.round(a.attente) + ' min l\'ouverture du créneau)</span>' : '') + '</div>' +
        '<div style="font-size:11.5px;color:var(--tx3)">📦 ' + E(String(c.articles || '').replace(/<[^>]*>/g, '').slice(0, 80)) + ' · ' + (r > 0 ? '<b style="color:var(--am2)">💵 ' + fmt(r) + ' à encaisser</b>' : '<span style="color:var(--gr3)">✓ payé</span>') + (c.phone ? ' · <a href="tel:' + E(c.phone) + '" style="color:var(--cy2)">📞 ' + E(c.phone) + '</a>' : '') + '</div></div>' +
        '<div style="display:flex;gap:4px;flex-wrap:wrap"><button class="btn-sm" onclick="trnBouger(\'' + E(c.id) + '\',-1)" ' + (i ? '' : 'disabled') + ' style="padding:2px 7px">▲</button><button class="btn-sm" onclick="trnBouger(\'' + E(c.id) + '\',1)" ' + (i < R.arrets.length - 1 ? '' : 'disabled') + ' style="padding:2px 7px">▼</button>' +
        (!a.pos || !a.pos.precis ? '<button class="btn-sm" onclick="trnPlacer(\'' + E(c.id) + '\')" style="padding:2px 7px;font-size:10.5px">📍 Placer</button>' : '') + '<button class="btn-sm" onclick="editCommande(\'' + E(c.id) + '\')" style="padding:2px 7px;font-size:10.5px">Fiche</button><button class="btn-sm" onclick="trnReporter(\'' + E(c.id) + '\')" style="padding:2px 7px;font-size:10.5px">Demain</button><button class="btn-sm" onclick="trnRetirer(\'' + E(c.id) + '\')" title="Retirer de cette tournée" style="padding:2px 7px;font-size:10.5px">×</button></div></div></div>';
    }).join('');
    if (R.arrets.length) {
      var L = liensMaps(R.arrets);
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">' + L.map(function (u, i) { return '<a class="btn-sm" href="' + E(u) + '" target="_blank" rel="noopener">🗺 Google Maps' + (L.length > 1 ? ' ' + (i + 1) + '/' + L.length : '') + '</a>'; }).join('') +
        '<button class="btn-sm gold" onclick="trnImprimer()">🖨 Tableau du coursier</button><button class="btn-sm" onclick="trnImprimerAdmin()">🖨 Tableau administrateur</button><button class="btn-sm" onclick="trnCsv()">⬇ Excel</button><button class="btn-sm" onclick="trnWa()">📲 WhatsApp</button><button class="btn-sm" onclick="trnCopier()">Copier</button>' +
        (tr ? '<span style="font-size:11px;color:var(--tx3)">Une tournée est déjà en cours.</span>' : '<button class="btn-sm gold" onclick="trnDepart()" style="margin-left:auto">🚀 Départ du coursier</button>') + '</div>';
    }
    var G = regrouper(R, D);
    if (G.length) h += '<div style="' + CSS + ';border-left:3px solid var(--gd2)"><b style="font-size:12px">💡 À livrer en même temps (sur le chemin)</b>' + G.map(function (g) {
      return '<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--br);padding:4px 0;font-size:11.5px;flex-wrap:wrap"><span style="flex:1">#' + E(g.c.id) + ' ' + E(g.c.client || '') + ' (' + E(zoneCmd(g.c) || '?') + ', prévue le ' + E(g.c.dateLivraison || '?') + ') est à ' + String(g.d).replace('.', ',') + ' km de l\'arrêt ' + g.n + '. ' +
        (g.prete ? 'Elle est prête : une course économisée.' : '<span style="color:var(--tx3)">Pas encore prête (' + E(g.c.statut || '') + ').</span>') + '</span>' + (g.prete ? '<button class="btn-sm gold" onclick="trnAjouter(\'' + E(g.c.id) + '\')" style="padding:1px 8px;font-size:10.5px">Ajouter</button>' : '') + '</div>';
    }).join('') + '</div>';
    if (C.pasPretes.length) h += '<div style="' + CSS + '"><b style="font-size:12px">⏳ Prévues pour cette date mais pas encore « Prête à livrer » (' + C.pasPretes.length + ')</b>' + C.pasPretes.map(function (c) { return ligneAjout(c, 'statut ' + (c.statut || '?')); }).join('') + '</div>';
    if (C.retirees.length) h += '<div style="' + CSS + '"><b style="font-size:12px">Retirées de cette tournée</b>' + C.retirees.map(function (c) { return ligneAjout(c, 'retirée à la main'); }).join('') + '</div>';
    if (C.autres.length) h += '<details style="' + CSS + '"><summary style="cursor:pointer;font-size:12px">➕ Ajouter une autre commande (' + C.autres.length + ')</summary>' + C.autres.map(function (c) { return ligneAjout(c, c.dateLivraison ? 'prévue le ' + c.dateLivraison : 'sans date'); }).join('') + '</details>';
    return h;
  }
  function ligneAjout(c, info) {
    return '<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--br);padding:4px 0;font-size:11.5px;flex-wrap:wrap"><span style="flex:1">#' + E(c.id) + ' ' + E(c.client || '') + ' · ' + E(zoneCmd(c) || 'quartier ?') + ' <span style="color:var(--tx3)">(' + E(info) + ')</span></span><button class="btn-sm" onclick="trnAjouter(\'' + E(c.id) + '\')" style="padding:1px 8px;font-size:10.5px">Ajouter</button></div>';
  }
  function vueCours(tr) {
    var enc = tr.arrets.reduce(function (s, a) { return s + (a.encaisse || 0); }, 0), fait = tr.arrets.filter(function (a) { return a.etat !== 'attente'; }).length;
    var h = '<div style="' + CSS + ';font-size:12.5px">🛵 Parti à <b>' + E(tr.depart) + '</b>' + (tr.coursier ? ' — ' + E(tr.coursier) : '') + ' · ' + fait + '/' + tr.arrets.length + ' traitée(s) · encaissé <b style="color:var(--gr3)">' + fmt(enc) + '</b></div>';
    h += tr.arrets.map(function (a) {
      var c = cmd(a.cmdId); if (!c) return '';
      var r = reste(c), etat = a.etat === 'livre' ? '<span style="color:var(--gr3)">✅ livré à ' + E(a.heure) + '</span>' + (a.encaisse ? ' · 💵 ' + fmt(a.encaisse) : '')
        : a.etat === 'absent' ? '<span style="color:var(--rd2)">❌ ' + E(a.motif || 'absent') + ' (' + E(a.heure) + ') — reviendra en tête demain</span>' : '';
      return '<div style="' + CSS + '"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="color:var(--gd2)">' + a.n + '</b><span style="flex:1;min-width:150px"><b>' + E(c.client || '') + '</b> · ' + E(a.zone || '?') + (r > 0 && a.etat === 'attente' ? ' · <b style="color:var(--am2)">💵 ' + fmt(r) + '</b>' : '') + (c.phone ? ' · <a href="tel:' + E(c.phone) + '" style="color:var(--cy2)">📞</a>' : '') + '<br><span style="font-size:11.5px">' + etat + '</span></span>' +
        (a.etat === 'attente' ? '<button class="btn-sm gold" onclick="trnLivre(\'' + E(c.id) + '\')" style="padding:3px 9px">✅ Livré' + (r > 0 ? ' + 💵' : '') + '</button><button class="btn-sm" onclick="trnAbsent(\'' + E(c.id) + '\')" style="padding:3px 9px">❌ Absent</button>'
          : '<button class="btn-sm" onclick="trnAnnulerArret(\'' + E(c.id) + '\')" title="Annuler" style="padding:2px 7px;font-size:10.5px">↺</button>') +
        '<button class="btn-sm" onclick="impOuvrir(\'' + E(c.id) + '\',\'transport\')" title="Imprévu transport" style="padding:2px 7px;font-size:10.5px">⚠</button></div></div>';
    }).join('');
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn-sm gold" onclick="trnRetour()">🏁 Retour du coursier</button></div>';
    return h;
  }
  function vueHist() {
    var L = T().liste.filter(function (x) { return x.statut === 'close'; }).slice().reverse(), K = couts();
    var h = '<div style="' + CSS + ';font-size:12px">Coût moyen d\'une livraison : <b>' + (K.n ? fmt(K.moyen) : '—') + '</b> <span style="color:var(--tx3)">(' + K.n + ' livraison(s))</span>' +
      (Object.keys(K.parZ).length ? '<div style="color:var(--tx3);margin-top:4px">Par quartier : ' + Object.keys(K.parZ).sort().map(function (z) { var x = K.parZ[z]; return E(z) + ' ' + fmt(x.f / x.n); }).join(' · ') + '</div>' : '') + '</div>';
    var fact = 0, frais = 0, nl = 0;
    L.forEach(function (tr) {
      frais += ((tr.retour || {}).frais || 0) + ((tr.retour || {}).carburant || 0);
      tr.arrets.forEach(function (a) { if (a.etat !== 'livre') return; nl++; var c = cmd(a.cmdId); (c && c.lignes || []).forEach(function (l) { if (/^livraison\b/i.test(String(l.article || '').trim()) && !l.prixId) fact += (l.pu || 0) * (l.qty || 1); }); });
    });
    if (L.length) h += '<div style="' + CSS + ';font-size:12px">💰 <b>Rentabilité des livraisons</b> (' + L.length + ' tournée(s), ' + nl + ' livraison(s)) : facturé aux clients <b style="color:var(--gr3)">' + fmt(fact) + '</b> · coût réel <b style="color:var(--rd2)">' + fmt(frais) + '</b> · ' +
      '<b style="color:' + (fact - frais >= 0 ? 'var(--gr3)' : 'var(--rd2)') + '">' + (fact - frais >= 0 ? 'gain ' : 'perte ') + fmt(Math.abs(fact - frais)) + '</b>' +
      (fact - frais < 0 ? '<div style="color:var(--tx3);margin-top:3px">Conseil : facturez la livraison (bouton « ➕ Facturer la livraison » dans la fiche commande) et regroupez les livraisons d\'un même quartier.</div>' : '') + '</div>';
    if (!L.length) return h + '<div style="' + CSS + ';text-align:center;color:var(--tx3)">Aucune tournée terminée.</div>';
    return h + L.map(function (tr) {
      var liv = tr.arrets.filter(function (a) { return a.etat === 'livre'; }).length, abs = tr.arrets.filter(function (a) { return a.etat === 'absent'; }).length;
      var enc = tr.arrets.reduce(function (s, a) { return s + (a.encaisse || 0); }, 0), r = tr.retour || {}, f = (r.frais || 0) + (r.carburant || 0), ec = (r.remis || 0) - enc;
      var tard = tr.arrets.filter(function (a) { return a.etat === 'livre' && a.creneauA && a.heure > a.creneauA; }).length;
      var duree = (mn(r.heure) || 0) - (mn(tr.depart) || 0), parH = duree > 30 ? enc / (duree / 60) : 0;
      return '<div style="' + CSS + ';font-size:12px"><b>' + E(jourFr(tr.date)) + '</b> · ' + E(tr.coursier || 'coursier ?') + ' · ' + E(tr.depart) + ' → ' + E(r.heure || '?') +
        '<div style="color:var(--tx2)">✅ ' + liv + ' livrée(s) · ❌ ' + abs + ' absent(s)' + (tard ? ' · ⏰ ' + tard + ' après le créneau' : '') + ' · encaissé ' + fmt(enc) + ' · remis ' + fmt(r.remis || 0) + (ec ? ' · <b style="color:' + (ec < 0 ? 'var(--rd2)' : 'var(--gr3)') + '">écart ' + (ec > 0 ? '+' : '') + fmt(ec) + '</b>' : ' · ✓ compte juste') + ' · frais ' + fmt(f) + (liv ? ' (' + fmt(f / liv) + ' / livraison)' : '') + (parH ? ' · encaissé ' + fmt(parH) + ' / heure' : '') + '</div>' + (r.note ? '<div style="color:var(--tx3)">' + E(r.note) + '</div>' : '') + '</div>';
    }).join('');
  }
  function vueRegl() {
    var t = T(), emps = (DB.employes || []).slice().sort(function (a, b) { var ca = (a.postes || []).indexOf('coursier') >= 0 ? 0 : 1, cb = (b.postes || []).indexOf('coursier') >= 0 ? 0 : 1; return ca - cb; }).map(function (e) { return '<option value="' + E(e.nom) + '">'; }).join('');
    var opts = Object.keys(QUARTIERS).sort().map(function (q) { return '<option' + (q === t.atelier ? ' selected' : '') + '>' + E(q) + '</option>'; }).join('');
    return '<div style="' + CSS + '"><b>👤 Coursier</b><div class="form-grid" style="margin-top:6px"><div class="fg"><label class="lbl">Nom</label><input class="inp" id="trn-cnom" list="trn-emps" value="' + E(t.coursier.nom) + '" placeholder="Employé ou autre"><datalist id="trn-emps">' + emps + '</datalist></div>' +
      '<div class="fg"><label class="lbl">Téléphone (WhatsApp)</label><input class="inp" id="trn-ctel" value="' + E(t.coursier.tel) + '" placeholder="034 …"></div>' +
      '<div class="fg"><label class="lbl">Quartier de l\'atelier (point de départ)</label><select class="inp" id="trn-atelier">' + opts + '</select></div>' +
      '<div class="fg"><label class="lbl">Heure de départ habituelle</label><input type="time" class="inp" id="trn-depart" value="' + E(t.depart) + '"></div>' +
      ['sud', 'nord', 'est'].map(function (d) { return '<div class="fg"><label class="lbl">🚌 ' + DIRS[d] + ' — quartier</label><select class="inp trn-gare" data-d="' + d + '">' + Object.keys(QUARTIERS).sort().map(function (q) { return '<option' + (q === t.gares[d] ? ' selected' : '') + '>' + E(q) + '</option>'; }).join('') + '</select></div>'; }).join('') +
      '<div class="fg"><label class="lbl">✉ Bureau de poste — quartier</label><select class="inp" id="trn-poste">' + Object.keys(QUARTIERS).sort().map(function (q) { return '<option' + (q === t.poste ? ' selected' : '') + '>' + E(q) + '</option>'; }).join('') + '</select></div></div>' +
      '<button class="btn-sm gold" onclick="trnReglages()" style="margin-top:6px">Enregistrer</button></div>' +
      '<details style="' + CSS + '"><summary style="cursor:pointer"><b>🚚 Frais de livraison conseillés</b> <span style="font-size:11px;color:var(--tx3)">— 4 000 Ar centre-ville (≤ 3 km), à partir de 5 000 Ar en périphérie</span></summary>' +
      '<div style="font-size:11px;color:var(--tx3);margin:6px 0">Par défaut selon la distance depuis l\'atelier : ≤ 3 km 4 000 · ≤ 7 km 5 000 · ≤ 12 km 6 000 · ≤ 20 km 8 000 · au-delà 10 000. Écrivez un prix pour le fixer vous-même (vide = automatique).</div>' +
      zonesTout().filter(function (z) { return z.pos; }).map(function (z) { var auto = tarif({ zone: z.nom }); auto = t.tarifs[z.nom] ? (function () { var s = t.tarifs[z.nom]; delete t.tarifs[z.nom]; var a = tarif({ zone: z.nom }); t.tarifs[z.nom] = s; return a; })() : auto;
        return '<div style="display:flex;gap:8px;align-items:center;font-size:12px;padding:2px 0;border-top:1px solid var(--br)"><span style="flex:1">' + E(z.nom) + ' <span style="color:var(--tx3)">(' + E(auto ? auto.lib : '') + ')</span></span><input class="inp trn-tarif" data-z="' + E(z.nom) + '" type="number" min="0" step="500" style="width:100px" placeholder="' + (auto ? auto.prix : '') + '" value="' + (t.tarifs[z.nom] || '') + '"></div>'; }).join('') +
      '<button class="btn-sm gold" onclick="trnTarifs()" style="margin-top:6px">Enregistrer les tarifs</button></details>' +
      '<div style="' + CSS + '"><b>📍 Quartiers ajoutés</b><div style="font-size:11px;color:var(--tx3);margin:4px 0">' + Object.keys(QUARTIERS).length + ' quartiers de Tana sont déjà connus. Ajoutez les vôtres ; « proche de » sert à les placer pour l\'ordre de passage.</div>' +
      t.zones.map(function (z, i) { return '<div style="display:flex;gap:8px;align-items:center;font-size:12px;padding:3px 0;border-top:1px solid var(--br)"><span style="flex:1">' + E(z.nom) + (z.proche ? ' <span style="color:var(--tx3)">(proche de ' + E(z.proche) + ')</span>' : '') + '</span><button class="btn-sm" onclick="trnSupprZone(' + i + ')" style="padding:1px 7px">×</button></div>'; }).join('') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><input class="inp" id="trn-znom" placeholder="Nouveau quartier" style="flex:1;min-width:130px"><select class="inp" id="trn-zproche" style="width:auto"><option value="">proche de…</option>' + Object.keys(QUARTIERS).sort().map(function (q) { return '<option>' + E(q) + '</option>'; }).join('') + '</select><button class="btn-sm" onclick="trnAjoutZone()">Ajouter</button></div></div>';
  }

  // ── Atelier, frais conseillés, regroupements ──
  function atelierPos() { return (zoneDe(T().atelier) || {}).pos || QUARTIERS.Analakely; }
  function tarif(c) {
    var z = zoneCmd(c) || (memo(c) || {}).zone || '';
    if (z === HORS) return { prix: 0, lib: 'hors Tana : prix à définir' };
    if (z && T().tarifs[z] > 0) return { prix: T().tarifs[z], lib: 'tarif fixé pour ' + z };
    var p = pos(c); if (!p) return null;
    var d = dist(atelierPos(), p.p);
    var prix = d <= 3 ? 4000 : d <= 7 ? 5000 : d <= 12 ? 6000 : d <= 20 ? 8000 : 10000;
    return { prix: prix, d: Math.round(d * 10) / 10, lib: (d <= 3 ? 'centre-ville' : 'périphérie') + ', ≈ ' + String(Math.round(d * 10) / 10).replace('.', ',') + ' km' };
  }
  function regrouper(R, D) {
    if (!R.arrets.length) return [];
    var dans = {}; R.arrets.forEach(function (a) { dans[a.c.id] = 1; });
    var fin = dPlus(D, 7), L = [];
    DB.commandes.forEach(function (c) {
      if (dans[c.id] || !aLivrer(c) || !c.dateLivraison || c.dateLivraison <= D || c.dateLivraison > fin) return;
      var p = pos(c); if (!p) return;
      var best = null; R.arrets.forEach(function (a) { if (!a.pos) return; var d = km(a.pos.p, p.p); if (!best || d < best.d) best = { d: d, n: a.n }; });
      if (best && best.d <= 1.5) L.push({ c: c, d: Math.round(best.d * 10) / 10, n: best.n, prete: c.statut === 'ready' || c.statut === 'shipped' });
    });
    return L.sort(function (a, b) { return a.d - b.d; }).slice(0, 6);
  }

  // ── Carte (Leaflet + OpenStreetMap, gratuit ; les morceaux déjà vus restent en mémoire hors ligne) ──
  var _lf = null;
  function leaflet() {
    if (window.L && window.L.map) return Promise.resolve();
    if (_lf) return _lf;
    _lf = new Promise(function (ok, ko) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'leaflet.css'; document.head.appendChild(l);
      var s = document.createElement('script'); s.src = 'leaflet.js'; s.onload = ok; s.onerror = function () { _lf = null; ko(); }; document.head.appendChild(s);
    });
    return _lf;
  }
  function fond(m) {
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  }
  function pastille(txt, col) {
    return window.L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13],
      html: '<div style="width:26px;height:26px;border-radius:50%;background:' + col + ';color:#fff;font:700 13px/26px sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)">' + txt + '</div>' });
  }
  var KT = 'mvg_traces', _cartes = {};
  function traces() { try { return JSON.parse(localStorage.getItem(KT) || '{}') || {}; } catch (e) { return {}; } }
  function dessinerCarte(id, R) {
    if (!$(id)) return;
    leaflet().then(function () {
      var el = $(id); if (!el) return;
      if (_cartes[id]) { try { _cartes[id].remove(); } catch (e) {} }
      var Lf = window.L, m = Lf.map(el, { scrollWheelZoom: false, tap: true }); _cartes[id] = m; fond(m);
      var at = atelierPos(), pts = [at];
      Lf.marker(at, { icon: pastille('🏠', '#444') }).addTo(m).bindPopup('Atelier (' + E(T().atelier) + ')');
      R.arrets.forEach(function (a) {
        if (!a.pos) return; pts.push(a.pos.p);
        Lf.marker(a.pos.p, { icon: pastille(a.n, a.enRetard ? '#d64545' : a.pos.precis ? '#b8892e' : '#7a7a7a') }).addTo(m)
          .bindPopup('<b>' + a.n + '. ' + E(a.c.client || '') + '</b><br>' + E(dest(a.c) || '') + '<br>vers ' + a.eta + (a.pos.precis ? '' : '<br><i>position approximative (quartier)</i>'));
      });
      if (pts.length > 1) m.fitBounds(pts, { padding: [24, 24], maxZoom: 16 }); else m.setView(at, 14);
      var cle = pts.concat([at]).map(cp).join(';'), tr = traces()[cle];
      if (tr) Lf.polyline(tr, { color: '#b8892e', weight: 4, opacity: .85 }).addTo(m);
      else {
        Lf.polyline(pts.concat([at]), { color: '#b8892e', weight: 3, dashArray: '6 6', opacity: .7 }).addTo(m);
        if (osrmOk() && pts.length > 1 && pts.length <= 25) {
          fetch('https://router.project-osrm.org/route/v1/driving/' + pts.concat([at]).map(function (p) { return p[1].toFixed(5) + ',' + p[0].toFixed(5); }).join(';') + '?overview=full&geometries=geojson')
            .then(function (r) { return r.json(); }).then(function (j) {
              var g = j.routes && j.routes[0] && j.routes[0].geometry; if (!g) return;
              var ligne = g.coordinates.filter(function (x, i, A) { return i % 3 === 0 || i === A.length - 1; }).map(function (x) { return [Math.round(x[1] * 1e5) / 1e5, Math.round(x[0] * 1e5) / 1e5]; });
              var T_ = traces(); T_[cle] = ligne; var k = Object.keys(T_); if (k.length > 30) delete T_[k[0]];
              try { localStorage.setItem(KT, JSON.stringify(T_)); } catch (e) {}
              if (_cartes[id] === m) Lf.polyline(ligne, { color: '#b8892e', weight: 4, opacity: .85 }).addTo(m);
            }).catch(function () { _panne = Date.now(); });
        }
      }
      setTimeout(function () { try { m.invalidateSize(); } catch (e) {} }, 150);
    }).catch(function () { var el = $(id); if (el) el.innerHTML = '<div style="padding:20px;text-align:center;color:var(--tx3);font-size:12px">Carte indisponible (fichier leaflet.js manquant).</div>'; });
  }

  // ── « 📍 Placer sur la carte » : on touche l'endroit du client ──
  function placer(depart, titre, fini) {
    var o = document.createElement('div'); o.className = 'overlay open'; o.id = 'trn-placer'; o.style.zIndex = '1300';
    o.innerHTML = '<div class="modal" style="width:640px;max-width:96vw"><div class="modal-title">📍 ' + E(titre) + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><input class="inp" id="trn-pq" list="trn-pz" placeholder="Aller au quartier…" style="flex:1;min-width:140px"><datalist id="trn-pz">' + zonesTout().filter(function (z) { return z.pos; }).map(function (z) { return '<option value="' + E(z.nom) + '">'; }).join('') + '</datalist>' +
      '<button type="button" class="btn-sm" id="trn-gps">📡 Ma position</button></div>' +
      '<div id="trn-pmap" style="height:55vh;min-height:260px;border-radius:var(--r8);background:var(--s3)"></div>' +
      '<div id="trn-pinfo" style="font-size:12px;margin:6px 0;color:var(--tx2)">Touchez la carte à l\'endroit exact du client.</div>' +
      '<div class="modal-actions"><button type="button" class="btn-sm" id="trn-pnon">Fermer</button><button type="button" class="btn-sm" id="trn-pdel">Effacer la position</button><button type="button" class="btn-sm gold" id="trn-poui" style="margin-left:auto" disabled>✓ Enregistrer</button></div></div>';
    document.body.appendChild(o);
    var choix = depart && depart.precis ? depart.p : null, mk = null, m;
    var fermer = function () { try { m && m.remove(); } catch (e) {} o.remove(); };
    $('trn-pnon').onclick = fermer;
    $('trn-pdel').onclick = function () { fermer(); fini(null); };
    $('trn-poui').onclick = function () { if (!choix) return; fermer(); fini(choix); };
    leaflet().then(function () {
      var Lf = window.L; m = Lf.map('trn-pmap', { tap: true }); fond(m);
      m.setView(depart ? depart.p : atelierPos(), depart && depart.precis ? 17 : 15);
      var poser = function (ll) {
        choix = [Math.round(ll[0] * 1e5) / 1e5, Math.round(ll[1] * 1e5) / 1e5];
        if (mk) mk.setLatLng(choix); else mk = Lf.marker(choix, { icon: pastille('📍', '#b8892e') }).addTo(m);
        $('trn-pinfo').textContent = 'Position choisie : ' + choix[0] + ', ' + choix[1] + ' — vous pouvez toucher ailleurs pour corriger.'; $('trn-poui').disabled = false;
      };
      if (choix) poser(choix);
      m.on('click', function (e) { poser([e.latlng.lat, e.latlng.lng]); });
      $('trn-pq').onchange = function () { var z = zoneDe(this.value); if (z && z.pos) m.setView(z.pos, 16); };
      $('trn-gps').onclick = function () {
        if (!navigator.geolocation) return showToast('Position GPS indisponible', 2500);
        navigator.geolocation.getCurrentPosition(function (p) { var ll = [p.coords.latitude, p.coords.longitude]; m.setView(ll, 17); poser(ll); }, function () { showToast('Position GPS refusée ou indisponible', 3000); }, { enableHighAccuracy: true, timeout: 10000 });
      };
      setTimeout(function () { m.invalidateSize(); }, 150);
    }).catch(function () { $('trn-pinfo').textContent = 'Carte indisponible : vérifiez que leaflet.js est bien publié.'; });
  }
  function retenir(c) {
    var k = cleClient(c); if (!k) return;
    var x = T().clients[k] || {};
    if (c.geo) x.geo = c.geo; if (c.zone) x.zone = c.zone; if (c.adresse) x.adresse = c.adresse; if (c.lienLoc) x.lienLoc = c.lienLoc;
    T().clients[k] = x;
  }
  window.trnPlacer = function (id) {
    var c = cmd(id); if (!c) return;
    placer(pos(c), 'Où livrer ' + (c.client || '#' + id) + ' ?', function (p) {
      if (p) c.geo = p; else delete c.geo;
      retenir(c); save(); render(); showToast(p ? '📍 Position enregistrée (gardée pour les prochaines commandes de ce client)' : 'Position effacée', 3500);
    });
  };

  // ── Feuille de route imprimée pour le coursier ──
  function feuille(D, R) {
    var t = T(), tot = R.arrets.reduce(function (s, a) { return s + reste(a.c); }, 0);
    var x = function (s) { return E(String(s == null ? '' : s).replace(/<[^>]*>/g, '')); };
    var css = '*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:10px;font-size:13.5px}h1{font-size:22px;margin:0}' +
      '.tete{display:flex;gap:16px;align-items:flex-end;justify-content:space-between;border:3px solid #000;padding:8px 12px;margin-bottom:6px;flex-wrap:wrap}.gros{font-size:20px;font-weight:700}' +
      '.regles{font-size:12px;margin:0 0 8px;padding:4px 10px;border:1px solid #000}table{width:100%;border-collapse:collapse}th{background:#000;color:#fff;font-size:12px;padding:5px 4px;text-align:left}' +
      'td{border:1.5px solid #000;padding:6px 5px;vertical-align:top}tr{page-break-inside:avoid}.n{font-size:24px;font-weight:700;text-align:center;width:44px}.cl{font-size:15px;font-weight:700}.tel{font-size:15px;font-weight:700;white-space:nowrap}' +
      '.ar{font-size:16px;font-weight:700;white-space:nowrap}.ok{font-size:13px;font-weight:700}.urg{background:#000;color:#fff;padding:1px 5px;font-weight:700;font-size:11px}.box{font-size:15px;white-space:nowrap;line-height:1.9}.vide{min-width:95px}' +
      '.fin{border:3px solid #000;padding:8px 12px;margin-top:8px;line-height:2.1;font-size:14px;page-break-inside:avoid}@page{size:A4 landscape;margin:8mm}@media print{body{margin:0}.noprint{display:none}}';
    var h = '<div class="noprint" style="margin-bottom:8px"><button onclick="print()" style="font-size:16px;padding:8px 14px">🖨 Imprimer</button></div>' +
      '<div class="tete"><div><h1>FEUILLE DE ROUTE — ' + x(jourFr(D)).toUpperCase() + '</h1>' +
      '<div>Coursier : <b>' + (t.coursier.nom ? x(t.coursier.nom) : '____________________') + '</b> · Départ de l\'atelier (' + x(t.atelier) + ') à <b>' + R.depart + '</b> · ' + R.arrets.length + ' livraison(s) · ≈ ' + String(R.km).replace('.', ',') + ' km · retour vers <b>' + R.retour + '</b></div></div>' +
      '<div class="gros">ARGENT À RAPPORTER : ' + fmt(tot) + '</div></div>' +
      '<div class="regles">① Suivre l\'ordre des numéros · ② Appeler le client 10 min avant · ③ Encaisser <b>exactement</b> le montant et écrire la somme reçue · ④ Absent : appeler 2 fois, attendre 10 min, cocher ABSENT · ⑤ Garder tous les reçus (taxi, moto, carburant)</div>' +
      '<table><thead><tr><th>N°</th><th>Heure</th><th>Client · Téléphone</th><th>Où livrer</th><th>Colis</th><th>À encaisser</th><th>Livré / Absent</th><th>Reçu (Ar) · Heure</th><th>Signature client</th></tr></thead><tbody>' +
      R.arrets.map(function (a) {
        var c = a.c, r = reste(c);
        var quand = c.creneauDe && c.creneauA ? 'entre <b>' + x(c.creneauDe) + '</b> et <b>' + x(c.creneauA) + '</b>' : c.creneauA ? '<b>avant ' + x(c.creneauA) + '</b>' : c.creneauDe ? '<b>après ' + x(c.creneauDe) + '</b>' : 'vers <b>' + a.eta + '</b>';
        var ou = c.livraison === 'livraison_region' ? '<b>Déposer à la ' + x(depot(c)) + '</b><br>Taxi-brousse pour <b>' + x(c.region || '?') + '</b>' :
          c.livraison === 'envoi_postal' ? '<b>Déposer au ' + x(depot(c)) + '</b><br>Envoi pour <b>' + x(c.region || '?') + '</b>' :
          '<b>' + x(dest(c) || 'Quartier ?') + '</b>' + (c.adresse ? '<br>' + x(c.adresse) : '');
        return '<tr><td class="n">' + a.n + '</td><td>' + quand + (a.enRetard ? '<br><span class="urg">URGENT</span>' : '') + '</td>' +
          '<td><div class="cl">' + x(c.client || 'Client') + '</div>' + (c.phone ? '<div class="tel">📞 ' + x(c.phone) + '</div>' : '') + '</td>' +
          '<td>' + ou + '</td><td>' + x(String(c.articles || '').split(/,\s*/).filter(function (s) { return !/^livraison\b/i.test(s.trim()); }).join(', ')) + '</td>' +
          '<td>' + (r > 0 ? '<span class="ar">' + fmt(r) + '</span>' : '<span class="ok">DÉJÀ PAYÉ<br>ne rien demander</span>') + '</td>' +
          '<td class="box">☐ Livré<br>☐ Absent</td><td class="vide">' + (r > 0 ? '<br>________' : '—') + '<br>à ____h____</td><td class="vide"></td></tr>';
      }).join('') + '</tbody></table>' +
      '<div class="fin"><b style="font-size:16px">FIN DE TOURNÉE</b> — Argent reçu au total : ______________ Ar (prévu ' + fmt(tot) + ') · Taxi / moto : ___________ Ar · Carburant : ___________ Ar<br>Argent rendu à l\'atelier : ______________ Ar · Heure de retour : ________ · Signature du coursier : __________________ · Vérifié par : __________________</div>';
    return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Feuille de route ' + x(D) + '</title><style>' + css + '</style></head><body>' + h + '</body></html>';
  }
  // ── Tableau administrateur : tout ce qu'il faut pour piloter et vérifier ──
  function vueListe() { return ST.liste || (window.innerWidth < 700 ? 'cartes' : 'tableau'); }
  function lignesAdmin(R) {
    var at = atelierPos();
    return R.arrets.map(function (a) {
      var c = a.c, p = a.pos, d = p ? Math.round(dist(at, p.p) * 10) / 10 : null, lv = (c.lignes || []).filter(function (l) { return /^livraison\b/i.test(String(l.article || '').trim()) && !l.prixId; }).reduce(function (s, l) { return s + (l.pu || 0) * (l.qty || 1); }, 0);
      return { a: a, c: c, d: d, route: p && connue(at, p.p), fact: lv, cout: Math.round(fraisEstime(c)), conseil: (prixLiv(c) || {}).prix || 0, paye: Math.min(c.montant || 0, c.acompte || 0), reste: reste(c) };
    });
  }
  var STATUTS = { new: 'Nouvelle', confirmed: 'Confirmée', production: 'En production', ready: 'Prête', shipped: 'Expédiée', delivered: 'Livrée', soldee: 'Soldée' };
  function tableauAdmin(R, D) {
    var L = lignesAdmin(R), S = function (k) { return L.reduce(function (s, x) { return s + (x[k] || 0); }, 0); };
    var td = 'padding:5px 6px;border-top:1px solid var(--br);vertical-align:top', num = td + ';text-align:right;font-family:var(--mono);white-space:nowrap';
    var h = '<div class="table-wrap" style="overflow-x:auto;margin-bottom:8px"><table style="width:100%;border-collapse:collapse;font-size:11.5px;min-width:980px"><thead><tr style="color:var(--tx3);font-size:9.5px;text-transform:uppercase;text-align:left">' +
      ['N°', 'Heure', 'Client', 'Destination', 'Km', 'Créneau', 'Statut', 'Montant', 'Payé', 'À encaisser', 'Livraison facturée', 'Coût estimé', ''].map(function (x) { return '<th style="padding:5px 6px">' + x + '</th>'; }).join('') + '</tr></thead><tbody>';
    h += L.map(function (x, i) {
      var c = x.c, a = x.a, marge = x.fact - x.cout;
      return '<tr' + (a.enRetard ? ' style="background:rgba(214,69,69,.08)"' : '') + '><td style="' + td + ';font-weight:700;color:var(--gd2)">' + a.n + '</td>' +
        '<td style="' + td + ';white-space:nowrap">' + a.eta + (a.retard ? ' <span style="color:var(--rd2)" title="après le créneau">⚠</span>' : '') + '</td>' +
        '<td style="' + td + '"><b>' + E(c.client || '') + '</b> <span style="color:var(--tx3)">#' + E(c.id) + '</span>' + (c.phone ? '<br><a href="tel:' + E(c.phone) + '" style="color:var(--cy2)">' + E(c.phone) + '</a>' : '') + (a.enRetard ? '<br><span style="color:var(--rd2)">🔴 retard (' + E(c.dateLivraison) + ')</span>' : '') + '</td>' +
        '<td style="' + td + '">' + E(dest(c) || '?') + (a.pos && !a.pos.precis ? ' <span style="color:var(--am2)" title="position approximative">≈</span>' : '') + (!a.pos ? ' <span style="color:var(--rd2)">position inconnue</span>' : '') + '</td>' +
        '<td style="' + num + '">' + (x.d !== null ? String(x.d).replace('.', ',') + (x.route ? '' : ' ≈') : '—') + '</td>' +
        '<td style="' + td + ';white-space:nowrap">' + (c.creneauDe || c.creneauA ? E(c.creneauDe || '…') + '–' + E(c.creneauA || '…') : '—') + '</td>' +
        '<td style="' + td + '">' + E(STATUTS[c.statut] || c.statut || '') + '</td>' +
        '<td style="' + num + '">' + fmt(c.montant || 0) + '</td><td style="' + num + ';color:var(--gr3)">' + fmt(x.paye) + '</td>' +
        '<td style="' + num + ';font-weight:700;color:' + (x.reste > 0 ? 'var(--am2)' : 'var(--gr3)') + '">' + (x.reste > 0 ? fmt(x.reste) : '✓') + '</td>' +
        '<td style="' + num + '">' + (x.fact ? fmt(x.fact) : c.livOfferte ? 'offerte' : '<span style="color:var(--rd2)" title="Livraison conseillée ' + fmt(x.conseil) + '">0</span>') + '</td>' +
        '<td style="' + num + ';color:var(--tx3)">' + (x.cout ? fmt(x.cout) : '—') + '</td>' +
        '<td style="' + td + ';white-space:nowrap"><button class="btn-sm" onclick="trnBouger(\'' + E(c.id) + '\',-1)" ' + (i ? '' : 'disabled') + ' style="padding:1px 6px">▲</button><button class="btn-sm" onclick="trnBouger(\'' + E(c.id) + '\',1)" ' + (i < L.length - 1 ? '' : 'disabled') + ' style="padding:1px 6px">▼</button>' +
        (c.livraison === 'livraison_ville' && (!a.pos || !a.pos.precis) ? '<button class="btn-sm" onclick="trnPlacer(\'' + E(c.id) + '\')" title="Placer sur la carte" style="padding:1px 6px">📍</button>' : '') +
        '<button class="btn-sm" onclick="editCommande(\'' + E(c.id) + '\')" style="padding:1px 6px">Fiche</button><button class="btn-sm" onclick="trnReporter(\'' + E(c.id) + '\')" style="padding:1px 6px">Demain</button><button class="btn-sm" onclick="trnRetirer(\'' + E(c.id) + '\')" style="padding:1px 6px">×</button></td></tr>';
    }).join('');
    var fact = S('fact'), cout = S('cout');
    h += '<tr style="font-weight:700"><td style="' + td + '" colspan="4">Total · ' + L.length + ' arrêt(s) · retour vers ' + R.retour + '</td><td style="' + num + '">' + String(R.km).replace('.', ',') + '</td><td style="' + td + '" colspan="2"></td>' +
      '<td style="' + num + '">' + fmt(L.reduce(function (s, x) { return s + (x.c.montant || 0); }, 0)) + '</td><td style="' + num + '">' + fmt(S('paye')) + '</td><td style="' + num + ';color:var(--am2)">' + fmt(S('reste')) + '</td>' +
      '<td style="' + num + '">' + fmt(fact) + '</td><td style="' + num + '">' + fmt(cout) + '</td><td style="' + td + ';color:' + (fact - cout >= 0 ? 'var(--gr3)' : 'var(--rd2)') + '">' + (cout ? (fact - cout >= 0 ? 'gain ' : 'perte ') + fmt(Math.abs(fact - cout)) : '') + '</td></tr></tbody></table></div>';
    var manque = L.filter(function (x) { return !x.fact && !x.c.livOfferte && x.conseil; });
    if (manque.length) h += '<div style="font-size:11px;color:var(--am2);margin-bottom:8px">⚠ ' + manque.length + ' livraison(s) non facturée(s) : ' + manque.map(function (x) { return '#' + E(x.c.id) + ' (' + fmt(x.conseil) + ' conseillé)'; }).join(', ') + ' — ouvrez la fiche et indiquez le quartier pour l\'ajouter automatiquement.</div>';
    return h;
  }
  window.trnOrdre = function (o) { T().ordre = o; delete plan(ST.date).ordre; majPlan(); };
  window.trnListe = function (v) { ST.liste = v; render(); };
  window.trnImprimerAdmin = function () {
    var R = R0(), L = lignesAdmin(R); if (!L.length) return;
    var x = function (s) { return E(String(s == null ? '' : s).replace(/<[^>]*>/g, '')); };
    var rows = L.map(function (r) { var c = r.c; return '<tr><td>' + r.a.n + '</td><td>' + r.a.eta + '</td><td>' + x(c.client) + ' #' + x(c.id) + '<br>' + x(c.phone || '') + '</td><td>' + x(dest(c)) + '</td><td>' + (r.d !== null ? String(r.d).replace('.', ',') : '—') + '</td><td>' + x((c.creneauDe || '') + (c.creneauA ? '–' + c.creneauA : '')) + '</td><td>' + x(STATUTS[c.statut] || c.statut) + '</td><td>' + fmt(c.montant || 0) + '</td><td>' + fmt(r.paye) + '</td><td><b>' + fmt(r.reste) + '</b></td><td>' + fmt(r.fact) + '</td><td>' + fmt(r.cout) + '</td></tr>'; }).join('');
    var html = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Tournée ' + x(ST.date) + ' — administrateur</title><style>body{font-family:Arial,sans-serif;font-size:12px;margin:10px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #444;padding:4px 5px;text-align:left;vertical-align:top}th{background:#eee}@page{size:A4 landscape;margin:8mm}@media print{.noprint{display:none}}</style></head><body>' +
      '<div class="noprint"><button onclick="print()">🖨 Imprimer</button></div><h2 style="margin:4px 0">Tournée du ' + x(jourFr(ST.date)) + ' — suivi administrateur</h2><div>Coursier : ' + x(T().coursier.nom || '—') + ' · départ ' + R.depart + ' · retour vers ' + R.retour + ' · ≈ ' + String(R.km).replace('.', ',') + ' km</div><br>' +
      '<table><thead><tr><th>N°</th><th>Heure</th><th>Client</th><th>Destination</th><th>Km</th><th>Créneau</th><th>Statut</th><th>Montant</th><th>Payé</th><th>À encaisser</th><th>Livraison facturée</th><th>Coût estimé</th></tr></thead><tbody>' + rows + '</tbody></table></body></html>';
    var w = window.open('', '_blank'); if (!w) return showToast('Autorisez les fenêtres pour imprimer', 3000);
    w.document.open(); w.document.write(html); w.document.close(); setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
  };
  window.trnCsv = function () {
    var R = R0(), L = lignesAdmin(R); if (!L.length) return;
    var q = function (v) { v = String(v == null ? '' : v).replace(/<[^>]*>/g, ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['N°', 'Heure', 'Commande', 'Client', 'Téléphone', 'Destination', 'Adresse', 'Km', 'Créneau', 'Statut', 'Montant', 'Payé', 'À encaisser', 'Livraison facturée', 'Coût estimé']].concat(L.map(function (r) { var c = r.c; return [r.a.n, r.a.eta, c.id, c.client, c.phone, dest(c), c.adresse, r.d, (c.creneauDe || '') + (c.creneauA ? '-' + c.creneauA : ''), STATUTS[c.statut] || c.statut, c.montant || 0, r.paye, r.reste, r.fact, r.cout]; }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'tournee_' + ST.date + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  };
  window.trnImprimer = function () {
    var R = R0(); if (!R.arrets.length) return;
    var w = window.open('', '_blank'); if (!w) return showToast('Autorisez les fenêtres pour imprimer', 3000);
    w.document.open(); w.document.write(feuille(ST.date, R)); w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
  };

  // ── Actions de la page ──
  function plan(D) { var p = T().plans; return p[D] || (p[D] = {}); }
  function majPlan() { save(); render(); }
  window.trnVue = function (v) { ST.vue = v; render(); };
  window.trnDate = function (d) { ST.date = d || today(); render(); };
  window.trnAuto = function () { delete plan(ST.date).ordre; majPlan(); };
  window.trnBouger = function (id, d) {
    var D = ST.date, R = ordonner(candidats(D).pretes, D, plan(D).ordre), ids = R.arrets.map(function (a) { return a.c.id; }), i = ids.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return; ids[i] = ids[j]; ids[j] = id; plan(D).ordre = ids; majPlan();
  };
  window.trnRetirer = function (id) { var p = plan(ST.date); p.retire = (p.retire || []).concat([id]); p.ajout = (p.ajout || []).filter(function (x) { return x !== id; }); majPlan(); };
  window.trnAjouter = function (id) { var p = plan(ST.date); p.retire = (p.retire || []).filter(function (x) { return x !== id; }); if ((p.ajout || []).indexOf(id) < 0) p.ajout = (p.ajout || []).concat([id]); majPlan(); };
  window.trnReporter = function (id) {
    var c = cmd(id); if (!c) return; var n = dPlus(ST.date, 1);
    if (!confirm('Reporter la livraison de ' + (c.client || '#' + id) + ' au ' + jourFr(n) + ' ?\n(La date de livraison de la commande change.)')) return;
    (c.reports = c.reports || []).push({ de: c.dateLivraison || '', a: n, date: today(), heure: _hmNow() }); c.dateLivraison = n; majPlan();
  };
  function R0() { var D = ST.date; return ordonner(candidats(D).pretes, D, plan(D).ordre); }
  window.trnWa = function () {
    var R = R0(); if (!R.arrets.length) return;
    var tel = telWa(T().coursier.tel), txt = texteCoursier(ST.date, R);
    window.open('https://wa.me/' + (tel || '') + '?text=' + encodeURIComponent(txt), '_blank');
  };
  window.trnCopier = function () {
    var txt = texteCoursier(ST.date, R0());
    var ok = function () { showToast('Tournée copiée ✓', 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(ok, function () { prompt('Copiez le texte :', txt); }); else prompt('Copiez le texte :', txt);
  };
  window.trnDepart = function () {
    if (enCours()) return showToast('Une tournée est déjà en cours', 3000);
    var R = R0(); if (!R.arrets.length) return;
    if (!confirm('Départ du coursier maintenant (' + _hmNow() + ') avec ' + R.arrets.length + ' livraison(s) ?')) return;
    var t = T();
    t.liste.push({ id: uid('trn'), date: ST.date, coursier: t.coursier.nom || '', depart: _hmNow(), statut: 'en_cours', km: R.km,
      arrets: R.arrets.map(function (a) { return { n: a.n, cmdId: a.c.id, client: a.c.client || '', zone: zoneCmd(a.c) || '', eta: a.eta, creneauA: a.c.creneauA || '', aEncaisser: reste(a.c), etat: 'attente' }; }) });
    R.arrets.forEach(function (a) { if (a.c.statut === 'ready') statut(a.c, 'shipped'); });
    ST.vue = 'cours'; majPlan(); showToast('🛵 Tournée lancée', 2500);
  };
  window.trnLivre = function (id) {
    var tr = enCours(), a = tr && arretDe(tr, id), c = cmd(id); if (!a || !c) return;
    var r = reste(c), m = 0;
    if (r > 0) {
      var s = prompt('Livré à ' + (c.client || '') + '.\nSomme encaissée (Ar) ? Reste dû : ' + fmt(r) + '\n(0 si rien encaissé)', r); if (s === null) return;
      m = Math.max(0, Math.round(parseFloat(String(s).replace(/\s/g, '').replace(',', '.')) || 0));
    }
    a.avant = c.statut; a.etat = 'livre'; a.heure = _hmNow();
    if (m > 0) { a.encaisse = m; a.versId = versement(c, m); }
    if (c.statut !== 'soldee') statut(c, 'delivered');
    if (typeof _autoSoldee === 'function') _autoSoldee();
    majPlan();
  };
  window.trnAbsent = function (id) {
    var tr = enCours(), a = tr && arretDe(tr, id); if (!a) return;
    var m = prompt('Motif (client absent, injoignable, refuse, adresse introuvable…) :', 'Client absent'); if (m === null) return;
    a.etat = 'absent'; a.motif = m; a.heure = _hmNow(); majPlan();
  };
  window.trnAnnulerArret = function (id) {
    var tr = enCours(), a = tr && arretDe(tr, id), c = cmd(id); if (!a || !c) return;
    if (!confirm('Remettre cette livraison « à faire » ?' + (a.encaisse ? ' Le versement de ' + fmt(a.encaisse) + ' est retiré.' : ''))) return;
    if (a.versId) { c.versements = (c.versements || []).filter(function (v) { return v.id !== a.versId; }); c.acompte = Math.max(0, (c.acompte || 0) - (a.encaisse || 0)); }
    if (a.etat === 'livre' && a.avant) statut(c, a.avant);
    ['etat', 'heure', 'encaisse', 'versId', 'motif', 'avant'].forEach(function (k) { delete a[k]; }); a.etat = 'attente';
    if (typeof _autoSoldee === 'function') _autoSoldee();
    majPlan();
  };
  window.trnRetour = function () {
    var tr = enCours(); if (!tr) return;
    var att = tr.arrets.filter(function (a) { return a.etat === 'attente'; }).length;
    if (att && !confirm(att + ' livraison(s) pas encore marquée(s). Elles resteront à livrer (et reviendront dans la prochaine tournée). Continuer ?')) return;
    var enc = tr.arrets.reduce(function (s, a) { return s + (a.encaisse || 0); }, 0);
    var est = Math.round(tr.arrets.filter(function (a) { return a.etat === 'livre'; }).reduce(function (s, a) { var c = cmd(a.cmdId); return s + (c ? fraisEstime(c) : 0); }, 0));
    var rem = prompt('Argent remis par le coursier (Ar) ?\nIl devait ramener ' + fmt(enc) + '.', enc); if (rem === null) return;
    var livres = tr.arrets.filter(function (a) { return a.etat === 'livre'; }).map(function (a) { return cmd(a.cmdId); }).filter(Boolean);
    var tb = livres.reduce(function (s, c) { return s + ((c.livraison === 'livraison_region' || c.livraison === 'envoi_postal') ? c.fraisTransport || 0 : 0); }, 0);
    var impT = tr.arrets.reduce(function (s, a) { var c = cmd(a.cmdId); return s + (c ? (c.imprevus || []).filter(function (x) { return x.type === 'transport' && x.date === tr.date; }).reduce(function (t2, x) { return t2 + (x.montant || 0); }, 0) : 0); }, 0);
    var fr = prompt('Frais de transport payés (taxi, moto, taxi-brousse, poste…) (Ar) ?' +
      (tb ? '\nDont taxi-brousse / poste prévus : ' + fmt(tb) + '.' : '') +
      (impT ? '\n⚠ Déjà noté en « imprévu transport » aujourd\'hui : ' + fmt(impT) + ' — ne le comptez pas une 2e fois ici.' : ''), Math.max(0, (est || 0) + tb - impT)); if (fr === null) return;
    var ca = prompt('Carburant (Ar) ? (0 si compris dans les frais)', 0); if (ca === null) return;
    var nb = function (s) { return Math.max(0, Math.round(parseFloat(String(s).replace(/\s/g, '').replace(',', '.')) || 0)); };
    var r = { heure: _hmNow(), remis: nb(rem), frais: nb(fr), carburant: nb(ca) }, ec = r.remis - enc;
    if (ec) r.note = ec < 0 ? 'Il manque ' + fmt(-ec) + ' par rapport à l\'argent encaissé.' : 'Le coursier a ramené ' + fmt(ec) + ' de plus que prévu.';
    tr.retour = r; tr.statut = 'close';
    tr.arrets.forEach(function (a) { var c = cmd(a.cmdId); if (a.etat !== 'livre' && c && c.statut === 'shipped') statut(c, 'ready'); });
    var f = r.frais + r.carburant;
    if (f > 0) { if (!DB.charges) DB.charges = []; DB.charges.unshift({ id: uid('ch'), type: 'variable', cat: 'Livraison / coursier', desc: 'Tournée du ' + tr.date + ' — ' + tr.arrets.filter(function (a) { return a.etat === 'livre'; }).length + ' livraison(s)' + (tr.coursier ? ' (' + tr.coursier + ')' : ''), montant: f, date: today(), heure: r.heure, tourneeId: tr.id }); }
    ST.vue = 'hist'; majPlan();
    showToast('🏁 Tournée terminée' + (ec < 0 ? ' — ⚠ il manque ' + fmt(-ec) : ''), 5000);
  };
  window.trnReglages = function () {
    var t = T(); t.coursier = { nom: $('trn-cnom').value.trim(), tel: $('trn-ctel').value.trim() };
    if (!t.coursier.tel) { var e = (DB.employes || []).find(function (x) { return x.nom === t.coursier.nom; }); if (e && (e.telephone || e.tel)) t.coursier.tel = e.telephone || e.tel; }
    t.atelier = $('trn-atelier').value; Array.prototype.forEach.call(document.querySelectorAll('.trn-gare'), function (s) { t.gares[s.getAttribute('data-d')] = s.value; }); t.poste = $('trn-poste').value; t.depart = $('trn-depart').value || '08:30'; save(); showToast('Réglages enregistrés ✓', 2000); render();
  };
  window.trnAjoutZone = function () {
    var n = $('trn-znom').value.trim(); if (!n) return; if (zoneDe(n)) return showToast('Ce quartier existe déjà', 2500);
    T().zones.push({ nom: n, proche: $('trn-zproche').value }); save(); render();
  };
  window.trnTarifs = function () {
    var t = T(); t.tarifs = {};
    Array.prototype.forEach.call(document.querySelectorAll('.trn-tarif'), function (i) { var v = Math.round(parseFloat(i.value) || 0); if (v > 0) t.tarifs[i.getAttribute('data-z')] = v; });
    save(); showToast('Tarifs enregistrés ✓', 2000); render();
  };
  window.trnSupprZone = function (i) { T().zones.splice(i, 1); save(); render(); };

  // ── Livraison dans la fiche commande : quartier (ville), région (taxi-brousse) ou ville (poste) ──
  function geoForm() { var v = ($('cmd-geo') || {}).value || ''; var p = coords(v); return p; }
  function ligneLiv() { return typeof _cmdLignes === 'undefined' ? null : _cmdLignes.find(function (l) { return /^livraison\b/i.test(String(l.article || '').trim()) && !l.prixId; }); }
  function modeForm() { return ($('cmd-livraison') || {}).value || 'retrait'; }
  function formLiv() {
    var mode = modeForm();
    var f = { livraison: mode, adresse: ($('cmd-adresse') || {}).value || '', lienLoc: ($('cmd-loc') || {}).value || '',
      client: ($('cmd-client') || {}).value || '', clientId: ($('cmd-client-select') || {}).value || '',
      fraisTransport: Math.round(parseFloat(($('cmd-ftr') || {}).value) || 0), livOfferte: !!($('cmd-offert') || {}).checked };
    if (mode === 'livraison_ville') { f.zone = ($('cmd-zone') || {}).value.trim(); var g = geoForm(); if (g) f.geo = g; }
    else if (mode === 'livraison_region' || mode === 'envoi_postal') f.region = ($('cmd-region') || {}).value.trim();
    var m = memo(f); if (m && mode === 'livraison_ville' && !f.zone && !f.geo && !detecter(f.adresse)) { f.memoZone = m.zone || ''; if (m.geo) f.geo = m.geo; else if (m.zone) f.zone = m.zone; }
    return f;
  }
  function libLiv(f) {
    if (f.livraison === 'livraison_region') return 'Livraison — ' + (f.region || 'région') + ' (taxi-brousse)';
    if (f.livraison === 'envoi_postal') return 'Livraison — envoi postal' + (f.region ? ' ' + f.region : '');
    var z = zoneCmd(f) || f.memoZone || ''; return 'Livraison' + (z ? ' — ' + z : '');
  }
  function prixLiv(f) {
    if (f.livraison === 'retrait' || f.livOfferte) return null;
    var tf = tarif(f); if (!tf) return null;
    var extra = (f.livraison === 'livraison_region' || f.livraison === 'envoi_postal') ? f.fraisTransport || 0 : 0;
    return { prix: (tf.prix || 0) + extra, course: tf.prix || 0, extra: extra, lib: tf.lib, d: tf.d };
  }
  // La ligne « Livraison » de la commande suit automatiquement (seulement quand on modifie la livraison)
  function appliquerLigne() {
    if (typeof _cmdLignes === 'undefined') return;
    var f = formLiv(), p = prixLiv(f), lv = ligneLiv();
    if (!p || !p.prix) { if (lv && (f.livraison === 'retrait' || f.livOfferte)) { _cmdLignes.splice(_cmdLignes.indexOf(lv), 1); if (!_cmdLignes.length) _cmdLignes.push({ article: '', pu: 0, qty: 1 }); buildLignesDOM(); } return; }
    if (lv) { lv.pu = p.prix; lv.qty = 1; lv.article = libLiv(f); }
    else {
      var vide = _cmdLignes.findIndex(function (l) { return !l.article && !l.prixId && !(l.pu > 0); });
      var l = { article: libLiv(f), pu: p.prix, qty: 1 }; if (vide >= 0 && _cmdLignes.length > 1) _cmdLignes[vide] = l; else _cmdLignes.push(l);
    }
    buildLignesDOM();
  }
  var _mini = null, _tmMini = null;
  function miniCarte(f) {
    var el = $('cmd-minicarte'); if (!el) return;
    var p = pos(f); el.style.display = p && f.livraison !== 'retrait' ? '' : 'none'; if (!p || f.livraison === 'retrait') return;
    clearTimeout(_tmMini); _tmMini = setTimeout(function () {
      leaflet().then(function () {
        var Lf = window.L, at = atelierPos();
        if (_mini) { try { _mini.remove(); } catch (e) {} }
        _mini = Lf.map(el, { zoomControl: false, attributionControl: true, dragging: true, scrollWheelZoom: false }); fond(_mini);
        Lf.marker(at, { icon: pastille('🏠', '#444') }).addTo(_mini);
        Lf.marker(p.p, { icon: pastille(f.livraison === 'livraison_ville' ? '📍' : f.livraison === 'envoi_postal' ? '✉' : '🚌', p.precis ? '#b8892e' : '#7a7a7a') }).addTo(_mini);
        var tr = traces()[[at, p.p, at].map(cp).join(';')];
        Lf.polyline(tr || [at, p.p], tr ? { color: '#b8892e', weight: 4 } : { color: '#b8892e', weight: 3, dashArray: '6 6' }).addTo(_mini);
        _mini.fitBounds([at, p.p], { padding: [22, 22], maxZoom: 16 });
        _mini.on('click', function () { if (f.livraison === 'livraison_ville') $('cmd-geo-btn').click(); });
        setTimeout(function () { try { _mini.invalidateSize(); } catch (e) {} }, 120);
      }).catch(function () { el.style.display = 'none'; });
    }, 250);
  }
  function champs() {
    if ($('cmd-zone')) return;
    var sel = $('cmd-livraison'), fg = sel && sel.closest('.fg'); if (!fg) return;
    var d = document.createElement('div'); d.className = 'fg full'; d.id = 'cmd-trn-box';
    d.style.cssText = 'background:var(--s3);border:1px solid var(--br);border-radius:var(--r8);padding:9px 11px';
    var regs = Object.keys(REGIONS).map(function (r) { return '<option value="' + E(r) + '">' + E(REGIONS[r].ville) + '</option><option value="' + E(REGIONS[r].ville) + '">' + E(r) + '</option>'; }).join('');
    d.innerHTML = '<div id="cmd-liv-retrait" style="font-size:12px;color:var(--tx3)">🏪 Retrait à l\'atelier : pas de livraison, pas de frais.</div>' +
      '<div id="cmd-liv-ville"><label class="lbl">📍 Quartier de livraison *</label><input class="inp" id="cmd-zone" list="cmd-zones" placeholder="Tapez le quartier : Ankorondrano, Ivandry…"><datalist id="cmd-zones"></datalist></div>' +
      '<div id="cmd-liv-region"><label class="lbl" id="cmd-region-lbl">🚌 Région ou ville de destination *</label><input class="inp" id="cmd-region" list="cmd-regions" placeholder="Ex. Fianarantsoa, Toamasina, Boeny…"><datalist id="cmd-regions">' + regs + '</datalist>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap;font-size:12px"><span id="cmd-ftr-lbl">Frais taxi-brousse (Ar)</span><input class="inp" type="number" id="cmd-ftr" min="0" step="500" style="width:110px"></div>' +
      '<div id="cmd-region-info" style="font-size:11px;color:var(--tx3);margin-top:3px"></div></div>' +
      '<div id="cmd-liv-commun" style="margin-top:6px"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px">' +
      '<div><label class="lbl">Créneau — de</label><input type="time" class="inp" id="cmd-creneau-de"></div><div><label class="lbl">à</label><input type="time" class="inp" id="cmd-creneau-a"></div></div>' +
      '<div id="cmd-liv-loc"><label class="lbl" style="margin-top:6px">Lien de localisation (facultatif)</label><input class="inp" id="cmd-loc" placeholder="Lien Google Maps envoyé par le client"><input type="hidden" id="cmd-geo">' +
      '<button type="button" class="btn-sm" id="cmd-geo-btn" style="margin-top:6px">📍 Placer sur la carte</button></div>' +
      '<div id="cmd-minicarte" style="height:150px;border-radius:var(--r8);margin-top:8px;display:none;cursor:pointer"></div>' +
      '<div id="cmd-frais" style="font-size:12px;margin-top:6px"></div>' +
      '<label style="font-size:11.5px;display:block;margin-top:4px"><input type="checkbox" id="cmd-offert"> Livraison offerte (pas facturée au client)</label>' +
      '<div id="cmd-zone-aide" style="font-size:10.5px;color:var(--tx3);margin-top:3px"></div></div>';
    fg.parentNode.insertBefore(d, fg.nextSibling);
    var fgAdr = $('cmd-adresse') && $('cmd-adresse').closest('.fg');
    if (fgAdr) { fgAdr.style.margin = '0 0 6px'; $('cmd-liv-commun').insertBefore(fgAdr, $('cmd-liv-commun').firstChild); }
    var maj = function () {
      var mode = modeForm(), f = formLiv(), p = prixLiv(f), ps = pos(f), lv = ligneLiv();
      $('cmd-liv-retrait').style.display = mode === 'retrait' ? '' : 'none';
      $('cmd-liv-ville').style.display = mode === 'livraison_ville' ? '' : 'none';
      $('cmd-liv-region').style.display = mode === 'livraison_region' || mode === 'envoi_postal' ? '' : 'none';
      $('cmd-liv-commun').style.display = mode === 'retrait' ? 'none' : '';
      $('cmd-liv-loc').style.display = mode === 'livraison_ville' ? '' : 'none';
      $('cmd-region-lbl').textContent = mode === 'envoi_postal' ? '✉ Ville de destination *' : '🚌 Région ou ville de destination *';
      $('cmd-ftr-lbl').textContent = mode === 'envoi_postal' ? 'Frais de poste (Ar)' : 'Frais taxi-brousse (Ar)';
      var dep = depot(f);
      $('cmd-region-info').textContent = dep ? 'Le coursier dépose le colis : ' + dep + '.' + (mode === 'livraison_region' && f.region && !regionDe(f.region) ? ' (destination inconnue : gare du Sud par défaut, à changer dans Réglages si besoin)' : '') : '';
      $('cmd-geo-btn').textContent = geoForm() ? '📍 Position placée ✓ (modifier)' : '📍 Placer sur la carte';
      var dist_ = ps ? Math.round(dist(atelierPos(), ps.p) * 10) / 10 : null, connu = ps && connue(atelierPos(), ps.p);
      $('cmd-frais').innerHTML = mode === 'retrait' ? '' : !ps ? '<span style="color:var(--tx3)">🚚 ' + (mode === 'livraison_ville' ? 'Indiquez le quartier' : 'Indiquez la destination') + ' : distance, trajet et prix se calculent tout seuls.</span>' :
        '🛣 ' + String(dist_).replace('.', ',') + ' km depuis l\'atelier ' + (connu ? '(par la route)' : '(estimé)') +
        (f.livOfferte ? ' · <b>livraison offerte</b>' : p ? ' · 🚚 <b>' + fmt(p.prix) + '</b>' + (p.extra ? ' <span style="color:var(--tx3)">(course ' + fmt(p.course) + ' + ' + (mode === 'envoi_postal' ? 'poste' : 'taxi-brousse') + ' ' + fmt(p.extra) + ')</span>' : ' <span style="color:var(--tx3)">(' + E(p.lib) + ')</span>') + (lv && lv.pu === p.prix ? ' <span style="color:var(--gr3)">✓ ajouté à la commande</span>' : '') : '');
      $('cmd-zone-aide').textContent = mode !== 'livraison_ville' ? '' : geoForm() ? '📍 Position exacte connue.' : f.memoZone ? 'Quartier connu pour ce client : ' + f.memoZone + ' (repris automatiquement).' : !f.zone && detecter(f.adresse) ? 'Quartier détecté dans l\'adresse : ' + detecter(f.adresse) + '.' : f.zone && !zoneDe(f.zone) ? 'Quartier inconnu : touchez « 📍 Placer sur la carte » ou ajoutez-le dans Tournées → Réglages.' : '';
      miniCarte(f);
      if (ps && !connu) chargerDistances([atelierPos(), ps.p], function () { if ($('cmd-trn-box')) maj(); });
    };
    var change = function () { appliquerLigne(); maj(); };
    ['cmd-zone', 'cmd-region', 'cmd-ftr'].forEach(function (id) { $(id).addEventListener('input', change); });
    ['cmd-loc', 'cmd-adresse', 'cmd-creneau-de', 'cmd-creneau-a'].forEach(function (id) { $(id).addEventListener('input', maj); });
    ['cmd-livraison', 'cmd-offert'].forEach(function (id) { $(id).addEventListener('change', change); });
    if ($('cmd-client-select')) $('cmd-client-select').addEventListener('change', maj);
    if ($('cmd-client')) $('cmd-client').addEventListener('blur', function () { setTimeout(maj, 150); });
    $('cmd-region').addEventListener('change', function () {   // frais déjà payés pour cette région la dernière fois
      var r = regionDe(this.value), k = r ? r.nom : this.value.trim(), last = T().fraisRegions[k];
      if (last && !$('cmd-ftr').value) { $('cmd-ftr').value = last; change(); }
    });
    $('cmd-geo-btn').onclick = function () {
      var f = formLiv();
      placer(pos(f), 'Où livrer ' + (f.client || 'ce client') + ' ?', function (g) { $('cmd-geo').value = g ? g.join(',') : ''; change(); });
    };
    d._maj = maj;
  }
  function remplir(c) {
    champs(); if (!$('cmd-zone')) return;
    $('cmd-zones').innerHTML = zonesTout().map(function (z) { return '<option value="' + E(z.nom) + '">'; }).join('');
    $('cmd-zone').value = c ? c.zone || '' : ''; $('cmd-creneau-de').value = c ? c.creneauDe || '' : ''; $('cmd-creneau-a').value = c ? c.creneauA || '' : '';
    $('cmd-loc').value = c ? c.lienLoc || '' : ''; $('cmd-geo').value = c && c.geo ? c.geo.join(',') : '';
    $('cmd-region').value = c ? c.region || '' : ''; $('cmd-ftr').value = c && c.fraisTransport ? c.fraisTransport : ''; $('cmd-offert').checked = !!(c && c.livOfferte);
    $('cmd-trn-box')._maj();
  }
  function wrap(nom, apres) {
    var f = window[nom]; if (typeof f !== 'function') return;
    window[nom] = function () { var r = f.apply(this, arguments); try { apres.apply(this, arguments); } catch (e) { console.error(e); } return r; };
  }
  wrap('editCommande', function (id) { remplir(cmd(id)); });
  wrap('dupliquerCommande', function (id) { remplir(cmd(id)); });
  var plus = document.querySelector("[onclick=\"openModal('modal-commande')\"]");
  if (plus) plus.addEventListener('click', function () { remplir(null); });
  // Enregistrement : on garde les champs livraison (et ceux des anciennes versions de la commande)
  var GARDE = ['zone', 'creneauDe', 'creneauA', 'lienLoc', 'reports', 'geo', 'region', 'fraisTransport', 'livOfferte'];
  var _sc = window.saveCommande;
  if (typeof _sc === 'function') window.saveCommande = function () {
    var id = ($('cmd-edit-id') || {}).value || '', avant = id ? cmd(id) : null, n = DB.commandes.length, last = DB.commandes[n - 1];
    var v = null;
    if ($('cmd-zone')) {
      var mode = modeForm(), ville = mode === 'livraison_ville', loin = mode === 'livraison_region' || mode === 'envoi_postal';
      v = { zone: ville ? $('cmd-zone').value.trim() : '', geo: ville ? geoForm() : null, lienLoc: ville ? $('cmd-loc').value.trim() : '',
        creneauDe: mode === 'retrait' ? '' : $('cmd-creneau-de').value, creneauA: mode === 'retrait' ? '' : $('cmd-creneau-a').value,
        region: loin ? $('cmd-region').value.trim() : '', fraisTransport: loin ? Math.round(parseFloat($('cmd-ftr').value) || 0) : 0, livOfferte: mode !== 'retrait' && $('cmd-offert').checked };
    }
    var r = _sc.apply(this, arguments);
    try {
      var apres = id ? cmd(id) : (DB.commandes.length > n ? DB.commandes[DB.commandes.length - 1] : null);
      if (apres && (apres !== avant || !id) && apres !== last) {
        if (avant) GARDE.forEach(function (k) { if (avant[k] !== undefined && apres[k] === undefined) apres[k] = avant[k]; });
        if (v) Object.keys(v).forEach(function (k) { if (v[k]) apres[k] = v[k]; else delete apres[k]; });
        // Client déjà livré : on reprend son quartier / sa position si rien n'est indiqué
        var m = memo(apres);
        if (m && apres.livraison === 'livraison_ville' && !apres.geo && !apres.zone && !coords(apres.lienLoc) && !detecter(apres.adresse)) { if (m.geo) apres.geo = m.geo; if (m.zone) apres.zone = m.zone; }
        if (apres.region && apres.fraisTransport) { var rg = regionDe(apres.region); T().fraisRegions[rg ? rg.nom : apres.region] = apres.fraisTransport; }
        retenir(apres);
        save();
      }
    } catch (e) { console.error(e); }
    return r;
  };

  // ── Page et menu ──
  (function () {
    var ref = document.querySelector('.sb-btn[onclick*="\'commandes\'"]');
    if (ref) { var b = document.createElement('button'); b.className = 'sb-btn'; b.setAttribute('onclick', "nav('tournees',this)"); b.innerHTML = '<span class="ic">🛵</span>Tournées coursier'; ref.parentNode.insertBefore(b, ref.nextSibling); }
    if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES.tournees = 'Tournées du coursier';
    var p = document.createElement('div'); p.className = 'page'; p.id = 'page-tournees'; p.innerHTML = '<div class="sh"><span class="sh-title">🛵 Tournées du coursier</span></div><div id="trn-root"></div>';
    var host = $('page-commandes') ? $('page-commandes').parentNode : document.body; host.appendChild(p);
    window.renderTournees = render;
    if (typeof RENDERS !== 'undefined') RENDERS.tournees = window.renderTournees;
  })();
  window.trnOrdonner = function (D) { return ordonner(candidats(D).pretes, D, (T().plans[D] || {}).ordre); };
})();
