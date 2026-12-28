(function () {
  var $ = function (i) { return document.getElementById(i); };
  var REPO = 'Shyrox24/ordre-medical', API = 'https://api.github.com/repos/' + REPO + '/contents/recettes.json';
  var data = [], ids = [], ready = false;
  var DB = !!(window.OM && window.OM.enabled);
  window.addEventListener('load', function () { ready = true; });

  /* ---------- formulaire ---------- */
  function showMsg(t, bad) {
    var m = $('r-msg'); if (!m) { m = document.createElement('p'); m.id = 'r-msg'; m.setAttribute('role', 'status'); f.parentNode.insertBefore(m, f.nextSibling); }
    m.className = bad ? 'err' : 'ok'; m.textContent = t; m.hidden = false;
  }
  function submitDb(v) {
    var btn = f.querySelector('[type=submit]'); btn.disabled = true;
    var ings = v.ing.split(/\n+/).map(function (x) { return x.replace(/^[-•*\s]+/, '').replace(/^(\d+)\s*[x×]\s*(?=\S)/i, '$1x ').trim(); }).filter(Boolean);
    window.OM.sb.from('recipes').insert({ nom: v.nom, categorie: v.cat, effet: v.effet, description: v.desc || null, ingredients: ings }).then(function (r) {
      btn.disabled = false;
      if (r.error) { showMsg('La recette n’a pas pu être envoyée. Réessaie dans un instant.', true); return; }
      f.reset(); prepForm(); showMsg('Recette envoyée. Elle apparaîtra dans le livre une fois validée.', false);
    });
  }
  function prepForm() {
    var me = window.OM.profile || {}; $('r-aut').value = me.rp_name || ''; $('r-aut').readOnly = true; $('r-date').parentNode.style.display = 'none';
  }

  var f = $('rf');
  if (f) {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n };
    var today = p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
    $('r-date').value = today;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = { nom: $('r-nom').value.trim(), cat: $('r-cat').value, effet: $('r-effet').value.trim(), desc: $('r-desc').value.trim(),
        ing: $('r-ing').value.trim(), aut: $('r-aut').value.trim(), date: $('r-date').value.trim() };
      if (!v.nom || !v.cat || !v.effet || !v.ing || !v.aut) { $('r-err').hidden = false; return; }
      $('r-err').hidden = true;
      if (DB) { submitDb(v); return; }
      var l = v.ing.split(/\n+/).map(function (x) { return x.replace(/^[-•*\s]+/, '').trim(); }).filter(Boolean).map(function (x) { return '- ' + x; }).join('\n');
      $('r-out').value = '**Recette : ' + v.nom + '**\nCatégorie : ' + (window.OM && window.OM.cat1 ? window.OM.cat1(v.cat) : v.cat) + '\nEffet : ' + v.effet + (v.desc ? '\nDescription : ' + v.desc : '') +
        '\n\n**Ingrédients**\n' + l + '\n\nAuteur : ' + v.aut + (v.date ? '\nDate : ' + v.date : '');
      $('r-box').hidden = false; $('r-ok').hidden = true;
      $('r-box').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    $('r-rst').addEventListener('click', function () {
      setTimeout(function () { $('r-box').hidden = true; $('r-err').hidden = true; $('r-date').value = today; }, 0);
    });
    $('r-copy').addEventListener('click', function () {
      var o = $('r-out'), ok = function () { $('r-ok').hidden = false; };
      function fb() { o.focus(); o.select(); try { document.execCommand('copy'); ok(); } catch (e) {} }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(o.value).then(ok, fb); else fb();
    });

    /* ---------- lecture d'une capture du livre (tout se fait dans le navigateur, la photo n'est pas envoyée) ---------- */
    var inImg = $('r-img');
    if (inImg) {
      var TJS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', wk = null, busy = false;
      /*SCAN-PARSE-START*/
      var scanClean = function (t) { return (t || '').replace(/[\s|]+/g, ' ').replace(/^[\s|\[\]\-•*]+/, '').trim(); };
      var scanCap = function (t) { t = (t || '').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
      var scanMed = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : 0; };
      function scanIng(l) {
        var w = (l.words || []).filter(function (x) { return x.text && x.text.trim(); });
        if (!w.length) return null;
        var H = Math.min.apply(null, w.filter(function (x) { return x.text.length >= 3 && x.confidence >= 50; }).map(function (x) { return x.bbox.y1 - x.bbox.y0; }));
        if (!isFinite(H)) H = 20;
        while (w.length > 1 && (w[0].text.length < 2 || (w[0].text.length < 3 && w[0].confidence < 60))) w.shift();
        var k = [w[0]], j;
        for (j = 1; j < w.length; j++) { if (w[j].bbox.x0 - w[j - 1].bbox.x1 > 3 * H) break; k.push(w[j]); }
        while (k.length > 1 && k[k.length - 1].confidence < 40) k.pop();
        var name = scanCap(k.map(function (x) { return x.text; }).join(' ').replace(/[\s|.,;:!?]+$/, ''));
        if (name.length < 3) return null;
        return { name: name, x0: k[0].bbox.x0, H: H,
          y0: Math.min.apply(null, k.map(function (x) { return x.bbox.y0; })), y1: Math.max.apply(null, k.map(function (x) { return x.bbox.y1; })) };
      }
      function scanParse(data) {
        var P = (data.paragraphs || []).map(function (p) { return { t: scanClean(p.text), lines: p.lines || [], bbox: p.bbox }; }).filter(function (p) { return p.t; });
        var out = { nom: '', effet: '', desc: '', ings: [], hx: 0 }, s = 0, st = 1, i, p, m;
        P.forEach(function (q, n) { if (!s && /^recette\W*$/i.test(q.t)) s = n + 1; });
        for (i = s; i < P.length; i++) {
          p = P[i];
          if (/^ingr[ée]dients?\W*$/i.test(p.t)) { st = 3; out.hx = p.bbox ? p.bbox.x0 : (p.lines[0] && p.lines[0].bbox ? p.lines[0].bbox.x0 : 0); continue; }
          if (st === 3) {
            if (/^pr[ée]parer\b/i.test(p.t) || /^[«"“]/.test(p.t)) break;
            p.lines.forEach(function (l) { var g = scanIng(l); if (g) out.ings.push(g); });
            continue;
          }
          m = p.t.match(/^effet\s*[—–\-:]*\s*([\s\S]*)$/i);
          if (m) { out.effet = m[1].trim(); st = 2; continue; }
          if (st === 1) { if (!out.nom && /[A-Za-zÀ-ÿ]{3,}/.test(p.t)) out.nom = p.t; continue; }
          out.desc += (out.desc ? ' ' : '') + p.t;
        }
        var hm = scanMed(out.ings.map(function (g) { return g.H; }));
        out.ings.forEach(function (g) { g.H = hm; });
        var low = out.nom.toLowerCase();
        out.nom = scanCap(low);
        out.cat = /seringue/.test(low) ? 'Seringues' : /vaccin/.test(low) ? 'Vaccins' : /protection/.test(low) ? 'Protections' : /infusion/.test(low) ? 'Infusions' : /m[ée]dicament/.test(low) ? 'Médicaments' : '';
        return out;
      }
      /*SCAN-PARSE-END*/
      var say = function (t, bad) { var m = $('r-scanmsg'); m.textContent = t; m.className = bad ? 'err' : 'mut'; m.hidden = !t; };
      var loadLib = function () { return new Promise(function (ok, ko) { if (window.Tesseract) return ok(); var s = document.createElement('script'); s.src = TJS; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); };
      var toCanvas = function (file) {
        return new Promise(function (ok, ko) {
          var url = URL.createObjectURL(file), im = new Image();
          im.onload = function () {
            var k = im.width < 1400 ? Math.min(3, 1400 / im.width) : im.width > 2200 ? 2200 / im.width : 1;
            var c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
            var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
            var d = x.getImageData(0, 0, c.width, c.height), px = d.data, i, g;
            for (i = 0; i < px.length; i += 4) { g = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) | 0; px[i] = px[i + 1] = px[i + 2] = g; }
            x.putImageData(d, 0, 0); URL.revokeObjectURL(url); ok(c);
          };
          im.onerror = function () { URL.revokeObjectURL(url); ko(new Error('image')); };
          im.src = url;
        });
      };
      /* la quantité est dans une petite case à gauche de l'ingrédient : on la découpe et on la lit seule */
      var qtyRuns = function (f) {
        var o = [], s = -1, i;
        for (i = 0; i < f.length; i++) { if (f[i] && s < 0) s = i; if (!f[i] && s >= 0) { o.push([s, i - 1]); s = -1; } }
        if (s >= 0) o.push([s, f.length - 1]); return o;
      };
      var qtyCanvas = function (cv, g, thr, hx, mult) {
        /* D = distance entre le bord gauche de la liste et le début du nom : la case est dans le premier demi D */
        var D = (hx > 0 && g.x0 - hx > 40 ? g.x0 - hx : 9.2 * g.H) * mult, left = hx > 0 && g.x0 - hx > 40 ? hx : g.x0 - 9.2 * g.H;
        var K = 3, M = 30, sx = Math.max(0, left - 0.03 * D), sw = 0.52 * D, cy = (g.y0 + g.y1) / 2, sy = Math.max(0, cy - 0.3 * D), sh = 0.6 * D;
        var w = Math.max(10, Math.round(sw * K)), h = Math.max(10, Math.round(sh * K));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(cv, sx, sy, sw, sh, 0, 0, w, h);
        var px = x.getImageData(0, 0, w, h).data, ink = [], i, j, rc = [], cc = [], d;
        for (i = 0; i < w; i++) cc.push(0);
        for (j = 0; j < h; j++) { rc.push(0); for (i = 0; i < w; i++) { d = px[(j * w + i) * 4] < thr ? 1 : 0; ink.push(d); rc[j] += d; cc[i] += d; } }
        /* on retire le cadre de la case (lignes et colonnes presque pleines), puis ses coins */
        var cols = qtyRuns(cc.map(function (n) { return n > 0.3 * h; })), rows = qtyRuns(rc.map(function (n) { return n > 0.55 * w; }));
        var x1 = 0, x2 = w, y1 = 0, y2 = h;
        if (cols.length >= 2) { x1 = cols[0][1] + 1; x2 = cols[cols.length - 1][0]; }
        if (rows.length >= 2) { y1 = rows[0][1] + 1; y2 = rows[rows.length - 1][0]; }
        if (x2 - x1 < 10 || y2 - y1 < 10) { x1 = Math.round(w * 0.1); x2 = Math.round(w * 0.9); y1 = Math.round(h * 0.15); y2 = Math.round(h * 0.85); }
        var iw = x2 - x1, ih = y2 - y1; x1 += Math.round(iw * 0.15); x2 -= Math.round(iw * 0.15); y1 += Math.round(ih * 0.2); y2 -= Math.round(ih * 0.2);
        var ow = Math.max(4, x2 - x1), oh = Math.max(4, y2 - y1);
        var o = document.createElement('canvas'); o.width = ow + 2 * M; o.height = oh + 2 * M;
        var y = o.getContext('2d'), im = y.createImageData(o.width, o.height), q = im.data, p, on;
        for (p = 0; p < q.length; p += 4) { q[p] = q[p + 1] = q[p + 2] = 255; q[p + 3] = 255; }
        for (j = 0; j < oh; j++) for (i = 0; i < ow; i++) { on = ink[(y1 + j) * w + (x1 + i)]; if (on) { p = ((j + M) * o.width + (i + M)) * 4; q[p] = q[p + 1] = q[p + 2] = 0; } }
        y.putImageData(im, 0, 0); return o;
      };
      var scanRun = function (file) {
        busy = true; inImg.disabled = true; say('Chargement du lecteur… la première fois, cela peut prendre une minute.', false);
        var cv;
        return loadLib().then(function () { return toCanvas(file); }).then(function (c) {
          cv = c;
          return wk ? wk : window.Tesseract.createWorker('fra', 1, { logger: function (m) { if (m.status === 'recognizing text') say('Lecture en cours… ' + Math.round(m.progress * 100) + ' %', false); } });
        }).then(function (w) {
          wk = w; return wk.setParameters({ tessedit_pageseg_mode: '4', tessedit_char_whitelist: '' });
        }).then(function () { return wk.recognize(cv); }).then(function (r) {
          var res = scanParse(r.data), seq = Promise.resolve();
          if (!res.nom && !res.effet && !res.ings.length) throw new Error('vide');
          if (res.ings.length) seq = wk.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'xX×0123456789' });
          res.ings.forEach(function (g) {
            var votes = {};
            [[150, '7', 1], [180, '7', 1], [150, '8', 1], [150, '7', 0.9], [150, '7', 1.1], [180, '7', 0.9], [180, '7', 1.1], [150, '10', 1], [120, '7', 1]].forEach(function (t) {
              seq = seq.then(function () {
                var cvq = qtyCanvas(cv, g, t[0], res.hx, t[2]);
                return wk.setParameters({ tessedit_pageseg_mode: t[1] }).then(function () { return wk.recognize(cvq); }).then(function (q) {
                  var n = (q.data.text || '').replace(/[^0-9]/g, ''); if (n && n.length < 3) votes[n] = (votes[n] || 0) + 1;
                });
              });
            });
            seq = seq.then(function () { var best = 0, bn = 0; Object.keys(votes).forEach(function (k) { if (votes[k] > best) { best = votes[k]; bn = parseInt(k, 10); } }); g.qty = bn; });
          });
          return seq.then(function () { return wk.setParameters({ tessedit_pageseg_mode: '4', tessedit_char_whitelist: '' }); }).then(function () { return res; });
        }).then(function (res) {
          $('r-nom').value = res.nom; $('r-effet').value = res.effet; $('r-desc').value = res.desc;
          $('r-ing').value = res.ings.map(function (g) { return (g.qty ? g.qty + 'x ' : '') + g.name; }).join('\n');
          var sel = $('r-cat'), ph = sel.querySelector('option[value=""]');
          if (res.cat) { if (ph) ph.remove(); sel.value = res.cat; }
          else { if (!ph) { ph = document.createElement('option'); ph.value = ''; ph.textContent = '— Choisis la catégorie —'; sel.insertBefore(ph, sel.firstChild); } sel.value = ''; }
          var miss = res.ings.filter(function (g) { return !g.qty; }).map(function (g) { return g.name; });
          say('Lecture terminée. Relis chaque champ avant d’envoyer' + (res.cat ? '' : ' et choisis la catégorie') + (miss.length ? '. Quantité non lue pour : ' + miss.join(', ') : '') + '.', false);
        }).catch(function (e) {
          say(e && e.message === 'vide' ? 'Je n’ai rien pu lire sur cette image. Essaie avec une capture d’écran plus nette de la page de la recette.' : 'La lecture a échoué. Vérifie ta connexion et réessaie, ou remplis le formulaire à la main.', true);
        }).then(function () { busy = false; inImg.disabled = false; inImg.value = ''; });
      };
      inImg.addEventListener('change', function () { if (inImg.files && inImg.files[0] && !busy) scanRun(inImg.files[0]); });
    }
  }

  /* ---------- recueil ---------- */
  var pgL = $('pgL'); if (!pgL) return;
  var pgR = $('pgR'), q = $('f-q'), c = $('f-c'), NOM = document.body.getAttribute('data-nom') || 'Recueil';
  var ICONS = {}, pages = [], sp = 0, closed = true;
  var SUB = 'Pôle pharmaceutique', TAG = 'Tome unique · Synthèses & préparations';
  var key = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  var single = function () { return window.innerWidth <= 800; };
  function ing(s) {
    var m = /^\s*(?:(\d+)\s*[x×]\s*|[x×]\s*(\d+)\s+|(\d+)\s+)(.+)$/i.exec(s), nm = m ? m[4] : s, ic = ICONS[key(nm)];
    return '<li>' + (m ? '<span class="qty">x' + (m[1] || m[2] || m[3]) + '</span>' : '') +
      (ic ? '<img class="ico" src="' + esc(ic) + '" alt="" loading="lazy">' : '') + '<span class="in">' + esc(nm) + '</span></li>';
  }
  function matches(r) {
    var t = q.value.toLowerCase().trim(), k = c.value, txt = [r.nom, r.effet, r.description || '', (r.ingredients || []).join(' ')].join(' ').toLowerCase();
    return (!k || r.categorie === k) && (!t || txt.indexOf(t) >= 0);
  }
  function build() {
    pages = [{ t: 'toc' }];
    data.forEach(function (r, i) { if (matches(r)) pages.push({ t: 'rec', i: i }); });
  }
  function wrapPg(el) {
    var n = el.querySelector('.pno'), w = document.createElement('div'); w.className = 'pgin';
    while (el.firstChild) w.appendChild(el.firstChild);
    el.appendChild(w); if (n) el.appendChild(n);
  }
  function pageHtml(p, n) {
    if (!p) return '<div class="blankpg"></div>';
    var num = '<div class="pno">' + n + '</div>';
    if (p.t === 'toc') {
      var li = pages.filter(function (x) { return x.t === 'rec'; }).map(function (x, k) {
        var r = data[x.i];
        return '<li><button type="button" class="tl" data-p="' + (k + 1) + '"><span class="tti">' + esc(r.nom) + '</span><span class="dots"></span><span class="tn">' + (k + 2) + '</span><span class="tc">' + esc((window.OM && window.OM.cat1 ? window.OM.cat1(r.categorie) : r.categorie)) + '</span></button></li>';
      }).join('');
      return '<div class="eyebrow">' + esc(NOM) + '</div><h3>Sommaire</h3><div class="orn"></div>' +
        (li ? '<ul class="toc2">' + li + '</ul>' : '<p class="empty">' + (data.length ? 'Aucune recette ne correspond.' : 'Aucune entrée pour le moment.') + '</p>') + num;
    }
    var r = data[p.i];
    return '<div class="eyebrow">Recette</div><h3>' + esc(r.nom) + '</h3><span class="tag">' + esc((window.OM && window.OM.cat1 ? window.OM.cat1(r.categorie) : r.categorie)) + '</span>' +
      '<p class="eff"><span>Effet —</span> ' + esc(r.effet) + '</p>' +
      (r.description ? '<p class="desc">' + esc(r.description) + '</p>' : '') +
      '<h4>Ingrédients</h4><ul class="ing">' + (r.ingredients || []).map(ing).join('') + '</ul>' +
      (r.auteur ? '<p class="by">Consignée par ' + esc(r.auteur) + (r.date ? ' · ' + esc(r.date) : '') + '</p>' : '') +
      num;
  }
  function total() { return single() ? pages.length : Math.ceil(pages.length / 2); }
  function coverHtml() {
    var w = String(NOM).split(' '), t1 = esc(w.shift()), t2 = esc(w.join(' '));
    return '<div class="cv-in"><i class="cv-c a"></i><i class="cv-c b"></i><i class="cv-c c"></i><i class="cv-c d"></i>' +
      '<div class="cv-mid"><div class="cv-rule"></div><h2>' + t1 + (t2 ? '<br>' + t2 : '') + '</h2><div class="cv-rule"></div>' +
      '<p class="cv-sub">' + esc(SUB) + '</p>' +
      '<svg class="cv-ico" viewBox="0 0 40 64" aria-hidden="true"><rect x="12" y="2" width="16" height="9" rx="2"/><path d="M14 11v10l-9 22a9 9 0 0 0 8 13h14a9 9 0 0 0 8-13l-9-22V11"/><path class="fl" d="M8 44h24l3 8a6 6 0 0 1-5 8H10a6 6 0 0 1-5-8z"/></svg>' +
      '<p class="cv-tag">' + esc(TAG) + '</p></div><p class="cv-hint">Cliquer pour ouvrir le registre</p></div>';
  }
  function openCover() { if (!closed) return; closed = false; sp = 0; draw(1); }
  function draw(dir) {
    var bk = $('book'), cv = $('bk-cover');
    if (!cv) { cv = document.createElement('div'); cv.id = 'bk-cover'; cv.className = 'bk-cover'; cv.setAttribute('role', 'button'); cv.setAttribute('tabindex', '0'); cv.setAttribute('aria-label', 'Ouvrir ' + NOM); cv.innerHTML = coverHtml(); bk.insertBefore(cv, bk.firstChild); cv.addEventListener('click', openCover); cv.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCover(); } }); }
    bk.classList.toggle('closed', closed);
    if (closed) { $('bk-prev').disabled = true; $('bk-next').disabled = !pages.length; $('bk-count').textContent = 'Couverture'; return; }
    var n = total(); sp = Math.max(0, Math.min(sp, n - 1)); var s = single();
    var a = s ? sp : sp * 2, b = a + 1;
    pgL.innerHTML = pageHtml(pages[a], a + 1); wrapPg(pgL);
    pgR.innerHTML = s ? '' : pageHtml(pages[b], b + 1); wrapPg(pgR); pgR.hidden = s;
    $('book').classList.toggle('one', s);
    [pgL, pgR].forEach(function (el) { el.classList.remove('flip-n', 'flip-p'); });
    if (dir) { void pgL.offsetWidth; [pgL, pgR].forEach(function (el) { el.classList.add(dir > 0 ? 'flip-n' : 'flip-p'); }); }
    $('bk-prev').disabled = false; $('bk-next').disabled = sp >= n - 1;
    $('bk-count').textContent = s ? 'Page ' + (a + 1) + ' / ' + pages.length : 'Pages ' + (a + 1) + (pages[b] ? ' – ' + (b + 1) : '') + ' / ' + pages.length;
    var first = [pages[a], s ? null : pages[b]].filter(function (x) { return x && x.t === 'rec'; })[0];
    if (ready && first) { try { history.replaceState(null, '', '#' + ids[first.i]); } catch (e) {} }
  }
  function gotoPage(k, dir) { closed = false; sp = single() ? k : Math.floor(k / 2); draw(dir === undefined ? 0 : dir); }
  function render(keepHash) {
    ids = window.omSlugs(data); build(); sp = 0; if (keepHash && location.hash.length > 1) closed = false;
    $('bk-f').hidden = !data.length;
    $('book').classList.toggle('blank', !data.length);
    var k = keepHash ? ids.indexOf(location.hash.slice(1)) : -1;
    if (k >= 0) { q.value = ''; c.value = ''; build(); var pi = pages.findIndex(function (x) { return x.t === 'rec' && x.i === k; }); if (pi >= 0) { closed = false; gotoPage(pi, 0); return; } }
    draw(0);
  }
  function filt() { build(); sp = 0; closed = false; $('rnone').hidden = pages.length > 1 || !data.length; draw(0); }
  $('bk-prev').addEventListener('click', function () { if (closed) return; if (sp > 0) { sp--; draw(-1); } else { closed = true; draw(0); } });
  $('bk-next').addEventListener('click', function () { if (closed) { openCover(); return; } if (sp < total() - 1) { sp++; draw(1); } });
  q.addEventListener('input', filt); c.addEventListener('change', filt);
  $('book').addEventListener('keydown', function (e) {
    if (e.target.id === 'bk-cover') return; if (e.key === 'ArrowLeft') $('bk-prev').click(); else if (e.key === 'ArrowRight') $('bk-next').click();
  });
  $('book').addEventListener('click', function (e) {
    var b = e.target.closest('.tl'); if (b) { gotoPage(+b.getAttribute('data-p'), 1); if (single()) $('book').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  var wasSingle = single();
  window.addEventListener('resize', function () { var s = single(); if (s !== wasSingle) { wasSingle = s; sp = 0; draw(0); } });
  window.addEventListener('hashchange', function () { if (data.length) render(true); });

  var jget = function (u, d) { return fetch(u + '?v=' + Date.now()).then(function (r) { return r.ok ? r.json() : d; }).catch(function () { return d; }); };
  var openBook = function () { document.body.classList.remove('gated'); };
  function gate() {
    var OM = window.OM, p = OM.profile || {}, g = document.createElement('div'); g.className = 'gate';
    var t = { out: ['Réservé aux membres de l’Ordre', 'Connecte-toi avec Discord pour consulter le recueil et proposer tes recettes.', 'Se connecter avec Discord', OM.openLogin],
      'new': ['Un dernier pas', 'Choisis ton nom RP pour envoyer ta demande d’accès.', 'Choisir mon nom RP', OM.openName],
      pending: ['Demande envoyée', 'Ton compte « ' + OM.esc(p.rp_name) + ' » attend la validation du Privaron Espada. Tu pourras entrer dès qu’il l’aura acceptée.', '', null],
      refused: ['Accès refusé', 'Ton accès au recueil n’a pas été accordé. Contacte le Privaron Espada de l’Ordre Médical.', '', null],
      error: ['Connexion indisponible', 'Réessaie dans quelques instants.', '', null] }[OM.state] || ['Réservé aux membres', '', '', null];
    g.innerHTML = '<h3>' + t[0] + '</h3><p>' + t[1] + '</p>' + (t[2] ? '<button type="button" class="btn">' + t[2] + '</button>' : '');
    var b = g.querySelector('button'); if (b) b.addEventListener('click', t[3]);
    var sec = $('book').closest('section'); sec.insertBefore(g, $('bk-f'));
  }
  function loadDb() {
    var OM = window.OM, fr = function (s) { try { return new Date(s).toLocaleDateString('fr-FR'); } catch (e) { return ''; } };
    if (OM.canAddRecipe()) {
      var lead = document.querySelector('#sec-form .lead'); if (lead) lead.textContent = 'Remplis la fiche et envoie-la. Elle apparaîtra dans le livre une fois validée.';
      var box = $('r-box'); if (box) box.remove();
      var rst = $('r-rst'); if (rst) rst.addEventListener('click', function () { setTimeout(prepForm, 0); });
      prepForm();
    } else { var sf = $('sec-form'); if (sf) sf.remove(); }
    Promise.all([OM.sb.from('recipes').select('*').eq('status', 'approved').order('created_at', { ascending: true }), jget('ingredients.json', {})]).then(function (res) {
      var rows = (res[0] && res[0].data) || [];
      data = rows.map(function (r) { return { nom: r.nom, categorie: r.categorie, effet: r.effet, description: r.description || '', ingredients: r.ingredients || [], auteur: r.author_rp || '', date: fr(r.created_at) }; });
      var ORDRE = ['Infusions', 'Médicaments', 'Vaccins', 'Seringues', 'Protections'], rg = function (x) { var n = ORDRE.indexOf(x.categorie); return n < 0 ? 99 : n; };
      data = data.map(function (x, i) { x._i = i; return x; }).sort(function (a, b) { return rg(a) - rg(b) || a._i - b._i; });
      var m = res[1]; Object.keys(m).forEach(function (k) { ICONS[key(k)] = m[k]; });
      render(true);
    });
  }
  if (DB) {
    window.OM.ready.then(function () { if (window.OM.isMember()) { openBook(); loadDb(); } else { gate(); } });
  } else {
    openBook();
    Promise.all([jget('recettes.json', []), jget('ingredients.json', {})]).then(function (res) {
      data = res[0]; var m = res[1]; Object.keys(m).forEach(function (k) { ICONS[key(k)] = m[k]; });
      render(true);
    });
  }
})();
