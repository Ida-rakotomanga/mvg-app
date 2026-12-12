/* MVG — options ajoutées (2026-12) : clients (statuts, relance, étude, message), stock en liste,
   synchro stock <-> ventes directes, planning de production par défaut, répertoire de contacts,
   vue d'ensemble interactive. Chargé APRÈS le script principal d'index.html : il ne fait que
   compléter / envelopper les fonctions existantes (les originaux restent intacts dans index.html). */
(function(){
"use strict";

const $ = id => document.getElementById(id);
const esc = s => String(s==null?"":s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => { const n = parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",",".")); return isFinite(n)?n:0; };
const midnight = () => { const d=new Date(); d.setHours(0,0,0,0); return d; };
function dAge(s){ if(!s) return null; const d=new Date(String(s).slice(0,10)+"T00:00:00"); if(isNaN(d)) return null; return Math.floor((midnight()-d)/864e5); }
function idTime(id){ const m=String(id||"").match(/(\d{10,})/); return m?Number(m[1]):0; }
function goto(page){ const b=document.querySelector('.sb-btn[onclick*="\''+page+'\'"]'); nav(page,b); }
function pageActive(p){ const e=$("page-"+p); return !!(e && e.classList.contains("active")); }
function lsGet(k,def){ try{ return localStorage.getItem(k)||def; }catch(e){ return def; } }
function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function toast(m,ms){ if(typeof showToast==="function") showToast(m,ms||3500); }
function fl(d){ const p=n=>String(n).padStart(2,"0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes()); }
function digits(s){ return String(s||"").replace(/\D/g,""); }
function phoneKey(s){ const d=digits(s); return d.length>=9 ? d.slice(-9) : d; }
function waNumber(tel){ let d=digits(tel); if(!d) return ""; if(d.startsWith("00")) d=d.slice(2); else if(d.startsWith("0")) d="261"+d.slice(1); return d; }

/* ═══════════ CSS ═══════════ */
const css = document.createElement("style");
css.id = "mvg-options-css";
css.textContent = `
.sb-score{display:none!important}
.manifeste{padding:11px 16px!important}
.manifeste-text{font-size:12px!important}
.cs-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:20px;font-family:var(--mono);font-size:10px;font-weight:700;white-space:nowrap}
.rl-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:middle}
.rl-alerte{background:#f85149;box-shadow:0 0 0 3px #f8514933}
.rl-temoin{background:#e3b341;box-shadow:0 0 0 3px #e3b34133}
.rl-ok{background:#56d364}
.rl-snooze{background:#6e7681}
.opt-bar{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;align-items:center}
.opt-chip{padding:4px 11px;border-radius:20px;border:1px solid var(--br);background:var(--s2);color:var(--tx2);font-size:11px;cursor:pointer;white-space:nowrap}
.opt-chip.active{background:var(--gdd);border-color:var(--gd);color:var(--gd2)}
.opt-chip b{font-family:var(--mono);margin-left:3px}
.etude-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:10px 0}
.etude-box{background:var(--s2);border:1px solid var(--br);border-radius:var(--r8);padding:8px 10px}
.etude-box .k{font-family:var(--mono);font-size:9px;text-transform:uppercase;letter-spacing:.06em;color:var(--tx3)}
.etude-box .v{font-size:14px;font-weight:700;color:var(--gd2);margin-top:2px}
.etude-h{font-family:var(--mono);font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--tx3);margin:14px 0 6px}
.etude-li{font-size:12px;color:var(--tx2);padding:3px 0;line-height:1.45}
.etude-hist{display:flex;justify-content:space-between;gap:8px;font-size:11px;padding:4px 0;border-bottom:1px solid var(--br)}
/* stock liste */
.so-seg{display:inline-flex;border:1px solid var(--br);border-radius:var(--r8);overflow:hidden}
.so-seg button{background:var(--s2);color:var(--tx2);border:0;padding:4px 10px;font-size:11px;cursor:pointer}
.so-seg button.active{background:var(--gdd);color:var(--gd2);font-weight:700}
.so-tbl{width:100%;border-collapse:collapse}
.so-tbl th{font-family:var(--mono);font-size:9px;text-transform:uppercase;letter-spacing:.06em;color:var(--tx3);text-align:left;padding:6px 8px;border-bottom:1px solid var(--br);white-space:nowrap}
.so-tbl td{padding:4px 8px;border-bottom:1px solid var(--br);font-size:12px;vertical-align:middle}
.so-tbl tr.so-g td{background:var(--s2);font-weight:700;cursor:pointer;color:var(--tx)}
.so-tbl .so-sub{font-size:10px;color:var(--tx3);font-family:var(--mono);margin-left:6px}
.so-tbl tr.so-critique td:first-child,.so-tbl tr.so-rupture td:first-child{box-shadow:inset 3px 0 0 var(--rd2)}
.so-tbl tr.so-faible td:first-child{box-shadow:inset 3px 0 0 var(--am2)}
.so-tbl .num{font-family:var(--mono);text-align:right;white-space:nowrap}
.so-ib{background:var(--s2);border:1px solid var(--br);color:var(--tx2);border-radius:6px;min-width:26px;height:24px;font-size:11px;cursor:pointer;padding:0 5px;margin-left:2px}
.so-ib:hover{border-color:var(--gd);color:var(--gd2)}
.so-ib.v{color:#a5a0ff}
.sb-vendu{background:#8957e522;color:#a5a0ff;border:1px solid #8957e544}
.so-lnk{margin-left:5px;font-size:10px;color:#a5a0ff;font-family:var(--mono)}
@media(max-width:700px){.so-hide-m{display:none}}
/* répertoire */
.rp-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px;align-items:start}
@media(max-width:860px){.rp-grid{grid-template-columns:1fr}.rp-zones{order:-1}}
.rp-list{border:1px solid var(--br);border-radius:var(--r12);background:var(--s1);max-height:62vh;overflow:auto}
.rp-row{display:flex;gap:9px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--br);cursor:grab}
.rp-row:hover{background:var(--s2)}
.rp-row.sel{background:var(--gdd)}
.rp-main{flex:1;min-width:0}
.rp-main b{display:block;font-size:12px;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-main small{display:block;font-size:10px;color:var(--tx3);font-family:var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-btns{display:flex;gap:3px;flex-shrink:0}
.rp-zone{border:2px dashed var(--br);border-radius:var(--r12);padding:12px;margin-bottom:10px;background:var(--s2);transition:all .15s}
.rp-zone.over{border-color:var(--gd);background:var(--gdd)}
.rp-zone h4{margin:0 0 3px;font-size:13px;color:var(--tx)}
.rp-zone p{margin:0;font-size:10px;color:var(--tx3);font-family:var(--mono)}
.rp-help{font-size:11px;color:var(--tx3);line-height:1.6;background:var(--s2);border:1px solid var(--br);border-radius:var(--r8);padding:8px 12px;margin-bottom:10px}
/* accueil */
.acc-quick{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.acc-q{background:var(--s2);border:1px solid var(--br);border-radius:var(--r12);padding:10px 12px;cursor:pointer;transition:all .15s;position:relative}
.acc-q:hover{border-color:var(--gd);transform:translateY(-1px)}
.acc-q .t{font-size:11px;color:var(--tx3);font-family:var(--mono);text-transform:uppercase;letter-spacing:.05em}
.acc-q .n{font-size:20px;font-weight:700;color:var(--gd2);margin:2px 0}
.acc-q .s{font-size:10px;color:var(--tx3)}
.acc-q .w{position:absolute;top:8px;right:9px;width:9px;height:9px;border-radius:50%;background:#f85149}
.acc-q .w.o{background:#e3b341}
.acc-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px}
.acc-ch{background:var(--s2);border:1px solid var(--br);border-radius:var(--r12);padding:10px 12px}
.acc-ch-t{font-size:12px;font-weight:600;color:var(--tx);display:flex;justify-content:space-between;cursor:pointer}
.acc-ch-t span{font-size:10px;color:var(--tx3);font-weight:400}
.acc-ch-b{position:relative;height:190px;margin-top:6px}
.acc-ch-e{display:none;height:190px;align-items:center;justify-content:center;font-size:11px;color:var(--tx3)}
.alert.clickable{cursor:pointer}
`;
document.head.appendChild(css);

/* ═══════════ 1. CLIENTS : statut, relance, étude, message ═══════════ */
const CS = {
  nouveau:     {label:"Nouveau client",       short:"Nouveaux",      ic:"🆕", col:"#39d0d8", bg:"#0d8a8a26"},
  potentiel:   {label:"Client potentiel",     short:"Potentiels",    ic:"🎯", col:"#a5a0ff", bg:"#8957e526"},
  transformer: {label:"Client à transformer", short:"À transformer", ic:"🔄", col:"#e3b341", bg:"#d2992226"},
  fidele:      {label:"Client fidèle",        short:"Fidèles",       ic:"⭐", col:"#56d364", bg:"#2ea04326"}
};
let cFilter = "";   // "", un statut, ou "relance"

function cData(c){
  const nomL = (c.nom||"").trim().toLowerCase();
  const all = (DB.commandes||[]).filter(x => x.clientId===c.id || (nomL && (x.client||"").trim().toLowerCase()===nomL));
  const cm = all.filter(x => x.statut!=="cancelled");
  const dates = cm.map(x => x.date||x.createdAt||"").filter(Boolean).sort();
  const ca = cm.reduce((s,x)=>s+(x.montant||0),0);
  const resteLivre = cm.filter(x => x.statut==="delivered" && (x.acompte||0)<(x.montant||0)).reduce((s,x)=>s+(x.montant||0)-(x.acompte||0),0);
  const actives = cm.filter(x => !["delivered","soldee"].includes(x.statut));
  return {all, cm, n:cm.length, ca, first:dates[0]||"", last:dates[dates.length-1]||"", resteLivre, actives,
          nTotal:all.length, caTotal:all.reduce((s,x)=>s+(x.montant||0),0)};
}
function cAutoStatut(c,d){
  if(d.n===0) return "potentiel";
  if(d.n>=3) return "fidele";
  const age = dAge(d.last);
  if(d.n===1 && (age===null || age<=30)) return "nouveau";
  return "transformer";
}
function cStatut(c,d){ return (c.statutManuel && CS[c.statutManuel]) ? c.statutManuel : cAutoStatut(c,d); }
function cCreeAge(c){ if(c.createdAt) return dAge(c.createdAt); const t=idTime(c.id); return t?Math.floor((Date.now()-t)/864e5):null; }
// niveau : alerte (rouge) / temoin (jaune) / ok / snooze (relancé récemment)
function cRelance(c,d){
  const st = cStatut(c,d);
  const rl = c.relanceLe ? dAge(c.relanceLe) : null;
  if(rl!==null && rl<14) return {niveau:"snooze", txt:"Relancé il y a "+rl+" j"};
  if(d.resteLivre>0) return {niveau:"alerte", txt:"Solde à encaisser : "+fmt(d.resteLivre), raison:"solde"};
  if(d.actives.length) return {niveau:"ok", txt:"Commande en cours"};
  if(d.n===0){
    const a = cCreeAge(c);
    if(a!==null && a>=30) return {niveau:"alerte", txt:"Potentiel sans commande ("+a+" j)", raison:"potentiel"};
    if(a!==null && a>=14) return {niveau:"temoin", txt:"Potentiel à contacter ("+a+" j)", raison:"potentiel"};
    return {niveau:"ok", txt:"Récemment ajouté"};
  }
  const g = dAge(d.last); if(g===null) return {niveau:"ok", txt:"—"};
  const seuilA = st==="fidele"?45:60, seuilT = 30;
  if(g>=seuilA) return {niveau:"alerte", txt:"À relancer — dernière commande il y a "+g+" j", raison:"inactif"};
  if(g>=seuilT) return {niveau:"temoin", txt:"À surveiller — "+g+" j sans commande", raison:"inactif"};
  return {niveau:"ok", txt:"Dernière commande il y a "+g+" j"};
}
function cBadge(st){ const s=CS[st]; return '<span class="cs-badge" style="background:'+s.bg+';color:'+s.col+'">'+s.ic+" "+s.label.replace("Client ","").replace(" client","")+"</span>"; }
function cRelBadge(rl){
  if(rl.niveau==="ok") return '<span style="font-size:10px;color:var(--tx3)"><i class="rl-dot rl-ok"></i>'+esc(rl.txt)+"</span>";
  if(rl.niveau==="snooze") return '<span style="font-size:10px;color:var(--tx3)"><i class="rl-dot rl-snooze"></i>'+esc(rl.txt)+"</span>";
  const col = rl.niveau==="alerte" ? "var(--rd2)" : "var(--am2)";
  return '<span style="font-size:10px;font-weight:600;color:'+col+'"><i class="rl-dot rl-'+rl.niveau+'"></i>'+esc(rl.txt)+"</span>";
}
function cAll(){ return (DB.clients||[]).map(c => { const d=cData(c); return {c, d, st:cStatut(c,d), rl:cRelance(c,d)}; }); }

function buildClientsUI(){
  const page = $("page-clients"); if(!page || $("clients-opt-bar")) return;
  const bar = document.createElement("div"); bar.id="clients-opt-bar"; bar.className="opt-bar";
  const tc = page.querySelector(".table-card"); page.insertBefore(bar, tc);
  bar.addEventListener("click", e => { const ch=e.target.closest(".opt-chip"); if(!ch) return; cFilter = ch.dataset.f||""; renderClients(); });
  const thr = $("clients-table").closest("table").querySelector("thead tr");
  thr.dataset.opt = "0";
}
window.renderClients = function(){
  if(!DB.clients) DB.clients=[];
  buildClientsUI();
  const search = ($("clients-search")?.value||"").toLowerCase();
  const base = search ? DB.clients.filter(c => smartMatch((c.nom||"")+" "+(c.telephone||"")+" "+(c.notes||""), search)) : DB.clients;
  const sorted = (typeof sortClientsList==="function") ? sortClientsList(base) : base;
  const ss = $("clients-sort"); if(ss && typeof _sortGet==="function" && ss.value!==_sortGet("clients","az")) ss.value=_sortGet("clients","az");
  const rows = sorted.map(c => { const d=cData(c); return {c, d, st:cStatut(c,d), rl:cRelance(c,d)}; });
  const cnt = {nouveau:0,potentiel:0,transformer:0,fidele:0,relance:0};
  rows.forEach(r => { cnt[r.st]++; if(r.rl.niveau==="alerte"||r.rl.niveau==="temoin") cnt.relance++; });
  const bar = $("clients-opt-bar");
  if(bar){
    const chip = (f,label,n) => '<span class="opt-chip'+(cFilter===f?" active":"")+'" data-f="'+f+'">'+label+" <b>"+n+"</b></span>";
    bar.innerHTML = chip("","Tous",rows.length)+chip("nouveau","🆕 Nouveaux",cnt.nouveau)+chip("potentiel","🎯 Potentiels",cnt.potentiel)+
      chip("transformer","🔄 À transformer",cnt.transformer)+chip("fidele","⭐ Fidèles",cnt.fidele)+chip("relance","🔔 À relancer",cnt.relance);
  }
  let list = rows;
  if(cFilter==="relance") list = rows.filter(r => r.rl.niveau==="alerte"||r.rl.niveau==="temoin");
  else if(cFilter) list = rows.filter(r => r.st===cFilter);

  const thr = $("clients-table").closest("table").querySelector("thead tr");
  if(thr && thr.dataset.opt!=="1"){
    thr.innerHTML = (thr.querySelector(".bk-th")?'<th class="bk-th" style="width:28px"></th>':"")+
      "<th>Statut</th><th>Nom</th><th>Téléphone</th><th>Cmd</th><th>CA total</th><th>Dernière cmd</th><th>Relance</th><th>Notes</th><th></th>";
    thr.dataset.opt = "1";
  }
  const tbody = $("clients-table");
  if(tbody) tbody.innerHTML = list.length ? list.map(({c,d,st,rl}) => {
    const age = dAge(d.last);
    return '<tr>'+
      '<td>'+cBadge(st)+'</td>'+
      '<td style="font-weight:600;color:var(--tx);cursor:pointer" onclick="openClientEtude(\''+c.id+'\')" title="Ouvrir l\'étude du client">'+esc(c.nom||"—")+'</td>'+
      '<td style="font-family:var(--mono);color:var(--tx2)">'+esc(c.telephone||"—")+'</td>'+
      '<td style="font-family:var(--mono);color:var(--cy2)">'+d.nTotal+'</td>'+
      '<td style="font-family:var(--mono);color:var(--gd2);font-weight:700">'+(d.caTotal>0?fmt(d.caTotal):"—")+'</td>'+
      '<td style="font-size:11px;color:var(--tx3);white-space:nowrap">'+(d.last?esc(d.last)+(age!==null?" · "+age+" j":""):"—")+'</td>'+
      '<td>'+cRelBadge(rl)+'</td>'+
      '<td style="font-size:11px;color:var(--tx3);max-width:160px">'+esc(c.notes||"")+'</td>'+
      '<td style="white-space:nowrap">'+
        '<button class="btn-sm gold" title="Étude + message" onclick="openClientEtude(\''+c.id+'\')" style="padding:3px 8px;font-size:10px">📊</button> '+
        '<button class="btn-sm" onclick="openModalClient(\''+c.id+'\')" style="padding:3px 8px;font-size:10px;margin-left:2px">✎</button>'+
        '<button class="btn-sm danger" onclick="deleteClient(\''+c.id+'\')" style="padding:3px 8px;font-size:10px;margin-left:4px">×</button>'+
      '</td></tr>';
  }).join("") : '<tr><td colspan="9" class="empty">'+(DB.clients.length?"Aucun client dans ce filtre":'Aucun client — cliquez "+ Nouveau client"')+'</td></tr>';
  const ce = $("clients-count"); if(ce) ce.textContent = list.length+" client(s)"+(cFilter||search?" sur "+DB.clients.length:"");
};

// Modal client : champ statut manuel
(function(){
  const grid = $("modal-client") && $("modal-client").querySelector(".form-grid"); if(!grid) return;
  const fg = document.createElement("div"); fg.className="fg full";
  fg.innerHTML = '<label class="lbl">Statut du client <span style="font-family:var(--mono);font-size:9px;color:var(--tx3)">(Auto = calculé selon les commandes)</span></label>'+
    '<select class="inp" id="client-statut"><option value="">Auto (selon les commandes)</option>'+
    Object.keys(CS).map(k=>'<option value="'+k+'">'+CS[k].ic+" "+CS[k].label+"</option>").join("")+"</select>";
  grid.appendChild(fg);
})();
const _openModalClient = window.openModalClient;
window.openModalClient = function(id){
  _openModalClient(id);
  const c = id ? (DB.clients||[]).find(x=>x.id===id) : null;
  const s = $("client-statut"); if(s) s.value = (c && c.statutManuel) || "";
};
window.saveClient = function(){
  const editId = $("client-edit-id").value;
  const nom = $("client-nom").value.trim();
  if(!nom){ alert("Le nom est obligatoire."); return; }
  if(!DB.clients) DB.clients=[];
  const old = editId ? DB.clients.find(x=>x.id===editId) : null;
  const client = Object.assign({}, old||{}, {
    id: editId || uid("cli"), nom,
    telephone: $("client-tel").value.trim(),
    notes: $("client-notes").value.trim(),
    statutManuel: ($("client-statut")||{}).value || ""
  });
  if(!old) client.createdAt = today();
  if(old){ const i=DB.clients.indexOf(old); DB.clients[i]=client; } else DB.clients.push(client);
  save(); closeModal("modal-client");
};

/* — Étude du client + message — */
const MSG_TYPES = {auto:"Message conseillé", relance:"Relance (plus de nouvelles)", merci:"Remerciement", solde:"Rappel de solde", nouveautes:"Nouveautés / catalogue"};
let _etudeId = null;
function prenomDe(c){ return (c.nom||"").trim().split(/\s+/)[0]||""; }
// ── Messages : plusieurs versions par type, choisies au hasard (jamais deux fois la même d'affilée), modifiables ──
function msgCfg(){ if(!DB.relanceCfg) DB.relanceCfg={}; return DB.relanceCfg; }
function dernierArticle(d){
  const L=d.cm.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  for(const x of L){ for(const l of (x.lignes||[])){ const a=String(l.article||"").trim(); if(a) return a.replace(/\s+/g," ").slice(0,45); } }
  return "";
}
function msgCtx(c,d,st){
  const cfg=msgCfg(), last=d.last?dAge(d.last):null, mois=new Date().getMonth()+1;
  const cmd=d.cm.filter(x=>x.statut==="delivered" && (x.acompte||0)<(x.montant||0))[0];
  const sem = last==null ? "" : last<14 ? last+" jours" : last<60 ? Math.round(last/7)+" semaines" : Math.round(last/30)+" mois";
  return {p:prenomDe(c), m:BN(), art:dernierArticle(d), n:d.n, last, sem, st, mois, fid:st==="fidele",
    reste:fmt(d.resteLivre).replace(/[\u202f\u00a0]/g," "), cmd:cmd?" (commande #"+cmd.id+")":"", sig:(cfg.signature||"").trim()};
}
const _hi = x => x.p ? " "+x.p : "";
const MSG_VARIANTS = {
  relance:[
    {n:"Prendre des nouvelles", f:x=>"Bonjour"+_hi(x)+" 😊 Comment allez-vous ? Je repensais à vous"+(x.art?" et à votre "+x.art:"")+". "+(x.art?"Est-ce qu'il vous plaît toujours ? ":"")+"Et si l'envie d'une nouvelle pièce vous prend, je suis là !"},
    {n:"Court et direct", f:x=>"Bonjour"+_hi(x)+" ! Nous venons de sortir de nouveaux modèles chez "+x.m+" et j'ai tout de suite pensé à vous. Je vous les montre ? 👀"},
    {n:"Autour de sa dernière commande", f:x=>x.art&&x.sem ? "Bonjour"+_hi(x)+", ça fait "+x.sem+" que vous avez votre "+x.art+" 😊 J'espère qu'il vous accompagne bien ! J'ai de nouvelles pièces qui iraient très bien avec — vous voulez que je vous les montre ?" : "Bonjour"+_hi(x)+" 😊 C'est "+x.m+" ! Ça fait un petit moment, j'espère que vous allez bien. Nous avons de nouveaux modèles, je serais ravi(e) de vous les présenter."},
    {n:"Sans pression", f:x=>"Bonjour"+_hi(x)+", un petit coucou de la part de "+x.m+" 👋 Aucune pression : je voulais simplement savoir si tout allait bien de votre côté. Et si vous cherchez quelque chose en particulier, dites-le-moi, je vous réponds avec plaisir."},
    {n:"Proposition sur mesure", f:x=>"Bonjour"+_hi(x)+" 🌟 C'est "+x.m+". Dites-moi ce qui vous ferait plaisir en ce moment (t-shirt, hoodie, bandoulière…) et je vous prépare une proposition adaptée, avec les tailles et les prix."},
    {n:"Idée cadeau (fêtes)", ok:x=>x.mois===11||x.mois===12, f:x=>"Bonjour"+_hi(x)+" 🎁 Les fêtes approchent et chez "+x.m+" nous avons de belles idées de cadeaux. Si vous cherchez quelque chose pour un proche (ou pour vous !), je vous aide à choisir avec plaisir."}
  ],
  merci:[
    {n:"Remerciement chaleureux", f:x=>"Bonjour"+_hi(x)+" 🙏 Un grand merci pour votre commande"+(x.art?" ("+x.art+")":"")+" ! J'espère qu'elle vous plaît autant qu'à nous. Si vous avez une minute, une petite photo portée ferait très plaisir à toute l'équipe 😊"},
    {n:"Avis & amélioration", f:x=>"Bonjour"+_hi(x)+", c'est "+x.m+". Merci pour votre confiance"+(x.fid?" — c'est toujours un plaisir de vous retrouver ⭐":"")+" ! Tout s'est bien passé de votre côté ? Dites-moi ce que vous en pensez, ça nous aide à nous améliorer."},
    {n:"Court et sincère", f:x=>"Merci"+_hi(x)+" ! 🙏 Votre confiance compte énormément pour nous. À très bientôt chez "+x.m+" !"},
    {n:"Partage en story", f:x=>"Bonjour"+_hi(x)+" 😊 Votre pièce est bien arrivée ? Si vous en êtes content(e), n'hésitez pas à la partager en story en nous identifiant : on adorerait la voir portée !"}
  ],
  solde:[
    {n:"Rappel aimable", f:x=>"Bonjour"+_hi(x)+", j'espère que tout va bien 😊 Je me permets un petit message au sujet du solde de "+x.reste+x.cmd+". Quand pensez-vous pouvoir le régler ? Dites-moi si une autre date vous arrange mieux, on s'organise."},
    {n:"Court et poli", f:x=>"Bonjour"+_hi(x)+" ! Juste un petit rappel pour le solde de "+x.reste+x.cmd+". Merci d'avance et belle journée ☀️"},
    {n:"Demande de date", f:x=>"Bonjour"+_hi(x)+", c'est "+x.m+". Petit rappel amical : il reste "+x.reste+" à régler"+x.cmd+". Pourriez-vous me confirmer à quelle date ce sera possible ? Merci beaucoup 🙏"}
  ],
  nouveautes:[
    {n:"Présentation des modèles", f:x=>"Bonjour"+_hi(x)+" 😊 C'est "+x.m+". Merci de l'intérêt porté à nos créations ! Je me permets de vous présenter nos modèles du moment : souhaitez-vous que je vous envoie le catalogue et les prix ?"},
    {n:"Sélection sur mesure", f:x=>"Bonjour"+_hi(x)+" ! Chez "+x.m+", nous avons de belles nouveautés que j'aimerais vous montrer. Dites-moi ce que vous aimez (t-shirt, hoodie, bandoulière…) et je vous envoie une sélection sur mesure 🎯"},
    {n:"Aperçu + tailles et prix", f:x=>"Bonjour"+_hi(x)+", merci d'avoir pris contact avec "+x.m+" 🙏 Voici un aperçu de nos pièces du moment. Un modèle vous plaît ? Je vous donne les tailles, les couleurs et les prix avec plaisir !"}
  ]
};
function msgType(c,d,st,type){
  if(type!=="auto") return type;
  const rl = cRelance(c,d);
  if(rl.raison==="solde") return "solde";
  if(st==="potentiel") return "nouveautes";
  if(st==="nouveau") return "merci";
  if(st==="fidele") return rl.niveau==="ok"||rl.niveau==="snooze" ? "merci" : "relance";
  return "relance";
}
function msgListe(c,d,st,type){
  const x=msgCtx(c,d,st);
  return (MSG_VARIANTS[type]||MSG_VARIANTS.relance).map((v,i)=>({i,v})).filter(o=>!o.v.ok||o.v.ok(x));
}
const MSG_CAT = ["Voici notre catalogue pour vous donner une idée :","Un petit aperçu de nos modèles :","Tout est ici si vous voulez jeter un œil :"];
function composeMsg(c,d,st,type,idx,avecCat){
  const lst=msgListe(c,d,st,type), o=lst.find(z=>z.i===idx)||lst[0], x=msgCtx(c,d,st), cfg=msgCfg();
  let t=o.v.f(x);
  if(avecCat && cfg.catalogueUrl) t+="\n\n📖 "+MSG_CAT[o.i%MSG_CAT.length]+"\n"+cfg.catalogueUrl;
  if(x.sig) t+="\n\n"+x.sig;
  return t;
}
function buildMsg(c,d,st,type){ const t=msgType(c,d,st,type); const l=msgListe(c,d,st,t); return composeMsg(c,d,st,t,l[0].i,false); }
let _msgCur = {type:"relance", idx:0};
function tirerVariante(c,d,st,type,exclure){
  const l=msgListe(c,d,st,type).map(o=>o.i); const dern=(c.lastVar||{})[type];
  let ok=l.filter(i=>i!==dern && i!==exclure); if(!ok.length) ok=l;
  return ok[Math.floor(Math.random()*ok.length)];
}
function ensureEtudeModal(){
  if($("modal-client-etude")) return;
  const o = document.createElement("div"); o.className="overlay"; o.id="modal-client-etude";
  o.innerHTML = '<div class="modal" style="width:640px;max-width:96vw;max-height:92vh;overflow:auto">'+
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">'+
      '<div><div class="modal-title" id="etude-title" style="margin-bottom:4px"></div><div id="etude-sub"></div></div>'+
      '<button class="btn-sm" onclick="closeModal(\'modal-client-etude\')">✕</button></div>'+
    '<div id="etude-body"></div>'+
  '</div>';
  document.body.appendChild(o);
  o.addEventListener("click", e => { if(e.target===o) closeModal("modal-client-etude"); });
}
window.openClientEtude = function(id){
  const c = (DB.clients||[]).find(x=>x.id===id); if(!c) return;
  ensureEtudeModal(); _etudeId = id;
  const d = cData(c), st = cStatut(c,d), rl = cRelance(c,d);
  $("etude-title").textContent = c.nom||"Client";
  $("etude-sub").innerHTML = cBadge(st)+' <span style="margin-left:6px">'+cRelBadge(rl)+"</span>"+(c.telephone?' <span style="font-family:var(--mono);font-size:11px;color:var(--tx3);margin-left:8px">'+esc(c.telephone)+"</span>":"");
  const panier = d.n ? d.ca/d.n : 0;
  let freq = null; if(d.n>=2 && d.first && d.last){ const a=dAge(d.first), b=dAge(d.last); freq = Math.round((a-b)/(d.n-1)); }
  // produits favoris
  const prod = {};
  d.cm.forEach(x => (x.lignes||[]).forEach(l => { const k=(l.article||"").trim(); if(k) prod[k]=(prod[k]||0)+(l.qty||1); }));
  const top = Object.entries(prod).sort((a,b)=>b[1]-a[1]).slice(0,4);
  // analyse
  const li = [];
  if(st==="potentiel") li.push("Aucune commande pour l'instant : l'enjeu est de transformer ce contact en premier achat (catalogue, prix, échantillon).");
  if(st==="nouveau") li.push("Première commande récente : moment idéal pour demander un avis et proposer un produit complémentaire.");
  if(st==="transformer") li.push("Il a déjà acheté "+d.n+" fois mais n'est pas encore régulier : une relance douce avec des nouveautés peut en faire un client fidèle.");
  if(st==="fidele") li.push(d.n+" commandes pour "+fmt(d.ca).replace(/ /g," ")+" : client précieux — remerciez-le et proposez-lui les nouveautés en avant-première.");
  if(freq!==null && freq>0){ const nx=new Date(); nx.setDate(nx.getDate()-dAge(d.last)+freq); li.push("Rythme moyen : une commande tous les ~"+freq+" jours. Prochaine commande attendue vers le "+nx.toLocaleDateString("fr-FR")+"."); }
  if(d.resteLivre>0) li.push("⚠ Solde non réglé sur commande(s) livrée(s) : "+fmt(d.resteLivre).replace(/ /g," ")+".");
  if(d.actives.length) li.push(d.actives.length+" commande(s) en cours de traitement.");
  if(rl.niveau==="alerte") li.push("🔴 "+rl.txt+" — à contacter en priorité.");
  else if(rl.niveau==="temoin") li.push("🟡 "+rl.txt+".");
  $("etude-body").innerHTML =
    '<div class="etude-grid">'+
      '<div class="etude-box"><div class="k">Commandes</div><div class="v">'+d.n+'</div></div>'+
      '<div class="etude-box"><div class="k">CA total</div><div class="v">'+(d.ca?fmt(d.ca):"—")+'</div></div>'+
      '<div class="etude-box"><div class="k">Panier moyen</div><div class="v">'+(panier?fmt(panier):"—")+'</div></div>'+
      '<div class="etude-box"><div class="k">Dernière commande</div><div class="v">'+(d.last?esc(d.last):"—")+'</div></div>'+
      '<div class="etude-box"><div class="k">Reste à encaisser</div><div class="v" style="color:'+(d.resteLivre>0?"var(--rd2)":"var(--gr3)")+'">'+(d.resteLivre?fmt(d.resteLivre):"0")+'</div></div>'+
    '</div>'+
    '<div class="etude-h">Étude</div>'+(li.length?li.map(t=>'<div class="etude-li">• '+esc(t)+"</div>").join(""):'<div class="etude-li">Pas encore assez de données.</div>')+
    (top.length?'<div class="etude-h">Produits les plus commandés</div><div class="etude-li">'+top.map(t=>esc(t[0])+" ×"+t[1]).join(" · ")+"</div>":"")+
    (d.cm.length?'<div class="etude-h">Historique des commandes</div>'+d.cm.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,6).map(x=>
      '<div class="etude-hist"><span>#'+esc(x.id)+" · "+esc(x.date||"")+'</span><span style="color:var(--tx3)">'+esc((x.articles||"").slice(0,40))+'</span><span style="font-family:var(--mono);color:var(--gd2)">'+fmt(x.montant||0)+"</span></div>").join(""):"")+
    '<div class="etude-h">Message pour ce client</div>'+
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><select class="inp" id="etude-type" onchange="etudeMsgChange()" style="flex:1;min-width:150px">'+Object.keys(MSG_TYPES).map(k=>'<option value="'+k+'">'+MSG_TYPES[k]+"</option>").join("")+"</select>"+
    '<select class="inp" id="etude-style" onchange="etudeStyle()" style="flex:1;min-width:150px" title="Choisir le style du message"></select>'+
    '<button class="btn-sm" onclick="etudeReroll()" title="Une autre version du message">🎲 Autre version</button></div>'+
    '<textarea class="inp" id="etude-msg" rows="7" style="width:100%;resize:vertical"></textarea>'+
    '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:11px;color:var(--tx2)"><label style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" id="etude-cat" onchange="etudeStyle()"> Joindre le lien du catalogue</label><a href="#" onclick="etudeReglages();return false" style="color:var(--gd2)">⚙ Catalogue &amp; signature</a></div>'+
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">'+
      '<button class="btn-sm gold" onclick="etudeCopier()">📋 Copier</button>'+
      '<button class="btn-sm" onclick="etudeWhatsApp()">💬 WhatsApp</button>'+
      '<button class="btn-sm" onclick="etudePhotos()" title="Joindre des photos de vos produits">📎 + Photos</button>'+
      '<button class="btn-sm" onclick="etudeSMS()">✉ SMS</button>'+
      '<button class="btn-sm success" style="margin-left:auto" onclick="etudeMarquerRelance()">✓ Marquer comme relancé</button>'+
    '</div>'+
    (c.relanceLe?'<div style="font-size:10px;color:var(--tx3);margin-top:6px;font-family:var(--mono)">Dernière relance : '+esc(c.relanceLe)+"</div>":"");
  etudeMsgChange();
  openModal("modal-client-etude");
};
function etudeCtx(){ const c=(DB.clients||[]).find(x=>x.id===_etudeId); if(!c) return null; const d=cData(c), st=cStatut(c,d); return {c,d,st}; }
function etudeAffiche(){
  const k=etudeCtx(); if(!k) return;
  $("etude-msg").value = composeMsg(k.c,k.d,k.st,_msgCur.type,_msgCur.idx,$("etude-cat").checked);
  const s=$("etude-style"); if(s) s.value=String(_msgCur.idx);
}
// Changement de type : on propose d'abord une version au hasard (≠ de la dernière envoyée à ce client)
window.etudeMsgChange = function(){
  const k=etudeCtx(); if(!k) return;
  const type=msgType(k.c,k.d,k.st,$("etude-type").value);
  const lst=msgListe(k.c,k.d,k.st,type);
  $("etude-style").innerHTML=lst.map(o=>'<option value="'+o.i+'">'+esc(o.v.n)+'</option>').join("");
  _msgCur={type, idx:tirerVariante(k.c,k.d,k.st,type,-1)};
  $("etude-cat").checked = !!msgCfg().catalogueUrl && (type==="relance"||type==="nouveautes");
  etudeAffiche();
};
window.etudeStyle = function(){ _msgCur.idx=parseInt($("etude-style").value,10)||0; etudeAffiche(); };
window.etudeReroll = function(){ const k=etudeCtx(); if(!k) return; _msgCur.idx=tirerVariante(k.c,k.d,k.st,_msgCur.type,_msgCur.idx); etudeAffiche(); };
window.etudeReglages = function(){
  const cfg=msgCfg();
  const u=prompt("Lien de votre catalogue (WhatsApp Business, site, album…).\nLaissez vide pour ne pas en mettre :", cfg.catalogueUrl||"");
  if(u===null) return;
  const url=u.trim();
  if(url && !/^https?:\/\//i.test(url)){ alert("Le lien doit commencer par https://"); return; }
  const s=prompt("Signature à la fin des messages (ex : « Mialy — MVG »). Laissez vide pour aucune :", cfg.signature||"");
  if(s===null) return;
  cfg.catalogueUrl=url; cfg.signature=s.trim(); save(); toast("Réglages des messages enregistrés ✓");
  etudeMsgChange();
};
// Envoi avec photos : sur téléphone → feuille de partage (choisir WhatsApp puis le client) ; sur ordinateur → discussion ouverte, photos à glisser
window.etudePhotos = function(){
  const inp=document.createElement("input"); inp.type="file"; inp.accept="image/*"; inp.multiple=true;
  inp.onchange=()=>{
    const files=[...inp.files].slice(0,10); if(!files.length) return;
    const txt=$("etude-msg").value, mobile=/iPhone|iPad|Android/i.test(navigator.userAgent);
    if(mobile && navigator.canShare && navigator.canShare({files})){
      navigator.share({files, text:txt}).catch(e=>{ if(e&&e.name!=="AbortError") alert("Le partage n'a pas fonctionné : utilisez 💬 WhatsApp puis ajoutez les photos à la main."); });
    } else {
      etudeCopier(); etudeWhatsApp();
      alert("WhatsApp s'ouvre avec le message prêt.\nAjoutez vos photos dans la discussion : glissez-les depuis votre dossier (ou bouton 📎 de WhatsApp), puis envoyez.");
    }
  };
  inp.click();
};
window.etudeCopier = function(){
  const t=$("etude-msg").value;
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>toast("Message copié ✓"),()=>{ $("etude-msg").select(); document.execCommand("copy"); toast("Message copié ✓"); });
  else { $("etude-msg").select(); document.execCommand("copy"); toast("Message copié ✓"); }
};
window.etudeWhatsApp = function(){
  const c=(DB.clients||[]).find(x=>x.id===_etudeId); if(!c) return;
  const n=waNumber(c.telephone); if(!n){ alert("Pas de numéro de téléphone pour ce client."); return; }
  const txt=encodeURIComponent($("etude-msg").value);
  const mobile=/iPhone|iPad|Android/i.test(navigator.userAgent);
  // Ordinateur : directement WhatsApp Web ; mobile : l'application via wa.me
  const url = mobile ? "https://wa.me/"+n+"?text="+txt : "https://web.whatsapp.com/send?phone="+n+"&text="+txt;
  window.open(url,"_blank");
};
window.etudeSMS = function(){
  const c=(DB.clients||[]).find(x=>x.id===_etudeId); if(!c) return;
  const n=digits(c.telephone); if(!n){ alert("Pas de numéro de téléphone pour ce client."); return; }
  const sep=/iPhone|iPad/.test(navigator.userAgent)?"&":"?";
  location.href="sms:"+(c.telephone||"").replace(/[^\d+]/g,"")+sep+"body="+encodeURIComponent($("etude-msg").value);
};
window.etudeMarquerRelance = function(){
  const c=(DB.clients||[]).find(x=>x.id===_etudeId); if(!c) return;
  c.relanceLe = today();
  (c.relances = c.relances||[]).push({date:today(), msg:($("etude-msg").value||"").slice(0,300)});
  (c.lastVar = c.lastVar||{})[_msgCur.type]=_msgCur.idx;   // la prochaine relance utilisera une autre version
  save(); toast("Relance enregistrée ✓ (le témoin repart dans 14 jours)");
  openClientEtude(_etudeId);
};

/* ═══════════ 2. STOCK : liste compacte + synchro ventes directes ═══════════ */
let _stkCollapsed = new Set();
const stkMode = () => lsGet("mvg_stock_view","liste");
const stkSort = () => lsGet("mvg_stock_sort","nom");
function stkVendus(id){ return (DB.stock.mouvements||[]).filter(m=>m.itemId===id && m.venteId && !m.annule).reduce((s,m)=>s+(m.qty||0),0); }
function stkLabel(it){ return (it.nom||"")+(it.taille?" "+it.taille:"")+(it.couleur?" "+it.couleur:""); }
function stkBadge(it){
  const q=it.qty, s=it.status;
  if(q<=0 && it.vendus>0) return '<span class="stock-badge sb-vendu">Vendu</span>';
  const lab={ok:"En stock",faible:"Faible",critique:"Critique",rupture:"Rupture"}[s];
  const cls={ok:"sb-ok",faible:"sb-warn",critique:"sb-danger",rupture:"sb-danger"}[s];
  return '<span class="stock-badge '+cls+'">'+lab+"</span>";
}
function stkBuildToolbar(){
  const grid=$("stock-grid"); if(!grid || $("so-toolbar")) return;
  const head=grid.previousElementSibling; if(!head) return;
  const tb=document.createElement("div"); tb.id="so-toolbar"; tb.style.cssText="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;align-items:center";
  tb.innerHTML='<select class="btn-sm" id="so-sort" style="cursor:pointer;font-size:11px"><option value="nom">Tri : A → Z</option><option value="qtyasc">Tri : stock le plus bas</option><option value="qtydesc">Tri : stock le plus haut</option><option value="statut">Tri : alertes d\'abord</option></select>'+
    '<span class="so-seg"><button data-v="liste">☰ Liste</button><button data-v="groupe">▤ Groupée</button><button data-v="cartes">▦ Cartes</button></span>';
  head.appendChild(tb);
  tb.addEventListener("click",e=>{ const b=e.target.closest("button[data-v]"); if(!b) return; lsSet("mvg_stock_view",b.dataset.v); renderStock(); });
  $("so-sort").addEventListener("change",e=>{ lsSet("mvg_stock_sort",e.target.value); renderStock(); });
  grid.addEventListener("click",e=>{ const g=e.target.closest("tr.so-g"); if(!g) return; const k=g.dataset.g; _stkCollapsed.has(k)?_stkCollapsed.delete(k):_stkCollapsed.add(k); stkRenderList(); });
}
function stkRenderList(){
  const mode=stkMode(), grid=$("stock-grid"); if(!grid) return;
  stkBuildToolbar();
  document.querySelectorAll("#so-toolbar .so-seg button").forEach(b=>b.classList.toggle("active",b.dataset.v===mode));
  const sel=$("so-sort"); if(sel) sel.value=stkSort();
  grid.classList.toggle("stock-grid", mode==="cartes");
  if(mode==="cartes") return;
  initStock();
  const search=($("stock-search")?.value||"").toLowerCase();
  let arr=DB.stock.items.map(i=>{ const q=getQtyActuelle(i.id); return Object.assign({},i,{qty:q,status:getStockStatus(i,q),vendus:stkVendus(i.id)}); });
  arr=arr.filter(i=>{
    if(search && !smartMatch(i.nom+" "+(i.ref||"")+" "+(i.categorie||"")+" "+(i.couleur||"")+" "+(i.taille||""), search)) return false;
    if(stockFilter==="tout") return true;
    if(stockFilter==="critique") return i.status==="critique"||i.status==="rupture";
    if(stockFilter==="faible") return i.status==="faible";
    if(stockFilter==="ok") return i.status==="ok";
    if(stockFilter==="rupture") return i.status==="rupture";
    return true;
  });
  const ord={rupture:0,critique:1,faible:2,ok:3}, so=stkSort();
  const byNom=(a,b)=>String(a.nom).localeCompare(String(b.nom),"fr",{sensitivity:"base",numeric:true})||String(a.taille||"").localeCompare(String(b.taille||""),"fr",{numeric:true});
  arr.sort(mode==="groupe"||so==="nom" ? byNom : so==="qtyasc" ? (a,b)=>a.qty-b.qty||byNom(a,b) : so==="qtydesc" ? (a,b)=>b.qty-a.qty||byNom(a,b) : (a,b)=>ord[a.status]-ord[b.status]||byNom(a,b));
  if(!arr.length){ grid.innerHTML='<div class="empty">'+(DB.stock.items.length?"Aucun produit ne correspond au filtre":'Aucun produit — cliquez sur "+ Nouveau produit" pour commencer')+"</div>"; return; }
  const row=(it,indent)=>{
    const qcol={ok:"var(--gr3)",faible:"var(--am2)",critique:"var(--rd2)",rupture:"var(--rd2)"}[it.status];
    return '<tr class="so-r so-'+it.status+'">'+
      '<td style="'+(indent?"padding-left:22px":"")+'"><b style="color:var(--tx)">'+esc(it.nom)+'</b><span class="so-sub">'+esc(it.ref||it.categorie||"")+"</span></td>"+
      '<td>'+esc(it.taille||"—")+"</td>"+
      '<td class="so-hide-m">'+esc(it.couleur||"—")+"</td>"+
      '<td>'+stkBadge(it)+"</td>"+
      '<td class="num" style="font-weight:700;color:'+qcol+'">'+it.qty+'<span class="so-sub">'+esc(it.unite||"pcs")+"</span></td>"+
      '<td class="num so-hide-m" style="color:#a5a0ff">'+(it.vendus||"—")+"</td>"+
      '<td class="num so-hide-m">'+(it.prixVente?fmt(it.prixVente):"—")+"</td>"+
      '<td class="num so-hide-m" style="color:var(--vi2)">'+(it.prixRevient?fmt(it.qty*it.prixRevient):"—")+"</td>"+
      '<td style="white-space:nowrap;text-align:right">'+
        '<button class="so-ib" title="Entrée" onclick="quickMouvement(\''+it.id+'\',\'entree\')">＋</button>'+
        '<button class="so-ib" title="Sortie" onclick="quickMouvement(\''+it.id+'\',\'sortie\')">−</button>'+
        '<button class="so-ib v" title="Vendu → crée une vente directe" onclick="venduStock(\''+it.id+'\')">💰 Vendu</button>'+
        '<button class="so-ib" title="Ajuster" onclick="openAjustement(\''+it.id+'\')">⚖</button>'+
        '<button class="so-ib" title="Éditer" onclick="editStockItem(\''+it.id+'\')">✎</button>'+
      "</td></tr>";
  };
  let body="";
  if(mode==="groupe"){
    const groups={}; arr.forEach(i=>{ const k=(i.nom||"").trim().toLowerCase(); (groups[k]=groups[k]||[]).push(i); });
    Object.keys(groups).forEach(k=>{
      const g=groups[k], tot=g.reduce((s,i)=>s+i.qty,0), crit=g.filter(i=>i.status==="critique"||i.status==="rupture").length, col=_stkCollapsed.has(k);
      body+='<tr class="so-g" data-g="'+esc(k)+'"><td colspan="9">'+(col?"▸":"▾")+" "+esc(g[0].nom)+'<span class="so-sub">'+g.length+" variante(s) · "+tot+" pcs"+(crit?' · <span style="color:var(--rd2)">'+crit+" en alerte</span>":"")+"</span></td></tr>";
      if(!col) body+=g.map(i=>row(i,true)).join("");
    });
  } else body=arr.map(i=>row(i,false)).join("");
  const totQ=arr.reduce((s,i)=>s+i.qty,0), totV=arr.reduce((s,i)=>s+i.qty*(i.prixRevient||0),0);
  grid.innerHTML='<div class="table-card"><div class="table-wrap"><table class="so-tbl"><thead><tr><th>Produit</th><th>Taille</th><th class="so-hide-m">Couleur</th><th>Statut</th><th style="text-align:right">Qté</th><th class="so-hide-m" style="text-align:right">Vendus</th><th class="so-hide-m" style="text-align:right">Prix vente</th><th class="so-hide-m" style="text-align:right">Valeur</th><th></th></tr></thead><tbody>'+body+
    '</tbody></table></div><div class="table-footer"><span>'+arr.length+" article(s) · "+totQ+" pièces</span><span style=\"font-family:var(--mono);font-size:10px\">Valeur au coût : "+fmt(totV)+"</span></div></div>";
}
const _renderStock = window.renderStock;
window.renderStock = function(){ _renderStock(); stkRenderList(); };

/* — Vente directe <-> stock — */
function stockHasVenteSelect(){ return !!$("vente-stock-id"); }
function matchProdStock(it){
  const nn=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\s+/g," ").trim();
  const n=nn(it.nom), full=nn(stkLabel(it)), P=DB.prix||[];
  let m=P.find(p=>nn(p.nom)===n); if(m) return m;
  // sinon : le nom du produit Prix & Marges est contenu dans le nom du stock (ou l'inverse) — on garde le plus long
  const c=P.filter(p=>{ const k=nn(p.nom); return k.length>=4 && (full.includes(k)||n.includes(k)||k.includes(n)); }).sort((a,b)=>nn(b.nom).length-nn(a.nom).length);
  return c[0]||null;
}
function annulerMouvementsVente(venteId){ (DB.stock&&DB.stock.mouvements||[]).forEach(m=>{ if(m.venteId===venteId && !m.annule){ m.annule=true; m.annuleAt=today(); } }); }
function sortiePourVente(venteId,itemId,qty,date,label){
  initStock();
  const avant=getQtyActuelle(itemId), now=Date.now();
  const mv={id:"mv_"+now+"_v",itemId,type:"sortie",qty,qtyApres:Math.max(0,avant-qty),motif:"Vente directe — "+label,date:date||today(),ts:now,annule:false,venteId};
  DB.stock.mouvements.push(mv); return mv;
}
function fillVenteStockOptions(sel){
  const s=$("vente-stock-id"); if(!s) return; initStock();
  s.innerHTML='<option value="">— Aucun (le stock ne bouge pas) —</option>'+DB.stock.items.slice().sort((a,b)=>stkLabel(a).localeCompare(stkLabel(b),"fr")).map(i=>
    '<option value="'+i.id+'">'+esc(stkLabel(i))+" — "+getQtyActuelle(i.id)+" en stock</option>").join("");
  s.value=sel||""; venteStockChange(true);
}
window.venteStockChange = function(silent){
  const s=$("vente-stock-id"), h=$("vente-stock-hint"); if(!s||!h) return;
  const it=DB.stock.items.find(i=>i.id===s.value);
  if(!it){ h.textContent=""; return; }
  h.textContent="Stock disponible : "+getQtyActuelle(it.id)+" "+(it.unite||"pcs")+" — il sera diminué automatiquement.";
  if(silent===true) return;
  if(!$("vente-article").value) $("vente-article").value=stkLabel(it);
  if(!$("vente-pu").value && it.prixVente) $("vente-pu").value=it.prixVente;
  const pm=matchProdStock(it); if(pm && !$("vente-prix-id").value) $("vente-prix-id").value=pm.id;
  updateVenteTotal();
};
(function(){
  const pf=$("vente-prix-id"); if(!pf) return; const fg=pf.closest(".fg"); if(!fg) return;
  const n=document.createElement("div"); n.className="fg full";
  n.innerHTML='<label class="lbl">Produit en stock <span style="font-family:var(--mono);font-size:9px;color:var(--tx3)">— le stock baisse tout seul</span></label><select class="inp" id="vente-stock-id" onchange="venteStockChange()"></select><div id="vente-stock-hint" style="font-size:10px;color:#a5a0ff;font-family:var(--mono);margin-top:3px"></div>';
  fg.parentNode.insertBefore(n,fg);
})();
const _openModalVente = window.openModalVente;
window.openModalVente = function(id){
  _openModalVente(id);
  const v = id ? (DB.ventesDirectes||[]).find(x=>x.id===id) : null;
  fillVenteStockOptions(v && v.stockItemId);
};
const _onVenteProduitSelect = window.onVenteProduitSelect;
window.onVenteProduitSelect = function(){
  _onVenteProduitSelect();
  const s=$("vente-stock-id"); if(!s || s.value) return;
  const prod=(DB.prix||[]).find(p=>p.id===$("vente-prix-id").value); if(!prod) return;
  const m=DB.stock.items.filter(i=>(i.nom||"").trim().toLowerCase()===(prod.nom||"").trim().toLowerCase());
  if(m.length===1){ s.value=m[0].id; venteStockChange(); }
  else if(m.length>1){ $("vente-stock-hint").textContent=m.length+" variantes en stock pour ce produit : choisissez la taille / couleur ci-dessus."; }
};
const _saveVente = window.saveVente;
window.saveVente = function(){
  const editId=$("vente-edit-id").value, sid=($("vente-stock-id")||{}).value||"", qty=parseFloat($("vente-qty").value)||1;
  if(sid){
    initStock();
    let dispo=getQtyActuelle(sid);
    DB.stock.mouvements.filter(m=>m.venteId===editId && m.itemId===sid && !m.annule).forEach(m=>{ dispo+=m.qty; });
    if(qty>dispo && !confirm("Stock insuffisant : "+dispo+" disponible(s) pour "+qty+" vendu(s).\nEnregistrer quand même ? (le stock sera mis à 0)")) return;
  }
  _saveVente();
  if($("modal-vente").classList.contains("open")) return;   // validation refusée par l'original
  const v = editId ? (DB.ventesDirectes||[]).find(x=>x.id===editId) : (DB.ventesDirectes||[])[0];
  if(!v) return;
  annulerMouvementsVente(v.id);
  if(sid){
    const it=DB.stock.items.find(i=>i.id===sid);
    if(!v.prixId && it){ const pm=matchProdStock(it); if(pm) v.prixId=pm.id; }
    v.stockItemId=sid; sortiePourVente(v.id,sid,v.qty||1,v.date,it?stkLabel(it):(v.article||""));
  } else delete v.stockItemId;
  save();
};
const _deleteVente = window.deleteVente;
window.deleteVente = function(){
  const id=$("vente-edit-id").value;
  _deleteVente();
  if(id && !(DB.ventesDirectes||[]).some(v=>v.id===id)){ annulerMouvementsVente(id); save(); }
};
if(window.BK && BK.del){
  const _bkdel = BK.del.bind(BK);
  BK.del = function(n){
    const ids = n==="ventes-table" ? [...BK.set(n)] : [];
    _bkdel(n);
    if(ids.length){ const gone=ids.filter(i=>!(DB.ventesDirectes||[]).some(v=>String(v.id)===i)); if(gone.length){ gone.forEach(annulerMouvementsVente); save(); } }
  };
}
const _renderVentesPage = window.renderVentesDirectesPage;
window.renderVentesDirectesPage = function(){
  _renderVentesPage();
  const tb=$("ventes-table"); if(!tb) return;
  tb.querySelectorAll("tr").forEach(tr=>{
    const m=/openModalVente\('([^']+)'/.exec(tr.innerHTML); if(!m) return;
    const v=(DB.ventesDirectes||[]).find(x=>x.id===m[1]); if(!v||!v.stockItemId) return;
    const tds=[...tr.children].filter(td=>!td.querySelector(".bk-cb")); const td=tds[1]; if(!td||td.querySelector(".so-lnk")) return;
    td.insertAdjacentHTML("beforeend",'<span class="so-lnk" title="Lié au stock : le stock a été diminué">▣ stock</span>');
  });
};
window.venduStock = function(id){
  initStock();
  const it=DB.stock.items.find(i=>i.id===id); if(!it) return;
  const dispo=getQtyActuelle(id);
  if(dispo<=0 && !confirm("Ce produit est déjà à 0 en stock. Enregistrer quand même une vente ?")) return;
  openModalVente();
  $("vente-canal").value="Boutique physique";
  $("vente-date").value=today();
  const prod=matchProdStock(it); if(prod) $("vente-prix-id").value=prod.id;
  $("vente-article").value=stkLabel(it);
  $("vente-pu").value=it.prixVente||"";
  $("vente-qty").value="1";
  fillVenteStockOptions(id);
  updateVenteTotal();
};
// Sortie de stock "Vente directe…" => crée aussi la vente
const _saveMouvement = window.saveMouvement;
window.saveMouvement = function(){
  initStock();
  const n0=DB.stock.mouvements.length;
  const type=$("mouv-type-hidden").value, qty=parseInt($("mouv-qty").value)||0;
  const motif=($("mouv-motif").value.trim()||$("mouv-motif-preset").value||"");
  _saveMouvement();
  if(type!=="sortie" || !/^vente directe/i.test(motif) || DB.stock.mouvements.length<=n0) return;
  const m=DB.stock.mouvements[DB.stock.mouvements.length-1];
  const it=DB.stock.items.find(i=>i.id===m.itemId); if(!it) return;
  const rep=prompt("Vente directe : prix unitaire (Ar) pour « "+stkLabel(it)+" » ?\n(Annuler = pas de vente créée, seulement la sortie de stock)", it.prixVente||"");
  if(rep===null) return;
  const pu=num(rep); if(!pu) return;
  const prod=matchProdStock(it), cout=prod?(calcProduit(prod).cout||0):0;
  const v={id:uid("vd"),canal:"Boutique physique",date:m.date||today(),prixId:prod?prod.id:"",article:stkLabel(it),pu,qty,total:Math.round(pu*qty),coutUnitaire:cout,margeBrute:Math.round((pu-cout)*qty),notes:"Depuis le stock",stockItemId:it.id,heure:_hmNow()};
  DB.ventesDirectes=DB.ventesDirectes||[]; DB.ventesDirectes.unshift(v); m.venteId=v.id;
  save(); toast("Vente directe créée ✓");
};
// Annuler un mouvement lié à une vente => supprime la vente
const _annulerMouvement = window.annulerMouvement;
window.annulerMouvement = function(id){
  initStock();
  const m=DB.stock.mouvements.find(x=>x.id===id);
  if(m && !m.annule && m.venteId){
    const v=(DB.ventesDirectes||[]).find(x=>x.id===m.venteId);
    if(v){
      if(!confirm("Ce mouvement vient d'une vente directe.\nL'annuler supprimera aussi la vente « "+(v.article||"")+" » ("+fmt(v.total||0)+"). Continuer ?")) return;
      DB.ventesDirectes=DB.ventesDirectes.filter(x=>x.id!==v.id);
      annulerMouvementsVente(v.id); save(); return;
    }
  }
  _annulerMouvement(id);
};
// bouton "Marquer vendu" dans la fiche produit
(function(){
  const del=$("btn-delete-stock-item"); if(!del) return;
  const b=document.createElement("button"); b.className="btn-sm"; b.style.cssText="margin-left:6px;color:#a5a0ff;border-color:#8957e555"; b.textContent="💰 Marquer vendu";
  b.onclick=()=>{ const id=$("si-edit-id").value; if(!id) return; closeModal("modal-stock-item"); venduStock(id); };
  del.parentNode.insertBefore(b,del);
})();

