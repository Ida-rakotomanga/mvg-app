/* MVG — Plan d'achat (Budget → onglet « 📦 Plan d'achat »).
   Panier de commandes (sélection multiple, paniers enregistrés), bandeau macro,
   liste d'achat réelle (besoin − déjà payé − stock − restes de tissu, format d'achat, meilleur fournisseur),
   fiche matières par commande (imprimable), partage WhatsApp par fournisseur, export Excel/CSV.
   Données : DB.planPaniers = [{id, nom, ids:[]}] ; sélection courante gardée dans ce navigateur. */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof getBudgetTotaux !== 'function') return;
  var E = _rlEsc, KS = 'mvg_plan_sel';
  function $(id) { return document.getElementById(id); }
  function N(x) { return _pn(String(x || '')).replace(/[^a-z0-9]+/g, ' ').trim().replace(/s\b/g, ''); }
  function NB(n) { return (Math.round((n || 0) * 100) / 100).toLocaleString('fr-FR'); }
  var ST = { q: '', ouvert: {}, ouvertCmd: {}, compOuvert: false };
  var FINIS = { delivered: 1, soldee: 1, cancelled: 1 };

  // ── Sélection ──
  function eligibles() {
    return DB.commandes.filter(function (c) { return c.statut !== 'cancelled' && getBudgetTotaux(c).lignes.length; });
  }
  function selIds() {
    var s = null; try { s = JSON.parse(localStorage.getItem(KS) || 'null'); } catch (e) {}
    var ok = {}; eligibles().forEach(function (c) { ok[c.id] = 1; });
    if (!Array.isArray(s)) return eligibles().filter(function (c) { return !FINIS[c.statut]; }).map(function (c) { return c.id; });
    return s.filter(function (id) { return ok[id]; });
  }
  function setSel(ids) { try { localStorage.setItem(KS, JSON.stringify(ids)); } catch (e) {} rendre(); }
  function cmd(id) { return DB.commandes.find(function (c) { return c.id === id; }); }

  // ── Références : matières premières, inventaire, fournisseurs ──
  // Rapprochement souple des noms : identiques, ou tous les mots de la fiche présents dans le nom de la matière (« Boutons noirs 12 mm » → fiche « Boutons »)
  var VIDES = { de: 1, du: 1, des: 1, la: 1, le: 1, les: 1, en: 1, a: 1, et: 1, pour: 1 };
  function mots(s) { return N(s).split(' ').filter(function (w) { return w && !VIDES[w]; }); }
  function proche(a, b) {
    if (N(a) === N(b)) return 3;
    var x = mots(a), y = mots(b); if (!x.length || !y.length) return 0;
    // la fiche (b) doit être le nom le plus général : « Boutons » ne doit pas prendre le stock de « Boutons-pression »
    return y.length <= x.length && y.every(function (w) { return x.indexOf(w) >= 0; }) ? 2 : 0;
  }
  function meilleur(liste, art, champ) {
    var best = null, sc = 0, ex = 0;
    (liste || []).forEach(function (o) { var s = proche(art, o[champ]); if (s > sc) { sc = s; best = o; ex = 1; } else if (s && s === sc) ex++; });
    return sc === 3 || (sc === 2 && ex === 1) ? best : null;   // ambigu (plusieurs candidats) = pas de rapprochement
  }
  function trouverMP(art) { return meilleur(DB.matieresPremieres, art, 'nom'); }
  function trouverInv(art) { return meilleur((DB.invAtelier || {}).items, art, 'nom'); }
  // Ce qu'on peut deviner sans rien demander
  function devinerUnite(art) {
    var a = N(art);
    if (estTissu(art) || /\b(elastique|sangle|cordon|cordelette|biai|ruban|doublure|molleton|velcro|bord cote|galon|passepoil)\b/.test(a)) return 'm';
    if (/\b(fil|cone|bobine)\b/.test(a)) return 'bobine';
    if (/\b(encre|poudre|colle)\b/.test(a)) return '';
    return 'pièce';
  }
  function devinerCat(art) {
    var a = N(art);
    if (estTissu(art)) return 'Tissu';
    if (/impression|dtf|flex|serigraph|transfert|broderie|vinyle|encre/.test(a)) return 'Impression';
    if (/emballage|sachet|carton|boite|papier soie|mailer/.test(a)) return 'Emballage';
    if (/bouton|fermeture|zip|curseur|oeillet|pression|boucle|mousqueton|anneau|etiquette/.test(a)) return 'Accessoire';
    return 'Fourniture';
  }
  function fourParDomaine(cat) {
    var L = (DB.fournisseurs || []).filter(function (f) { return f.domaine === cat || (cat === 'Accessoire' && f.domaine === 'Fourniture') || (cat === 'Fourniture' && f.domaine === 'Accessoire'); });
    return L.length ? { four: L[0], autres: L.length - 1 } : null;
  }
  window.planUnite = function (art) { var mp = trouverMP(art), inv = trouverInv(art); return (mp && mp.unite) || (inv && inv.unite) || devinerUnite(art); };
  var KL = 'mvg_plan_plustard';
  function plusTard() { try { return JSON.parse(localStorage.getItem(KL) || '{}') || {}; } catch (e) { return {}; } }
  function meilleurPrix(mp) {
    if (!mp || !(mp.prix || []).length) return null;
    var der = {};
    mp.prix.forEach(function (p) { if (!(p.prixUnitaire > 0)) return; var k = p.fournisseurId || '?'; if (!der[k] || String(p.date || '') >= String(der[k].date || '')) der[k] = p; });
    var best = null; Object.keys(der).forEach(function (k) { if (!best || der[k].prixUnitaire < best.prixUnitaire) best = der[k]; });
    if (!best) return null;
    var f = (DB.fournisseurs || []).find(function (x) { return x.id === best.fournisseurId; });
    return { pu: best.prixUnitaire, four: f || null };
  }
  var estTissu = function (a) { return /tissu|jersey|coton|wax|denim|molleton|polaire|satin/i.test(a || '') && !/thermocollant|entoilage|\bfil\b/i.test(a || ''); };

  // ── Calcul ──
  function calculer(ids) {
    var cmds = ids.map(cmd).filter(Boolean);
    var couv = window.tisCouverture ? window.tisCouverture(ids) : {};
    var arts = {}, B = { n: cmds.length, pieces: 0, ca: 0, acomptes: 0, prevu: 0, paye: 0, reste: 0 }, parCmd = [];
    cmds.forEach(function (c) {
      var t = getBudgetTotaux(c);
      B.ca += c.montant || 0; B.acomptes += c.acompte || 0; B.prevu += t.totalPrevu; B.paye += t.totalPaye; B.reste += t.reste;
      var pieces = 0, mats = {};
      (c.lignes || []).forEach(function (l) {
        pieces += l.qty || 1;
        if (!l.prixId) return;
        var prod = (DB.prix || []).find(function (p) { return p.id === l.prixId; }); if (!prod) return;
        var couvert = couv[c.id + '|' + l.prixId] || 0;
        (prod.matieres || []).forEach(function (m) {
          var art = m.article || 'Divers', k = cleArticle(art), q = (m.qty || 1) * (l.qty || 1), cout = Math.round((m.pu || 0) * q);
          var a = arts[k] || (arts[k] = { article: art, besoin: 0, prevu: 0, paye: 0, pu: m.pu || 0, restes: 0, cmds: {} });
          a.besoin += q; a.prevu += cout; a.cmds[c.id] = (a.cmds[c.id] || 0) + q;
          if (estTissu(art) && couvert) { var r = Math.min(couvert, l.qty || 1) * (m.qty || 1); a.restes += r; couvert -= Math.min(couvert, l.qty || 1); }
          mats[k] = mats[k] || { article: art, q: 0 }; mats[k].q += q;
        });
      });
      // Imprévus « matière en plus » de la commande : ils s'ajoutent au besoin
      (window.impMatieres ? window.impMatieres(c) : []).forEach(function (x) {
        var k = cleArticle(x.article), a = arts[k] || (arts[k] = { article: x.article, besoin: 0, prevu: 0, paye: 0, pu: x.q ? x.montant / x.q : 0, restes: 0, cmds: {} });
        a.besoin += x.q; a.prevu += x.montant; a.cmds[c.id] = (a.cmds[c.id] || 0) + x.q; if (x.paye) a.paye += x.montant;
        mats[k] = mats[k] || { article: x.article, q: 0 }; mats[k].q += x.q;
      });
      B.pieces += pieces;
      if (c.prodType === 'externe' && (c.moeExterneTotal || 0) > 0) {
        var km = 'moe externe';
        var am = arts[km] || (arts[km] = { article: 'Main-d\'œuvre externe', besoin: 0, prevu: 0, paye: 0, pu: 0, restes: 0, cmds: {}, service: true });
        am.besoin += Math.round(c.moeExterneTotal / (c.moeExternePU || 1)); am.prevu += c.moeExterneTotal; am.cmds[c.id] = (am.cmds[c.id] || 0) + Math.round(c.moeExterneTotal / (c.moeExternePU || 1));
      }
      t.lignes.forEach(function (l) { var k = l.isMOEExterne ? 'moe externe' : cleArticle(l.article); if (arts[k]) arts[k].paye += l.montantPaye; });
      parCmd.push({ c: c, pieces: pieces, mats: Object.keys(mats).map(function (k) { return mats[k]; }), t: t });
    });
    var liste = Object.keys(arts).map(function (k) {
      var a = arts[k], mp = trouverMP(a.article), inv = trouverInv(a.article), mpx = meilleurPrix(mp);
      a.mp = mp; a.inv = inv; a.cat = (mp && mp.categorie) || devinerCat(a.article);
      a.unite = (mp && mp.unite) || (inv && inv.unite) || (a.service ? '' : devinerUnite(a.article));
      a.uniteDevinee = !a.service && !(mp && mp.unite) && !(inv && inv.unite);
      a.dejaQ = a.pu > 0 ? Math.min(a.besoin, a.paye / a.pu) : (a.paye >= a.prevu && a.prevu > 0 ? a.besoin : 0);
      a.stock = a.service ? 0 : ((inv && inv.qty) || 0);
      a.aAcheter = Math.max(0, a.besoin - a.dejaQ - a.stock - a.restes);
      a.lotQte = mp && mp.lotQte > 0 ? mp.lotQte : 0; a.lotNom = (mp && mp.lotNom) || '';
      a.nbLots = a.lotQte ? Math.ceil(a.aAcheter / a.lotQte - 1e-9) : 0;
      a.qAchat = a.lotQte ? a.nbLots * a.lotQte : a.aAcheter;
      a.four = mpx ? mpx.four : null;
      a.sugg = !mpx && !a.service ? fourParDomaine(a.cat) : null;
      a.manque = [];
      if (!a.service) {
        if (a.uniteDevinee) a.manque.push('unité devinée : ' + (a.unite || 'sans unité'));
        if (!mp) a.manque.push('pas de fiche Matière première');
        else if (!a.lotQte) a.manque.push('format d\'achat inconnu (achat à la quantité exacte)');
        if (!mpx) a.manque.push(a.sugg ? 'prix fournisseur inconnu (fournisseur suggéré : ' + a.sugg.four.nom + ')' : 'aucun fournisseur (prix de Prix & Marges utilisé)');
        if (!inv && !estTissu(a.article)) a.manque.push('non relié à l\'Inventaire (stock compté à 0)');
      }
      a.puAchat = mpx ? mpx.pu : a.pu;
      a.cout = Math.round(a.qAchat * a.puAchat);
      a.eco = mpx && a.pu > mpx.pu ? Math.round((a.pu - mpx.pu) * a.qAchat) : 0;
      return a;
    }).sort(function (x, y) { return y.cout - x.cout || y.prevu - x.prevu; });
    B.aAcheter = liste.reduce(function (s, a) { return s + a.cout; }, 0);
    B.eco = liste.reduce(function (s, a) { return s + a.eco; }, 0);
    return { B: B, liste: liste, parCmd: parCmd };
  }

  // ── Rendu ──
  function boite() {
    var el = $('plan-box');
    if (!el) { var l = $('budget-recap'); if (!l) return null; el = document.createElement('div'); el.id = 'plan-box'; el.style.cssText = 'display:none;flex-direction:column;gap:14px'; l.parentNode.insertBefore(el, l.nextSibling); }
    return el;
  }
  function onglet() {
    if ($('budget-tab-plan')) return;
    var r = $('budget-tab-recap'); if (!r) return;
    var b = document.createElement('button'); b.className = 'stock-filter-chip'; b.id = 'budget-tab-plan'; b.textContent = '📦 Plan d\'achat';
    b.onclick = function () { setBudgetView('plan'); };
    r.parentNode.insertBefore(b, r.nextSibling);
  }
  function qte(n, a) { return NB(n) + (a.unite ? ' ' + E(a.unite) : ''); }
  function pluriel(m, n) { if (n < 2 || /[sxz]$/i.test(m)) return m; return /(eau|au|eu)$/i.test(m) ? m + 'x' : m + 's'; }
  function lot(a) {
    if (!a.aAcheter) return '—';
    if (!a.lotQte) return qte(a.qAchat, a);
    return a.nbLots + ' ' + E(pluriel(a.lotNom || 'lot', a.nbLots)) + ' de ' + qte(a.lotQte, a);
  }

  function rendre() {
    onglet();
    var el = boite(); if (!el) return;
    var plan = typeof _budgetView !== 'undefined' && _budgetView === 'plan';
    var tp = $('budget-tab-plan'); if (tp) tp.classList.toggle('active', plan);
    el.style.display = plan ? 'flex' : 'none';
    if (!plan) return;
    ['budget-list', 'budget-recap'].forEach(function (i) { if ($(i)) $(i).style.display = 'none'; });
    ['budget-tab-cmd', 'budget-tab-recap'].forEach(function (i) { if ($(i)) $(i).classList.remove('active'); });
    var ti = $('budget-title'); if (ti) ti.textContent = 'Plan d\'achat — ce que représentent les commandes choisies';
    var fs = $('budget-filtre-statut'); if (fs) fs.style.display = 'none';

    var ids = selIds(), on = {}; ids.forEach(function (i) { on[i] = 1; });
    var R = calculer(ids), B = R.B, caisse = getCaisse().nette, apres = caisse - B.aAcheter;
    var tous = eligibles(), q = _pn(ST.q);
    var vus = tous.filter(function (c) { return !q || _pn((c.client || '') + ' #' + c.id + ' ' + (c.articles || '')).indexOf(q) >= 0; });
    var paniers = DB.planPaniers || [];

    var stat = function (lib, v, col, sous) { return '<div style="min-width:110px"><div style="font-size:9.5px;color:var(--tx3);text-transform:uppercase;letter-spacing:.05em">' + lib + '</div><div style="font-family:var(--mono);font-weight:700;font-size:15px;color:' + (col || 'var(--tx)') + '">' + v + '</div>' + (sous ? '<div style="font-size:10px;color:var(--tx3)">' + sous + '</div>' : '') + '</div>'; };
    var marge = B.ca - B.prevu;
    var html = '<div class="card" style="padding:14px 16px;border-left:3px solid var(--gd2)">' +
      '<div style="display:flex;gap:16px;flex-wrap:wrap">' +
      stat('Commandes', B.n, 'var(--gd2)', NB(B.pieces) + ' pièce(s)') +
      stat('Chiffre d\'affaires', fmt(B.ca), 'var(--gd2)') +
      stat('Coût matières', fmt(B.prevu), 'var(--am2)') +
      stat('Marge sur matières', fmt(marge), marge >= 0 ? 'var(--gr3)' : 'var(--rd2)', B.ca > 0 ? Math.round(marge / B.ca * 100) + ' %' : '') +
      stat('Acomptes reçus', fmt(B.acomptes), 'var(--gr3)') +
      stat('Déjà payé', fmt(B.paye), 'var(--gr3)') +
      stat('À acheter', fmt(B.aAcheter), 'var(--rd2)', 'après stock, restes et lots complets') +
      stat('Caisse après achats', fmt(apres), apres >= 0 ? 'var(--gr3)' : 'var(--rd2)', (apres >= 0 ? '✅ ' : '⚠ il manque ' + fmt(-apres) + ' · ') + 'caisse ' + fmt(caisse)) +
      '</div>' + (B.eco > 0 ? '<div style="font-size:11px;color:var(--gr3);margin-top:6px">💡 En prenant le meilleur fournisseur, vous économisez environ ' + fmt(B.eco) + ' par rapport aux prix de Prix & Marges.</div>' : '') + '</div>';

    // Panier de commandes
    html += '<div class="card" style="padding:12px 14px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px">' +
      '<b style="color:var(--tx);font-size:12px;margin-right:4px">🛒 Commandes choisies : ' + ids.length + ' / ' + tous.length + '</b>' +
      '<button class="btn-sm" data-act="tout" style="padding:2px 8px;font-size:10px">Tout</button>' +
      '<button class="btn-sm" data-act="aucune" style="padding:2px 8px;font-size:10px">Aucune</button>' +
      '<button class="btn-sm" data-act="encours" style="padding:2px 8px;font-size:10px">En cours</button>' +
      '<select class="btn-sm" id="plan-statut" style="font-size:10px;padding:2px 6px"><option value="">Par statut…</option>' + Object.keys(CMD_STATUS).filter(function (k) { return k !== 'cancelled'; }).map(function (k) { return '<option value="' + k + '">' + E((CMD_STATUS[k] || {}).label || k) + '</option>'; }).join('') + '</select>' +
      '<input class="inp" id="plan-q" placeholder="🔍 Client, n°…" value="' + E(ST.q) + '" style="width:150px;padding:4px 8px;font-size:11px;margin-left:auto"></div>' +
      (paniers.length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;font-size:11px"><span style="color:var(--tx3)">Paniers enregistrés :</span>' + paniers.map(function (p) { return '<span class="stock-filter-chip" style="padding:2px 8px;font-size:10.5px"><span data-panier="' + E(p.id) + '" style="cursor:pointer">' + E(p.nom) + ' (' + p.ids.length + ')</span> <span data-supp="' + E(p.id) + '" title="Supprimer ce panier" style="cursor:pointer;color:var(--rd2)">×</span></span>'; }).join('') + '</div>' : '') +
      '<div style="max-height:260px;overflow:auto;border:1px solid var(--br);border-radius:var(--r8)">' +
      (vus.length ? vus.map(function (c) {
        var t = getBudgetTotaux(c), col = getCmdColor(c.id).bg;
        return '<label style="display:flex;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid var(--br);cursor:pointer;font-size:12px;' + (on[c.id] ? '' : 'opacity:.55') + '">' +
          '<input type="checkbox" data-cmd="' + E(c.id) + '" ' + (on[c.id] ? 'checked' : '') + '>' +
          '<span style="font-family:var(--mono);color:' + col + '">#' + E(c.id) + '</span><b style="color:var(--tx)">' + E(c.client || '—') + '</b>' +
          '<span style="color:var(--tx3);font-size:10.5px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + E((c.articles || '').slice(0, 60)) + '</span>' +
          cmdStatusBadge(c.statut) +
          '<span style="font-family:var(--mono);font-size:10.5px;color:' + (t.reste > 0 ? 'var(--rd2)' : 'var(--gr3)') + ';white-space:nowrap">' + (t.reste > 0 ? fmt(t.reste) + ' à payer' : '✓ payé') + '</span></label>';
      }).join('') : '<div style="padding:12px;font-size:11px;color:var(--tx3)">Aucune commande avec un budget (produits de Prix & Marges).</div>') +
      '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px;align-items:center;flex-wrap:wrap"><input class="inp" id="plan-nom" placeholder="Nom du panier (ex. Semaine 51)" style="width:220px;padding:4px 8px;font-size:11px"><button class="btn-sm" data-act="garder" style="padding:3px 9px;font-size:10.5px">💾 Enregistrer ce panier</button></div></div>';

    // Liste d'achat
    var parFour = {};
    R.liste.forEach(function (a) { if (!a.aAcheter || a.service) return; var f0 = a.four || (a.sugg && a.sugg.four), k = f0 ? f0.id : ''; a.fBon = f0 || null; (parFour[k] = parFour[k] || []).push(a); });
    html += '<div class="table-card"><div style="padding:10px 14px;display:flex;gap:6px;align-items:center;flex-wrap:wrap"><strong style="color:var(--tx);font-size:12px">🧾 Liste d\'achat — ce qu\'il faut vraiment acheter</strong>' +
      '<button class="btn-sm" onclick="exportTableXLSX(\'plan-table\',\'plan_achat\')" style="padding:2px 8px;font-size:10px;margin-left:auto">↓ Excel</button>' +
      '<button class="btn-sm" onclick="exportTableCSV(\'plan-table\',\'plan_achat\')" style="padding:2px 8px;font-size:10px">↓ CSV</button></div>' +
      '<div style="overflow-x:auto"><table id="plan-table" style="width:100%;font-size:12px;border-collapse:collapse;min-width:760px"><thead><tr style="color:var(--tx3);font-size:9.5px;text-transform:uppercase;letter-spacing:.04em">' +
      ['Matière', 'Besoin', 'Déjà payé', 'Stock / restes', 'À acheter', 'Format d\'achat', 'Fournisseur', 'Coût'].map(function (h, i) { return '<th style="padding:8px 10px;text-align:' + (i ? 'right' : 'left') + ';font-weight:600">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (R.liste.length ? R.liste.map(function (a) {
        var k = cleArticle(a.article), op = ST.ouvert[k];
        var st = [a.stock ? qte(a.stock, a) + ' en stock' : '', a.restes ? qte(a.restes, a) + ' en restes' : ''].filter(Boolean).join('<br>') || '—';
        var row = '<tr data-art="' + E(k) + '" style="border-top:1px solid var(--br);cursor:pointer">' +
          '<td style="padding:7px 10px;color:var(--tx);font-weight:600">' + (op ? '▾ ' : '▸ ') + E(a.article) + '</td>' +
          '<td style="padding:7px 10px;text-align:right;font-family:var(--mono)">' + qte(a.besoin, a) + '</td>' +
          '<td style="padding:7px 10px;text-align:right;font-family:var(--mono);color:var(--gr3)">' + (a.paye ? fmt(a.paye) : '—') + '</td>' +
          '<td style="padding:7px 10px;text-align:right;font-family:var(--mono);color:var(--cy2)">' + st + '</td>' +
          '<td style="padding:7px 10px;text-align:right;font-family:var(--mono);font-weight:700;color:' + (a.aAcheter ? 'var(--rd2)' : 'var(--gr3)') + '">' + (a.aAcheter ? qte(a.aAcheter, a) : '✓ rien') + '</td>' +
          '<td style="padding:7px 10px;text-align:right">' + lot(a) + '</td>' +
          '<td style="padding:7px 10px;text-align:right;font-size:11px">' + (a.service ? '—' : a.four ? E(a.four.nom) + '<br><span style="font-family:var(--mono);color:var(--tx3)">' + fmt(a.puAchat) + (a.unite ? '/' + E(a.unite) : '') + '</span>' + (a.eco ? '<br><span style="color:var(--gr3)">−' + fmt(a.eco) + '</span>' : '') : a.sugg ? '<span style="color:var(--tx2)">' + E(a.sugg.four.nom) + '</span>' + (a.sugg.autres ? ' <span style="color:var(--tx3)">(+' + a.sugg.autres + ')</span>' : '') + '<br><span style="color:var(--tx3)">suggéré · prix Prix & Marges</span>' : '<span style="color:var(--tx3)">prix Prix & Marges</span>') + '</td>' +
          '<td style="padding:7px 10px;text-align:right;font-family:var(--mono);font-weight:700;color:var(--am2)">' + (a.cout ? fmt(a.cout) : '—') + '</td></tr>';
        if (op) row += '<tr><td colspan="8" style="padding:4px 10px 10px 28px;font-size:11px;color:var(--tx2)">' + Object.keys(a.cmds).map(function (id) { var c = cmd(id); return '#' + E(id) + ' ' + E(c ? c.client : '') + ' : <b>' + qte(a.cmds[id], a) + '</b>'; }).join(' · ') + '</td></tr>';
        return row;
      }).join('') : '<tr><td colspan="8" class="empty">Cochez des commandes pour voir les matières.</td></tr>') +
      '</tbody>' + (R.liste.length ? '<tfoot><tr style="border-top:2px solid var(--br)"><td colspan="7" style="padding:8px 10px;font-weight:700;color:var(--tx)">Total à acheter</td><td style="padding:8px 10px;text-align:right;font-family:var(--mono);font-weight:700;color:var(--rd2)">' + fmt(B.aAcheter) + '</td></tr></tfoot>' : '') + '</table></div>' +
      '<div style="padding:8px 14px;font-size:10.5px;color:var(--tx3)">« Déjà payé » vient des paiements du Budget. Le stock vient de l\'Inventaire de l\'atelier (même nom de matière) et des restes de tissu (un article = un seul morceau). Le format d\'achat et le meilleur fournisseur se règlent dans Achats → Matières premières.</div></div>';

    // À compléter plus tard (jamais bloquant)
    var pt = plusTard(), aComp = R.liste.filter(function (a) { return a.manque.length && !pt[cleArticle(a.article)]; });
    var sansFiche = R.liste.filter(function (a) { return !a.service && (!a.mp || !a.mp.unite); }).length;
    if (aComp.length || sansFiche) {
      html += '<details class="card" style="padding:10px 14px"' + (ST.compOuvert ? ' open' : '') + ' id="plan-comp"><summary style="cursor:pointer;font-size:12px;color:var(--tx)">⏳ <b>' + aComp.length + ' info(s) à compléter plus tard</b> <span style="color:var(--tx3)">— le calcul fonctionne déjà avec des valeurs prudentes, rien n\'est faussé</span></summary>' +
        (sansFiche ? '<div style="margin:8px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:11.5px"><button class="btn-sm gold" data-act="auto" style="padding:3px 10px;font-size:11px">⚡ Remplir automatiquement</button><span style="color:var(--tx3)">Crée les fiches Matières premières manquantes (nom, catégorie, unité devinés) et complète les unités vides. Aucun prix ni fournisseur n\'est inventé.</span></div>' : '') +
        aComp.map(function (a) {
          return '<div style="border-top:1px solid var(--br);padding:6px 0;font-size:11.5px;display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap"><b style="color:var(--tx);min-width:120px">' + E(a.article) + '</b><span style="flex:1;color:var(--tx3)">' + a.manque.map(E).join(' · ') + '</span>' +
            '<button class="btn-sm" data-fiche="' + E(cleArticle(a.article)) + '" style="padding:2px 8px;font-size:10px">Compléter</button><button class="btn-sm" data-tard="' + E(cleArticle(a.article)) + '" style="padding:2px 8px;font-size:10px">Plus tard</button></div>';
        }).join('') + (Object.keys(pt).length ? '<div style="font-size:10.5px;color:var(--tx3);margin-top:6px">' + Object.keys(pt).length + ' info(s) mise(s) de côté. <span data-act="revoir" style="cursor:pointer;text-decoration:underline">Tout réafficher</span></div>' : '') + '</details>';
    }

    // Bons de commande fournisseur
    var fk = Object.keys(parFour);
    if (fk.length) {
      html += '<div class="card" style="padding:12px 14px"><b style="color:var(--tx);font-size:12px">📲 Commander aux fournisseurs</b><div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">' +
        fk.map(function (k) {
          var L = parFour[k], f = L[0].fBon, tot = L.reduce(function (s, a) { return s + a.cout; }, 0);
          return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 8px;background:var(--s3);border-radius:var(--r8);font-size:12px"><b style="color:var(--tx)">' + (f ? E(f.nom) : 'Sans fournisseur enregistré') + '</b>' +
            '<span style="color:var(--tx3);font-size:11px">' + L.length + ' matière(s) · ' + fmt(tot) + '</span>' +
            '<button class="btn-sm gold" data-wa="' + E(k) + '" style="padding:3px 10px;font-size:10.5px;margin-left:auto">📲 WhatsApp</button>' +
            '<button class="btn-sm" data-copie="' + E(k) + '" style="padding:3px 10px;font-size:10.5px">Copier</button></div>';
        }).join('') + '</div></div>';
    }

    // Vue micro : par commande
    html += '<div class="card" style="padding:12px 14px"><div style="display:flex;align-items:center;gap:6px"><b style="color:var(--tx);font-size:12px">🧵 Matières par commande</b><button class="btn-sm" data-act="imprimer" style="padding:2px 8px;font-size:10px;margin-left:auto">🖨 Imprimer les fiches</button></div>' +
      (R.parCmd.length ? R.parCmd.map(function (x) {
        var o = ST.ouvertCmd[x.c.id];
        return '<div style="border-top:1px solid var(--br);padding:7px 0;font-size:12px"><div data-cmdo="' + E(x.c.id) + '" style="cursor:pointer"><span style="font-family:var(--mono);color:' + getCmdColor(x.c.id).bg + '">#' + E(x.c.id) + '</span> <b style="color:var(--tx)">' + E(x.c.client || '') + '</b> — ' + NB(x.pieces) + ' pièce(s) : ' +
          '<span style="color:var(--tx2)">' + x.mats.map(function (m) { var a = R.liste.find(function (z) { return cleArticle(z.article) === cleArticle(m.article); }) || {}; return NB(m.q) + (a.unite ? ' ' + E(a.unite) : '') + ' ' + E(m.article); }).join(', ') + '</span>' +
          ' <span style="color:var(--tx3)">' + (o ? '▴' : '▾') + '</span></div>' +
          (o ? '<div style="margin:6px 0 0 14px;font-size:11px;color:var(--tx3)">Coût prévu ' + fmt(x.t.totalPrevu) + ' · payé ' + fmt(x.t.totalPaye) + ' · reste ' + fmt(x.t.reste) + ' <button class="btn-sm" data-ouvrir="' + E(x.c.id) + '" style="padding:1px 8px;font-size:10px">Ouvrir la commande</button></div>' : '') + '</div>';
      }).join('') : '<div style="font-size:11px;color:var(--tx3);padding:6px 0">Aucune commande choisie.</div>') + '</div>';

    el.innerHTML = html;
    el._R = R; el._parFour = parFour;
  }

  // ── Remplissage automatique (uniquement ce qui se déduit des données) ──
  function remplirAuto(R) {
    var crees = 0, maj = 0;
    if (!DB.matieresPremieres) DB.matieresPremieres = [];
    (R.liste || []).forEach(function (a) {
      if (a.service) return;
      var u = (a.inv && a.inv.unite) || devinerUnite(a.article);
      if (!a.mp) { DB.matieresPremieres.push({ id: uid('mp'), nom: a.article, categorie: devinerCat(a.article), unite: u, notes: 'Créée automatiquement depuis Prix & Marges — à vérifier', lotQte: 0, lotNom: '', prix: [] }); crees++; }
      else if (!a.mp.unite) { a.mp.unite = u; maj++; }
    });
    if (crees || maj) { save(); showToast('⚡ ' + crees + ' fiche(s) créée(s), ' + maj + ' unité(s) complétée(s)', 4000); }
    else showToast('Rien à remplir automatiquement', 2500);
    ST.compOuvert = true; rendre();
  }
  function ouvrirFiche(a) {
    if (a.mp) { openModalMatiere(a.mp.id); return; }
    openModalMatiere();
    var s = function (id, v) { var x = $(id); if (x) x.value = v; };
    s('matiere-nom', a.article); s('matiere-categorie', devinerCat(a.article)); s('matiere-unite', (a.inv && a.inv.unite) || devinerUnite(a.article));
  }
  var _sm = window.saveMatiere;
  if (typeof _sm === 'function') window.saveMatiere = function () { var r = _sm.apply(this, arguments); try { if (_budgetView === 'plan' && $('plan-box') && $('plan-box').style.display !== 'none') rendre(); } catch (e) {} return r; };

  // ── Texte d'un bon de commande ──
  function texteBon(L, f) {
    return 'Bonjour' + (f && f.contact ? ' ' + f.contact : f ? ' ' + f.nom : '') + ',\nJe voudrais commander :\n' +
      L.map(function (a) { return '- ' + a.article + ' : ' + (a.lotQte ? a.nbLots + ' ' + pluriel(a.lotNom || 'lot', a.nbLots) + ' de ' + NB(a.lotQte) + (a.unite ? ' ' + a.unite : '') : NB(a.qAchat) + (a.unite ? ' ' + a.unite : '')); }).join('\n') +
      '\nMerci de me confirmer le prix et la disponibilité.\n' + (typeof BN === 'function' ? BN() : 'MVG');
  }
  function telWa(t) { var d = String(t || '').replace(/\D/g, ''); if (!d) return ''; if (d.indexOf('261') === 0) return d; if (d.charAt(0) === '0') return '261' + d.slice(1); return d.length === 9 ? '261' + d : d; }

  // ── Impression des fiches matières ──
  function imprimer(R) {
    var w = window.open('', '_blank'); if (!w) { showToast('Autorisez les fenêtres pour imprimer.', 4000); return; }
    var corps = R.parCmd.map(function (x) {
      return '<div class="f"><h2>#' + E(x.c.id) + ' — ' + E(x.c.client || '') + '</h2><p>' + E(x.c.articles || '') + ' · ' + NB(x.pieces) + ' pièce(s)' + (x.c.dateLivraison ? ' · livraison ' + E(x.c.dateLivraison) : '') + '</p><table>' +
        x.mats.map(function (m) { var a = R.liste.find(function (z) { return cleArticle(z.article) === cleArticle(m.article); }) || {}; return '<tr><td class="c">☐</td><td>' + E(m.article) + '</td><td class="q">' + NB(m.q) + ' ' + E(a.unite || '') + '</td></tr>'; }).join('') + '</table></div>';
    }).join('');
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiches matières</title><style>body{font-family:Arial,sans-serif;margin:20px;color:#111}.f{page-break-inside:avoid;border:1px solid #999;border-radius:6px;padding:10px 14px;margin-bottom:14px}h2{font-size:16px;margin:0 0 4px}p{margin:0 0 8px;color:#555;font-size:12px}table{width:100%;border-collapse:collapse;font-size:13px}td{border-top:1px solid #ddd;padding:5px}.c{width:24px;font-size:16px}.q{text-align:right;font-weight:bold}</style></head><body><h1 style="font-size:18px">Fiches matières — préparation atelier</h1>' + corps + '<script>setTimeout(function(){print()},300)<\/script></body></html>');
    w.document.close();
  }

  // ── Interactions ──
  document.addEventListener('click', function (e) {
    var el = $('plan-box'); if (!el || !el.contains(e.target)) return;
    var t = e.target, g = function (a) { var n = t.closest('[' + a + ']'); return n ? n.getAttribute(a) : null; };
    var act = g('data-act');
    if (act === 'tout') return setSel(eligibles().map(function (c) { return c.id; }));
    if (act === 'aucune') return setSel([]);
    if (act === 'encours') return setSel(eligibles().filter(function (c) { return !FINIS[c.statut]; }).map(function (c) { return c.id; }));
    if (act === 'garder') {
      var nom = ($('plan-nom').value || '').trim(); if (!nom) { showToast('Donnez un nom au panier.', 3000); return; }
      DB.planPaniers = (DB.planPaniers || []).filter(function (p) { return p.nom !== nom; }).concat([{ id: uid('pn'), nom: nom, ids: selIds() }]);
      save(); showToast('💾 Panier « ' + nom + ' » enregistré', 3000); return rendre();
    }
    if (act === 'imprimer') return imprimer(el._R);
    if (act === 'auto') return remplirAuto(el._R);
    if (act === 'revoir') { try { localStorage.removeItem(KL); } catch (e) {} ST.compOuvert = true; return rendre(); }
    var tard = g('data-tard'); if (tard) { var o = plusTard(); o[tard] = 1; try { localStorage.setItem(KL, JSON.stringify(o)); } catch (e) {} ST.compOuvert = true; return rendre(); }
    var fi = g('data-fiche'); if (fi) { var a0 = (el._R.liste || []).find(function (z) { return cleArticle(z.article) === fi; }); if (a0) ouvrirFiche(a0); return; }
    var p = g('data-panier'); if (p) { var pa = (DB.planPaniers || []).find(function (x) { return x.id === p; }); if (pa) setSel(pa.ids.slice()); return; }
    var s = g('data-supp'); if (s) { if (!confirm('Supprimer ce panier ? (les commandes ne sont pas touchées)')) return; DB.planPaniers = (DB.planPaniers || []).filter(function (x) { return x.id !== s; }); save(); return rendre(); }
    var art = g('data-art'); if (art !== null) { ST.ouvert[art] = !ST.ouvert[art]; return rendre(); }
    var co = g('data-cmdo'); if (co) { ST.ouvertCmd[co] = !ST.ouvertCmd[co]; return rendre(); }
    var ov = g('data-ouvrir'); if (ov) return editCommande(ov);
    var wa = g('data-wa'), cp = g('data-copie');
    if (wa !== null || cp !== null) {
      var k = wa !== null ? wa : cp, L = (el._parFour || {})[k] || [], f = L.length ? L[0].fBon : null, txt = texteBon(L, f);
      if (cp !== null) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { showToast('📋 Liste copiée', 2500); }, function () { prompt('Copiez la liste :', txt); }); return; }
      var tel = f ? telWa(f.telephone) : '';
      window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(txt), '_blank');
    }
  });
  document.addEventListener('change', function (e) {
    var el = $('plan-box'); if (!el || !el.contains(e.target)) return;
    var id = e.target.getAttribute('data-cmd');
    if (id) { var s = selIds().filter(function (x) { return x !== id; }); if (e.target.checked) s.push(id); return setSel(s); }
    if (e.target.id === 'plan-statut' && e.target.value) { var v = e.target.value; setSel(eligibles().filter(function (c) { return c.statut === v; }).map(function (c) { return c.id; })); }
  });
  document.addEventListener('toggle', function (e) { if (e.target && e.target.id === 'plan-comp') ST.compOuvert = e.target.open; }, true);
  var _tq = null;
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'plan-q') return;
    ST.q = e.target.value; clearTimeout(_tq);
    _tq = setTimeout(function () { rendre(); var i = $('plan-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250);
  });

  // ── Branchement sur la page Budget ──
  var _rb = window.renderBudget;
  if (typeof _rb === 'function') {
    window.renderBudget = function () {
      var r = _rb.apply(this, arguments);
      var fs = $('budget-filtre-statut'); if (fs && _budgetView !== 'plan') fs.style.display = '';
      try { rendre(); } catch (e) { console.error('plan', e); }
      return r;
    };
    if (typeof RENDERS !== 'undefined') RENDERS.budget = window.renderBudget;
  }
  onglet();

  // Résumé des matières d'une commande (utilisé dans la fiche commande)
  window.planResumeCmd = function (c) {
    try {
      var R = calculer([c.id]); if (!R.parCmd.length) return '';
      var x = R.parCmd[0];
      return x.mats.map(function (m) { var a = R.liste.find(function (z) { return cleArticle(z.article) === cleArticle(m.article); }) || {}; return NB(m.q) + (a.unite ? ' ' + a.unite : '') + ' ' + m.article; }).join(', ');
    } catch (e) { return ''; }
  };
})();
