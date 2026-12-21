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
    if (first === 'bo7' && location.hash) { const el = document.getElementById(location.hash.slice(1)); if (el) requestAnimationFrame(() => el.scrollIntoView({block: 'start'})); }
  }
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
    (s === 'bo7' ? ['controller-settings', 'graphics'] : ['mw4-settings', 'mw4-graphics']).forEach(id => {
      const box = document.getElementById(id);
      if (!box) return;
      $$('.set', box).forEach(set => {
        const got = $$('.row', set).map(r => {
          const v = $('dd', r).cloneNode(true), old = $('i', v);
          if (old) old.remove();
          return `${$('dt', r).textContent.trim()}: ${v.textContent.trim()}${old ? ' (last season)' : ''}`;
        });
        if (got.length) lines.push($('h3', set).textContent.trim(), ...got, '');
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
    const box = a.closest('.cls') || a.closest('.sec') || document;
    set = $$('[data-shot]', box).filter(x => x.closest('.cls') === a.closest('.cls'));
    showShot(set.indexOf(a));
    viewer.showModal();
  });

  /* ---- homepage: the wall of lockers ---- */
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

  /* ---- pick two to compare, from any set of lockers ---- */
  const picks = $$('[data-pick]');
  if (picks.length) {
    let chosen = [], tray;
    const draw = () => {
      if (!tray) {
        tray = document.createElement('aside');
        tray.className = 'tray';
        tray.setAttribute('aria-label', 'Players to compare');
        tray.innerHTML = '<div aria-live="polite"></div><button type="button">Clear</button><a class="btn btn-ink">Compare</a>';
        document.body.appendChild(tray);
        $('button', tray).addEventListener('click', () => { const was = chosen[0]; chosen = []; draw(); const b = $(`[data-pick="${was}"]`); if (b) b.focus({preventScroll: true}); });
      }
      tray.hidden = !chosen.length;
      $('div', tray).innerHTML = chosen.map(s => { const p = bySlug.get(s); return `<span class="picked" style="${skin(p)}"><span class="pp" aria-hidden="true">${face(p)}</span>${esc(p.tag)}</span>`; }).join('') + (chosen.length === 1 ? '<span>Pick one more</span>' : '');
      const go = $('a', tray), ready = chosen.length === 2;
      go.setAttribute('aria-disabled', String(!ready));
      if (ready) go.href = `compare.html?a=${chosen[0]}&b=${chosen[1]}`; else go.removeAttribute('href');
      picks.forEach(b => b.setAttribute('aria-pressed', String(chosen.includes(b.dataset.pick))));
    };
    picks.forEach(b => b.addEventListener('click', () => {
      const s = b.dataset.pick;
      if (chosen.includes(s)) chosen = chosen.filter(x => x !== s);
      else { if (chosen.length === 2) chosen.shift(); chosen.push(s); }
      draw();
    }));
  }

  /* ---- classes page filter ---- */
  const bar = $('[data-class-filter]');
  if (bar) {
    const btns = $$('[data-cf]', bar), cards = $$('[data-class-card]'), groups = $$('[data-gun-group]'), count = $('#classCount'), list = $('#all-classes');
    const run = (key, push) => {
      const [kind, val] = key.split(':');
      let n = 0;
      cards.forEach(c => { const on = kind === 'all' || c.dataset[kind] === val; c.hidden = !on; if (on) n++; });
      groups.forEach(g => {
        g.hidden = !$$('[data-class-card]', g).some(c => !c.hidden);
        const old = $('.older', g);
        if (old) {
          const some = $$('[data-class-card]', old).some(c => !c.hidden);
          old.hidden = !some;
          old.open = kind === 'player' && some;
        }
      });
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cf === key)));
      if (count) count.textContent = kind === 'all' ? `${n} classes` : `${n} of ${cards.length} classes`;
      if (push) { try { history.replaceState(null, '', location.pathname + location.search + (kind === 'all' ? '' : `#${kind}-${val}`)); } catch (_) { /* opened from disk */ } }
    };
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-cf]');
      if (!b) return;
      e.preventDefault();
      run(b.dataset.cf, true);
      const y = list.getBoundingClientRect().top;
      if (!bar.contains(b) || y < 0) list.scrollIntoView({block: 'start', behavior: glide()});
    });
    const fromHash = () => {
      const h = decodeURIComponent(location.hash.slice(1)), m = /^(gun|player)-([a-z0-9-]+)$/.exec(h);
      if (m && btns.some(b => b.dataset.cf === `${m[1]}:${m[2]}`)) { run(`${m[1]}:${m[2]}`, false); requestAnimationFrame(() => list.scrollIntoView({block: 'start'})); return; }
      const card = h && document.getElementById(h);
      if (card && card.matches('[data-class-card]')) {
        if (card.hidden) run('all', false);
        const old = card.closest('.older');
        if (old) old.open = true;
        requestAnimationFrame(() => card.scrollIntoView({block: 'start'}));
      }
    };
    run('all', false);
    addEventListener('hashchange', fromHash);
    fromHash();
  }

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
    const side = (p, el) => {
      el.style.cssText = `--team:${p.color};--ink:${p.ink}`;
      $('h2', el).textContent = p.name;
      const go = $('.info > a', el);
      go.href = p.slug + '.html';
      go.textContent = p.team;
      const old = $('.cut, .ini', el), pic = document.createElement(p.cut ? 'img' : 'span');
      pic.className = p.cut ? `cut ${p.edge}` : 'ini';
      if (p.cut) { pic.src = p.cut; pic.alt = ''; pic.width = pic.height = 512; } else pic.textContent = initials(p.name);
      old.replaceWith(pic);
    };
    const blank = v => v === null || v === undefined || v === '';
    const draw = () => {
      const a = P[A.value], b = P[B.value], c = same(a, b) ? {...b, color: '#ffffff'} : b;
      side(a, $('#sideA'));
      side(b, $('#sideB'));
      $('#cmpDials').innerHTML = dial('Left stick', a, b, 'l') + dial('Right stick', a, b, 'r') + `<div class="dial"><svg viewBox="0 0 240 240" role="img" aria-label="Field of view">${wedge(a, 0)}${wedge(c, 1)}<circle class="d-min" cx="120" cy="204" r="7"/></svg><div><h3>Field of view</h3>${legend(a, b, p => p.fov || 'not shown')}</div></div>`;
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
    const boards = $$('.phero ~ main [data-dial]').slice(0, 2).map((svg, i) => ({svg, lo: +svg.dataset.lo, hi: +svg.dataset.hi, ax: i * 2, log: []}));
    let running = false;
    const NS = 'http://www.w3.org/2000/svg';
    const pad = () => [...navigator.getGamepads()].find(g => g && g.connected && g.axes.length >= 4);
    const frame = () => {
      const g = pad();
      if (!g) { running = false; live.textContent = 'Controller disconnected.'; boards.forEach(b => { if (b.dot) b.dot.style.display = 'none'; }); return; }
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
})();
