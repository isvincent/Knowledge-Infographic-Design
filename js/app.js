/* 知識圖卡 JSON 編輯器 — 主程式（純 JavaScript，免建置） */
(() => {
  'use strict';

  /* ───────────── 常數與狀態 ───────────── */
  const LS_DRAFT = 'kc-draft';
  const LS_SET = 'kc-settings';
  const LS_RECENT = 'kc-recent-titles';
  const CARD_KEYS = ['編號', '面向', '時間', '秒數', '標題', '內容', '逐字稿', '繪圖提示詞'];
  const NUM_KEYS = ['編號', '秒數', '總秒數'];
  const READ_RATE = 4.5;            // 中文朗讀速度（字／秒）
  const DEFAULT_SETTINGS = {
    fullscreen: false, sound: true, device: 'auto', layout: 'auto',
    lang: 'zh-TW', font: 'normal', theme: 'system', syncPrompt: true
  };
  const FACET_COLORS = { 信念: 'var(--coral)', 認知: 'var(--teal)', 行動: 'var(--mustard)' };
  const FACET_COLORS2 = { 信念: 'var(--pink)', 認知: 'var(--sky)', 行動: 'var(--orange)' };
  const FACET_IMG = {
    信念: 'belief', 情意: 'belief', 態度: 'belief', 引言: 'belief',
    認知: 'cognition', 探究: 'cognition', 技能: 'cognition', 反思: 'cognition',
    行動: 'action', 結論: 'action'
  };
  const FACET_EMOJI = { belief: '💡', cognition: '🔍', action: '🚀', other: '🧩' };
  /* 欄位圖示與代表色 */
  const FIELD_ICON = {
    報告名稱: ['📝', 'var(--violet)'], 教材: ['📚', 'var(--sky)'], 主要目標: ['🎯', 'var(--coral)'],
    延伸目標: ['🧭', 'var(--teal)'], 總秒數: ['⏱️', 'var(--orange)'], 說明: ['💬', 'var(--pink)'],
    參考資料: ['🔗', 'var(--sky)'], 編號: ['🔢', 'var(--violet)'], 面向: ['🧩', 'var(--pink)'],
    時間: ['🕒', 'var(--sky)'], 秒數: ['⏳', 'var(--orange)'], 標題: ['🏷️', 'var(--coral)'],
    內容: ['📄', 'var(--teal)'], 逐字稿: ['🎙️', 'var(--violet)'], 繪圖提示詞: ['🎨', 'var(--pink)'],
    spec: ['📐', 'var(--sky)'], style: ['🖌️', 'var(--pink)'], character: ['🧑‍🎓', 'var(--orange)'],
    titleLine: ['🔤', 'var(--violet)'], scene: ['🏞️', 'var(--green)'], labels: ['🔖', 'var(--teal)'],
    note: ['📌', 'var(--coral)'], rules: ['📏', 'var(--mustard)']
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  let settings = Object.assign({}, DEFAULT_SETTINGS, readLS(LS_SET, {}), { fullscreen: false });
  let data = null;
  let fileName = '';
  let selected = 'meta';            // 'meta' 或圖卡索引
  let previewTab = 'card';
  let lastSnap = '';
  let past = [];
  let future = [];
  let liveHints = [];               // { el, fn }
  let bound = [];                   // { input, get }
  let uid = 0;

  /* ───────────── 小工具 ───────────── */
  function readLS(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 空間不足時忽略 */ } }

  function t(key, vars) {
    const pack = window.I18N[settings.lang] || window.I18N['zh-TW'];
    let s = pack[key] ?? window.I18N['zh-TW'][key] ?? key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv);
      }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : String(kid));
    }
    return el;
  }

  const pad = n => String(n ?? '').padStart(2, '0');
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const debounce = (fn, ms) => { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; };
  const uniq = arr => Array.from(new Set(arr.filter(v => v != null && String(v).trim() !== '').map(String)));
  const charCount = s => String(s || '').replace(/\s/g, '').length;

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
  }
  function coerce(key, v) {
    if (!NUM_KEYS.includes(key)) return v;
    const s = String(v).trim();
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
  }
  function facetColor2(f) {
    if (FACET_COLORS2[f]) return FACET_COLORS2[f];
    if (!f) return 'var(--muted)';
    let n = 0; for (const ch of String(f)) n = (n * 31 + ch.codePointAt(0)) % 360;
    return `hsl(${(n + 40) % 360} 60% 55%)`;
  }
  const facetKind = f => FACET_IMG[f] || 'other';
  const facetImg = f => 'images/facet-' + facetKind(f) + '.svg';
  const facetStyle = f => ({ '--facet': facetColor(f), '--facet2': facetColor2(f) });
  function iconTile(key) {
    const [ico, col] = FIELD_ICON[key] || ['•', 'var(--muted)'];
    return h('span', { class: 'f-ico', 'aria-hidden': 'true', style: { '--fc': col } }, ico);
  }
  function section(icon, title, color, ...kids) {
    return h('section', { class: 'sec', style: { '--sc': color } },
      h('h2', { class: 'sec-title' }, h('span', { class: 'sec-ico', 'aria-hidden': 'true' }, icon), title),
      ...kids);
  }
  const sdgNum = v => { const m = String(v || '').match(/SDG\s*(\d{1,2})/i); return m ? Number(m[1]) : 0; };
  function sdgBadge(v) {
    const n = sdgNum(v);
    if (!n || n > 17) return null;
    return h('span', { class: 'sdg-badge', style: { '--sdg': window.PRESETS.sdgColor(n) } },
      h('b', null, n), h('span', null, String(v).replace(/^SDG\s*\d+\s*/i, '')));
  }
  function facetColor(f) {
    if (FACET_COLORS[f]) return FACET_COLORS[f];
    if (!f) return 'var(--muted)';
    let n = 0; for (const ch of String(f)) n = (n * 31 + ch.codePointAt(0)) % 360;
    return `hsl(${n} 55% 50%)`;
  }

  /* ───────────── 音效 ───────────── */
  let actx = null;
  function sound(type) {
    if (!settings.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const seq = {
        click: [[620, 0.04]], toggle: [[520, 0.05], [700, 0.05]],
        ok: [[660, 0.07], [990, 0.1]], error: [[240, 0.12], [180, 0.16]],
        del: [[440, 0.06], [300, 0.09]], open: [[540, 0.05], [810, 0.07]]
      }[type] || [[600, 0.05]];
      let at = actx.currentTime;
      for (const [f, d] of seq) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.12, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + d);
        o.connect(g).connect(actx.destination);
        o.start(at); o.stop(at + d + 0.02);
        at += d * 0.9;
      }
    } catch (e) { /* 不支援時略過 */ }
  }

  /* ───────────── 提示訊息 / 確認 ───────────── */
  function toast(msg, kind = 'info') {
    const el = h('div', { class: 'toast ' + kind, role: 'status' }, msg);
    $('#toastWrap').append(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2400);
  }
  function confirmBox(msg) {
    const dlg = $('#confirmDialog');
    $('#confirmMsg').textContent = msg;
    return new Promise(res => {
      let done = false;
      const finish = ok => {
        if (done) return; done = true;
        dlg.removeEventListener('click', onClick);
        dlg.removeEventListener('cancel', onCancel);
        if (dlg.open) dlg.close();
        res(ok);
      };
      const onClick = e => {
        const b = e.target.closest('button[value]');
        if (b) { e.preventDefault(); finish(b.value === 'ok'); }
      };
      const onCancel = () => finish(false);
      dlg.addEventListener('click', onClick);
      dlg.addEventListener('cancel', onCancel);
      dlg.addEventListener('close', () => finish(dlg.returnValue === 'ok'), { once: true });
      dlg.returnValue = '';
      dlg.showModal();
      $('#confirmOk').focus();
    });
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: '0' } });
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    sound('ok'); toast(t('copied'), 'ok');
  }

  /* ───────────── 資料模型 ───────────── */
  function blankCard(i, total) {
    const facet = i < 3 ? '信念' : i < total - 3 ? '認知' : '行動';
    return {
      編號: i + 1, 面向: facet, 時間: '', 秒數: 20, 標題: '', 內容: '', 逐字稿: '',
      繪圖提示詞: buildPrompt(defaultParts(), { 編號: i + 1, 標題: '' }, total)
    };
  }
  function defaultParts() {
    const P = window.PRESETS;
    return { spec: P.b_spec[0], style: P.b_style[0], character: P.b_character[0], titleLine: P.b_titleLine[0], scene: '', labels: '', note: '', rules: P.b_rules[0] };
  }
  function blankData() {
    const d = {
      報告名稱: '', 教材: '', 主要目標: '', 延伸目標: '', 總秒數: 240,
      說明: '每張預計講述20秒，含停頓。', 參考資料: [], 圖卡: []
    };
    for (let i = 0; i < 12; i++) d.圖卡.push(blankCard(i, 12));
    return d;
  }
  function normCard(c, i) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) c = {};
    const out = {};
    for (const k of CARD_KEYS) out[k] = c[k] ?? (k === '編號' ? i + 1 : k === '秒數' ? 20 : '');
    for (const k of Object.keys(c)) if (!(k in out)) out[k] = c[k];   // 保留自訂欄位
    return out;
  }
  function normalize(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error(t('notJson'));
    // 依範本的欄位順序輸出；其他自訂欄位保留在「圖卡」之前
    const d = {};
    for (const k of ['報告名稱', '教材', '主要目標', '延伸目標']) d[k] = obj[k] ?? '';
    d.總秒數 = obj.總秒數 ?? 0;
    d.說明 = obj.說明 ?? '';
    d.參考資料 = Array.isArray(obj.參考資料) ? obj.參考資料.map(String) : obj.參考資料 ? [String(obj.參考資料)] : [];
    for (const k of Object.keys(obj)) if (!(k in d) && k !== '圖卡') d[k] = obj[k];
    d.圖卡 = (Array.isArray(obj.圖卡) ? obj.圖卡 : []).map(normCard);
    return d;
  }

  const cards = () => data.圖卡;
  const sumSecs = () => cards().reduce((a, c) => a + num(c.秒數), 0);
  function computedTimes() {
    let at = 0;
    return cards().map(c => { const s = at; at += num(c.秒數); return fmtTime(s) + '–' + fmtTime(at); });
  }
  const isTimelineAuto = () => { const ts = computedTimes(); return cards().every((c, i) => !c.時間 || c.時間 === ts[i]); };
  function recalcTimes() { const ts = computedTimes(); cards().forEach((c, i) => { c.時間 = ts[i]; }); }

  /* ───────────── 繪圖提示詞：拆解與組合 ───────────── */
  const RULE_RE = /^(以全形豎線|所有中文|文字精簡|勿添加|保留安全)/;
  function parsePrompt(text) {
    const p = { spec: '', style: '', character: '', titleLine: '', scene: '', labels: '', note: '', rules: '' };
    const scene = [], rules = [];
    String(text || '').split('。').map(s => s.trim()).filter(Boolean).forEach(s => {
      if (!p.spec && /^繪製/.test(s)) p.spec = s;
      else if (!p.titleLine && /標題「/.test(s)) {
        p.titleLine = s.replace(/(標題「)[^」]*(」)/, '$1{標題}$2').replace(/「\d{1,3}\s*\/\s*\d{1,3}」/, '「{頁碼}」');
      }
      else if (!p.character && /^(主角|不設定)/.test(s)) p.character = s;
      else if (!p.labels && /^圖中標示「/.test(s)) {
        const m = s.match(/^圖中標示「([\s\S]*?)」(?:，加註「([\s\S]*?)」)?$/);
        if (m) { p.labels = m[1]; p.note = m[2] || ''; } else scene.push(s);
      }
      else if (RULE_RE.test(s)) rules.push(s);
      else if (!p.style && !p.character && !p.titleLine && !scene.length && /(系列|插畫|風|色)/.test(s)) p.style = s;
      else scene.push(s);
    });
    p.scene = scene.join('。');
    p.rules = rules.join('。');
    return p;
  }
  function buildPrompt(p, card, total) {
    const page = pad(card.編號) + ' / ' + pad(total);
    const title = p.titleLine ? p.titleLine.replace(/\{標題\}/g, card.標題 || '').replace(/\{頁碼\}/g, page) : '';
    let labels = '';
    if (p.labels) labels = `圖中標示「${p.labels}」` + (p.note ? `，加註「${p.note}」` : '');
    else if (p.note) labels = `加註「${p.note}」`;
    const segs = [p.spec, p.style, p.character, title, p.scene, labels, p.rules]
      .map(s => String(s || '').trim().replace(/。+$/, '')).filter(Boolean);
    return segs.length ? segs.join('。') + '。' : '';
  }
  function syncPrompt(c) {
    if (!settings.syncPrompt || !c.繪圖提示詞) return;
    const page = pad(c.編號) + ' / ' + pad(cards().length);
    c.繪圖提示詞 = String(c.繪圖提示詞)
      .replace(/(標題「)[^」]*(」)/, (m, a, b) => a + (c.標題 || '') + b)
      .replace(/「\d{1,3}\s*\/\s*\d{1,3}」/, '「' + page + '」');
  }
  function aspectOf(spec) {
    if (/A4/i.test(spec)) return [/直式/.test(spec) ? 210 : 297, /直式/.test(spec) ? 297 : 210];
    const m = String(spec || '').match(/(\d+)\s*[:：]\s*(\d+)/);
    return m ? [Number(m[1]), Number(m[2])] : [16, 9];
  }

  /* ───────────── 歷程（復原／重做）與自動儲存 ───────────── */
  const persist = debounce(() => {
    writeLS(LS_DRAFT, { data, fileName, selected });
  }, 500);
  function commit() {
    const snap = JSON.stringify(data);
    if (snap === lastSnap) return;
    if (lastSnap) { past.push(lastSnap); if (past.length > 200) past.shift(); }
    lastSnap = snap; future = [];
    updateUndoButtons();
    persist();
  }
  const commitSoon = debounce(commit, 450);
  function resetHistory() { past = []; future = []; lastSnap = JSON.stringify(data); updateUndoButtons(); persist(); }
  function undo() {
    commit();
    if (!past.length) { toast(t('nothing')); return; }
    future.push(lastSnap); lastSnap = past.pop(); data = JSON.parse(lastSnap);
    if (selected !== 'meta' && selected >= cards().length) selected = cards().length ? cards().length - 1 : 'meta';
    sound('click'); renderAll(); updateUndoButtons(); persist(); toast(t('undone'));
  }
  function redo() {
    if (!future.length) return;
    past.push(lastSnap); lastSnap = future.pop(); data = JSON.parse(lastSnap);
    sound('click'); renderAll(); updateUndoButtons(); persist(); toast(t('redone'));
  }
  function updateUndoButtons() {
    $('#btnUndo').disabled = !past.length && JSON.stringify(data) === lastSnap;
    $('#btnRedo').disabled = !future.length;
  }

  /* 編輯後的即時更新（不重繪編輯區，以保留游標） */
  function changed() {
    renderNav(); renderPreview(); renderStats(); refreshHints(); refreshBound();
    updateFileName();
    commitSoon();
    updateUndoButtons();
  }
  function refreshHints() {
    liveHints = liveHints.filter(x => x.el.isConnected);
    for (const x of liveHints) {
      const r = x.fn();
      if (r && r.nodeType) { x.el.replaceChildren(r); continue; }
      if (r == null) { x.el.replaceChildren(); continue; }
      x.el.textContent = r.text || '';
      x.el.classList.toggle('warn', !!r.warn);
    }
  }
  function refreshBound() {
    bound = bound.filter(b => b.input.isConnected);
    for (const b of bound) {
      if (document.activeElement === b.input) continue;
      const v = b.get() ?? '';
      if (b.input.value !== String(v)) b.input.value = v;
    }
  }

  /* ───────────── 共用下拉選單（可選取亦可自行輸入） ───────────── */
  const menu = $('#comboMenu');
  let menuAnchor = null;
  function openMenu(anchor, items, onPick, current, decor) {
    items = uniq(items);
    if (!items.length) { sound('error'); return; }
    if (menuAnchor === anchor && !menu.hidden) { closeMenu(); return; }
    menu.innerHTML = '';
    items.forEach(v => {
      const dot = decor ? decor(v) : null;
      const b = h('button', { type: 'button', role: 'option', class: 'combo-opt' + (v === current ? ' current' : ''), 'aria-selected': String(v === current) },
        dot ? h('span', { class: 'opt-dot', 'aria-hidden': 'true', style: { background: dot } }) : null, h('span', null, v));
      b.addEventListener('click', () => { closeMenu(true); onPick(v); sound('click'); });
      menu.append(b);
    });
    menuAnchor = anchor;
    menu.hidden = false;
    const box = (anchor.closest('.combo') || anchor).getBoundingClientRect();
    const w = Math.min(Math.max(box.width, 240), window.innerWidth - 16);
    menu.style.width = w + 'px';
    menu.style.left = Math.min(Math.max(8, box.left), window.innerWidth - w - 8) + 'px';
    const below = window.innerHeight - box.bottom - 8;
    const mh = Math.min(320, menu.scrollHeight);
    if (below < mh && box.top > below) { menu.style.top = ''; menu.style.bottom = (window.innerHeight - box.top + 4) + 'px'; }
    else { menu.style.bottom = ''; menu.style.top = (box.bottom + 4) + 'px'; }
    anchor.setAttribute('aria-expanded', 'true');
    (menu.querySelector('.current') || menu.firstChild).focus();
  }
  function closeMenu(keepFocus) {
    if (menu.hidden) return;
    menu.hidden = true;
    if (menuAnchor) {
      menuAnchor.setAttribute('aria-expanded', 'false');
      if (keepFocus === false) menuAnchor.focus();
    }
    menuAnchor = null;
  }
  menu.addEventListener('keydown', e => {
    const opts = $$('.combo-opt', menu);
    const i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); opts[(i + 1) % opts.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); opts[(i - 1 + opts.length) % opts.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); opts[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(false); }
  });
  document.addEventListener('pointerdown', e => {
    if (!menu.hidden && !menu.contains(e.target) && e.target !== menuAnchor) closeMenu();
  });
  window.addEventListener('resize', () => closeMenu());

  function insertAtCursor(input, text) {
    const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? s;
    input.focus();
    input.setRangeText(text, s, e, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* 欄位元件 */
  function fieldLabel(key) {
    return settings.lang === 'en' ? [iconTile(key), t('f_' + key), ' ', h('code', null, key)] : [iconTile(key), t('f_' + key)];
  }
  function field(o) {
    const id = 'fld' + (++uid);
    const input = o.multiline
      ? h('textarea', { id, rows: o.rows || 3, class: 'inp', spellcheck: 'false' })
      : h('input', { id, type: 'text', class: 'inp', autocomplete: 'off', inputmode: o.numeric ? 'numeric' : null, placeholder: o.placeholder || null });
    input.value = o.value ?? '';
    input.addEventListener('input', () => { o.onInput(input.value); });
    if (o.get) bound.push({ input, get: o.get });

    const wrap = h('div', { class: 'combo' + (o.multiline ? ' multi' : '') }, input);
    if (o.options) {
      const btn = h('button', {
        type: 'button', class: 'combo-btn', title: t('openList'), 'aria-label': t('openList'),
        'aria-haspopup': 'listbox', 'aria-expanded': 'false'
      }, '▾');
      btn.addEventListener('click', () => openMenu(btn, o.options(), v => {
        input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
      }, input.value, o.decor));
      input.addEventListener('keydown', e => {
        if ((e.altKey && e.key === 'ArrowDown') || (!o.multiline && e.key === 'ArrowDown')) { e.preventDefault(); btn.click(); }
      });
      wrap.append(btn);
    }
    const head = h('div', { class: 'field-head' }, h('label', { for: id }, o.label));
    const tools = h('div', { class: 'field-tools' });
    if (o.phrases) {
      const pb = h('button', { type: 'button', class: 'chip-btn', 'aria-haspopup': 'listbox' }, '＋ ' + t('insertPhrase'));
      pb.addEventListener('click', () => openMenu(pb, o.phrases(), v => insertAtCursor(input, v)));
      tools.append(pb);
    }
    if (o.tools) tools.append(...[].concat(o.tools));
    if (tools.childNodes.length) head.append(tools);

    const f = h('div', { class: 'field' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '') }, head, wrap);
    if (o.hint) { const he = h('div', { class: 'hint', 'aria-live': 'polite' }); f.append(he); liveHints.push({ el: he, fn: o.hint }); }
    if (o.live) { const le = h('div', { class: 'live' }); f.append(le); liveHints.push({ el: le, fn: o.live }); }
    f.input = input;
    return f;
  }

  /* ───────────── 導覽列 ───────────── */
  function renderNav() {
    $('#navMeta').classList.toggle('active', selected === 'meta');
    $('#navMeta').setAttribute('aria-current', selected === 'meta' ? 'true' : 'false');
    $('#navMetaTitle').textContent = data.報告名稱 || t('untitled');
    $('#cardCount').textContent = cards().length;

    const list = $('#cardList');
    list.innerHTML = '';
    cards().forEach((c, i) => {
      const btn = h('button', {
        type: 'button', class: 'card-item' + (selected === i ? ' active' : ''),
        'aria-current': selected === i ? 'true' : 'false', draggable: 'true',
        style: facetStyle(c.面向)
      },
        h('span', { class: 'ci-num' }, pad(c.編號), h('i', { class: 'ci-emoji', 'aria-hidden': 'true' }, FACET_EMOJI[facetKind(c.面向)])),
        h('span', { class: 'ci-main' },
          h('span', { class: 'ci-title' }, c.標題 || t('pv_empty')),
          h('span', { class: 'ci-sub' }, [c.面向, c.時間].filter(Boolean).join('・'))
        ),
        h('span', { class: 'ci-sec' }, num(c.秒數) + 's')
      );
      btn.addEventListener('click', () => select(i));
      btn.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-card', String(i)); e.dataTransfer.effectAllowed = 'move'; btn.classList.add('dragging'); });
      btn.addEventListener('dragend', () => btn.classList.remove('dragging'));
      btn.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/x-card')) { e.preventDefault(); btn.classList.add('drop-target'); } });
      btn.addEventListener('dragleave', () => btn.classList.remove('drop-target'));
      btn.addEventListener('drop', e => {
        e.preventDefault(); e.stopPropagation(); btn.classList.remove('drop-target');
        const from = Number(e.dataTransfer.getData('text/x-card'));
        if (Number.isInteger(from) && from !== i) moveCard(from, i);
      });
      list.append(h('li', null, btn));
    });

    // 單欄（水平捲動）時，把目前的圖卡捲入可視範圍
    const act = list.querySelector('.card-item.active');
    if (act && list.scrollWidth > list.clientWidth) {
      const li = act.parentElement;
      const x = li.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
      if (x < list.scrollLeft || x + li.offsetWidth > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = x - list.clientWidth / 2 + li.offsetWidth / 2;
      }
    }

    const tl = $('#timeline');
    tl.innerHTML = '';
    const total = sumSecs() || 1;
    cards().forEach((c, i) => {
      tl.append(h('span', {
        class: 'tl-seg' + (selected === i ? ' active' : ''),
        style: { flexGrow: String(Math.max(num(c.秒數), 0.5) / total), background: `linear-gradient(90deg, ${facetColor(c.面向)}, ${facetColor2(c.面向)})` },
        title: `${pad(c.編號)} ${c.標題 || ''} (${num(c.秒數)}s)`
      }));
    });
  }

  function renderStats() {
    const box = $('#stats');
    box.innerHTML = '';
    const total = num(data.總秒數), sum = sumSecs();
    box.append(h('div', { class: 'stat-row' },
      h('div', { class: 'stat s1' }, h('span', { class: 'stat-ico', 'aria-hidden': 'true' }, '🗂️'), h('b', null, cards().length), h('small', null, t('st_cards'))),
      h('div', { class: 'stat s2' + (sum !== total ? ' bad' : '') }, h('span', { class: 'stat-ico', 'aria-hidden': 'true' }, '⏳'), h('b', null, sum), h('small', null, t('st_secs'))),
      h('div', { class: 'stat s3' }, h('span', { class: 'stat-ico', 'aria-hidden': 'true' }, '🎯'), h('b', null, total), h('small', null, t('st_target')))
    ));
    const warns = validate();
    const ul = h('ul', { class: 'warn-list' });
    if (!warns.length) ul.append(h('li', { class: 'good' }, '✅ ' + t('allGood')));
    warns.slice(0, 8).forEach(w => {
      const li = h('li', null, '⚠️ ' + w.msg);
      if (w.go != null) { li.tabIndex = 0; li.classList.add('link'); li.addEventListener('click', () => select(w.go)); li.addEventListener('keydown', e => { if (e.key === 'Enter') select(w.go); }); }
      ul.append(li);
    });
    if (warns.length > 8) ul.append(h('li', { class: 'more' }, `… +${warns.length - 8}`));
    box.append(ul);
  }
  function validate() {
    const w = [];
    if (cards().length !== 12) w.push({ msg: t('warn_count', { n: cards().length }) });
    const sum = sumSecs(), total = num(data.總秒數);
    if (sum !== total) w.push({ msg: t('warn_sum', { sum, total }), go: 'meta' });
    cards().forEach((c, i) => {
      const empty = ['面向', '標題', '內容', '逐字稿', '繪圖提示詞'].filter(k => !String(c[k] ?? '').trim());
      if (empty.length) w.push({ msg: t('warn_empty', { n: i + 1, f: empty.map(k => t('f_' + k)).join('、') }), go: i });
      const est = charCount(c.逐字稿) / READ_RATE;
      if (num(c.秒數) && est > num(c.秒數) * 1.1) w.push({ msg: t('warn_long', { n: i + 1, s: num(c.秒數) }), go: i });
    });
    return w;
  }

  /* ───────────── 編輯區 ───────────── */
  function select(i) {
    closeMenu();
    selected = i;
    sound('click');
    renderNav(); renderEditor(); renderPreview();
    persist();
    if (document.documentElement.dataset.layout === 'single') $('#editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderEditor() {
    const ed = $('#editor');
    ed.innerHTML = '';
    liveHints = []; bound = [];
    if (selected === 'meta' || !cards()[selected]) { selected = 'meta'; ed.append(metaEditor()); }
    else ed.append(cardEditor(selected));
    refreshHints();
  }

  function setMeta(key, v) { data[key] = coerce(key, v); changed(); }

  function metaEditor() {
    const P = window.PRESETS;
    const recent = readLS(LS_RECENT, []);
    const goalNums = () => uniq([data.主要目標, data.延伸目標].join(' ').match(/SDG\s*\d+/gi) || []).map(s => s.replace(/\D/g, ''));

    const root = h('div', { class: 'ed' });
    root.append(h('header', { class: 'ed-hero' },
      h('div', { class: 'hero-text' },
        h('span', { class: 'hero-kicker' }, '✨ ' + t('heroKicker')),
        h('h1', null, t('metaTitle')),
        h('p', null, t('metaDesc'))),
      h('img', { class: 'hero-img', src: 'images/hero.svg', alt: '', width: '640', height: '240' })
    ));

    const sdgDecor = v => { const n = sdgNum(v); return n ? P.sdgColor(n) : null; };
    const gBasic = h('div', { class: 'grid' }), gGoal = h('div', { class: 'grid' }), gTime = h('div', { class: 'grid' });
    gBasic.append(
      field({ label: fieldLabel('報告名稱'), value: data.報告名稱, wide: true, get: () => data.報告名稱,
        options: () => recent.concat(data.報告名稱 ? [data.報告名稱] : []), onInput: v => setMeta('報告名稱', v) }),
      field({ label: fieldLabel('教材'), value: data.教材, wide: true, multiline: true, rows: 2, get: () => data.教材,
        options: () => P.教材.concat(data.教材 ? [data.教材] : []), onInput: v => setMeta('教材', v) }));
    gGoal.append(
      field({ label: fieldLabel('主要目標'), value: data.主要目標, get: () => data.主要目標, decor: sdgDecor,
        options: () => P.sdg(settings.lang), onInput: v => setMeta('主要目標', v), live: () => sdgBadge(data.主要目標) }),
      field({ label: fieldLabel('延伸目標'), value: data.延伸目標, get: () => data.延伸目標, decor: sdgDecor,
        options: () => [''].concat(P.sdg(settings.lang)), onInput: v => setMeta('延伸目標', v), live: () => sdgBadge(data.延伸目標) }));
    gTime.append(
      field({ label: fieldLabel('總秒數'), value: data.總秒數, numeric: true, get: () => data.總秒數,
        options: () => P.總秒數.concat(String(sumSecs())), onInput: v => setMeta('總秒數', v),
        hint: () => ({ text: t('h_總秒數', { sum: sumSecs() }), warn: sumSecs() !== num(data.總秒數) }),
        tools: h('button', { type: 'button', class: 'chip-btn', onclick: () => { data.總秒數 = sumSecs(); sound('ok'); changed(); } }, t('autoSum')) }),
      field({ label: fieldLabel('說明'), value: data.說明, wide: true, multiline: true, rows: 4, get: () => data.說明,
        phrases: () => P.說明, onInput: v => setMeta('說明', v),
        hint: () => ({ text: t('h_內容', { n: charCount(data.說明) }) }) })
    );
    root.append(
      section('📝', t('sec_basic'), 'var(--violet)', gBasic),
      section('🌍', t('sec_goals'), 'var(--coral)', gGoal),
      section('⏱️', t('sec_timing'), 'var(--orange)', gTime));

    // 參考資料（可增減）
    const refBox = h('div', { class: 'refs' });
    const refList = h('div', { class: 'ref-list' });
    const drawRefs = () => {
      refList.innerHTML = '';
      data.參考資料.forEach((r, i) => {
        const f = field({
          label: h('span', { class: 'ref-no' }, '#' + (i + 1)), value: r, get: () => data.參考資料[i],
          options: () => P.參考資料.concat(goalNums().map(P.sdgUrl)),
          onInput: v => { data.參考資料[i] = v; changed(); },
          tools: [
            r && /^https?:\/\//.test(r) ? h('a', { class: 'chip-btn', href: r, target: '_blank', rel: 'noopener' }, '↗') : null,
            h('button', { type: 'button', class: 'chip-btn danger', title: t('removeRef'), onclick: () => { data.參考資料.splice(i, 1); sound('del'); drawRefs(); changed(); commit(); } }, '✕')
          ].filter(Boolean)
        });
        refList.append(f);
      });
    };
    drawRefs();
    const addRef = h('button', { type: 'button', class: 'btn ghost small', onclick: () => {
      data.參考資料.push(''); sound('click'); drawRefs(); changed(); commit();
      const last = refList.lastElementChild; if (last) last.input.focus();
    } }, '＋ ' + t('addRef'));
    refBox.append(refList, addRef);
    root.append(section('🔗', t('f_參考資料'), 'var(--sky)', refBox));

    // 批次工具
    root.append(section('🛠️', t('sec_tools'), 'var(--teal)', h('div', { class: 'bulk' },
      h('button', { type: 'button', class: 'btn', onclick: () => { recalcTimes(); sound('ok'); toast(t('recalcDone'), 'ok'); changed(); commit(); } }, '⏱️ ' + t('recalcAll')),
      h('button', { type: 'button', class: 'btn', onclick: () => copyText(cards().map(c => `【${pad(c.編號)}】${c.標題}\n${c.繪圖提示詞}`).join('\n\n')) }, '📋 ' + t('copyAllPrompts'))
    )));
    return root;
  }

  function setCard(i, key, v) {
    const c = cards()[i];
    const autoTime = isTimelineAuto();
    const autoSum = num(data.總秒數) === sumSecs();
    c[key] = coerce(key, v);
    if (key === '秒數') { if (autoTime) recalcTimes(); if (autoSum) data.總秒數 = sumSecs(); }
    if (key === '標題' || key === '編號') syncPrompt(c);
    changed();
  }

  function cardEditor(i) {
    const P = window.PRESETS;
    const c = cards()[i];
    const n = cards().length;
    const root = h('div', { class: 'ed', style: facetStyle(c.面向) });

    // 標頭與操作
    const nav = h('div', { class: 'ed-actions' },
      h('button', { type: 'button', class: 'btn small icon-only', title: t('prevCard'), 'aria-label': t('prevCard'), disabled: i === 0, onclick: () => select(i - 1) }, '‹'),
      h('button', { type: 'button', class: 'btn small icon-only', title: t('nextCard'), 'aria-label': t('nextCard'), disabled: i === n - 1, onclick: () => select(i + 1) }, '›'),
      h('span', { class: 'sep' }),
      h('button', { type: 'button', class: 'btn small icon-only', title: t('moveUp'), 'aria-label': t('moveUp'), disabled: i === 0, onclick: () => moveCard(i, i - 1) }, '⬆'),
      h('button', { type: 'button', class: 'btn small icon-only', title: t('moveDown'), 'aria-label': t('moveDown'), disabled: i === n - 1, onclick: () => moveCard(i, i + 1) }, '⬇'),
      h('button', { type: 'button', class: 'btn small icon-only', title: t('duplicate'), 'aria-label': t('duplicate'), onclick: () => duplicateCard(i) }, '⧉'),
      h('button', { type: 'button', class: 'btn small icon-only danger', title: t('remove'), 'aria-label': t('remove'), onclick: () => removeCard(i) }, '🗑')
    );
    const fImg = h('img', { class: 'facet-img', src: facetImg(c.面向), alt: '', width: '84', height: '84' });
    const subTitle = h('p', { class: 'ed-sub' }, c.標題 || t('pv_empty'));
    liveHints.push({ el: subTitle, fn: () => ({ text: c.標題 || t('pv_empty') }) });
    root.append(h('header', { class: 'ed-head card-head' },
      h('div', { class: 'card-head-main' }, fImg,
        h('div', null,
          h('span', { class: 'facet-pill' }, FACET_EMOJI[facetKind(c.面向)] + ' ' + (c.面向 || '—')),
          h('h1', null, t('cardTitle', { n: i + 1 })),
          subTitle)
      ), nav));

    const grid = h('div', { class: 'grid four' });
    grid.append(
      field({ label: fieldLabel('編號'), value: c.編號, numeric: true, get: () => c.編號,
        options: () => Array.from({ length: Math.max(n, 12) }, (_, k) => String(k + 1)), onInput: v => setCard(i, '編號', v) }),
      field({ label: fieldLabel('面向'), value: c.面向, get: () => c.面向,
        options: () => P.面向.concat(cards().map(x => x.面向)),
        decor: v => facetColor(v),
        onInput: v => {
          setCard(i, '面向', v);
          root.style.setProperty('--facet', facetColor(v)); root.style.setProperty('--facet2', facetColor2(v));
          $('.facet-pill', root).textContent = FACET_EMOJI[facetKind(v)] + ' ' + (v || '—');
          fImg.src = facetImg(v);
        } }),
      field({ label: fieldLabel('秒數'), value: c.秒數, numeric: true, get: () => c.秒數,
        options: () => P.秒數, onInput: v => setCard(i, '秒數', v) }),
      field({ label: fieldLabel('時間'), value: c.時間, get: () => c.時間,
        options: () => [computedTimes()[i]], onInput: v => setCard(i, '時間', v),
        hint: () => { const v = computedTimes()[i]; return { text: t('h_時間', { v }), warn: c.時間 !== v }; } })
    );
    root.append(section('⚙️', t('sec_cardBasic'), 'var(--sky)', grid));

    const grid2 = h('div', { class: 'grid' });
    grid2.append(
      field({ label: fieldLabel('標題'), value: c.標題, wide: true, get: () => c.標題,
        options: () => P.標題.concat(readLS(LS_RECENT, [])),
        onInput: v => setCard(i, '標題', v), hint: () => ({ text: t('h_內容', { n: charCount(c.標題) }), warn: charCount(c.標題) > 14 }) }),
      field({ label: fieldLabel('內容'), value: c.內容, wide: true, multiline: true, rows: 3, get: () => c.內容,
        phrases: () => P.內容片語, onInput: v => setCard(i, '內容', v),
        hint: () => ({ text: t('h_內容', { n: charCount(c.內容) }), warn: charCount(c.內容) > 80 }) }),
      field({ label: fieldLabel('逐字稿'), value: c.逐字稿, wide: true, multiline: true, rows: 4, get: () => c.逐字稿,
        phrases: () => P.逐字稿片語, onInput: v => setCard(i, '逐字稿', v),
        hint: () => {
          const nn = charCount(c.逐字稿), s = Math.round(nn / READ_RATE);
          return { text: t('h_逐字稿', { n: nn, s, r: READ_RATE }), warn: num(c.秒數) && s > num(c.秒數) * 1.1 };
        } })
    );
    root.append(section('✍️', t('sec_text'), 'var(--violet)', grid2));

    // 繪圖提示詞 + 建構器
    const builderInputs = {};
    const promptField = field({
      label: fieldLabel('繪圖提示詞'), value: c.繪圖提示詞, wide: true, multiline: true, rows: 7, cls: 'prompt-field',
      get: () => c.繪圖提示詞,
      onInput: v => {
        setCard(i, '繪圖提示詞', v);
        const p = parsePrompt(v);
        for (const k in builderInputs) if (document.activeElement !== builderInputs[k]) builderInputs[k].value = p[k];
      },
      hint: () => ({ text: t('h_內容', { n: charCount(c.繪圖提示詞) }) }),
      tools: h('button', { type: 'button', class: 'chip-btn', onclick: () => copyText(c.繪圖提示詞) }, '📋 ' + t('copyPrompt'))
    });

    const sync = h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: settings.syncPrompt ? true : null, onchange: e => { settings.syncPrompt = e.target.checked; saveSettings(); sound('toggle'); } }),
      h('span', null, t('syncPrompt')));

    const parts = parsePrompt(c.繪圖提示詞);
    const others = key => cards().filter((_, k) => k !== i).map(x => parsePrompt(x.繪圖提示詞)[key]);
    const onPart = () => {
      const p = {};
      for (const k in builderInputs) p[k] = builderInputs[k].value;
      c.繪圖提示詞 = buildPrompt(p, c, cards().length);
      changed();
    };
    const bGrid = h('div', { class: 'grid' });
    const def = [
      ['spec', false, 1], ['style', true, 2], ['character', true, 2], ['titleLine', true, 2],
      ['scene', true, 3], ['labels', true, 2], ['note', false, 1], ['rules', true, 2]
    ];
    for (const [k, multi, rows] of def) {
      const f = field({
        label: [iconTile(k), t('b_' + k)], value: parts[k], wide: k !== 'spec' && k !== 'note', multiline: multi, rows,
        options: () => {
          if (k === 'labels') return [c.標題, (c.內容 || '').split(/[。，]/)[0]].concat(others(k));
          return (P['b_' + k] || []).concat(others(k));
        },
        onInput: onPart
      });
      builderInputs[k] = f.input;
      bGrid.append(f);
    }
    const applyAll = h('button', { type: 'button', class: 'btn small', onclick: async () => {
      if (!(await confirmBox(t('confirmApplyShared')))) return;
      const src = parsePrompt(c.繪圖提示詞);
      cards().forEach(x => {
        const p = parsePrompt(x.繪圖提示詞);
        for (const k of ['spec', 'style', 'character', 'titleLine', 'rules']) p[k] = src[k];
        x.繪圖提示詞 = buildPrompt(p, x, cards().length);
      });
      sound('ok'); toast(t('appliedShared', { n: cards().length }), 'ok'); changed(); commit();
    } }, '🔁 ' + t('applyShared'));

    const details = h('details', { class: 'builder', open: true },
      h('summary', null, '🧩 ' + t('builder')),
      h('p', { class: 'muted small' }, t('builderHint')),
      bGrid, applyAll);
    root.append(section('🎨', t('sec_art'), 'var(--pink)', promptField, sync, details));

    return root;
  }

  /* 結構操作 */
  function structural(fn) {
    const autoTime = isTimelineAuto();
    const autoSum = num(data.總秒數) === sumSecs();
    fn();
    cards().forEach((c, k) => { c.編號 = k + 1; });
    if (autoTime) recalcTimes();
    if (autoSum) data.總秒數 = sumSecs();
    cards().forEach(syncPrompt);
    renderAll(); commit();
  }
  function moveCard(from, to) {
    if (to < 0 || to >= cards().length) return;
    structural(() => { const [c] = cards().splice(from, 1); cards().splice(to, 0, c); });
    selected = to; sound('click'); renderAll();
  }
  function duplicateCard(i) {
    structural(() => { cards().splice(i + 1, 0, JSON.parse(JSON.stringify(cards()[i]))); });
    select(i + 1);
  }
  function addCard() {
    structural(() => {
      const n = cards().length;
      const tpl = n ? parsePrompt(cards()[n - 1].繪圖提示詞) : defaultParts();
      const c = blankCard(n, n + 1);
      c.面向 = n ? cards()[n - 1].面向 : c.面向;
      c.秒數 = n ? cards()[n - 1].秒數 : 20;
      c.繪圖提示詞 = buildPrompt(Object.assign(tpl, { scene: '', labels: '', note: '' }), c, n + 1);
      cards().push(c);
    });
    select(cards().length - 1);
  }
  async function removeCard(i) {
    if (!(await confirmBox(t('confirmRemove', { t: cards()[i].標題 || pad(i + 1) })))) return;
    structural(() => cards().splice(i, 1));
    selected = cards().length ? Math.min(i, cards().length - 1) : 'meta';
    sound('del'); renderAll();
  }

  /* ───────────── 預覽 ───────────── */
  function cardPreview(c, i, mini) {
    const p = parsePrompt(c.繪圖提示詞);
    const [w, hh] = aspectOf(p.spec);
    const labels = String(p.labels || '').split('｜').map(s => s.trim()).filter(Boolean);
    const el = h('div', {
      class: 'pv-card' + (mini ? ' mini' : '') + (hh > w ? ' tall' : ''),
      style: Object.assign({ aspectRatio: `${w} / ${hh}` }, facetStyle(c.面向))
    }, h('div', { class: 'pv-inner' },
      h('div', { class: 'pv-top' },
        h('h3', { class: 'pv-title' }, c.標題 || t('pv_empty')),
        h('span', { class: 'pv-page' }, pad(c.編號) + ' / ' + pad(cards().length))),
      h('div', { class: 'pv-body' },
        h('p', { class: 'pv-content' }, c.內容 || ''),
        h('img', { class: 'pv-art', src: facetImg(c.面向), alt: '', loading: 'lazy' })),
      labels.length || p.note ? h('div', { class: 'pv-labels' },
        labels.map(l => h('span', { class: 'pv-chip' }, l)),
        p.note ? h('span', { class: 'pv-note' }, p.note) : null) : null,
      h('div', { class: 'pv-foot' },
        h('span', { class: 'pv-facet' }, c.面向 || '—'),
        h('span', null, [c.時間, num(c.秒數) + 's'].filter(Boolean).join('・')))
    ));
    if (mini) {
      el.tabIndex = 0; el.setAttribute('role', 'button');
      el.addEventListener('click', () => { select(i); setTab('card'); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(i); setTab('card'); } });
    }
    return el;
  }

  function renderPreview() {
    const box = $('#tabCard');
    box.innerHTML = '';
    if (selected === 'meta' || !cards()[selected]) {
      const badges = [data.主要目標, data.延伸目標].map(sdgBadge).filter(Boolean);
      box.append(h('div', { class: 'cover' },
        h('img', { class: 'cover-img', src: 'images/hero.svg', alt: '' }),
        badges.length ? h('div', { class: 'cover-badges' }, badges)
          : h('p', { class: 'cover-kicker' }, [data.主要目標, data.延伸目標].filter(Boolean).join('　＋　') || 'SDGs'),
        h('h2', null, data.報告名稱 || t('untitled')),
        h('p', { class: 'cover-meta' }, `${cards().length} × ${t('cards')}・${num(data.總秒數)}s`),
        data.教材 ? h('p', { class: 'cover-src' }, '📚 ' + data.教材) : null,
        data.說明 ? h('p', { class: 'cover-note' }, data.說明) : null,
        data.參考資料.filter(Boolean).length ? h('ul', { class: 'cover-refs' },
          data.參考資料.filter(Boolean).map(r => h('li', null, /^https?:\/\//.test(r) ? h('a', { href: r, target: '_blank', rel: 'noopener' }, r) : r))) : null
      ));
    } else {
      const c = cards()[selected];
      box.append(cardPreview(c, selected, false));
      box.append(h('div', { class: 'pv-script' },
        h('h4', null, '🎙️ ' + t('f_逐字稿')),
        h('p', null, c.逐字稿 || t('pv_empty'))));
      box.append(h('div', { class: 'pv-prompt' },
        h('div', { class: 'pv-prompt-head' }, h('h4', null, '🎨 ' + t('f_繪圖提示詞')),
          h('button', { type: 'button', class: 'btn small', onclick: () => copyText(c.繪圖提示詞) }, t('copy'))),
        h('p', null, c.繪圖提示詞 || t('pv_empty'))));
    }
    if (previewTab === 'overview') renderOverview();
    if (previewTab === 'json') renderJson();
  }
  function renderOverview() {
    const box = $('#tabOverview');
    box.innerHTML = '';
    if (!cards().length) { box.append(h('p', { class: 'muted' }, t('noCards'))); return; }
    box.append(h('p', { class: 'muted small' }, t('overviewHint')));
    box.append(h('div', { class: 'ov-grid' }, cards().map((c, i) => {
      const m = cardPreview(c, i, true);
      if (selected === i) m.classList.add('active');
      return m;
    })));
  }
  function highlightJson(str) {
    const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc.replace(/("(?:\\.|[^"\\])*")(\s*:)?|\b(-?\d+(?:\.\d+)?)\b|\b(true|false|null)\b/g, (m, s, colon, n, b) => {
      if (s) return colon ? `<span class="j-key">${s}</span>${colon}` : `<span class="j-str">${s}</span>`;
      if (n) return `<span class="j-num">${n}</span>`;
      return `<span class="j-bool">${b}</span>`;
    });
  }
  function renderJson() {
    if (!$('#jsonRaw').hidden) return;     // 正在直接編輯時不覆蓋
    $('#jsonView').innerHTML = highlightJson(JSON.stringify(data, null, 2));
  }
  function setTab(name) {
    previewTab = name;
    $$('.tab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
    $('#tabCard').hidden = name !== 'card';
    $('#tabOverview').hidden = name !== 'overview';
    $('#tabJson').hidden = name !== 'json';
    if (name === 'overview') renderOverview();
    if (name === 'json') renderJson();
  }

  function updateFileName() {
    $('#fileName').textContent = fileName || ((data.報告名稱 || t('untitled')) + '.json');
  }
  function renderAll() {
    renderNav(); renderEditor(); renderPreview(); renderStats(); updateFileName(); updateUndoButtons();
  }

  /* ───────────── 檔案：載入 / 儲存 ───────────── */
  function loadData(obj, name, msg) {
    data = normalize(obj);
    fileName = name || '';
    selected = 'meta';
    resetHistory();
    renderAll();
    if (msg !== false) { sound('ok'); toast(t('loaded', { name: name || t('loadSample') }), 'ok'); }
  }
  function readFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try { loadData(JSON.parse(String(r.result).replace(/^\uFEFF/, '')), file.name); }
      catch (e) { sound('error'); toast(t('loadFail', { msg: e.message }), 'error'); }
    };
    r.onerror = () => { sound('error'); toast(t('loadFail', { msg: r.error }), 'error'); };
    r.readAsText(file, 'utf-8');
  }
  function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim().slice(0, 60); }
  function download() {
    commit();
    const name = fileName || ((safeName(data.報告名稱) || 'knowledge-cards') + '.json');
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    fileName = name; updateFileName(); persist();
    if (data.報告名稱) writeLS(LS_RECENT, uniq([data.報告名稱].concat(readLS(LS_RECENT, []))).slice(0, 10));
    sound('ok'); toast(t('downloaded', { name }), 'ok');
  }

  /* ───────────── ⚙️ 顯示與操作設定 ───────────── */
  const SETTING_DEFS = [
    { key: 'fullscreen', color: 'var(--sky)', icon: '⛶', opts: [[true, 'on'], [false, 'off']] },
    { key: 'sound', color: 'var(--pink)', icon: '🔊', opts: [[true, 'on'], [false, 'off']] },
    { key: 'device', color: 'var(--violet)', icon: '📱', opts: ['auto', 'mobile', 'tablet', 'desktop'] },
    { key: 'layout', color: 'var(--teal)', icon: '🧭', opts: ['auto', 'portrait', 'landscape'] },
    { key: 'lang', color: 'var(--green)', icon: '🌐', opts: [['zh-TW', 'zh'], ['en', 'en']] },
    { key: 'font', color: 'var(--orange)', icon: '🔠', opts: ['small', 'normal', 'large'] },
    { key: 'theme', color: 'var(--coral)', icon: '🎨', opts: ['system', 'light', 'dark'] }
  ];
  function renderSettings() {
    const body = $('#settingsBody');
    body.innerHTML = '';
    const root = document.documentElement;
    SETTING_DEFS.forEach(def => {
      const name = 'set-' + def.key;
      const opts = def.opts.map(o => Array.isArray(o) ? o : [o, o]);
      let now = '';
      if (def.key === 'device' && settings.device === 'auto') now = t(root.dataset.device);
      if (def.key === 'layout' && settings.layout === 'auto') now = t(root.dataset.orient);
      if (def.key === 'theme' && settings.theme === 'system') now = t(root.dataset.themeEff);
      const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('s_' + def.key) },
        opts.map(([val, lab]) => {
          const id = name + '-' + String(val);
          return [
            h('input', { type: 'radio', id, name, value: String(val), checked: settings[def.key] === val ? true : null,
              onchange: () => setSetting(def.key, val) }),
            h('label', { for: id }, t(lab))
          ];
        }));
      body.append(h('div', { class: 'set-row' },
        h('div', { class: 'set-label' },
          h('span', { class: 'set-ico', 'aria-hidden': 'true', style: { '--fc': def.color } }, def.icon),
          h('span', null, h('strong', null, t('s_' + def.key)), now ? h('small', null, t('s_now', { v: now })) : null)),
        group));
    });
  }
  function saveSettings() {
    const s = Object.assign({}, settings); delete s.fullscreen;
    writeLS(LS_SET, s);
  }
  async function setSetting(key, val) {
    if (key === 'fullscreen') {
      const el = document.documentElement;
      try {
        if (val && !document.fullscreenElement) {
          if (!el.requestFullscreen) throw new Error('unsupported');
          await el.requestFullscreen();
        } else if (!val && document.fullscreenElement) await document.exitFullscreen();
        settings.fullscreen = val;
      } catch (e) { settings.fullscreen = !!document.fullscreenElement; toast(t('fsUnsupported'), 'error'); }
      sound('toggle'); renderSettings(); return;
    }
    settings[key] = val;
    if (key === 'sound' && val) { settings.sound = true; }
    saveSettings();
    applySettings();
    sound('toggle');
    if (key === 'lang') { applyStatic(); renderAll(); }
    renderSettings();
    const focusEl = $(`#set-${key}-${String(val)}`);
    if (focusEl) focusEl.focus();
  }
  function applyLayout() {
    const root = document.documentElement;
    const w = window.innerWidth, hgt = window.innerHeight;
    const dev = settings.device === 'auto' ? (w < 640 ? 'mobile' : w < 1100 ? 'tablet' : 'desktop') : settings.device;
    const ori = settings.layout === 'auto' ? (w >= hgt ? 'landscape' : 'portrait') : settings.layout;
    root.dataset.device = dev;
    root.dataset.orient = ori;
    root.dataset.frame = settings.device === 'auto' ? 'none' : dev;
    let layout = ori === 'portrait' ? 'single' : dev === 'desktop' ? 'three' : 'two';
    if (dev === 'mobile' && ori === 'landscape' && settings.device === 'auto' && w < 640) layout = 'single';
    root.dataset.layout = layout;
  }
  const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
  function applySettings() {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.font = settings.font;
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && darkMQ.matches);
    root.dataset.themeEff = dark ? 'dark' : 'light';
    root.lang = settings.lang === 'en' ? 'en' : 'zh-Hant-TW';
    const meta = document.querySelectorAll('meta[name="theme-color"]');
    meta.forEach(m => m.setAttribute('content', dark ? '#121826' : '#1d2a44'));
    applyLayout();
  }
  function applyStatic() {
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', t(el.dataset.i18nTitle)); });
    document.title = t('appName');
  }

  /* ───────────── 事件綁定 ───────────── */
  function bindUI() {
    $('#btnUpload').addEventListener('click', () => { sound('click'); $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', e => { readFile(e.target.files[0]); e.target.value = ''; });
    $('#btnSample').addEventListener('click', async () => {
      if (await confirmBox(t('confirmSample'))) loadData(JSON.parse(JSON.stringify(window.SAMPLE_DATA)), '範本.json');
    });
    $('#btnNew').addEventListener('click', async () => {
      if (await confirmBox(t('confirmNew'))) { data = blankData(); recalcTimes(); loadData(data, '', false); sound('ok'); }
    });
    $('#btnSave').addEventListener('click', download);
    $('#btnUndo').addEventListener('click', undo);
    $('#btnRedo').addEventListener('click', redo);
    $('#btnSettings').addEventListener('click', () => { renderSettings(); $('#settingsDialog').showModal(); sound('open'); });
    $('#btnResetSettings').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      settings = Object.assign({}, DEFAULT_SETTINGS);
      saveSettings(); applySettings(); applyStatic(); renderAll(); renderSettings(); sound('toggle');
    });
    $('#navMeta').addEventListener('click', () => select('meta'));
    $('#btnAddCard').addEventListener('click', addCard);
    $$('.tab').forEach(b => b.addEventListener('click', () => { setTab(b.dataset.tab); sound('click'); }));

    // JSON 直接編輯
    $('#btnCopyJson').addEventListener('click', () => copyText(JSON.stringify(data, null, 2)));
    const rawMode = on => {
      $('#jsonRaw').hidden = !on; $('#jsonView').hidden = on;
      $('#btnApplyJson').hidden = !on; $('#btnCancelJson').hidden = !on; $('#btnEditJson').hidden = on;
    };
    $('#btnEditJson').addEventListener('click', () => { $('#jsonRaw').value = JSON.stringify(data, null, 2); rawMode(true); $('#jsonRaw').focus(); });
    $('#btnCancelJson').addEventListener('click', () => { rawMode(false); renderJson(); });
    $('#btnApplyJson').addEventListener('click', () => {
      try {
        data = normalize(JSON.parse($('#jsonRaw').value));
        rawMode(false);
        if (selected !== 'meta' && selected >= cards().length) selected = 'meta';
        renderAll(); commit(); sound('ok'); toast(t('jsonApplied'), 'ok');
      } catch (e) { sound('error'); toast(t('loadFail', { msg: e.message }), 'error'); }
    });

    // 拖放上傳
    let dragDepth = 0;
    const isFile = e => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    window.addEventListener('dragenter', e => { if (!isFile(e)) return; dragDepth++; $('#dropOverlay').hidden = false; });
    window.addEventListener('dragleave', e => { if (!isFile(e)) return; if (--dragDepth <= 0) { dragDepth = 0; $('#dropOverlay').hidden = true; } });
    window.addEventListener('dragover', e => { if (isFile(e)) e.preventDefault(); });
    window.addEventListener('drop', e => {
      if (!isFile(e)) return;
      e.preventDefault(); dragDepth = 0; $('#dropOverlay').hidden = true;
      readFile(e.dataTransfer.files[0]);
    });

    // 鍵盤快速鍵
    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      const inText = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); download(); }
      else if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#fileInput').click(); }
      else if (!inText && mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      else if (!inText && mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
      else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && !inText) {
        e.preventDefault();
        const cur = selected === 'meta' ? -1 : selected;
        const nx = Math.min(cards().length - 1, Math.max(-1, cur + (e.key === 'ArrowDown' ? 1 : -1)));
        select(nx < 0 ? 'meta' : nx);
      }
    });

    // 版面與色系變化
    let raf;
    window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(applyLayout); });
    darkMQ.addEventListener('change', () => { applySettings(); if ($('#settingsDialog').open) renderSettings(); });
    document.addEventListener('fullscreenchange', () => {
      settings.fullscreen = !!document.fullscreenElement;
      if ($('#settingsDialog').open) renderSettings();
    });
    window.addEventListener('beforeunload', () => { writeLS(LS_DRAFT, { data, fileName, selected }); });
  }

  /* ───────────── PWA ───────────── */
  function registerSW() {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }
    // 安裝成 App 後，可從檔案總管直接以本程式開啟 .json
    if ('launchQueue' in window) {
      window.launchQueue.setConsumer(async params => {
        if (params.files && params.files.length) readFile(await params.files[0].getFile());
      });
    }
  }

  /* ───────────── 啟動 ───────────── */
  function init() {
    applySettings();
    applyStatic();
    bindUI();
    const draft = readLS(LS_DRAFT, null);
    let restored = false;
    try {
      if (draft && draft.data) {
        data = normalize(draft.data); fileName = draft.fileName || '';
        selected = draft.selected === 'meta' || Number.isInteger(draft.selected) ? draft.selected : 'meta';
        restored = true;
      }
    } catch (e) { restored = false; }
    if (!restored) { data = normalize(JSON.parse(JSON.stringify(window.SAMPLE_DATA))); fileName = '範本.json'; }
    lastSnap = JSON.stringify(data);
    renderAll();
    setTab('card');
    if (restored) toast(t('restored'));
    registerSW();
  }

  // 提供測試用的內部函式
  window.KC = { parsePrompt, buildPrompt, get data() { return data; } };

  init();
})();
