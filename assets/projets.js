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
  var STAT = { propose: 'En attente', accepte: 'Accepté', refuse: 'Refusé' };
  var STATK = ['propose', 'accepte', 'refuse'];
  var PROG = { non_demarre: 'Pas commencé', en_cours: 'En cours', termine: 'Terminé' };
  var PROGK = ['non_demarre', 'en_cours', 'termine'];
  var FILT = [['', 'Tous les statuts'], ['propose', 'En attente'], ['accepte', 'Acceptés'], ['refuse', 'Refusés'], ['en_cours', 'En cours'], ['termine', 'Terminés']];
  var projects = [], votes = {}, comments = {}, me = null, filt = 'tous', stat = '', openC = {}, sure = null, formOpen = false, news = {}, refOpen = false, NEWL = { reponse: 'Nouvelle réponse', decision: 'Nouvelle décision', commentaire: 'Nouveau commentaire', adecider: 'À décider' };
  function msg(t) { root.innerHTML = '<p class="empty">' + t + '</p>'; }
  if (!OM || !OM.enabled) return msg('Les projets ne sont pas encore disponibles.');
  var esc = OM.esc, $ = function (i) { return d.getElementById(i); };

  function pole(k) { return POLES.filter(function (p) { return p.k === k; })[0]; }
  function myPoles() {
    if (OM.isAdmin()) return POLES;
    return POLES.filter(function (p) { return (me.poles || []).indexOf(p.n) >= 0 || me.role === 'resp_' + p.k; });
  }
  function canDecide(p) { return OM.isAdmin() || (p.kind === 'pole' && me.role === 'resp_' + p.pole && p.user_id !== me.id); }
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
      '<select id="prj-st" aria-label="Statut">' + FILT.map(function (f) { return '<option value="' + f[0] + '">' + f[1] + '</option>'; }).join('') + '</select></div>' +
      '<div id="prj-form-box"></div><div id="prj-list" aria-live="polite"><p class="empty">Chargement…</p></div>';
    $('prj-new').addEventListener('click', function () { formOpen = !formOpen; paintForm(); });
    $('prj-st').addEventListener('change', function () { stat = this.value; paintList(); });
    $('prj-fl').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { filt = b.getAttribute('data-f'); paintFilters(); paintList(); } });
    $('prj-list').addEventListener('click', onList);
    $('prj-list').addEventListener('submit', onSubmitList);
    $('prj-list').addEventListener('change', onChangeList);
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
  function focusHash() {
    var m = /^#p(\d+)$/.exec(location.hash || ''); if (!m) return;
    var id = +m[1]; if (!projects.some(function (p) { return p.id === id; })) return;
    if (stat || filt !== 'tous') { stat = ''; filt = 'tous'; if ($('prj-st')) $('prj-st').value = ''; paintFilters(); }
    openC[id] = true; if (projects.some(function (p) { return p.id === id && p.status === 'refuse'; })) refOpen = true; paintList();
    var el = $('p' + id); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 2500); }
  }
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
      OM.prjNews().then(function (x) { news = x.ids || {}; OM.prjSeen(); paintList(); OM.prjBadge(); focusHash(); }, function () { paintList(); });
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
        if (stat && (stat === 'en_cours' || stat === 'termine' ? !(p.status === 'accepte' && p.progress === stat) : p.status !== stat)) return false;
        return true;
      });
      var ref = stat === 'refuse' ? [] : list.filter(function (p) { return p.status === 'refuse'; });
      if (ref.length) list = list.filter(function (p) { return p.status !== 'refuse'; });
      var out = list.length ? list.map(card).join('') : '<p class="empty">' + (projects.length ? (ref.length ? 'Aucun projet en dehors des projets refusés.' : 'Aucun projet ne correspond à ce filtre.') : 'Aucun projet pour le moment. Sois le premier à en proposer un.') + '</p>';
      if (ref.length) out += '<details class="prj-ref"' + (refOpen ? ' open' : '') + '><summary>Projets refusés (' + ref.length + ')</summary>' + ref.map(card).join('') + '</details>';
      $('prj-list').innerHTML = out;
      var dt = $('prj-list').querySelector('.prj-ref');
      if (dt) dt.addEventListener('toggle', function () { refOpen = dt.open; });
    });
  }
  function counts(p) {
    var v = votes[p.id] || [], up = 0, down = 0, mine = 0;
    v.forEach(function (x) { if (x.vote === 1) up++; else down++; if (x.user_id === me.id) mine = x.vote; });
    return { up: up, down: down, mine: mine };
  }
  function unanswered(pid) {
    var cm = comments[pid] || [];
    return cm.filter(function (q) { return q.kind === 'question' && !cm.some(function (a) { return a.kind === 'answer' && a.reply_to === q.id; }); });
  }
  function bubble(x, cls) {
    return '<div class="pcm ' + cls + '"><div class="pcm-h"><b>' + esc(x.rp_name || '') + '</b>' + (cls === 'qst' ? '<em class="qtag">Question</em>' : cls === 'rep' ? '<em class="qtag a">Réponse</em>' : '') + '<span>' + esc(hm(x.created_at)) + '</span>' +
      (OM.isAdmin() ? '<button type="button" class="pcm-x" data-a="delc" data-c="' + x.id + '" title="Supprimer" aria-label="Supprimer ce message">×</button>' : '') + '</div><p>' + esc(x.body) + '</p></div>';
  }
  function thread(p, cm) {
    if (!cm.length) return '<p class="mut">Aucun échange pour le moment.</p>';
    return cm.filter(function (x) { return x.kind !== 'answer'; }).map(function (x) {
      if (x.kind !== 'question') return bubble(x, 'c');
      var ans = cm.filter(function (a) { return a.kind === 'answer' && a.reply_to === x.id; });
      var out = '<div class="qa">' + bubble(x, 'qst') + ans.map(function (a) { return bubble(a, 'rep'); }).join('');
      if (!ans.length) out += p.user_id === me.id
        ? '<form class="pcm-f ans" data-a="ans" data-q="' + x.id + '"><input id="an' + x.id + '" maxlength="500" placeholder="Répondre à cette question" aria-label="Ta réponse" autocomplete="off"><button type="submit" class="btn">Répondre</button></form>'
        : '<p class="mut qw">En attente de la réponse de ' + esc(p.rp_name || 'l’auteur') + '.</p>';
      return out + '</div>';
    }).join('');
  }
  function card(p) {
    var c = counts(p), cm = comments[p.id] || [], isOpen = !!openC[p.id], todo = p.user_id === me.id ? unanswered(p.id).length : 0;
    var h = '<article class="prj" id="p' + p.id + '" data-id="' + p.id + '"><header class="prj-h">' + tag(p) + '<span class="prj-sts"><span class="pst pst-' + p.status + '">' + STAT[p.status] + '</span>' + (p.status === 'accepte' ? '<span class="pst pst-' + (p.progress || 'non_demarre') + '">' + PROG[p.progress || 'non_demarre'] + '</span>' : '') + (todo ? '<span class="pst pst-todo">À répondre (' + todo + ')</span>' : '') + (NEWL[news[p.id]] ? '<span class="pst pst-new">' + NEWL[news[p.id]] + '</span>' : '') + '</span></header>' +
      '<h3>' + esc(p.title) + '</h3><p class="prj-m">Proposé par <b>' + esc(p.rp_name || '') + '</b> · ' + esc(when(p.created_at)) + '</p>' +
      '<p class="prj-b">' + esc(p.body) + '</p>' +
      (p.decision_note ? '<p class="prj-n"><b>Décision :</b> ' + esc(p.decision_note) + '</p>' : '') +
      '<div class="prj-a"><button type="button" class="vt pour' + (c.mine === 1 ? ' on' : '') + '" data-a="vote" data-v="1" aria-pressed="' + (c.mine === 1) + '">Pour <b>' + c.up + '</b></button>' +
      '<button type="button" class="vt contre' + (c.mine === -1 ? ' on' : '') + '" data-a="vote" data-v="-1" aria-pressed="' + (c.mine === -1) + '">Contre <b>' + c.down + '</b></button>' +
      '<button type="button" class="btn alt cbt" data-a="com" aria-expanded="' + isOpen + '">Échanges (' + cm.length + ')</button>' +
      (OM.isAdmin() ? '<button type="button" class="btn alt del' + (sure === p.id ? ' sure' : '') + '" data-a="del">' + (sure === p.id ? 'Confirmer la suppression' : 'Supprimer') + '</button>' : '') + '</div>';
    if (canDecide(p)) {
      var pr = p.progress || 'non_demarre';
      h += '<form class="prj-dec" data-a="dec"><label for="ds' + p.id + '">Décision<select id="ds' + p.id + '" data-a="decsel">' + STATK.map(function (k) { return '<option value="' + k + '"' + (k === p.status ? ' selected' : '') + '>' + STAT[k] + '</option>'; }).join('') + '</select></label>' +
        '<label for="dp' + p.id + '">Avancement<select id="dp' + p.id + '"' + (p.status === 'accepte' ? '' : ' disabled') + '>' + PROGK.map(function (k) { return '<option value="' + k + '"' + (k === pr ? ' selected' : '') + '>' + PROG[k] + '</option>'; }).join('') + '</select></label>' +
        '<label for="dn' + p.id + '">Note (facultatif)<input id="dn' + p.id + '" maxlength="500" value="' + esc(p.decision_note || '') + '" autocomplete="off"></label>' +
        '<button type="submit" class="btn">Enregistrer</button></form>';
    }
    if (isOpen) h += '<div class="prj-c">' + thread(p, cm) + '<form class="pcm-f" data-a="cmt"><input id="cm' + p.id + '" maxlength="500" placeholder="Écrire un commentaire ou une question" aria-label="Ton message" autocomplete="off">' +
      '<button type="submit" class="btn alt" data-k="comment">Commenter</button><button type="submit" class="btn" data-k="question">Poser une question</button></form></div>';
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
  function onChangeList(e) {
    var t = e.target; if (!t || t.getAttribute('data-a') !== 'decsel') return;
    var id = t.id.slice(2), pg = $('dp' + id); if (pg) pg.disabled = t.value !== 'accepte';
  }
  function onSubmitList(e) {
    var f = e.target.closest('form[data-a]'); if (!f) return;
    e.preventDefault();
    var art = f.closest('.prj'), id = +art.getAttribute('data-id'), a = f.getAttribute('data-a');
    if (a === 'dec') {
      var s = $('ds' + id).value, n = $('dn' + id).value.trim(), btn = f.querySelector('button'); btn.disabled = true;
      var pg = s === 'accepte' ? $('dp' + id).value : 'non_demarre';
      OM.sb.from('projects').update({ status: s, progress: pg, decision_note: n || null }).eq('id', id).then(function (r) {
        btn.disabled = false;
        if (r.error) { btn.textContent = 'Échec, réessaie'; return; }
        var p = find(id); p.status = s; p.progress = pg; p.decision_note = n || null; paintList();
      });
    } else if (a === 'cmt') {
      var inp = $('cm' + id), t = inp.value.trim(); if (!t) return;
      var kind = (e.submitter && e.submitter.getAttribute('data-k')) === 'question' ? 'question' : 'comment';
      send(id, inp, { project_id: id, body: t, kind: kind });
    } else if (a === 'ans') {
      var qid = +f.getAttribute('data-q'), ai = $('an' + qid), at = ai.value.trim(); if (!at) return;
      send(id, ai, { project_id: id, body: at, kind: 'answer', reply_to: qid });
    }
  }
  function send(id, inp, row) {
    inp.disabled = true;
    OM.sb.from('project_comments').insert(row).then(function (r) {
      inp.disabled = false;
      if (r.error) { inp.placeholder = 'Le message n’a pas pu être envoyé.'; return; }
      OM.sb.from('project_comments').select('*').eq('project_id', id).order('id', { ascending: true }).then(function (q) {
        comments[id] = (q && q.data) || comments[id] || []; openC[id] = true; paintList(); if (OM.prjBadge) OM.prjBadge(); if ($('cm' + id)) $('cm' + id).focus();
      });
    });
  }
})();
