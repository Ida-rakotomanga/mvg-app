/* MVG — Pointage de présence des employés + heures + salaire d'après les heures. Chargé après mvg_menu.js.
   Données : DB.pointages = [{id:"pt_<empId>_<date>", empId, date, statut, in, out, pause, demande, note}]
             DB.pointageCfg = {debut, fin, pause, majHsup}      employé : emp.heuresHebdo (40 ou 48) */
(function () {
  'use strict';
  if (typeof DB === 'undefined' || typeof nav !== 'function') return;

  // <<PTG-CORE
  var PTG_DEF = { debut: '08:00', fin: '16:30', pause: 30, majHsup: 30 };
  function tm(s) { var m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function hm(min) { min = Math.round(min || 0); var s = min < 0 ? '-' : ''; min = Math.abs(min); return s + Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0'); }
  function ymd(d) { var p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function parseD(s) { var a = String(s).split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function hebdoOf(emp) { return emp.heuresHebdo === 48 ? 48 : 40; }
  function jourTravaille(emp, date) { var w = parseD(date).getDay(); return w >= 1 && w <= 5 ? true : (w === 6 && hebdoOf(emp) === 48); }
  function enConge(emp, date) { return (emp.conges || []).some(function (c) { return c.statut === 'approuve' && c.dateDebut && c.dateFin && date >= c.dateDebut && date <= c.dateFin; }); }
  // Calcule une journée. rec = enregistrement de pointage (ou null).
  function dayCalc(emp, date, rec, cfg) {
    cfg = Object.assign({}, PTG_DEF, cfg || {});
    var S = tm(cfg.debut), F = tm(cfg.fin), trav = jourTravaille(emp, date);
    var prevu = trav ? (F - S - cfg.pause) : 0;
    var r = { date: date, prevu: prevu, fait: 0, sup: 0, retard: 0, depAnt: 0, paye: 0, statut: rec ? rec.statut : '', etat: '', travaille: trav };
    var st = rec ? rec.statut : (enConge(emp, date) ? 'conge' : '');
    r.statut = st;
    if (st === 'conge' || st === 'ferie') { r.paye = prevu; r.etat = st === 'conge' ? 'Congé payé' : 'Jour férié payé'; return r; }
    if (st === 'absent') { r.etat = 'Absent'; return r; }
    if (!rec || st !== 'present') { r.etat = trav ? 'Non renseigné' : 'Repos'; return r; }
    var a = tm(rec.in), b = tm(rec.out);
    if (a === null || b === null || b <= a) { r.etat = a !== null && b === null ? 'Départ à saisir' : 'Heures à saisir'; return r; }
    var na = Math.max(a, S), nb = Math.min(b, F), normal = Math.max(0, nb - na);
    var pause = rec.pause != null && rec.pause !== '' ? +rec.pause : cfg.pause;
    if (normal > 240) normal -= pause;
    var early = Math.max(0, Math.min(S, b) - a), late = Math.max(0, b - Math.max(F, a));
    if (!trav) { r.sup = rec.demande ? (b - a) : 0; r.etat = rec.demande ? 'Jour non travaillé — demandé' : 'Jour non travaillé (non compté)'; return r; }
    r.fait = Math.max(0, normal); r.paye = r.fait;
    r.sup = rec.demande ? early + late : 0;
    r.retard = a > S ? a - S : 0; r.depAnt = b < F ? F - b : 0;
    r.etat = r.retard > 0 ? 'Retard ' + r.retard + ' min' : (r.depAnt > 0 ? 'Départ anticipé' : 'OK');
    return r;
  }
  // Calcule un mois pour un employé. today = Date (limite du calcul).
  function monthCalc(emp, mois, recs, cfg, today) {
    cfg = Object.assign({}, PTG_DEF, cfg || {});
    var y = +mois.slice(0, 4), m = +mois.slice(5, 7), nb = new Date(y, m, 0).getDate(), tj = ymd(today), idx = {};
    (recs || []).forEach(function (r) { if (r.empId === emp.id) idx[r.date] = r; });
    var jours = [], T = { prevu: 0, paye: 0, fait: 0, sup: 0, retard: 0, absJ: 0, nonRens: 0, congeJ: 0, presJ: 0 };
    for (var d = 1; d <= nb; d++) {
      var date = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), rec = idx[date] || null;
      if (date > tj || (date === tj && !rec)) continue;
      var c = dayCalc(emp, date, rec, cfg); jours.push(c);
      T.prevu += c.prevu; T.paye += c.paye; T.fait += c.fait; T.sup += c.sup; T.retard += c.retard;
      if (c.travaille) { if (c.statut === 'absent') T.absJ++; else if (c.statut === 'conge' || c.statut === 'ferie') T.congeJ++; else if (c.statut === 'present' && c.fait > 0) T.presJ++; else if (!c.statut) T.nonRens++; }
    }
    var base = emp.salaireBase || 0, h = hebdoOf(emp), taux = base > 0 ? base / (h * 52 / 12) : 0;
    var manquant = Math.max(0, T.prevu - T.paye), retenue = Math.round(taux * manquant / 60);
    var hsupPay = Math.round(taux * (1 + (cfg.majHsup || 0) / 100) * T.sup / 60);
    var salaire = Math.max(0, base - retenue) + hsupPay;
    return { jours: jours, T: T, hebdo: h, taux: taux, manquant: manquant, retenue: retenue, hsupPay: hsupPay, salaire: Math.round(salaire), base: base };
  }
  // PTG-CORE>>

  var $ = function (id) { return document.getElementById(id); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FM = function (n) { return (typeof fmt === 'function' ? fmt(n) : Math.round(n) + ' Ar').replace(/[  ]/g, ' '); };
  var EXC48 = [['fotsy', 'kely'], ['finoana'], ['marovavy'], ['hoby']];

  function cfg() { if (!DB.pointageCfg) DB.pointageCfg = {}; return Object.assign({}, PTG_DEF, DB.pointageCfg); }
  function recs() { if (!Array.isArray(DB.pointages)) DB.pointages = []; return DB.pointages; }
  function sauver() { if (typeof save === 'function') save(); }
  function ok(m) { if (typeof showToast === 'function') showToast(m, 4000); }
  function emps() { return DB.employes || []; }
  function initHebdo() {
    var ch = false;
    emps().forEach(function (e) {
      if (e.heuresHebdo) return; var n = String(e.nom || '').toLowerCase();
      var hp = 0; (e.postes || []).forEach(function (id) { var p = (DB.postes || []).find(function (x) { return x.id === id; }); if (p && p.heures > hp) hp = p.heures; });
      if (hp === 40 || hp === 48) { e.heuresHebdo = hp; ch = true; return; }
      var ex = EXC48.some(function (w) { return w.every(function (x) { return n.indexOf(x) >= 0; }); });
      e.heuresHebdo = ex ? 48 : 40; ch = true;
    });
    if (ch) sauver();
  }
  function getRec(empId, date) { return recs().find(function (r) { return r.empId === empId && r.date === date; }) || null; }
  function upsert(empId, date, patch) {
    var r = getRec(empId, date);
    if (!r) { r = { id: 'pt_' + empId + '_' + date, empId: empId, date: date, statut: 'present', in: '', out: '', pause: '', demande: false, note: '' }; recs().push(r); }
    Object.assign(r, patch); sauver(); return r;
  }
  function nowHM() { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  var ST = { date: ymd(new Date()), mois: ymd(new Date()).slice(0, 7), vue: 'jour', detail: {} };

  function css() {
    if ($('ptg-css')) return; var s = document.createElement('style'); s.id = 'ptg-css';
    s.textContent = '.ptg-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.ptg-row{display:grid;grid-template-columns:minmax(120px,1.3fr) 120px 110px 110px auto minmax(150px,1.2fr);gap:8px;align-items:center;padding:8px 10px;border-top:1px solid var(--br);font-size:12px}.ptg-row:hover{background:var(--s3)}.ptg-row .inp{padding:4px 6px;font-size:12px}.ptg-b{border-radius:10px;padding:1px 8px;font-size:10px;font-weight:600}' +
      '@media(max-width:820px){.ptg-row{grid-template-columns:1fr 1fr}.ptg-row>:first-child{grid-column:1/-1}}';
    document.head.appendChild(s);
  }
  function buildPage() {
    if ($('page-pointage')) return; css();
    var p = document.createElement('div'); p.className = 'page'; p.id = 'page-pointage';
    p.innerHTML = '<div class="sh"><span class="sh-title">🕘 Pointage des employés</span></div><div id="ptg-root"></div>';
    var host = $('page-employes') ? $('page-employes').parentNode : (document.querySelector('.main') || document.body); host.appendChild(p);
  }

  function badge(txt, col) { return '<span class="ptg-b" style="background:' + col + '22;color:' + col + '">' + E(txt) + '</span>'; }
  function etatBadge(c) {
    if (c.etat === 'OK') return badge('✓ OK', '#56d364');
    if (/^Retard|anticip/.test(c.etat)) return badge(c.etat, '#e3b341');
    if (c.etat === 'Absent') return badge('Absent', '#f85149');
    if (/payé/.test(c.etat)) return badge(c.etat, '#58a6ff');
    return badge(c.etat || '—', '#8b949e');
  }

  function render() {
    var root = $('ptg-root'); if (!root) return; initHebdo();
    var C = cfg(), h = '<div class="ptg-tabs">' + [['jour', '📅 Pointage du jour'], ['mois', '📊 Heures & salaires du mois'], ['regles', '⚙ Règles & horaires']].map(function (t) { return '<button class="btn-sm ' + (ST.vue === t[0] ? 'gold' : '') + '" onclick="ptgVue(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>';
    if (!emps().length) { root.innerHTML = h + '<div class="card" style="padding:20px;text-align:center">Aucun employé. Ajoutez-les d\'abord dans <b>RH ▸ Employés</b>.<br><br><button class="btn-sm gold" onclick="goto(\'employes\')">Aller aux employés</button></div>'; return; }
    root.innerHTML = h + (ST.vue === 'jour' ? vueJour(C) : ST.vue === 'mois' ? vueMois(C) : vueRegles(C));
  }

  function vueJour(C) {
    var d = parseD(ST.date), jn = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getDay()];
    var h = '<div class="ptg-tabs" style="align-items:center"><button class="btn-sm" onclick="ptgJour(-1)">◀</button><input type="date" class="inp" value="' + ST.date + '" onchange="ptgDate(this.value)" style="padding:4px 8px"><button class="btn-sm" onclick="ptgJour(1)">▶</button><button class="btn-sm" onclick="ptgDate(\'' + ymd(new Date()) + '\')">Aujourd\'hui</button><b style="margin-left:6px">' + jn + '</b>' +
      '<button class="btn-sm gold" onclick="ptgTousPresents()" title="Pour les employés qui travaillent ce jour et ne sont pas encore pointés : présent ' + C.debut + '–' + C.fin + '">✓ Tous présents (horaire normal)</button></div>' +
      '<div class="mvg-note" style="margin-bottom:6px">Horaire normal : <b>' + C.debut + ' – ' + C.fin + '</b>, pause déjeuner <b>' + C.pause + ' min</b> (= ' + hm(tm(C.fin) - tm(C.debut) - C.pause) + ' par jour). Arriver plus tôt ou partir plus tard ne compte pas, sauf si vous cochez « Demandé par l\'employeur ». Un retard est déduit.</div>' +
      '<div class="card" style="padding:0;overflow:hidden">';
    emps().forEach(function (emp) {
      var r = getRec(emp.id, ST.date), c = dayCalc(emp, ST.date, r, C), id = E(emp.id), st = r ? r.statut : (enConge(emp, ST.date) ? 'conge' : '');
      h += '<div class="ptg-row"><div><b>' + E(emp.nom) + '</b>' + (window.empPostes && empPostes(emp).length ? ' <span style="font-size:10px;color:var(--tx3)">' + E(empPostes(emp).join(', ')) + '</span>' : '') + '<div class="inv-tag" style="font-size:10px;color:var(--tx3)">' + hebdoOf(emp) + ' h/sem · ' + (jourTravaille(emp, ST.date) ? 'jour travaillé' : 'jour de repos') + '</div></div>' +
        '<select class="inp" onchange="ptgSet(\'' + id + '\',\'statut\',this.value)">' + [['', '— non pointé —'], ['present', 'Présent'], ['absent', 'Absent'], ['conge', 'Congé payé'], ['ferie', 'Férié payé']].map(function (o) { return '<option value="' + o[0] + '"' + (st === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
        '<div><input type="time" class="inp" value="' + E(r ? r.in : '') + '" onchange="ptgSet(\'' + id + '\',\'in\',this.value)" ' + (st === 'present' ? '' : 'disabled') + '><div><button class="btn-sm" style="padding:1px 6px;font-size:10px;margin-top:2px" onclick="ptgMaintenant(\'' + id + '\',\'in\')">Arrivée maintenant</button></div></div>' +
        '<div><input type="time" class="inp" value="' + E(r ? r.out : '') + '" onchange="ptgSet(\'' + id + '\',\'out\',this.value)" ' + (st === 'present' ? '' : 'disabled') + '><div><button class="btn-sm" style="padding:1px 6px;font-size:10px;margin-top:2px" onclick="ptgMaintenant(\'' + id + '\',\'out\')">Départ maintenant</button></div></div>' +
        '<label style="font-size:11px;display:flex;gap:4px;align-items:center;white-space:nowrap"><input type="checkbox" ' + (r && r.demande ? 'checked ' : '') + (st === 'present' ? '' : 'disabled ') + 'onchange="ptgSet(\'' + id + '\',\'demande\',this.checked)"> Demandé par l\'employeur</label>' +
        '<div>' + etatBadge(c) + '<div style="font-family:var(--mono);font-size:11px;margin-top:3px">' + (c.paye ? hm(c.paye) + ' comptées' : '') + (c.sup ? ' · <span style="color:#58a6ff">+' + hm(c.sup) + ' sup</span>' : '') + '</div></div></div>';
    });
    return h + '</div>';
  }

  function vueMois(C) {
    var today = new Date(), rows = '', tot = 0;
    var res = emps().map(function (emp) { return { emp: emp, m: monthCalc(emp, ST.mois, recs(), C, today) }; });
    var h = '<div class="ptg-tabs" style="align-items:center"><input type="month" class="inp" value="' + ST.mois + '" onchange="ptgMois(this.value)" style="padding:4px 8px"><button class="btn-sm" onclick="ptgCsv()">⬇ Export Excel (CSV)</button><button class="btn-sm" onclick="ptgCopier()">📋 Copier le récapitulatif</button></div>' +
      '<div class="mvg-note" style="margin-bottom:6px">Salaire estimé = salaire de base − (heures manquantes × taux horaire) + heures supplémentaires demandées (majoration ' + C.majHsup + ' %). Taux horaire = base ÷ (heures/semaine × 52 ÷ 12). Les jours ouvrés non pointés comptent comme manquants : complétez-les. Ces montants sont un calcul d\'aide : ils ne modifient pas la caisse ni les versements.</div>';
    res.forEach(function (o) {
      var e = o.emp, m = o.m, T = m.T, s = {}; try { s = getSalaireEtatMois(e, ST.mois); } catch (x) { s = { verseDeductible: 0 }; }
      var reste = m.salaire - (s.verseDeductible || 0); tot += m.salaire;
      var op = ST.detail[e.id];
      rows += '<div class="card" style="padding:10px 14px;margin:8px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><div><b style="font-size:14px">' + E(e.nom) + '</b> <span class="inv-tag" style="font-size:10px;color:var(--tx3)">' + m.hebdo + ' h/sem (' + (m.hebdo === 48 ? 'lun–sam' : 'lun–ven') + ') · base ' + FM(m.base) + ' · taux ' + FM(Math.round(m.taux)) + '/h</span></div><div style="font-family:var(--mono);font-size:15px;font-weight:700;color:var(--gd2)">' + FM(m.salaire) + '</div></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px;margin:8px 0;font-family:var(--mono);font-size:11px">' +
        mini('Heures prévues', hm(T.prevu)) + mini('Heures payées', hm(T.paye)) + mini('Manquantes', hm(m.manquant), m.manquant ? '#f85149' : '') + mini('Retards cumulés', T.retard + ' min', T.retard ? '#e3b341' : '') + mini('Absences', T.absJ + ' j', T.absJ ? '#f85149' : '') + mini('Congés/fériés', T.congeJ + ' j') + mini('Non renseignés', T.nonRens + ' j', T.nonRens ? '#e3b341' : '') + mini('Heures sup demandées', hm(T.sup), T.sup ? '#58a6ff' : '') +
        mini('Retenue', '− ' + FM(m.retenue), m.retenue ? '#f85149' : '') + mini('Sup. payées', '+ ' + FM(m.hsupPay)) + mini('Déjà versé', FM(s.verseDeductible || 0)) + mini(reste >= 0 ? 'Reste à payer' : 'Trop versé', FM(Math.abs(reste)), reste > 0 ? '#e3b341' : reste < 0 ? '#f85149' : '#56d364') + '</div>' +
        '<button class="btn-sm" style="font-size:10px;padding:2px 8px" onclick="ptgDetail(\'' + E(e.id) + '\')">' + (op ? '▾ Masquer le détail' : '▸ Voir jour par jour') + '</button>' +
        (op ? '<div class="table-wrap" style="margin-top:6px"><table><thead><tr><th>Date</th><th>Statut</th><th>Arrivée</th><th>Départ</th><th style="text-align:right">Comptées</th><th style="text-align:right">Sup</th></tr></thead><tbody>' + m.jours.filter(function (c) { return c.travaille || c.statut; }).map(function (c) { var r = getRec(e.id, c.date); return '<tr><td>' + c.date + '</td><td>' + etatBadge(c) + '</td><td>' + E(r ? r.in : '') + '</td><td>' + E(r ? r.out : '') + '</td><td style="text-align:right">' + (c.paye ? hm(c.paye) : '—') + '</td><td style="text-align:right">' + (c.sup ? hm(c.sup) : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</div>';
    });
    return h + '<div class="card" style="padding:10px 14px;font-weight:700;display:flex;justify-content:space-between"><span>Total des salaires estimés</span><span style="font-family:var(--mono)">' + FM(tot) + '</span></div>' + rows;
  }
  function mini(k, v, col) { return '<div><div style="color:var(--tx3);font-size:9px">' + k + '</div><div style="font-weight:700' + (col ? ';color:' + col : '') + '">' + E(v) + '</div></div>'; }

  function vueRegles(C) {
    var h = '<div class="card" style="padding:12px 14px"><div style="font-weight:700;margin-bottom:6px">Horaires de l\'atelier</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">' +
      fld('Début', '<input type="time" class="inp" id="pc-debut" value="' + C.debut + '">') + fld('Fin', '<input type="time" class="inp" id="pc-fin" value="' + C.fin + '">') + fld('Pause déjeuner (min)', '<input type="number" class="inp" id="pc-pause" min="0" value="' + C.pause + '">') + fld('Majoration heures sup (%)', '<input type="number" class="inp" id="pc-maj" min="0" value="' + C.majHsup + '">') +
      '</div><button class="btn-sm gold" style="margin-top:10px" onclick="ptgSaveCfg()">Enregistrer</button></div>' +
      '<div class="card" style="padding:12px 14px;margin-top:8px"><div style="font-weight:700;margin-bottom:6px">Durée de travail par employé</div><div class="mvg-note" style="margin-bottom:6px">40 h = lundi au vendredi. 48 h = lundi au samedi (déjà réglé pour Fotsy kely, Finoana, Marovavy et Hoby si leurs noms correspondent).</div>' +
      emps().map(function (e) { return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--br)"><span>' + E(e.nom) + '</span><select class="inp" style="width:auto;padding:4px 8px" onchange="ptgHebdo(\'' + E(e.id) + '\',this.value)"><option value="40"' + (hebdoOf(e) === 40 ? ' selected' : '') + '>40 h / semaine (lun–ven)</option><option value="48"' + (hebdoOf(e) === 48 ? ' selected' : '') + '>48 h / semaine (lun–sam)</option></select></div>'; }).join('') + '</div>' +
      '<div class="card" style="padding:12px 14px;margin-top:8px"><div style="font-weight:700;margin-bottom:4px">Règles appliquées</div><ul style="font-size:12px;line-height:1.7;margin-left:16px"><li>Arrivée avant l\'heure ou départ après l\'heure : <b>non compté</b>, sauf case « Demandé par l\'employeur » (alors compté en heures supplémentaires).</li><li>Arrivée en retard ou départ anticipé : <b>déduit</b> des heures.</li><li>Pause déjeuner déduite automatiquement (journée de plus de 4 h).</li><li>Congé approuvé (page Congés) et jour férié : payés comme une journée normale. Absence : non payée.</li><li>Jour non travaillé (samedi pour 40 h, dimanche) : compté seulement s\'il est demandé par l\'employeur.</li></ul></div>';
    return h;
  }
  function fld(l, i) { return '<div><label class="lbl">' + l + '</label>' + i + '</div>'; }

  /* ── Actions ── */
  window.ptgVue = function (v) { ST.vue = v; render(); };
  window.ptgDate = function (v) { if (v) { ST.date = v; render(); } };
  window.ptgJour = function (n) { var d = parseD(ST.date); d.setDate(d.getDate() + n); ST.date = ymd(d); render(); };
  window.ptgMois = function (v) { if (v) { ST.mois = v; render(); } };
  window.ptgDetail = function (id) { ST.detail[id] = !ST.detail[id]; render(); };
  window.ptgSet = function (empId, champ, val) {
    var patch = {}; patch[champ] = val;
    if (champ === 'statut') { if (val === '') { DB.pointages = recs().filter(function (r) { return !(r.empId === empId && r.date === ST.date); }); sauver(); return render(); } }
    upsert(empId, ST.date, patch);
    if (champ === 'statut' && val !== 'present') { upsert(empId, ST.date, { in: '', out: '', demande: false }); }
    render();
  };
  window.ptgMaintenant = function (empId, champ) {
    var r = getRec(empId, ST.date), patch = { statut: 'present' }; patch[champ] = nowHM();
    if (ST.date !== ymd(new Date())) return ok('« Maintenant » ne s\'applique qu\'à aujourd\'hui');
    upsert(empId, ST.date, patch); render();
  };
  window.ptgTousPresents = function () {
    var C = cfg(), n = 0;
    emps().forEach(function (e) { if (!jourTravaille(e, ST.date) || getRec(e.id, ST.date) || enConge(e, ST.date)) return; upsert(e.id, ST.date, { statut: 'present', in: C.debut, out: C.fin }); n++; });
    render(); ok(n ? n + ' employé(s) marqué(s) présents — corrigez les retards' : 'Rien à remplir');
  };
  window.ptgSaveCfg = function () {
    var d = $('pc-debut').value, f = $('pc-fin').value, p = parseInt($('pc-pause').value, 10), m = parseFloat($('pc-maj').value);
    if (tm(d) === null || tm(f) === null || tm(f) <= tm(d)) return ok('Horaires invalides');
    DB.pointageCfg = { debut: d, fin: f, pause: isNaN(p) || p < 0 ? 30 : p, majHsup: isNaN(m) || m < 0 ? 30 : m }; sauver(); render(); ok('Règles enregistrées ✓');
  };
  window.ptgHebdo = function (id, v) { var e = emps().find(function (x) { return x.id === id; }); if (e) { e.heuresHebdo = +v === 48 ? 48 : 40; sauver(); render(); } };
  function recapRows() {
    var C = cfg(), t = new Date();
    return emps().map(function (e) { var m = monthCalc(e, ST.mois, recs(), C, t), T = m.T; return [e.nom, m.hebdo, hm(T.prevu), hm(T.paye), hm(m.manquant), T.retard, T.absJ, T.congeJ, T.nonRens, hm(T.sup), m.base, m.retenue, m.hsupPay, m.salaire]; });
  }
  window.ptgCsv = function () {
    var head = ['Employé', 'Heures/sem', 'Heures prévues', 'Heures payées', 'Manquantes', 'Retards (min)', 'Absences (j)', 'Congés/fériés (j)', 'Non renseignés (j)', 'Heures sup demandées', 'Salaire de base', 'Retenue', 'Heures sup payées', 'Salaire estimé'];
    var q = function (v) { v = String(v == null ? '' : v); if (typeof csvSafe === 'function') v = csvSafe(v); return '"' + v.replace(/"/g, '""') + '"'; };
    var txt = '﻿' + [head].concat(recapRows()).map(function (r) { return r.map(q).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'pointage_' + ST.mois + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  window.ptgCopier = function () {
    var t = 'Récapitulatif des heures — ' + ST.mois + '\n' + recapRows().map(function (r) { return '- ' + r[0] + ' : ' + r[3] + ' payées sur ' + r[2] + ' prévues' + (r[5] ? ', retards ' + r[5] + ' min' : '') + (r[6] ? ', ' + r[6] + ' abs.' : '') + ' → salaire estimé ' + FM(r[13]); }).join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { ok('Récapitulatif copié ✓'); }, function () { ok('Copie impossible'); }); else ok('Copie impossible');
  };

  /* ── Branchements ── */
  window.renderPointage = function () { render(); };
  (function () {
    var ref = document.querySelector('.sb-btn[onclick*="\'employes\'"]'); if (!ref) return;
    var b = document.createElement('button'); b.className = 'sb-btn'; b.setAttribute('onclick', "nav('pointage',this)"); b.innerHTML = '<span class="ic">🕘</span>Pointage'; ref.parentNode.insertBefore(b, ref.nextSibling);
    if (typeof PAGE_TITLES !== 'undefined') PAGE_TITLES.pointage = 'Pointage des employés';
    if (typeof RENDERS !== 'undefined') RENDERS.pointage = window.renderPointage;
    buildPage();
  })();
})();
