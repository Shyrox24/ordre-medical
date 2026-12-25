(function () {
  var d = document, root = d.getElementById('dis-root');
  if (!root) return;
  var OM = window.OM;
  var CHS = [
    { k: 'ordre', n: 'Tout l’Ordre', t: 'Tous les membres de l’Ordre Médical', c: '#8A8F98' },
    { k: 'clinique', n: 'Pôle clinique', pole: 'Pôle clinique', c: '#C0392B' },
    { k: 'psychologique', n: 'Pôle psychologique', pole: 'Pôle psychologique', c: '#7D5BA6' },
    { k: 'pharmaceutique', n: 'Pôle pharmaceutique', pole: 'Pôle pharmaceutique', c: '#23707E' },
    { k: 'spirituel', n: 'Pôle spirituel', pole: 'Pôle spirituel', c: '#C9A24B' },
    { k: 'intervention', n: 'Pôle d’intervention', pole: 'Pôle d’intervention', c: '#C2571A' }
  ];
  var GK = { 'Espada': 'g1', 'Privaron Espada': 'g2', 'Fraccion Principal': 'g3', 'Fraccion': 'g4', 'Menor confirmé': 'g5', 'Menor': 'g6', 'Arrancar': 'g7' };
  var vis = [], cur = null, msgs = [], urls = {}, unread = {}, file = null, busy = false, me = null, poll = null, confirmId = null;
  function msg(t) { root.innerHTML = '<p class="empty">' + t + '</p>'; }
  if (!OM || !OM.enabled) return msg('La discussion n’est pas encore disponible.');
  var esc = OM.esc, $ = function (i) { return d.getElementById(i); };

  OM.ready.then(function () {
    if (!OM.isMember()) return;
    me = OM.profile;
    vis = CHS.filter(function (c) { return OM.isAdmin() || c.k === 'ordre' || (c.pole && ((me.poles || []).indexOf(c.pole) >= 0 || me.role === 'resp_' + c.k)); });
    var h = (location.hash || '').slice(1);
    cur = vis.filter(function (c) { return c.k === h; })[0] || vis[0];
    shell(); open(cur.k, true); refreshUnread(); subscribe();
    poll = setInterval(function () { if (!d.hidden && cur) fetchMsgs(cur.k, true); }, 15000);
  });

  function time(s) {
    var t = new Date(s), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(t.getHours()) + ':' + p(t.getMinutes());
  }
  function dayLabel(s) {
    var t = new Date(s), n = new Date(), y = new Date(Date.now() - 864e5), same = function (a, b) { return a.toDateString() === b.toDateString(); };
    return same(t, n) ? 'Aujourd’hui' : same(t, y) ? 'Hier' : t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function shell() {
    var side = vis.map(function (c) { return '<button type="button" class="dch" data-k="' + c.k + '"><i style="background:' + c.c + '"></i><span>' + esc(c.n) + '</span><em class="nbadge" hidden></em></button>'; }).join('');
    root.innerHTML = '<div class="dis"><aside class="dis-side" aria-label="Salons"><h3>Salons</h3><nav>' + side + '</nav></aside>' +
      '<section class="dis-main"><header class="dis-head"><b id="dis-name"></b><span id="dis-desc" class="mut"></span></header>' +
      '<div class="dis-list" id="dis-list" tabindex="0" aria-live="polite"></div>' +
      '<div class="dis-prev" id="dis-prev" hidden></div><p class="err dis-err" id="dis-err" hidden></p>' +
      '<form class="dis-form" id="dis-form" autocomplete="off"><button type="button" class="btn alt" id="dis-img">Image</button>' +
      '<textarea id="dis-in" rows="1" maxlength="500" aria-label="Ton message"></textarea><button type="submit" class="btn" id="dis-send">Envoyer</button>' +
      '<input type="file" id="dis-file" accept="image/*" hidden></form></section></div>';
    root.querySelector('.dis-side').addEventListener('click', function (e) { var b = e.target.closest('.dch'); if (b) open(b.getAttribute('data-k')); });
    $('dis-img').addEventListener('click', function () { $('dis-file').click(); });
    $('dis-file').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) pick(f); });
    var inp = $('dis-in');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('dis-form').requestSubmit ? $('dis-form').requestSubmit() : send(); } });
    inp.addEventListener('input', function () { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; });
    $('dis-form').addEventListener('submit', function (e) { e.preventDefault(); send(); });
    $('dis-list').addEventListener('click', onList);
    d.addEventListener('paste', function (e) {
      if (!$('dis-in') || d.activeElement !== $('dis-in')) return;
      var it = [].slice.call((e.clipboardData && e.clipboardData.items) || []).filter(function (x) { return x.type.indexOf('image/') === 0; })[0];
      if (it) { var f = it.getAsFile(); if (f) { e.preventDefault(); pick(f); } }
    });
  }
  function paintSide() {
    [].forEach.call(root.querySelectorAll('.dch'), function (b) {
      var k = b.getAttribute('data-k'), n = unread[k] || 0, em = b.querySelector('em');
      b.classList.toggle('on', cur && cur.k === k); em.hidden = !n; em.textContent = n > 99 ? '99+' : n;
      b.classList.toggle('new', !!n);
    });
    var t = 0; Object.keys(unread).forEach(function (k) { t += unread[k] || 0; }); OM.chatBadge(t);
  }
  function refreshUnread() { OM.chatUnread().then(function (u) { unread = u; if (cur) unread[cur.k] = 0; paintSide(); }); }
  function open(k, first) {
    cur = vis.filter(function (c) { return c.k === k; })[0]; if (!cur) return;
    try { history.replaceState(null, '', '#' + k); } catch (e) {}
    $('dis-name').textContent = (cur.pole ? '' : '') + cur.n; $('dis-desc').textContent = cur.t || ('Salon réservé aux membres du ' + cur.n + (OM.isAdmin() ? ' · la Direction de l’Ordre a accès à tout' : ''));
    $('dis-in').placeholder = 'Écrire dans ' + cur.n; unread[cur.k] = 0; paintSide(); clearPrev(); err('');
    msgs = []; $('dis-list').innerHTML = '<p class="empty">Chargement…</p>';
    fetchMsgs(cur.k, false);
  }
  function fetchMsgs(k, quiet) {
    OM.sb.from('messages').select('*').eq('channel', k).order('id', { ascending: false }).limit(100).then(function (r) {
      if (!cur || cur.k !== k) return;
      if (r.error) { if (!quiet) $('dis-list').innerHTML = '<p class="empty">Les messages ne sont pas disponibles pour le moment.</p>'; return; }
      var rows = (r.data || []).slice().reverse();
      if (quiet && rows.length === msgs.length && rows.every(function (x, i) { return x.id === msgs[i].id; })) return;
      msgs = rows; sign(rows).then(function () { if (cur && cur.k === k) { render(true); mark(); } });
    });
  }
  function sign(rows) {
    var need = rows.filter(function (m) { return m.image_path && !urls[m.image_path]; }).map(function (m) { return m.image_path; });
    if (!need.length) return Promise.resolve();
    return OM.sb.storage.from('chat').createSignedUrls(need, 3600).then(function (r) { ((r && r.data) || []).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; }); }).catch(function () {});
  }
  function mark() { if (cur && msgs.length) { OM.chatMark(cur.k, msgs[msgs.length - 1].id); unread[cur.k] = 0; paintSide(); } }
  function render(stick) {
    var L = $('dis-list'); if (!L) return;
    var near = L.scrollHeight - L.scrollTop - L.clientHeight < 120;
    if (!msgs.length) { L.innerHTML = '<p class="empty">Aucun message pour le moment. Écris le premier.</p>'; return; }
    var h = '', last = null, lastDay = '';
    msgs.forEach(function (m) {
      var day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { h += '<div class="dday"><span>' + esc(dayLabel(m.created_at)) + '</span></div>'; lastDay = day; last = null; }
      var grp = last && last.user_id === m.user_id && (new Date(m.created_at) - new Date(last.created_at)) < 5 * 6e4;
      var can = m.user_id === me.id || OM.isAdmin();
      var del = can ? (confirmId === m.id ? '<button type="button" class="dx sure" data-x="' + m.id + '">Confirmer la suppression</button>' : '<button type="button" class="dx" data-x="' + m.id + '" aria-label="Supprimer ce message">Supprimer</button>') : '';
      var img = m.image_path ? (urls[m.image_path] ? '<a href="' + esc(urls[m.image_path]) + '" target="_blank" rel="noopener"><img class="dimg" src="' + esc(urls[m.image_path]) + '" alt="Image envoyée par ' + esc(m.rp_name || '') + '" loading="lazy"></a>' : '<span class="mut">Image indisponible</span>') : '';
      var body = m.body ? '<div class="dtxt">' + esc(m.body).replace(/\n/g, '<br>') + '</div>' : '';
      h += '<div class="dmsg' + (grp ? ' grp' : '') + '" data-id="' + m.id + '">' + (grp ? '<span class="dtm">' + time(m.created_at) + '</span>' : '<div class="dhead"><b>' + esc(m.rp_name || '—') + '</b><span class="gpast ' + (GK[m.grade || 'Arrancar'] || 'g7') + '">' + esc(m.grade || 'Arrancar') + '</span><span class="mut">' + time(m.created_at) + '</span></div>') + body + img + del + '</div>';
      last = m;
    });
    L.innerHTML = h;
    if (stick || near) L.scrollTop = L.scrollHeight;
  }
  function onList(e) {
    var b = e.target.closest('.dx'); if (!b) return;
    var id = Number(b.getAttribute('data-x'));
    if (confirmId !== id) { confirmId = id; render(false); return; }
    confirmId = null; b.disabled = true;
    var m = msgs.filter(function (x) { return x.id === id; })[0];
    OM.sb.from('messages').delete().eq('id', id).then(function (r) {
      if (r.error) { err('Le message n’a pas pu être supprimé.'); render(false); return; }
      msgs = msgs.filter(function (x) { return x.id !== id; }); render(false);
      if (m && m.image_path) OM.sb.storage.from('chat').remove([m.image_path]).catch(function () {});
    });
  }
  function err(t) { var e = $('dis-err'); if (!e) return; e.textContent = t; e.hidden = !t; }
  function clearPrev() { file = null; var p = $('dis-prev'); if (p) { p.hidden = true; p.innerHTML = ''; } }
  function pick(f) {
    if (f.type.indexOf('image/') !== 0) { err('Ce fichier n’est pas une image.'); return; }
    err(''); file = f; var p = $('dis-prev'), u = URL.createObjectURL(f);
    p.innerHTML = '<img src="' + u + '" alt="Image à envoyer"><span class="mut">Image prête à envoyer</span><button type="button" class="btn alt" id="dis-noimg">Retirer</button>'; p.hidden = false;
    $('dis-noimg').addEventListener('click', clearPrev);
  }
  function shrink(f) {
    return new Promise(function (ok, ko) {
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = d.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); c.toBlob(function (b) { b ? ok(b) : ko(new Error('blob')); }, 'image/jpeg', 0.82);
      };
      im.onerror = function () { URL.revokeObjectURL(u); ko(new Error('image')); }; im.src = u;
    });
  }
  function send() {
    if (busy || !cur) return;
    var inp = $('dis-in'), text = inp.value.trim();
    if (!text && !file) return;
    busy = true; $('dis-send').disabled = true; err('');
    var k = cur.k, up = Promise.resolve(null);
    if (file) up = shrink(file).then(function (blob) {
      var path = k + '/' + me.id + '-' + Date.now() + '.jpg';
      return OM.sb.storage.from('chat').upload(path, blob, { contentType: 'image/jpeg' }).then(function (r) { if (r.error) throw new Error('upload'); return path; });
    });
    up.then(function (path) {
      return OM.sb.from('messages').insert({ channel: k, body: text || null, image_path: path }).then(function (r) { if (r.error) throw new Error('insert'); });
    }).then(function () { inp.value = ''; inp.style.height = 'auto'; clearPrev(); return fetchNow(k); })
      .catch(function () { err('Le message n’a pas pu être envoyé. Vérifie ta connexion et réessaie.'); })
      .then(function () { busy = false; var s = $('dis-send'); if (s) s.disabled = false; inp.focus(); });
  }
  function fetchNow(k) {
    return OM.sb.from('messages').select('*').eq('channel', k).order('id', { ascending: false }).limit(100).then(function (r) {
      if (r.error || !cur || cur.k !== k) return; msgs = (r.data || []).slice().reverse(); return sign(msgs).then(function () { render(true); mark(); });
    });
  }
  function subscribe() {
    try {
      OM.sb.channel('discussion').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, function (p) {
        var m = p && p.new; if (!m) return;
        if (cur && m.channel === cur.k) { if (msgs.some(function (x) { return x.id === m.id; })) return; msgs.push(m); sign([m]).then(function () { render(false); mark(); }); }
        else if (m.user_id !== me.id) { unread[m.channel] = (unread[m.channel] || 0) + 1; paintSide(); }
      }).on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, function (p) {
        var id = p && p.old && p.old.id; if (!id) return;
        if (msgs.some(function (x) { return x.id === id; })) { msgs = msgs.filter(function (x) { return x.id !== id; }); render(false); }
      }).subscribe();
    } catch (e) {}
  }
})();
