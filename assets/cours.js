(function () {
  var d = document, root = d.getElementById('crs-root');
  if (!root) return;
  var OM = window.OM;
  function msg(t) { root.innerHTML = '<p class="empty">' + t + '</p>'; }
  if (!OM || !OM.enabled) return msg('Les cours ne sont pas encore disponibles.');
  var esc = OM.esc, courses = [], opened = null, cache = {};

  function draw() {
    if (!courses.length) { root.innerHTML = '<p class="empty">Aucun cours pour le moment.</p>'; return; }
    root.innerHTML = '<div class="crs-list">' + courses.map(function (c) {
      var on = opened === c.id;
      return '<article class="crs' + (on ? ' on' : '') + '" data-id="' + c.id + '"><button type="button" class="crs-h" data-a="tog" aria-expanded="' + on + '"><b>' + esc(c.title) + '</b><span>' + (on ? 'Fermer' : 'Ouvrir') + '</span></button>' +
        (on ? '<div class="crs-b">' + body(c.id) + '</div>' : '') + '</article>';
    }).join('') + '</div>';
  }
  function body(id) {
    var pg = cache[id];
    if (pg === 'err') return '<p class="err">Impossible de charger ce cours. Réessaie dans quelques instants.</p>';
    if (!pg) return '<p class="empty">Chargement du cours…</p>';
    if (!pg.length) return '<p class="empty">Ce cours est vide.</p>';
    return pg.map(function (x) { return '<img class="crs-p" loading="lazy" decoding="async" src="' + x.img + '" alt="Page ' + x.n + ' du cours">'; }).join('');
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a=tog]'); if (!b) return;
    var id = Number(b.closest('.crs').getAttribute('data-id'));
    opened = opened === id ? null : id; draw();
    if (opened && !cache[id]) {
      OM.sb.from('course_pages').select('n,img').eq('course_id', id).order('n', { ascending: true }).then(function (r) {
        cache[id] = (r.error || !r.data) ? 'err' : r.data; if (opened === id) draw();
      }, function () { cache[id] = 'err'; if (opened === id) draw(); });
    }
  });
  OM.ready.then(function () {
    if (!OM.isMember()) return;
    if (!OM.canSeeCourses()) { root.innerHTML = '<div class="gate" style="margin:20px 0"><h3>Page réservée</h3><p>Les cours sont réservés à la Direction de l’Ordre et aux formateurs.</p></div>'; return; }
    OM.sb.from('courses').select('id,title,position').order('position', { ascending: true }).order('id', { ascending: true }).then(function (r) {
      if (r.error) return msg('Impossible de charger les cours. Réessaie dans quelques instants.');
      courses = r.data || []; draw();
    }, function () { msg('Impossible de charger les cours. Réessaie dans quelques instants.'); });
  });
})();