/* ═══════════ 3. PLANNING DE PRODUCTION (étapes détaillées par article) ═══════════ */
// <<PLAN-CORE
// Étapes construites d'après les pratiques de confection (coupe → couture → personnalisation → finitions → contrôle → emballage).
// Durées = temps de travail estimé (minutes fixes + minutes par pièce). Modifiables ensuite étape par étape.
// Recherche de tissu et matières premières : TOUJOURS 24 h (attente continue, pas du temps de travail).
const PLAN_DAY_START = 8*60, PLAN_DAY_END = 17*60;   // jours ouvrés lun–sam, 8h–17h
const PLAN_ACHAT_MIN = 24*60;
function planClasse(nom){
  const s=String(nom||"").toLowerCase();
  if(/hood|sweat|pull|capuche|polaire/.test(s)) return "hoodie";
  if(/t[\s-]?shirt|tee[\s-]?shirt|tshirt|polo|d[ée]bardeur|maillot/.test(s)) return "tshirt";
  if(/bandouli|sac|pochette|tote|cabas|banane|trousse|besace|sacoche/.test(s)) return "sac";
  return "generique";
}
const PLAN_CLASSE_NOM = {tshirt:"T-shirt",hoodie:"Hoodie / sweat",sac:"Sac / bandoulière",generique:"Article"};
// [clé, nom, détail, minutes fixes, minutes par pièce, dépend de (clés de l'article)]  — "pre" = préparé pendant la recherche des matières
const PLAN_GABARITS = {
  tshirt:[
    ["prep","Fiche technique, patron & plan de coupe","Confirmer tailles, couleurs et visuel ; choisir le patron par taille ; tracer le plan de coupe dans le sens du droit-fil pour limiter les chutes ; préparer le fichier d'impression.",90,0,["@valid"],true],
    ["film","Impression du film DTF","Imprimer le visuel sur film PET (encre couleur + blanc), poudrer, puis cuire/sécher le film (environ 2–3 min à 100–120 °C selon le fabricant).",60,2,["@recep"]],
    ["coupe","Coupe du tissu","Étaler le tissu, couper devant, dos, manches et bande de col ; trier et numéroter par taille ; ranger les lots.",30,4,["prep","@recep"]],
    ["couture","Couture / assemblage","Épaules, pose du col (bord-côte), manches, coutures de côté, ourlets du bas et des manches.",30,22,["coupe"]],
    ["presse","Pressage du visuel DTF","Préchauffer le t-shirt quelques secondes, positionner le film, presser (environ 15–20 s vers 150–165 °C selon le film), laisser refroidir puis peler.",15,4,["couture","film"]],
    ["fin","Finitions","Couper les fils, vaporiser/repasser, poser l'étiquette MVG et l'étiquette de taille.",15,4,["presse"]],
    ["qc","Contrôle qualité","Vérifier coutures, mesures par taille, taches, tenue et alignement du visuel ; écarter les défauts à reprendre.",15,2,["fin"]],
    ["emb","Emballage — sortie de production","Plier, étiqueter, mettre en sachet ou boîte, regrouper la commande pour la remise au client.",15,2,["qc"]]
  ],
  hoodie:[
    ["prep","Fiche technique, patron & plan de coupe","Confirmer tailles, couleurs et visuel ; patron par taille (corps, manches, capuche, poche) ; plan de coupe économe en tissu ; préparer le fichier d'impression.",120,0,["@valid"],true],
    ["film","Impression du film DTF","Imprimer le visuel sur film PET (encre couleur + blanc), poudrer, puis cuire/sécher le film.",60,2,["@recep"]],
    ["coupe","Coupe du tissu et des bords-côtes","Couper corps, manches, capuche (2 pièces), poche kangourou, bords-côtes (poignets, bas) ; trier par taille.",40,8,["prep","@recep"]],
    ["corps","Assemblage du corps et des manches","Épaules, pose des manches, coutures de côté.",30,20,["coupe"]],
    ["capuche","Capuche & poche kangourou","Assembler et doubler la capuche, passer le cordon (œillets), coudre la poche kangourou, fixer la capuche au col.",20,18,["corps"]],
    ["bords","Bords-côtes (poignets & bas)","Monter les poignets et le bas du hoodie en respectant l'élasticité des bords-côtes.",15,12,["capuche"]],
    ["presse","Pressage du visuel DTF","Préchauffer, positionner le film, presser, refroidir puis peler (réglages selon le film).",15,5,["bords","film"]],
    ["fin","Finitions","Couper les fils, vapeur/repassage, étiquette MVG et étiquette de taille, cordon.",15,5,["presse"]],
    ["qc","Contrôle qualité","Vérifier coutures, mesures, symétrie capuche/poche, élasticité des bords, tenue du visuel.",15,3,["fin"]],
    ["emb","Emballage — sortie de production","Plier, étiqueter, mettre en sachet ou boîte, regrouper la commande.",15,3,["qc"]]
  ],
  sac:[
    ["prep","Fiche technique, patrons & plan de coupe","Confirmer dimensions, couleurs, visuel ; patrons panneaux, doublure, poches, sangle ; définir fermetures et quincaillerie.",90,0,["@valid"],true],
    ["coupe","Coupe tissu, doublure et renforts","Couper panneaux, doublure, entoilage/renforts, bandes de sangle ; trier par pièce.",30,6,["prep","@recep"]],
    ["perso","Personnalisation (logo)","Appliquer le logo : DTF, patch ou broderie, avant l'assemblage.",30,4,["coupe"]],
    ["sangle","Fabrication de la sangle et des renforts","Coudre la sangle (largeur et solidité selon la charge), préparer les renforts des points d'ancrage.",20,10,["coupe"]],
    ["panneaux","Couture des panneaux & doublure","Assembler les panneaux, coudre poches intérieures et doublure.",30,20,["perso"]],
    ["quinc","Pose fermeture éclair & quincaillerie","Poser la fermeture (adhésif double face pour un tracé droit), boucles, anneaux, pressions.",15,10,["panneaux"]],
    ["ancrage","Assemblage de la sangle","Fixer la sangle sur ses ancrages avec coutures renforcées (carré croisé).",15,8,["quinc","sangle"]],
    ["fin","Finitions","Couper les fils, retourner et mettre en forme, étiquette MVG.",15,4,["ancrage"]],
    ["qc","Contrôle qualité","Tirer sur la sangle et les ancrages, tester la fermeture, vérifier coutures, symétrie et logo.",15,3,["fin"]],
    ["emb","Emballage — sortie de production","Bourrer légèrement, mettre en sachet ou boîte, étiqueter, regrouper la commande.",15,3,["qc"]]
  ],
  generique:[
    ["prep","Fiche technique & patron","Confirmer tailles, couleurs, visuel ; préparer le patron et le plan de coupe.",90,0,["@valid"],true],
    ["coupe","Coupe","Couper et trier les pièces.",30,5,["prep","@recep"]],
    ["conf","Confection / assemblage","Assembler l'article selon la fiche technique.",30,25,["coupe"]],
    ["perso","Personnalisation (impression / broderie / logo)","Appliquer le visuel ou le logo.",20,5,["conf"]],
    ["fin","Finitions","Couper les fils, repasser, étiquette MVG.",15,4,["perso"]],
    ["qc","Contrôle qualité","Vérifier coutures, mesures et aspect.",15,2,["fin"]],
    ["emb","Emballage — sortie de production","Plier, étiqueter, mettre en sachet ou boîte, regrouper la commande.",15,2,["qc"]]
  ]
};
function planNextWork(d){
  d=new Date(d);
  for(let i=0;i<20;i++){
    const m=d.getHours()*60+d.getMinutes();
    if(d.getDay()===0 || m>=PLAN_DAY_END){ d.setDate(d.getDate()+1); d.setHours(8,0,0,0); continue; }
    if(m<PLAN_DAY_START){ d.setHours(8,0,0,0); }
    return d;
  }
  return d;
}
function planAddWork(d, minutes){
  d=planNextWork(d);
  let left=Math.max(1,Math.round(minutes));
  for(let i=0;i<400 && left>0;i++){
    const avail=PLAN_DAY_END-(d.getHours()*60+d.getMinutes());
    if(left<=avail){ d=new Date(d.getTime()+left*60000); left=0; }
    else { left-=avail; d=new Date(d); d.setDate(d.getDate()+1); d.setHours(8,0,0,0); d=planNextWork(d); }
  }
  return d;
}
function planFmt(d){ const p=n=>String(n).padStart(2,"0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes()); }
function planLignes(c){
  const L=(c.lignes||[]).filter(l=>l&&(l.article||l.produit));
  if(L.length) return L.map(l=>({nom:String(l.article||l.produit||"Article"), qty:Math.max(1,Math.round(parseFloat(l.qty)||1))}));
  const t=String(c.articles||"").trim();
  return [{nom:t||"Article", qty:1}];
}
// Construit les étapes d'une commande. Retourne {dateEntree, dateSortie, etapes}.
function planBuild(c, nowDate){
  const now=nowDate||new Date();
  let base=new Date(now);
  if(c.date){ const d=new Date(c.date+"T08:00:00"); if(!isNaN(d) && d>base) base=d; }
  const lignes=planLignes(c), etapes=[], fin={};          // fin[clé] = fin de l'étape (Date)
  let libre=planNextWork(base);                              // l'équipe est libre à partir de…
  const ts=Date.now(); let n=0;
  const push=(cle,nom,det,groupe,debut,fn,minutes,continu,extra)=>{
    etapes.push(Object.assign({id:"pe_"+ts+"_"+(n++),nom,det,groupe,cle,statut:"todo",dateDebut:planFmt(debut),dateFin:planFmt(fn),dureeMin:minutes,continu:!!continu,
      assigneEmpId:"",assigneEmp:"",assigneAtelier:""},extra||{}));
  };
  // 1) Validation de la commande (commune)
  { const gp="Commande (toutes les pièces)", fin1=planAddWork(libre,60);
    push("valid","Validation de la commande","Confirmer avec le client : visuel/maquette, tailles, couleurs, quantités, délai ; vérifier l'acompte reçu.",gp,libre,fin1,60,false);
    fin.valid=fin1; libre=fin1;
    // 2) Recherche tissu & matières premières : 24 h d'attente continue
    const dA=fin.valid, fA=new Date(dA.getTime()+PLAN_ACHAT_MIN*60000);
    push("achat","Recherche du tissu et des matières premières (24 h)","Repérer chez les fournisseurs / en stock : tissu, fil, étiquettes, films et encres DTF, emballages ; comparer les prix, commander. Délai fixe : 24 h.",gp,dA,fA,PLAN_ACHAT_MIN,true);
    fin.achat=fA;
  }
  // 3) Préparations (pendant l'attente des matières)
  lignes.forEach((l,i)=>{
    const g=planClasse(l.nom), gab=PLAN_GABARITS[g], gp=l.qty+"× "+l.nom;
    gab.filter(s=>s[6]).forEach(s=>{
      const deps=s[5].map(k=>k[0]==="@"?fin[k.slice(1)]:fin[k+"#"+i]).filter(Boolean);
      let st=new Date(Math.max(libre.getTime(),...deps.map(x=>x.getTime()))); st=planNextWork(st);
      const mins=s[3]+s[4]*l.qty, en=planAddWork(st,mins);
      push(s[0],s[1],s[2],gp,st,en,mins,false,{ligne:i}); fin[s[0]+"#"+i]=en; libre=en;
    });
  });
  // 4) Réception & contrôle des matières
  { const gp="Commande (toutes les pièces)";
    let st=new Date(Math.max(libre.getTime(),fin.achat.getTime())); st=planNextWork(st); const en=planAddWork(st,120);
    push("recep","Réception et contrôle des matières","Vérifier métrage, couleur, grammage et défauts du tissu ; contrôler fils, étiquettes, films, emballages ; ranger.",gp,st,en,120,false);
    fin.recep=en; libre=en; }
  // 5) Production article par article (une équipe : les articles se suivent)
  lignes.forEach((l,i)=>{
    const g=planClasse(l.nom), gab=PLAN_GABARITS[g], gp=l.qty+"× "+l.nom;
    gab.filter(s=>!s[6]).forEach(s=>{
      const deps=s[5].map(k=>k[0]==="@"?fin[k.slice(1)]:fin[k+"#"+i]).filter(Boolean);
      let st=new Date(Math.max(libre.getTime(),...deps.map(x=>x.getTime()))); st=planNextWork(st);
      const mins=s[3]+s[4]*l.qty, en=planAddWork(st,mins);
      push(s[0],s[1],s[2],gp,st,en,mins,false,{ligne:i}); fin[s[0]+"#"+i]=en; libre=en;
    });
  });
  const ord=etapes.slice().sort((a,b)=>a.dateDebut.localeCompare(b.dateDebut));
  const sortie=etapes.reduce((m,e)=>e.dateFin>m?e.dateFin:m,"");
  return {dateEntree:ord[0].dateDebut, dateSortie:sortie, etapes:ord};
}
// Replanifie ce qui reste à faire (étapes non terminées) à partir de maintenant, dans l'ordre actuel.
function planReplanifier(etapes, nowDate){
  const now=nowDate||new Date(); let libre=planNextWork(now); let derniereAchat=null, finValid=null;
  const fait=etapes.filter(e=>e.statut==="done");
  fait.forEach(e=>{ const d=e.dateFin?new Date(e.dateFin):null; if(d&&!isNaN(d)&&d>libre && !e.continu) libre=planNextWork(d); });
  const vd=etapes.find(e=>e.cle==="valid"&&e.statut==="done"&&e.dateFin); if(vd) finValid=new Date(vd.dateFin);
  etapes.forEach(e=>{
    if(e.statut==="done") return;
    const mins=e.dureeMin||60;
    if(e.continu){ const st=e.statut==="en_cours"&&e.dateDebut?new Date(e.dateDebut):new Date(Math.max(libre.getTime(),now.getTime(),finValid?finValid.getTime():0));
      e.dateDebut=planFmt(st); e.dateFin=planFmt(new Date(st.getTime()+mins*60000)); derniereAchat=new Date(e.dateFin); return; }
    let st=e.statut==="en_cours"&&e.dateDebut?new Date(e.dateDebut):libre;
    if(e.cle==="recep"&&derniereAchat&&derniereAchat>st) st=derniereAchat;
    st=planNextWork(st); const en=planAddWork(st,mins);
    e.dateDebut=planFmt(st); e.dateFin=planFmt(en); libre=en; if(e.cle==="valid") finValid=en;
  });
  return etapes;
}
// PLAN-CORE>>
const CLOS = ["delivered","soldee","cancelled"];
function buildPlan(c){ return planBuild(c); }
function ensurePlan(c,force){
  if(!c || CLOS.includes(c.statut)) return false;
  if(!c.production) c.production={};
  if(!force && (c.production.etapes||[]).length) return false;
  const p=planBuild(c);
  if(c.statut!=="new"){ const v=p.etapes.find(e=>e.cle==="valid"); if(v) v.statut="done"; }   // commande déjà confirmée : la validation est faite
  c.production.dateEntree=p.dateEntree; c.production.dateSortie=p.dateSortie; c.production.etapes=p.etapes; c.production.auto=true;
  return true;
}
const _saveCommande = window.saveCommande;
window.saveCommande = function(){
  const editId=$("cmd-edit-id").value, n0=DB.commandes.length;
  const old=editId?DB.commandes.find(c=>c.id===editId):null, oldDL=old?old.dateLivraison:null, oldSig=old?JSON.stringify(planLignes(old)):"";
  _saveCommande();
  let c=null;
  if(!editId){ if(DB.commandes.length>n0) c=DB.commandes[DB.commandes.length-1]; }
  else c=DB.commandes.find(x=>x.id===editId);
  if(!c) return;
  let changed=false;
  if(!(c.production&&(c.production.etapes||[]).length)) changed=ensurePlan(c,false);
  else if(editId && c.production.auto && (c.dateLivraison!==oldDL || JSON.stringify(planLignes(c))!==oldSig) && c.production.etapes.every(e=>e.statut==="todo"||e.cle==="valid")) changed=ensurePlan(c,true);
  if(changed){ save(); toast("📅 Plan de production détaillé créé (étape par étape, dans Planning)"); }
};
const _saveProdEtapes = window.saveProdEtapes;
window.saveProdEtapes = function(){
  const c=DB.commandes.find(x=>x.id===_prodCmdId); if(c){ if(!c.production) c.production={}; c.production.auto=false; }
  _saveProdEtapes();
};
window.prodPlanDefaut = function(){
  const c=DB.commandes.find(x=>x.id===_prodCmdId); if(!c) return;
  if(_prodEtapes.some(e=>(e.nom||"").trim()) && !confirm("Remplacer les étapes actuelles par le plan détaillé généré automatiquement pour cette commande ?\n(Les étapes déjà cochées « fait » seront perdues.)")) return;
  const p=planBuild(c); _prodEtapes=p.etapes;
  $("prod-date-entree").value=p.dateEntree; $("prod-date-sortie").value=p.dateSortie;
  renderProdEtapes();
};
window.prodReplanifier = function(){
  planReplanifier(_prodEtapes);
  const ds=_prodEtapes.map(e=>e.dateFin).filter(Boolean).sort(); if(ds.length) $("prod-date-sortie").value=ds[ds.length-1];
  renderProdEtapes(); toast("↻ Dates de la suite recalculées à partir de maintenant");
};
(function(){
  const b=document.querySelector('#modal-production button[onclick="addProdEtape()"]'); if(!b) return;
  const w=document.createElement("span"); w.style.cssText="display:inline-flex;gap:5px";
  w.innerHTML='<button class="btn-sm" onclick="prodPlanDefaut()" style="padding:2px 10px;font-size:10px" title="Reconstruit toutes les étapes de cette commande, article par article">⚙ Régénérer le plan</button><button class="btn-sm" onclick="prodReplanifier()" style="padding:2px 8px;font-size:10px" title="Recalcule les dates des étapes restantes à partir de maintenant">↻ Replanifier la suite</button>';
  b.parentNode.insertBefore(w,b); b.parentNode.style.flexWrap="wrap"; b.parentNode.style.gap="6px";
})();
function sansPlan(){ return (DB.commandes||[]).filter(c=>!CLOS.includes(c.statut) && !(c.production&&(c.production.etapes||[]).length)); }
window.genererPlansManquants = function(){
  const l=sansPlan(); if(!l.length) return;
  if(!confirm("Créer le plan de production détaillé pour "+l.length+" commande(s) active(s) sans plan ?\n(Vous pourrez ensuite modifier chaque plan à la main.)")) return;
  l.forEach(c=>ensurePlan(c,false)); save(); toast("📅 "+l.length+" plan(s) créé(s) ✓");
};

/* ── Vue « Par commande » : chaque étape de chaque article, claire et cochable ── */
let _plMode = lsGet("mvg_pl_mode","cmd"); const _plOpen = {};
window.plTog = function(id,o){ _plOpen[id]=o; };
window.plSetMode = function(m){ _plMode=m; lsSet("mvg_pl_mode",m); renderPlanning(); };
function plD(s){ if(!s) return "—"; const d=new Date(s); if(isNaN(d)) return "—"; const p=n=>String(n).padStart(2,"0"); const j=["dim","lun","mar","mer","jeu","ven","sam"][d.getDay()]; return j+" "+p(d.getDate())+"/"+p(d.getMonth()+1)+" "+p(d.getHours())+":"+p(d.getMinutes()); }
function plDur(e){ const m=e.dureeMin||0; if(!m) return ""; if(e.continu) return Math.round(m/60)+" h d'attente"; if(m<60) return m+" min"; const h=Math.floor(m/60), r=Math.round(m%60); return h+" h"+(r?(" "+String(r).padStart(2,"0")):""); }
window.plStep = function(cmdId, stepId){
  const c=DB.commandes.find(x=>x.id===cmdId); if(!c||!c.production) return;
  const e=(c.production.etapes||[]).find(x=>x.id===stepId); if(!e) return;
  const cyc={todo:"en_cours",en_cours:"done",done:"todo"};
  e.statut=cyc[e.statut]||"todo";
  const now=fl(new Date());
  if(e.statut==="en_cours"){ e.dateDebut=now; }
  if(e.statut==="done"){ if(!e.dateDebut) e.dateDebut=now; e.dateFin=now; }
  if(e.statut==="todo" && e.dureeMin){ /* retour à faire : les dates restent, à replanifier si besoin */ }
  if(c.production.auto!==false){ planReplanifier(c.production.etapes); }       // la suite se recale sur la réalité
  const ds=c.production.etapes.map(x=>x.dateFin).filter(Boolean).sort(); if(ds.length) c.production.dateSortie=ds[ds.length-1];
  save();
};
window.plReplanCmd = function(cmdId){
  const c=DB.commandes.find(x=>x.id===cmdId); if(!c||!c.production) return;
  planReplanifier(c.production.etapes);
  const ds=c.production.etapes.map(x=>x.dateFin).filter(Boolean).sort(); if(ds.length) c.production.dateSortie=ds[ds.length-1];
  save(); toast("↻ Dates de la suite recalculées");
};
window.plCreerPlan = function(cmdId){ const c=DB.commandes.find(x=>x.id===cmdId); if(!c) return; if(ensurePlan(c,false)){ save(); toast("📅 Plan créé ✓"); } };
function plCard(c){
  const col=getCmdColor(c.id), et=(c.production&&c.production.etapes)||[], nowS=fl(new Date());
  const done=et.filter(e=>e.statut==="done").length, pct=et.length?Math.round(done/et.length*100):0;
  const cur=et.find(e=>e.statut==="en_cours")||et.find(e=>e.statut==="todo");
  const sortie=et.reduce((m,e)=>(e.dateFin||"")>m?e.dateFin:m,"");
  const liv=c.dateLivraison||"";
  const retard=liv && sortie && sortie.slice(0,10)>liv;
  const st=(CMD_STATUS[c.statut]||{}).label||c.statut;
  const ouvert=_plOpen[c.id]!==undefined?_plOpen[c.id]:(c.statut==="production"||c.statut==="confirmed"||c.statut==="new");
  let h='<details class="pl-card" style="--cc:'+col.bg+'" ontoggle="plTog(\''+esc(c.id)+'\',this.open)"'+(ouvert?' open':'')+'><summary class="pl-sum">'+
    '<span class="pl-id" style="background:'+col.bg+'">#'+esc(c.id)+'</span>'+
    '<span class="pl-cl"><b>'+esc(c.client)+'</b><small>'+esc(st)+' · '+esc((c.articles||"").slice(0,70))+'</small></span>'+
    '<span class="pl-prog"><span class="pl-bar"><i style="width:'+pct+'%"></i></span><small>'+done+'/'+et.length+' étapes · '+pct+'%</small></span>'+
    '<span class="pl-dates"><small>Sortie prévue</small><b style="color:'+(retard?'var(--rd2)':'var(--gr3)')+'">'+esc(sortie?plD(sortie):"—")+'</b>'+
    (liv?'<small>Livraison '+esc(liv.split("-").reverse().join("/"))+(retard?' · ⚠ trop tard':' · ✓')+'</small>':'<small>Pas de date de livraison</small>')+'</span></summary>';
  if(!et.length){
    h+='<div class="pl-body"><div class="alert warn" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1">Aucun plan de production pour cette commande.</span><button class="btn-sm gold" onclick="plCreerPlan(\''+esc(c.id)+'\')">⚙ Créer le plan détaillé</button></div></div></details>';
    return h;
  }
  h+='<div class="pl-body">';
  if(cur) h+='<div class="pl-now">▶ <b>'+(cur.statut==="en_cours"?"En cours":"Prochaine étape")+' :</b> '+esc(cur.nom)+' <span>('+esc(cur.groupe||"")+') · '+esc(plD(cur.dateDebut))+' → '+esc(plD(cur.dateFin))+'</span></div>';
  if(retard) h+='<div class="alert warn" style="margin:6px 0">⚠ Au rythme prévu, la production sort le <b>'+esc(plD(sortie))+'</b>, après la date de livraison ('+esc(liv.split("-").reverse().join("/"))+'). Avancez la date de démarrage, ajoutez du renfort ou négociez la date.</div>';
  let g=null;
  et.forEach(e=>{
    if(e.groupe!==g){ g=e.groupe; h+='<div class="pl-grp">'+esc(g||"Étapes")+'</div>'; }
    const late=e.statut!=="done" && e.dateFin && e.dateFin<nowS;
    const ic=e.statut==="done"?"✓":e.statut==="en_cours"?"▶":"○";
    h+='<div class="pl-st pl-'+esc(e.statut||"todo")+(late?' pl-late':'')+'">'+
      '<button class="pl-chk" onclick="plStep(\''+esc(c.id)+'\',\''+esc(e.id)+'\')" title="Clic : à faire → en cours → fait">'+ic+'</button>'+
      '<div class="pl-tx"><b>'+esc(e.nom)+'</b>'+(e.det?'<small>'+esc(e.det)+'</small>':'')+
        '<small class="pl-meta">'+esc(plD(e.dateDebut))+' → '+esc(plD(e.dateFin))+(plDur(e)?' · ⏱ '+esc(plDur(e)):'')+((e.assigneEmp||e.assigneAtelier)?' · 👤 '+esc(e.assigneEmp||e.assigneAtelier):'')+(late?' · <span style="color:var(--rd2)">en retard</span>':'')+'</small></div></div>';
  });
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn-sm gold" onclick="openModalProduction(\''+esc(c.id)+'\')">✎ Modifier les étapes / dates / personnes</button><button class="btn-sm" onclick="plReplanCmd(\''+esc(c.id)+'\')">↻ Replanifier la suite</button></div></div></details>';
  return h;
}
const _plCss=document.createElement("style");
_plCss.textContent=".pl-bar2{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0 10px}.pl-card{background:var(--s2);border:1px solid var(--br);border-left:4px solid var(--cc);border-radius:var(--r8);margin-bottom:10px}.pl-sum{list-style:none;cursor:pointer;display:grid;grid-template-columns:auto 1.4fr 1fr 1fr;gap:12px;align-items:center;padding:10px 12px}.pl-sum::-webkit-details-marker{display:none}.pl-id{color:#fff;font-family:var(--mono);font-size:11px;font-weight:700;padding:3px 8px;border-radius:6px}.pl-cl{display:flex;flex-direction:column;min-width:0}.pl-cl b{font-size:13px}.pl-cl small,.pl-prog small,.pl-dates small{font-size:10px;color:var(--tx3)}.pl-prog{display:flex;flex-direction:column;gap:3px}.pl-bar{height:6px;background:var(--s3);border-radius:4px;overflow:hidden;display:block}.pl-bar i{display:block;height:100%;background:var(--gr3)}.pl-dates{display:flex;flex-direction:column;text-align:right}.pl-body{padding:4px 12px 12px;border-top:1px solid var(--br)}.pl-now{background:var(--s3);border-radius:var(--r8);padding:7px 10px;margin:8px 0;font-size:12px}.pl-now span{color:var(--tx3);font-size:11px}.pl-grp{font-family:var(--mono);font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--gd2);margin:12px 0 4px;padding-bottom:3px;border-bottom:1px solid var(--br)}.pl-st{display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-bottom:.5px solid var(--br)}.pl-chk{flex:0 0 28px;height:28px;border-radius:50%;border:1px solid var(--br);background:var(--s3);color:var(--tx3);cursor:pointer;font-size:13px}.pl-en_cours .pl-chk{border-color:var(--am2);color:var(--am2)}.pl-done .pl-chk{background:var(--gr3);border-color:var(--gr3);color:#000}.pl-tx{display:flex;flex-direction:column;gap:2px;min-width:0}.pl-tx b{font-size:12px}.pl-tx small{font-size:11px;color:var(--tx2);line-height:1.45}.pl-tx .pl-meta{font-family:var(--mono);font-size:10px;color:var(--tx3)}.pl-done .pl-tx b{text-decoration:line-through;color:var(--tx3)}.pl-late .pl-tx b{color:var(--rd2)}@media(max-width:768px){.pl-sum{grid-template-columns:auto 1fr}.pl-prog,.pl-dates{grid-column:1/-1;text-align:left}}";
document.head.appendChild(_plCss);
function plRenderCmd(){
  let box=$("pl-vue-cmd");
  const k=$("planning-kpis"); if(!k) return;
  if(!box){ box=document.createElement("div"); box.id="pl-vue-cmd"; k.parentNode.insertBefore(box,k.nextSibling); }
  const cal=$("planning-cal-wrap"), calBlock=cal?cal.parentNode:null, leg=$("planning-legende");
  const bar='<div class="pl-bar2"><button class="btn-sm'+(_plMode==="cmd"?" gold":"")+'" onclick="plSetMode(\'cmd\')">📋 Par commande (étapes détaillées)</button><button class="btn-sm'+(_plMode==="cal"?" gold":"")+'" onclick="plSetMode(\'cal\')">🗓 Calendrier</button></div>';
  if(calBlock) calBlock.style.display=_plMode==="cal"?"":"none";
  if(leg) leg.style.display=_plMode==="cal"?"":"none";
  if(_plMode!=="cmd"){ box.innerHTML=bar; return; }
  const cmds=(DB.commandes||[]).filter(c=>!CLOS.includes(c.statut)).sort((a,b)=>{
    const sa=(a.production&&a.production.dateSortie)||"9999", sb=(b.production&&b.production.dateSortie)||"9999"; return sa.localeCompare(sb); });
  // À faire maintenant
  const nowS=fl(new Date()), todo=[];
  cmds.forEach(c=>((c.production&&c.production.etapes)||[]).forEach(e=>{ if(e.statut==="en_cours"||(e.statut==="todo"&&e.dateDebut&&e.dateDebut<=nowS)) todo.push({c,e}); }));
  const strip=todo.length?'<div class="pl-now" style="margin-bottom:10px"><b>🔔 À faire maintenant</b><br>'+todo.slice(0,8).map(x=>'<span style="color:var(--tx)">#'+esc(x.c.id)+' '+esc(x.c.client)+'</span> — '+esc(x.e.nom)+' <span>('+esc(x.e.statut==="en_cours"?"en cours":"à démarrer")+')</span>').join("<br>")+(todo.length>8?'<br><span>… et '+(todo.length-8)+' autre(s)</span>':'')+'</div>':'';
  box.innerHTML=bar+strip+(cmds.length?cmds.map(plCard).join(""):'<div style="color:var(--tx3);padding:20px;text-align:center">Aucune commande active. Créez une commande : son plan de production détaillé se construit automatiquement.</div>');
}
const _renderPlanning = window.renderPlanning;
window.renderPlanning = function(){
  _renderPlanning();
  const old=$("planning-opt-banner"); if(old) old.innerHTML="";
  try{ plRenderCmd(); }catch(e){ console.error(e); }
};
if(typeof RENDERS!=="undefined") RENDERS.planning = window.renderPlanning;   // la navigation et refreshAll() utilisent cette table

/* ═══════════ 4. RÉPERTOIRE DE CONTACTS ═══════════ */
const RP_DEST = {
  clients:     {ic:"👤",nom:"Clients",aide:"Vos clients (fiche client avec statut et relance)"},
  fournisseurs:{ic:"🚚",nom:"Fournisseurs",aide:"Vendeurs de tissus, fournitures, impression…"},
  matieres:    {ic:"🧵",nom:"Matières premières",aide:"Fournisseurs de matière (tissu, fil…) — créés dans Fournisseurs, rattachables aux prix des matières"},
  renfort:     {ic:"🛠",nom:"Renfort",aide:"Personnes en renfort (couture, finition…)"},
  atelier:     {ic:"🏭",nom:"Atelier partenaire",aide:"Ateliers qui produisent pour vous"}
};
const RP_DOMAINES = ["Tissu","Fourniture","Accessoire","Impression","Emballage","Transport","Autre"];
let rpSel = new Set(), rpLimit = 200;
function rpList(){ if(!DB.repertoire) DB.repertoire=[]; return DB.repertoire; }

function qpDecode(s){
  const bytes=[]; const enc=new TextEncoder();
  for(let i=0;i<s.length;i++){
    if(s[i]==="=" && /^[0-9A-Fa-f]{2}$/.test(s.substr(i+1,2))){ bytes.push(parseInt(s.substr(i+1,2),16)); i+=2; }
    else enc.encode(s[i]).forEach(b=>bytes.push(b));
  }
  try{ return new TextDecoder("utf-8").decode(new Uint8Array(bytes)); }catch(e){ return s; }
}
function parseVCF(txt){
  let lines=txt.replace(/\r\n?/g,"\n").split("\n"), out=[], cur=null;
  const un=[]; // dépliage des lignes (RFC) + quoted-printable
  for(let i=0;i<lines.length;i++){
    let l=lines[i];
    if(/^[ \t]/.test(l) && un.length){ un[un.length-1]+=l.slice(1); continue; }
    if(/QUOTED-PRINTABLE/i.test(l)){ while(/=$/.test(l) && i+1<lines.length){ l=l.slice(0,-1)+lines[++i]; } }
    un.push(l);
  }
  un.forEach(l=>{
    const U=l.toUpperCase();
    if(U==="BEGIN:VCARD"){ cur={nom:"",tels:[],email:"",org:"",adresse:"",notes:""}; return; }
    if(U==="END:VCARD"){ if(cur){ out.push(cur); } cur=null; return; }
    if(!cur) return;
    const i=l.indexOf(":"); if(i<0) return;
    const key=l.slice(0,i), params=key.toUpperCase();
    const name=params.split(";")[0].replace(/^.*\./,"");
    let val=l.slice(i+1);
    if(/QUOTED-PRINTABLE/.test(params)) val=qpDecode(val);
    const un_=s=>s.replace(/\\n/gi,"\n").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\");
    if(name==="FN") cur.nom=un_(val).trim();
    else if(name==="N" && !cur.nomN){ const p=val.split(";"); cur.nomN=((p[1]||"")+" "+(p[0]||"")).replace(/\s+/g," ").trim(); }
    else if(name==="TEL"){ const t=val.trim(); if(t && !cur.tels.includes(t)) cur.tels.push(t); }
    else if(name==="EMAIL" && !cur.email) cur.email=val.trim();
    else if(name==="ORG") cur.org=un_(val).split(";").filter(Boolean).join(" ").trim();
    else if(name==="ADR") cur.adresse=un_(val).split(";").map(s=>s.trim()).filter(Boolean).join(", ");
    else if(name==="NOTE") cur.notes=un_(val).trim();
  });
  return out.map(c=>({nom:c.nom||c.nomN||c.org||"",tel:c.tels.slice(0,3).join(" / "),email:c.email,org:c.org,adresse:c.adresse,notes:c.notes}));
}
function parseCSVMatrix(txt){
  txt=txt.replace(/^﻿/,"");
  const first=txt.split(/\r?\n/,1)[0]||"";
  const cnt=ch=>(first.match(new RegExp(ch==="\t"?"\\t":"\\"+ch,"g"))||[]).length;
  const delim = cnt(";")>cnt(",") && cnt(";")>=cnt("\t") ? ";" : (cnt("\t")>cnt(",") ? "\t" : ",");
  const rows=[]; let row=[], f="", q=false;
  for(let i=0;i<txt.length;i++){
    const ch=txt[i];
    if(q){ if(ch==='"'){ if(txt[i+1]==='"'){ f+='"'; i++; } else q=false; } else f+=ch; }
    else if(ch==='"') q=true;
    else if(ch===delim){ row.push(f); f=""; }
    else if(ch==="\n"||ch==="\r"){ if(ch==="\r"&&txt[i+1]==="\n") i++; row.push(f); f=""; if(row.some(x=>x!=="")) rows.push(row); row=[]; }
    else f+=ch;
  }
  row.push(f); if(row.some(x=>x!=="")) rows.push(row);
  return rows;
}
function matrixToContacts(m){
  if(m.length<2) return [];
  const H=m[0].map(h=>String(h||"").trim());
  const find=re=>H.map((h,i)=>re.test(h)?i:-1).filter(i=>i>=0);
  const notType=i=>!/(type|label|étiquette|etiquette|phonetic)/i.test(H[i]);
  const iGiven=find(/^(given name|first name|prénom|prenom)$/i)[0], iFam=find(/^(family name|last name|surname|nom de famille|nom)$/i)[0];
  const iFull=find(/^(name|display name|nom complet|full name|file as|nom d.affichage)$/i)[0];
  const iTel=find(/(phone|tel|tél|mobile|portable|gsm)/i).filter(notType);
  const iMail=find(/(e-?mail|courriel)/i).filter(notType);
  const iOrg=find(/^(organi[sz]ation( 1)? ?-? ?name|company|société|societe|entreprise|organisation)$/i)[0];
  const iAdr=find(/formatted/i)[0]!==undefined ? [find(/formatted/i)[0]] : find(/(address|adresse|street|rue|city|ville)/i).filter(i=>notType(i) && !/(e-?mail|courriel)/i.test(H[i]));
  const iNote=find(/^(notes?|remarques?)$/i)[0];
  const get=(r,i)=>i===undefined?"":String(r[i]==null?"":r[i]).trim();
  const out=[];
  for(let k=1;k<m.length;k++){
    const r=m[k];
    let nom = (iGiven!==undefined) ? (get(r,iGiven)+" "+(iFam!==undefined&&iFam!==iFull?get(r,iFam):"")).trim() : "";
    if(!nom) nom = get(r,iFull) || (iFam!==undefined?get(r,iFam):"");
    const tels=[]; iTel.forEach(i=>get(r,i).split(":::").forEach(t=>{ t=t.trim(); if(t&&!tels.includes(t)) tels.push(t); }));
    out.push({nom, tel:tels.slice(0,3).join(" / "), email:iMail.map(i=>get(r,i)).find(Boolean)||"", org:get(r,iOrg), adresse:iAdr.map(i=>get(r,i)).filter(Boolean).join(", "), notes:get(r,iNote)});
  }
  return out;
}
async function rpReadFile(f){
  const buf=await f.arrayBuffer(); const name=f.name.toLowerCase();
  if(/\.xlsx?$/.test(name)){
    if(typeof XLSX==="undefined") throw new Error("Lecteur Excel indisponible");
    const wb=XLSX.read(buf,{type:"array"}); const ws=wb.Sheets[wb.SheetNames[0]];
    return matrixToContacts(XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:""}));
  }
  let txt=new TextDecoder("utf-8").decode(buf);
  if(txt.includes("�")) txt=new TextDecoder("windows-1252").decode(buf);
  if(/BEGIN:VCARD/i.test(txt)) return parseVCF(txt);
  return matrixToContacts(parseCSVMatrix(txt));
}
window.rpImport = async function(ev){
  const files=[...ev.target.files]; if(!files.length) return;
  let added=0, dup=0, bad=0; const list=rpList();
  const keys=new Set(list.map(c=>phoneKey(c.tel)||("n:"+(c.nom||"").toLowerCase())));
  for(const f of files){
    try{
      const cs=await rpReadFile(f);
      cs.forEach((c,i)=>{
        if(!c.nom && !c.tel){ bad++; return; }
        const k=phoneKey(c.tel)||("n:"+(c.nom||"").toLowerCase());
        if(keys.has(k)){ dup++; return; } keys.add(k);
        list.push(Object.assign({id:uid("rp")+"_"+(added++)+"_"+Math.random().toString(36).slice(2,5)}, c, {nom:c.nom||c.tel}));
      });
    }catch(e){ alert("Impossible de lire « "+f.name+" » : "+(e.message||e)); }
  }
  ev.target.value="";
  save(); renderRepertoire();
  let extra="";
  if(DB.rpAuto!==false){ const r=rpAutoClasser(); if(r.total) extra=" · ⚡ "+r.total+" classé(s) automatiquement ("+r.txt+")"; }
  toast(added+" contact(s) importé(s)"+(dup?" · "+dup+" doublon(s) ignoré(s)":"")+(bad?" · "+bad+" ligne(s) vide(s)":"")+extra,8000);
};
function rpFiltered(){
  const q=($("rp-search")?.value||"").toLowerCase().trim();
  const l=rpList();
  return q ? l.filter(c=>((c.nom||"")+" "+(c.org||"")+" "+(c.tel||"")+" "+(c.email||"")+" "+(c.adresse||"")).toLowerCase().includes(q)) : l;
}
function buildRepertoirePage(){
  if($("page-repertoire")) return;
  const p=document.createElement("div"); p.className="page"; p.id="page-repertoire";
  p.innerHTML=
    '<div class="sh"><span class="sh-title">📇 Répertoire de contacts</span>'+
      '<label class="btn-sm gold" style="margin-left:10px;cursor:pointer">↑ Importer un fichier<input type="file" id="rp-file" accept=".vcf,.csv,.txt,.xlsx,.xls" multiple style="display:none" onchange="rpImport(event)"></label></div>'+
    '<div class="rp-help"><b>Comment faire :</b> 1) Importez votre répertoire (fichier <b>.vcf</b> ou <b>.csv</b>/<b>.xlsx</b>). '+
      '2) Supprimez les contacts inutiles (cochez puis « Supprimer »). 3) <b>Glissez</b> chaque contact dans la bonne rubrique, ou utilisez les petits boutons 🚚 🧵 🛠 🏭 (marche aussi au doigt sur iPhone).<br>'+
      '<span style="color:var(--tx3)">Obtenir le fichier — iPhone : sur <b>icloud.com › Contacts</b>, sélectionnez tout (⌘A / Ctrl+A) › ⚙ › <i>Exporter vCard</i>. Google Contacts : <i>Exporter</i> › vCard ou CSV. Les contacts rangés quittent le répertoire.</span></div>'+
    '<div class="rp-grid">'+
      '<div><div class="opt-bar"><input type="text" class="inp" id="rp-search" placeholder="Rechercher un contact…" style="width:200px;padding:5px 9px;font-size:12px" oninput="rpSearchChange()">'+
        '<button class="btn-sm" onclick="rpAll(true)">☑ Tout</button><button class="btn-sm" onclick="rpAll(false)">☐ Aucun</button>'+
        '<button class="btn-sm" onclick="rpSelSansTel()" title="Sélectionne les contacts sans numéro">☑ Sans numéro</button>'+
        '<button class="btn-sm danger" id="rp-del" onclick="rpSupprimer()" disabled>🗑 Supprimer</button>'+
        '<span id="rp-count" style="font-family:var(--mono);font-size:10px;color:var(--tx3);margin-left:auto"></span></div>'+
        '<div class="rp-list" id="rp-list"></div></div>'+
      '<div class="rp-zones"><div class="rp-zone" style="border-style:solid;border-color:var(--gd)">'+
        '<h4>⚡ Classement automatique</h4><p style="font-family:var(--font);margin-bottom:6px">Un contact dont le <b>nom</b> (ou l\'entreprise) contient un de ces mots passe dans la rubrique. Séparez les mots par des virgules.</p>'+
        Object.keys(RP_DEST).map(k=>'<div style="display:flex;gap:6px;align-items:center;margin-bottom:4px"><span style="width:130px;font-size:11px;color:var(--tx2)">'+RP_DEST[k].ic+" "+RP_DEST[k].nom+'</span><input type="text" class="inp" id="rp-rg-'+k+'" style="flex:1;padding:4px 8px;font-size:11px" placeholder="(aucun mot)" onchange="rpRegleSave(\''+k+'\',this.value)"></div>').join("")+
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><button class="btn-sm gold" onclick="rpAutoBouton()">⚡ Classer maintenant</button>'+
        '<label style="font-size:11px;color:var(--tx2);cursor:pointer"><input type="checkbox" id="rp-auto" onchange="rpAutoToggle(this.checked)"> Classer automatiquement à chaque import</label></div></div>'+
      '<div class="rp-zone" style="border-style:solid">'+
        '<h4>Ranger la sélection dans…</h4>'+
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><select class="inp" id="rp-dest" style="flex:1;min-width:150px;padding:5px 8px;font-size:12px">'+Object.keys(RP_DEST).map(k=>'<option value="'+k+'">'+RP_DEST[k].ic+" "+RP_DEST[k].nom+"</option>").join("")+'</select>'+
        '<select class="inp" id="rp-portee" style="padding:5px 8px;font-size:12px"><option value="sel">la sélection</option><option value="all">tous les contacts affichés</option></select>'+
        '<button class="btn-sm gold" onclick="rpRangerBouton()">Ranger</button></div>'+
        '<div style="margin-top:6px"><span style="font-size:10px;color:var(--tx3)">Domaine (fournisseurs / matières) :</span> <select class="inp" id="rp-domaine" style="padding:3px 6px;font-size:11px;width:auto"><option value="">Auto</option>'+RP_DOMAINES.map(d=>"<option>"+d+"</option>").join("")+"</select></div></div>"+
      Object.keys(RP_DEST).map(k=>'<div class="rp-zone" data-dest="'+k+'"><h4>'+RP_DEST[k].ic+" "+RP_DEST[k].nom+'</h4><p id="rp-n-'+k+'"></p><p style="margin-top:3px;font-family:var(--font)">'+RP_DEST[k].aide+"</p></div>").join("")+
    "</div></div>";
  $("page-params").parentNode.appendChild(p);
  const list=$("rp-list");
  list.addEventListener("change",e=>{ const cb=e.target.closest(".rp-cb"); if(!cb) return; cb.checked?rpSel.add(cb.dataset.id):rpSel.delete(cb.dataset.id); cb.closest(".rp-row").classList.toggle("sel",cb.checked); rpUpd(); });
  list.addEventListener("click",e=>{
    const b=e.target.closest("[data-to]"); if(b){ rpRanger([b.dataset.id],b.dataset.to); return; }
    const d=e.target.closest("[data-del]"); if(d){ rpSel.delete(d.dataset.del); DB.repertoire=rpList().filter(c=>c.id!==d.dataset.del); save(); return; }
    const more=e.target.closest("#rp-more"); if(more){ rpLimit+=300; renderRepertoire(); }
  });
  list.addEventListener("dragstart",e=>{
    const r=e.target.closest(".rp-row"); if(!r) return; const id=r.dataset.id;
    const ids = rpSel.has(id) ? [...rpSel] : [id];
    e.dataTransfer.setData("text/plain",JSON.stringify(ids)); e.dataTransfer.effectAllowed="move";
  });
  document.querySelectorAll("#page-repertoire .rp-zone[data-dest]").forEach(z=>{
    z.addEventListener("dragover",e=>{ e.preventDefault(); z.classList.add("over"); });
    z.addEventListener("dragleave",()=>z.classList.remove("over"));
    z.addEventListener("drop",e=>{ e.preventDefault(); z.classList.remove("over"); try{ rpRanger(JSON.parse(e.dataTransfer.getData("text/plain")),z.dataset.dest); }catch(x){} });
  });
}
function rpUpd(){ const d=$("rp-del"); if(d){ d.disabled=!rpSel.size; d.textContent="🗑 Supprimer"+(rpSel.size?" ("+rpSel.size+")":""); } }
window.rpAll = function(v){ rpFiltered().forEach(c=>v?rpSel.add(c.id):rpSel.delete(c.id)); renderRepertoire(); };
window.rpSelSansTel = function(){ rpFiltered().forEach(c=>{ if(!digits(c.tel)) rpSel.add(c.id); }); renderRepertoire(); };
window.rpSupprimer = function(){
  if(!rpSel.size) return;
  if(!confirm("Supprimer "+rpSel.size+" contact(s) du répertoire ? (Cela ne touche pas vos clients, fournisseurs, etc.)")) return;
  DB.repertoire=rpList().filter(c=>!rpSel.has(c.id)); rpSel.clear(); save();
};
window.rpRangerBouton = function(){
  const dest=$("rp-dest").value;
  const ids = $("rp-portee").value==="all" ? rpFiltered().map(c=>c.id) : [...rpSel];
  if(!ids.length){ alert("Sélectionnez d'abord des contacts (cases à cocher)."); return; }
  if(ids.length>1 && !confirm("Ranger "+ids.length+" contact(s) dans « "+RP_DEST[dest].nom+" » ?")) return;
  rpRanger(ids,dest);
};
function rpRanger(ids,dest,quiet){
  if(!RP_DEST[dest] || !ids || !ids.length) return {ok:0,dup:0};
  const src=rpList().filter(c=>ids.includes(c.id)); if(!src.length) return {ok:0,dup:0};
  const dom=($("rp-domaine")||{}).value||"";
  let cible, mk;
  if(dest==="clients"){
    cible=DB.clients=DB.clients||[];
    mk=c=>({id:uid("cli")+"_"+Math.random().toString(36).slice(2,6),nom:c.nom,telephone:c.tel||"",notes:[c.org,c.email,c.notes].filter(Boolean).join(" · "),createdAt:today()});
  } else if(dest==="fournisseurs"||dest==="matieres"){
    cible=DB.fournisseurs=DB.fournisseurs||[];
    mk=c=>({id:uid("frs")+"_"+Math.random().toString(36).slice(2,6),nom:c.org||c.nom,domaine:dom||(dest==="matieres"?"Tissu":"Autre"),contact:c.org?c.nom:"",telephone:c.tel||"",adresse:c.adresse||"",notes:[c.notes,c.email].filter(Boolean).join(" · "),origine:"repertoire"});
  } else {
    const cfg=MO_CFG[dest]; cible=moList(dest);
    mk=c=>({id:uid("mo")+"_"+Math.random().toString(36).slice(2,6),nom:c.org||c.nom,specialite:"",contact:c.org?c.nom:"",telephone:c.tel||"",email:c.email||"",adresse:c.adresse||"",description:"",notes:c.notes||"",prestations:[]});
  }
  const exist=new Set(cible.map(x=>phoneKey(x.telephone)||("n:"+(x.nom||"").toLowerCase())));
  let ok=0, dup=0; const moved=new Set();
  src.forEach(c=>{
    const it=mk(c), k=phoneKey(it.telephone)||("n:"+(it.nom||"").toLowerCase());
    if(exist.has(k)){ dup++; moved.add(c.id); return; }   // déjà présent dans la rubrique : on retire du répertoire
    exist.add(k); cible.push(it); ok++; moved.add(c.id);
  });
  DB.repertoire=rpList().filter(c=>!moved.has(c.id)); moved.forEach(id=>rpSel.delete(id));
  save();
  if(!quiet) toast(ok+" contact(s) rangé(s) dans « "+RP_DEST[dest].nom+" »"+(dup?" · "+dup+" déjà présent(s)":""),4500);
  return {ok,dup};
}
/* — Classement automatique par mots-clés (dans le nom ou l'entreprise du contact) — */
const RP_ORDRE = ["renfort","atelier","fournisseurs","matieres","clients"];
const RP_REGLES_DEF = {renfort:["renfort"],atelier:["atelier"],fournisseurs:["fournisseur"],matieres:[],clients:["client"]};
const nz = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
function rpRegles(){ return Object.assign({}, RP_REGLES_DEF, DB.rpRegles||{}); }
function rpPlan(){
  const R=rpRegles(), g={};
  rpList().forEach(c=>{
    const h=nz((c.nom||"")+" "+(c.org||""));
    for(const d of RP_ORDRE){ if((R[d]||[]).some(k=>nz(k).trim() && h.includes(nz(k).trim()))){ (g[d]=g[d]||[]).push(c.id); break; } }
  });
  return g;
}
function rpPlanTxt(g){ return Object.keys(g).map(d=>g[d].length+" → "+RP_DEST[d].nom).join(", "); }
function rpAutoClasser(quiet){
  const g=rpPlan(); let total=0;
  Object.keys(g).forEach(d=>{ const r=rpRanger(g[d],d,true); total+=r.ok+r.dup; });
  return {total,txt:rpPlanTxt(g)};
}
window.rpAutoBouton = function(){
  const g=rpPlan(), n=Object.values(g).reduce((s,a)=>s+a.length,0);
  if(!n){ alert("Aucun contact ne correspond aux mots-clés actuels.\n(Un mot-clé est cherché dans le nom ou l'entreprise du contact.)"); return; }
  if(!confirm("Classer automatiquement "+n+" contact(s) ?\n\n"+rpPlanTxt(g)+"\n\nLes autres restent dans le répertoire.")) return;
  const r=rpAutoClasser(); toast("⚡ "+r.total+" contact(s) classé(s) : "+r.txt,6000);
};
window.rpRegleSave = function(d,v){
  DB.rpRegles=DB.rpRegles||{}; DB.rpRegles[d]=v.split(",").map(s=>s.trim()).filter(Boolean); save();
};
window.rpAutoToggle = function(v){ DB.rpAuto=!!v; save(); };
window.rpRanger = rpRanger;
window.renderRepertoire = function(){
  buildRepertoirePage();
  const all=rpList(), f=rpFiltered(), shown=f.slice(0,rpLimit);
  [...rpSel].forEach(id=>{ if(!all.some(c=>c.id===id)) rpSel.delete(id); });
  $("rp-list").innerHTML = shown.length ? shown.map(c=>
    '<div class="rp-row'+(rpSel.has(c.id)?" sel":"")+'" draggable="true" data-id="'+c.id+'">'+
      '<input type="checkbox" class="rp-cb" data-id="'+c.id+'"'+(rpSel.has(c.id)?" checked":"")+'>'+
      '<div class="rp-main"><b>'+esc(c.nom||"—")+'</b><small>'+esc([c.org&&c.org!==c.nom?c.org:"",c.tel,c.email].filter(Boolean).join(" · ")||"(aucune coordonnée)")+'</small></div>'+
      '<div class="rp-btns">'+Object.keys(RP_DEST).map(k=>'<button class="so-ib" title="Ranger dans '+RP_DEST[k].nom+'" data-id="'+c.id+'" data-to="'+k+'">'+RP_DEST[k].ic+"</button>").join("")+
      '<button class="so-ib" title="Supprimer ce contact" data-del="'+c.id+'" style="color:var(--rd2)">×</button></div></div>').join("")+
    (f.length>shown.length?'<div style="padding:10px;text-align:center"><button class="btn-sm" id="rp-more">Afficher la suite ('+(f.length-shown.length)+' restants)</button></div>':"")
    : '<div class="empty" style="padding:24px">'+(all.length?"Aucun contact ne correspond à la recherche":"Répertoire vide — importez un fichier de contacts (.vcf, .csv, .xlsx)")+"</div>";
  $("rp-count").textContent=f.length+(f.length!==all.length?" / "+all.length:"")+" contact(s)";
  const R=rpRegles(); Object.keys(RP_DEST).forEach(k=>{ const i=$("rp-rg-"+k); if(i && document.activeElement!==i) i.value=(R[k]||[]).join(", "); });
  const ca=$("rp-auto"); if(ca) ca.checked=DB.rpAuto!==false;
  const cnt={clients:(DB.clients||[]).length,fournisseurs:(DB.fournisseurs||[]).length,matieres:(DB.matieresPremieres||[]).length,renfort:(DB.renforts||[]).length,atelier:(DB.ateliersPartenaires||[]).length};
  Object.keys(RP_DEST).forEach(k=>{ const e=$("rp-n-"+k); if(e) e.textContent = k==="matieres" ? cnt.matieres+" matière(s) · fournisseurs : "+cnt.fournisseurs : cnt[k]+" enregistré(s)"; });
  rpUpd();
};
window.rpSearchChange = function(){ rpLimit=200; renderRepertoire(); };
(function(){
  const sec=document.querySelector('.sb-btn[onclick*="\'matieres\'"]'); if(!sec) return;
  const b=document.createElement("button"); b.className="sb-btn"; b.setAttribute("onclick","nav('repertoire',this)");
  b.innerHTML='<span class="ic">📇</span>Répertoire contacts'; sec.parentNode.appendChild(b);
  PAGE_TITLES.repertoire="Répertoire de contacts";
  RENDERS.repertoire=window.renderRepertoire;
  buildRepertoirePage();
})();

/* ═══════════ 5. VUE D'ENSEMBLE ═══════════ */
const _acc = {};
function monthsBack(n){ const out=[], d=new Date(); d.setDate(1); for(let i=n-1;i>=0;i--){ const x=new Date(d.getFullYear(),d.getMonth()-i,1); out.push({k:x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0"),l:MOIS[x.getMonth()].slice(0,4)+"."}); } return out; }
window.renderAccueilKpis = function(){
  const cmdsF=(DB.commandes||[]).filter(c=>c.statut!=="cancelled" && _filtreAccueilMatch(c.date||c.createdAt||""));
  const {nette:_caisse, acomptes:_ac, prelevementsSorties:_prel}=getCaisse();
  const capital=DB.capital||0;
  const rel=buildReleve(null);
  const solde=rel.length?rel[rel.length-1].solde:_caisse;
  // La carte Caisse montre toujours le solde réel ; avec un filtre, une carte à part donne les mouvements de la période
  const flux=_accueilPeriode ? rel.filter(m=>m.typeTx!=="enveloppe" && m.typeTx!=="capital" && _filtreAccueilMatch(m.date||"")).reduce((s,m)=>s+m.credit-m.debit,0) : 0;
  const alerte=solde<0?"rouge":(capital>0&&solde<capital*0.1?"orange":"vert");
  const reste=(DB.commandes||[]).filter(c=>c.statut!=="cancelled").reduce((s,c)=>s+Math.max(0,(c.montant||0)-(c.acompte||0)),0);
  const caLivre=cmdsF.filter(c=>c.statut==="delivered"||c.statut==="soldee").reduce((s,c)=>s+(c.montant||0),0);
  const charges=(DB.charges||[]).filter(c=>_filtreAccueilMatch(c.date||"")).reduce((s,c)=>s+(c.montant||0),0);
  const mn=getMargeNette(_accueilPeriode?_filtreAccueilMatch:null);
  const mnCls=mn.margeNette>0?"gr":mn.margeNette===0?"cy":"rd";
  const vd=(DB.ventesDirectes||[]).filter(v=>_filtreAccueilMatch(v.date||""));
  const el=$("kpi-overview");
  if(el) el.innerHTML=
    kpiCard("gr","Commandes",cmdsF.length,_accueilPeriode?"période sélectionnée":"non annulées","commandes")+
    kpiCard({rouge:"rd",orange:"am",vert:"gr"}[alerte],"💰 Caisse nette",fmt(solde),alerte==="rouge"?"⚠ DÉFICIT":alerte==="orange"?"⚠ Seuil bas":"solde réel du relevé","caisse")+
    (_prel>0?kpiCard("rd","💸 Caisse disponible",fmt(solde),"après "+fmt(_prel)+" de prélèvements","caisse"):"")+
    (_accueilPeriode?kpiCard(flux>=0?"gr":"rd","📈 Flux de la période",(flux>=0?"+":"−")+fmt(Math.abs(flux)),"entrées − sorties de caisse","caisse"):"")+
    kpiCard("rd","À encaisser",fmt(reste),"toutes périodes","commandes")+
    kpiCard("am","CA livré",fmt(caLivre),_accueilPeriode?"période":"livraisons","commandes")+
    kpiCard(mnCls,"🎯 Marge nette",fmt(mn.margeNette),mn.nbSoldees+" cmd · "+mn.nbVentes+" ventes · "+(_accueilPeriode?"période":"tout"),"benefices")+
    (capital>0?kpiCard("cy","Capital "+BN(),fmt(capital),"base de l'atelier","params"):"")+
    kpiCard("vi","Charges",fmt(charges),_accueilPeriode?"période":"toutes","charges")+
    kpiCard("gd","Ventes directes",fmt(vd.reduce((s,v)=>s+(v.total||0),0)),vd.length+" vente(s)","ventes");
};
function quickTiles(){
  const cm=DB.commandes||[], act=cm.filter(c=>!CLOS.includes(c.statut)), nouv=cm.filter(c=>c.statut==="new").length;
  const ca=cAll(), relA=ca.filter(r=>r.rl.niveau==="alerte").length, relT=ca.filter(r=>r.rl.niveau==="temoin").length;
  initStock();
  const st=DB.stock.items.map(i=>getStockStatus(i,getQtyActuelle(i.id)));
  const crit=st.filter(s=>s==="critique"||s==="rupture").length, faib=st.filter(s=>s==="faible").length;
  const retard=act.reduce((s,c)=>s+((c.production&&c.production.etapes)||[]).filter(e=>e.statut!=="done"&&e.dateFin&&e.dateFin.slice(0,10)<today()).length,0);
  const sp=sansPlan().length;
  const rel=buildReleve(null), solde=rel.length?rel[rel.length-1].solde:0;
  const congesAtt=(DB.employes||[]).reduce((s,e)=>s+(e.conges||[]).filter(c=>c.statut==="attente").length,0);
  const vdm=(DB.ventesDirectes||[]).filter(v=>(v.date||"").startsWith(monthKey()));
  const T=(page,t,n,s,w)=>({page,t,n,s,w});
  return [
    T("commandes","Commandes",act.length,nouv?nouv+" à confirmer":"en cours",nouv?"o":""),
    T("planning","Planning",retard||sp?(retard+sp):act.length,retard?retard+" étape(s) en retard":sp?sp+" sans planning":"production à jour",retard?"r":sp?"o":""),
    T("clients","Clients",(DB.clients||[]).length,relA||relT?(relA+relT)+" à relancer":"à jour",relA?"r":relT?"o":""),
    T("caisse","Caisse",fmt(solde),"solde du relevé",solde<0?"r":""),
    T("ventes","Ventes directes",fmt(vdm.reduce((s,v)=>s+(v.total||0),0)),vdm.length+" ce mois",""),
    T("stock","Stock",DB.stock.items.length,crit?crit+" en alerte":faib?faib+" faible(s)":"niveaux OK",crit?"r":faib?"o":""),
    T("budget","Budget","📋","récap à payer",""),
    T("factures","Factures","🧾",((DB.facturesHistorique||[]).length)+" générée(s)",""),
    T("fournisseurs","Fournisseurs",(DB.fournisseurs||[]).length,(DB.matieresPremieres||[]).length+" matière(s)",""),
    T("renfort","Renfort",(DB.renforts||[]).length,"personne(s)",""),
    T("atelier","Ateliers partenaires",(DB.ateliersPartenaires||[]).length,"partenaire(s)",""),
    T("repertoire","Répertoire",(DB.repertoire||[]).length,"contact(s) à trier",""),
    T("conges","Congés",congesAtt,"en attente",congesAtt?"o":""),
    T("benefices","Marge nette","◐","analyse des marges",""),
    T("kpi","KPIs","▲","graphiques détaillés","")
  ];
}
function mkChart(id,cfg,hasData,page,emptyMsg){
  const cv=$(id); if(!cv) return;
  const card=cv.closest(".acc-ch"), body=cv.parentNode, empty=card.querySelector(".acc-ch-e");
  if(_acc[id]){ _acc[id].destroy(); delete _acc[id]; }
  if(!hasData || typeof Chart==="undefined"){ body.style.display="none"; empty.style.display="flex"; empty.textContent=emptyMsg||"Pas encore de données"; return; }
  body.style.display="block"; empty.style.display="none";
  cfg.options=Object.assign({responsive:true,maintainAspectRatio:false,onHover:(e,els)=>{ e.native.target.style.cursor=els.length?"pointer":"default"; }},cfg.options||{});
  cfg.options.onClick=(e,els)=>{ if(els.length) (page.fn?page.fn(els[0].index):goto(page)); };
  _acc[id]=new Chart(cv,cfg);
}
const TXT="#9a9690", GRID="rgba(154,150,144,.15)";
const moneyAxis=v=>v>=1e6?(v/1e6).toFixed(1)+"M":v>=1e3?Math.round(v/1e3)+"K":v;
function renderAccueilExtras(){
  const q=$("acc-quick");
  if(q) q.innerHTML=quickTiles().map(t=>'<div class="acc-q" onclick="goto_(\''+t.page+'\')">'+(t.w?'<i class="w '+(t.w==="o"?"o":"")+'"></i>':"")+'<div class="t">'+t.t+'</div><div class="n">'+t.n+'</div><div class="s">'+t.s+"</div></div>").join("");
  const box=$("acc-charts"); if(!box) return;
  if(!$("acc-c1")){
    const card=(id,t,sub)=>'<div class="acc-ch"><div class="acc-ch-t" onclick="goto_(\''+sub+'\')">'+t+'<span>voir ›</span></div><div class="acc-ch-b"><canvas id="'+id+'"></canvas></div><div class="acc-ch-e"></div></div>';
    box.innerHTML=card("acc-c1","CA — 6 derniers mois","kpi")+card("acc-c2","Commandes par statut","commandes")+card("acc-c3","Encaissé vs charges","caisse")+
      card("acc-c4","Clients par statut","clients")+card("acc-c5","État du stock","stock")+card("acc-c6","Ventes directes par canal","ventes");
  }
  if(!pageActive("accueil") || typeof Chart==="undefined") return;
  const M=monthsBack(6), idx={}; M.forEach((m,i)=>idx[m.k]=i);
  const cmd=M.map(()=>0), vte=M.map(()=>0), enc=M.map(()=>0), chg=M.map(()=>0);
  (DB.commandes||[]).forEach(c=>{ if(c.statut==="cancelled") return; const i=idx[(c.date||c.createdAt||"").slice(0,7)]; if(i!==undefined){ cmd[i]+=c.montant||0; enc[i]+=c.acompte||0; } });
  (DB.ventesDirectes||[]).forEach(v=>{ const i=idx[(v.date||"").slice(0,7)]; if(i!==undefined){ vte[i]+=v.total||0; enc[i]+=v.total||0; } });
  (DB.charges||[]).forEach(c=>{ const i=idx[(c.date||"").slice(0,7)]; if(i!==undefined) chg[i]+=c.montant||0; });
  const scale=(extra)=>({x:{stacked:!!(extra&&extra.stacked),ticks:{color:TXT,font:{size:10}},grid:{display:false}},y:{stacked:!!(extra&&extra.stacked),ticks:{color:TXT,font:{size:10},callback:moneyAxis},grid:{color:GRID}}});
  const leg={labels:{color:TXT,font:{size:10},boxWidth:10,padding:8}};
  const money={callbacks:{label:c=>"  "+(c.dataset.label?c.dataset.label+" : ":"")+fmt(c.raw)}};
  mkChart("acc-c1",{type:"bar",data:{labels:M.map(m=>m.l),datasets:[{label:"Commandes",data:cmd,backgroundColor:"rgba(200,169,110,.75)",borderRadius:4},{label:"Ventes directes",data:vte,backgroundColor:"rgba(165,160,255,.75)",borderRadius:4}]},options:{scales:scale({stacked:true}),plugins:{legend:leg,tooltip:money}}},cmd.concat(vte).some(v=>v>0),{fn:i=>goto("kpi")});
  const cnt={}; (DB.commandes||[]).forEach(c=>{ cnt[c.statut]=(cnt[c.statut]||0)+1; });
  const keys=Object.keys(CMD_STATUS).filter(k=>cnt[k]);
  const sCol={new:"#388bfd",confirmed:"#39d0d8",production:"#e3b341",ready:"#56d364",shipped:"#a5a0ff",delivered:"#C8A96E",soldee:"#2ea043",cancelled:"#6e7681"};
  mkChart("acc-c2",{type:"doughnut",data:{labels:keys.map(k=>CMD_STATUS[k].label+" ("+cnt[k]+")"),datasets:[{data:keys.map(k=>cnt[k]),backgroundColor:keys.map(k=>sCol[k]||"#888"),borderWidth:0}]},options:{cutout:"58%",plugins:{legend:Object.assign({position:"right"},leg)}}},keys.length>0,{fn:()=>goto("commandes")},"Aucune commande");
  mkChart("acc-c3",{type:"bar",data:{labels:M.map(m=>m.l),datasets:[{label:"Encaissé",data:enc,backgroundColor:"rgba(86,211,100,.75)",borderRadius:4},{label:"Charges",data:chg,backgroundColor:"rgba(248,81,73,.75)",borderRadius:4}]},options:{scales:scale(),plugins:{legend:leg,tooltip:money}}},enc.concat(chg).some(v=>v>0),{fn:()=>goto("caisse")});
  const ca=cAll(), cc={nouveau:0,potentiel:0,transformer:0,fidele:0}; ca.forEach(r=>cc[r.st]++);
  const ck=Object.keys(CS).filter(k=>cc[k]);
  mkChart("acc-c4",{type:"doughnut",data:{labels:ck.map(k=>CS[k].short+" ("+cc[k]+")"),datasets:[{data:ck.map(k=>cc[k]),backgroundColor:ck.map(k=>CS[k].col),borderWidth:0}]},options:{cutout:"58%",plugins:{legend:Object.assign({position:"right"},leg)}}},ck.length>0,{fn:i=>{ cFilter=ck[i]; goto("clients"); }},"Aucun client");
  initStock();
  const sc={ok:0,faible:0,critique:0,rupture:0}; DB.stock.items.forEach(i=>sc[getStockStatus(i,getQtyActuelle(i.id))]++);
  const sk=Object.keys(sc).filter(k=>sc[k]), sl={ok:"En stock",faible:"Faible",critique:"Critique",rupture:"Rupture"}, sco={ok:"#56d364",faible:"#e3b341",critique:"#f85149",rupture:"#da3633"};
  mkChart("acc-c5",{type:"doughnut",data:{labels:sk.map(k=>sl[k]+" ("+sc[k]+")"),datasets:[{data:sk.map(k=>sc[k]),backgroundColor:sk.map(k=>sco[k]),borderWidth:0}]},options:{cutout:"58%",plugins:{legend:Object.assign({position:"right"},leg)}}},sk.length>0,{fn:()=>goto("stock")},"Aucun produit en stock");
  const cv={}; (DB.ventesDirectes||[]).forEach(v=>{ cv[v.canal||"Autre"]=(cv[v.canal||"Autre"]||0)+(v.total||0); });
  const vk=Object.keys(cv).sort((a,b)=>cv[b]-cv[a]);
  mkChart("acc-c6",{type:"bar",data:{labels:vk.map(k=>(CANAL_ICONS[k]||"")+" "+k),datasets:[{label:"CA",data:vk.map(k=>cv[k]),backgroundColor:"rgba(200,169,110,.8)",borderRadius:4}]},options:{indexAxis:"y",scales:{x:{ticks:{color:TXT,font:{size:10},callback:moneyAxis},grid:{color:GRID}},y:{ticks:{color:TXT,font:{size:10}},grid:{display:false}}},plugins:{legend:{display:false},tooltip:money}}},vk.length>0,{fn:()=>goto("ventes")},"Aucune vente directe");
}
window.goto_ = goto;
const _renderAccueil = window.renderAccueil;
window.renderAccueil = function(){
  _renderAccueil();
  // alertes supplémentaires (cliquables)
  const box=$("alerts-container");
  if(box){
    const add=[];
    const ca=cAll(), rA=ca.filter(r=>r.rl.niveau==="alerte"), rT=ca.filter(r=>r.rl.niveau==="temoin");
    if(rA.length) add.push({t:"danger",ic:"🔴",p:"clients",title:rA.length+" client(s) à relancer",txt:rA.slice(0,4).map(r=>esc(r.c.nom)).join(", ")+(rA.length>4?"…":"")});
    if(rT.length) add.push({t:"warn",ic:"🟡",p:"clients",title:rT.length+" client(s) à surveiller",txt:rT.slice(0,4).map(r=>esc(r.c.nom)).join(", ")+(rT.length>4?"…":"")});
    initStock();
    const crit=DB.stock.items.filter(i=>{ const s=getStockStatus(i,getQtyActuelle(i.id)); return s==="critique"||s==="rupture"; });
    if(crit.length) add.push({t:"danger",ic:"▣",p:"stock",title:crit.length+" produit(s) en stock critique",txt:crit.slice(0,4).map(i=>esc(stkLabel(i))).join(", ")});
    const sp=sansPlan(); if(sp.length) add.push({t:"warn",ic:"📅",p:"planning",title:sp.length+" commande(s) sans planning de production",txt:"Cliquez pour générer le planning par défaut"});
    if(add.length){
      const ph=box.querySelector(".alert.gold"); if(ph) ph.remove();
      box.insertAdjacentHTML("beforeend",add.map(a=>'<div class="alert '+a.t+' clickable" onclick="goto_(\''+a.p+'\')"><span style="font-size:14px;flex-shrink:0;margin-top:1px">'+a.ic+"</span><div><strong>"+a.title+"</strong>"+a.txt+"</div></div>").join(""));
    }
  }
  renderAccueilExtras();
};

/* ═══════════ Renfort / Atelier partenaire : présentation en tableau (comme Fournisseurs) ═══════════ */
window.moEdit = function(id){ const k=(DB.renforts||[]).some(x=>x.id===id)?"renfort":"atelier"; openModalMO(k,id); };
BK.rx = /(?:editCommande|moEdit|openModal(?:Charge|Client|Fournisseur|Matiere|Vente))\('([^']+)'/;
const MO_KEYS = {renfort:"renforts", atelier:"ateliersPartenaires"};
Object.keys(MO_KEYS).forEach(kind=>{
  const page=$("page-"+kind), grid=$("mo-list-"+kind); if(!page||!grid) return;
  const oldFoot=$("mo-count-"+kind); if(oldFoot && oldFoot.parentNode.classList.contains("table-footer")) oldFoot.parentNode.remove();
  const card=document.createElement("div"); card.className="table-card";
  card.innerHTML='<div class="table-wrap"><table><thead><tr><th>Nom</th><th>Spécialité</th><th>Contact</th><th>Téléphone</th><th>Email</th><th>Adresse</th><th>Prestations &amp; tarifs</th><th>Notes</th><th></th></tr></thead><tbody id="mo-table-'+kind+'"></tbody></table></div><div class="table-footer"><span id="mo-count-'+kind+'">0</span></div>';
  grid.replaceWith(card);
  const jb=page.querySelector('.sh button[onclick^="exportMOJSON"]');
  if(jb){
    const mk=(lbl,fn)=>{ const b=document.createElement("button"); b.className="btn-sm"; b.style.cssText="margin-left:4px;padding:3px 8px;font-size:10px"; b.textContent=lbl; b.setAttribute("onclick",fn); return b; };
    jb.parentNode.insertBefore(mk("↓ CSV","exportTableCSV('mo-table-"+kind+"','"+MO_CFG[kind].export+"')"),jb);
    jb.parentNode.insertBefore(mk("↓ Excel","exportTableXLSX('mo-table-"+kind+"','"+MO_CFG[kind].export+"')"),jb);
  }
  // sélection multiple + suppression groupée (comme les autres tableaux)
  const n="mo-table-"+kind; BK.cfg[n]={key:MO_KEYS[kind],label:MO_CFG[kind].pluriel};
  BK.bar(n); BK.sync(n); new MutationObserver(()=>BK.sync(n)).observe($(n),{childList:true});
});
window.renderMO = function(kind){
  const cfg=MO_CFG[kind]; if(!cfg) return;
  const list=moList(kind);
  const q=nz(($("mo-search-"+kind)?.value||"").trim());
  const f=(!q?list.slice():list.filter(x=>smartMatch([x.nom,x.specialite,x.contact,x.telephone,x.email,x.adresse,x.description,x.notes,...(x.prestations||[]).map(p=>p.nom)].join(" "),q)))
    .sort((a,b)=>String(a.nom||"").localeCompare(String(b.nom||""),"fr",{sensitivity:"base",numeric:true}));
  const tb=$("mo-table-"+kind);
  if(tb) tb.innerHTML=f.length?f.map(x=>{
    const pr=x.prestations||[];
    const prTxt=pr.length?pr.slice(0,2).map(p=>esc(p.nom)+" "+moPrixTxt(p.prix)+(p.unite?"/"+esc(p.unite):"")).join(" · ")+(pr.length>2?" +"+(pr.length-2):""):"—";
    return '<tr>'+
      '<td style="font-weight:600;color:var(--tx)">'+esc(x.nom||"—")+'</td>'+
      '<td>'+(x.specialite?'<span class="pb pb-mid" style="font-size:10px">'+esc(x.specialite)+"</span>":"—")+'</td>'+
      '<td style="font-size:11px;color:var(--tx2)">'+esc(x.contact||"—")+'</td>'+
      '<td style="font-family:var(--mono);color:var(--tx2);white-space:nowrap">'+esc(x.telephone||"—")+'</td>'+
      '<td style="font-size:11px;color:var(--tx3)">'+esc(x.email||"—")+'</td>'+
      '<td style="font-size:11px;color:var(--tx3);max-width:150px">'+esc(x.adresse||"—")+'</td>'+
      '<td style="font-size:11px;color:var(--tx2);max-width:200px">'+prTxt+'</td>'+
      '<td style="font-size:11px;color:var(--tx3);max-width:150px">'+esc(x.notes||"")+'</td>'+
      '<td style="white-space:nowrap"><button class="btn-sm" onclick="moEdit(\''+esc(x.id)+'\')" style="padding:3px 8px;font-size:10px">✎</button>'+
      '<button class="btn-sm danger" onclick="deleteMO(\''+kind+'\',\''+esc(x.id)+'\')" style="padding:3px 8px;font-size:10px;margin-left:4px">×</button></td></tr>';
  }).join(""):'<tr><td colspan="9" class="empty">'+(q?"Aucun résultat pour cette recherche":cfg.vide)+"</td></tr>";
  const c=$("mo-count-"+kind); if(c) c.textContent=f.length+(q?" / "+list.length:"")+" "+cfg.pluriel;
};

/* Bouton « Importer des contacts » dans chaque section concernée */
["clients","fournisseurs","matieres","renfort","atelier"].forEach(p=>{
  const sh=document.querySelector("#page-"+p+" .sh"); if(!sh) return;
  const l=document.createElement("label"); l.className="btn-sm gold"; l.style.cssText="margin-left:4px;padding:3px 8px;font-size:10px;cursor:pointer";
  l.title="Importer un fichier de contacts (Google CSV, vCard, Excel) puis les trier";
  l.innerHTML='📇 Importer des contacts<input type="file" accept=".vcf,.csv,.txt,.xlsx,.xls" multiple style="display:none">';
  l.querySelector("input").addEventListener("change",async e=>{
    await rpImport(e);
    goto("repertoire"); const d=$("rp-dest"); if(d) d.value=p;
  });
  sh.appendChild(l);
});

/* ═══════════ Branchements ═══════════ */
RENDERS.accueil = window.renderAccueil;
RENDERS.clients = window.renderClients;
RENDERS.stock = window.renderStock;
RENDERS.planning = window.renderPlanning;
RENDERS.ventes = window.renderVentesDirectesPage;
/* ═══════════ 6. SIMULATION RAPIDE (devis) ═══════════ */
// <<SIM-CORE
// Prestations d'impression vendues seules (sans vêtement). Tarifs de base repris des calculateurs de « Prix & Marges », modifiables.
const SIM_PRESTA = {
  __dtf: {nom:"Impression DTF (prestation seule)", type:"dtf",  pb:25000, sb:6000,  unite:"cm² de film"},
  __seri:{nom:"Sérigraphie (prestation seule)",     type:"seri", pb:7000,  sb:623.7, unite:"cm²"},
  __brod:{nom:"Broderie (prestation seule)",        type:"brod", pb:3000,  sb:100,   unite:"cm²"},
  __flex:{nom:"Flex (prestation seule)",            type:"flex", pb:7000,  sb:623.7, unite:"cm²"}
};
function simUnite(article){
  const a=String(article||"").toLowerCase();
  if(typeof MATIERES_PREDEFINIES!=="undefined" && MATIERES_PREDEFINIES[article] && MATIERES_PREDEFINIES[article].cat==="tissu") return "m";
  if(/tissu|jersey|coton|wax|denim|molleton|polaire|satin|lin/.test(a)) return "m";
  const mp=(DB.matieresPremieres||[]).find(m=>m.nom && (String(m.nom).toLowerCase()===a));
  if(mp && mp.unite) return mp.unite;
  if(/impression|dtf|s[ée]rigraph|broderie|flex/.test(a)) return "impression(s)";
  return "unité(s)";
}
function simEstTissu(article){
  const a=String(article||"").toLowerCase();
  return (typeof MATIERES_PREDEFINIES!=="undefined" && MATIERES_PREDEFINIES[article] && MATIERES_PREDEFINIES[article].cat==="tissu")
    || (/tissu|jersey|coton|wax|denim|molleton|polaire|satin/.test(a) && !/thermocollant|entoilage|fil\b/.test(a));
}
// Calcule la simulation. in : {prod|presta, qty, remise, prixU, arrondi, coef, w,h,couleurs,pb,sb,mo, chutes}
function simCalcul(inp){
  const qty=Math.max(1,Math.round(parseFloat(inp.qty)||1)), remise=Math.min(100,Math.max(0,parseFloat(inp.remise)||0)), chutes=Math.max(0,parseFloat(inp.chutes)||0);
  let lignes=[], coutU=0, prixBaseU=0, nom="", extra=[], envPct=null, estPresta=false;
  if(inp.presta){
    estPresta=true; const P=SIM_PRESTA[inp.presta]; nom=P.nom;
    const w=Math.max(0,parseFloat(inp.w)||0), h=Math.max(0,parseFloat(inp.h)||0), col=Math.max(1,parseFloat(inp.couleurs)||1);
    const pb=parseFloat(inp.pb)||P.pb, sb=parseFloat(inp.sb)||P.sb, surf=w*h;
    let cout = P.type==="brod" ? (surf/100)*col*pb : (sb>0 ? surf*(pb/sb) : 0);
    cout=Math.round(cout);
    lignes.push({article:P.nom.replace(" (prestation seule)",""), pu:cout, qty:1});
    const mo=Math.max(0,parseFloat(inp.mo)||0); if(mo>0) lignes.push({article:"Pressage / main-d'œuvre", pu:mo, qty:1});
    coutU=lignes.reduce((s,l)=>s+l.pu*l.qty,0);
    prixBaseU=coutU*(parseFloat(inp.coef)||1.25);
    const tot=surf*qty;
    if(P.type==="dtf") extra.push("Film DTF à prévoir : "+Math.round(tot)+" cm² de motif, soit environ "+(Math.round(tot/60*10)/10)+" cm de rouleau (largeur 60 cm) ≈ "+(Math.round(tot/60/100*100)/100)+" m, hors chutes.");
    else extra.push("Surface totale à traiter : "+Math.round(tot)+" cm² ("+qty+" × "+Math.round(surf*10)/10+" cm²)"+(P.type==="brod"?", "+col+" couleur(s)":"")+".");
  } else {
    const p=inp.prod; nom=p.nom||"Produit"; envPct=p.enveloppesPct||null;
    const r=calcProduit(p); coutU=r.cout; prixBaseU=r.prixVente;
    if((p.matieres||[]).length) lignes=p.matieres.map(m=>({article:m.article||"Matière", pu:m.pu||0, qty:m.qty||1}));
    else{ // anciens produits sans liste de matières
      if(r.tissu) lignes.push({article:"Tissu et fournitures", pu:r.tissu, qty:1});
      if(r.impression) lignes.push({article:"Impression", pu:r.impression, qty:1});
      if(r.moe) lignes.push({article:"Main-d'œuvre", pu:r.moe, qty:1});
      if(r.divers) lignes.push({article:"Livraison / divers", pu:r.divers, qty:1});
    }
  }
  let prixU=parseFloat(inp.prixU)>0 ? parseFloat(inp.prixU) : prixBaseU;
  prixU=prixU*(1-remise/100);
  const ar=parseFloat(inp.arrondi)||0; if(ar>0) prixU=Math.ceil(prixU/ar)*ar; else prixU=Math.round(prixU);
  const achats=lignes.map(l=>{ const q=(l.qty||1)*qty; return {article:l.article, pu:l.pu, qtyU:l.qty||1, qty:q, unite:simUnite(l.article), total:Math.round((l.pu||0)*q), tissu:simEstTissu(l.article)}; });
  const tissuQty=achats.filter(a=>a.tissu).reduce((s,a)=>s+a.qty,0);
  const coutTotal=Math.round(coutU*qty), prixTotal=Math.round(prixU*qty), benef=prixTotal-coutTotal;
  // mise de côté enveloppes (même règle que Prix & Marges : % de la marge brute)
  let env=0, envDet=[];
  if(benef>0 && !estPresta){ (DB.enveloppes||[]).filter(e=>e.typeEnv!=="moe_auto").forEach(e=>{ const pct=(envPct&&envPct[e.id]!==undefined)?envPct[e.id]:(e.pct||0); const c=Math.round(benef*pct/100); if(c>0){ env+=c; envDet.push(e.nom+" : "+c); } }); }
  else if(benef>0){ (DB.enveloppes||[]).filter(e=>e.typeEnv!=="moe_auto").forEach(e=>{ const c=Math.round(benef*(e.pct||0)/100); if(c>0){ env+=c; envDet.push(e.nom+" : "+c); } }); }
  return {nom, qty, remise, prixU, prixBaseU, coutU, prixTotal, coutTotal, benef, taux:prixTotal>0?Math.round(benef/prixTotal*100):0, achats,
    totalAchats:achats.reduce((s,a)=>s+a.total,0), tissuQty:Math.round(tissuQty*100)/100, tissuAvecChutes:Math.round(tissuQty*(1+chutes/100)*100)/100, chutes,
    env, envDet, net:benef-env, extra, estPresta};
}
// SIM-CORE>>
function simCfg(){ if(!DB.simulCfg) DB.simulCfg={}; return DB.simulCfg; }
function simProduits(){ return (DB.prix||[]).slice().sort((a,b)=>String(a.nom||"").localeCompare(String(b.nom||""),"fr")); }
function simOptions(q){
  const prods=simProduits().filter(p=>!q||smartMatch(p.nom||"",q));
  const pr=Object.keys(SIM_PRESTA).filter(k=>!q||smartMatch(SIM_PRESTA[k].nom,q)||smartMatch("impression prestation",q));
  let h="";
  if(prods.length) h+='<optgroup label="Produits (Prix &amp; Marges)">'+prods.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nom||"Sans nom")+'</option>').join("")+'</optgroup>';
  if(pr.length) h+='<optgroup label="Prestations d\'impression seule">'+pr.map(k=>'<option value="'+k+'">'+esc(SIM_PRESTA[k].nom)+'</option>').join("")+'</optgroup>';
  return h||'<option value="">Aucun résultat</option>';
}
let _simLast=null;
function simLire(){
  const v=id=>($(id)||{}).value, sel=v("sim-prod"), cfg=simCfg();
  const base={qty:v("sim-qty"), remise:v("sim-remise"), prixU:v("sim-prixu"), arrondi:v("sim-arrondi"), chutes:v("sim-chutes")};
  if(SIM_PRESTA[sel]){
    const k=sel.slice(2), c=cfg[k]||{};
    return Object.assign(base,{presta:sel, w:v("sim-w"), h:v("sim-h"), couleurs:v("sim-col"), pb:v("sim-pb"), sb:c.sb||SIM_PRESTA[sel].sb, mo:v("sim-mo"), coef:v("sim-coef")});
  }
  const prod=(DB.prix||[]).find(p=>p.id===sel); if(!prod) return null;
  return Object.assign(base,{prod});
}
window.simProdChange = function(){
  const sel=($("sim-prod")||{}).value, pres=!!SIM_PRESTA[sel], cfg=simCfg();
  const bp=$("sim-presta"); if(bp) bp.style.display=pres?"":"none";
  if(pres){
    const k=sel.slice(2), P=SIM_PRESTA[sel], c=cfg[k]||{};
    $("sim-pb").value=c.pb||P.pb; $("sim-pb-lbl").textContent=P.type==="dtf"?"Prix du rouleau 60 × 100 cm (Ar)":P.type==="brod"?"Prix / 100 cm² / couleur (Ar)":"Prix de référence (Ar)";
    $("sim-col-w").style.display=P.type==="brod"?"":"none";
    $("sim-w").value=c.w||(P.type==="dtf"?20:P.type==="brod"?10:21); $("sim-h").value=c.h||(P.type==="dtf"?25:P.type==="brod"?10:29.7);
    $("sim-coef").value=c.coef||1.25; $("sim-mo").value=c.mo||0;
    $("sim-prixu").value="";
  } else $("sim-prixu").value="";
  simRun();
};
window.simSearch = function(){ const s=$("sim-prod"), cur=s.value; s.innerHTML=simOptions($("sim-q").value.trim()); if([...s.options].some(o=>o.value===cur)) s.value=cur; simProdChange(); };
window.simRun = function(){
  const inp=simLire(), out=$("sim-out"); if(!out) return;
  if(!inp){ out.innerHTML='<div class="alert warn">Choisissez un produit.</div>'; _simLast=null; return; }
  if(inp.presta){ const k=inp.presta.slice(2), cfg=simCfg(); cfg[k]=Object.assign(cfg[k]||{},{pb:parseFloat(inp.pb)||SIM_PRESTA[inp.presta].pb, w:parseFloat(inp.w)||0, h:parseFloat(inp.h)||0, coef:parseFloat(inp.coef)||1.25, mo:parseFloat(inp.mo)||0}); }
  const r=simCalcul(inp); _simLast=r;
  const f=n=>fmt(n).replace(/[  ]/g," ");
  let h='<div class="sim-grid">'+
    '<div class="sim-box sim-main"><div class="k">💬 Prix à donner au client</div><div class="v">'+f(r.prixTotal)+'</div><div class="s">'+r.qty+' × '+f(r.prixU)+(r.remise?' (remise '+r.remise+' %)':'')+'</div></div>'+
    '<div class="sim-box"><div class="k">💰 Coût de revient (ce qu\'il vous faut)</div><div class="v">'+f(r.coutTotal)+'</div><div class="s">'+f(r.coutU)+' par pièce</div></div>'+
    '<div class="sim-box"><div class="k">📈 Bénéfice brut</div><div class="v" style="color:'+(r.benef>=0?'var(--gr3)':'var(--rd2)')+'">'+f(r.benef)+'</div><div class="s">'+r.taux+' % du prix'+(r.env?' · après enveloppes ≈ '+f(r.net):'')+'</div></div>'+
  '</div>';
  if(r.prixU<r.coutU) h+='<div class="alert warn" style="margin-top:8px">⚠ Le prix est inférieur au coût de revient : vous perdriez '+f(r.coutTotal-r.prixTotal)+'.</div>';
  if(r.tissuQty>0) h+='<div class="sim-tissu">🧵 <b>Tissu nécessaire : '+r.tissuQty+' m</b>'+(r.chutes?' <span>(avec '+r.chutes+' % de chutes : <b>'+r.tissuAvecChutes+' m</b>)</span>':'')+'</div>';
  r.extra.forEach(t=>{ h+='<div class="sim-tissu">🖨 '+esc(t)+'</div>'; });
  h+='<div class="etude-h">À acheter / préparer pour '+r.qty+' pièce(s)</div><div class="table-wrap"><table><thead><tr><th>Article</th><th style="text-align:right">Quantité totale</th><th style="text-align:right">Prix unitaire</th><th style="text-align:right">Coût</th></tr></thead><tbody>'+
    r.achats.map(a=>'<tr><td>'+esc(a.article)+'</td><td style="text-align:right;font-family:var(--mono)">'+(Math.round(a.qty*100)/100)+' '+esc(a.unite)+'<br><small style="color:var(--tx3)">('+(Math.round(a.qtyU*100)/100)+' par pièce)</small></td><td style="text-align:right;font-family:var(--mono)">'+f(a.pu)+'</td><td style="text-align:right;font-family:var(--mono)">'+f(a.total)+'</td></tr>').join("")+
    '<tr style="font-weight:700"><td colspan="3">Total des achats</td><td style="text-align:right;font-family:var(--mono)">'+f(r.totalAchats)+'</td></tr></tbody></table></div>';
  if(r.envDet.length) h+='<div class="mvg-note" style="margin-top:6px">Mises de côté enveloppes estimées : '+esc(r.envDet.join(" · "))+' (total '+f(r.env)+').</div>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn-sm gold" onclick="simCopier()">📋 Copier le devis pour le client</button><button class="btn-sm" onclick="simCopierAchats()">🛒 Copier la liste d\'achats</button><button class="btn-sm" onclick="simPartagerAchats()">📤 Envoyer vers Keep / Notes…</button></div>';
  out.innerHTML=h;
};
function simCopierTxt(t){
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>toast("Copié ✓"),()=>toast("Copie impossible"));
  else { const a=document.createElement("textarea"); a.value=t; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); toast("Copié ✓"); }
}
window.simCopier = function(){
  const r=_simLast; if(!r) return; const f=n=>fmt(n).replace(/[  ]/g," ");
  simCopierTxt("Devis "+BN()+"\n"+r.qty+" × "+r.nom+"\nPrix unitaire : "+f(r.prixU)+(r.remise?" (remise de "+r.remise+" % incluse)":"")+"\nTotal : "+f(r.prixTotal)+"\n\nMerci de votre confiance 🙏");
};
function simTexteAchats(r){
  const f=n=>fmt(n).replace(/[  ]/g," ");
  return "À acheter pour "+r.qty+" × "+r.nom+" :\n"+r.achats.map(a=>"- "+a.article+" : "+(Math.round(a.qty*100)/100)+" "+a.unite+" ("+f(a.total)+")").join("\n")+(r.tissuQty?"\nTissu nécessaire : "+r.tissuQty+" m"+(r.chutes?" (≈ "+r.tissuAvecChutes+" m avec chutes)":""):"")+"\nTotal achats : "+f(r.totalAchats);
}
window.simCopierAchats = function(){
  const r=_simLast; if(!r) return;
  simCopierTxt(simTexteAchats(r));
};
window.simPartagerAchats = function(){
  const r=_simLast; if(!r) return;
  const t=simTexteAchats(r);
  if(navigator.share){ navigator.share({title:"À acheter — "+r.nom, text:t}).catch(()=>{}); }
  else { simCopierTxt(t); toast("Partage indisponible ici : liste copiée, collez-la dans Keep / Notes"); }
};
function simCss(){
  if($("sim-css")) return; const s=document.createElement("style"); s.id="sim-css";
  s.textContent=".sim-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}.sim-form label{font-family:var(--mono);font-size:10px;color:var(--tx3);display:block;margin-bottom:3px;text-transform:uppercase;letter-spacing:.05em}.sim-qty{font-size:22px!important;font-weight:700;text-align:center}.sim-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:12px}.sim-box{background:var(--s2);border:1px solid var(--br);border-radius:var(--r8);padding:12px 14px}.sim-box .k{font-size:11px;color:var(--tx3)}.sim-box .v{font-family:var(--mono);font-size:22px;font-weight:700;margin:4px 0}.sim-box .s{font-size:11px;color:var(--tx2)}.sim-main{border-color:var(--gd)}.sim-main .v{color:var(--gd2)}.sim-tissu{background:var(--s3);border-radius:var(--r8);padding:8px 12px;margin-top:8px;font-size:13px}.sim-tissu span{color:var(--tx2);font-size:11px}";
  document.head.appendChild(s);
}
function buildSimulationPage(){
  if($("page-simulation")) return; simCss();
  const p=document.createElement("div"); p.className="page"; p.id="page-simulation";
  p.innerHTML=
    '<div class="sh"><span class="sh-title">🧮 Simulation rapide — prix, coût et achats</span></div>'+
    '<div class="mvg-note" style="margin-bottom:10px">Tapez la quantité, choisissez le produit : le prix à donner, le coût de revient et les quantités à acheter s\'affichent tout de suite (d\'après « Prix &amp; Marges »). Rien n\'est enregistré dans vos commandes.</div>'+
    '<div class="card"><div class="sim-form">'+
      '<div><label>Quantité</label><input class="inp sim-qty" id="sim-qty" type="number" min="1" value="1" oninput="simRun()"></div>'+
      '<div style="grid-column:span 2"><label>Produit ou prestation</label><input class="inp" id="sim-q" placeholder="🔎 Taper pour filtrer (ex : oversize, hoodie, DTF…)" oninput="simSearch()" style="margin-bottom:5px"><select class="inp" id="sim-prod" onchange="simProdChange()"></select></div>'+
      '<div><label>Remise (%)</label><input class="inp" id="sim-remise" type="number" min="0" max="100" value="0" oninput="simRun()"></div>'+
      '<div><label>Prix unitaire imposé (Ar)</label><input class="inp" id="sim-prixu" type="number" min="0" placeholder="auto" oninput="simRun()"></div>'+
      '<div><label>Arrondir le prix à</label><select class="inp" id="sim-arrondi" onchange="simRun()"><option value="0">Aucun</option><option value="100">100 Ar</option><option value="500">500 Ar</option><option value="1000">1 000 Ar</option></select></div>'+
      '<div><label>Chutes de tissu (%)</label><input class="inp" id="sim-chutes" type="number" min="0" max="50" value="5" oninput="simRun()"></div>'+
    '</div>'+
    '<div id="sim-presta" style="display:none;margin-top:12px;padding-top:10px;border-top:1px solid var(--br)"><div class="sim-form">'+
      '<div><label>Largeur du motif (cm)</label><input class="inp" id="sim-w" type="number" min="0" step="0.1" oninput="simRun()"></div>'+
      '<div><label>Longueur du motif (cm)</label><input class="inp" id="sim-h" type="number" min="0" step="0.1" oninput="simRun()"></div>'+
      '<div id="sim-col-w"><label>Nombre de couleurs</label><input class="inp" id="sim-col" type="number" min="1" value="1" oninput="simRun()"></div>'+
      '<div><label id="sim-pb-lbl">Tarif de base (Ar)</label><input class="inp" id="sim-pb" type="number" min="0" oninput="simRun()"></div>'+
      '<div><label>Pressage / main-d\'œuvre par pièce (Ar)</label><input class="inp" id="sim-mo" type="number" min="0" value="0" oninput="simRun()"></div>'+
      '<div><label>Coefficient de marge</label><input class="inp" id="sim-coef" type="number" min="1" step="0.05" value="1.25" oninput="simRun()"></div>'+
    '</div><div class="mvg-note" style="margin-top:6px">Prestation sans vêtement : le tarif de base est votre coût d\'impression (comme dans les calculateurs de Prix &amp; Marges) ; le prix client = coût × coefficient de marge. Les valeurs sont mémorisées.</div></div></div>'+
    '<div id="sim-out" style="margin-top:6px"></div>';
  const host=$("page-planning")?$("page-planning").parentNode:document.querySelector(".main")||document.body;
  host.appendChild(p);
}
window.renderSimulation = function(){
  const s=$("sim-prod"); if(!s) return;
  const cur=s.value; s.innerHTML=simOptions($("sim-q").value.trim());
  if(cur && [...s.options].some(o=>o.value===cur)) s.value=cur;
  simProdChange();
};
(function(){
  const sec=document.querySelector('.sb-btn[onclick*="\'prix\'"]'); if(!sec) return;
  const b=document.createElement("button"); b.className="sb-btn"; b.setAttribute("onclick","nav('simulation',this)");
  b.innerHTML='<span class="ic">🧮</span>Simulation rapide'; sec.parentNode.insertBefore(b,sec.nextSibling);
  PAGE_TITLES.simulation="Simulation rapide";
  RENDERS.simulation=window.renderSimulation;
  buildSimulationPage();
})();

