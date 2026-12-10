const $ = (s) => document.querySelector(s);
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hue = (t) => [...t].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360;

const api = async (u) => { const r = await fetch(u); const j = await r.json(); if (!r.ok) throw new Error(j.status_message || j.error || r.status); return j; };
const tm = (path, p = {}) => api('/api/tmdb?' + new URLSearchParams({ path, ...p }));
const ad = (url) => api('/api/addon?url=' + encodeURIComponent(url));

const IMG = 'https://image.tmdb.org/t/p/w342';
const ITEMS = {};
const reg = (i) => (ITEMS[i.key] = i);
const fromTmdb = (r, t) => reg({ key: 't' + t + r.id, src: 'tmdb', id: r.id, type: t === 'tv' ? 'series' : 'movie', name: r.title || r.name, year: (r.release_date || r.first_air_date || '').slice(0, 4), poster: r.poster_path ? IMG + r.poster_path : '', overview: r.overview || '' });
const fromAddon = (m, a) => reg({ key: 'a' + a.base + m.id, src: 'addon', id: m.id, type: m.type, name: m.name, year: m.releaseInfo || '', poster: m.poster || '', overview: m.description || '' });

let S = { profiles: ld('sp.profiles', []), cur: ld('sp.cur', null), page: 'discover', q: '', lib: ld('sp.lib', {}), addons: ld('sp.addons', []), theme: ld('sp.theme', 'auto'), country: ld('sp.country', 'US'), cfg: {} };
const prof = () => S.profiles.find((p) => p.id === S.cur);
const lib = () => S.lib[S.cur] || (S.lib[S.cur] = {});
const save = () => { sv('sp.profiles', S.profiles); sv('sp.cur', S.cur); sv('sp.lib', S.lib); sv('sp.addons', S.addons); sv('sp.theme', S.theme); sv('sp.country', S.country); };
Object.values(S.lib).forEach((l) => Object.values(l).forEach((e) => reg(e.item)));

