// Christmas Bingo: the tinyprinter card on its own page, with no server.
// The card, its stamps and every setting live in this browser (localStorage), so each
// person keeps their own card. "Share my card" puts the setup (not the stamps) in a
// link, so friends can play the same squares on their own phones.
(() => {
  'use strict';

  const CONFIG_KEY = 'xmas-bingo:config';
  const CARD_KEY = 'xmas-bingo:card';
  const NEW_CARD_ARM_MS = 3000;
  const SIZES = [3, 4, 5];

  // The original card, square for square
  const DEFAULT_SQUARES = [
    ['art', '🖼️', 'Critiques some art'],
    ['odour', '👃', 'A distinctive odour'],
    ['gown', '👘', 'Dressing gown incident'],
    ['hummus', '🥙', 'Hummus for breakfast'],
    ['portions', '🍽️', 'Says the portions are too big'],
    ['wine', '🍷', 'Has a little bit too much wine'],
    ['nap', '😴', 'Falls asleep'],
    ['antique', '🏺', 'Gives someone an antique'],
    ['cooking', '🍳', 'Opinion about how to cook something'],
    ['jayne', '👩‍🍳', 'Irritates Jayne while she is cooking'],
    ['table', '🧹', 'Has to be asked to clear the table'],
    ['cabin', '🏡', 'Guilt trip about not coming to the cabin'],
    ['health', '🩺', 'Discloses an unknown health condition'],
    ['face', '🍝', 'Gets food all over his face'],
    ['gift', '🎁', 'Has no idea what he is giving a child'],
    ['plates', '♨️', 'Tries to warm plates'],
  ].map(([id, icon, text]) => ({ id, icon, text }));

  const THEMES = {
    christmas: { name: 'Christmas', green: '#0f3d2a', green2: '#17583b', red: '#c8102e', gold: '#f2c14e', cream: '#fff8e7', mint: '#4fd18b', shadow: '#8a5a00', ink: '#3a1d12', marked: '#f4dcc0' },
    frosty: { name: 'Frosty', green: '#0b2140', green2: '#1d4f86', red: '#2f7fd8', gold: '#e6f1ff', cream: '#f4f9ff', mint: '#9fd8ff', shadow: '#2f4d78', ink: '#13294b', marked: '#d3e4f6' },
    candy: { name: 'Candy cane', green: '#5c0a18', green2: '#8c1027', red: '#d7263d', gold: '#ffe1e8', cream: '#fff5f7', mint: '#7be0a6', shadow: '#a3122f', ink: '#4a0d1a', marked: '#ffd9e0' },
    midnight: { name: 'Midnight', green: '#120f2e', green2: '#2a2265', red: '#7c3aed', gold: '#fcd34d', cream: '#f5f3ff', mint: '#67e8f9', shadow: '#6b4e00', ink: '#1e1b4b', marked: '#ddd6fe' },
    gingerbread: { name: 'Gingerbread', green: '#3f2412', green2: '#7a4a26', red: '#c8102e', gold: '#f6d48b', cream: '#fff3dc', mint: '#8fd18b', shadow: '#6b3d00', ink: '#3a1d12', marked: '#f0d2a8' },
  };

  const DEFAULTS = {
    title: 'Christmas Bingo',
    sub: '❄ The Father-in-Law Edition ❄',
    shh: '🤫 Top secret. Close it if he walks in.',
    size: 4,
    letters: '🎄🎅🎁⭐⛄',
    theme: 'christmas',
    snow: true,
    lights: true,
    buzz: true,
    squares: DEFAULT_SQUARES,
  };

  const NUMBER_WORDS = { 3: 'Three', 4: 'Four', 5: 'Five' };

  // ---- Small helpers ----

  const $ = id => document.getElementById(id);
  const clone = v => JSON.parse(JSON.stringify(v));

  function make(name, fields) {
    const el = $('tpl-' + name).content.firstElementChild.cloneNode(true);
    for (const [k, v] of Object.entries(fields || {})) {
      const part = el.querySelector(`[data-field="${k}"]`);
      if (part) {
        if ('value' in part && part.tagName === 'INPUT') part.value = v;
        else part.textContent = v;
      }
    }
    return el;
  }
  const part = (el, name) => el.querySelector(`[data-field="${name}"]`);

  let toastTimer = null;
  function showToast(msg, isErr) {
    const t = $('toast');
    t.textContent = msg;
    t.className = isErr ? 'err show' : 'show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function graphemes(text) {
    if (window.Intl && Intl.Segmenter) {
      return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)]
        .map(s => s.segment).filter(s => s.trim());
    }
    return Array.from(text).filter(s => s.trim());
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function newId() {
    return 'sq-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: it just won't stick */ }
  }

  // A config from storage or a shared link, made safe: anything missing or odd is the default
  function tidyConfig(raw) {
    const c = clone(DEFAULTS);
    if (!raw || typeof raw !== 'object') return c;
    for (const k of ['title', 'sub', 'shh', 'letters']) {
      if (typeof raw[k] === 'string') c[k] = raw[k].slice(0, 100);
    }
    if (SIZES.includes(raw.size)) c.size = raw.size;
    if (THEMES[raw.theme]) c.theme = raw.theme;
    for (const k of ['snow', 'lights', 'buzz']) {
      if (typeof raw[k] === 'boolean') c[k] = raw[k];
    }
    if (Array.isArray(raw.squares)) {
      const seen = new Set();
      c.squares = [];
      for (const s of raw.squares.slice(0, 60)) {
        if (!s || typeof s.text !== 'string') continue;
        const id = typeof s.id === 'string' && s.id && !seen.has(s.id) ? s.id.slice(0, 40) : newId();
        seen.add(id);
        c.squares.push({ id, icon: typeof s.icon === 'string' ? s.icon.slice(0, 16) : '', text: s.text.slice(0, 80) });
      }
    }
    return c;
  }

  // ---- State ----

  let config = tidyConfig(load(CONFIG_KEY));
  let card = load(CARD_KEY);   // { cells: [square id × size²], marked: [bool × size²] }
  let bingos = null;           // lines complete when last drawn (null: don't cheer yet)
  let newArmed = null;
  let resetArmed = null;
  let dealtWith = null;        // the size and squares when the settings sheet opened

  const area = () => config.size * config.size;
  const usableSquares = () => config.squares.filter(s => s.text.trim() || s.icon.trim());

  function lines() {
    const n = config.size;
    const range = [...Array(n).keys()];
    const all = [];
    for (const i of range) {
      all.push(range.map(j => i * n + j));
      all.push(range.map(j => j * n + i));
    }
    all.push(range.map(j => j * n + j));
    all.push(range.map(j => j * n + n - 1 - j));
    return all;
  }
  const bingoCount = marked => lines().filter(line => line.every(i => marked[i])).length;

  function cardFits(c) {
    if (!c || !Array.isArray(c.cells) || !Array.isArray(c.marked)) return false;
    if (c.cells.length !== area() || c.marked.length !== area()) return false;
    const ids = new Set(usableSquares().map(s => s.id));
    return c.cells.every(id => ids.has(id)) && new Set(c.cells).size === c.cells.length;
  }

  function deal() {
    const squares = usableSquares();
    if (squares.length < area()) { card = null; save(CARD_KEY, null); return; }
    card = {
      cells: shuffle(squares).slice(0, area()).map(s => s.id),
      marked: Array(area()).fill(false),
    };
    bingos = null;
    save(CARD_KEY, card);
  }

  // ---- Drawing ----

  function applyLook() {
    const t = THEMES[config.theme];
    const s = document.body.style;
    for (const [k, v] of Object.entries({
      green: t.green, 'green-2': t.green2, red: t.red, gold: t.gold, cream: t.cream,
      mint: t.mint, shadow: t.shadow, ink: t.ink, marked: t.marked,
    })) s.setProperty('--xmas-' + k, v);
    document.querySelector('meta[name="theme-color"]').content = t.green;

    const page = $('bingo');
    page.dataset.size = String(config.size);
    page.style.setProperty('--size', String(config.size));
    document.querySelector('.bingo-snow').hidden = !config.snow;
    $('bingo-lights').hidden = !config.lights;

    $('bingo-title').textContent = config.title;
    $('bingo-sub').textContent = config.sub;
    $('bingo-shh').textContent = config.shh;
    $('bingo-shh').hidden = !config.shh.trim();
    document.title = config.title || 'Bingo';

    const icons = graphemes(config.letters);
    const letters = $('bingo-letters');
    letters.hidden = !icons.length;
    letters.replaceChildren(...(icons.length ? [...Array(config.size).keys()].map(i => {
      const span = document.createElement('span');
      span.textContent = icons[i % icons.length];
      return span;
    }) : []));

    $('bingo-rules').textContent = 'Tap a square when it happens. ' + NUMBER_WORDS[config.size] +
      ' in a row, column or diagonal is a bingo.';
  }

  function squaresFor(cells) {
    const grid = $('bingo-grid');
    const key = cells.join(',') + '|' + cells.map(id => {
      const s = config.squares.find(q => q.id === id);
      return s ? s.icon + s.text : '';
    }).join('|');
    if (grid.dataset.cells !== key) {
      grid.dataset.cells = key;
      grid.replaceChildren(...cells.map((id, i) => {
        const s = config.squares.find(q => q.id === id) || { icon: '❔', text: '' };
        const sq = make('bingo-square', { icon: s.icon, text: s.text });
        sq.dataset.i = String(i);
        return sq;
      }));
    }
    return [...grid.children];
  }

  function render() {
    const note = $('bingo-note');
    if (!card) {
      const short = area() - usableSquares().length;
      note.textContent = `This card needs ${short} more square${short === 1 ? '' : 's'}. Tap the sliders at the top to add some.`;
      note.hidden = false;
      $('bingo-grid').replaceChildren();
      delete $('bingo-grid').dataset.cells;
      $('bingo-count').textContent = '';
      $('bingo-tally').hidden = true;
      return;
    }
    note.hidden = true;
    const { cells, marked } = card;
    const won = new Set(lines().filter(line => line.every(i => marked[i])).flat());
    squaresFor(cells).forEach((sq, i) => {
      sq.classList.toggle('marked', !!marked[i]);
      sq.classList.toggle('won', won.has(i));
      sq.setAttribute('aria-pressed', String(!!marked[i]));
    });
    const count = marked.filter(Boolean).length;
    $('bingo-count').textContent = count + ' / ' + area();
    const n = bingoCount(marked);
    const tally = $('bingo-tally');
    tally.hidden = !n;
    tally.textContent = count === area() ? '🏆 FULL HOUSE! 🏆'
      : n === 1 ? '🎉 BINGO! 🎉' : '🎉 ' + n + ' BINGOS! 🎉';
  }

  function show() {
    const n = card ? bingoCount(card.marked) : 0;
    if (card && bingos !== null && n > bingos) {
      celebrate(card.marked.every(Boolean) ? 'FULL HOUSE!' : 'BINGO!');
    }
    bingos = n;
    render();
  }

  // ---- Playing ----

  function stamp(i) {
    if (!card) return;
    card.marked[i] = !card.marked[i];
    save(CARD_KEY, card);
    show();
  }

  function celebrate(text) {
    const burst = $('bingo-burst');
    $('bingo-burst-text').textContent = text;
    burst.classList.remove('show');
    void burst.offsetWidth;
    burst.classList.add('show');
    if (config.buzz && navigator.vibrate) navigator.vibrate([80, 60, 80, 60, 200]);
  }

  // A new card wipes this one's stamps, so it takes two taps
  function newCard() {
    const btn = $('bingo-new');
    if (!newArmed) {
      btn.textContent = 'TAP AGAIN: NEW CARD';
      btn.classList.add('armed');
      newArmed = setTimeout(disarmNew, NEW_CARD_ARM_MS);
      return;
    }
    disarmNew();
    deal();
    show();
    if (card) showToast('NEW CARD DEALT 🎄');
  }
  function disarmNew() {
    clearTimeout(newArmed);
    newArmed = null;
    $('bingo-new').textContent = 'NEW CARD';
    $('bingo-new').classList.remove('armed');
  }

  // ---- Customising ----

  function saveConfig() {
    save(CONFIG_KEY, config);
    applyLook();
    if (card && cardFits(card)) render();
  }

  function fillSettings() {
    $('set-title').value = config.title;
    $('set-sub').value = config.sub;
    $('set-shh').value = config.shh;
    $('set-letters').value = config.letters;
    $('set-snow').checked = config.snow;
    $('set-lights').checked = config.lights;
    $('set-buzz').checked = config.buzz;
    drawChips();
    drawSquareList();
  }

  function drawChips() {
    $('set-size').replaceChildren(...SIZES.map(n => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = `${n} × ${n}`;
      b.setAttribute('aria-pressed', String(config.size === n));
      b.addEventListener('click', () => { config.size = n; saveConfig(); drawChips(); countSquares(); });
      return b;
    }));
    $('set-theme').replaceChildren(...Object.entries(THEMES).map(([key, t]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      const dot = document.createElement('span');
      dot.className = 'swatch';
      dot.style.background = `linear-gradient(135deg, ${t.green2} 50%, ${t.red} 50%)`;
      b.append(dot, t.name);
      b.setAttribute('aria-pressed', String(config.theme === key));
      b.addEventListener('click', () => { config.theme = key; saveConfig(); drawChips(); });
      return b;
    }));
  }

  function drawSquareList() {
    $('set-squares').replaceChildren(...config.squares.map(s => {
      const row = make('sq-row', { icon: s.icon, text: s.text });
      part(row, 'icon').addEventListener('input', e => { s.icon = e.target.value; saveConfig(); });
      part(row, 'text').addEventListener('input', e => { s.text = e.target.value; saveConfig(); countSquares(); });
      part(row, 'del').addEventListener('click', () => {
        config.squares = config.squares.filter(q => q !== s);
        row.remove();
        saveConfig();
        countSquares();
      });
      return row;
    }));
    countSquares();
  }

  function countSquares() {
    const have = usableSquares().length;
    const need = area();
    const el = $('set-sq-count');
    el.classList.toggle('short', have < need);
    el.textContent = have < need
      ? `${have} squares: a ${config.size} × ${config.size} card needs ${need - have} more`
      : have === need ? `${have} squares: every one on the card`
        : `${have} squares: each card picks ${need} of them`;
  }

  function addSquare() {
    const s = { id: newId(), icon: '⭐', text: '' };
    config.squares.push(s);
    saveConfig();
    drawSquareList();
    const rows = $('set-squares').children;
    const input = part(rows[rows.length - 1], 'text');
    input.focus();
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  const shapeOf = () => config.size + '|' + usableSquares().map(s => s.id).sort().join(',');

  function openSettings() {
    dealtWith = shapeOf();
    fillSettings();
    $('settings').classList.add('open');
  }

  // Closing: if the squares on offer or the size changed, the card is dealt again
  function closeSettings() {
    $('settings').classList.remove('open');
    disarmReset();
    // Empty squares are dropped once you're done
    config.squares = config.squares.filter(s => s.text.trim() || s.icon.trim());
    save(CONFIG_KEY, config);
    if (shapeOf() !== dealtWith || !cardFits(card)) {
      const had = !!card;
      deal();
      if (card && had) showToast('NEW CARD DEALT 🎄');
    }
    show();
  }

  function resetAll() {
    const btn = $('reset-all');
    if (!resetArmed) {
      btn.textContent = 'TAP AGAIN TO RESET EVERYTHING';
      btn.classList.add('armed');
      resetArmed = setTimeout(disarmReset, NEW_CARD_ARM_MS);
      return;
    }
    disarmReset();
    config = clone(DEFAULTS);
    save(CONFIG_KEY, config);
    deal();
    applyLook();
    fillSettings();
    dealtWith = shapeOf();
    show();
    showToast('BACK TO THE ORIGINAL');
  }
  function disarmReset() {
    clearTimeout(resetArmed);
    resetArmed = null;
    $('reset-all').textContent = 'RESET TO THE ORIGINAL';
    $('reset-all').classList.remove('armed');
  }

  // ---- Sharing a setup in a link ----

  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(text) {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
  }

  function shareLink() {
    const { title, sub, shh, size, letters, theme, snow, lights } = config;
    const squares = usableSquares().map(({ id, icon, text }) => ({ id, icon, text }));
    const url = location.origin + location.pathname + '#card=' + encode({ title, sub, shh, size, letters, theme, snow, lights, squares });
    return url;
  }

  async function share() {
    const url = shareLink();
    if (navigator.share) {
      try {
        await navigator.share({ title: config.title, text: 'Play my bingo card 🎄', url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('LINK COPIED 🎁');
    } catch (e) {
      window.prompt('Copy this link:', url);
    }
  }

  // Opened from a shared link: offer to use that card (it replaces your own setup)
  function takeSharedCard() {
    const m = location.hash.match(/^#card=([A-Za-z0-9_-]+)$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    let shared;
    try { shared = tidyConfig(decode(m[1])); } catch (e) {
      showToast('THAT LINK LOOKS BROKEN', true);
      return;
    }
    shared.buzz = config.buzz;   // a phone's own preference
    if (JSON.stringify(shared) === JSON.stringify(config)) return;
    const mine = localStorage.getItem(CONFIG_KEY);
    if (mine && !window.confirm(`Play “${shared.title || 'this card'}”, the card in this link? It replaces the card you have set up here.`)) return;
    config = shared;
    save(CONFIG_KEY, config);
    card = null;
  }

  // ---- Start ----

  function wire() {
    $('bingo-grid').addEventListener('click', e => {
      const sq = e.target.closest('.bingo-square');
      if (sq) stamp(Number(sq.dataset.i));
    });
    $('bingo-new').addEventListener('click', newCard);
    $('open-settings').addEventListener('click', openSettings);
    $('close-settings').addEventListener('click', closeSettings);
    $('settings').addEventListener('click', e => { if (e.target === e.currentTarget) closeSettings(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('settings').classList.contains('open')) closeSettings();
    });
    for (const [id, key] of [['set-title', 'title'], ['set-sub', 'sub'], ['set-shh', 'shh'], ['set-letters', 'letters']]) {
      $(id).addEventListener('input', e => { config[key] = e.target.value; saveConfig(); });
    }
    for (const [id, key] of [['set-snow', 'snow'], ['set-lights', 'lights'], ['set-buzz', 'buzz']]) {
      $(id).addEventListener('change', e => { config[key] = e.target.checked; saveConfig(); });
    }
    $('add-square').addEventListener('click', addSquare);
    $('share-card').addEventListener('click', share);
    $('reset-all').addEventListener('click', resetAll);
    // Another tab changed it: follow along
    window.addEventListener('storage', e => {
      if (e.key !== CONFIG_KEY && e.key !== CARD_KEY) return;
      config = tidyConfig(load(CONFIG_KEY));
      card = load(CARD_KEY);
      if (!cardFits(card)) card = null;
      applyLook();
      show();
    });
  }

  function start() {
    takeSharedCard();
    if (!cardFits(card)) deal();
    applyLook();
    bingos = null;   // no cheer for lines already made
    show();
    wire();
    // The card grows out of the top in a circle, with the gold ring and sparkles
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $('bingo-magic').classList.add('go');
      $('bingo').classList.add('open');
    }));
  }

  start();
})();