/* ═══════════ 7. COMMANDES : argent à prévoir avant la production ═══════════ */
// Commandes dont les matières ne sont pas encore achetées : « Nouvelle », « Confirmée »,
// et « En production » tant que l'étape « Recherche du tissu… » du planning n'est pas terminée.
function besoinCommandes(){
  const L=(DB.commandes||[]).filter(c=>{
    if(c.statut==="new"||c.statut==="confirmed") return true;
    if(c.statut==="production"){ const a=((c.production||{}).etapes||[]).find(e=>e.cle==="achat"); return !!a && a.statut!=="done"; }
    return false;
  });
  const agr={}; let total=0, inconnus=0, matieres=0, dejaPaye=0;
  const cle=s=>String(s||"").trim().toLowerCase();
  const lignes=L.map(c=>{
    const brut=Math.round(c.coutTotal||0); if(!brut) inconnus++;
    const reste={}; let paye=0;   // ce qui est déjà payé pour cette commande (Budget ou Traçabilité)
    (c.budgetPaiements||[]).forEach(p=>{ paye+=p.montant||0; reste[cle(p.article)]=(reste[cle(p.article)]||0)+(p.montant||0); });
    paye=Math.round(paye);
    const cout=Math.max(0,brut-paye); total+=cout; dejaPaye+=paye;
    (c.lignes||[]).forEach(l=>{
      const prod=l.prixId?(DB.prix||[]).find(p=>p.id===l.prixId):null; if(!prod) return;
      let r; try{ r=simCalcul({prod:prod, qty:l.qty||1}); }catch(e){ return; }
      r.achats.forEach(a=>{
        if(!a.total && !a.qty) return;
        let q=a.qty, t=a.total; const d=Math.min(reste[cle(a.article)]||0, t);
        if(d>0){ reste[cle(a.article)]-=d; q=q*(t-d)/t; t=t-d; if(t<=0) return; }
        const k=a.article+"|"+a.unite; const o=agr[k]||(agr[k]={article:a.article,unite:a.unite,qty:0,total:0}); o.qty+=q; o.total+=t; matieres+=t;
      });
    });
    return {c, cout, brut, paye};
  });
  return {lignes, total, inconnus, matieres, dejaPaye, achats:Object.keys(agr).map(k=>agr[k]).sort((a,b)=>b.total-a.total)};
}
function besoinTexte(b){
  const f=n=>fmt(n).replace(/[  ]/g," ");
  let t="À financer avant production — "+b.lignes.length+" commande(s)\n";
  b.lignes.forEach(o=>{ t+="- #"+o.c.id+" "+(o.c.client||"Client")+" : "+(o.brut?f(o.cout):"coût inconnu")+(o.paye?" (déjà payé "+f(o.paye)+")":"")+"\n"; });
  t+="Total : "+f(b.total);
  if(b.achats.length) t+="\n\nÀ acheter :\n"+b.achats.map(a=>"- "+a.article+" : "+(Math.round(a.qty*100)/100)+" "+a.unite+" ("+f(a.total)+")").join("\n")+"\nTotal achats : "+f(b.matieres);
  return t;
}
window.cmdBesoinKpi=function(){
  const b=besoinCommandes();
  return '<div class="kpi rd" style="cursor:default"><div class="kpi-label">💸 À financer avant production</div><div class="kpi-val rd">'+fmt(b.total)+'</div><div class="kpi-sub">'+b.lignes.length+' commande(s)'+(b.inconnus?' · ⚠ '+b.inconnus+' sans coût':'')+'</div></div>';
};
window.cmdBesoinRender=function(){
  const el=$("cmd-besoin"); if(!el) return;
  const b=besoinCommandes(), f=n=>fmt(n).replace(/[  ]/g," ");
  if(!b.lignes.length){ el.innerHTML=""; return; }
  const open=el.querySelector("details")&&el.querySelector("details").open;
  el.innerHTML='<details'+(open?' open':'')+' class="card" style="margin:8px 0;padding:8px 12px"><summary style="cursor:pointer;font-size:12px;font-weight:600">💸 Détail : argent à prévoir avant la production — '+f(b.total)+'</summary>'+
    '<div class="mvg-note" style="margin:6px 0">Commandes dont les matières ne sont pas encore achetées (Nouvelle, Confirmée, ou En production tant que « Recherche du tissu » n\'est pas terminée). Coût de revient (matières + main-d\'œuvre externe − remises), moins ce qui est déjà payé.</div>'+
    '<div class="table-wrap"><table><thead><tr><th>Commande</th><th>Client</th><th>Statut</th><th style="text-align:right">Déjà payé</th><th style="text-align:right">Reste à financer</th></tr></thead><tbody>'+
    b.lignes.map(o=>'<tr><td>#'+esc(o.c.id)+'</td><td>'+esc(o.c.client||"")+'</td><td>'+esc((CMD_STATUS[o.c.statut]||{}).label||o.c.statut)+'</td><td style="text-align:right;font-family:var(--mono)">'+(o.paye?f(o.paye):"—")+'</td><td style="text-align:right;font-family:var(--mono)">'+(o.brut?f(o.cout):'<span style="color:var(--am2)">⚠ coût inconnu</span>')+'</td></tr>').join("")+
    '<tr style="font-weight:700"><td colspan="3">Total</td><td style="text-align:right;font-family:var(--mono)">'+f(b.dejaPaye)+'</td><td style="text-align:right;font-family:var(--mono)">'+f(b.total)+'</td></tr></tbody></table></div>'+
    (b.achats.length?'<div style="margin-top:8px;font-size:12px;font-weight:600">À acheter (cumulé)</div><div class="table-wrap"><table><tbody>'+b.achats.map(a=>'<tr><td>'+esc(a.article)+'</td><td style="text-align:right">'+(Math.round(a.qty*100)/100)+' '+esc(a.unite)+'</td><td style="text-align:right;font-family:var(--mono)">'+f(a.total)+'</td></tr>').join("")+'<tr style="font-weight:700"><td colspan="2">Total achats</td><td style="text-align:right;font-family:var(--mono)">'+f(b.matieres)+'</td></tr></tbody></table></div>':'')+
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn-sm" onclick="cmdBesoinCopier()">📋 Copier</button><button class="btn-sm" onclick="cmdBesoinPartager()">📤 Envoyer vers Keep / Notes…</button></div></details>';
};
window.cmdBesoinCopier=function(){ simCopierTxt(besoinTexte(besoinCommandes())); };
window.cmdBesoinPartager=function(){
  const t=besoinTexte(besoinCommandes());
  if(navigator.share) navigator.share({title:"À financer avant production", text:t}).catch(()=>{});
  else { simCopierTxt(t); toast("Partage indisponible ici : liste copiée, collez-la dans Keep / Notes"); }
};
/* ═══════════ 8. OBJECTIFS CA (jour / semaine / mois) + alertes ═══════════ */
// <<OBJ-CORE
// Objectif de CA = (charges fixes + charges variables habituelles + bénéfice visé) ÷ taux de marge moyen.
// CA compté à l'ENCAISSEMENT (acomptes, soldes, ventes directes − remboursements). Jours travaillés : lundi–samedi (réglable).
const OBJ_DEF = {benefPct:10, joursOff:"", sixJours:true, margeManuelle:0, varManuel:0, alertes:true};
function oYmd(d){ const p=n=>String(n).padStart(2,"0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()); }
function oTravaille(d,cfg){ const w=d.getDay(); if(w===0) return false; if(w===6 && cfg.sixJours===false) return false; return !String(cfg.joursOff||"").split(/[\s,;]+/).includes(oYmd(d)); }
function oJours(a,b,cfg){ let n=0; for(let d=new Date(a); d<=b; d.setDate(d.getDate()+1)) if(oTravaille(d,cfg)) n++; return n; }
function objCalc(inp){
  const cfg=Object.assign({},OBJ_DEF,inp.cfg||{}), now=new Date(inp.now), Y=now.getFullYear(), M=now.getMonth();
  const debM=new Date(Y,M,1), finM=new Date(Y,M+1,0), today=new Date(Y,M,now.getDate());
  const wd=(today.getDay()+6)%7, lun=new Date(today); lun.setDate(today.getDate()-wd); const dim=new Date(lun); dim.setDate(lun.getDate()+6);
  // charges fixes : objectifs mensuels des enveloppes (sinon moyenne des charges « fixe »)
  const envs=(inp.enveloppes||[]).filter(e=>e.typeEnv!=="moe_auto" && (e.objectif||0)>0);
  const moy=(pred)=>{ const par={}; (inp.charges||[]).forEach(c=>{ if(!pred(c)) return; const d=String(c.date||"").slice(0,7), cur=oYmd(debM).slice(0,7); if(!d||d>=cur) return; par[d]=(par[d]||0)+(c.montant||0); });
    const ks=Object.keys(par).sort().slice(-3); return ks.length? ks.reduce((s,k)=>s+par[k],0)/ks.length : 0; };
  let fixes=envs.reduce((s,e)=>s+e.objectif,0), fixesSrc="enveloppes";
  if(!fixes){ fixes=moy(c=>c.type==="fixe"); fixesSrc="charges fixes des 3 derniers mois"; }
  const varMoy=moy(c=>c.type!=="fixe"), vars=cfg.varManuel>0?cfg.varManuel:varMoy;
  const couvrir=fixes+vars, benef=couvrir*(cfg.benefPct||0)/100, besoin=couvrir+benef;
  // taux de marge moyen réel (commandes avec coût connu)
  let ca=0, cout=0; (inp.commandes||[]).forEach(c=>{ if(c.statut==="cancelled"||!(c.coutTotal>0)||!(c.montant>0)) return; ca+=c.montant; cout+=c.coutTotal; });
  let taux=cfg.margeManuelle>0?cfg.margeManuelle/100:(ca>0?(ca-cout)/ca:0), tauxSrc=cfg.margeManuelle>0?"réglage":"commandes réelles";
  if(!(taux>0.05)){ taux=0.4; tauxSrc="estimation 40 % (pas assez de données)"; }
  const objMois=Math.round(besoin/taux);
  const jM=Math.max(1,oJours(debM,finM,cfg)), jSem=oJours(lun,dim,cfg), jRest=oJours(today,finM,cfg);
  const objJour=Math.round(objMois/jM), objSem=Math.round(objJour*jSem);
  // CA encaissé
  const enc=(a,b)=>{ const x=oYmd(a), y=oYmd(b); return Math.round((inp.mouvements||[]).filter(m=>(m.typeTx==="acompte"||m.typeTx==="vente")&&String(m.date||"").slice(0,10)>=x&&String(m.date||"").slice(0,10)<=y).reduce((s,m)=>s+(m.credit||0)-(m.debit||0),0)); };
  const rJour=enc(today,today), rSem=enc(lun,dim), rMois=enc(debM,finM), rMoisAvant=rMois-rJour;
  const reste=Math.max(0,objMois-rMois), parJourRestant=jRest>0?Math.round(reste/jRest):0;
  // mise de côté par enveloppe pour atteindre l'objectif
  const parEnv=envs.map(e=>({nom:e.nom, jour:Math.round(e.objectif/jM), semaine:Math.round(e.objectif/jM*jSem), mois:e.objectif}));
  const travailleAuj=oTravaille(today,cfg);
  return {objJour,objSem,objMois,rJour,rSem,rMois,reste,parJourRestant,jM,jSem,jRest,fixes,fixesSrc,vars,varMoy,benef,couvrir,besoin,taux,tauxSrc,parEnv,travailleAuj};
}
// Part de la journée écoulée (8 h–17 h) — sert à juger si on est « en retard »
function objFractionJour(now){ const h=now.getHours()+now.getMinutes()/60; return Math.min(1,Math.max(0,(h-8)/9)); }
function objNiveau(r,now){ // 0 ok, 1 en retard, 2 loin
  if(!r.travailleAuj || r.objJour<=0) return 0;
  if(now.getHours()<10) return 0;   // pas d'alerte tôt le matin
  const att=r.objJour*objFractionJour(now); if(att<=0) return 0;
  const q=r.rJour/att; return q<0.3?2:q<0.6?1:0;
}
// OBJ-CORE>>
window.objData=function(now){ return objData(now); };
function objCfg(){ if(!DB.objCfg) DB.objCfg={}; return Object.assign({},OBJ_DEF,DB.objCfg); }
function objData(now){
  let mv=[]; try{ mv=buildReleve(null); }catch(e){}
  return objCalc({now:now||new Date(), cfg:objCfg(), enveloppes:DB.enveloppes, charges:DB.charges, commandes:DB.commandes, mouvements:mv});
}
function objBar(label,real,obj,sub){
  const p=obj>0?Math.min(100,Math.round(real/obj*100)):0, col=p>=100?"var(--gr3)":p>=60?"var(--am2)":"var(--rd,#f85149)";
  return '<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:8px;font-size:12px"><b>'+label+'</b><span style="font-family:var(--mono)">'+fmt(real)+' / '+fmt(obj)+' · '+p+' %</span></div>'+
    '<div style="height:8px;background:var(--s3);border-radius:4px;margin-top:3px;overflow:hidden"><div style="width:'+p+'%;height:100%;background:'+col+'"></div></div>'+(sub?'<div style="font-size:11px;color:var(--tx3);margin-top:2px">'+sub+'</div>':'')+'</div>';
}
window.renderObjectifs=function(){
  const host=$("page-accueil"); if(!host) return;
  let el=$("obj-card");
  if(!el){ el=document.createElement("div"); el.id="obj-card"; el.className="card"; el.style.cssText="margin:10px 0;padding:10px 14px"; const a=$("alerts-container"); if(a&&a.parentNode) a.parentNode.insertBefore(el,a); else host.insertBefore(el,host.firstChild); }
  const r=objData(), f=n=>fmt(n).replace(/[  ]/g," "), open=el.querySelector("details.obj-det")&&el.querySelector("details.obj-det").open, cfg=objCfg();
  const jr=r.travailleAuj?"":" (jour de repos)";
  el.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div style="font-size:13px;font-weight:700">🎯 Objectifs de chiffre d\'affaires</div><button class="btn-sm" onclick="objReglages()" style="padding:2px 8px;font-size:10px">⚙ Réglages</button></div>'+
    (r.travailleAuj?objBar("Aujourd'hui",r.rJour,r.objJour,""):'<div style="margin:8px 0;font-size:12px"><b>Aujourd\'hui</b> <span style="color:var(--tx3)">— jour de repos, pas d\'objectif</span>'+(r.rJour>0?' · encaissé '+f(r.rJour):""))+
    objBar("Cette semaine",r.rSem,r.objSem,r.jSem+" jour(s) travaillé(s)")+
    objBar("Ce mois",r.rMois,r.objMois,r.reste>0?"Reste "+f(r.reste)+" à encaisser"+(r.jRest>0?" · soit "+f(r.parJourRestant)+" par jour sur "+r.jRest+" jour(s)":""):"✓ Objectif du mois atteint")+
    '<details class="obj-det"'+(open?' open':'')+' style="margin-top:6px"><summary style="cursor:pointer;font-size:11px;color:var(--tx3)">Comment c\'est calculé ?</summary><div style="font-size:11px;color:var(--tx2);line-height:1.6;margin-top:4px">'+
    'Charges fixes : <b>'+f(r.fixes)+'</b> (d\'après les '+esc(r.fixesSrc)+') + charges variables : <b>'+f(r.vars)+'</b> = <b>'+f(r.couvrir)+'</b> à couvrir.<br>Bénéfice visé : <b>+'+f(r.benef)+'</b> ('+cfg.benefPct+' % des charges) → <b>'+f(r.besoin)+'</b>.<br>'+
    'Marge moyenne : <b>'+Math.round(r.taux*100)+' %</b> ('+esc(r.tauxSrc)+') → il faut vendre <b>'+f(r.objMois)+'</b> par mois, soit <b>'+f(r.objJour)+'</b> par jour sur '+r.jM+' jours travaillés.'+
    (r.parEnv.length?'<br><b>À mettre de côté</b> : '+r.parEnv.map(e=>esc(e.nom)+' '+f(e.jour)+'/jour').join(" · "):"")+'<br>CA compté à l\'encaissement (acomptes, soldes, ventes directes).</div></details>';
};
window.objReglages=function(){
  const c=objCfg(), v=prompt("Bénéfice visé, en % des charges (actuellement "+c.benefPct+") :",c.benefPct); if(v===null) return;
  const n=parseFloat(String(v).replace(",",".")); if(isNaN(n)||n<0) return toast("Valeur invalide");
  const j=prompt("Jours fermés en plus du dimanche, format AAAA-MM-JJ séparés par des virgules (laisser vide si aucun) :",c.joursOff||""); if(j===null) return;
  const s=confirm("Travaillez-vous le samedi ?\nOK = lundi à samedi, Annuler = lundi à vendredi");
  const m=prompt("Taux de marge à utiliser en % (0 = calcul automatique d'après vos commandes) :",c.margeManuelle||0); if(m===null) return;
  const vm=prompt("Charges variables par mois en Ar (0 = moyenne automatique des 3 derniers mois) :",c.varManuel||0); if(vm===null) return;
  DB.objCfg={benefPct:n, joursOff:String(j).trim(), sixJours:s, margeManuelle:Math.max(0,parseFloat(m)||0), varManuel:Math.max(0,parseFloat(String(vm).replace(/\s/g,""))||0), alertes:c.alertes};
  save(); renderObjectifs(); toast("🎯 Objectifs mis à jour");
};
// ── Alertes (pop-up) : à l'ouverture, puis vers 12 h et 16 h tant que l'outil reste ouvert ──
function objPopup(r,niv,now){
  const f=n=>fmt(n).replace(/[  ]/g," "), old=$("obj-pop"); if(old) old.remove();
  const att=r.objJour*objFractionJour(now), pct=att>0?Math.round(r.rJour/att*100):0, pj=r.objJour>0?Math.round(r.rJour/r.objJour*100):0;
  const d=document.createElement("div"); d.id="obj-pop"; d.style.cssText="position:fixed;inset:0;background:rgba(7,8,9,.75);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px";
  const col=niv===2?"#f85149":"#e3b341";
  d.innerHTML='<div style="background:var(--s2);border:2px solid '+col+';border-radius:12px;max-width:420px;width:100%;padding:18px"><div style="font-size:16px;font-weight:700;margin-bottom:8px">'+(niv===2?"🔴 Objectif du jour loin":"🟠 Objectif du jour en retard")+'</div>'+
    '<div style="font-size:13px;line-height:1.6">Il est <b>'+now.getHours()+' h '+String(now.getMinutes()).padStart(2,"0")+'</b> : vous avez encaissé <b>'+f(r.rJour)+'</b> sur <b>'+f(r.objJour)+'</b> ('+pj+' %). À cette heure, il en fallait environ <b>'+f(Math.round(att))+'</b>.<br>Reste à faire aujourd\'hui : <b>'+f(Math.max(0,r.objJour-r.rJour))+'</b>.<br><span style="color:var(--tx3);font-size:12px">Semaine : '+f(r.rSem)+' / '+f(r.objSem)+' · Mois : '+f(r.rMois)+' / '+f(r.objMois)+'</span></div>'+
    '<div style="margin-top:8px;font-size:12px;color:var(--tx2)">💡 Pensez à relancer vos clients (acomptes, soldes, nouveautés).</div>'+
    '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn-sm gold" onclick="document.getElementById(\'obj-pop\').remove();goto(\'clients\')">📣 Relancer</button><button class="btn-sm" onclick="document.getElementById(\'obj-pop\').remove();goto(\'accueil\')">🎯 Voir</button><button class="btn-sm" onclick="document.getElementById(\'obj-pop\').remove()">Plus tard</button></div></div>';
  document.body.appendChild(d);
}
function objVerifAlerte(ouverture){
  try{
    if(!objCfg().alertes || !DB.commandes) return;
    const now=new Date(), r=objData(now), niv=objNiveau(r,now); if(!niv) return;
    const h=now.getHours(), creneau=ouverture?"ouv":(h>=16?"16":h>=12?"12":""); if(!creneau) return;
    const cle="mvg_obj_alert_"+oYmd(now)+"_"+creneau; if(localStorage.getItem(cle)) return;
    localStorage.setItem(cle,"1"); objPopup(r,niv,now);
  }catch(e){ console.error("objectifs", e); }
}
setTimeout(()=>objVerifAlerte(true),2500);
setInterval(()=>objVerifAlerte(false),10*60*1000);
const _renderAccueilObj = window.renderAccueil;
window.renderAccueil = function(){ _renderAccueilObj(); try{ renderObjectifs(); }catch(e){ console.error("objectifs",e); } };
RENDERS.accueil = window.renderAccueil;
try{ renderAccueil(); updateSidebar(); }catch(e){ console.error("mvg_options init", e); }
})();
