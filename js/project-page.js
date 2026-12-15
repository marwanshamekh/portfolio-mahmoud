/*
 * projects/project.html?slug=...  Renders one project from Supabase with the
 * same markup as the hand-built project pages, then starts js/app.js.
 *
 * sections (jsonb) is a list of:
 *   { label, heading, text,
 *     images: [{ url, caption }],
 *     video:  { url, poster, caption },
 *     cards:  [{ title, text, chips: [], code }] }
 */
(function () {
  'use strict';

  var cfg = window.PORTFOLIO_SUPABASE || {};
  var root = document.getElementById('pjRoot');
  var slug = new URLSearchParams(location.search).get('slug') || '';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // Paths saved for the home page ("assets/...") need "../" from projects/.
  function src(u) {
    if (!u) return '';
    return /^(https?:)?\/\//.test(u) || u.charAt(0) === '/' ? u : '../' + u;
  }
  function paragraphs(text, cls) {
    return String(text || '').split(/\n\s*\n/).filter(function (p) { return p.trim(); })
      .map(function (p) { return '<p class="' + cls + '">' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  function chips(list) {
    return list && list.length
      ? '<div class="pj-chips">' + list.map(function (c) { return '<span class="pj-chip">' + esc(c) + '</span>'; }).join('') + '</div>'
      : '';
  }
  // Last word gets the accent colour, as on the hand-built pages.
  function titleHtml(t) {
    var words = String(t || '').trim().split(/\s+/);
    if (words.length < 2) return esc(t);
    var last = words.pop();
    return esc(words.join(' ')) + ' <span>' + esc(last) + '</span>';
  }

  function figure(img) {
    return '<figure class="pj-fig dark"><img src="' + esc(src(img.url)) + '" alt="' + esc(img.caption || '') +
      '" loading="lazy" decoding="async" />' + (img.caption ? '<figcaption>' + esc(img.caption) + '</figcaption>' : '') + '</figure>';
  }

  function section(s) {
    var images = (s.images || []).filter(function (i) { return i && i.url; });
    var cards = (s.cards || []).filter(function (c) { return c && (c.title || c.text || (c.chips && c.chips.length) || c.code); });
    var html = '<section class="pj-section"><div class="container">';
    if (s.label) html += '<div class="pj-label">' + esc(s.label) + '</div>';
    if (s.heading) html += '<h2 class="pj-h2">' + esc(s.heading) + '</h2>';
    html += paragraphs(s.text, 'pj-text');
    if (s.video && s.video.url) {
      html += '<figure class="pj-fig dark" style="margin-top:2rem"><video class="pj-video" src="' + esc(src(s.video.url)) + '"' +
        (s.video.poster ? ' poster="' + esc(src(s.video.poster)) + '"' : '') +
        ' autoplay muted loop playsinline preload="metadata"></video>' +
        (s.video.caption ? '<figcaption>' + esc(s.video.caption) + '</figcaption>' : '') + '</figure>';
    }
    if (images.length === 1) html += '<div style="margin-top:2rem">' + figure(images[0]) + '</div>';
    else if (images.length > 1) html += '<div class="pj-figs" style="margin-top:2rem">' + images.map(figure).join('') + '</div>';
    if (cards.length) {
      html += '<div class="pj-grid">' + cards.map(function (c) {
        return '<div class="pj-card">' + (c.title ? '<h3>' + esc(c.title) + '</h3>' : '') + paragraphs(c.text, '') +
          chips(c.chips) + (c.code ? '<div class="pj-code" style="margin-top:1rem">' + esc(c.code) + '</div>' : '') + '</div>';
      }).join('') + '</div>';
    }
    return html + '</div></section>';
  }

  function render(p) {
    var title = p.detail_title || p.title;
    document.title = title + ' | Mahmoud Shamekh';
    var desc = document.querySelector('meta[name="description"]');
    if (desc && (p.lead || p.summary)) desc.setAttribute('content', p.lead || p.summary);

    var meta = [p.category, p.year].filter(Boolean)
      .map(function (v) { return '<span>' + esc(v) + '</span>'; }).join('<span class="dot">&bull;</span>');
    var detailTags = p.detail_tags && p.detail_tags.length ? p.detail_tags : (p.tags || []);
    var html = '' +
      '<section class="pj-hero"><div class="container">' +
        (meta ? '<div class="pj-meta">' + meta + '</div>' : '') +
        '<h1 class="pj-title">' + titleHtml(title) + '</h1>' +
        paragraphs(p.lead || p.summary, 'pj-lead') +
        '<div class="pj-tags">' + detailTags.map(function (t) { return '<span class="pj-tag">' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="pj-actions">' +
          (p.github_url ? '<a href="' + esc(p.github_url) + '" target="_blank" rel="noopener noreferrer" class="btn-primary">VIEW ON GITHUB <i class="fa-solid fa-arrow-up-right-from-square"></i></a>' : '') +
          '<a href="../index.html#contact" class="btn-ghost">GET IN TOUCH</a>' +
        '</div>' +
      '</div></section>';
    var cover = p.cover_url || p.image_url;
    if (cover) {
      html += '<section class="pj-cover"><div class="container"><img src="' + esc(src(cover)) + '" alt="' + esc(title) +
        ' project overview" decoding="async" /></div></section>';
    }
    html += (Array.isArray(p.sections) ? p.sections : []).map(section).join('');
    root.innerHTML = html;
  }

  function notFound(msg) {
    document.title = 'Project not found | Mahmoud Shamekh';
    root.innerHTML = '<section class="pj-hero"><div class="container"><h1 class="pj-title">Project <span>not found</span></h1>' +
      '<p class="pj-lead">' + esc(msg) + '</p><div class="pj-actions"><a href="../index.html#projects" class="btn-primary">BACK TO ALL PROJECTS</a></div></div></section>';
  }

  function done() {
    root.removeAttribute('aria-busy');
    window.startPortfolioApp('../js/app.js');
  }

  if (!cfg.url || !cfg.key || !slug) { notFound('This project could not be loaded.'); done(); return; }

  fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/projects?select=*&slug=eq.' + encodeURIComponent(slug) + '&limit=1',
    { headers: { apikey: cfg.key, Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (rows) {
      if (!rows.length) return notFound('This project does not exist or is hidden.');
      // A project with its own hand-built page goes there.
      if (rows[0].legacy_url) { location.replace('../' + rows[0].legacy_url); return; }
      render(rows[0]);
    })
    .catch(function () { notFound('This project could not be loaded. Please try again later.'); })
    .then(done);
})();
