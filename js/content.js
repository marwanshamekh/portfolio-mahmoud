/*
 * Loads projects, experience and certificates from Supabase and renders them
 * into the home page with the same markup the hand-written HTML used, then
 * starts js/app.js so its animations bind to the rendered content.
 *
 * If Supabase is not configured, slow or unreachable, the HTML already in the
 * page is kept as it is.
 */
(function () {
  'use strict';

  var cfg = window.PORTFOLIO_SUPABASE || {};
  var TIMEOUT_MS = 2500;
  var base = document.currentScript ? document.currentScript.src.replace(/js\/content\.js.*$/, '') : '';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fetchTable(table) {
    var url = cfg.url.replace(/\/$/, '') + '/rest/v1/' + table +
      '?select=*&is_visible=eq.true&order=sort_order.asc,created_at.asc';
    return fetch(url, { headers: { apikey: cfg.key, Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error(table + ': HTTP ' + r.status);
      return r.json();
    });
  }

  function tags(list, cls) {
    return (list || []).map(function (t) { return '<span class="' + cls + '">' + esc(t) + '</span>'; }).join('');
  }

  function projectHref(p) {
    return p.legacy_url ? p.legacy_url : 'projects/project.html?slug=' + encodeURIComponent(p.slug);
  }

  function renderProjects(rows) {
    var list = document.getElementById('projectsList');
    if (!list) return;
    list.innerHTML = rows.map(function (p, i) {
      var num = String(i + 1).padStart(2, '0');
      var img = esc(p.image_url || '');
      var top = [p.category, p.year].filter(Boolean).map(function (v, j) {
        return (j ? '<span class="project-row-dot">•</span>' : '') +
          '<span class="' + (p.category && j === 0 ? 'project-row-category' : 'project-row-year') + '">' + esc(v) + '</span>';
      }).join('');
      return '' +
        '<article class="project-row reveal" data-image="' + img + '" data-alt="' + esc(p.title) + '">' +
          '<a href="' + esc(projectHref(p)) + '" class="project-row-link">' +
            '<div class="project-row-left">' +
              '<span class="project-row-num">' + num + '</span>' +
              '<div class="project-row-info">' +
                '<div class="project-row-top">' + top + '</div>' +
                '<h3 class="project-row-title">' + esc(p.title) + '</h3>' +
                (p.summary ? '<p class="project-row-desc">' + esc(p.summary) + '</p>' : '') +
                '<div class="project-row-tags">' + tags(p.tags, 'project-tag') + '</div>' +
              '</div>' +
            '</div>' +
            (img ? '<div class="project-row-mobile-img"><img src="' + img + '" alt="' + esc(p.title) +
              '" loading="lazy" decoding="async" /></div>' : '') +
          '</a>' +
        '</article>';
    }).join('');
  }

  function renderExperience(rows) {
    var stack = document.getElementById('xpStack');
    if (!stack) return;
    stack.innerHTML = rows.map(function (x, i) {
      var end = x.is_current ? 'Present' : (x.end_label || '');
      var date = [x.start_label, end].filter(Boolean).join(' — ');
      var points = (x.points || []).map(function (pt) {
        return '<li class="xp-point"><span class="xp-point-bullet">→</span><span class="xp-point-text">' + esc(pt) + '</span></li>';
      }).join('');
      return '' +
        '<article class="xp-card" id="xpCard' + i + '">' +
          '<div class="xp-card-header">' +
            (x.logo_url ? '<div class="xp-card-logo-wrap"><img src="' + esc(x.logo_url) + '" alt="' +
              esc(x.company || x.title) + '" class="xp-card-logo"></div>' : '') +
            '<h3 class="xp-card-title">' + esc(x.title) + '</h3>' +
            '<div class="xp-card-meta">' +
              (x.company ? '<span class="xp-card-company">' + esc(x.company) + '</span>' : '') +
              (date ? '<span class="xp-card-date">' + esc(date) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="xp-card-body">' +
            (x.description ? '<p class="xp-card-desc">' + esc(x.description) + '</p>' : '') +
            (points ? '<ul class="xp-points">' + points + '</ul>' : '') +
            '<div class="xp-tags">' + tags(x.tags, 'xp-tag') + '</div>' +
          '</div>' +
        '</article>';
    }).join('');
  }

  function renderCertificates(rows) {
    var track = document.querySelector('#certificates .slider-track');
    if (!track) return;
    track.innerHTML = rows.map(function (c) {
      return '' +
        '<div class="cert-card">' +
          '<div class="cert-stripe"></div>' +
          '<div class="cert-image">' +
            (c.image_url ? '<img src="' + esc(c.image_url) + '" alt="' + esc(c.title) + '" loading="lazy" decoding="async">' : '') +
          '</div>' +
          '<div class="cert-content">' +
            '<div class="cert-icon"><i class="fa-solid fa-award"></i></div>' +
            '<div class="cert-info">' +
              (c.issuer ? '<span class="cert-issuer">' + esc(c.issuer) + '</span>' : '') +
              '<h3>' + esc(c.title) + '</h3>' +
              (c.year ? '<span class="cert-year">' + esc(c.year) + '</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function startApp() {
    startApp.done = true;
    window.startPortfolioApp(base + 'js/app.js');
  }

  if (!cfg.url || !cfg.key || !window.fetch) { startApp(); return; }

  var timer = setTimeout(startApp, TIMEOUT_MS);
  Promise.all([fetchTable('projects'), fetchTable('experience'), fetchTable('certificates')])
    .then(function (res) {
      if (startApp.done) return; // too late: app.js already bound to the static HTML
      renderProjects(res[0]);
      renderExperience(res[1]);
      renderCertificates(res[2]);
    })
    .catch(function (err) { console.warn('[content] using built-in content:', err.message); })
    .then(function () { clearTimeout(timer); startApp(); });
})();
