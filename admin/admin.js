/*
 * Portfolio dashboard: sign in, then add / edit / hide / reorder / delete
 * projects, experience and certificates, and upload their images.
 * Talks to Supabase with the public key; the database's RLS policies only
 * let emails listed in public.admin_users write.
 */
(function () {
  'use strict';

  var cfg = window.PORTFOLIO_SUPABASE || {};
  var app = document.getElementById('app');

  /* ---------- tiny helpers ---------- */
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  // Paths saved for the site ("assets/...") are relative to the site root.
  function src(u) {
    if (!u) return '';
    return /^(https?:|blob:|data:)/.test(u) || u.charAt(0) === '/' ? u : '/' + u;
  }
  function slugify(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  }
  function initials(s) {
    return String(s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }
  function ago(iso) {
    if (!iso) return '';
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 30) return Math.floor(s / 86400) + ' d ago';
    return new Date(iso).toLocaleDateString();
  }

  var ICON = {
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
    projects: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M8 13h8"/></svg>',
    experience: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="7" width="17" height="12.5" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17"/></svg>',
    certificates: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="9.5" r="5.5"/><path d="m9 14.3-1.5 6.2L12 18l4.5 2.5-1.5-6.2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7M9 7V4.5h6V7"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m6 15 6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m6 9 6 6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2 2M15 8l2 2"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  };

  /* ---------- content types ---------- */
  var TYPES = {
    projects: {
      label: 'Projects', one: 'project', icon: ICON.projects,
      sub: function (r) { return [r.category, r.year].filter(Boolean).join(' · '); },
      thumb: function (r) { return r.image_url; },
      blank: function () { return { title: '', slug: '', category: '', year: String(new Date().getFullYear()), summary: '', tags: [], image_url: '', detail_title: '', lead: '', detail_tags: [], github_url: '', cover_url: '', sections: [], legacy_url: null, is_visible: true }; },
    },
    experience: {
      label: 'Experience', one: 'experience', icon: ICON.experience,
      sub: function (r) { return r.company || ''; },
      thumb: function (r) { return r.logo_url; },
      blank: function () { return { title: '', company: '', logo_url: '', start_label: '', end_label: '', is_current: false, description: '', points: [], tags: [], is_visible: true }; },
    },
    certificates: {
      label: 'Certificates', one: 'certificate', icon: ICON.certificates,
      sub: function (r) { return r.issuer || ''; },
      thumb: function (r) { return r.image_url; },
      blank: function () { return { title: '', issuer: '', year: String(new Date().getFullYear()), image_url: '', description: '', is_visible: true }; },
    },
  };

  /* ---------- state ---------- */
  var sb = null;
  var state = { user: null, view: 'dashboard', data: { projects: [], experience: [], certificates: [] }, query: '', filter: 'all' };

  /* ---------- toasts & confirm ---------- */
  function toast(msg, isError) {
    var box = $('.toasts') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toasts' }));
    var t = document.createElement('div');
    t.className = 'toast' + (isError ? ' error' : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, isError ? 6000 : 2800);
  }
  function confirmBox(title, text, okLabel) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div');
      ov.className = 'overlay top';
      var m = document.createElement('div');
      m.className = 'modal';
      m.setAttribute('role', 'dialog');
      m.innerHTML = '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="row">' +
        '<button class="btn btn-soft btn-sm" data-no>Cancel</button><button class="btn btn-danger btn-sm" data-yes>' + esc(okLabel || 'Delete') + '</button></div>';
      document.body.append(ov, m);
      function done(v) { ov.remove(); m.remove(); resolve(v); }
      ov.onclick = function () { done(false); };
      $('[data-no]', m).onclick = function () { done(false); };
      $('[data-yes]', m).onclick = function () { done(true); };
      $('[data-yes]', m).focus();
    });
  }
  function fail(err) {
    console.error(err);
    toast((err && err.message) || 'Something went wrong', true);
  }

  /* ---------- auth screens ---------- */
  function brand() {
    return '<span class="brand"><span class="brand-mark">MS</span><span class="brand-name">Shamekh CMS</span></span>';
  }

  function renderLogin(error) {
    app.className = 'auth';
    app.innerHTML = '<div class="auth-card">' + brand() +
      '<h1>Welcome back</h1><p>Sign in to manage the portfolio content.</p>' +
      (error ? '<div class="auth-error" style="margin-bottom:14px">' + esc(error) + '</div>' : '') +
      '<form id="loginForm" novalidate>' +
        '<div class="field"><label for="email">Email</label><input class="input" id="email" type="email" autocomplete="username" required></div>' +
        '<div class="field"><label for="password">Password</label><input class="input" id="password" type="password" autocomplete="current-password" required></div>' +
        '<button class="btn btn-dark btn-block" type="submit">Sign in</button>' +
        '<button class="btn btn-light btn-block btn-sm" type="button" id="forgot">Forgot password?</button>' +
      '</form></div>';
    $('#email').focus();
    $('#loginForm').onsubmit = function (e) {
      e.preventDefault();
      var btn = $('button[type=submit]', e.target);
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" style="border-top-color:#fff"></span>';
      sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#password').value })
        .then(function (res) {
          if (res.error) renderLogin(res.error.message === 'Invalid login credentials' ? 'Wrong email or password.' : res.error.message);
        });
    };
    $('#forgot').onclick = function () { renderForgot($('#email').value.trim()); };
  }

  function renderForgot(email, sent) {
    app.className = 'auth';
    app.innerHTML = '<div class="auth-card">' + brand() +
      '<h1>Reset password</h1>' +
      (sent
        ? '<p>If ' + esc(sent) + ' is an account here, a reset link is on its way. Open it on this device to choose a new password.</p>' +
          '<button class="btn btn-dark btn-block" id="back">Back to sign in</button>'
        : '<p>Enter your email and we will send you a link to choose a new password.</p>' +
          '<form id="forgotForm" novalidate><div class="field"><label for="email">Email</label>' +
          '<input class="input" id="email" type="email" autocomplete="username" required value="' + esc(email || '') + '"></div>' +
          '<button class="btn btn-dark btn-block" type="submit">Send reset link</button>' +
          '<button class="btn btn-light btn-block btn-sm" type="button" id="back">Back to sign in</button></form>') +
      '</div>';
    $('#back').onclick = function () { renderLogin(); };
    var f = $('#forgotForm');
    if (!f) return;
    $('#email').focus();
    f.onsubmit = function (e) {
      e.preventDefault();
      var em = $('#email').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return toast('Please enter a valid email', true);
      var btn = $('button[type=submit]', f);
      btn.disabled = true;
      sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + '/admin/' }).then(function (res) {
        if (res.error) { btn.disabled = false; return fail(res.error); }
        renderForgot(em, em);
      });
    };
  }

  // Set a new password: after a reset link, or from "Change password".
  function renderNewPassword(fromReset) {
    app.className = 'auth';
    app.innerHTML = '<div class="auth-card">' + brand() +
      '<h1>' + (fromReset ? 'Choose a new password' : 'Change password') + '</h1><p>At least 10 characters.</p>' +
      '<form id="pwForm" novalidate>' +
        '<div class="field"><label for="pw1">New password</label><input class="input" id="pw1" type="password" autocomplete="new-password" required minlength="10"></div>' +
        '<div class="field"><label for="pw2">Repeat new password</label><input class="input" id="pw2" type="password" autocomplete="new-password" required minlength="10"></div>' +
        '<button class="btn btn-dark btn-block" type="submit">Save password</button>' +
        (fromReset ? '' : '<button class="btn btn-light btn-block btn-sm" type="button" id="back">Cancel</button>') +
      '</form></div>';
    $('#pw1').focus();
    var back = $('#back');
    if (back) back.onclick = function () { renderShell(); };
    $('#pwForm').onsubmit = function (e) {
      e.preventDefault();
      var a = $('#pw1').value, b = $('#pw2').value;
      if (a.length < 10) return toast('Use at least 10 characters', true);
      if (a !== b) return toast('The two passwords do not match', true);
      var btn = $('button[type=submit]', e.target);
      btn.disabled = true;
      sb.auth.updateUser({ password: a }).then(function (res) {
        btn.disabled = false;
        if (res.error) return fail(res.error);
        toast('Password updated');
        if (fromReset) onSession(res.data && res.data.user ? { user: res.data.user } : null);
        else renderShell();
      });
    };
  }

  function renderNotAdmin() {
    app.className = 'auth';
    app.innerHTML = '<div class="auth-card">' + brand() +
      '<h1>No access</h1><p>' + esc(state.user.email) + ' is signed in but is not an admin of this site.</p>' +
      '<button class="btn btn-dark btn-block" id="out">Sign out</button></div>';
    $('#out').onclick = function () { sb.auth.signOut(); };
  }

  function renderSetup() {
    app.className = 'auth';
    app.innerHTML = '<div class="auth-card">' + brand() +
      '<h1>Not connected</h1><p>Add the Supabase project URL to <span class="mono">js/supabase-config.js</span>.</p></div>';
  }

  /* ---------- data ---------- */
  function loadAll() {
    return Promise.all(Object.keys(TYPES).map(function (t) {
      return sb.from(t).select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true })
        .then(function (res) { if (res.error) throw res.error; state.data[t] = res.data; });
    }));
  }

  function uploadFile(file, folder) {
    var ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    var path = folder + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    return sb.storage.from(cfg.bucket || 'portfolio').upload(path, file, { cacheControl: '31536000', contentType: file.type })
      .then(function (res) {
        if (res.error) throw res.error;
        return sb.storage.from(cfg.bucket || 'portfolio').getPublicUrl(path).data.publicUrl;
      });
  }

  /* ---------- shell ---------- */
  function renderShell() {
    app.className = 'shell';
    var counts = {};
    Object.keys(TYPES).forEach(function (t) { counts[t] = state.data[t].length; });
    var nav = function (id, label, icon, count) {
      return '<button class="nav-item' + (state.view === id ? ' active' : '') + '" data-view="' + id + '">' + icon +
        '<span>' + label + '</span>' + (count != null ? '<span class="count">' + count + '</span>' : '') + '</button>';
    };
    app.innerHTML = '<div class="frame">' +
      '<aside class="side">' + brand() +
        '<div class="nav">' + nav('dashboard', 'Dashboard', ICON.dash) + '</div>' +
        '<div class="side-label">Content</div>' +
        '<div class="nav">' +
          nav('projects', 'Projects', ICON.projects, counts.projects) +
          nav('experience', 'Experience', ICON.experience, counts.experience) +
          nav('certificates', 'Certificates', ICON.certificates, counts.certificates) +
        '</div>' +
        '<div class="side-foot">' +
          '<a class="live-card" href="/" target="_blank" rel="noopener"><span class="dot-icon">' + ICON.arrow + '</span>' +
            '<div><strong>View live site</strong><span>Opens in a new tab</span></div></a>' +
          '<div class="account"><span class="avatar">' + esc(initials(state.user.email)) + '</span>' +
            '<span class="account-email">' + esc(state.user.email) + '</span>' +
            '<button class="icon-btn" id="chpw" title="Change password" aria-label="Change password">' + ICON.key + '</button>' +
            '<button class="icon-btn" id="logout" title="Sign out" aria-label="Sign out">' + ICON.out + '</button></div>' +
        '</div>' +
      '</aside>' +
      '<main class="main" id="main"></main>' +
    '</div>';
    $$('.nav-item', app).forEach(function (b) {
      b.onclick = function () { go(b.getAttribute('data-view')); };
    });
    $('#logout').onclick = function () { sb.auth.signOut(); };
    $('#chpw').onclick = function () { renderNewPassword(false); };
    renderMain();
  }

  function go(view) {
    state.view = view;
    state.query = '';
    state.filter = 'all';
    location.hash = view;
    renderShell();
  }

  function renderMain() {
    var main = $('#main');
    if (state.view === 'dashboard') return renderDashboard(main);
    renderList(main, state.view);
  }

  /* ---------- dashboard ---------- */
  function renderDashboard(main) {
    var stat = function (t) {
      var rows = state.data[t];
      var hidden = rows.filter(function (r) { return !r.is_visible; }).length;
      var pill = { projects: 'pill-lemon', experience: 'pill-grey', certificates: 'pill-green' }[t];
      return '<button class="stat" data-view="' + t + '"><span class="pill ' + pill + '">' + TYPES[t].label + '</span>' +
        '<div class="stat-num">' + rows.length + '</div>' +
        '<div class="stat-sub">' + (hidden ? hidden + ' hidden from the site' : 'All visible on the site') + '</div></button>';
    };
    var recent = [];
    Object.keys(TYPES).forEach(function (t) {
      state.data[t].forEach(function (r) { recent.push({ t: t, r: r }); });
    });
    recent.sort(function (a, b) { return new Date(b.r.updated_at) - new Date(a.r.updated_at); });
    recent = recent.slice(0, 8);

    main.innerHTML = '<div class="topbar"><h1>Dashboard</h1>' +
        '<button class="btn btn-dark" data-add="projects">' + ICON.plus + 'Add project</button></div>' +
      '<div class="stats">' + stat('projects') + stat('experience') + stat('certificates') + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>Recently updated</h2>' +
        '<button class="btn btn-soft btn-sm" data-add="experience">' + ICON.plus + 'Experience</button>' +
        '<button class="btn btn-soft btn-sm" data-add="certificates">' + ICON.plus + 'Certificate</button></div>' +
      (recent.length ? '<table class="table"><thead><tr><th>Item</th><th>Section</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>' +
        recent.map(function (x) {
          return '<tr><td>' + mainCell(x.t, x.r) + '</td><td class="hide-sm">' + TYPES[x.t].label + '</td>' +
            '<td>' + statusPill(x.r) + '</td><td class="hide-sm"><span class="mono">' + esc(ago(x.r.updated_at)) + '</span></td>' +
            '<td><div class="actions"><button class="icon-btn" data-edit="' + x.t + ':' + x.r.id + '" aria-label="Edit">' + ICON.edit + '</button></div></td></tr>';
        }).join('') + '</tbody></table>'
        : '<div class="empty"><strong>Nothing here yet</strong>Add your first project to get started.</div>') +
      '</div>';

    $$('[data-view]', main).forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-view')); }; });
    $$('[data-add]', main).forEach(function (b) { b.onclick = function () { openEditor(b.getAttribute('data-add'), null); }; });
    $$('[data-edit]', main).forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute('data-edit').split(':');
        openEditor(p[0], state.data[p[0]].find(function (r) { return r.id === p[1]; }));
      };
    });
  }

  function mainCell(t, r) {
    var th = TYPES[t].thumb(r);
    return '<div class="cell-main">' +
      (th ? '<img class="thumb" src="' + esc(src(th)) + '" alt="" loading="lazy">' : '<span class="thumb">' + esc(initials(r.title)) + '</span>') +
      '<div><div class="cell-title">' + esc(r.title) + '</div><div class="cell-sub">' + esc(TYPES[t].sub(r)) + '</div></div></div>';
  }
  function statusPill(r) {
    return r.is_visible ? '<span class="pill pill-green">Visible</span>' : '<span class="pill pill-grey">Hidden</span>';
  }

  /* ---------- list view ---------- */
  function renderList(main, t) {
    var T = TYPES[t];
    var all = state.data[t];
    var q = state.query.toLowerCase();
    var rows = all.filter(function (r) {
      if (state.filter === 'visible' && !r.is_visible) return false;
      if (state.filter === 'hidden' && r.is_visible) return false;
      if (!q) return true;
      return JSON.stringify([r.title, T.sub(r), r.tags || [], r.year || '']).toLowerCase().indexOf(q) !== -1;
    });
    var canReorder = !q && state.filter === 'all';

    var extraHead = { projects: '<th>Year</th><th>Tools</th>', experience: '<th>Dates</th><th>Skills</th>', certificates: '<th>Year</th>' }[t];
    var extraCells = function (r) {
      if (t === 'projects') return '<td class="hide-sm">' + esc(r.year || '—') + '</td><td class="hide-sm"><div class="tag-row">' + (r.tags || []).slice(0, 4).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div></td>';
      if (t === 'experience') return '<td class="hide-sm"><span class="mono">' + esc([r.start_label, r.is_current ? 'Present' : r.end_label].filter(Boolean).join(' — ') || '—') + '</span></td><td class="hide-sm"><div class="tag-row">' + (r.tags || []).slice(0, 3).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div></td>';
      return '<td class="hide-sm">' + esc(r.year || '—') + '</td>';
    };
    var filterChip = function (id, label) {
      return '<button class="chip-filter' + (state.filter === id ? ' on' : '') + '" data-filter="' + id + '">Show <b>' + label + '</b></button>';
    };

    main.innerHTML = '<div class="topbar"><h1>' + T.label + '</h1>' +
        '<label class="search">' + ICON.search + '<input id="q" type="search" placeholder="Search ' + T.label.toLowerCase() + '" value="' + esc(state.query) + '"></label>' +
        '<button class="btn btn-dark" id="add">' + ICON.plus + 'Add ' + T.one + '</button></div>' +
      '<div class="panel"><div class="panel-head"><h2>' + all.length + ' ' + (all.length === 1 ? T.one : T.label.toLowerCase()) + '</h2>' +
        filterChip('all', 'All') + filterChip('visible', 'Visible') + filterChip('hidden', 'Hidden') + '</div>' +
      (rows.length
        ? '<table class="table"><thead><tr>' + (canReorder ? '<th style="width:40px"></th>' : '') + '<th>' + (t === 'certificates' ? 'Certificate' : t === 'experience' ? 'Role' : 'Project') + '</th>' + extraHead + '<th>On site</th><th></th></tr></thead><tbody>' +
          rows.map(function (r, i) {
            return '<tr data-id="' + r.id + '">' +
              (canReorder ? '<td><div class="order-btns"><button data-move="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ICON.up + '</button><button data-move="1" aria-label="Move down"' + (i === rows.length - 1 ? ' disabled' : '') + '>' + ICON.down + '</button></div></td>' : '') +
              '<td>' + mainCell(t, r) + '</td>' + extraCells(r) +
              '<td><label class="switch" title="Show on site"><input type="checkbox" data-visible' + (r.is_visible ? ' checked' : '') + ' aria-label="Show on site"><span></span></label></td>' +
              '<td><div class="actions"><button class="icon-btn" data-edit aria-label="Edit">' + ICON.edit + '</button><button class="icon-btn" data-del aria-label="Delete">' + ICON.trash + '</button></div></td></tr>';
          }).join('') + '</tbody></table>'
        : '<div class="empty"><strong>' + (all.length ? 'No matches' : 'No ' + T.label.toLowerCase() + ' yet') + '</strong>' + (all.length ? 'Try another search or filter.' : 'Use “Add ' + T.one + '” to create the first one.') + '</div>') +
      '</div>';

    var qi = $('#q', main);
    qi.oninput = function () {
      state.query = qi.value;
      var pos = qi.selectionStart;
      renderList(main, t);
      var n = $('#q', main); n.focus(); n.setSelectionRange(pos, pos);
    };
    $('#add', main).onclick = function () { openEditor(t, null); };
    $$('[data-filter]', main).forEach(function (b) { b.onclick = function () { state.filter = b.getAttribute('data-filter'); renderList(main, t); }; });

    $$('tbody tr', main).forEach(function (tr) {
      var id = tr.getAttribute('data-id');
      var row = all.find(function (r) { return r.id === id; });
      $('[data-edit]', tr).onclick = function () { openEditor(t, row); };
      $('[data-del]', tr).onclick = function () { removeRow(t, row); };
      $('[data-visible]', tr).onchange = function (e) {
        var v = e.target.checked;
        sb.from(t).update({ is_visible: v }).eq('id', id).select().single().then(function (res) {
          if (res.error) { e.target.checked = !v; return fail(res.error); }
          Object.assign(row, res.data);
          toast(v ? 'Now visible on the site' : 'Hidden from the site');
        });
      };
      $$('[data-move]', tr).forEach(function (b) {
        b.onclick = function () { move(t, id, +b.getAttribute('data-move')); };
      });
    });
  }

  function move(t, id, dir) {
    var rows = state.data[t].slice();
    var i = rows.findIndex(function (r) { return r.id === id; });
    var j = i + dir;
    if (j < 0 || j >= rows.length) return;
    var tmp = rows[i]; rows[i] = rows[j]; rows[j] = tmp;
    state.data[t] = rows;
    renderShell();
    // Rewrite sort_order for rows whose position changed.
    var updates = [];
    rows.forEach(function (r, k) {
      if (r.sort_order !== k + 1) {
        r.sort_order = k + 1;
        updates.push(sb.from(t).update({ sort_order: k + 1 }).eq('id', r.id).then(function (res) { if (res.error) throw res.error; }));
      }
    });
    Promise.all(updates).catch(function (e) { fail(e); loadAll().then(renderShell); });
  }

  function removeRow(t, row) {
    confirmBox('Delete “' + row.title + '”?', 'It will be removed from the site. This cannot be undone.').then(function (ok) {
      if (!ok) return;
      sb.from(t).delete().eq('id', row.id).then(function (res) {
        if (res.error) return fail(res.error);
        state.data[t] = state.data[t].filter(function (r) { return r.id !== row.id; });
        toast('Deleted');
        renderShell();
      });
    });
  }

  /* ---------- form widgets ---------- */
  function field(label, inner, hint) {
    return '<div class="field"><label>' + esc(label) + '</label>' + inner + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</div>';
  }
  function input(name, value, attrs) {
    return '<input class="input" name="' + name + '" value="' + esc(value) + '" ' + (attrs || '') + '>';
  }
  function textarea(name, value, attrs) {
    return '<textarea class="textarea" name="' + name + '" ' + (attrs || '') + '>' + esc(value) + '</textarea>';
  }

  // Tag input: Enter or comma adds a tag. Value lives in el._value.
  function mountTags(el, initial) {
    el.classList.add('tags-input');
    el._value = (initial || []).slice();
    function draw() {
      el.innerHTML = el._value.map(function (v, i) {
        return '<span class="tag">' + esc(v) + '<button type="button" data-i="' + i + '" aria-label="Remove ' + esc(v) + '">×</button></span>';
      }).join('') + '<input type="text" placeholder="' + (el.getAttribute('data-placeholder') || 'Type and press Enter') + '">';
      var inp = $('input', el);
      $$('button', el).forEach(function (b) { b.onclick = function () { el._value.splice(+b.getAttribute('data-i'), 1); draw(); $('input', el).focus(); }; });
      inp.onkeydown = function (e) {
        if ((e.key === 'Enter' || e.key === ',') && inp.value.trim()) {
          e.preventDefault();
          el._value.push(inp.value.trim().replace(/,$/, ''));
          draw();
          $('input', el).focus();
        } else if (e.key === 'Backspace' && !inp.value && el._value.length) {
          el._value.pop(); draw(); $('input', el).focus();
        } else if (e.key === 'Enter') e.preventDefault();
      };
      inp.onblur = function () { if (inp.value.trim()) { el._value.push(inp.value.trim()); draw(); } };
    }
    draw();
  }

  // List input for bullet points. Value lives in el._value.
  function mountList(el, initial) {
    el.classList.add('list-input');
    el._value = (initial || []).slice();
    function draw() {
      el.innerHTML = el._value.map(function (v, i) {
        return '<div class="list-row"><input class="input" data-i="' + i + '" value="' + esc(v) + '">' +
          '<button type="button" class="icon-btn" data-rm="' + i + '" aria-label="Remove point">' + ICON.close + '</button></div>';
      }).join('') + '<button type="button" class="btn btn-soft btn-sm" data-addpt style="justify-self:start">' + ICON.plus + 'Add point</button>';
      $$('input', el).forEach(function (inp) { inp.oninput = function () { el._value[+inp.getAttribute('data-i')] = inp.value; }; });
      $$('[data-rm]', el).forEach(function (b) { b.onclick = function () { el._value.splice(+b.getAttribute('data-rm'), 1); draw(); }; });
      $('[data-addpt]', el).onclick = function () { el._value.push(''); draw(); var all = $$('input', el); all[all.length - 1].focus(); };
    }
    draw();
  }

  // Image drop: upload on choose/drop; value is the public URL in el._value.
  function mountImage(el, initial, folder, accept, onChange) {
    el._value = initial || '';
    var isVideo = accept && accept.indexOf('video') === 0;
    function draw(busy) {
      var v = el._value;
      el.className = 'drop';
      el.innerHTML = (v && !isVideo ? '<img class="drop-preview" src="' + esc(src(v)) + '" alt="">' : '<span class="drop-preview" style="display:grid;place-items:center;color:var(--muted)">' + (busy ? '<span class="spinner"></span>' : (isVideo && v ? '▶' : '+')) + '</span>') +
        '<div class="drop-text">' + (busy ? '<strong>Uploading…</strong>' : v ? '<strong>' + (isVideo ? 'Video set' : 'Image set') + '</strong> · drop a new one to replace<span class="url">' + esc(v) + '</span>' : '<strong>Drop ' + (isVideo ? 'a video' : 'an image') + '</strong> or click to choose<span class="url">' + (isVideo ? 'MP4, up to 10 MB' : 'WEBP, PNG, JPG · up to 10 MB') + '</span>') + '</div>' +
        (v && !busy ? '<div class="btns"><button type="button" class="icon-btn" data-clear aria-label="Remove">' + ICON.close + '</button></div>' : '') +
        (busy ? '' : '<input type="file" accept="' + (accept || 'image/*') + '">');
      var f = $('input[type=file]', el);
      if (f) f.onchange = function () { if (f.files[0]) send(f.files[0]); };
      var c = $('[data-clear]', el);
      if (c) c.onclick = function (e) { e.preventDefault(); el._value = ''; draw(); };
      if (onChange) onChange(el._value);
    }
    function send(file) {
      if (file.size > 10 * 1024 * 1024) return toast('That file is over 10 MB', true);
      draw(true);
      uploadFile(file, folder).then(function (url) { el._value = url; draw(); })
        .catch(function (e) { fail(e); draw(); });
    }
    el.ondragover = function (e) { e.preventDefault(); el.classList.add('over'); };
    el.ondragleave = function () { el.classList.remove('over'); };
    el.ondrop = function (e) { e.preventDefault(); el.classList.remove('over'); if (e.dataTransfer.files[0]) send(e.dataTransfer.files[0]); };
    draw();
  }

  /* ---------- editor drawer ---------- */
  function openEditor(t, row) {
    var T = TYPES[t];
    var isNew = !row;
    var data = JSON.parse(JSON.stringify(row || T.blank()));
    var ov = document.createElement('div');
    ov.className = 'overlay';
    var d = document.createElement('div');
    d.className = 'drawer';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', (isNew ? 'Add ' : 'Edit ') + T.one);
    d.innerHTML = '<div class="drawer-head"><h2>' + (isNew ? 'Add ' + T.one : 'Edit ' + T.one) + '</h2>' +
        '<button class="icon-btn" data-close aria-label="Close">' + ICON.close + '</button></div>' +
      '<form class="drawer-body" novalidate>' + formHtml(t, data) + '</form>' +
      '<div class="drawer-foot"><label class="check"><span class="switch"><input type="checkbox" name="is_visible"' + (data.is_visible ? ' checked' : '') + '><span></span></span>Show on site</label>' +
        '<span class="grow"></span><button class="btn btn-soft" data-close type="button">Cancel</button>' +
        '<button class="btn btn-dark" data-save type="button">' + (isNew ? 'Add ' + T.one : 'Save changes') + '</button></div>';
    document.body.append(ov, d);
    var form = $('form', d);
    mountForm(t, form, data);

    var dirty = false;
    form.addEventListener('input', function () { dirty = true; });
    function close() {
      if (dirty && !window.confirm('Discard your changes?')) return;
      ov.remove(); d.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    ov.onclick = close;
    $$('[data-close]', d).forEach(function (b) { b.onclick = close; });
    var first = $('input.input', form);
    if (first) first.focus();

    $('[data-save]', d).onclick = function () {
      var btn = this;
      var payload;
      try { payload = collect(t, form, data); } catch (err) { return toast(err.message, true); }
      payload.is_visible = $('input[name=is_visible]', d).checked;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" style="border-top-color:#fff"></span>';
      var q;
      if (isNew) {
        payload.sort_order = state.data[t].reduce(function (m, r) { return Math.max(m, r.sort_order || 0); }, 0) + 1;
        q = sb.from(t).insert(payload).select().single();
      } else {
        q = sb.from(t).update(payload).eq('id', row.id).select().single();
      }
      q.then(function (res) {
        if (res.error) {
          btn.disabled = false;
          btn.textContent = isNew ? 'Add ' + T.one : 'Save changes';
          if (res.error.code === '23505') return toast('That URL name (slug) is already used by another project', true);
          return fail(res.error);
        }
        if (isNew) state.data[t].push(res.data);
        else Object.assign(row, res.data);
        dirty = false;
        close();
        toast(isNew ? 'Added' : 'Saved');
        renderShell();
      });
    };
  }

  function formHtml(t, d) {
    if (t === 'certificates') {
      return '<div class="form-section"><h3>Certificate</h3>' +
        field('Certificate image', '<div data-image="image_url"></div>') +
        field('Name', input('title', d.title, 'required placeholder="e.g. PLC Basic Programming"')) +
        '<div class="grid-2">' + field('Issued by', input('issuer', d.issuer, 'placeholder="e.g. NTI"')) +
        field('Year', input('year', d.year, 'placeholder="2025 or 2024/2025"')) + '</div>' +
        field('Description', textarea('description', d.description, 'placeholder="Optional"')) + '</div>';
    }
    if (t === 'experience') {
      return '<div class="form-section"><h3>Role</h3>' +
        field('Logo or image', '<div data-image="logo_url"></div>') +
        field('Title', input('title', d.title, 'required placeholder="e.g. Body Team Engineer"')) +
        field('Company / organization', input('company', d.company, 'placeholder="e.g. Shoubra Racing Team"')) +
        '<div class="grid-2">' + field('From', input('start_label', d.start_label, 'placeholder="Oct 2024"')) +
        field('To', input('end_label', d.end_label, 'placeholder="Sep 2025"' + (d.is_current ? ' disabled' : ''))) + '</div>' +
        '<label class="check" style="margin:-2px 0 14px"><span class="switch"><input type="checkbox" name="is_current"' + (d.is_current ? ' checked' : '') + '><span></span></span>I still work here (shows “Present”)</label>' +
        '</div><div class="form-section"><h3>Details</h3>' +
        field('Description', textarea('description', d.description)) +
        '<div class="field"><span class="field-label">Key points</span><div data-list="points"></div></div>' +
        '<div class="field"><span class="field-label">Skills</span><div data-tags="tags"></div></div></div>';
    }
    // projects
    var legacy = d.legacy_url
      ? '<div class="notice"><p>This project opens its own hand-built page (<span class="mono">' + esc(d.legacy_url) + '</span>), so the detail fields below are not shown on the site.</p>' +
        '<button type="button" class="btn btn-light btn-sm" data-unlegacy>Use these fields instead</button></div>'
      : '';
    return '<div class="form-section"><h3>On the home page</h3>' +
        field('Image (shown on hover)', '<div data-image="image_url"></div>') +
        field('Title', input('title', d.title, 'required placeholder="e.g. BALL & BEAM CONTROL"')) +
        '<div class="grid-2">' + field('Category', input('category', d.category, 'placeholder="e.g. Robotics & AI"')) +
        field('Year', input('year', d.year)) + '</div>' +
        field('Short description', textarea('summary', d.summary, 'style="min-height:72px"')) +
        '<div class="field"><span class="field-label">Tools</span><div data-tags="tags"></div></div>' +
      '</div>' +
      '<div class="form-section"><h3>Project page</h3>' + legacy +
        field('Page address', input('slug', d.slug, 'required placeholder="ball-and-beam-control"'), 'Lowercase words and dashes. The page opens at projects/project.html?slug=…') +
        field('Page title', input('detail_title', d.detail_title, 'placeholder="Defaults to the title above"'), 'The last word is shown in yellow.') +
        field('Intro paragraph', textarea('lead', d.lead, 'placeholder="Defaults to the short description"')) +
        '<div class="field"><span class="field-label">Page tags</span><div data-tags="detail_tags" data-placeholder="Defaults to the tools above"></div></div>' +
        field('GitHub link', input('github_url', d.github_url, 'type="url" placeholder="https://github.com/…"')) +
        field('Cover image', '<div data-image="cover_url"></div>', 'Defaults to the home page image.') +
      '</div>' +
      '<div class="form-section"><h3>Page sections</h3><div data-sections></div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-addsec>' + ICON.plus + 'Add section</button></div>';
  }

  function mountForm(t, form, d) {
    var folder = t;
    $$('[data-image]', form).forEach(function (el) { mountImage(el, d[el.getAttribute('data-image')], folder); });
    $$('[data-tags]', form).forEach(function (el) { mountTags(el, d[el.getAttribute('data-tags')]); });
    $$('[data-list]', form).forEach(function (el) { mountList(el, d[el.getAttribute('data-list')]); });

    if (t === 'experience') {
      var cur = $('input[name=is_current]', form);
      cur.onchange = function () { $('input[name=end_label]', form).disabled = cur.checked; };
    }
    if (t === 'projects') {
      var slug = $('input[name=slug]', form);
      var title = $('input[name=title]', form);
      var slugTouched = !!d.slug;
      slug.oninput = function () { slugTouched = true; };
      title.addEventListener('input', function () { if (!slugTouched) slug.value = slugify(title.value); });
      var ul = $('[data-unlegacy]', form);
      if (ul) ul.onclick = function () { d.legacy_url = null; ul.closest('.notice').remove(); form.dispatchEvent(new Event('input')); };
      mountSections($('[data-sections]', form), d.sections || [], form);
    }
  }

  /* project page sections */
  function mountSections(box, sections, form) {
    box._value = sections.map(normalizeSection);
    function draw() {
      box.innerHTML = box._value.map(function (s, i) {
        return '<div class="block" data-sec="' + i + '"><div class="block-head"><strong>Section ' + (i + 1) + '</strong>' +
          '<button type="button" class="icon-btn" data-mv="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ICON.up + '</button>' +
          '<button type="button" class="icon-btn" data-mv="1" aria-label="Move down"' + (i === box._value.length - 1 ? ' disabled' : '') + '>' + ICON.down + '</button>' +
          '<button type="button" class="icon-btn" data-rm aria-label="Remove section">' + ICON.trash + '</button></div>' +
          '<div class="grid-2">' + field('Small label', '<input class="input" data-k="label" value="' + esc(s.label) + '" placeholder="e.g. The goal">') +
          field('Heading', '<input class="input" data-k="heading" value="' + esc(s.heading) + '" placeholder="e.g. Fast, but never lost">') + '</div>' +
          field('Text', '<textarea class="textarea" data-k="text" placeholder="Leave an empty line between paragraphs">' + esc(s.text) + '</textarea>') +
          '<div class="field"><span class="field-label">Images</span><div data-imgs></div>' +
            '<button type="button" class="btn btn-light btn-sm" data-addimg style="justify-self:start">' + ICON.plus + 'Add image</button></div>' +
          '<div class="field"><span class="field-label">Video (optional)</span><div data-video></div>' +
            '<input class="input" data-k="video_caption" value="' + esc(s.video.caption) + '" placeholder="Video caption"></div>' +
          '<div class="field"><span class="field-label">Cards</span><div data-cards></div>' +
            '<button type="button" class="btn btn-light btn-sm" data-addcard style="justify-self:start">' + ICON.plus + 'Add card</button></div>' +
        '</div>';
      }).join('') || '<p class="hint" style="color:var(--muted);margin:0 0 12px">No sections yet. Each section is a block on the project page: a heading, text, images and cards.</p>';

      $$('[data-sec]', box).forEach(function (el) {
        var i = +el.getAttribute('data-sec');
        var s = box._value[i];
        $$('[data-k]', el).forEach(function (inp) {
          if (inp.closest('[data-cards]') || inp.closest('[data-imgs]')) return;
          inp.oninput = function () {
            var k = inp.getAttribute('data-k');
            if (k === 'video_caption') s.video.caption = inp.value; else s[k] = inp.value;
          };
        });
        $('[data-rm]', el).onclick = function () { box._value.splice(i, 1); draw(); form.dispatchEvent(new Event('input')); };
        $$('[data-mv]', el).forEach(function (b) {
          b.onclick = function () {
            var j = i + +b.getAttribute('data-mv');
            var tmp = box._value[i]; box._value[i] = box._value[j]; box._value[j] = tmp; draw();
          };
        });

        // images
        var imgs = $('[data-imgs]', el);
        function drawImgs() {
          imgs.innerHTML = s.images.map(function (im, k) {
            return '<div class="sub-block" data-img="' + k + '"><div class="block-head"><strong>Image ' + (k + 1) + '</strong>' +
              '<button type="button" class="icon-btn" data-rmimg aria-label="Remove image">' + ICON.close + '</button></div>' +
              '<div data-drop></div><input class="input" data-cap value="' + esc(im.caption) + '" placeholder="Caption (optional)" style="margin-top:8px"></div>';
          }).join('');
          $$('[data-img]', imgs).forEach(function (sb_) {
            var k = +sb_.getAttribute('data-img');
            var drop = $('[data-drop]', sb_);
            mountImage(drop, s.images[k].url, 'projects', null, function (url) { s.images[k].url = url; });
            $('[data-cap]', sb_).oninput = function () { s.images[k].caption = this.value; };
            $('[data-rmimg]', sb_).onclick = function () { s.images.splice(k, 1); drawImgs(); };
          });
        }
        drawImgs();
        $('[data-addimg]', el).onclick = function () { s.images.push({ url: '', caption: '' }); drawImgs(); };

        // video
        var vid = $('[data-video]', el);
        mountImage(vid, s.video.url, 'projects', 'video/mp4', function (url) { s.video.url = url; });

        // cards
        var cards = $('[data-cards]', el);
        function drawCards() {
          cards.innerHTML = s.cards.map(function (c, k) {
            return '<div class="sub-block" data-card="' + k + '"><div class="block-head"><strong>Card ' + (k + 1) + '</strong>' +
              '<button type="button" class="icon-btn" data-rmcard aria-label="Remove card">' + ICON.close + '</button></div>' +
              '<input class="input" data-ck="title" value="' + esc(c.title) + '" placeholder="Card title" style="margin-bottom:8px">' +
              '<textarea class="textarea" data-ck="text" placeholder="Text (optional)" style="min-height:64px;margin-bottom:8px">' + esc(c.text) + '</textarea>' +
              '<div data-chips data-placeholder="Chips: type and press Enter" style="margin-bottom:8px"></div>' +
              '<textarea class="textarea code" data-ck="code" placeholder="Code or diagram (optional)" style="min-height:56px">' + esc(c.code) + '</textarea></div>';
          }).join('');
          $$('[data-card]', cards).forEach(function (cb) {
            var k = +cb.getAttribute('data-card');
            var c = s.cards[k];
            $$('[data-ck]', cb).forEach(function (inp) { inp.oninput = function () { c[inp.getAttribute('data-ck')] = inp.value; }; });
            var chipsEl = $('[data-chips]', cb);
            mountTags(chipsEl, c.chips);
            c._chipsEl = chipsEl;
            $('[data-rmcard]', cb).onclick = function () { s.cards.splice(k, 1); drawCards(); };
          });
        }
        drawCards();
        $('[data-addcard]', el).onclick = function () { s.cards.push({ title: '', text: '', chips: [], code: '' }); drawCards(); };
      });
    }
    $('[data-addsec]', form).onclick = function () {
      box._value.push(normalizeSection({}));
      draw();
      form.dispatchEvent(new Event('input'));
    };
    draw();
  }

  function normalizeSection(s) {
    s = s || {};
    return {
      label: s.label || '', heading: s.heading || '', text: s.text || '',
      images: (s.images || []).map(function (i) { return { url: i.url || '', caption: i.caption || '' }; }),
      video: { url: (s.video && s.video.url) || '', poster: (s.video && s.video.poster) || '', caption: (s.video && s.video.caption) || '' },
      cards: (s.cards || []).map(function (c) { return { title: c.title || '', text: c.text || '', chips: (c.chips || []).slice(), code: c.code || '' }; }),
    };
  }

  /* ---------- collect & validate ---------- */
  function collect(t, form, d) {
    var val = function (n) { var el = $('[name=' + n + ']', form); return el ? el.value.trim() : ''; };
    var nullIfEmpty = function (v) { return v === '' ? null : v; };
    var img = function (k) { var el = $('[data-image=' + k + ']', form); return el ? nullIfEmpty(el._value || '') : null; };
    var list = function (sel) { var el = $(sel, form); return el ? el._value.map(function (x) { return String(x).trim(); }).filter(Boolean) : []; };
    var p = { title: val('title') };
    if (!p.title) { $('[name=title]', form).classList.add('invalid'); throw new Error('Please add a title'); }

    if (t === 'certificates') {
      Object.assign(p, { issuer: nullIfEmpty(val('issuer')), year: nullIfEmpty(val('year')), image_url: img('image_url'), description: nullIfEmpty(val('description')) });
    } else if (t === 'experience') {
      var cur = $('input[name=is_current]', form).checked;
      Object.assign(p, {
        company: nullIfEmpty(val('company')), logo_url: img('logo_url'), start_label: nullIfEmpty(val('start_label')),
        end_label: cur ? null : nullIfEmpty(val('end_label')), is_current: cur, description: nullIfEmpty(val('description')),
        points: list('[data-list=points]'), tags: list('[data-tags=tags]'),
      });
    } else {
      var slug = slugify(val('slug') || p.title);
      if (!slug) { $('[name=slug]', form).classList.add('invalid'); throw new Error('Please add a page address'); }
      var gh = val('github_url');
      if (gh && !/^https?:\/\//i.test(gh)) { $('[name=github_url]', form).classList.add('invalid'); throw new Error('The GitHub link must start with https://'); }
      var sections = ($('[data-sections]', form)._value || []).map(function (s) {
        return {
          label: s.label.trim(), heading: s.heading.trim(), text: s.text.trim(),
          images: s.images.filter(function (i) { return i.url; }).map(function (i) { return { url: i.url, caption: i.caption.trim() }; }),
          video: s.video.url ? { url: s.video.url, poster: s.video.poster, caption: s.video.caption.trim() } : null,
          cards: s.cards.map(function (c) {
            return { title: c.title.trim(), text: c.text.trim(), chips: (c._chipsEl ? c._chipsEl._value : c.chips).filter(Boolean), code: c.code };
          }).filter(function (c) { return c.title || c.text || c.chips.length || c.code.trim(); }),
        };
      });
      Object.assign(p, {
        slug: slug, category: nullIfEmpty(val('category')), year: nullIfEmpty(val('year')), summary: nullIfEmpty(val('summary')),
        tags: list('[data-tags=tags]'), image_url: img('image_url'), detail_title: nullIfEmpty(val('detail_title')),
        lead: nullIfEmpty(val('lead')), detail_tags: list('[data-tags=detail_tags]'), github_url: nullIfEmpty(gh),
        cover_url: img('cover_url'), sections: sections, legacy_url: d.legacy_url || null,
      });
    }
    return p;
  }

  /* ---------- boot ---------- */
  function checkAdmin() {
    return sb.rpc('is_admin').then(function (res) { if (res.error) throw res.error; return !!res.data; });
  }

  function onSession(session) {
    if (!session) { state.user = null; return renderLogin(); }
    state.user = session.user;
    app.className = 'boot';
    app.innerHTML = '<div class="boot-spinner"></div>';
    checkAdmin().then(function (ok) {
      if (!ok) return renderNotAdmin();
      return loadAll().then(function () {
        var h = location.hash.replace('#', '');
        state.view = TYPES[h] ? h : 'dashboard';
        renderShell();
      });
    }).catch(function (e) { fail(e); renderLogin('Could not load the dashboard: ' + (e.message || e)); });
  }

  if (!cfg.url || !cfg.key || !window.supabase) return renderSetup();
  sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  var lastUser;
  sb.auth.onAuthStateChange(function (event, session) {
    if (event === 'PASSWORD_RECOVERY') {
      lastUser = session && session.user ? session.user.id : null;
      setTimeout(function () { state.user = session && session.user; renderNewPassword(true); }, 0);
      return;
    }
    var uid = session && session.user ? session.user.id : null;
    if (event === 'TOKEN_REFRESHED' || (event !== 'SIGNED_OUT' && uid && uid === lastUser)) return;
    lastUser = uid;
    // Run outside the auth callback (supabase-js recommends not awaiting inside it).
    setTimeout(function () { onSession(session); }, 0);
  });
  window.addEventListener('hashchange', function () {
    var h = location.hash.replace('#', '');
    if (state.user && h !== state.view && (TYPES[h] || h === 'dashboard')) { state.view = h; renderShell(); }
  });
})();
