/* CODLOCKER interface script. Every page works as plain HTML; this adds search, filters, tabs, compare and copying. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const glide = () => calm.matches ? 'auto' : 'smooth';
  const esc = v => String(v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const players = window.CODLOCKER_PLAYERS || [];
  const bySlug = new Map(players.map(p => [p.slug, p]));
  const initials = n => { const c = [...n].filter(x => x !== x.toLowerCase() || /\d/.test(x)); return (c.length > 1 ? c[0] + c[1] : n.slice(0, 2)).toUpperCase(); };
  const face = p => p.cut ? `<img src="${esc(p.cut)}" alt="" width="512" height="512">` : esc(initials(p.tag));
  const skin = p => `--team:${esc(p.color)};--ink:${esc(p.ink || '#0b0d10')}`;

  /* ---- toast and copying ---- */
  let toastTimer;
  function toast(msg) {
    const box = $('.toast');
    if (!box) return;
    clearTimeout(toastTimer);
    box.textContent = msg;
    box.hidden = false;
    toastTimer = setTimeout(() => { box.hidden = true; }, 3400);
  }
  async function copy(text, done) {
    let ok = false;
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); ok = true; } catch (_) { /* fall through to the older way */ }
    }
    if (!ok) {
      const back = document.activeElement, t = document.createElement('textarea');
      t.value = text;
      t.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0';
      document.body.appendChild(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      t.remove();
      if (back && back.focus) back.focus({preventScroll: true});
    }
    toast(ok ? done : 'Your browser blocked copying. Select the text and copy it by hand.');
  }

  /* ---- menu ---- */
  const menu = $('.menu-btn'), nav = $('.nav');
  function setMenu(open) {
    if (!menu) return;
    menu.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
  }
  if (menu) {
    menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  }
  document.addEventListener('click', e => { if (!e.target.closest('.nav-team')) $$('.nav-team[open]').forEach(d => { d.open = false; }); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (menu && menu.getAttribute('aria-expanded') === 'true') { setMenu(false); menu.focus(); }
    $$('.nav-team[open]').forEach(d => { d.open = false; $('summary', d).focus(); });
  });

  /* ---- player search in the header ---- */
  const find = $('#globalPlayerSearch'), found = $('#globalPlayerResults');
  if (find && found) {
    let hits = [], at = -1;
    find.setAttribute('role', 'combobox');
    find.setAttribute('aria-autocomplete', 'list');
    find.setAttribute('aria-expanded', 'false');
    find.setAttribute('aria-controls', found.id);
    found.setAttribute('role', 'listbox');
    found.setAttribute('aria-label', 'Matching players');
    const shut = () => { found.classList.remove('is-open'); find.setAttribute('aria-expanded', 'false'); find.removeAttribute('aria-activedescendant'); at = -1; };
    const mark = i => {
      at = i;
      $$('.header-result', found).forEach((a, k) => {
        a.classList.toggle('is-active', k === i);
        a.setAttribute('aria-selected', String(k === i));
        if (k === i) { find.setAttribute('aria-activedescendant', a.id); a.scrollIntoView({block: 'nearest'}); }
      });
    };
    const draw = () => {
      const q = find.value.trim().toLowerCase();
      if (!q) { hits = []; found.replaceChildren(); shut(); return; }
      const words = q.split(/\s+/);
      const starts = p => p.tag.toLowerCase().startsWith(q) ? 0 : 1;
      hits = players.filter(p => words.every(w => (p.tag + ' ' + p.team).toLowerCase().includes(w))).sort((a, b) => starts(a) - starts(b)).slice(0, 8);
      found.innerHTML = hits.length ? hits.map((p, i) => `<a id="hit-${i}" role="option" aria-selected="false" class="header-result" href="${esc(p.slug)}.html" style="${skin(p)}"><span class="pp" aria-hidden="true">${face(p)}</span><span><b>${esc(p.tag)}</b><small>${esc(p.team)}</small></span><em>${p.tracked ? esc(p.sens) + ' sens' : ''}</em></a>`).join('') : '<div class="header-no-results" role="status">No player or team by that name.</div>';
      found.classList.add('is-open');
      find.setAttribute('aria-expanded', 'true');
      if (hits.length) mark(0);
    };
    find.addEventListener('input', draw);
    find.addEventListener('focus', draw);
    find.addEventListener('keydown', e => {
      if (e.key === 'Escape') { shut(); find.blur(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!found.classList.contains('is-open')) draw();
        if (hits.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
      }
      if (e.key === 'Enter' && hits[at]) { e.preventDefault(); location.href = hits[at].slug + '.html'; }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.find')) shut(); });
    document.addEventListener('keydown', e => {
      const el = e.target;
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !el.isContentEditable && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { e.preventDefault(); find.focus(); }
    });
  }

  /* ---- tab sets: settings menu, a player's classes, guns, and the pros on a gun ---- */
  const sets = $$('[data-tabs]').map(box => ({
    box,
    tabs: $$('[data-tab]', box).filter(t => t.closest('[data-tabs]') === box),
    panels: $$('[data-panel]', box).filter(p => p.parentElement.closest('[data-tabs]') === box)
  }));
  function show(set, id, focus) {
    const tab = set.tabs.find(t => t.dataset.tab === id);
    if (!tab) return false;
    set.tabs.forEach(t => { const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    set.panels.forEach(p => p.classList.toggle('is-on', p.id === id));
    const list = tab.parentElement;
    if (list.scrollWidth > list.clientWidth) list.scrollTo({left: tab.offsetLeft - list.offsetLeft - 60, behavior: glide()});
    if (focus) tab.focus({preventScroll: true});
    $$('[data-row]').forEach(r => { if (r.closest('[data-panel]') === set.box.closest('[data-panel]')) r.classList.toggle('is-sel', r.dataset.row === id); });
    return true;
  }
  function openTo(el) {
    /* switch on every panel that holds this element, outermost first */
    const chain = [];
    for (let p = el.closest('[data-panel]'); p; p = p.parentElement.closest('[data-panel]')) chain.unshift(p);
    chain.forEach(p => sets.forEach(s => { if (s.panels.includes(p)) show(s, p.id); }));
    return chain.length > 0;
  }
  sets.forEach(set => {
    const step = n => { const i = set.tabs.findIndex(t => t.getAttribute('aria-selected') === 'true'); show(set, set.tabs[(i + n + set.tabs.length) % set.tabs.length].dataset.tab, false); };
    set.step = step;
    set.tabs.forEach(t => {
      t.addEventListener('click', () => {
        show(set, t.dataset.tab);
        const spot = t.dataset.hash || t.dataset.tab;
        if (/^(gun|mw4b)-/.test(spot) && $('.armory')) { try { history.replaceState(null, '', location.pathname + location.search + '#' + spot); } catch (_) { /* opened from disk */ } }
      });
      t.addEventListener('keydown', e => {
        const n = set.tabs.length, i = set.tabs.indexOf(t);
        const to = {ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1}[e.key];
        if (to === undefined) return;
        e.preventDefault();
        show(set, set.tabs[(to + n) % n].dataset.tab, true);
      });
    });
    $$('[data-step]', set.box).forEach(b => b.addEventListener('click', () => step(+b.dataset.step)));
    const on = set.tabs.find(t => t.getAttribute('aria-selected') === 'true');
    if (on) show(set, on.dataset.tab);
  });
  const land = first => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const pro = /^player-(.+)$/.exec(id);
    const el = pro ? $(`[data-class-card][data-player="${CSS.escape(pro[1])}"]`) : document.getElementById(id);
    if (!el || !openTo(el)) return;
    requestAnimationFrame(() => el.scrollIntoView({block: 'start', behavior: first ? 'instant' : glide()}));
  };
  addEventListener('hashchange', () => land(false));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    const el = document.getElementById(b.dataset.open);
    if (!el) return;
    openTo(el);
    const box = el.closest('.armory') || el;
    box.scrollIntoView({block: 'start', behavior: glide()});
  });

  /* ---- MW4 / BO7 tabs ---- */
  const tabs = $$('[data-season-tab]'), panels = $$('[data-season-panel]');
  const season = () => root.getAttribute('data-season') === 'bo7' ? 'bo7' : 'mw4';
  const toc = $$('.player-toc a[data-section]');
  function spy() {
    if (!toc.length) return;
    const secs = toc.filter(a => a.offsetParent !== null).map(a => document.getElementById(a.dataset.section)).filter(Boolean);
    if (!secs.length) return;
    let id = null;
    secs.forEach(s => { if (s.getBoundingClientRect().top <= 200) id = s.id; });
    if (innerHeight + scrollY >= root.scrollHeight - 6 && scrollY > 0) id = secs[secs.length - 1].id;
    toc.forEach(a => {
      const on = a.dataset.section === id;
      if (on && !a.classList.contains('active')) { const box = a.parentElement; box.scrollTo({left: a.offsetLeft - box.offsetLeft - 60, behavior: glide()}); }
      a.classList.toggle('active', on);
    });
  }
  function setSeason(s, url = true) {
    root.classList.add('sj');
    root.setAttribute('data-season', s);
    tabs.forEach(t => { const on = t.dataset.seasonTab === s; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    if (url) {
      try {
        const u = new URL(location.href);
        if (s === 'bo7') u.searchParams.set('season', 'bo7'); else u.searchParams.delete('season');
        if (u.hash === '#archive' && s === 'mw4') u.hash = '';
        history.replaceState(null, '', u);
      } catch (_) { /* a page opened from disk can refuse this */ }
    }
    document.dispatchEvent(new CustomEvent('locker:season', {detail: {season: s}}));
    spy();
  }
  if (tabs.length || panels.length) {
    const bar = $('.pbar');
    const settle = () => { if (bar && bar.getBoundingClientRect().top <= 70) { const m = $('#main-content'); if (m) scrollTo({top: m.getBoundingClientRect().top + scrollY - 118, behavior: 'auto'}); } };
    tabs.forEach(t => {
      t.addEventListener('click', () => { setSeason(t.dataset.seasonTab); settle(); });
      t.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const n = tabs[(tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        setSeason(n.dataset.seasonTab);
        n.focus();
      });
    });
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-season-jump]');
      if (!a) return;
      e.preventDefault();
      setSeason(a.dataset.seasonJump);
      const el = document.getElementById((a.getAttribute('href') || '').slice(1));
      if (el) el.scrollIntoView({block: 'start', behavior: glide()});
    });
    const fromHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id) return null;
      if (id === 'archive') return 'bo7';
      const el = document.getElementById(id), p = el && el.closest('[data-season-panel]');
      return p ? p.dataset.seasonPanel : null;
    };
    addEventListener('hashchange', () => {
      const s = fromHash();
      if (s && s !== season()) {
        setSeason(s, false);
        const el = document.getElementById(location.hash.slice(1));
        if (el) el.scrollIntoView({block: 'start'});
      }
    });
    const first = fromHash() || season();
    setSeason(first, false);
    land(true);
    if (first === 'bo7' && location.hash) { const el = document.getElementById(location.hash.slice(1)); if (el) requestAnimationFrame(() => el.scrollIntoView({block: 'start'})); }
  } else land(true);
  let ticking = false;
  const top = $('.totop');
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; spy(); if (top) top.hidden = scrollY < 900; });
  };
  addEventListener('scroll', onScroll, {passive: true});
  addEventListener('resize', onScroll, {passive: true});
  addEventListener('load', onScroll);
  if (top) top.addEventListener('click', () => scrollTo({top: 0, behavior: glide()}));

  /* ---- copy buttons ---- */
  const copyBtn = $('[data-copy-profile]');
  if (copyBtn) copyBtn.addEventListener('click', () => {
    const name = $('.phero h1').textContent.trim(), team = $('.phero .teamname').textContent.trim();
    const s = season(), lines = [`${name}, ${team}`, s === 'bo7' ? 'Black Ops 7 settings, 2026 season' : 'Modern Warfare 4 settings, 2027 season', ''];
    (s === 'bo7' ? ['controller-settings', 'graphics'] : ['mw4-settings', 'hardware']).forEach(id => {
      const box = document.getElementById(id);
      if (!box) return;
      $$('.set, .kit section', box).forEach(set => {
        const panel = set.closest('[data-panel]'), tab = panel && document.getElementById('t-' + panel.id);
        const got = $$('dd[data-v]', set).map(d => `${d.parentElement.querySelector('dt').textContent.trim()}: ${d.dataset.v}${$('.was', d) ? ' (last season)' : ''}`);
        const head = $('h3', set).textContent.trim();
        if (got.length) lines.push(tab && !/^(Inputs|Deadzones)$/.test(head) && tab.textContent.trim() !== head ? `${tab.textContent.trim()}: ${head}` : head, ...got, '');
      });
    });
    const c = $('link[rel=canonical]');
    lines.push(c ? c.href : location.href);
    copy(lines.join('\n'), `${name}’s settings copied`);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy-class]');
    if (b) copy(b.dataset.copyClass, 'Class copied');
  });

  /* ---- screenshots open in place ---- */
  let viewer, set = [], pos = 0;
  function showShot(i) {
    pos = (i + set.length) % set.length;
    const a = set[pos], cap = a.dataset.cap || ($('span', a) ? $('span', a).textContent : a.textContent);
    const img = $('img', viewer);
    img.src = a.href;
    img.alt = cap;
    $('p', viewer).textContent = cap + (set.length > 1 ? ` (${pos + 1} of ${set.length})` : '');
    $('a', viewer).href = a.href;
    $$('[data-step]', viewer).forEach(b => { b.hidden = set.length < 2; });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-shot]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button || typeof HTMLDialogElement === 'undefined') return;
    e.preventDefault();
    if (!viewer) {
      viewer = document.createElement('dialog');
      viewer.className = 'viewer';
      viewer.setAttribute('aria-label', 'Screenshot');
      viewer.innerHTML = '<img alt=""><div class="viewer-bar"><p></p><button type="button" class="btn btn-quiet btn-sm" data-step="-1">Previous</button><button type="button" class="btn btn-quiet btn-sm" data-step="1">Next</button><a class="btn btn-quiet btn-sm" target="_blank" rel="noopener">Full size</a><button type="button" class="btn btn-sm" data-close>Close</button></div>';
      document.body.appendChild(viewer);
      viewer.addEventListener('click', ev => {
        const s = ev.target.closest('[data-step]');
        if (s) showShot(pos + +s.dataset.step);
        if (ev.target === viewer || ev.target.closest('[data-close]')) viewer.close();
      });
      viewer.addEventListener('keydown', ev => {
        if (set.length > 1 && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) showShot(pos + (ev.key === 'ArrowRight' ? 1 : -1));
      });
    }
    const box = a.closest('.gs') || a.closest('.sec') || a.closest('main') || document;
    set = $$('[data-shot]', box).filter(x => x.closest('.gs') === a.closest('.gs'));
    showShot(set.indexOf(a));
    viewer.showModal();
  });

  /* ---- homepage: the players ---- */
  const dir = $('#players'), walls = $$('[data-season-list]');
  if (dir && walls.length) {
    const search = $('#search'), sorter = $('#lockerSort');
    const all = walls.map(list => {
      const cards = $$('.locker-player', list);
      return {list, season: list.dataset.seasonList, cards, bays: $$('.bay', list), sorted: $('.sorted', list), empty: $('.empty', list), home: new Map(cards.map(c => [c, c.parentElement]))};
    });
    const live = () => all.find(c => c.season === season()) || all[0];
    let team = new URLSearchParams(location.search).get('team') || 'all';
    const num = (c, k) => { const n = parseFloat($('.card', c).dataset[k]); return n || -1; };
    const filter = () => {
      const w = live(), chips = $$(`.chips[data-season-panel="${w.season}"] .chip`, dir);
      if (!chips.some(c => c.dataset.team === team)) team = 'all';
      chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.team === team)));
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      w.cards.forEach(c => {
        const d = $('.card', c).dataset;
        const on = (team === 'all' || d.team === team) && words.every(q => (d.search || '').includes(q));
        c.hidden = !on;
        if (on) shown++;
      });
      const mode = sorter.value;
      w.sorted.hidden = mode === 'team';
      if (mode === 'team') {
        w.cards.forEach(c => { const h = w.home.get(c); h.insertBefore(c, $('.door-shut', h)); });
        w.bays.forEach(b => { b.hidden = !$$('.locker-player', b).some(c => !c.hidden); $$('.door-shut', b).forEach(s => { s.hidden = words.length > 0; }); });
      } else {
        w.bays.forEach(b => { b.hidden = true; });
        [...w.cards].sort((x, y) => (mode === 'name' ? 0 : num(y, mode) - num(x, mode)) || $('.tag', x).textContent.localeCompare($('.tag', y).textContent)).forEach(c => w.sorted.appendChild(c));
      }
      $('#count').textContent = shown === w.cards.length ? `${shown} players` : `${shown} of ${w.cards.length} players`;
      w.empty.hidden = shown > 0;
    };
    $$('.chip', dir).forEach(c => c.addEventListener('click', () => { team = c.dataset.team; filter(); }));
    search.addEventListener('input', filter);
    sorter.addEventListener('change', filter);
    document.addEventListener('locker:season', filter);
    $$('[data-view]').forEach(b => b.addEventListener('click', () => {
      walls.forEach(l => l.classList.toggle('is-compact', b.dataset.view === 'compact'));
      $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    }));
    $$('[data-reset-filters]').forEach(b => b.addEventListener('click', () => { search.value = ''; team = 'all'; sorter.value = 'team'; filter(); search.focus(); }));
    const quick = $('.locker-quick-search');
    if (quick) quick.addEventListener('submit', e => {
      e.preventDefault();
      const q = $('#quickSearch').value.trim(), hit = players.find(p => p.tag.toLowerCase() === q.toLowerCase());
      if (hit) { location.href = hit.slug + '.html'; return; }
      search.value = q;
      team = 'all';
      filter();
      dir.scrollIntoView({block: 'start', behavior: glide()});
      search.focus({preventScroll: true});
    });
    filter();
    if (new URLSearchParams(location.search).get('team') && !location.hash) dir.scrollIntoView({block: 'start'});
  }

  /* ---- compare two: turn picking on, then tap two cards ---- */
  const mode = $('#pickMode'), picks = $$('.pc[data-pick]');
  if (mode && picks.length) {
    let chosen = [], tray;
    const draw = () => {
      if (!tray) {
        tray = document.createElement('aside');
        tray.className = 'tray';
        tray.setAttribute('aria-label', 'Players to compare');
        tray.innerHTML = '<div aria-live="polite"></div><button type="button">Cancel</button><a class="btn btn-ink">Compare</a>';
        document.body.appendChild(tray);
        $('button', tray).addEventListener('click', () => { picking(false); mode.focus({preventScroll: true}); });
      }
      const on = mode.getAttribute('aria-pressed') === 'true';
      tray.hidden = !on;
      $('div', tray).innerHTML = chosen.map(s => { const p = bySlug.get(s); return `<span class="picked" style="${skin(p)}"><span class="pp" aria-hidden="true">${face(p)}</span>${esc(p.tag)}</span>`; }).join('') + (chosen.length < 2 ? `<span>${chosen.length ? 'Pick one more' : 'Tap two players'}</span>` : '');
      const go = $('a', tray), ready = chosen.length === 2;
      go.setAttribute('aria-disabled', String(!ready));
      if (ready) go.href = `compare.html?a=${chosen[0]}&b=${chosen[1]}`; else go.removeAttribute('href');
      picks.forEach(c => { const yes = chosen.includes(c.dataset.pick); c.classList.toggle('is-picked', yes); const a = $('.card', c); if (on) a.setAttribute('aria-pressed', String(yes)); else a.removeAttribute('aria-pressed'); });
    };
    const picking = on => {
      mode.setAttribute('aria-pressed', String(on));
      dir.classList.toggle('is-picking', on);
      if (!on) chosen = [];
      draw();
    };
    mode.addEventListener('click', () => picking(mode.getAttribute('aria-pressed') !== 'true'));
    dir.addEventListener('click', e => {
      if (!dir.classList.contains('is-picking')) return;
      const c = e.target.closest('.pc');
      if (!c) return;
      e.preventDefault();
      const s = c.dataset.pick;
      if (!s) return;
      if (chosen.includes(s)) chosen = chosen.filter(x => x !== s);
      else { if (chosen.length === 2) chosen.shift(); chosen.push(s); }
      draw();
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && dir.classList.contains('is-picking')) picking(false); });
  }

  /* ---- a card opens into the player's page, and folds back when you return ---- */
  const PARTS = [['.pic', 'pro-pic'], ['.pc-nums>span:nth-child(1) b', 'pro-sens'], ['.pc-nums>span:nth-child(2) b', 'pro-fov'], ['.tag', 'pro-name']];
  const name = card => { const set = PARTS.map(([q, n]) => [$(q, card), n]).filter(x => x[0]); set.forEach(([el, n]) => { el.style.viewTransitionName = n; }); return () => set.forEach(([el]) => { el.style.viewTransitionName = ''; }); };
  const near = slug => $$(`.card[data-tag="${CSS.escape(slug)}"]`).map(a => a.closest('.pc')).filter(c => c.checkVisibility()).find(c => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
  const slugOf = u => { const m = /\/([a-z0-9-]+)\.html$/.exec(new URL(u).pathname); return m ? m[1] : null; };
  addEventListener('pageswap', e => {
    if (!e.viewTransition || !e.activation || !e.activation.entry.url) return;
    const s = slugOf(e.activation.entry.url), c = s && near(s);
    if (!c) return;
    if ($('.phero')) $$('.phero .pic, .phero dd, .phero h1').forEach(x => { x.style.viewTransitionName = 'none'; });
    const undo = name(c);
    e.viewTransition.finished.finally(undo);
  });
  addEventListener('pagereveal', e => {
    if (!e.viewTransition || $('.phero') || !window.navigation || !navigation.activation || !navigation.activation.from || !navigation.activation.from.url) return;
    const s = slugOf(navigation.activation.from.url), c = s && near(s);
    if (!c) return;
    const undo = name(c);
    e.viewTransition.finished.finally(undo);
  });

  /* ---- sortable table on the stats page ---- */
  const table = $('#ptable');
  if (table) {
    const heads = $$('th', table), body = $('tbody', table);
    heads.forEach((th, i) => {
      const go = () => {
        const isNum = th.dataset.num === '1', up = th.getAttribute('aria-sort') === 'none' ? !isNum : th.getAttribute('aria-sort') !== 'ascending';
        heads.forEach(h => h.setAttribute('aria-sort', h === th ? (up ? 'ascending' : 'descending') : 'none'));
        const val = r => { const c = r.cells[i]; return isNum ? parseFloat(c.dataset.v || c.textContent) || 0 : c.textContent.trim().toLowerCase(); };
        const blank = r => { const v = val(r); return v === 0 || v === '—' || v === ''; };
        [...body.rows].sort((a, b) => blank(a) - blank(b) || (isNum ? val(a) - val(b) : val(a).localeCompare(val(b))) * (up ? 1 : -1)).forEach(r => body.appendChild(r));
      };
      th.addEventListener('click', go);
      th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /* ---- compare page ---- */
  const data = window.CODLOCKER_COMPARE;
  if (data && $('#cmp')) {
    const A = $('#pa'), B = $('#pb'), P = data.players, names = Object.keys(P).sort((x, y) => P[x].name.localeCompare(P[y].name));
    names.forEach(s => { A.add(new Option(P[s].name, s)); B.add(new Option(P[s].name, s)); });
    const q = new URLSearchParams(location.search);
    const pick = (k, d) => { const v = (q.get(k) || '').toLowerCase(); return names.find(s => s === v || P[s].name.toLowerCase() === v) || d; };
    A.value = pick('a', 'shotzzy');
    B.value = pick('b', A.value === 'simp' ? 'shotzzy' : 'simp');
    const ring = (p, cls, k) => p[k + 'hi'] == null ? '' : `<circle cx="120" cy="120" r="${p[k + 'hi']}" fill="${p.color}" fill-opacity=".1" stroke="${p.color}" stroke-width="4"${cls ? ' stroke-dasharray="10 7"' : ''}/>${+p[k + 'lo'] > 0 ? `<circle cx="120" cy="120" r="${p[k + 'lo']}" fill="none" stroke="${p.color}" stroke-width="2"/>` : ''}`;
    const same = (a, b) => a.color === b.color;
    const legend = (a, b, f) => `<div class="leg"><span style="--c:${a.color}">${esc(a.name)}<em>${f(a)}</em></span><span style="--c:${same(a, b) ? '#fff' : b.color}">${esc(b.name)}<em>${f(b)}</em></span></div>`;
    const dial = (title, a, b, k) => {
      const c = same(a, b) ? {...b, color: '#ffffff'} : b;
      const f = p => p[k + 'hi'] == null ? 'not shown' : `${p[k + 'lo']} to ${p[k + 'hi']}`;
      return `<div class="dial"><svg viewBox="0 0 240 240" role="img" aria-label="${title} deadzones"><circle class="d-ring" cx="120" cy="120" r="100"/><line class="d-cross" x1="20" y1="120" x2="220" y2="120"/><line class="d-cross" x1="120" y1="20" x2="120" y2="220"/>${ring(a, 0, k)}${ring(c, 1, k)}</svg><div><h3>${title}</h3>${legend(a, b, f)}</div></div>`;
    };
    const wedge = (p, dash) => {
      if (!p.fov) return '';
      const t = p.fov / 2 * Math.PI / 180, R = 150, x = R * Math.sin(t), y = R * Math.cos(t);
      return `<path d="M120 204L${120 - x} ${204 - y}A${R} ${R} 0 0 1 ${120 + x} ${204 - y}Z" fill="${p.color}" fill-opacity=".12" stroke="${p.color}" stroke-width="4" stroke-linejoin="round"${dash ? ' stroke-dasharray="10 7"' : ''}/>`;
    };
    const only = $('#onlyDifferences');
    /* the same card as the player wall */
    const side = (p, el) => {
      const card = $('.pc', el), [h, v] = String(p.sens).split(' / '), old = p.old[0] ? 'BO7 ' : '', oldFov = p.old[1] ? 'BO7 ' : '';
      card.className = 'pc' + (p.cut ? '' : ' is-bare');
      card.style.cssText = `--team:${p.color};--ink:${p.ink};--em:${p.em};${p.box || ''}`;
      card.innerHTML = `<a class="card" href="${esc(p.slug)}.html"><span class="pc-bg">${p.logo ? `<i class="mark" style="--lg:url(/team-logos/ink/${esc(p.logo)}.webp)"></i>` : p.mark ? `<i class="mark is-text" aria-hidden="true">${esc(p.mark)}</i>` : ''}${p.cut ? `<img class="pic ${esc(p.edge)}" src="${esc(p.cut)}" alt="" width="512" height="512">` : ''}</span>`
        + `<span class="pc-nums"><span><b>${esc(h)}${v ? `<small>/${esc(v)}</small>` : ''}</b><i>${old ? 'BO7 sens' : 'Sens'}</i></span>${p.fov ? `<span><b>${esc(p.fov)}</b><i>${oldFov}FOV</i></span>` : ''}</span><span class="tag">${esc(p.name)}</span></a>`;
    };
    const blank = v => v === null || v === undefined || v === '';
    const draw = () => {
      const a = P[A.value], b = P[B.value], c = same(a, b) ? {...b, color: '#ffffff'} : b;
      side(a, $('#sideA'));
      side(b, $('#sideB'));
      $('#cmpDials').innerHTML = dial('Left stick', a, b, 'l') + dial('Right stick', a, b, 'r') + `<div class="dial"><svg viewBox="0 40 240 178" role="img" aria-label="Field of view">${wedge(a, 0)}${wedge(c, 1)}<circle class="d-min" cx="120" cy="204" r="7"/></svg><div><h3>Field of view</h3>${legend(a, b, p => p.fov || 'not shown')}</div></div>`;
      let rows = '', diffs = 0;
      data.fields.forEach(([k, label]) => {
        const va = a[k], vb = b[k];
        if (blank(va) && blank(vb)) return;
        const diff = !blank(va) && !blank(vb) && String(va) !== String(vb);
        if (diff) diffs++;
        const cell = v => blank(v) ? '<td class="same">—</td>' : `<td class="${diff ? 'diff' : 'same'}">${esc(v)}</td>`;
        rows += `<tr${diff ? '' : ' class="is-same"'}><td>${label}</td>${cell(va)}${cell(vb)}</tr>`;
      });
      const headCell = p => `<th scope="col"><div class="pro-name">${esc(p.name)}</div><div class="pro-team">${p.status === 'mw4' ? 'MW4 settings' : 'Last season’s settings'}</div></th>`;
      $('#cmp').innerHTML = `<div class="tbl"><table class="compare-table"><thead><tr><th scope="col">Setting</th>${headCell(a)}${headCell(b)}</tr></thead><tbody>${rows}</tbody></table></div><p class="fine" style="margin-top:16px"></p>`;
      const sync = () => {
        $$('#cmp .is-same').forEach(r => r.classList.toggle('is-off', only.checked));
        $('#cmp .fine').textContent = diffs ? `${diffs} setting${diffs > 1 ? 's' : ''} differ. Bold values are the ones that change. A dash means he hasn’t shown it.` : 'No differences in the settings both players have shown.';
      };
      sync();
      only.onchange = sync;
      try { const u = new URL(location.href); u.searchParams.set('a', A.value); u.searchParams.set('b', B.value); history.replaceState(null, '', u); } catch (_) { /* opened from disk */ }
    };
    A.addEventListener('change', draw);
    B.addEventListener('change', draw);
    $('#swapPlayers').addEventListener('click', () => { [A.value, B.value] = [B.value, A.value]; draw(); });
    $('#shareComparison').addEventListener('click', () => copy(`https://thecodlocker.com/compare.html?a=${A.value}&b=${B.value}`, 'Link copied'));
    draw();
  }

  /* ---- a real controller on the deadzone dials ---- */
  const live = $('[data-pad-live]');
  if (live && navigator.getGamepads) {
    const boards = $$('.phero ~ main .dials [data-dial]').slice(0, 2).map((svg, i) => ({svg, lo: +svg.dataset.lo, hi: +svg.dataset.hi, ax: i * 2, log: []}));
    let running = false;
    const NS = 'http://www.w3.org/2000/svg';
    const pad = () => [...navigator.getGamepads()].find(g => g && g.connected && g.axes.length >= 4);
    const menu5 = sets.find(s => s.box.hasAttribute('data-bumpers')), held = [false, false];
    const frame = () => {
      const g = pad();
      if (!g) { running = false; live.textContent = 'Controller disconnected.'; boards.forEach(b => { if (b.dot) b.dot.style.display = 'none'; }); return; }
      if (menu5) [4, 5].forEach((n, i) => {
        const down = !!(g.buttons && g.buttons[n] && g.buttons[n].pressed);
        if (down && !held[i]) { menu5.step(i ? 1 : -1); const k = $$('.bump', menu5.box)[i]; k.classList.add('is-hit'); setTimeout(() => k.classList.remove('is-hit'), 160); }
        held[i] = down;
      });
      const out = boards.map((b, i) => {
        const x = g.axes[b.ax], y = g.axes[b.ax + 1], m = Math.min(1, Math.hypot(x, y)) * 100;
        if (!b.dot) { b.dot = document.createElementNS(NS, 'circle'); b.dot.setAttribute('class', 'd-you'); b.dot.setAttribute('r', '8'); b.svg.appendChild(b.dot); }
        b.dot.style.display = '';
        const k = m > 100 ? 100 / m : 1;
        b.dot.setAttribute('cx', 120 + x * 100 * k);
        b.dot.setAttribute('cy', 120 + y * 100 * k);
        b.log.push(m);
        if (b.log.length > 50) b.log.shift();
        const still = b.log.length === 50 && Math.max(...b.log) - Math.min(...b.log) < .8 && m < 14;
        const side = i ? 'Right' : 'Left';
        if (still) return `${side} stick rests at <b>${m.toFixed(1)}%</b>${m > b.lo ? `, so it would drift on a ${b.lo} minimum` : `, fine for a ${b.lo} minimum`}`;
        const got = Math.max(0, Math.min(1, (m - b.lo) / (b.hi - b.lo))) * 100;
        return `${side} stick <b>${m.toFixed(0)}%</b> pushed, the game reads <b>${got.toFixed(0)}%</b>`;
      });
      const text = out.map(t => `<span>${t}.</span>`).join('');
      if (live.innerHTML !== text) live.innerHTML = text;
      requestAnimationFrame(frame);
    };
    const start = () => { if (!running && pad()) { running = true; requestAnimationFrame(frame); } };
    addEventListener('gamepadconnected', start);
    start();
  }

  /* ---- try a build on the gun pages ---- */
  $$('[data-builder]').forEach(box => {
    const d = JSON.parse($('script', box).textContent), sel = $$('select', box), cells = $$('.gs-stats > div', box), say = $('.b-say', box);
    const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    const run = () => {
      const on = sel.map(s => s.value).filter(Boolean), v = d.base.slice();
      on.forEach(p => (d.parts[p] || []).forEach((x, i) => { v[i + 1] += x; }));
      cells.forEach((c, i) => {
        const by = v[i] - d.base[i];
        c.style.setProperty('--p', Math.max(0, Math.min(100, v[i])) + '%');
        $('dd', c).innerHTML = v[i] + (by ? `<small class="${by > 0 ? 'up' : ''}">${by > 0 ? '+' : ''}${by}</small>` : '');
      });
      const key = [...on].sort().join('|'), same = d.builds.find(b => b[0].join('|') === key);
      if (on.length > 5) say.textContent = `That’s ${on.length} attachments. The game only lets you have five.`;
      else if (same) say.innerHTML = `<b>${same[1].length} pro${same[1].length > 1 ? 's' : ''} on this one:</b> ${esc(list(same[1]))}.`;
      else if (!on.length) say.textContent = 'No attachments. This is how the gun starts out.';
      else say.textContent = on.length < 5 ? `${5 - on.length} more to go.` : 'None of the pros on this site have this exact build.';
    };
    sel.forEach(s => s.addEventListener('change', run));
    run();
  });

  /* ---- who plays closest to you, on the compare page ---- */
  const like = $('#like');
  if (like && data) {
    const f = $('form', like), out = $('ol', like), note = $('.fine', like);
    const K = [['sens', 'sens', .05], ['fov', 'FOV', 2], ['llo', 'left min', 1], ['lhi', 'left max', 5], ['rlo', 'right min', 1], ['rhi', 'right max', 5]];
    const val = (p, k) => k === 'sens' ? parseFloat(p.sens) : k === 'fov' ? p.fov : p[k];
    f.addEventListener('submit', e => {
      e.preventDefault();
      const me = K.map(([k, n, u]) => [k, n, u, parseFloat(f.elements[k].value)]).filter(x => !Number.isNaN(x[3]));
      if (!me.length) { note.textContent = 'Fill in at least one box.'; out.replaceChildren(); return; }
      const got = Object.values(data.players).map(p => {
        let far = 0, had = 0; const off = [];
        me.forEach(([k, n, u, x]) => {
          const v = val(p, k);
          if (v === null || v === undefined || Number.isNaN(v)) return;
          had++;
          const by = +(v - x).toFixed(2);
          far += Math.abs(by) / u;
          if (by) off.push(`${n} <em>${k === 'sens' ? v.toFixed(2) : v}</em>`);
        });
        return {p, had, off, far: had ? far / had : Infinity};
      }).filter(r => r.had === me.length).sort((a, b) => a.far - b.far || a.p.name.localeCompare(b.p.name)).slice(0, 5);
      out.innerHTML = got.map(({p, off}) => `<li><a href="${esc(p.slug)}.html" style="${skin(p)}"><span class="pp" aria-hidden="true">${p.cut ? `<img src="${esc(p.cut)}" alt="" width="512" height="512">` : esc(initials(p.name))}</span><b>${esc(p.name)}</b><span>${off.length ? off.join(', ') : 'Same as yours'}</span></a></li>`).join('');
      note.textContent = got.length ? 'Closest first. Each line shows what’s different from yours.' : 'Nobody has shown all of those. Try leaving a box empty.';
    });
  }

  /* ---- stick tester on the deadzone guide ---- */
  const tester = $('[data-tester]');
  if (tester) {
    const NS = 'http://www.w3.org/2000/svg', say = $('.say', tester);
    const S = $$('.dial', tester).map((fig, i) => {
      const svg = $('svg', fig), [lo, hi] = $$('input', fig), [bl, bh] = $$('.pair-in b', fig);
      const s = {svg, lo, hi, ax: i * 2, log: [], far: 0, rest: null, name: i ? 'right' : 'left'};
      const set = () => {
        if (+lo.value > +hi.value - 5) lo.value = +hi.value - 5;
        bl.textContent = lo.value; bh.textContent = hi.value;
        $('.d-min', svg).setAttribute('r', Math.max(1.8, +lo.value));
        $('.d-zone', svg).setAttribute('r', hi.value);
        $('.d-max', svg).setAttribute('r', hi.value);
      };
      lo.addEventListener('input', set); hi.addEventListener('input', set); set();
      return s;
    });
    let on = false;
    const pad = () => navigator.getGamepads && [...navigator.getGamepads()].find(g => g && g.connected && g.axes.length >= 4);
    const frame = () => {
      const g = pad();
      if (!g) { on = false; say.textContent = 'Controller disconnected.'; return; }
      S.forEach(s => {
        const x = g.axes[s.ax], y = g.axes[s.ax + 1], m = Math.min(1, Math.hypot(x, y)) * 100, k = m ? Math.min(1, m / 100 / Math.hypot(x, y)) : 1;
        if (!s.dot) { s.dot = document.createElementNS(NS, 'circle'); s.dot.setAttribute('class', 'd-you'); s.dot.setAttribute('r', '8'); s.svg.appendChild(s.dot); }
        s.dot.setAttribute('cx', 120 + x * 100 * k); s.dot.setAttribute('cy', 120 + y * 100 * k);
        s.far = Math.max(s.far, m);
        s.log.push(m);
        if (s.log.length > 60) s.log.shift();
        if (s.log.length === 60 && m < 20 && Math.max(...s.log) - Math.min(...s.log) < 1) s.rest = Math.max(s.rest || 0, Math.max(...s.log));
      });
      const line = s => {
        if (s.rest === null) return `Let go of the ${s.name} stick.`;
        const need = Math.min(20, Math.floor(s.rest) + 1);
        return `Your ${s.name} stick has rested as far out as <b>${s.rest.toFixed(1)}</b>, so <b>${need}</b> is the lowest minimum that won’t drift` + (s.far > 60 ? `. The furthest it’s been pushed is <b>${s.far.toFixed(0)}</b>.` : '.');
      };
      const t = S.map(line).join('<br>');
      if (say.innerHTML !== t) say.innerHTML = t;
      requestAnimationFrame(frame);
    };
    const go = () => { if (!on && pad()) { on = true; requestAnimationFrame(frame); } };
    addEventListener('gamepadconnected', go);
    $('[data-forget]', tester).addEventListener('click', () => { S.forEach(s => { s.rest = null; s.far = 0; s.log = []; }); });
    go();
  }
})();
