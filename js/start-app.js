/*
 * Starts js/app.js once page content is in place. app.js waits for
 * DOMContentLoaded / load; when it starts after those events have already
 * fired, its handlers are run right away instead.
 */
window.startPortfolioApp = function (src) {
  'use strict';
  if (window.startPortfolioApp.done) return;
  window.startPortfolioApp.done = true;
  var undo = [];
  [[document, 'DOMContentLoaded', function () { return document.readyState !== 'loading'; }],
   [window, 'load', function () { return document.readyState === 'complete'; }]].forEach(function (e) {
    var target = e[0], type = e[1], passed = e[2];
    var orig = target.addEventListener;
    target.addEventListener = function (t, fn, opts) {
      orig.call(target, t, fn, opts);
      if (t === type && passed() && typeof fn === 'function') {
        setTimeout(function () { fn.call(target, new Event(type)); }, 0);
      }
    };
    undo.push(function () { target.addEventListener = orig; });
  });
  var s = document.createElement('script');
  s.src = src;
  s.onload = s.onerror = function () { undo.forEach(function (f) { f(); }); };
  document.body.appendChild(s);
};
