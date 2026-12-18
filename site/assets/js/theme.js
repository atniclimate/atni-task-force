// Set the saved theme and JS state before first paint. Dark is the default.
(function () {
  var KEY = 'atni-energy-theme';
  var root = document.documentElement;
  root.classList.add('js');

  function read() {
    try { return window.localStorage.getItem(KEY); } catch (error) { return null; }
  }
  function save(value) {
    try { window.localStorage.setItem(KEY, value); } catch (error) { /* storage blocked: the choice lasts for this page only */ }
  }

  var saved = read();
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);

  // #anchor&name=value keeps settings local. Migrate legacy query parameters on write.
  // plate.js sets keep(name) to retain only the active chart's settings.
  function parse(raw) {
    var first = raw.split('&')[0];
    var anchor = first.indexOf('=') < 0 ? first : '';
    return { anchor: anchor, params: new URLSearchParams(anchor ? raw.slice(first.length + 1) : raw) };
  }
  function address() {
    var at = parse(location.hash.slice(1));
    new URLSearchParams(location.search).forEach(function (value, name) { if (!at.params.has(name)) at.params.append(name, value); });
    return at;
  }
  // Push history for tab changes and replace the entry for settings.
  function write(anchor, params, push) {
    var text = params.toString();
    var hash = [anchor, text].filter(Boolean).join('&');
    var url = location.pathname + (hash ? '#' + hash : '');
    try {
      if (push && url !== location.pathname + location.hash) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    } catch (error) { /* throttled: the next change writes it */ }
  }
  var site = window.siteAddress = { parse: parse, read: address, write: write, keep: function () { return true; }, followed: true };

  // Restore retained settings after an in-page link replaces the fragment.
  // Typed addresses and history navigation use the destination's own settings.
  var link = '';
  var kind = '';
  document.addEventListener('click', function (event) {
    var a = event.target.closest && event.target.closest('a[href*="#"]');
    link = a && a.origin === location.origin && a.pathname === location.pathname ? a.hash : '';
  }, true);
  // Back and Forward traverse; where the Navigation API says so, the scripts then restore without moving focus or the scroll the browser restores.
  if (window.navigation) window.navigation.addEventListener('navigate', function (event) { kind = event.navigationType; });
  window.addEventListener('hashchange', function (event) {
    var now = address();
    site.followed = !!link && location.hash.split('&')[0] === link.split('&')[0];
    site.traversed = kind === 'traverse';
    link = '';
    kind = '';
    if (!site.followed || now.params.toString() || !event.oldURL) return;
    var kept = new URLSearchParams();
    parse(new URL(event.oldURL).hash.slice(1)).params.forEach(function (value, name) { if (site.keep(name)) kept.append(name, value); });
    if (kept.toString()) write(now.anchor, kept);
  });

  // A deep link into a closed disclosure opens it, and every disclosure around it. A broken escape names nothing.
  function reveal() {
    var id = '';
    try { id = decodeURIComponent(address().anchor); } catch (error) { /* names nothing */ }
    var target = id && document.getElementById(id);
    var opened = false;
    for (var box = target && target.closest('details'); box; box = box.parentElement.closest('details')) {
      if (!box.open) { box.open = true; opened = true; }
    }
    if (opened) target.scrollIntoView();
  }
  window.addEventListener('hashchange', reveal);
  document.addEventListener('DOMContentLoaded', reveal);

  // Keep the complete navigation in the document when scripts are unavailable.
  document.addEventListener('DOMContentLoaded', function () {
    var nav = document.querySelector('.header-inner .site-nav');
    if (!nav) return;
    var menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'nav-toggle';
    nav.id = nav.id || 'main-navigation';
    menu.setAttribute('aria-controls', nav.id);
    function expand(open) {
      menu.setAttribute('aria-expanded', String(open));
      menu.textContent = open ? 'Close menu' : 'Menu';
    }
    expand(false);
    nav.before(menu);
    menu.addEventListener('click', function () {
      expand(menu.getAttribute('aria-expanded') !== 'true');
    });
    nav.parentElement.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menu.offsetWidth && menu.getAttribute('aria-expanded') === 'true') {
        expand(false);
        menu.focus();
      }
    });
  });

  // Keep the toggle label stable and expose its state with aria-pressed.
  document.addEventListener('DOMContentLoaded', function () {
    var button = document.querySelector('[data-theme-toggle]');
    if (!button) return;
    function mark() { button.setAttribute('aria-pressed', String(root.getAttribute('data-theme') === 'light')); }
    mark();
    button.hidden = false;
    button.addEventListener('click', function () {
      root.setAttribute('data-theme', root.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
      save(root.getAttribute('data-theme'));
      mark();
    });
  });
})();
