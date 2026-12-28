(function () {
  var d = document, root = d.getElementById('ann-root');
  if (!root) return;
  var OM = window.OM;
  var GRADES = ['Espada', 'Privaron Espada', 'Fraccion Principal', 'Fraccion', 'Menor confirmé', 'Menor', 'Arrancar'];
  var POLES = ['Pôle clinique', 'Pôle psychologique', 'Pôle pharmaceutique', 'Pôle spirituel', 'Pôle d’intervention'];
  var PK = { 'Pôle clinique': 'clin', 'Pôle psychologique': 'psy', 'Pôle pharmaceutique': 'pha', 'Pôle spirituel': 'spi', 'Pôle d’intervention': 'int' };
  var RK = { resp_clinique: 'Pôle clinique', resp_psychologique: 'Pôle psychologique', resp_pharmaceutique: 'Pôle pharmaceutique', resp_spirituel: 'Pôle spirituel', resp_intervention: 'Pôle d’intervention' };
  var GK = { 'Espada': 'g1', 'Privaron Espada': 'g2', 'Fraccion Principal': 'g3', 'Fraccion': 'g4', 'Menor confirmé': 'g5', 'Menor': 'g6', 'Arrancar': 'g7' };
  var RS = { resp_clinique: 'Resp. clinique', resp_psychologique: 'Resp. psychologique', resp_pharmaceutique: 'Resp. pharmaceutique', resp_spirituel: 'Resp. spirituel', resp_intervention: 'Resp. intervention' };
  var view = root.getAttribute('data-view') === 'poles' ? 'poles' : 'all';
  var q = '', rows = [];
  function msg(t) { root.innerHTML = '<p class="empty">' + t + '</p>'; }
  if (!OM || !OM.enabled) return msg('L’annuaire n’est pas encore disponible.');
  OM.ready.then(function () {
    if (!OM.isMember()) return;
    OM.sb.from('annuaire').select('*').then(function (r) {
      if (r.error) return msg('L’annuaire n’est pas disponible pour le moment.');
      rows = r.data || []; draw();
    });
  });
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function draw() {
    var tabs = '<nav class="atabs" aria-label="Vues de l’annuaire"><a href="annuaire.html"' + (view === 'all' ? ' class="on" aria-current="page"' : '') + '>Tous les membres</a><a href="annuaire-poles.html"' + (view === 'poles' ? ' class="on" aria-current="page"' : '') + '>Par pôle</a></nav>';
    var bar = tabs + '<div class="afilt"><input id="ann-q" type="search" placeholder="Chercher un nom, un grade ou un pôle" autocomplete="off" value="' + OM.esc(q) + '" aria-label="Chercher dans l’annuaire"></div>';
    var list = rows.filter(function (m) { return !q || norm(m.rp_name + ' ' + m.grade + ' ' + (m.poles || []).join(' ')).indexOf(norm(q)) >= 0; });
    var h = bar;
    if (view === 'poles') {
      var RR = { resp_clinique: 'Pôle clinique', resp_psychologique: 'Pôle psychologique', resp_pharmaceutique: 'Pôle pharmaceutique', resp_spirituel: 'Pôle spirituel', resp_intervention: 'Pôle d’intervention' };
      var secs = POLES.map(function (p) { return { name: p, key: PK[p], list: list.filter(function (m) { return (m.poles || []).indexOf(p) >= 0; }) }; });
      secs.push({ name: 'Aucun pôle', key: 'x', list: list.filter(function (m) { return !(m.poles || []).length; }) });
      secs.forEach(function (S) {
        if (!S.list.length) return;
        S.list.sort(function (a, b) {
          var ra = RR[a.role] === S.name ? 0 : 1, rb = RR[b.role] === S.name ? 0 : 1;
          if (ra !== rb) return ra - rb;
          var ga = GRADES.indexOf(a.grade || 'Arrancar'), gb = GRADES.indexOf(b.grade || 'Arrancar');
          if (ga !== gb) return ga - gb;
          return a.rp_name.localeCompare(b.rp_name, 'fr');
        });
        h += '<h2 class="ag ap p-' + S.key + '"><i class="pdot"></i>' + OM.esc(S.name) + ' <span>' + S.list.length + '</span></h2><div class="agrid">' + S.list.map(function (m) {
          var rp = (RR[m.role] === S.name ? '<span class="rpast p-' + S.key + '">Responsable</span>' : '') + (m.is_formateur === true ? '<span class="rpast">Formateur</span>' : '');
          return '<div class="mcard"><b>' + OM.esc(m.rp_name) + '</b><span class="gpast ' + (GK[m.grade || 'Arrancar'] || 'g7') + '">' + OM.esc(m.grade || 'Arrancar') + '</span>' + rp + '</div>';
        }).join('') + '</div>';
      });
      if (!list.length) h += '<p class="empty">Aucun membre trouvé.</p>';
      root.innerHTML = h;
      bind();
      return;
    }
    GRADES.forEach(function (g) {
      var L = list.filter(function (m) { return (m.grade || 'Arrancar') === g; }).sort(function (a, b) { return a.rp_name.localeCompare(b.rp_name, 'fr'); });
      if (!L.length) return;
      h += '<h2 class="ag">' + OM.esc(g) + ' <span>' + L.length + '</span></h2><div class="agrid">' + L.map(function (m) {
        var tags = (m.poles || []).slice().sort(function (a, b) { return POLES.indexOf(a) - POLES.indexOf(b); }).map(function (p) { return '<span class="ptag p-' + (PK[p] || 'x') + '">' + OM.esc(p) + '</span>'; }).join('');
        var rp = (m.is_formateur === true ? '<span class="rpast">Formateur</span>' : '') + (RK[m.role] ? '<span class="rpast p-' + PK[RK[m.role]] + '">' + OM.esc(RS[m.role]) + '</span>' : '');
        return '<div class="mcard"><b>' + OM.esc(m.rp_name) + '</b><span class="gpast ' + (GK[m.grade || 'Arrancar'] || 'g7') + '">' + OM.esc(m.grade || 'Arrancar') + '</span>' + rp + (tags ? '<div class="ptags">' + tags + '</div>' : '<div class="ptags"><span class="pnone">Aucun pôle</span></div>') + '</div>';
      }).join('') + '</div>';
    });
    if (!list.length) h += '<p class="empty">Aucun membre trouvé.</p>';
    root.innerHTML = h;
    bind();
  }
  function bind() {
    var i = d.getElementById('ann-q');
    i.addEventListener('input', function () { q = i.value; var pos = i.selectionStart; draw(); var n = d.getElementById('ann-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
  }
})();
