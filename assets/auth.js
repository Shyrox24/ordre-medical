(function () {
  var d = document, C = window.OM_CFG || {}, $ = function (i) { return d.getElementById(i); };
  var OM = window.OM = { enabled: false, state: 'off', user: null, profile: null };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  OM.esc = esc;
  OM.gradeKey = { 'Espada': 'g1', 'Privaron Espada': 'g2', 'Fraccion Principal': 'g3', 'Fraccion': 'g4', 'Menor confirmé': 'g5', 'Menor': 'g6', 'Arrancar': 'g7' };
  OM.roleOrder = ['membre', 'responsable', 'resp_clinique', 'resp_psychologique', 'resp_pharmaceutique', 'resp_spirituel', 'resp_intervention'];
  OM.roleLabel = { membre: 'Membre', responsable: 'Responsable de pôle', resp_clinique: 'Responsable du Pôle clinique', resp_psychologique: 'Responsable du Pôle psychologique', resp_pharmaceutique: 'Responsable du Pôle pharmaceutique', resp_spirituel: 'Responsable du Pôle spirituel', resp_intervention: 'Responsable du Pôle d’intervention', admin: 'Direction de l’Ordre' };
  var lib = window.supabase;
  if (!C.url || !C.key || !lib || !lib.createClient) { OM.ready = Promise.resolve(OM); d.documentElement.classList.remove('om-lock'); return; }
  OM.enabled = true;
  var sb = OM.sb = lib.createClient(C.url, C.key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  OM.isMember = function () { return OM.state === 'approved'; };
  OM.cat1 = function (c) { return ({ Infusions: 'Infusion', 'Médicaments': 'Médicament', Protections: 'Protection', 'Remèdes': 'Remède', Seringues: 'Seringue', Vaccins: 'Vaccin' })[c] || c; };
OM.chatRead = function () { try { return JSON.parse(localStorage.getItem('om_chat_' + OM.profile.id)) || {}; } catch (e) { return {}; } };
OM.chatMark = function (k, id) { try { var m = OM.chatRead(); if (id > (m[k] || 0)) { m[k] = id; localStorage.setItem('om_chat_' + OM.profile.id, JSON.stringify(m)); } } catch (e) {} };
OM.chatUnread = function () {
  return OM.sb.from('messages').select('id,channel,user_id').order('id', { ascending: false }).limit(300).then(function (r) {
    var rows = (r && r.data) || [], rd = OM.chatRead(), out = {}, mx = {}, me = OM.profile.id;
    rows.forEach(function (x) { if (!mx[x.channel] || x.id > mx[x.channel]) mx[x.channel] = x.id; });
    Object.keys(mx).forEach(function (k) { if (rd[k] === undefined) OM.chatMark(k, mx[k]); });
    rd = OM.chatRead();
    rows.forEach(function (x) { if (x.user_id !== me && x.id > (rd[x.channel] || 0)) out[x.channel] = (out[x.channel] || 0) + 1; });
    return out;
  }).catch(function () { return {}; });
};
OM.chatNames = { ordre: 'Tout l’Ordre', clinique: 'Pôle clinique', psychologique: 'Pôle psychologique', pharmaceutique: 'Pôle pharmaceutique', spirituel: 'Pôle spirituel', intervention: 'Pôle d’intervention' };
OM.chatBadge = function (n) {
  OM.chatTotal = n; OM.setTitle();
  var a = document.querySelector('.menu a[data-f=discussion]'); if (!a) return;
  var o = a.querySelector('.nbadge'); if (o) o.remove();
  if (n > 0) { var s = document.createElement('span'); s.className = 'nbadge'; s.textContent = n > 99 ? '99+' : n; s.title = 'Messages non lus'; a.appendChild(s); }
};
OM.pdot = function (f, n, tip) {
  var a = document.querySelector('.menu a[data-f=' + f + ']'); if (!a) return;
  var o = a.querySelector('.nbadge'); if (o) o.remove();
  if (n > 0) { var s = document.createElement('span'); s.className = 'nbadge'; s.textContent = n > 99 ? '99+' : n; s.title = tip || ''; a.appendChild(s); }
};
OM.lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
OM.lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
OM.prjSeen = function () { if (OM.profile) OM.lsSet('om_pseen_' + OM.profile.id, new Date().toISOString()); };
OM.prjNews = function () {
  var me = OM.profile.id, adm = OM.isAdmin(), role = OM.profile.role || '';
  return Promise.all([
    OM.sb.from('projects').select('id,user_id,rp_name,title,kind,pole,status,progress,created_at,updated_at').limit(300),
    OM.sb.from('project_comments').select('id,project_id,user_id,rp_name,kind,reply_to,created_at').limit(1000)
  ]).then(function (r) {
    var P = (r[0] && r[0].data) || [], C = (r[1] && r[1].data) || [];
    var raw = OM.lsGet('om_pseen_' + me); if (!raw) { OM.prjSeen(); raw = OM.lsGet('om_pseen_' + me); }
    var seen = Date.parse(raw) || 0, T = function (x) { return Date.parse(x) || 0; };
    var mine = {}, byId = {}, ids = {}, items = [], parts = { q: 0, rep: 0, dec: 0, com: 0, todo: 0 };
    var tt = function (p) { var t = p && p.title || 'un projet'; return '« ' + (t.length > 42 ? t.slice(0, 42) + '…' : t) + ' »'; };
    var PL = { non_demarre: 'pas commencé', en_cours: 'en cours', termine: 'terminé' };
    var add = function (pid, kind, txt) { items.push({ txt: txt, href: 'projets.html#p' + pid }); };
    P.forEach(function (p) { byId[p.id] = p; if (p.user_id === me) mine[p.id] = p; });
    var answered = {}, myQ = {};
    C.forEach(function (x) { if (x.kind === 'answer' && x.reply_to) answered[x.reply_to] = 1; if (x.kind === 'question' && x.user_id === me) myQ[x.id] = 1; });
    C.forEach(function (x) {
      if (x.kind === 'question' && mine[x.project_id] && !answered[x.id] && x.user_id !== me) { parts.q++; ids[x.project_id] = 'question'; add(x.project_id, 'q', (x.rp_name || 'Quelqu’un') + ' t’a posé une question sur ' + tt(byId[x.project_id])); }
      if (x.kind === 'answer' && myQ[x.reply_to] && x.user_id !== me && T(x.created_at) > seen) { parts.rep++; ids[x.project_id] = 'reponse'; add(x.project_id, 'r', (x.rp_name || 'Quelqu’un') + ' a répondu à ta question sur ' + tt(byId[x.project_id])); }
      if (x.kind === 'comment' && mine[x.project_id] && x.user_id !== me && T(x.created_at) > seen) { parts.com++; ids[x.project_id] = ids[x.project_id] || 'commentaire'; add(x.project_id, 'c', (x.rp_name || 'Quelqu’un') + ' a commenté ton projet ' + tt(byId[x.project_id])); }
    });
    Object.keys(mine).forEach(function (k) { var p = mine[k]; if (p.updated_at && T(p.updated_at) > T(p.created_at) + 1000 && T(p.updated_at) > seen) { parts.dec++; ids[p.id] = 'decision'; add(p.id, 'd', 'Ton projet ' + tt(p) + ' : ' + (p.status === 'accepte' ? 'accepté' + (p.progress && p.progress !== 'non_demarre' ? ', ' + PL[p.progress] : '') : p.status === 'refuse' ? 'refusé' : 'remis en attente')); } });
    P.forEach(function (p) { if (p.status === 'propose' && (adm || (p.kind === 'pole' && role === 'resp_' + p.pole))) { parts.todo++; ids[p.id] = ids[p.id] || 'adecider'; add(p.id, 't', 'À décider : ' + tt(p) + ' (proposé par ' + (p.rp_name || '?') + ')'); } });
    return { n: parts.q + parts.rep + parts.dec + parts.com + parts.todo, ids: ids, parts: parts, items: items };
  });
};
OM.prjBadge = function () {
  if (!OM.profile) return;
  OM.prjNews().then(function (x) {
    var t = [], p = x.parts;
    if (p.q) t.push(p.q + ' question(s) à répondre'); if (p.rep) t.push(p.rep + ' réponse(s) reçue(s)'); if (p.dec) t.push(p.dec + ' décision(s) sur tes projets'); if (p.com) t.push(p.com + ' commentaire(s)'); if (p.todo) t.push(p.todo + ' projet(s) à décider');
    OM.pdot('projets', x.n, t.join(' · '));
    OM.nItems = OM.nItems || {}; OM.nItems.prj = x.items; OM.paintBell();
  }).catch(function () {});
};
OM.recBadge = function () {
  if (!OM.profile) return;
  var me = OM.profile.id, kS = 'om_rsnap_' + me, kN = 'om_rnew_' + me;
  OM.sb.from('recipes').select('id,status').eq('author_id', me).limit(500).then(function (r) {
    if (!r || r.error || !r.data) return;
    var cur = {}; r.data.forEach(function (x) { cur[x.id] = x.status; });
    var snap = null; try { snap = JSON.parse(OM.lsGet(kS)); } catch (e) {}
    var n = parseInt(OM.lsGet(kN), 10) || 0;
    if (snap) Object.keys(snap).forEach(function (id) { if (snap[id] === 'pending' && cur[id] !== 'pending') n++; });
    if (document.body.getAttribute('data-page') === 'pharmacie') n = 0;
    OM.lsSet(kS, JSON.stringify(cur)); OM.lsSet(kN, String(n));
    OM.pdot('pharmacie', n, n + ' recette(s) traitée(s)');
    OM.nItems = OM.nItems || {}; OM.nItems.rec = n > 0 ? [{ txt: n + (n > 1 ? ' de tes recettes ont été traitées' : ' de tes recettes a été traitée') + ' (validée ou refusée)', href: 'pharmacie.html' }] : []; OM.paintBell();
  }).catch(function () {});
};
OM.setTitle = function () {
  OM.t0 = OM.t0 || document.title; var n = (OM.chatTotal || 0) + (OM.notifTotal || 0);
  document.title = (n > 0 ? '(' + (n > 99 ? '99+' : n) + ') ' : '') + OM.t0;
};
OM.allItems = function () { var n = OM.nItems || {}; return (n.prj || []).concat(n.rec || []); };
OM.bellList = function () {
  var l = OM.allItems(), m = document.getElementById('bmenu'); if (!m) return;
  m.innerHTML = '<div class="amenu-h"><b>Nouveautés</b></div>' + (l.length ? l.map(function (x) { return '<a href="' + x.href + '">' + OM.esc(x.txt) + '</a>'; }).join('') : '<p class="bempty">Rien de nouveau pour le moment.</p>');
};
OM.paintBell = function () {
  var l = OM.allItems(), n = l.length; OM.notifTotal = n; OM.setTitle();
  var b = document.getElementById('bbtn'); if (!b) return;
  var c = b.querySelector('.bcnt'); if (c) c.remove();
  if (n > 0) { c = document.createElement('span'); c.className = 'nbadge bcnt'; c.textContent = n > 99 ? '99+' : n; b.appendChild(c); }
  b.setAttribute('aria-label', n > 0 ? 'Nouveautés : ' + n : 'Nouveautés');
  if (document.getElementById('bmenu')) OM.bellList();
  var nb = OM.nItems || {};
  if (n > 0 && nb.prj && nb.rec && document.body.getAttribute('data-page') !== 'projets') {
    var seenT = null; try { seenT = sessionStorage.getItem('om_wt'); } catch (e) {}
    if (!seenT) {
      try { sessionStorage.setItem('om_wt', '1'); } catch (e) {}
      var t = document.createElement('a'); t.className = 'chat-toast'; t.href = '#';
      t.innerHTML = '<b>Nouveautés</b><span>Tu as ' + n + (n > 1 ? ' nouveautés' : ' nouveauté') + '. Clique pour les voir.</span>';
      t.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); t.remove(); b.click(); });
      document.body.appendChild(t); setTimeout(function () { if (t.parentNode) t.remove(); }, 8000);
    }
  }
};
OM.chatToast = function (m) {
  var t = document.querySelector('.chat-toast'); if (t) t.remove();
  t = document.createElement('a'); t.className = 'chat-toast'; t.href = 'discussion.html#' + m.channel;
  t.innerHTML = '<b>Nouveau message · ' + OM.esc(OM.chatNames[m.channel] || '') + '</b><span>' + OM.esc(m.rp_name || '') + ' : ' + OM.esc(m.body ? (m.body.length > 70 ? m.body.slice(0, 70) + '…' : m.body) : 'a envoyé une image') + '</span>';
  document.body.appendChild(t); setTimeout(function () { if (t.parentNode) t.remove(); }, 7000);
};
OM.chatLive = function () {
  try {
    OM.sb.channel('notif').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, function (p) {
      var m = p && p.new; if (!m || m.user_id === OM.profile.id) return;
      OM.chatBadge((OM.chatTotal || 0) + 1); OM.chatToast(m);
    }).subscribe();
  } catch (e) {}
};
OM.isAdmin = function () { return OM.state === 'approved' && !!OM.profile && (OM.profile.is_admin === true || OM.profile.role === 'admin'); };
  OM.canAddRecipe = function () { var p = OM.profile; return OM.state === 'approved' && !!p && (OM.isAdmin() || p.role === 'resp_pharmaceutique' || (p.poles || []).indexOf('Pôle pharmaceutique') >= 0); };
  OM.canSeeCourses = function () { var p = OM.profile; return OM.state === 'approved' && !!p && (OM.isAdmin() || p.is_formateur === true); };
  OM.isResp = function () { return OM.state === 'approved' && !!OM.profile && (OM.isAdmin() || OM.profile.role === 'resp_pharmaceutique'); };
  OM.login = function () {
    return sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } });
  };
  OM.logout = function () { return sb.auth.signOut().then(function () { location.reload(); }, function () { location.reload(); }); };
  function discordName(u) {
    var m = (u && u.user_metadata) || {}, c = m.custom_claims || {};
    return c.global_name || m.full_name || m.name || m.user_name || '';
  }
  OM.ready = (function () {
    return sb.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session;
      if (!s) { OM.state = 'out'; return OM; }
      OM.user = s.user;
      return sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle().then(function (p) {
        if (p.error) { OM.state = 'error'; return OM; }
        OM.profile = p.data; OM.state = p.data ? p.data.status : 'new';
        return OM;
      });
    }).catch(function () { OM.state = 'error'; return OM; });
  })();

  /* ---------- fenêtres ---------- */
  var openMod = null;
  function modal(html, opts) {
    closeMod();
    var o = d.createElement('div'); o.className = 'amod'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="amod-box">' + (opts && opts.nox ? '' : '<button type="button" class="amod-x" aria-label="Fermer">×</button>') + html + '</div>';
    d.body.appendChild(o); openMod = o;
    var x = o.querySelector('.amod-x'); if (x) x.addEventListener('click', closeMod);
    o.addEventListener('mousedown', function (e) { if (e.target === o && !(opts && opts.nox)) closeMod(); });
    var f = o.querySelector('input,button.btn'); if (f) f.focus();
    return o;
  }
  function closeMod() { if (openMod) { openMod.remove(); openMod = null; } }
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeMod(); closeMenu(); } });

  OM.openLogin = function () {
    var o = modal('<h2>Connexion</h2><p>Cette partie est réservée aux membres de l’Ordre Médical. Connecte-toi avec ton compte Discord.</p><div class="acts"><button type="button" class="btn" id="am-go">Se connecter avec Discord</button></div><p class="am-msg" id="am-msg" role="status"></p>');
    o.querySelector('#am-go').addEventListener('click', function () {
      this.disabled = true; OM.login().then(function (r) { if (r && r.error) { $('am-msg').textContent = 'La connexion a échoué. Réessaie dans un instant.'; $('am-go').disabled = false; } });
    });
  };
  OM.openName = function () {
    var o = modal('<h2>Ton nom RP</h2><p>Choisis le nom sous lequel les membres te verront. Ta demande sera ensuite validée par le Privaron Espada.</p><form id="am-f" novalidate><label for="am-n">Nom RP</label><input id="am-n" maxlength="40" autocomplete="off" required><div class="acts"><button type="submit" class="btn">Envoyer ma demande</button></div></form><p class="am-msg" id="am-msg" role="status"></p>', { nox: false });
    var inp = o.querySelector('#am-n'); inp.value = '';
    o.querySelector('#am-f').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = inp.value.trim(); if (n.length < 2) { $('am-msg').textContent = 'Écris un nom d’au moins 2 lettres.'; return; }
      var b = o.querySelector('.btn'); b.disabled = true;
      sb.from('profiles').insert({ id: OM.user.id, discord_name: discordName(OM.user), rp_name: n }).then(function (r) {
        if (r.error) { b.disabled = false; $('am-msg').textContent = 'Impossible d’enregistrer la demande. Réessaie dans un instant.'; }
        else location.reload();
      });
    });
  };
  OM.openInfo = function () {
    var p = OM.profile || {}, t = OM.state === 'pending'
      ? '<h2>Demande envoyée</h2><p>Ton compte « ' + esc(p.rp_name) + ' » attend la validation du Privaron Espada. Tu pourras entrer dès qu’il l’aura acceptée.</p>'
      : OM.state === 'refused' ? '<h2>Accès refusé</h2><p>Ton accès aux pages réservées n’a pas été accordé. Contacte le Privaron Espada de l’Ordre Médical.</p>'
      : '<h2>Connexion indisponible</h2><p>Réessaie dans quelques instants.</p>';
    var o = modal(t + '<div class="acts"><button type="button" class="btn alt" id="am-out">Se déconnecter</button></div>');
    o.querySelector('#am-out').addEventListener('click', OM.logout);
  };

  /* ---------- en-tête ---------- */
  var menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  d.addEventListener('click', function (e) { if (menu && !e.target.closest('#abox')) closeMenu(); });
  function build() {
    var anchor = $('tbtn') || $('sbtn'); if (!anchor) return;
    var box = d.createElement('div'); box.id = 'abox'; anchor.parentNode.insertBefore(box, anchor);
    if (OM.state === 'approved') {
      var bb = d.createElement('div'); bb.id = 'bbox'; anchor.parentNode.insertBefore(bb, box);
      var bt = d.createElement('button'); bt.type = 'button'; bt.id = 'bbtn'; bt.className = 'bbtn'; bt.title = 'Nouveautés'; bt.setAttribute('aria-label', 'Nouveautés'); bt.setAttribute('aria-haspopup', 'true');
      bt.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0v3.6l1.5 2.9V17h-15v-1.5L6 12.6V9z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
      bb.appendChild(bt);
      bt.addEventListener('click', function (e) {
        e.stopPropagation(); var m = d.getElementById('bmenu');
        if (m) { m.remove(); return; }
        closeMenu(); m = d.createElement('div'); m.id = 'bmenu'; m.className = 'amenu bmenu'; bb.appendChild(m); OM.bellList();
      });
      d.addEventListener('click', function (e) { var m = d.getElementById('bmenu'); if (m && !e.target.closest('#bbox')) m.remove(); });
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var m = d.getElementById('bmenu'); if (m) m.remove(); } });
      OM.paintBell();
    }
    var b = d.createElement('button'); b.type = 'button'; b.id = 'abtn'; b.className = 'abtn'; box.appendChild(b);
    var st = OM.state, p = OM.profile || {};
    if (st === 'approved') {
      var gk = OM.gradeKey[p.grade || 'Arrancar'] || 'g7';
      b.innerHTML = '<span class="adot ' + gk + '"></span><span class="aname">' + esc(p.rp_name) + '</span>';
      b.title = (p.grade || 'Arrancar') + (p.role && p.role !== 'membre' ? ' · ' + (OM.roleLabel[p.role] || '') : '');
      b.setAttribute('aria-haspopup', 'true');
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (menu) { closeMenu(); return; }
        menu = d.createElement('div'); menu.className = 'amenu';
        menu.innerHTML = '<div class="amenu-h"><b>' + esc(p.rp_name) + '</b><span class="amg"><i class="gpast ' + gk + '">' + esc(p.grade || 'Arrancar') + '</i>' + (p.role && p.role !== 'membre' && p.role !== 'admin' ? '<em>' + esc(OM.roleLabel[p.role] || '') + '</em>' : '') + (OM.isAdmin() ? '<em>Direction de l’Ordre</em>' : '') + '</span></div>' +
          '<a href="profil.html">Mon profil</a>' + (OM.isResp() ? '<a href="admin.html">' + (OM.isAdmin() ? 'Direction de l’Ordre' : 'Recettes à valider') + badgeHtml() + '</a>' : '') + '<button type="button" id="am-lo">Se déconnecter</button>';
        box.appendChild(menu); menu.querySelector('#am-lo').addEventListener('click', OM.logout);
      });
    } else if (st === 'pending') { b.innerHTML = '<span class="adot w"></span><span class="aname">En attente</span>'; b.addEventListener('click', OM.openInfo); }
    else if (st === 'refused') { b.innerHTML = '<span class="adot r"></span><span class="aname">Accès refusé</span>'; b.addEventListener('click', OM.openInfo); }
    else if (st === 'new') { b.textContent = 'Choisir mon nom RP'; b.addEventListener('click', OM.openName); }
    else if (st === 'error') { b.textContent = 'Connexion'; b.addEventListener('click', OM.openInfo); }
    else { b.textContent = 'Connexion'; b.addEventListener('click', OM.openLogin); }
  }
  var pend = 0;
  function badgeHtml() { return pend > 0 ? ' <span class="nbadge">' + pend + '</span>' : ''; }
  function badges() {
    if (!OM.isResp()) return;
    var jobs = [sb.from('recipes').select('id', { count: 'exact', head: true }).eq('status', 'pending')];
    if (OM.isAdmin()) { jobs.push(sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending')); jobs.push(sb.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'pending')); }
    Promise.all(jobs).then(function (r) {
      pend = 0; r.forEach(function (x) { pend += (x && x.count) || 0; });
      OM.pending = pend;
      var b = $('abtn'); if (!b) return;
      var o = b.querySelector('.nbadge'); if (o) o.remove();
      if (pend > 0) { var s = d.createElement('span'); s.className = 'nbadge'; s.textContent = pend; s.title = pend + ' en attente'; b.appendChild(s); }
    }).catch(function () {});
  }
  function welcome() {
    if (d.body.getAttribute('data-page') !== 'index') return;
    var h = d.querySelector('.home.first'); if (!h) return;
    var p = OM.profile || {}, el = d.createElement('p'); el.className = 'welcome';
    el.innerHTML = 'Bienvenue, <b>' + esc(p.rp_name) + '</b>' + (p.grade ? ' <span>· ' + esc(p.grade) + '</span>' : '');
    h.insertBefore(el, h.firstChild);
  }
  function loadContent() {
    var host = $('om-content'); if (!host) return;
    var slug = d.body.getAttribute('data-page');
    if (slug === 'formation' && !OM.canSeeCourses()) {
      host.innerHTML = '<div class="gate" style="margin:40px auto"><h3>Page réservée</h3><p>La formation est réservée à la Direction de l’Ordre et aux formateurs.</p></div>';
      d.dispatchEvent(new Event('om:content')); return;
    }
    sb.from('pages').select('html').eq('slug', slug).maybeSingle().then(function (r) {
      if (r.error || !r.data) host.innerHTML = '<div class="gate" style="margin:40px auto"><h3>Page indisponible</h3><p>Réessaie dans quelques instants.</p></div>';
      else { host.innerHTML = r.data.html; welcome(); if (!OM.canSeeCourses()) host.querySelectorAll('a[href="formation.html"]').forEach(function (a) { a.remove(); }); }
      d.dispatchEvent(new Event('om:content'));
      if (location.hash) { var t = d.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }
    }, function () { d.dispatchEvent(new Event('om:content')); });
  }
  function lock() {
    var h = d.documentElement;
    if (OM.isMember()) { h.classList.remove('om-lock'); var o = $('om-lock'); if (o) o.remove(); loadContent(); badges(); OM.prjBadge(); OM.recBadge(); if (!OM.canSeeCourses()) d.querySelectorAll('.menu a[data-f=cours],.menu a[data-f=formation]').forEach(function (a) { a.remove(); }); if (d.body.getAttribute('data-page') !== 'discussion') { OM.chatUnread().then(function (u) { var t = 0; Object.keys(u).forEach(function (k) { t += u[k]; }); OM.chatBadge(t); }); OM.chatLive(); } return; }
    var st = OM.state, p = OM.profile || {}, t, b;
    if (st === 'pending') { t = '<h2>Demande envoyée</h2><p>Ton compte « ' + esc(p.rp_name) + ' » attend la validation du Privaron Espada. Tu pourras entrer dès qu’il l’aura acceptée.</p>'; b = ['Se déconnecter', OM.logout]; }
    else if (st === 'refused') { t = '<h2>Accès refusé</h2><p>Ton accès n’a pas été accordé. Contacte le Privaron Espada de l’Ordre Médical.</p>'; b = ['Se déconnecter', OM.logout]; }
    else if (st === 'new') { t = '<h2>Un dernier pas</h2><p>Choisis ton nom RP pour envoyer ta demande d’accès.</p>'; b = ['Choisir mon nom RP', OM.openName]; }
    else if (st === 'error') { t = '<h2>Connexion indisponible</h2><p>Réessaie dans quelques instants.</p>'; b = ['Réessayer', function () { location.reload(); }]; }
    else { t = '<h2>Site réservé aux membres de l’Ordre</h2><p>Connecte-toi avec Discord. Après avoir indiqué ton nom RP, tu pourras entrer dès que ta demande sera validée.</p>'; b = ['Se connecter avec Discord', OM.openLogin]; }
    var s = $('om-lock') || d.createElement('section'); s.id = 'om-lock';
    s.innerHTML = '<div class="gate">' + t + '<button type="button" class="btn" id="om-lb"></button></div>';
    s.querySelector('#om-lb').textContent = b[0]; s.querySelector('#om-lb').addEventListener('click', b[1]);
    if (!s.parentNode) { var hd = d.querySelector('header.top'); hd.parentNode.insertBefore(s, hd.nextSibling); }
  }
  function boot() {
    OM.ready.then(function () {
      build();
      lock();
      if (OM.state === 'new') OM.openName();
      if (OM.isMember()) {
        var pg = location.pathname.split('/').pop() || 'index.html', k = 'om_log_' + pg;
        try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) {}
        sb.from('access_log').insert({ page: pg }).then(function () {}, function () {});
      }
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})();