const poster = (i) => { const h = hue(i.name); return `<div class="poster" style="background:linear-gradient(160deg,hsl(${h} 55% 38%),hsl(${(h + 50) % 360} 60% 20%))"><span>${esc(i.name)}</span>${i.poster ? `<img src="${esc(i.poster)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`; };
const card = (i) => `<button class="card" data-open="${esc(i.key)}">${poster(i)}<div class="meta">${esc(i.name)}${i.year ? ' · ' + esc(i.year) : ''}</div></button>`;

const PAGES = [['profiles', 'Profiles'], ['discover', 'Discover'], ['library', 'Library'], ['calendar', 'Calendar'], ['addons', 'Addons'], ['settings', 'Settings']];
const go = (p) => { S.page = p; render(); };

function render() {
  const root = document.documentElement;
  S.theme === 'auto' ? root.removeAttribute('data-theme') : root.setAttribute('data-theme', S.theme);
  if (!prof()) S.page = 'profiles';
  $('#nav').innerHTML = `<div class="logo">Stream<i>Pulse</i></div>` + PAGES.map(([k, l]) => `<button data-go="${k}" ${S.page === k ? 'aria-current="page"' : ''}>${l}</button>`).join('') + `<div class="who">${prof() ? esc(prof().name) : 'No profile'}</div>`;
  $('#main').innerHTML = V[S.page]();
  if (S.page === 'discover') loadRows();
  if (S.page === 'calendar') loadCal();
}

const V = {
  profiles: () => `<h1>Who's watching?</h1><p class="sub">Each profile keeps its own library.</p>
<div class="grid">${S.profiles.map((p) => `<button class="card" data-pick="${p.id}"><div class="poster" style="background:hsl(${hue(p.name)} 50% 35%);aspect-ratio:1;font-size:26px;${p.id === S.cur ? 'outline:3px solid var(--ac)' : ''}"><span>${esc(p.name)}</span></div></button>`).join('')}</div>
${S.profiles.length ? '' : '<div class="empty">Create your first profile to start.</div>'}
<div class="bar" style="margin-top:20px"><input id="pn" placeholder="Profile name" maxlength="20" aria-label="Profile name"><button class="btn" data-addprof>Add profile</button></div>
${S.profiles.length ? '<button class="btn ghost" data-delprof style="margin-top:8px">Delete current profile</button>' : ''}`,

  discover: () => `<h1>Discover</h1><p class="sub">Trending titles from TMDB and catalogs from your addons.</p>
<div class="bar"><input id="q" type="search" placeholder="Search movies and series" value="${esc(S.q)}" aria-label="Search"></div><div id="rows"></div>`,

  library() {
    const e = Object.values(lib()), w = e.filter((x) => x.watched), u = e.filter((x) => !x.watched);
    return `<h1>Library</h1><p class="sub">Titles you saved or finished.</p>
${e.length ? '' : '<div class="empty">Nothing here yet. Open a title in Discover and choose Add to library.</div>'}
${u.length ? `<h2>Saved</h2><div class="grid">${u.map((x) => card(x.item)).join('')}</div>` : ''}${w.length ? `<h2>Watched</h2><div class="grid">${w.map((x) => card(x.item)).join('')}</div>` : ''}`;
  },

  calendar: () => `<h1>Calendar</h1><p class="sub">Next episodes for series in your library.</p><div id="cal"></div>`,

  addons: () => `<h1>Addons</h1><p class="sub">Addons use the Stremio addon protocol to supply catalogs and streams. Add only sources you have the right to use.</p>
${S.addons.map((a, i) => `<div class="panel split"><div><b>${esc(a.name)}</b><div class="meta">${esc(a.desc || a.base)}</div>${[a.catalogs.length ? 'catalog' : '', a.stream ? 'stream' : ''].filter(Boolean).map((t) => `<span class="tag">${t}</span>`).join('')}</div><button class="btn ghost" data-rma="${i}">Remove</button></div>`).join('') || '<div class="empty">No addons yet. Paste a manifest URL below.</div>'}
<h2>Add by manifest URL</h2><div class="bar"><input id="au" placeholder="https://example.com/manifest.json" aria-label="Manifest URL"><button class="btn" data-adda>Add addon</button></div><p class="note" id="am"></p>`,

  settings: () => `<h1>Settings</h1><p class="sub">Appearance and data.</p>
<div class="panel split"><b>Theme</b><select data-theme aria-label="Theme">${['auto', 'light', 'dark'].map((t) => `<option ${S.theme === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
<div class="panel split"><div><b>Country</b><div class="meta">Used for "Where to watch".</div></div><select data-country aria-label="Country">${[['US','United States'],['CA','Canada'],['GB','United Kingdom'],['AU','Australia'],['DE','Germany'],['FR','France'],['ES','Spain'],['IT','Italy'],['MX','Mexico'],['BR','Brazil'],['IN','India'],['JP','Japan']].map(([c, n]) => `<option value="${c}" ${S.country === c ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
<div class="panel split"><div><b>Reset data</b><div class="meta">Removes profiles, libraries and addons from this browser.</div></div><button class="btn ghost" data-reset>Reset</button></div>
<p class="note">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>`,
};

let tok = 0;
async function loadRows() {
  const my = ++tok, box = $('#rows'), jobs = [], mapT = (t) => (j) => j.results.map((r) => fromTmdb(r, t));
  box.innerHTML = '<p class="sub">Loading…</p>';
  if (S.cfg.tmdb) {
    if (S.q) jobs.push([`Results for “${S.q}”`, tm('/search/multi', { query: S.q }).then((j) => j.results.filter((r) => r.media_type === 'movie' || r.media_type === 'tv').map((r) => fromTmdb(r, r.media_type)))]);
    else jobs.push(['Trending movies', tm('/trending/movie/week').then(mapT('movie'))], ['Trending series', tm('/trending/tv/week').then(mapT('tv'))], ['Top rated movies', tm('/movie/top_rated').then(mapT('movie'))]);
  }
  if (!S.q) for (const a of S.addons) for (const c of a.catalogs) jobs.push([`${c.name || c.id} · ${a.name}`, ad(`${a.base}/catalog/${c.type}/${c.id}.json`).then((j) => (j.metas || []).map((m) => fromAddon(m, a)))]);
  const out = await Promise.all(jobs.map(async ([t, p]) => { try { return [t, await p]; } catch (e) { return [t, null, e.message]; } }));
  if (my !== tok) return;
  if (!jobs.length) return (box.innerHTML = `<div class="empty">${S.cfg.tmdb ? 'Nothing to show.' : 'Set TMDB_API_KEY on the server to load the built-in catalog, or add an addon.'}</div>`);
  box.innerHTML = out.map(([t, items, err]) => `<h2>${esc(t)}</h2>` + (err ? `<p class="note">Couldn't load this row: ${esc(err)}</p>` : items.length ? `<div class="${S.q ? 'grid' : 'row'}">${items.map(card).join('')}</div>` : '<p class="note">No results.</p>')).join('');
}

async function loadCal() {
  const box = $('#cal'), ser = Object.values(lib()).map((e) => e.item).filter((i) => i.type === 'series' && i.src === 'tmdb');
  if (!ser.length) return (box.innerHTML = '<div class="empty">Add a series to your library to see its next episode here.</div>');
  box.innerHTML = '<p class="sub">Loading…</p>';
  const rs = await Promise.all(ser.map((i) => tm('/tv/' + i.id).then((j) => [i, j.next_episode_to_air]).catch(() => [i, null])));
  const up = rs.filter(([, e]) => e).sort((a, b) => a[1].air_date.localeCompare(b[1].air_date));
  const none = rs.filter(([, e]) => !e).map(([i]) => esc(i.name));
  box.innerHTML = up.map(([i, e]) => { const d = new Date(e.air_date + 'T00:00:00'); return `<div class="panel cal"><div class="day">${d.getDate()}<small>${d.toLocaleString('en', { month: 'short' })}</small></div><div><b>${esc(i.name)}</b><div class="meta">S${e.season_number}E${e.episode_number}${e.name ? ' · ' + esc(e.name) : ''}</div></div></div>`; }).join('') + (none.length ? `<p class="note">No scheduled episodes: ${none.join(', ')}</p>` : '');
}

function openT(k) {
  const i = ITEMS[k], L = lib()[k];
  $('#dlg').innerHTML = `<div class="dlg">${poster(i)}<div style="min-width:0"><h1 style="font-size:24px">${esc(i.name)}</h1><div class="meta">${esc(i.year)} · ${i.type}</div><p>${esc(i.overview) || 'No description.'}</p>
<div class="bar"><button class="btn" data-tog="${esc(k)}">${L ? 'Remove from library' : 'Add to library'}</button>${L ? `<button class="btn ok" data-seen="${esc(k)}">${L.watched ? 'Mark unwatched' : 'Mark watched'}</button>` : ''}<button class="btn ghost" data-close>Close</button></div>
<h2 style="font-size:15px">Where to watch</h2><div id="ww"><p class="note">Looking…</p></div><h2 style="font-size:15px">Streams</h2>${i.type === 'series' ? '<div class="bar"><input id="se" type="number" min="1" value="1" style="width:84px" aria-label="Season"><input id="ep" type="number" min="1" value="1" style="width:84px" aria-label="Episode"></div>' : ''}
<button class="btn ghost" data-streams="${esc(k)}">Find streams</button><div id="st"></div></div></div>`;
  $('#dlg').showModal();
  whereToWatch(k);
}

async function whereToWatch(k) {
  const i = ITEMS[k], box = $('#ww');
  if (!box) return;
  if (i.src !== 'tmdb') return (box.innerHTML = '<p class="note">Availability info is only shown for titles from TMDB.</p>');
  try {
    const j = await tm(`/${i.type === 'series' ? 'tv' : 'movie'}/${i.id}/watch/providers`);
    const r = (j.results || {})[S.country];
    const grp = (t, l) => (r && r[t] && r[t].length ? `<div class="meta"><b>${l}</b></div><div>${r[t].map((p) => `<span class="tag">${esc(p.provider_name)}</span>`).join('')}</div>` : '');
    const html = r ? grp('flatrate', 'Included with subscription') + grp('free', 'Free') + grp('ads', 'Free with ads') + grp('rent', 'Rent') + grp('buy', 'Buy') : '';
    box.innerHTML = (html || `<p class="note">No services listed for ${esc(S.country)}. You can change the country in Settings.</p>`) + (r && r.link ? `<p class="note"><a href="${esc(r.link)}" target="_blank" rel="noopener">See all options and links</a></p>` : '') + '<p class="note">Availability data from JustWatch, via TMDB.</p>';
  } catch (e) { box.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}

async function streams(k) {
  const i = ITEMS[k], box = $('#st'), as = S.addons.filter((a) => a.stream);
  if (!as.length) return (box.innerHTML = '<p class="note">Install an addon that provides streams in the Addons page.</p>');
  box.innerHTML = '<p class="note">Looking…</p>';
  try {
    let id = i.id;
    if (i.src === 'tmdb') { id = (await tm(`/${i.type === 'series' ? 'tv' : 'movie'}/${i.id}/external_ids`)).imdb_id; if (!id) throw new Error('No IMDb id for this title'); }
    if (i.type === 'series' && !String(id).includes(':')) id += `:${$('#se').value || 1}:${$('#ep').value || 1}`;
    const res = await Promise.all(as.map((a) => ad(`${a.base}/stream/${i.type}/${id}.json`).then((j) => [a, j.streams || []]).catch(() => [a, []])));
    const http = (u) => /^https?:\/\//i.test(u);
    const line = (s) => {
      const n = esc(((s.name || '') + ' ' + (s.title || s.description || '')).trim() || 'Stream');
      if (s.url && http(s.url)) return `<div class="meta">${n} · <a href="${esc(s.url)}" target="_blank" rel="noopener">Open</a> · <a href="#" data-play="${esc(s.url)}">Play here</a></div>`;
      if (s.ytId) return `<div class="meta">${n} · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(s.ytId)}" target="_blank" rel="noopener">YouTube</a></div>`;
      if (s.externalUrl && http(s.externalUrl)) return `<div class="meta">${n} · <a href="${esc(s.externalUrl)}" target="_blank" rel="noopener">Open</a></div>`;
      return `<div class="meta">${n} · not playable in a browser</div>`;
    };
    const html = res.map(([a, ss]) => ss.length ? `<h2 style="font-size:14px">${esc(a.name)}</h2>${ss.slice(0, 15).map(line).join('')}` : '').join('');
    box.innerHTML = (html || '<p class="note">No streams found for this title.</p>') + '<video id="pv" controls playsinline style="width:100%;margin-top:10px;display:none"></video>';
  } catch (e) { box.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}

async function addAddon() {
  const m = $('#am'), raw = $('#au').value.trim().replace(/^stremio:\/\//, 'https://');
  if (!/^https?:\/\/.+/.test(raw)) return (m.textContent = 'Enter a full http(s) manifest URL.');
  const url = /\.json(\?|$)/.test(raw) ? raw : raw.replace(/\/$/, '') + '/manifest.json', base = url.replace(/\/manifest\.json.*$/, '');
  m.textContent = 'Checking…';
  try {
    const mf = await ad(url);
    if (!mf.id || !mf.name) throw new Error('This is not an addon manifest.');
    const res = (mf.resources || []).map((r) => r.name || r);
    const cats = (mf.catalogs || []).filter((c) => !(c.extra || []).some((x) => x.isRequired)).slice(0, 3);
    if (S.addons.some((a) => a.base === base)) throw new Error('Already added.');
    S.addons.push({ base, name: mf.name, desc: mf.description || '', catalogs: cats, stream: res.includes('stream') });
    save(); render();
  } catch (e) { m.textContent = "Couldn't add addon: " + e.message; }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-play]');
  if (a) { e.preventDefault(); const v = $('#pv'); v.style.display = 'block'; v.src = a.dataset.play; v.play().catch(() => {}); return; }
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (d.go) return go(d.go);
  if (d.pick) { S.cur = d.pick; save(); return go('discover'); }
  if (d.addprof !== undefined) { const n = $('#pn').value.trim(); if (!n) { $('#pn').placeholder = 'Type a name first'; $('#pn').focus(); return; } const id = 'p' + Date.now(); S.profiles.push({ id, name: n }); S.cur = id; save(); return go('discover'); }
  if (d.delprof !== undefined) { S.profiles = S.profiles.filter((p) => p.id !== S.cur); delete S.lib[S.cur]; S.cur = S.profiles[0]?.id || null; save(); return render(); }
  if (d.open) return openT(d.open);
  if (d.close !== undefined) return $('#dlg').close();
  if (d.tog) { const L = lib(); L[d.tog] ? delete L[d.tog] : (L[d.tog] = { item: ITEMS[d.tog], watched: false }); save(); $('#dlg').close(); return render(); }
  if (d.seen) { const L = lib()[d.seen]; L.watched = !L.watched; save(); $('#dlg').close(); return render(); }
  if (d.streams) return streams(d.streams);
  if (d.adda !== undefined) return addAddon();
  if (d.rma !== undefined) { S.addons.splice(d.rma, 1); save(); return render(); }
  if (d.reset !== undefined) { ['sp.profiles', 'sp.cur', 'sp.lib', 'sp.addons'].forEach((k) => { try { localStorage.removeItem(k); } catch {} }); S.profiles = []; S.cur = null; S.lib = {}; S.addons = []; return go('profiles'); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'pn') document.querySelector('[data-addprof]').click(); });
let deb;
document.addEventListener('input', (e) => { if (e.target.id === 'q') { S.q = e.target.value.trim(); clearTimeout(deb); deb = setTimeout(loadRows, 350); } });
document.addEventListener('change', (e) => { if ('theme' in e.target.dataset) { S.theme = e.target.value; save(); render(); }
  if ('country' in e.target.dataset) { S.country = e.target.value; save(); } });
$('#dlg').addEventListener('click', (e) => { if (e.target.id === 'dlg') e.target.close(); });
$('#dlg').addEventListener('close', () => { const v = $('#pv'); if (v) v.pause(); });

fetch('/api/config').then((r) => r.json()).catch(() => ({})).then((c) => { S.cfg = c; render(); });
