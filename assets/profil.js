(function () {
  var d = document, root = d.getElementById('prf-root');
  if (!root) return;
  var OM = window.OM, reqs = [], note = '', kind = 'grade';
  var GRADES = ['Espada', 'Privaron Espada', 'Fraccion Principal', 'Fraccion', 'Menor confirmé', 'Menor', 'Arrancar'];
  var POLES = ['Pôle clinique', 'Pôle psychologique', 'Pôle pharmaceutique', 'Pôle spirituel', 'Pôle d’intervention'];
  var RESP = ['resp_clinique', 'resp_psychologique', 'resp_pharmaceutique', 'resp_spirituel', 'resp_intervention'];
  var ST = { pending: ['En attente', 'w'], approved: ['Acceptée', 'ok'], refused: ['Refusée', 'no'] };
  function fr(s) { try { return new Date(s).toLocaleDateString('fr-FR'); } catch (e) { return ''; } }
  if (!OM || !OM.enabled) { root.innerHTML = '<p class="empty">Cette page n’est pas encore disponible.</p>'; return; }
  OM.ready.then(function () { if (OM.isMember()) load(); });
  function load() {
    OM.sb.from('requests').select('*').eq('user_id', OM.user.id).order('created_at', { ascending: false }).then(function (r) {
      reqs = (r && r.data) || []; draw();
    });
  }
  function opts() {
    var p = OM.profile || {};
    if (kind === 'grade') return GRADES.filter(function (g) { return g !== (p.grade || 'Arrancar'); }).map(function (g) { return [g, g]; });
    if (kind === 'pole') return POLES.filter(function (x) { return (p.poles || []).indexOf(x) < 0; }).map(function (g) { return [g, g]; });
    return RESP.filter(function (x) { return x !== p.role; }).map(function (g) { return [g, OM.roleLabel[g]]; });
  }
  function draw() {
    var p = OM.profile || {}, E = OM.esc;
    var o = opts();
    var h = '<div class="pcard"><div class="prow"><span>Nom RP</span><b>' + E(p.rp_name) + '</b></div><div class="prow"><span>Grade</span><b>' + E(p.grade || 'Arrancar') + '</b></div>' +
      '<div class="prow"><span>Pôles</span><b>' + ((p.poles || []).length ? E(p.poles.join(', ')) : 'Aucun') + '</b></div><div class="prow"><span>Rôle</span><b>' + E(OM.roleLabel[p.role] || p.role) + '</b></div></div>' +
      '<h3 class="asub">Faire une demande</h3><p class="mut">Le Privaron Espada reçoit ta demande et la valide.</p>' +
      '<form id="prf-f" class="pform"><label>Je demande<select id="prf-k"><option value="grade"' + (kind === 'grade' ? ' selected' : '') + '>Un grade</option><option value="pole"' + (kind === 'pole' ? ' selected' : '') + '>À rejoindre un pôle</option><option value="role"' + (kind === 'role' ? ' selected' : '') + '>Un rôle de responsable de pôle</option></select></label>' +
      '<label>Choix<select id="prf-v">' + o.map(function (x) { return '<option value="' + E(x[0]) + '">' + E(x[1]) + '</option>'; }).join('') + '</select></label>' +
      '<button type="submit" class="btn"' + (o.length ? '' : ' disabled') + '>Envoyer la demande</button></form><p class="adm-flash" id="prf-m" role="status" aria-live="polite">' + E(note) + '</p>' +
      '<h3 class="asub">Mes demandes</h3>' + (reqs.length ? reqs.map(function (x) {
        var s = ST[x.status] || ST.pending, what = x.kind === 'grade' ? 'Grade : ' + x.value : x.kind === 'pole' ? 'Rejoindre : ' + x.value : 'Rôle : ' + (OM.roleLabel[x.value] || x.value);
        return '<div class="arow"><div><b>' + E(what) + '</b> <span class="mut">· ' + fr(x.created_at) + '</span></div><div class="aact"><span class="rst ' + s[1] + '">' + s[0] + '</span>' + (x.status === 'pending' ? '<button class="btn alt" data-c="' + x.id + '">Annuler</button>' : '') + '</div></div>';
      }).join('') : '<p class="empty">Tu n’as encore fait aucune demande.</p>');
    root.innerHTML = h;
    d.getElementById('prf-k').addEventListener('change', function (e) { kind = e.target.value; note = ''; draw(); });
    d.getElementById('prf-f').addEventListener('submit', function (e) {
      e.preventDefault(); var v = d.getElementById('prf-v').value; if (!v) return;
      OM.sb.from('requests').insert({ kind: kind, value: v }).then(function (r) {
        if (r && r.error) { note = r.error.code === '23505' ? 'Tu as déjà une demande identique en attente.' : 'La demande n’a pas pu être envoyée. Réessaie dans un instant.'; draw(); return; }
        note = 'Demande envoyée. Elle apparaîtra comme acceptée ou refusée ici.'; load();
      });
    });
    root.querySelectorAll('[data-c]').forEach(function (b) { b.addEventListener('click', function () { OM.sb.from('requests').delete().eq('id', b.getAttribute('data-c')).then(function () { note = 'Demande annulée.'; load(); }); }); });
  }
})();
