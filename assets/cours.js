(function () {
  var d = document, root = d.getElementById('crs-root');
  if (!root) return;
  var OM = window.OM;
  function msg(t) { root.innerHTML = '<p class="empty">' + t + '</p>'; }
  if (!OM || !OM.enabled) return msg('Les cours ne sont pas encore disponibles.');
  var esc = OM.esc, courses = [], opened = null, cache = {}, sure = null, busy = false, flash = '', adding = false;
  var BASE = (d.currentScript && d.currentScript.src || '').replace(/[^\/]*$/, '');

  function bar() {
    if (!OM.isAdmin()) return '';
    if (!adding && !busy) return '<div class="crs-bar"><button type="button" class="btn" data-a="add">Ajouter un cours</button>' + (flash ? '<span class="mut">' + esc(flash) + '</span>' : '') + '</div>';
    return '<form class="crs-form" id="crs-f"><h3>Ajouter un cours</h3><label for="crs-t">Titre du cours</label><input id="crs-t" maxlength="120" required' + (busy ? ' disabled' : '') + '>' +
      '<label for="crs-pdf">Fichier PDF</label><input id="crs-pdf" type="file" accept="application/pdf,.pdf" required' + (busy ? ' disabled' : '') + '>' +
      '<p class="mut" id="crs-st" role="status" aria-live="polite">' + (busy ? 'Un instant…' : 'Chaque page du PDF devient une image.') + '</p>' +
      '<div class="acts"><button class="btn" type="submit"' + (busy ? ' disabled' : '') + '>Transformer et ajouter</button> <button class="btn alt" type="button" data-a="cancel"' + (busy ? ' disabled' : '') + '>Annuler</button></div></form>';
  }
  function draw() {
    if (!courses.length) { root.innerHTML = bar() + '<p class="empty">Aucun cours pour le moment.</p>'; return; }
    root.innerHTML = bar() + '<div class="crs-list">' + courses.map(function (c) {
      var on = opened === c.id;
      return '<article class="crs' + (on ? ' on' : '') + '" data-id="' + c.id + '"><button type="button" class="crs-h" data-a="tog" aria-expanded="' + on + '"><b>' + esc(c.title) + '</b><span>' + (on ? 'Fermer' : 'Ouvrir') + '</span></button>' +
        (on ? '<div class="crs-b">' + body(c.id) + (OM.isAdmin() ? '<div class="acts"><button type="button" class="btn alt del' + (sure === c.id ? ' sure' : '') + '" data-a="del">' + (sure === c.id ? 'Confirmer la suppression' : 'Supprimer ce cours') + '</button></div>' : '') + '</div>' : '') + '</article>';
    }).join('') + '</div>';
  }
  function body(id) {
    var pg = cache[id];
    if (pg === 'err') return '<p class="err">Impossible de charger ce cours. Réessaie dans quelques instants.</p>';
    if (!pg) return '<p class="empty">Chargement du cours…</p>';
    if (!pg.length) return '<p class="empty">Ce cours est vide.</p>';
    return pg.map(function (x) { return '<img class="crs-p" loading="lazy" decoding="async" src="' + x.img + '" alt="Page ' + x.n + ' du cours">'; }).join('');
  }
  function load() {
    return OM.sb.from('courses').select('id,title,position').order('position', { ascending: true }).order('id', { ascending: true }).then(function (r) {
      if (r.error) return msg('Impossible de charger les cours. Réessaie dans quelques instants.');
      courses = r.data || []; draw();
    }, function () { msg('Impossible de charger les cours. Réessaie dans quelques instants.'); });
  }
  root.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    var k = a.getAttribute('data-a');
    if (k === 'add') { adding = true; flash = ''; draw(); return; }
    if (k === 'cancel') { adding = false; draw(); return; }
    var card = a.closest('.crs'); if (!card) return;
    var id = Number(card.getAttribute('data-id'));
    if (k === 'del') {
      if (sure !== id) { sure = id; draw(); return; }
      OM.sb.from('courses').delete().eq('id', id).then(function (r) {
        sure = null; opened = null; delete cache[id];
        flash = r.error ? 'Suppression impossible.' : 'Cours supprimé.'; load();
      });
      return;
    }
    if (k !== 'tog') return;
    sure = null; opened = opened === id ? null : id; draw();
    if (opened && !cache[id]) {
      OM.sb.from('course_pages').select('n,img').eq('course_id', id).order('n', { ascending: true }).then(function (r) {
        cache[id] = (r.error || !r.data) ? 'err' : r.data; if (opened === id) draw();
      }, function () { cache[id] = 'err'; if (opened === id) draw(); });
    }
  });

  // PDF -> une image par page, faite dans le navigateur
  var WIDTH = 1400, QUALITY = 0.82;
  function status(t) { var s = d.getElementById('crs-st'); if (s) s.textContent = t; }
  function fail(msgt, cid) {
    var done = function () { busy = false; adding = true; draw(); status(msgt); };
    if (cid) OM.sb.from('courses').delete().eq('id', cid).then(done, done); else done();
  }
  root.addEventListener('submit', function (e) {
    e.preventDefault(); if (busy) return;
    var title = d.getElementById('crs-t').value.trim(), file = d.getElementById('crs-pdf').files[0];
    if (title.length < 2 || !file) return status('Indique un titre et choisis un fichier PDF.');
    busy = true; var tv = title; draw(); d.getElementById('crs-t').value = tv; status('Ouverture du PDF…');
    var cid = null;
    import(BASE + 'pdfjs/pdf.min.mjs').then(function (lib) {
      lib.GlobalWorkerOptions.workerSrc = BASE + 'pdfjs/pdf.worker.min.mjs';
      return file.arrayBuffer().then(function (buf) { return lib.getDocument({ data: buf }).promise; });
    }).then(function (pdf) {
      var total = pdf.numPages, pos = courses.reduce(function (m, c) { return Math.max(m, c.position || 0); }, 0) + 1;
      return OM.sb.from('courses').insert({ title: title, position: pos }).select('id').single().then(function (r) {
        if (r.error || !r.data) throw new Error('course');
        cid = r.data.id;
        var chain = Promise.resolve();
        for (var i = 1; i <= total; i++) (function (n) {
          chain = chain.then(function () {
            status('Page ' + n + ' sur ' + total + '…');
            return pdf.getPage(n).then(function (pg) {
              var sc = WIDTH / pg.getViewport({ scale: 1 }).width, vp = pg.getViewport({ scale: sc });
              var cv = d.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
              var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
              return pg.render({ canvasContext: cx, viewport: vp }).promise.then(function () {
                var img = cv.toDataURL('image/jpeg', QUALITY); cv.width = cv.height = 0;
                return OM.sb.from('course_pages').insert({ course_id: cid, n: n, img: img });
              }).then(function (r2) { if (r2 && r2.error) throw new Error('page'); });
            });
          });
        })(i);
        return chain.then(function () { return total; });
      });
    }).then(function (total) {
      busy = false; adding = false; flash = 'Cours « ' + title + ' » ajouté (' + total + ' page' + (total > 1 ? 's' : '') + ').'; delete cache[cid]; load();
    }).catch(function (err) {
      fail(err && err.message === 'course' ? 'Impossible d’ajouter le cours. Vérifie que la partie 9 de Supabase a été lancée.' : err && err.message === 'page' ? 'Une page n’a pas pu être enregistrée. Le cours a été annulé, réessaie.' : 'Ce fichier PDF n’a pas pu être lu.', cid);
    });
  });
  OM.ready.then(function () {
    if (!OM.isMember()) return;
    if (!OM.canSeeCourses()) { root.innerHTML = '<div class="gate" style="margin:20px 0"><h3>Page réservée</h3><p>Les cours sont réservés à la Direction de l’Ordre et aux formateurs.</p></div>'; return; }
    load();
  });
})();
