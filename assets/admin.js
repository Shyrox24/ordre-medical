(function () {
  var d = document, $ = function (i) { return d.getElementById(i); }, root = $('adm-root');
  var GRADES = ['Espada', 'Privaron Espada', 'Fraccion Principal', 'Fraccion', 'Menor confirmé', 'Menor', 'Arrancar'];
  var POLES = ['Pôle clinique', 'Pôle psychologique', 'Pôle pharmaceutique', 'Pôle spirituel', 'Pôle d’intervention'];
  if (!root) return;
  var OM = window.OM, tab = 'req', DATA = { prof: [], rec: [], log: [], req: [] }, msgT = 0, saved = {};
  function esc(s) { return OM.esc(s); }
  function fr(s) { try { return new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return ''; } }
  function say(t, bad) { var m = $('adm-flash'); if (!m) return; m.textContent = t; m.className = 'adm-flash ' + (bad ? 'bad' : 'ok'); clearTimeout(msgT); msgT = setTimeout(function () { m.textContent = ''; m.className = 'adm-flash'; }, 4000); }
  function deny(t, b) { root.innerHTML = '<div class="gate"><h3>' + t + '</h3><p>' + b + '</p></div>'; }
  if (!OM || !OM.enabled) return deny('Direction indisponible', 'La connexion n’est pas encore activée sur ce site.');
  OM.ready.then(function () {
    if (OM.state === 'out') { deny('Direction de l’Ordre', 'Connecte-toi pour accéder à cette page.'); var b = d.createElement('button'); b.className = 'btn'; b.textContent = 'Se connecter avec Discord'; b.onclick = OM.openLogin; root.querySelector('.gate').appendChild(b); return; }
    if (!OM.isResp()) return deny('Accès réservé', 'Cette page est réservée à la Direction de l’Ordre et au responsable du Pôle pharmaceutique.');
    if (!OM.isAdmin()) tab = 'rec';
    load();
  });
  function load() {
    var sb = OM.sb, jobs = [sb.from('recipes').select('*').order('created_at', { ascending: false })];
    if (OM.isAdmin()) { jobs.push(sb.from('profiles').select('*').order('created_at', { ascending: false })); jobs.push(sb.from('access_log').select('*').order('at', { ascending: false }).limit(200)); jobs.push(sb.from('requests').select('*').order('created_at', { ascending: false })); }
    return Promise.all(jobs).then(function (r) {
      DATA.rec = (r[0] && r[0].data) || []; DATA.prof = (r[1] && r[1].data) || []; DATA.log = (r[2] && r[2].data) || []; DATA.req = (r[3] && r[3].data) || [];
      draw();
    });
  }
  function run(p, ok, id) { return p.then(function (r) { if (r && r.error) { say('Action impossible. Réessaie dans un instant.', true); return; } if (id) saved[id] = 1; return load().then(function () { say(ok); }); }); }
  var RESP = ['resp_clinique', 'resp_psychologique', 'resp_pharmaceutique', 'resp_spirituel', 'resp_intervention'];
  function applyReq(id) {
    var rq = DATA.req.filter(function (x) { return String(x.id) === String(id); })[0];
    var p = rq && DATA.prof.filter(function (x) { return x.id === rq.user_id; })[0];
    if (!rq || !p) { say('Demande introuvable. Recharge la page.', true); return; }
    var u = {};
    if (rq.kind === 'grade' && GRADES.indexOf(rq.value) >= 0) u.grade = rq.value;
    else if (rq.kind === 'pole' && POLES.indexOf(rq.value) >= 0) u.poles = (p.poles || []).filter(function (x) { return x !== rq.value; }).concat(rq.value);
    else if (rq.kind === 'role' && RESP.indexOf(rq.value) >= 0) u.role = rq.value;
    else { say('Cette demande ne peut pas être appliquée.', true); return; }
    OM.sb.from('profiles').update(u).eq('id', p.id).then(function (r) {
      if (r && r.error) { say('Action impossible. Réessaie dans un instant.', true); return; }
      return run(OM.sb.from('requests').update({ status: 'approved' }).eq('id', rq.id), 'Demande acceptée et appliquée.', p.id);
    });
  }
  function tabs() {
    var pend = DATA.prof.filter(function (x) { return x.status === 'pending'; }).length + DATA.req.filter(function (x) { return x.status === 'pending'; }).length, prec = DATA.rec.filter(function (x) { return x.status === 'pending'; }).length;
    var T = OM.isAdmin() ? [['req', 'Demandes' + (pend ? ' (' + pend + ')' : '')], ['mem', 'Membres'], ['rec', 'Recettes' + (prec ? ' (' + prec + ')' : '')], ['log', 'Journal']] : [['rec', 'Recettes' + (prec ? ' (' + prec + ')' : '')]];
    return '<div class="atabs" role="tablist">' + T.map(function (t) { return '<button type="button" role="tab" class="atab' + (t[0] === tab ? ' on' : '') + '" data-t="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>'; }).join('') + '</div>';
  }
  function who(p) { return '<b>' + esc(p.rp_name) + '</b>' + (p.discord_name ? ' <span class="mut">Discord : ' + esc(p.discord_name) + '</span>' : '') + ' <span class="mut">· ' + fr(p.created_at) + '</span>'; }
  function panel() {
    var h = '', me = OM.user.id;
    if (tab === 'req') {
      var q = DATA.prof.filter(function (x) { return x.status === 'pending'; });
      h = '<h3 class="asub">Demandes d’accès</h3>' + (q.length ? q.map(function (p) { return '<div class="arow"><div>' + who(p) + '</div><div class="aact"><button class="btn" data-a="ok" data-id="' + esc(p.id) + '">Accepter</button><button class="btn alt" data-a="no" data-id="' + esc(p.id) + '">Refuser</button></div></div>'; }).join('') : '<p class="empty">Aucune demande d’accès en attente.</p>');
      var rq = DATA.req.filter(function (x) { return x.status === 'pending'; });
      var lab = function (x) { return x.kind === 'grade' ? 'le grade <b>' + esc(x.value) + '</b>' : x.kind === 'pole' ? 'à rejoindre le <b>' + esc(x.value) + '</b>' : 'le rôle <b>' + esc(OM.roleLabel[x.value] || x.value) + '</b>'; };
      h += '<h3 class="asub">Demandes de grade, de pôle ou de rôle</h3>' + (rq.length ? rq.map(function (x) { return '<div class="arow"><div><b>' + esc(x.rp_name || '—') + '</b> demande ' + lab(x) + ' <span class="mut">· ' + fr(x.created_at) + '</span></div><div class="aact"><button class="btn" data-a="qok" data-id="' + x.id + '">Accepter</button><button class="btn alt" data-a="qno" data-id="' + x.id + '">Refuser</button></div></div>'; }).join('') : '<p class="empty">Aucune demande en attente.</p>');
    } else if (tab === 'mem') {
      var m = DATA.prof.filter(function (x) { return x.status !== 'pending'; });
      h = m.length ? m.map(function (p) {
        var self = p.id === me, ro = p.status === 'approved' ? '<select data-a="role" data-id="' + esc(p.id) + '" aria-label="Rôle de ' + esc(p.rp_name) + '">' + OM.roleOrder.concat(p.role === 'admin' ? ['admin'] : []).filter(function (r) { return r !== 'responsable' || p.role === 'responsable'; }).map(function (r) { return '<option value="' + r + '"' + (p.role === r ? ' selected' : '') + '>' + OM.roleLabel[r] + '</option>'; }).join('') + '</select>' : '<span class="tagr">Accès refusé</span>';
        var bt = self ? '<span class="mut">C’est toi</span>' : p.status === 'approved' ? '<button class="btn alt" data-a="no" data-id="' + esc(p.id) + '">Retirer l’accès</button>' : '<button class="btn" data-a="ok" data-id="' + esc(p.id) + '">Rétablir</button>';
        var gr = p.status === 'approved' ? '<div class="agp"><label>Grade <select data-a="grade" data-id="' + esc(p.id) + '">' + GRADES.map(function (g) { return '<option' + ((p.grade || 'Arrancar') === g ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></label>' +
          '<div class="apol" data-id="' + esc(p.id) + '">' + POLES.map(function (x) { return '<label class="chk"><input type="checkbox" data-a="pole" value="' + x + '"' + ((p.poles || []).indexOf(x) >= 0 ? ' checked' : '') + '> ' + x + '</label>'; }).join('') + '</div><label class="chk dir"><input type="checkbox" data-a="dir" data-id="' + esc(p.id) + '"' + ((p.is_admin === true || p.role === 'admin') ? ' checked' : '') + (self ? ' disabled' : '') + '> Direction de l’Ordre (accès à la gestion du site)</label><label class="chk dir"><input type="checkbox" data-a="form" data-id="' + esc(p.id) + '"' + (p.is_formateur === true ? ' checked' : '') + '> Formateur (accès à la page Cours)</label></div>' : '';
        var ck = p.status === 'approved' ? ' <span class="okc">✓ Actif</span>' : '';
        var sv = saved[p.id] ? '<div class="saved">✓ Enregistré et actif : grade ' + esc(p.grade || 'Arrancar') + ' · rôle ' + esc(p.role === 'membre' ? 'Membre' : (OM.roleLabel[p.role] || p.role)) + (p.is_admin === true ? ' · Direction de l’Ordre' : '') + (p.is_formateur === true ? ' · Formateur' : '') + ' · ' + ((p.poles || []).length ? esc(p.poles.join(', ')) : 'aucun pôle') + '</div>' : '';
        var vb = p.status === 'approved' ? '<div class="avalid" hidden><span>Modifications pas encore validées</span><div class="aact"><button class="btn" data-a="mval" data-id="' + esc(p.id) + '">Valider</button><button class="btn alt" data-a="mcan" data-id="' + esc(p.id) + '">Annuler</button></div></div>' : '';
        return '<div class="arow" data-mid="' + esc(p.id) + '"><div>' + who(p) + ck + '</div><div class="aact">' + ro + bt + '</div>' + gr + vb + sv + '</div>';
      }).join('') : '<p class="empty">Aucun membre pour le moment.</p>';
    } else if (tab === 'rec') {
      var pr = DATA.rec.filter(function (x) { return x.status === 'pending'; }), ap = DATA.rec.filter(function (x) { return x.status === 'approved'; });
      var card = function (r, pend) {
        return '<div class="arow"><div><b>' + esc(r.nom) + '</b> <span class="mut">' + esc(OM.cat1(r.categorie)) + ' · par ' + esc(r.author_rp || '—') + ' · ' + fr(r.created_at) + '</span><br><span class="mut">Effet : ' + esc(r.effet) + '</span><br><span class="mut">' + (r.ingredients || []).map(esc).join(' · ') + '</span></div><div class="aact">' +
          (pend ? '<button class="btn" data-a="rok" data-id="' + r.id + '">Accepter</button><button class="btn alt" data-a="rdel" data-id="' + r.id + '">Refuser</button>' : '<button class="btn alt" data-a="rdel" data-id="' + r.id + '">Supprimer</button>') + '</div></div>';
      };
      h = '<h3 class="asub">À valider</h3>' + (pr.length ? pr.map(function (r) { return card(r, true); }).join('') : '<p class="empty">Aucune recette en attente.</p>') + '<h3 class="asub">Dans le livre</h3>' + (ap.length ? ap.map(function (r) { return card(r, false); }).join('') : '<p class="empty">Le livre est vide.</p>');
    } else {
      h = DATA.log.length ? '<div class="atable"><table><thead><tr><th>Date</th><th>Nom RP</th><th>Page</th></tr></thead><tbody>' + DATA.log.map(function (l) { return '<tr><td>' + fr(l.at) + '</td><td>' + esc(l.rp_name || '—') + '</td><td>' + esc(l.page || '') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="mut">Les 200 derniers passages.</p>' : '<p class="empty">Aucun passage enregistré.</p>';
    }
    return h;
  }
  function draw() { root.innerHTML = tabs() + '<p class="adm-flash" id="adm-flash" role="status" aria-live="polite"></p><div class="apanel">' + panel() + '</div>'; }
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-t]'); if (t) { tab = t.getAttribute('data-t'); draw(); return; }
    var b = e.target.closest('button[data-a]'); if (!b) return; var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), sb = OM.sb; if (a === 'mcan') { resetCard(b.closest('.arow'), id); return; }
    b.disabled = true;
    if (a === 'mval') saveMember(b.closest('.arow'), id);
    else if (a === 'ok') run(sb.from('profiles').update({ status: 'approved' }).eq('id', id), 'Accès accordé.', id);
    else if (a === 'no') run(sb.from('profiles').update({ status: 'refused' }).eq('id', id), 'Accès retiré.', id);
    else if (a === 'qno') run(sb.from('requests').update({ status: 'refused' }).eq('id', id), 'Demande refusée.');
    else if (a === 'qok') applyReq(id);
    else if (a === 'rok') run(sb.from('recipes').update({ status: 'approved' }).eq('id', id), 'Recette ajoutée au livre.');
    else if (a === 'rdel') run(sb.from('recipes').delete().eq('id', id), 'Recette supprimée.');
  });
  function memberOf(id) { return DATA.prof.filter(function (x) { return x.id === id; })[0]; }
  function readCard(card) {
    var o = { role: card.querySelector('select[data-a=role]').value, grade: card.querySelector('select[data-a=grade]').value,
      poles: [].slice.call(card.querySelectorAll('input[data-a=pole]:checked')).map(function (i) { return i.value; }) }, d = card.querySelector('input[data-a=dir]');
    if (d && !d.disabled) o.is_admin = d.checked;
    var f = card.querySelector('input[data-a=form]'); if (f) o.is_formateur = f.checked;
    return o;
  }
  function same(card, id) {
    var p = memberOf(id), o = readCard(card); if (!p) return true;
    return o.role === p.role && o.grade === (p.grade || 'Arrancar') && o.poles.slice().sort().join('|') === (p.poles || []).slice().sort().join('|') && (o.is_admin === undefined || o.is_admin === (p.is_admin === true || p.role === 'admin')) && (o.is_formateur === undefined || o.is_formateur === (p.is_formateur === true));
  }
  function resetCard(card, id) {
    var p = memberOf(id); if (!card || !p) return;
    card.querySelector('select[data-a=role]').value = p.role; card.querySelector('select[data-a=grade]').value = p.grade || 'Arrancar';
    [].forEach.call(card.querySelectorAll('input[data-a=pole]'), function (i) { i.checked = (p.poles || []).indexOf(i.value) >= 0; });
    var d = card.querySelector('input[data-a=dir]'); if (d) d.checked = p.is_admin === true || p.role === 'admin';
    var f = card.querySelector('input[data-a=form]'); if (f) f.checked = p.is_formateur === true;
    card.querySelector('.avalid').hidden = true; card.classList.remove('dirty'); say('Modifications annulées.');
  }
  function saveMember(card, id) {
    var o = readCard(card), p = memberOf(id);
    if (p && p.role === 'admin' && o.role !== 'admin' && o.is_admin === undefined) o.is_admin = true;
    run(OM.sb.from('profiles').update(o).eq('id', id), 'Modifications validées : elles sont actives sur le site.', id);
  }
  root.addEventListener('change', function (e) {
    var card = e.target.closest('[data-mid]'); if (!card || !e.target.closest('[data-a=role],[data-a=grade],[data-a=pole],[data-a=dir],[data-a=form]')) return;
    var id = card.getAttribute('data-mid'), ch = !same(card, id);
    card.querySelector('.avalid').hidden = !ch; card.classList.toggle('dirty', ch);
    say(ch ? 'Modification pas encore validée : clique sur « Valider » pour l’appliquer.' : '');
  });
})();
