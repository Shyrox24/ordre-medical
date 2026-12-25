(function () {
  var d = document, root = d.getElementById('prj-root');
  if (!root) return;
  var OM = window.OM;
  var POLES = [
    { k: 'clinique', n: 'Pôle clinique', c: '#C0392B' },
    { k: 'psychologique', n: 'Pôle psychologique', c: '#7D5BA6' },
    { k: 'pharmaceutique', n: 'Pôle pharmaceutique', c: '#23707E' },
    { k: 'spirituel', n: 'Pôle spirituel', c: '#C9A24B' },
    { k: 'intervention', n: 'Pôle d’intervention', c: '#C2571A' }
  ];
  var STAT = { propose: 'Proposé', accepte: 'Accepté', en_cours: 'En cours', termine: 'Terminé', refuse: 'Refusé' };
  var STATK = ['propose', 'accepte', 'en_cours', 'termine', 'refuse'];
  var projects = [], votes = {}, comments = {}, me = null, filt = 'tous', stat = '', openC = {}, sure = null, formOpen = false;
  function msg(t) { root.innerHTML = '<p class="empty">' + t + '</p>'; }
  if (!OM || !OM.enabled) return msg('Les projets ne sont pas encore disponibles.');
  var esc = OM.esc, $ = function (i) { return d.getElementById(i); };

  function pole(k) { return POLES.filter(function (p) { return p.k === k; })[0]; }
  function myPoles() {
    if (OM.isAdmin()) return POLES;
    return POLES.filter(function (p) { return (me.poles || []).indexOf(p.n) >= 0 || me.role === 'resp_' + p.k; });
  }
  function canDecide(p) { return OM.isAdmin() || (p.kind === 'pole' && me.role === 'resp_' + p.pole); }
  function when(s) { try { return new Date(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }
  function hm(s) { var t = new Date(s), p = function (n) { return (n < 10 ? '0' : '') + n; }; return t.toLocaleDateString('fr-FR') + ' · ' + p(t.getHours()) + ':' + p(t.getMinutes()); }
  function tag(p) {
    if (p.kind === 'ordre') return '<span class="ptag t-ordre">Pour l’Ordre</span>';
    if (p.kind === 'perso') return '<span class="ptag t-perso">Personnel</span>';
    var o = pole(p.pole) || { n: 'Pôle', c: '#888' };
    return '<span class="ptag" style="--pc:' + o.c + '">' + esc(o.n) + '</span>';
  }

  OM.ready.then(function () {
    if (!OM.isMember()) return;
    me = OM.profile;
    shell(); load();
  });

  function shell() {
    root.innerHTML = '<div class="prj-bar"><button type="button" class="btn" id="prj-new">Proposer un projet</button>' +
      '<div class="prj-fl" id="prj-fl" role="group" aria-label="Filtrer les projets"></div>' +
      '<select id="prj-st" aria-label="Avancement"><option value="">Tous les avancements</option>' + STATK.map(function (k) { return '<option value="' + k + '">' + STAT[k] + '</option>'; }).join('') + '</select></div>' +
      '<div id="prj-form-box"></div><div id="prj-list" aria-live="polite"><p class="empty">Chargement…</p></div>';
    $('prj-new').addEventListener('click', function () { formOpen = !formOpen; paintForm(); });
    $('prj-st').addEventListener('change', function () { stat = this.value; paintList(); });
    $('prj-fl').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { filt = b.getAttribute('data-f'); paintFilters(); paintList(); } });
    $('prj-list').addEventListener('click', onList);
    $('prj-list').addEventListener('submit', onSubmitList);
    paintFilters(); paintForm();
  }
  function paintFilters() {
    var F = [['tous', 'Tous'], ['ordre', 'Pour l’Ordre'], ['pole', 'Mes pôles'], ['perso', 'Personnels']];
    $('prj-fl').innerHTML = F.map(function (f) { return '<button type="button" data-f="' + f[0] + '" class="' + (filt === f[0] ? 'on' : '') + '" aria-pressed="' + (filt === f[0]) + '">' + f[1] + '</button>'; }).join('');
  }

  /* ---------- formulaire ---------- */
  function paintForm() {
    var box = $('prj-form-box');
    if (!formOpen) { box.innerHTML = ''; return; }
    var opts = '<option value="ordre">Pour l’Ordre (visible par tous les membres)</option>';
    myPoles().forEach(function (p) { opts += '<option value="pole:' + p.k + '">Pour le ' + esc(p.n) + ' (visible par ce pôle)</option>'; });
    opts += '<option value="perso">Pour moi-même (visible par moi et la Direction)</option>';
    box.innerHTML = '<form class="prj-form" id="prj-f" novalidate><h3>Proposer un projet</h3>' +
      '<label for="pf-k">Pour qui ?</label><select id="pf-k">' + opts + '</select>' +
      '<label for="pf-t">Titre</label><input id="pf-t" maxlength="100" autocomplete="off" required>' +
      '<label for="pf-b">Décris ton projet</label><textarea id="pf-b" rows="6" maxlength="2000" required></textarea>' +
      '<p class="err" id="pf-err" hidden></p>' +
      '<div class="acts"><button type="submit" class="btn" id="pf-ok">Envoyer le projet</button><button type="button" class="btn alt" id="pf-x">Annuler</button></div></form>';
    $('pf-x').addEventListener('click', function () { formOpen = false; paintForm(); });
    $('prj-f').addEventListener('submit', function (e) {
      e.preventDefault();
      var k = $('pf-k').value, t = $('pf-t').value.trim(), b = $('pf-b').value.trim(), er = $('pf-err');
      if (t.length < 3) { er.textContent = 'Écris un titre d’au moins 3 lettres.'; er.hidden = false; return; }
      if (b.length < 10) { er.textContent = 'Décris ton projet en quelques mots (au moins 10 lettres).'; er.hidden = false; return; }
      er.hidden = true; $('pf-ok').disabled = true;
      var row = { kind: k === 'ordre' || k === 'perso' ? k : 'pole', title: t, body: b };
      if (row.kind === 'pole') row.pole = k.split(':')[1];
      OM.sb.from('projects').insert(row).then(function (r) {
        $('pf-ok').disabled = false;
        if (r.error) { er.textContent = 'Le projet n’a pas pu être envoyé. Réessaie dans un instant.'; er.hidden = false; return; }
        formOpen = false; paintForm(); load();
      });
    });
    $('pf-t').focus();
  }

  /* ---------- données ---------- */
  function load() {
    var sb = OM.sb;
    Promise.all([
      sb.from('projects').select('*').order('id', { ascending: false }).limit(300),
      sb.from('project_votes').select('project_id,user_id,vote'),
      sb.from('project_comments').select('*').order('id', { ascending: true }).limit(1000)
    ]).then(function (r) {
      if (!r[0] || r[0].error) { $('prj-list').innerHTML = '<p class="empty">Les projets ne sont pas disponibles pour le moment.</p>'; return; }
      projects = r[0].data || [];
      votes = {}; ((r[1] && r[1].data) || []).forEach(function (v) { (votes[v.project_id] = votes[v.project_id] || []).push(v); });
      comments = {}; ((r[2] && r[2].data) || []).forEach(function (c) { (comments[c.project_id] = comments[c.project_id] || []).push(c); });
      paintList();
    }, function () { $('prj-list').innerHTML = '<p class="empty">Les projets ne sont pas disponibles pour le moment.</p>'; });
  }

  /* ---------- liste ---------- */
  function keepFocus(fn) {
    var a = d.activeElement, id = a && a.id, sel = null;
    try { if (a && a.selectionStart != null) sel = [a.selectionStart, a.selectionEnd]; } catch (e) {}
    fn();
    if (id && $(id)) { $(id).focus(); try { if (sel) $(id).setSelectionRange(sel[0], sel[1]); } catch (e) {} }
  }
  function paintList() {
    keepFocus(function () {
      var list = projects.filter(function (p) {
        if (filt !== 'tous' && p.kind !== filt) return false;
        if (stat && p.status !== stat) return false;
        return true;
      });
      if (!list.length) {
        $('prj-list').innerHTML = '<p class="empty">' + (projects.length ? 'Aucun projet ne correspond à ce filtre.' : 'Aucun projet pour le moment. Sois le premier à en proposer un.') + '</p>';
        return;
      }
      $('prj-list').innerHTML = list.map(card).join('');
    });
  }
  function counts(p) {
    var v = votes[p.id] || [], up = 0, down = 0, mine = 0;
    v.forEach(function (x) { if (x.vote === 1) up++; else down++; if (x.user_id === me.id) mine = x.vote; });
    return { up: up, down: down, mine: mine };
  }
  function card(p) {
    var c = counts(p), cm = comments[p.id] || [], isOpen = !!openC[p.id];
    var h = '<article class="prj" id="p' + p.id + '" data-id="' + p.id + '"><header class="prj-h">' + tag(p) + '<span class="pst pst-' + p.status + '">' + STAT[p.status] + '</span></header>' +
      '<h3>' + esc(p.title) + '</h3><p class="prj-m">Proposé par <b>' + esc(p.rp_name || '') + '</b> · ' + esc(when(p.created_at)) + '</p>' +
      '<p class="prj-b">' + esc(p.body) + '</p>' +
      (p.decision_note ? '<p class="prj-n"><b>Décision :</b> ' + esc(p.decision_note) + '</p>' : '') +
      '<div class="prj-a"><button type="button" class="vt pour' + (c.mine === 1 ? ' on' : '') + '" data-a="vote" data-v="1" aria-pressed="' + (c.mine === 1) + '">Pour <b>' + c.up + '</b></button>' +
      '<button type="button" class="vt contre' + (c.mine === -1 ? ' on' : '') + '" data-a="vote" data-v="-1" aria-pressed="' + (c.mine === -1) + '">Contre <b>' + c.down + '</b></button>' +
      '<button type="button" class="btn alt cbt" data-a="com" aria-expanded="' + isOpen + '">Commentaires (' + cm.length + ')</button>' +
      (OM.isAdmin() ? '<button type="button" class="btn alt del' + (sure === p.id ? ' sure' : '') + '" data-a="del">' + (sure === p.id ? 'Confirmer la suppression' : 'Supprimer') + '</button>' : '') + '</div>';
    if (canDecide(p)) {
      h += '<form class="prj-dec" data-a="dec"><label for="ds' + p.id + '">Avancement</label><select id="ds' + p.id + '">' + STATK.map(function (k) { return '<option value="' + k + '"' + (k === p.status ? ' selected' : '') + '>' + STAT[k] + '</option>'; }).join('') + '</select>' +
        '<label for="dn' + p.id + '">Note (facultatif)</label><input id="dn' + p.id + '" maxlength="500" value="' + esc(p.decision_note || '') + '" autocomplete="off">' +
        '<button type="submit" class="btn">Enregistrer</button></form>';
    }
    if (isOpen) {
      h += '<div class="prj-c">' + (cm.length ? cm.map(function (x) {
        return '<div class="pcm"><div class="pcm-h"><b>' + esc(x.rp_name || '') + '</b><span>' + esc(hm(x.created_at)) + '</span>' +
          (OM.isAdmin() ? '<button type="button" class="pcm-x" data-a="delc" data-c="' + x.id + '" title="Supprimer ce commentaire" aria-label="Supprimer ce commentaire">×</button>' : '') + '</div><p>' + esc(x.body) + '</p></div>';
      }).join('') : '<p class="mut">Aucun commentaire pour le moment.</p>') +
        '<form class="pcm-f" data-a="cmt"><input id="cm' + p.id + '" maxlength="500" placeholder="Écrire un commentaire" aria-label="Ton commentaire" autocomplete="off"><button type="submit" class="btn">Envoyer</button></form></div>';
    }
    return h + '</article>';
  }

  /* ---------- actions ---------- */
  function find(id) { return projects.filter(function (p) { return p.id === id; })[0]; }
  function onList(e) {
    var b = e.target.closest('[data-a]'); if (!b || b.tagName === 'FORM') return;
    var art = b.closest('.prj'); if (!art) return;
    var id = +art.getAttribute('data-id'), a = b.getAttribute('data-a');
    if (a === 'com') { openC[id] = !openC[id]; paintList(); if (openC[id] && $('cm' + id)) $('cm' + id).focus(); }
    else if (a === 'vote') vote(id, +b.getAttribute('data-v'));
    else if (a === 'del') {
      if (sure !== id) { sure = id; paintList(); setTimeout(function () { if (sure === id) { sure = null; paintList(); } }, 4000); return; }
      OM.sb.from('projects').delete().eq('id', id).then(function (r) { sure = null; if (!r.error) { projects = projects.filter(function (p) { return p.id !== id; }); } paintList(); });
    }
    else if (a === 'delc') {
      var cid = +b.getAttribute('data-c');
      OM.sb.from('project_comments').delete().eq('id', cid).then(function (r) { if (!r.error) { comments[id] = (comments[id] || []).filter(function (x) { return x.id !== cid; }); paintList(); } });
    }
  }
  function vote(id, v) {
    var c = counts(find(id)), arr = votes[id] = (votes[id] || []).filter(function (x) { return x.user_id !== me.id; });
    var done = function (r) { if (r && r.error) load(); else paintList(); };
    if (c.mine === v) { paintList(); OM.sb.from('project_votes').delete().eq('project_id', id).eq('user_id', me.id).then(done); return; }
    arr.push({ project_id: id, user_id: me.id, vote: v }); paintList();
    OM.sb.from('project_votes').upsert({ project_id: id, user_id: me.id, vote: v }, { onConflict: 'project_id,user_id' }).then(done);
  }
  function onSubmitList(e) {
    var f = e.target.closest('form[data-a]'); if (!f) return;
    e.preventDefault();
    var art = f.closest('.prj'), id = +art.getAttribute('data-id'), a = f.getAttribute('data-a');
    if (a === 'dec') {
      var s = $('ds' + id).value, n = $('dn' + id).value.trim(), btn = f.querySelector('button'); btn.disabled = true;
      OM.sb.from('projects').update({ status: s, decision_note: n || null }).eq('id', id).then(function (r) {
        btn.disabled = false;
        if (r.error) { btn.textContent = 'Échec, réessaie'; return; }
        var p = find(id); p.status = s; p.decision_note = n || null; paintList();
      });
    } else if (a === 'cmt') {
      var inp = $('cm' + id), t = inp.value.trim(); if (!t) return;
      inp.disabled = true;
      OM.sb.from('project_comments').insert({ project_id: id, body: t }).then(function (r) {
        inp.disabled = false;
        if (r.error) { inp.placeholder = 'Le commentaire n’a pas pu être envoyé.'; return; }
        OM.sb.from('project_comments').select('*').eq('project_id', id).order('id', { ascending: true }).then(function (q) {
          comments[id] = (q && q.data) || comments[id] || []; openC[id] = true; paintList(); if ($('cm' + id)) $('cm' + id).focus();
        });
      });
    }
  }
})();
