/* ═══════════════════════════════════════════════════════════════════════
   fr. CRM · app.js · v2.0 — чистая архитектура
   ───────────────────────────────────────────────────────────────────────
   ЕДИНЫЙ ИСТОЧНИК ПРАВДЫ: объект AppState (целиком в localStorage).
   AppState = { currentScreen, currentFunnelId, funnels[], clients[],
                deals[], tasks[], operations[], outreach[], accounts{}, ui{} }
   ГЛАВНОЕ ПРАВИЛО: добавление только через array.push(newItem).
   Каждая новая сущность получает funnelId: AppState.currentFunnelId.
   Любая мутация → saveData() → renderAll(). Никаких параллельных стейтов.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ═══ 1. СЛОВАРИ ═══ */
  const STORAGE_KEY = 'fr-crm-appstate-v2';
  const LEGACY_KEY = 'fr-crm-v1';

  const STAGES = ['warmup', 'discussion', 'payment', 'development', 'completion'];
  const STAGE_NAME = { warmup: 'Прогрев', discussion: 'Обсуждение', payment: 'Оплата', development: 'Разработка', completion: 'Завершение' };
  const STAGE_COLOR = { warmup: '#D97706', discussion: '#1D35F5', payment: '#0EA5E9', development: '#0891B2', completion: '#0E9F6E' };
  const CX_NAME = { easy: 'Лёгкая', medium: 'Средняя', hard: 'Сложная' };
  const PRIO_NAME = { low: 'Низкий', medium: 'Средний', high: 'Высокий', critical: 'Критический' };
  const STATUS_NAME = { lead: 'Лид', active: 'Активный', vip: 'VIP', archive: 'Архив' };
  const CAT_NAME = { project: 'Проект', prepay: 'Предоплата', subscription: 'Подписка', ads: 'Реклама', tools: 'Инструменты', tax: 'Налоги', personal: 'Личное', other: 'Прочее' };
  const OUT_STATUS_NAME = { draft: 'Черновик', sent: 'Отправлено', replied: 'Ответил', interested: 'Интерес', rejected: 'Отказ', client: 'Клиент' };
  const INTEREST_NAME = { hot: 'Горячий', warm: 'Тёплый', cold: 'Холодный', none: '—' };
  const POTENTIAL_NAME = { high: 'Высокий', medium: 'Средний', low: 'Низкий' };
  const PROFILE_NAME = { great: 'Отличное', good: 'Хорошее', average: 'Среднее', weak: 'Слабое', empty: 'Пустое' };
  const FUNNEL_COLOR = { blue: '#1D35F5', navy: '#12308F', sky: '#0EA5E9', cyan: '#0891B2', steel: '#4A6FA5', teal: '#0E7490' };
  const SCREENS = ['home', 'finance', 'tasks', 'analytics', 'funnels', 'kanban', 'clients', 'outreach'];
  const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const MON_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const MAX_FUNNELS = 3;                    // лимит только на воронки
  const OUT_FIELDS = [                      // 20 полей аутрича
    ['business', 'Бизнес'], ['niche', 'Ниша'], ['date', 'Дата'], ['city', 'Город'], ['link', 'Ссылка'],
    ['owner', 'Владелец'], ['profileState', 'Состояние профиля'], ['improve', 'Что улучшить'], ['potential', 'Потенциал'],
    ['offer', 'Оффер'], ['hook', 'Зацепка'], ['replyDate', 'Дата ответа'], ['status', 'Статус'], ['reaction', 'Реакция'],
    ['nextStep', 'Следующий шаг'], ['interest', 'Интерес'], ['concept', 'Концепция'], ['price', 'Стоимость'],
    ['result', 'Результат'], ['comment', 'Комментарий']
  ];

  /* ═══ 2. УТИЛИТЫ ═══ */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const uid = (p) => (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (id, cls) => '<svg class="' + (cls || 'ic ic-s') + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
  const guard = (fn, label) => { try { fn(); } catch (e) { console.error('[fr.CRM] ' + label, e); } };

  const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const shift = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const iso = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const parseISO = (s) => { const p = String(s || '').split('-').map(Number); return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1); };
  const today = () => iso(new Date());
  const days = (a, b) => Math.round((sod(b) - sod(a)) / 86400000);
  const monday = (d) => shift(sod(d), -((new Date(d).getDay() + 6) % 7));
  const money = (n) => (n < 0 ? '−' : '') + new Intl.NumberFormat('ru-RU').format(Math.round(Math.abs(num(n)))).replace(/\u00A0/g, ' ') + ' ₽';
  const short = (n) => { const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'М' : a >= 1e3 ? Math.round(n / 1e3) + 'к' : String(Math.round(n)); };
  const dShort = (s) => { if (!s) return '—'; const d = parseISO(s); return d.getDate() + ' ' + MON_SHORT[d.getMonth()]; };
  const dFull = (s) => { if (!s) return '—'; const d = parseISO(s); return d.getDate() + ' ' + MON_GEN[d.getMonth()] + ' ' + d.getFullYear(); };
  const monthYear = (ts) => { const d = new Date(ts); return MON_GEN[d.getMonth()] + ' ' + d.getFullYear(); };
  const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const toMin = (t) => { const p = String(t || '').split(':').map(Number); return (p[0] || 0) * 60 + (p[1] || 0); };
  const debounce = (fn, ms) => { let t; return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(null, a), ms || 140); }; };

  /* ═══ 3. AppState + СЛОЙ ДАННЫХ ═══ */
  function defaults() {
    return {
      version: 2,
      currentScreen: 'home',
      currentFunnelId: null,
      funnels: [], clients: [], deals: [], tasks: [], operations: [], outreach: [],
      accounts: { savingsGoal: 300000, personalLimit: 60000 },
      ui: {
        theme: 'light',
        notifsRead: [],
        fin: { account: 'business', period: 'month', type: 'all', query: '', anchor: today() },
        tasks: { view: 'week', cursor: today(), complexity: 'all', priority: 'all', status: 'active', query: '' },
        clients: { status: 'all', query: '' },
        kanban: { query: '', archive: false },
        outreach: { status: 'all', query: '' },
        analytics: { period: 'month' }
      }
    };
  }

  /** Единый глобальный стейт */
  const AppState = defaults();
  window.AppState = AppState;

  /** Полная замена содержимого БЕЗ потери ссылки на объект */
  function replaceState(src) {
    const base = defaults();
    const next = Object.assign(base, src || {});
    next.ui = Object.assign(base.ui, (src && src.ui) || {});
    next.accounts = Object.assign(base.accounts, (src && src.accounts) || {});
    ['fin', 'tasks', 'clients', 'kanban', 'outreach', 'analytics'].forEach((k) => {
      next.ui[k] = Object.assign(base.ui[k], (src && src.ui && src.ui[k]) || {});
    });
    if (!Array.isArray(next.ui.notifsRead)) next.ui.notifsRead = [];
    Object.keys(AppState).forEach((k) => delete AppState[k]);
    Object.assign(AppState, next);
    normalize();
  }

  function normalize() {
    ['funnels', 'clients', 'deals', 'tasks', 'operations', 'outreach'].forEach((k) => {
      if (!Array.isArray(AppState[k])) AppState[k] = [];
    });
    AppState.funnels.forEach((f) => {
      if (!f.icon) f.icon = 'i-layers';
      if (!FUNNEL_COLOR[f.color]) f.color = 'blue';
      if (!f.createdAt) f.createdAt = Date.now();
    });
    ['clients', 'deals', 'tasks', 'operations', 'outreach'].forEach((k) => {
      AppState[k].forEach((x) => {
        if (!x.id) x.id = uid(k);
        if (!x.createdAt) x.createdAt = Date.now();
        if ('clientId' in x && (x.clientId === '' || x.clientId === undefined)) x.clientId = null;
      });
    });
    AppState.deals.forEach((d) => {
      if (STAGES.indexOf(d.stage) < 0) d.stage = 'warmup';
      if (!d.stageChangedAt) d.stageChangedAt = d.createdAt;
      d.archived = !!d.archived;
      d.amount = num(d.amount);
    });
    AppState.operations.forEach((o) => {
      o.amount = num(o.amount);
      if (o.type !== 'expense') o.type = 'income';
      if (['business', 'personal', 'savings'].indexOf(o.account) < 0) o.account = 'business';
      if (!o.date) o.date = iso(new Date(o.createdAt));
    });
    if (SCREENS.indexOf(AppState.currentScreen) < 0) AppState.currentScreen = 'home';
    if (!AppState.currentFunnelId || !AppState.funnels.some((f) => f.id === AppState.currentFunnelId)) {
      AppState.currentFunnelId = AppState.funnels.length ? AppState.funnels[0].id : null;
    }
  }

  function loadData() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { /* private mode */ }
    if (raw) {
      try { replaceState(JSON.parse(raw)); return; } catch (e) { console.warn('[fr.CRM] битый стейт, сброс'); }
    }
    // миграция данных предыдущих версий, чтобы ничего не потерять
    try {
      const old = localStorage.getItem(LEGACY_KEY);
      if (old) {
        const p = JSON.parse(old);
        replaceState({
          currentScreen: 'home',
          currentFunnelId: (p.ui && p.ui.currentFunnelId) || (p.funnels && p.funnels[0] && p.funnels[0].id) || null,
          funnels: p.funnels || [], clients: p.clients || [], deals: p.deals || [],
          tasks: p.tasks || [], operations: p.operations || [], outreach: p.outreach || [],
          accounts: p.accounts || {}, ui: { notifsRead: p.notifsRead || [] }
        });
        saveData();
        return;
      }
    } catch (e) { /* ignore */ }
    replaceState(defaults());
  }

  function saveData() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(AppState)); return true; }
    catch (e) { toast('Не удалось сохранить: хранилище недоступно', { danger: true }); return false; }
  }

  /** СОЗДАНИЕ: только push + обязательный funnelId */
  function createItem(collection, data) {
    ensureFunnel();
    const item = Object.assign({ id: uid(collection), funnelId: AppState.currentFunnelId, createdAt: Date.now() }, data);
    AppState[collection].push(item);      // ← никогда не [newItem]
    saveData();
    return item;
  }
  /** ОБНОВЛЕНИЕ: точечный патч существующего объекта */
  function updateItem(collection, id, patch) {
    const it = AppState[collection].find((x) => x.id === id);
    if (it) { Object.assign(it, patch); saveData(); }
    return it || null;
  }
  /** УДАЛЕНИЕ: splice + снапшот для «Вернуть» */
  function deleteItem(collection, id, label, cascade) {
    const snapshot = JSON.stringify(AppState);
    const idx = AppState[collection].findIndex((x) => x.id === id);
    if (idx < 0) return;
    AppState[collection].splice(idx, 1);
    if (typeof cascade === 'function') cascade();
    saveData(); renderAll();
    toast(label || 'Удалено', {
      undo: function () { replaceState(JSON.parse(snapshot)); saveData(); renderAll(); toast('Восстановлено'); }
    });
  }

  function ensureFunnel() {
    if (AppState.currentFunnelId && AppState.funnels.some((f) => f.id === AppState.currentFunnelId)) return false;
    if (AppState.funnels.length) { AppState.currentFunnelId = AppState.funnels[0].id; saveData(); return false; }
    const f = { id: uid('funnel'), name: 'Основная', icon: 'i-pen', color: 'blue', description: 'Первая воронка fr. CRM', createdAt: Date.now() };
    AppState.funnels.push(f);
    AppState.currentFunnelId = f.id;
    saveData();
    return true;
  }

  /* ═══ 4. ВЫБОРКИ (всегда по текущей воронке) ═══ */
  const scoped = (arr) => arr.filter((x) => x.funnelId === AppState.currentFunnelId);
  const Clients = () => scoped(AppState.clients);
  const Deals = () => scoped(AppState.deals);
  const Tasks = () => scoped(AppState.tasks);
  const Ops = () => scoped(AppState.operations);
  const Outreach = () => scoped(AppState.outreach);
  const funnel = () => AppState.funnels.find((f) => f.id === AppState.currentFunnelId) || null;
  const client = (id) => AppState.clients.find((c) => c.id === id) || null;
  const deal = (id) => AppState.deals.find((d) => d.id === id) || null;
  const clientLabel = (id) => (client(id) ? client(id).name : 'Без клиента');

  /** «Оплачено» = сумма income-операций клиента */
  function clientPaid(clientId) {
    if (!clientId) return 0;
    return Ops().reduce((s, o) => (o.type === 'income' && o.clientId === clientId ? s + num(o.amount) : s), 0);
  }
  function clientOps(clientId) {
    if (!clientId) return [];
    return Ops().filter((o) => o.clientId === clientId).sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.createdAt - a.createdAt);
  }
  function clientDebt(clientId) {
    const sum = Deals().filter((d) => d.clientId === clientId).reduce((s, d) => s + num(d.amount), 0);
    return Math.max(0, sum - clientPaid(clientId));
  }
  const dealPaid = (id) => Ops().filter((o) => o.dealId === id && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);

  /* ═══ 5. TRANSIENT UI ═══ */
  const UI = { clientId: null, dealId: null, confirm: null, pendingDealId: null, report: '' };

  /* ═══ 6. ТЕМА ═══ */
  function applyTheme(theme, silent) {
    const dark = theme === 'dark';
    AppState.ui.theme = dark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = $('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', dark ? '#0B1220' : '#F3F6FC');
    const t = $('#theme-toggle'); if (t) t.checked = dark;
    saveData();
    if (!silent) toast(dark ? 'Тёмная тема включена' : 'Светлая тема включена');
  }

  /* ═══ 7. ТОСТЫ / CONFIRM ═══ */
  function toast(message, opts) {
    opts = opts || {};
    const wrap = $('#toasts'), tpl = $('#tpl-toast');
    if (!wrap || !tpl) return;
    const node = tpl.content.cloneNode(true).firstElementChild;
    node.querySelector('.toast-msg').textContent = message;
    if (opts.danger) { node.classList.add('toast--danger'); node.querySelector('.toast-ic use').setAttribute('href', '#i-alert'); }
    const undo = node.querySelector('.toast-undo');
    if (opts.undo) { undo.hidden = false; undo.addEventListener('click', function () { opts.undo(); close(); }); }
    wrap.appendChild(node);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    const timer = setTimeout(close, opts.undo ? 6500 : 3600);
    function close() { clearTimeout(timer); node.classList.add('toast--out'); setTimeout(() => node.remove(), 320); }
  }
  function confirmDialog(title, text, onConfirm) {
    const t = $('#confirm-title'), p = $('#confirm-text');
    if (t) t.textContent = title;
    if (p) p.textContent = text;
    UI.confirm = onConfirm;
    openLayer('#modal-confirm');
  }

  /* ═══ 8. ОВЕРЛЕИ ═══ */
  function lockScroll() { document.body.classList.toggle('no-scroll', !!$('.modal.is-open, .drawer.is-open, .sheet.is-open')); }
  function openLayer(sel) {
    const el = $(sel); if (!el) return;
    el.classList.add('is-open'); el.setAttribute('aria-hidden', 'false'); lockScroll();
    const f = el.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), select, textarea');
    if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }, 330);
  }
  function closeLayer(el) { if (!el) return; el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true'); lockScroll(); }
  function closeModal(sel) { closeLayer(typeof sel === 'string' ? $(sel.indexOf('#') === 0 ? sel : '#' + sel) : sel); }
  const closeModals = () => $$('.modal.is-open').forEach(closeLayer);
  const closeSheets = () => $$('.sheet.is-open').forEach(closeLayer);
  const closeDrawers = () => { $$('.drawer.is-open').forEach(closeLayer); UI.clientId = null; UI.dealId = null; };
  const hideMenu = () => { const m = $('#funnel-menu'); if (m) m.hidden = true; };

  /* ═══ 9. РОУТЕР + МАСТЕР-РЕНДЕР ═══ */
  function navigate(screen) {
    if (SCREENS.indexOf(screen) < 0) screen = 'home';
    if (!AppState.funnels.length && screen !== 'home') ensureFunnel();
    AppState.currentScreen = screen;
    saveData();
    closeDrawers(); closeSheets(); hideMenu();
    $$('.screen').forEach((s) => {
      const on = s.dataset.screen === screen;
      s.hidden = !on;
      s.classList.toggle('is-active', on);
    });
    $$('[data-nav]').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === screen));
    const sec = $('.screen[data-screen="' + screen + '"]');
    const title = $('#topbar-title');
    if (title) title.textContent = (sec && sec.dataset.title) || 'fr. CRM';
    renderAll();
    try { history.replaceState(null, '', '#' + screen); } catch (e) { /* file:// */ }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderScreen(screen) {
    const map = {
      home: renderHome, finance: renderFinance, tasks: renderTasks, analytics: renderAnalytics,
      funnels: renderFunnels, kanban: renderKanban, clients: renderClients, outreach: renderOutreach
    };
    (map[screen] || renderHome)();
  }
  function renderAll() {
    guard(renderChrome, 'chrome');
    guard(() => renderScreen(AppState.currentScreen), 'screen');
    guard(renderOutreachStats, 'outreach-stats');
    guard(renderDrawers, 'drawers');
  }

  /* ═══ 10. ХРОМ: воронка, бейджи ═══ */
  function renderChrome() {
    const f = funnel();
    ['#top-funnel-icon', '#side-funnel-icon'].forEach((s) => { const el = $(s); if (el) el.innerHTML = svg((f && f.icon) || 'i-pen'); });
    const tn = $('#top-funnel-name'); if (tn) tn.textContent = f ? f.name : '—';
    const sn = $('#side-funnel-name'); if (sn) sn.textContent = f ? f.name : 'Нет воронки';
    badge('#nav-badge-tasks', Tasks().filter((t) => !t.done).length);
    badge('#nav-badge-kanban', Deals().filter((d) => !d.archived).length);
    badge('#nav-badge-outreach', Outreach().filter((o) => o.status === 'replied' || o.status === 'interested').length);
    const dot = $('#bn-dot-tasks');
    if (dot) dot.hidden = !Tasks().some((t) => !t.done && t.date <= today());
    badge('#notif-badge', notifications().filter((n) => AppState.ui.notifsRead.indexOf(n.id) < 0).length);
  }
  function badge(sel, n) { const el = $(sel); if (!el) return; el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n); }

  function renderFunnelMenu() {
    const list = $('#funnel-menu-list'); if (!list) return;
    if (!AppState.funnels.length) {
      list.innerHTML = '<button class="fm-item" type="button" data-action="open-modal" data-modal="modal-funnel"><span class="fm-icon">' + svg('i-plus') + '</span>Создать воронку</button>';
      return;
    }
    list.innerHTML = AppState.funnels.map((f) =>
      '<button class="fm-item' + (f.id === AppState.currentFunnelId ? ' is-active' : '') + '" type="button" data-funnel-switch="' + f.id + '">' +
      '<span class="fm-icon">' + svg(f.icon || 'i-layers') + '</span>' + esc(f.name) +
      (f.id === AppState.currentFunnelId ? svg('i-check') : '') + '</button>').join('');
  }
  function toggleFunnelMenu(anchor) {
    const pop = $('#funnel-menu'); if (!pop) return;
    if (!pop.hidden) { hideMenu(); return; }
    renderFunnelMenu();
    pop.hidden = false;
    const r = anchor.getBoundingClientRect();
    pop.style.left = clamp(r.left, 8, window.innerWidth - 272) + 'px';
    const below = r.bottom + 8;
    pop.style.top = (below + 230 > window.innerHeight ? Math.max(8, r.top - 8 - Math.min(230, pop.offsetHeight)) : below) + 'px';
  }
  function switchFunnel(id) {
    if (!AppState.funnels.some((f) => f.id === id)) return;
    AppState.currentFunnelId = id;
    saveData();
    closeDrawers(); hideMenu();
    fillClientSelects();
    renderAll();
    toast('Воронка «' + funnel().name + '» активна');
  }

  /* ═══ 11. ПЕРИОДЫ ═══ */
  function range(period, offset, anchor) {
    const a = anchor ? parseISO(anchor) : new Date();
    const y = a.getFullYear(), m = a.getMonth();
    let s, e;
    if (period === 'week') { s = shift(monday(a), (offset || 0) * 7); e = shift(s, 6); }
    else if (period === 'quarter') { const q = Math.floor(m / 3) * 3; s = new Date(y, q + (offset || 0) * 3, 1); e = new Date(y, q + (offset || 0) * 3 + 3, 0); }
    else if (period === 'year') { s = new Date(y + (offset || 0), 0, 1); e = new Date(y + (offset || 0), 11, 31); }
    else { s = new Date(y, m + (offset || 0), 1); e = new Date(y, m + (offset || 0) + 1, 0); }
    return { s: iso(s), e: iso(e), start: sod(s), end: sod(e) };
  }
  const within = (d, r) => !!d && d >= r.s && d <= r.e;
  function buckets(period, anchor) {
    const r = range(period, 0, anchor);
    const n = period === 'week' ? 7 : period === 'month' ? 10 : 12;
    const size = (days(r.start, r.end) + 1) / n;
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = shift(r.start, Math.floor(i * size));
      const e = shift(r.start, Math.max(Math.floor(i * size), Math.floor((i + 1) * size) - 1));
      out.push({ s: iso(s), e: iso(e), label: period === 'year' ? MON_SHORT[s.getMonth()] : s.getDate() + '.' + String(s.getMonth() + 1).padStart(2, '0'), income: 0, expense: 0 });
    }
    return out;
  }
  function fillBuckets(ops, bs) {
    ops.forEach((o) => {
      const b = bs.find((x) => o.date >= x.s && o.date <= x.e);
      if (b) b[o.type === 'income' ? 'income' : 'expense'] += num(o.amount);
    });
    return bs;
  }
  const sumType = (arr, t) => arr.filter((o) => o.type === t).reduce((s, o) => s + num(o.amount), 0);

  /* ═══ 12. ГЛАВНАЯ ═══ */
  function renderHome() {
    const has = AppState.funnels.length > 0;
    const onb = $('#onboarding'), dash = $('#dashboard');
    if (onb) onb.hidden = has;
    if (dash) dash.hidden = !has;
    if (!has) return;

    const now = new Date(), h = now.getHours(), f = funnel();
    const g = $('#dash-greeting'); if (g) g.textContent = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
    const dd = $('#dash-date'); if (dd) dd.textContent = 'Сегодня · ' + WD[(now.getDay() + 6) % 7] + ', ' + now.getDate() + ' ' + MON_GEN[now.getMonth()];
    const activeDeals = Deals().filter((d) => !d.archived);
    const activeClients = Clients().filter((c) => c.status === 'active').length;   // только active
    const lbl = $('#dash-funnel-label');
    if (lbl) lbl.innerHTML = svg((f && f.icon) || 'i-pen') + '<span>' + esc(f ? f.name : '') + ' · ' + Clients().length + ' контактов · ' + activeDeals.length + ' сделок в работе</span>';

    const mr = range('month');
    const monthOps = Ops().filter((o) => o.account === 'business' && within(o.date, mr));
    const profit = sumType(monthOps, 'income') - sumType(monthOps, 'expense');
    const stats = $('#home-stats');
    if (stats) {
      stats.innerHTML = [
        ['i-users', activeClients, 'активных клиентов'],
        ['i-kanban', activeDeals.length, 'сделок в работе'],
        ['i-tasks', Tasks().filter((t) => t.date === today() && !t.done).length, 'задач на сегодня'],
        ['i-wallet', money(profit), 'прибыль месяца']
      ].map((r, i) => '<span class="stat-chip" style="animation-delay:' + i * 60 + 'ms"><span class="stat-chip-ic">' + svg(r[0]) + '</span><b>' + esc(String(r[1])) + '</b><span>' + r[2] + '</span></span>').join('');
    }

    // счета
    const all = Ops();
    const sav = all.filter((o) => o.account === 'savings').reduce((s, o) => s + (o.type === 'income' ? num(o.amount) : -num(o.amount)), 0);
    const goal = num(AppState.accounts.savingsGoal) || 1;
    setText('#savings-balance', money(sav));
    setText('#savings-goal-label', 'Цель: ' + money(goal));
    setWidth('#savings-progress', clamp(sav / goal * 100, 0, 100));
    setText('#savings-left', goal - sav > 0 ? 'Не хватает ' + money(goal - sav) : 'Цель достигнута');

    const spent = all.filter((o) => o.account === 'personal' && o.type === 'expense' && within(o.date, mr)).reduce((s, o) => s + num(o.amount), 0);
    const limit = num(AppState.accounts.personalLimit) || 1;
    setText('#personal-spent', money(spent));
    setText('#personal-limit-label', 'Лимит на месяц: ' + money(limit));
    setWidth('#personal-progress', clamp(spent / limit * 100, 0, 100));
    const pl = $('#personal-left');
    if (pl) { pl.textContent = limit - spent >= 0 ? 'Осталось ' + money(limit - spent) : 'Перерасход ' + money(spent - limit); pl.classList.toggle('is-over', limit - spent < 0); }

    setText('#business-profit', money(profit));
    setText('#business-income', money(sumType(monthOps, 'income')));
    setText('#business-expense', money(sumType(monthOps, 'expense')));

    // события сегодня
    const items = [];
    Tasks().filter((t) => t.date === today()).forEach((t) => items.push({ m: t.time ? toMin(t.time) : 540, kind: 'task', done: t.done, title: t.title, meta: (t.time || 'весь день') + ' · ' + CX_NAME[t.complexity] + (t.clientId ? ' · ' + clientLabel(t.clientId) : '') }));
    Ops().filter((o) => o.date === today()).forEach((o) => { const d = new Date(o.createdAt); items.push({ m: d.getHours() * 60 + d.getMinutes(), kind: 'pay', title: (o.type === 'income' ? 'Получено ' : 'Потрачено ') + money(o.amount), meta: o.sender + ' → ' + o.recipient + (o.clientId ? ' · ' + clientLabel(o.clientId) : '') }); });
    Deals().filter((d) => d.startDate === today() && !d.archived).forEach((d) => items.push({ m: 540, kind: 'deal', title: 'Старт сделки: ' + d.title, meta: STAGE_NAME[d.stage] + ' · ' + money(d.amount) }));
    items.sort((a, b) => a.m - b.m);
    setText('#today-count', String(items.length));
    const tl = $('#today-list');
    if (tl) {
      tl.innerHTML = '';
      if (!items.length) {
        tl.appendChild(emptyBlock('i-sun', 'Сегодня спокойно', 'Задач и платежей на сегодня нет.', { label: '＋ Задача', fn: () => openModal('modal-task', { date: today() }) }));
      } else {
        const nowMin = now.getHours() * 60 + now.getMinutes();
        let placed = false;
        items.forEach((it, i) => {
          if (!placed && it.m > nowMin) { tl.appendChild(nowLine(nowMin)); placed = true; }
          const row = document.createElement('div');
          row.className = 'tl-item tl-item--' + it.kind + (it.done ? ' is-done' : '');
          row.style.animationDelay = (i * 45) + 'ms';
          row.innerHTML = '<span class="tl-time">' + hhmm(it.m) + '</span><span class="tl-dot"></span><div><p class="tl-title">' + esc(it.title) + '</p><p class="tl-meta">' + esc(it.meta) + '</p></div>';
          tl.appendChild(row);
        });
        if (!placed) tl.appendChild(nowLine(nowMin));
      }
    }
    syncDots();
  }
  function nowLine(m) { const d = document.createElement('div'); d.className = 'now-line'; d.innerHTML = '<span class="now-time">' + hhmm(m) + '</span>'; return d; }
  function setText(sel, v) { const el = $(sel); if (el) el.textContent = v; }
  function setWidth(sel, p) { const el = $(sel); if (el) el.style.width = p + '%'; }

  /* карусель счетов: клик по точке + свайп/скролл */
  function syncDots() {
    const track = $('#accounts-track'); if (!track || !track.children.length) return;
    const max = track.scrollWidth - track.clientWidth;
    const step = track.children[0].getBoundingClientRect().width + 14;
    const idx = max > 4 ? clamp(Math.round(track.scrollLeft / step), 0, track.children.length - 1) : 0;
    $$('#accounts-dots .carousel-dot').forEach((d, i) => d.classList.toggle('is-active', i === idx));
  }
  function initCarousel() {
    const track = $('#accounts-track'), dots = $('#accounts-dots');
    if (!track || !dots) return;
    let raf = 0;
    track.addEventListener('scroll', function () {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = 0; syncDots(); });
    }, { passive: true });
    dots.addEventListener('click', function (e) {
      const dot = e.target.closest('[data-slide]'); if (!dot) return;
      const i = Number(dot.dataset.slide) || 0;
      const card = track.children[i]; if (!card) return;
      track.scrollTo({ left: card.offsetLeft - track.offsetLeft - 4, behavior: 'smooth' });
      $$('#accounts-dots .carousel-dot').forEach((d, k) => d.classList.toggle('is-active', k === i));
    });
    window.addEventListener('resize', debounce(syncDots, 120));
  }

  /* ═══ 13. ФИНАНСЫ ═══ */
  function renderFinance() {
    const F = AppState.ui.fin;
    $$('#fin-account-switch button').forEach((b) => b.classList.toggle('is-active', b.dataset.finAccount === F.account));
    $$('#fin-period button').forEach((b) => b.classList.toggle('is-active', b.dataset.finPeriod === F.period));
    $$('#fin-type-filter .chip').forEach((b) => b.classList.toggle('is-active', b.dataset.finType === F.type));
    const inp = $('#fin-search'); if (inp && inp.value !== F.query) inp.value = F.query;

    const r = range(F.period, 0, F.anchor), prev = range(F.period, -1, F.anchor);
    setText('#fin-sub', (F.account === 'business' ? 'Бизнес-счёт' : 'Личный счёт') + ' · ' + dShort(r.s) + ' — ' + dFull(r.e));

    const ops = Ops().filter((o) => o.account === F.account);
    const cur = ops.filter((o) => within(o.date, r)), old = ops.filter((o) => within(o.date, prev));
    const income = sumType(cur, 'income'), expense = sumType(cur, 'expense'), profit = income - expense;
    const pProfit = sumType(old, 'income') - sumType(old, 'expense');
    setText('#fin-profit', money(profit));
    const delta = pProfit !== 0 ? (profit - pProfit) / Math.abs(pProfit) * 100 : (profit > 0 ? 100 : 0);
    const dEl = $('#fin-profit-delta');
    if (dEl) {
      dEl.classList.toggle('is-up', delta >= 0);
      dEl.classList.toggle('is-down', delta < 0);
      const use = dEl.querySelector('use'); if (use) use.setAttribute('href', delta >= 0 ? '#i-arr-up' : '#i-arr-down');
      const b = dEl.querySelector('b'); if (b) b.textContent = (delta >= 0 ? '+' : '') + Math.round(delta) + '%';
    }
    const bs = fillBuckets(cur, buckets(F.period, F.anchor));
    setText('#fin-income', money(income));
    setText('#fin-expense', money(expense));
    const maxBar = Math.max(1, ...bs.map((b) => Math.max(b.income, b.expense)));
    const barsIn = $('#fin-income-bars'), barsOut = $('#fin-expense-bars');
    if (barsIn) barsIn.innerHTML = bs.map((b, i) => '<i style="height:' + Math.max(5, b.income / maxBar * 100) + '%;animation-delay:' + i * 35 + 'ms" title="' + money(b.income) + '"></i>').join('');
    if (barsOut) barsOut.innerHTML = bs.map((b, i) => '<i style="height:' + Math.max(5, b.expense / maxBar * 100) + '%;animation-delay:' + i * 35 + 'ms" title="' + money(b.expense) + '"></i>').join('');
    const spark = $('#fin-spark'); if (spark) spark.innerHTML = sparkSVG(bs.map((b) => b.income - b.expense));

    const q = F.query.trim().toLowerCase();
    let rows = cur.filter((o) => F.type === 'all' || o.type === F.type);
    if (q) rows = rows.filter((o) => [o.sender, o.recipient, o.note, CAT_NAME[o.category], clientLabel(o.clientId)].join(' ').toLowerCase().indexOf(q) >= 0);
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.createdAt - a.createdAt);
    setText('#ops-count', String(rows.length));
    const tb = $('#ops-tbody');
    if (tb) {
      tb.innerHTML = rows.map((o, i) =>
        '<tr data-op-id="' + o.id + '">' +
        '<td data-label="№" class="td-num">' + String(i + 1).padStart(2, '0') + '</td>' +
        '<td data-label="Отправитель"><span class="cell-main">' + esc(o.sender) + '</span>' + (o.clientId ? '<span class="cell-sub">' + esc(clientLabel(o.clientId)) + '</span>' : '') + '</td>' +
        '<td data-label="Получатель">' + esc(o.recipient) + '</td>' +
        '<td data-label="Сумма"><span class="amount ' + (o.type === 'income' ? 'amount-in' : 'amount-out') + '">' + (o.type === 'income' ? '+' : '−') + money(o.amount) + '</span></td>' +
        '<td data-label="Дата" class="td-num">' + dShort(o.date) + '</td>' +
        '<td data-label="Примечание"><span class="notes-cell" style="display:inline-block;max-width:180px">' + esc(o.note || '—') + '</span><span class="cat-chip">' + (CAT_NAME[o.category] || 'Прочее') + '</span></td>' +
        '<td class="td-actions"><div class="row-actions">' +
        '<button class="icon-btn icon-btn--sm" type="button" data-op-edit="' + o.id + '" title="Редактировать">' + svg('i-edit', 'ic') + '</button>' +
        '<button class="icon-btn icon-btn--sm act-del" type="button" data-op-del="' + o.id + '" title="Удалить">' + svg('i-trash', 'ic') + '</button>' +
        '</div></td></tr>').join('');
    }
    const table = $('#ops-table'); if (table) table.hidden = !rows.length;
    const box = $('#ops-empty');
    if (box) {
      box.innerHTML = '';
      if (!rows.length) box.appendChild(emptyBlock('i-wallet', 'Операций в этом периоде нет', 'Добавьте доход или расход — он сразу появится в таблице и на графиках.', { label: '＋ Добавить операцию', fn: () => openModal('modal-operation', { account: F.account }) }));
    }
  }
  function sparkSVG(vals) {
    const W = 100, H = 40, max = Math.max(1, ...vals.map(Math.abs));
    const pts = vals.map((v, i) => [i / Math.max(1, vals.length - 1) * W, H - 6 - (v / max) * (H - 14)]);
    const line = pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="frSpark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--blue-600)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue-600)" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="0,' + H + ' ' + line + ' ' + W + ',' + H + '" fill="url(#frSpark)"/>' +
      '<polyline points="' + line + '" fill="none" stroke="var(--blue-600)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  /** показать только что сохранённую операцию в таблице */
  function focusOperation(op) {
    const F = AppState.ui.fin;
    F.account = op.account || 'business';
    F.type = 'all';
    F.query = '';
    F.anchor = op.date || today();
  }
  function initFinanceSwipe() {
    const scr = $('#screen-finance'); if (!scr) return;
    let x0 = 0, y0 = 0;
    scr.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    scr.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 64 || Math.abs(dy) > 70) return;
      if (e.target.closest('input, select, textarea, .table-wrap--hscroll')) return;
      const next = dx > 0 ? 'personal' : 'business';
      if (next !== AppState.ui.fin.account) { AppState.ui.fin.account = next; saveData(); renderFinance(); }
    }, { passive: true });
  }

  /* ═══ 14. ЗАДАЧИ ═══ */
  function renderTasks() {
    const T = AppState.ui.tasks;
    const cur = parseISO(T.cursor);
    $$('#tasks-view button').forEach((b) => b.classList.toggle('is-active', b.dataset.tasksView === T.view));
    $$('#tasks-complexity .chip').forEach((b) => b.classList.toggle('is-active', b.dataset.taskCx === T.complexity));
    $$('#tasks-status button').forEach((b) => b.classList.toggle('is-active', b.dataset.taskStatus === T.status));
    const pr = $('#tasks-priority'); if (pr) pr.value = T.priority;
    const s = $('#tasks-search'); if (s && s.value !== T.query) s.value = T.query;
    setText('#tasks-month-label', MONTHS[cur.getMonth()] + ' ' + cur.getFullYear());

    const all = Tasks();
    const active = all.filter((t) => !t.done).length;
    setText('#tasks-sub', active + ' активных · ' + (all.length - active) + ' выполнено');

    const byDay = {};
    all.forEach((t) => { byDay[t.date] = (byDay[t.date] || 0) + 1; });
    const cal = $('#tasks-calendar');
    if (cal) {
      if (T.view === 'month') {
        const start = monday(new Date(cur.getFullYear(), cur.getMonth(), 1));
        let html = '<div class="month-grid">' + WD.map((w) => '<span class="mg-head">' + w + '</span>').join('');
        for (let i = 0; i < 42; i++) {
          const d = shift(start, i), di = iso(d);
          html += '<button type="button" class="mg-cell' + (d.getMonth() !== cur.getMonth() ? ' is-other' : '') + (di === today() ? ' is-today' : '') + (di === T.cursor ? ' is-active' : '') + '" data-cal-date="' + di + '">' + d.getDate() +
            '<span class="mg-dots">' + '<i></i>'.repeat(Math.min(3, byDay[di] || 0)) + '</span></button>';
        }
        cal.innerHTML = html + '</div>';
      } else if (T.view === 'week') {
        const start = monday(cur);
        cal.innerHTML = '<div class="week-strip">' + WD.map((w, i) => {
          const d = shift(start, i), di = iso(d);
          return '<button type="button" class="day-pill' + (di === T.cursor ? ' is-active' : '') + (di === today() ? ' is-today' : '') + '" data-cal-date="' + di + '">' +
            '<span class="dp-week">' + w + '</span><span class="dp-num">' + d.getDate() + '</span>' +
            '<span class="dp-dots">' + '<i></i>'.repeat(Math.min(3, byDay[di] || 0)) + '</span></button>';
        }).join('') + '</div>';
      } else {
        cal.innerHTML = '<p class="day-head">' + WD[(cur.getDay() + 6) % 7].toUpperCase() + ', ' + cur.getDate() + ' ' + MON_GEN[cur.getMonth()] + ' · ' + (byDay[T.cursor] || 0) + ' задач</p>';
      }
    }

    let list = all.slice();
    if (T.view === 'day') list = list.filter((t) => t.date === T.cursor);
    else if (T.view === 'week') { const st = monday(cur); const a = iso(st), b = iso(shift(st, 6)); list = list.filter((t) => t.date >= a && t.date <= b); }
    else list = list.filter((t) => t.date.slice(0, 7) === T.cursor.slice(0, 7));
    if (T.status === 'active') list = list.filter((t) => !t.done);
    if (T.status === 'done') list = list.filter((t) => t.done);
    if (T.complexity !== 'all') list = list.filter((t) => t.complexity === T.complexity);
    if (T.priority !== 'all') list = list.filter((t) => t.priority === T.priority);
    const q = T.query.trim().toLowerCase();
    if (q) list = list.filter((t) => (t.title + ' ' + (t.description || '')).toLowerCase().indexOf(q) >= 0);
    list.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || '99:99').localeCompare(String(b.time || '99:99')));

    const wrap = $('#tasks-list');
    if (wrap) {
      wrap.innerHTML = '';
      if (!list.length) {
        wrap.appendChild(emptyBlock('i-tasks', 'Задач не найдено', 'Создайте задачу — она сразу попадёт в KPI аналитики.', { label: '＋ Новая задача', fn: () => openModal('modal-task', { date: T.cursor }) }));
      } else {
        wrap.innerHTML = list.map((t, i) =>
          '<article class="task-card prio-' + t.priority + (t.done ? ' is-done' : '') + '" style="animation-delay:' + Math.min(i, 8) * 40 + 'ms">' +
          '<button class="task-check" type="button" data-task-toggle="' + t.id + '" title="' + (t.done ? 'Вернуть в работу' : 'Выполнить') + '">' + svg('i-check', 'ic') + '</button>' +
          '<div><p class="task-title">' + esc(t.title) + '</p><div class="task-meta">' +
          '<span>' + svg('i-calendar', 'ic ic-xs') + ' ' + dShort(t.date) + (t.time ? ' · ' + t.time : '') + '</span>' +
          '<span class="cx-chip cx-chip--' + t.complexity + '">' + CX_NAME[t.complexity] + '</span>' +
          (t.priority === 'high' || t.priority === 'critical' ? '<span class="task-flag">' + svg('i-flag', 'ic ic-xs') + PRIO_NAME[t.priority] + '</span>' : '') +
          (t.clientId ? '<button class="task-client" type="button" data-client-open="' + t.clientId + '">' + esc(clientLabel(t.clientId)) + '</button>' : '') +
          '</div></div>' +
          '<div class="task-actions">' +
          '<button class="icon-btn icon-btn--sm" type="button" data-task-edit="' + t.id + '" title="Редактировать">' + svg('i-edit', 'ic') + '</button>' +
          '<button class="icon-btn icon-btn--sm act-del" type="button" data-task-del="' + t.id + '" title="Удалить">' + svg('i-trash', 'ic') + '</button>' +
          '</div></article>').join('');
      }
    }
    renderTimelineFeed();
  }
  function renderTimelineFeed() {
    const box = $('#all-events-list'); if (!box) return;
    const from = iso(shift(new Date(), -7)), to = iso(shift(new Date(), 21));
    const map = {};
    const add = (date, item) => { if (date && date >= from && date <= to) { (map[date] = map[date] || []).push(item); } };
    Tasks().forEach((t) => add(t.date, { kind: 'task', icon: t.done ? 'i-check' : 'i-tasks', title: t.title, sub: CX_NAME[t.complexity] + ' · ' + PRIO_NAME[t.priority] + ' приоритет', time: t.time || '' }));
    Deals().filter((d) => !d.archived).forEach((d) => add(d.startDate, { kind: 'deal', icon: 'i-kanban', title: d.title, sub: STAGE_NAME[d.stage] + ' · ' + money(d.amount), time: '' }));
    Ops().forEach((o) => add(o.date, { kind: 'pay', icon: o.type === 'income' ? 'i-arr-up' : 'i-arr-down', title: o.sender + ' → ' + o.recipient, sub: (o.type === 'income' ? '+' : '−') + money(o.amount) + (o.clientId ? ' · ' + clientLabel(o.clientId) : ''), time: '' }));
    const dates = Object.keys(map).sort();
    if (!dates.length) { box.innerHTML = ''; box.appendChild(emptyBlock('i-calendar', 'Событий в ближайшие 3 недели нет', 'Задачи, сделки и платежи собираются здесь автоматически.')); return; }
    box.innerHTML = dates.slice(0, 14).map((d) => {
      const label = d === today() ? 'Сегодня · ' + dShort(d) : d === iso(shift(new Date(), 1)) ? 'Завтра · ' + dShort(d) : dFull(d);
      return '<div class="ev-group"><p class="ev-date">' + label + '</p>' + map[d].slice(0, 8).map((i) =>
        '<div class="ev-item"><span class="ev-ic ev-ic--' + i.kind + '">' + svg(i.icon) + '</span>' +
        '<span class="ev-text"><b>' + esc(i.title) + '</b><i>' + esc(i.sub) + '</i></span>' +
        '<span class="ev-time">' + (i.time || '') + '</span></div>').join('') + '</div>';
    }).join('');
  }

  /* ═══ 15. АНАЛИТИКА ═══ */
  function renderAnalytics() {
    const period = AppState.ui.analytics.period;
    const sel = $('#ana-period'); if (sel) sel.value = period;
    const r = range(period);
    const done = Deals().filter((d) => d.archived && d.completedAt);
    const avg = done.length ? done.reduce((s, d) => s + Math.max(1, days(new Date(d.createdAt), new Date(d.completedAt))), 0) / done.length : 0;
    setText('#ana-avg-days', done.length ? String(Math.round(avg * 10) / 10).replace('.', ',') : '—');
    setText('#ana-avg-sub', done.length ? 'по ' + done.length + ' завершённым · ' + money(done.reduce((s, d) => s + num(d.amount), 0)) : 'завершите первую сделку на канбане');

    const ops = Ops().filter((o) => o.account === 'business' && within(o.date, r));
    const chart = $('#ana-sales-chart'); if (chart) chart.innerHTML = chartSVG(fillBuckets(ops, buckets(period)));

    const ts = Tasks().filter((t) => within(t.date, r));
    const closed = ts.filter((t) => t.done).length;
    const pct = ts.length ? Math.round(closed / ts.length * 100) : 0;
    const ring = $('#kpi-ring'); if (ring) ring.setAttribute('stroke-dasharray', pct + ' 100');
    setText('#kpi-percent', pct + '%');
    setText('#kpi-done', String(closed));
    setText('#kpi-total', String(ts.length));
    setText('#kpi-sub', ts.length ? 'осталось ' + (ts.length - closed) : 'задач в периоде нет');

    const active = Deals().filter((d) => !d.archived);
    const maxStage = Math.max(1, ...STAGES.map((s) => active.filter((d) => d.stage === s).length));
    const bars = $('#ana-funnel-bars');
    if (bars) {
      bars.innerHTML = STAGES.map((s) => {
        const ds = active.filter((d) => d.stage === s);
        const sum = ds.reduce((a, d) => a + num(d.amount), 0);
        return '<div class="stage-bar-row"><span class="sb-label">' + STAGE_NAME[s] + '</span>' +
          '<span class="sb-track"><span class="sb-fill" style="--sb:' + STAGE_COLOR[s] + ';width:' + (ds.length / maxStage * 100) + '%"></span></span>' +
          '<span class="sb-val">' + ds.length + ' · ' + short(sum) + ' ₽</span></div>';
      }).join('');
    }
    buildReport(period, r, active, done, avg, ts, closed, pct);
  }
  function chartSVG(bs) {
    const W = 640, H = 190, L = 40, R = 8, T = 12, B = 26;
    const iw = W - L - R, ih = H - T - B;
    const profit = bs.map((b) => b.income - b.expense);
    const max = Math.max(1, ...bs.map((b) => Math.max(b.income, b.expense)), ...profit.map(Math.abs));
    const step = iw / bs.length;
    const y = (v) => T + ih - (v / max) * ih;
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const v = max * i / 4, yy = y(v);
      grid += '<line x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '" stroke="var(--line)" stroke-width="1"' + (i ? ' stroke-dasharray="3 4"' : '') + '/>' +
        '<text x="' + (L - 6) + '" y="' + (yy + 3) + '" text-anchor="end">' + short(v) + '</text>';
    }
    const bars = bs.map((b, i) => {
      const x = L + i * step + step * 0.18, bw = step * 0.26;
      return '<rect x="' + x.toFixed(1) + '" y="' + y(b.income).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (T + ih - y(b.income)).toFixed(1) + '" rx="3" fill="#0E9F6E" opacity=".85"><title>Выручка: ' + money(b.income) + '</title></rect>' +
        '<rect x="' + (x + bw + 2).toFixed(1) + '" y="' + y(b.expense).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (T + ih - y(b.expense)).toFixed(1) + '" rx="3" fill="#E11D48" opacity=".8"><title>Расходы: ' + money(b.expense) + '</title></rect>';
    }).join('');
    const pts = profit.map((v, i) => [L + i * step + step / 2, y(Math.max(0, v))]);
    const line = pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const dots = pts.map((p) => '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="var(--blue-600)"/>').join('');
    const labels = bs.map((b, i) => (bs.length > 8 && i % 2) ? '' : '<text x="' + (L + i * step + step / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + b.label + '</text>').join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '">' + grid + bars +
      '<polyline points="' + line + '" fill="none" stroke="var(--blue-600)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' + dots + labels + '</svg>';
  }
  function buildReport(period, r, active, done, avg, ts, closed, pct) {
    const ops = Ops().filter((o) => o.account === 'business' && within(o.date, r));
    const income = sumType(ops, 'income'), expense = sumType(ops, 'expense'), profit = income - expense;
    const pr = range(period, -1);
    const pOps = Ops().filter((o) => o.account === 'business' && within(o.date, pr));
    const pProfit = sumType(pOps, 'income') - sumType(pOps, 'expense');
    const delta = pProfit !== 0 ? Math.round((profit - pProfit) / Math.abs(pProfit) * 100) : 0;
    const out = Outreach();
    const sent = out.filter((o) => o.status !== 'draft').length;
    const replied = out.filter((o) => ['replied', 'interested', 'client'].indexOf(o.status) >= 0).length;
    const interest = out.filter((o) => ['interested', 'client'].indexOf(o.status) >= 0).length;
    const top = Clients().map((c) => ({ c: c, p: clientPaid(c.id) })).sort((a, b) => b.p - a.p)[0];
    const pname = { week: 'неделю', month: 'месяц', quarter: 'квартал', year: 'год' }[period];
    const f = funnel();
    const lines = [
      ['Воронка «' + (f ? f.name : '') + '» · отчёт за ' + pname + ' (' + dShort(r.s) + ' — ' + dFull(r.e) + ').',
        '<b>Воронка «' + esc(f ? f.name : '') + '»</b> · отчёт за ' + pname + ' (' + dShort(r.s) + ' — ' + dFull(r.e) + ').'],
      ['Выручка ' + money(income) + ', расходы ' + money(expense) + ', прибыль ' + money(profit) + ' (' + (delta >= 0 ? '+' : '') + delta + '%).',
        'Выручка <b>' + money(income) + '</b>, расходы <b>' + money(expense) + '</b>, прибыль <b>' + money(profit) + '</b> (' + (delta >= 0 ? '+' : '') + delta + '%).'],
      ['В работе ' + active.length + ' сделок на ' + money(active.reduce((s, d) => s + num(d.amount), 0)) + '. Завершено ' + done.length + ' на ' + money(done.reduce((s, d) => s + num(d.amount), 0)) + ', средняя длительность ' + (done.length ? Math.round(avg * 10) / 10 + ' дн' : '—') + '.',
        'В работе <b>' + active.length + '</b> сделок. Завершено <b>' + done.length + '</b> на <b>' + money(done.reduce((s, d) => s + num(d.amount), 0)) + '</b>.'],
      ['KPI задач: ' + closed + ' из ' + ts.length + ' (' + pct + '%). Активных клиентов: ' + Clients().filter((c) => c.status === 'active').length + '.',
        'KPI задач: <b>' + closed + ' из ' + ts.length + '</b> (' + pct + '%). Активных клиентов: <b>' + Clients().filter((c) => c.status === 'active').length + '</b>.'],
      ['Рассылки: всего ' + out.length + ', отправлено ' + sent + ', ответов ' + replied + ', есть интерес ' + interest + '.',
        'Рассылки: всего <b>' + out.length + '</b>, отправлено <b>' + sent + '</b>, ответов <b>' + replied + '</b>, есть интерес <b>' + interest + '</b>.'],
      [top && top.p > 0 ? 'Ключевой клиент: ' + top.c.name + ' — оплачено ' + money(top.p) + '.' : 'Ключевой клиент пока не определён — проведите первый платёж.',
        top && top.p > 0 ? 'Ключевой клиент: <b>' + esc(top.c.name) + '</b> — оплачено <b>' + money(top.p) + '</b>.' : 'Ключевой клиент пока не определён — проведите первый платёж.']
    ];
    const box = $('#report-text'); if (box) box.innerHTML = lines.map((l) => '<p>' + l[1] + '</p>').join('');
    UI.report = lines.map((l) => l[0]).join('\n');
  }

  /* ═══ 16. МУЛЬТИВОРОНКИ ═══ */
  function renderFunnels() {
    const grid = $('#funnels-grid'); if (!grid) return;
    const cards = AppState.funnels.map((f, i) => {
      const cl = AppState.clients.filter((c) => c.funnelId === f.id).length;
      const dl = AppState.deals.filter((d) => d.funnelId === f.id && !d.archived).length;
      const rev = AppState.operations.filter((o) => o.funnelId === f.id && o.account === 'business' && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
      const act = f.id === AppState.currentFunnelId;
      return '<article class="funnel-card' + (act ? ' is-active' : '') + '" style="--fc:' + (FUNNEL_COLOR[f.color] || '#1D35F5') + ';animation-delay:' + i * 70 + 'ms">' +
        '<div class="fc-head"><span class="fc-icon">' + svg(f.icon || 'i-layers', 'ic') + '</span><h3>' + esc(f.name) + '</h3>' + (act ? '<span class="fc-badge">Активна</span>' : '') + '</div>' +
        '<p class="fc-desc">' + esc(f.description || 'Без описания') + '</p>' +
        '<div class="fc-stats"><div><b>' + cl + '</b><span>клиентов</span></div><div><b>' + dl + '</b><span>сделок</span></div><div><b>' + short(rev) + ' ₽</b><span>выручка</span></div></div>' +
        '<div class="fc-actions">' +
        (act ? '' : '<button class="btn btn-primary btn-sm" type="button" data-funnel-activate="' + f.id + '">Сделать активной</button>') +
        '<button class="btn btn-soft btn-sm" type="button" data-funnel-open="' + f.id + '">' + svg('i-kanban') + 'Канбан</button>' +
        '<button class="icon-btn icon-btn--sm" type="button" data-funnel-edit="' + f.id + '" title="Редактировать">' + svg('i-edit', 'ic') + '</button>' +
        '<button class="icon-btn icon-btn--sm act-del" type="button" data-funnel-del="' + f.id + '" title="Удалить">' + svg('i-trash', 'ic') + '</button>' +
        '</div></article>';
    });
    if (AppState.funnels.length < MAX_FUNNELS) {
      cards.push('<button class="funnel-create-card" type="button" data-action="open-modal" data-modal="modal-funnel"><span>' + svg('i-plus', 'ic') + 'Создать воронку<br><small style="font-weight:600;color:var(--muted)">осталось ' + (MAX_FUNNELS - AppState.funnels.length) + ' из ' + MAX_FUNNELS + '</small></span></button>');
    }
    grid.innerHTML = cards.join('');
    const hint = $('#funnel-limit'); if (hint) hint.hidden = AppState.funnels.length < MAX_FUNNELS;
    const btn = $('#btn-new-funnel'); if (btn) btn.disabled = AppState.funnels.length >= MAX_FUNNELS;
  }
  function removeFunnel(id) {
    const f = AppState.funnels.find((x) => x.id === id); if (!f) return;
    confirmDialog('Удалить воронку «' + f.name + '»?', 'Вместе с ней удалятся её клиенты, сделки, задачи, операции и рассылки.', function () {
      deleteItem('funnels', id, 'Воронка «' + f.name + '» удалена', function () {
        ['clients', 'deals', 'tasks', 'operations', 'outreach'].forEach((k) => {
          for (let i = AppState[k].length - 1; i >= 0; i--) if (AppState[k][i].funnelId === id) AppState[k].splice(i, 1);
        });
        if (AppState.currentFunnelId === id) AppState.currentFunnelId = AppState.funnels.length ? AppState.funnels[0].id : null;
      });
      fillClientSelects();
      if (!AppState.funnels.length) navigate('home');
    });
  }

  /* ═══ 17. КАНБАН ═══ */
  function renderKanban() {
    const f = funnel(), all = Deals();
    const active = all.filter((d) => !d.archived);
    const archive = all.filter((d) => d.archived).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    setText('#kanban-title', f ? f.name + ' · Воронка' : 'Воронка продаж');
    setText('#kanban-sub', active.length + ' в работе · pipeline ' + money(active.reduce((s, d) => s + num(d.amount), 0)));
    setText('#completed-count', String(archive.length));
    setText('#completed-sum', money(archive.reduce((s, d) => s + num(d.amount), 0)));   // сумма из amount
    const board = $('#kanban-board'), panel = $('#kanban-completed');
    if (board) board.hidden = AppState.ui.kanban.archive;
    if (panel) panel.hidden = !AppState.ui.kanban.archive;
    const s = $('#kanban-search'); if (s && s.value !== AppState.ui.kanban.query) s.value = AppState.ui.kanban.query;

    const q = AppState.ui.kanban.query.trim().toLowerCase();
    const match = (d) => !q || (d.title + ' ' + clientLabel(d.clientId) + ' ' + (d.service || '')).toLowerCase().indexOf(q) >= 0;

    STAGES.forEach((stage) => {
      const col = $('.kanban-col[data-stage="' + stage + '"]'); if (!col) return;
      const ds = active.filter((d) => d.stage === stage && match(d));
      const cnt = col.querySelector('[data-col-count]'); if (cnt) cnt.textContent = String(ds.length);
      const sum = col.querySelector('[data-col-sum]'); if (sum) sum.textContent = short(ds.reduce((a, d) => a + num(d.amount), 0)) + ' ₽';
      const drop = col.querySelector('.kanban-drop'); if (!drop) return;
      const idx = STAGES.indexOf(stage), prev = STAGES[idx - 1], next = STAGES[idx + 1];
      drop.innerHTML = ds.length ? ds.map((d, i) =>
        '<article class="deal-card" draggable="true" data-deal-id="' + d.id + '" style="animation-delay:' + i * 40 + 'ms">' +
        '<div class="dc-top">' +
        (d.clientId ? '<button class="dc-client" type="button" data-client-open="' + d.clientId + '">' + esc(clientLabel(d.clientId)) + '</button>' : '<span class="dc-client dc-client--none">Без клиента</span>') +
        svg('i-grip', 'ic ic-xs dc-grip') + '</div>' +
        '<h4 class="dc-title">' + esc(d.title) + '</h4>' +
        '<div class="dc-bottom"><span class="dc-amount">' + money(d.amount) + '</span>' +
        '<span class="dc-days">' + days(new Date(d.stageChangedAt || d.createdAt), new Date()) + ' дн</span>' +
        (d.paid ? '<span class="dc-paid">оплачено</span>' : '') +
        '<span class="dc-nav">' +
        (prev ? '<button class="dc-prev" type="button" data-deal-prev="' + d.id + '" title="Назад: ' + STAGE_NAME[prev] + '">' + svg('i-chev-left', 'ic') + '</button>' : '') +
        (next ? '<button class="dc-next" type="button" data-deal-next="' + d.id + '" title="Вперёд: ' + STAGE_NAME[next] + '">' + svg('i-chev-right', 'ic') + '</button>' : '') +
        '</span></div></article>').join('')
        : '<div style="padding:14px 6px;text-align:center;color:var(--muted);font-size:11.5px;font-weight:600">Перетащите сделку сюда</div>';
    });

    const list = $('#completed-list');
    if (list) {
      list.innerHTML = '';
      if (!archive.length) list.appendChild(emptyBlock('i-flag', 'Завершённых сделок пока нет', 'Нажмите «Завершить сделку» — сумма и доход попадут в Финансы и Аналитику.'));
      else list.innerHTML = archive.map((d) =>
        '<div class="completed-item"><span class="ev-ic ev-ic--pay">' + svg('i-check') + '</span>' +
        '<span class="ci-text"><b>' + esc(d.title) + '</b><i>' + esc(clientLabel(d.clientId)) + ' · ' + dShort(iso(new Date(d.completedAt))) + ' · ' + Math.max(1, days(new Date(d.createdAt), new Date(d.completedAt))) + ' дн</i></span>' +
        '<span class="amount amount-in">' + money(d.amount) + '</span>' +
        '<button class="btn btn-soft btn-sm" type="button" data-deal-restore="' + d.id + '">' + svg('i-undo') + 'Вернуть</button>' +
        '<button class="icon-btn icon-btn--sm act-del" type="button" data-deal-del="' + d.id + '" title="Удалить">' + svg('i-trash', 'ic') + '</button></div>').join('');
    }
  }
  function moveDeal(id, stage) {
    const d = deal(id);
    if (!d || STAGES.indexOf(stage) < 0 || d.stage === stage) return;
    updateItem('deals', id, { stage: stage, stageChangedAt: Date.now() });
    renderAll();
    toast('«' + d.title + '» → ' + STAGE_NAME[stage]);
  }
  function completeDeal(id) {
    const d = deal(id); if (!d) return;
    const paid = dealPaid(id);
    const rest = Math.max(0, num(d.amount) - paid);
    updateItem('deals', id, { archived: true, completedAt: Date.now(), stage: 'completion', stageChangedAt: Date.now(), paid: true });
    if (rest > 0) {
      // завершение сделки проводит доход в Финансы (связь разделов)
      AppState.operations.push({
        id: uid('op'), funnelId: d.funnelId, createdAt: Date.now(),
        type: 'income', account: 'business', amount: rest,
        sender: d.clientId ? clientLabel(d.clientId) : 'Заказчик', recipient: 'Мой бизнес',
        date: today(), category: 'project', clientId: d.clientId || null, dealId: d.id,
        note: 'Завершение сделки: ' + d.title
      });
      saveData();
    }
    closeLayer($('#drawer-deal'));
    renderAll();
    toast(rest > 0 ? 'Сделка завершена · доход ' + money(rest) + ' проведён в Финансах' : 'Сделка завершена');
  }
  function initDnD() {
    const board = $('#kanban-board'); if (!board) return;
    board.addEventListener('dragstart', function (e) {
      const card = e.target.closest('.deal-card'); if (!card) return;
      e.dataTransfer.setData('text/plain', card.dataset.dealId);
      e.dataTransfer.effectAllowed = 'move';
      requestAnimationFrame(() => card.classList.add('is-dragging'));
    });
    board.addEventListener('dragend', function (e) {
      const card = e.target.closest('.deal-card'); if (card) card.classList.remove('is-dragging');
      $$('.kanban-drop.is-over').forEach((d) => d.classList.remove('is-over'));
    });
    board.addEventListener('dragover', function (e) {
      const drop = e.target.closest('.kanban-drop'); if (!drop) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      $$('.kanban-drop.is-over').forEach((d) => { if (d !== drop) d.classList.remove('is-over'); });
      drop.classList.add('is-over');
    });
    board.addEventListener('dragleave', function (e) {
      const drop = e.target.closest('.kanban-drop');
      if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove('is-over');
    });
    board.addEventListener('drop', function (e) {
      const drop = e.target.closest('.kanban-drop'); if (!drop) return;
      e.preventDefault(); drop.classList.remove('is-over');
      moveDeal(e.dataTransfer.getData('text/plain'), drop.dataset.drop);
    });
  }

  /* ═══ 18. КЛИЕНТЫ ═══ */
  function renderClients() {
    const C = AppState.ui.clients;
    $$('#clients-status .chip').forEach((b) => b.classList.toggle('is-active', b.dataset.clientStatus === C.status));
    const s = $('#clients-search'); if (s && s.value !== C.query) s.value = C.query;
    let rows = Clients();
    setText('#clients-count', String(rows.length));
    if (C.status !== 'all') rows = rows.filter((c) => c.status === C.status);
    const q = C.query.trim().toLowerCase();
    if (q) rows = rows.filter((c) => [c.name, c.phone, c.email, c.telegram, c.city, c.niche].join(' ').toLowerCase().indexOf(q) >= 0);
    rows.sort((a, b) => (a.status === 'vip' ? -1 : 0) - (b.status === 'vip' ? -1 : 0) || b.createdAt - a.createdAt);

    const tb = $('#clients-tbody');
    if (tb) {
      tb.innerHTML = rows.map((c) => {
        const ds = Deals().filter((d) => d.clientId === c.id);
        const paid = clientPaid(c.id);
        const debt = clientDebt(c.id);
        const cnt = clientOps(c.id).filter((o) => o.type === 'income').length;
        return '<tr data-client-id="' + c.id + '" style="cursor:pointer">' +
          '<td data-label="Клиент"><span class="client-cell"><span class="avatar avatar-sm">' + esc(initials(c.name)) + '</span><span><span class="cell-main">' + esc(c.name) + '</span><span class="cell-sub">' + esc(c.niche || c.city || '—') + '</span></span></span></td>' +
          '<td data-label="Контакты"><span>' +
          (c.phone ? '<span class="contact-line">' + svg('i-phone', 'ic ic-xs') + '<a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a></span>' : '') +
          (c.email ? '<span class="contact-line">' + svg('i-mail', 'ic ic-xs') + '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></span>' : '') +
          (c.telegram ? '<span class="contact-line">' + svg('i-send', 'ic ic-xs') + esc(c.telegram) + '</span>' : '') +
          (!c.phone && !c.email && !c.telegram ? '—' : '') + '</span></td>' +
          '<td data-label="Заказы"><span class="cell-main">' + ds.length + '</span><span class="cell-sub">' + money(ds.reduce((s2, d) => s2 + num(d.amount), 0)) + '</span></td>' +
          '<td data-label="Платежи"><span class="amount amount-in">' + money(paid) + '</span><span class="cell-sub">' + (cnt ? 'платежей: ' + cnt : 'платежей нет') + '</span>' + (debt > 0 ? '<span class="cell-sub txt-danger">долг ' + money(debt) + '</span>' : '') + '</td>' +
          '<td data-label="Заметки"><span class="notes-cell">' + esc(c.notes || '—') + '</span></td>' +
          '<td data-label="Статус"><span class="badge badge--' + c.status + '">' + STATUS_NAME[c.status] + '</span></td>' +
          '<td class="td-actions"><div class="row-actions">' +
          '<button class="icon-btn icon-btn--sm" type="button" data-client-edit="' + c.id + '" title="Редактировать">' + svg('i-edit', 'ic') + '</button>' +
          '<button class="icon-btn icon-btn--sm act-del" type="button" data-client-del="' + c.id + '" title="Удалить">' + svg('i-trash', 'ic') + '</button>' +
          '</div></td></tr>';
      }).join('');
    }
    const table = $('#clients-table'); if (table) table.hidden = !rows.length;
    const box = $('#clients-empty');
    if (box) {
      box.innerHTML = '';
      if (!rows.length) box.appendChild(emptyBlock('i-users', 'Клиентов не найдено', 'Добавьте первого клиента — карточка свяжет сделки, платежи и задачи.', { label: '＋ Новый клиент', fn: () => openModal('modal-client') }));
    }
  }
  function openClient(id) {
    const c = client(id); if (!c) return;
    UI.clientId = id; renderClientDrawer(c); openLayer('#drawer-client');
  }
  function renderClientDrawer(c) {
    setText('#client-avatar', initials(c.name));
    setText('#client-name', c.name);
    setText('#client-since', 'Клиент с ' + monthYear(c.createdAt) + ' · ' + (c.niche || 'ниша не указана'));
    const b = $('#client-status-badge');
    if (b) { b.textContent = STATUS_NAME[c.status]; b.className = 'pill badge--' + c.status; }
    const ds = Deals().filter((d) => d.clientId === c.id);
    setText('#client-deals-count', String(ds.length));
    setText('#client-paid', money(clientPaid(c.id)));
    setText('#client-debt', money(clientDebt(c.id)));

    const call = $('#client-call'), mail = $('#client-mail');
    if (call) { if (c.phone) { call.href = 'tel:' + c.phone.replace(/[^\d+]/g, ''); call.style.opacity = 1; call.style.pointerEvents = 'auto'; } else { call.href = '#'; call.style.opacity = .35; call.style.pointerEvents = 'none'; } }
    if (mail) { if (c.email) { mail.href = 'mailto:' + c.email; mail.style.opacity = 1; mail.style.pointerEvents = 'auto'; } else { mail.href = '#'; mail.style.opacity = .35; mail.style.pointerEvents = 'none'; } }

    const lines = [];
    if (c.phone) lines.push(['i-phone', 'Телефон', '<a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a>']);
    if (c.email) lines.push(['i-mail', 'Почта', '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>']);
    if (c.telegram) lines.push(['i-send', 'Telegram', '<a href="https://t.me/' + esc(c.telegram.replace('@', '')) + '" target="_blank" rel="noopener">' + esc(c.telegram) + '</a>']);
    if (c.city) lines.push(['i-target', 'Город', '<b>' + esc(c.city) + '</b>']);
    const cc = $('#client-contacts');
    if (cc) cc.innerHTML = lines.length ? lines.map((l) => '<div class="cc-line"><span class="mini-ic mini-ic--blue">' + svg(l[0]) + '</span><span><span class="lbl">' + l[1] + '</span>' + l[2] + '</span></div>').join('') : '<p class="card-sub">Контакты не заполнены</p>';

    const cd = $('#client-deals');
    if (cd) cd.innerHTML = ds.length ? '<div class="mini-list">' + ds.map((d) =>
      '<div class="ml-item" data-client-deal="' + d.id + '" style="cursor:pointer"><span class="ev-ic">' + svg('i-kanban') + '</span>' +
      '<span class="ml-text"><span class="ml-title">' + esc(d.title) + '</span><span class="ml-sub">' + STAGE_NAME[d.stage] + (d.archived ? ' · завершена' : '') + '</span></span>' +
      '<span class="ml-amount">' + money(d.amount) + '</span></div>').join('') + '</div>' : '<p class="card-sub">Сделок пока нет</p>';

    const pays = clientOps(c.id);
    const cp = $('#client-payments');
    if (cp) cp.innerHTML = pays.length ? '<div class="mini-list">' + pays.map((o) =>
      '<div class="ml-item ml-item--' + (o.type === 'income' ? 'in' : 'out') + '"><span class="ev-ic ev-ic--pay">' + svg(o.type === 'income' ? 'i-arr-up' : 'i-arr-down') + '</span>' +
      '<span class="ml-text"><span class="ml-title">' + esc(o.note || CAT_NAME[o.category] || 'Операция') + '</span><span class="ml-sub">' + dShort(o.date) + ' · ' + (CAT_NAME[o.category] || 'Прочее') + '</span></span>' +
      '<span class="ml-amount">' + (o.type === 'income' ? '+' : '−') + money(o.amount) + '</span></div>').join('') + '</div>' : '<p class="card-sub">Платежей пока нет</p>';

    const notes = $('#client-notes'); if (notes) notes.value = c.notes || '';
  }

  /* ═══ 19. DRAWER СДЕЛКИ ═══ */
  function openDeal(id) {
    const d = deal(id); if (!d) return;
    UI.dealId = id; renderDealDrawer(d); openLayer('#drawer-deal');
  }
  function renderDealDrawer(d) {
    setText('#deal-title', d.title);
    setText('#deal-client-name', d.clientId ? clientLabel(d.clientId) : 'Клиент не указан');
    const link = $('#deal-client-link');
    if (link) { link.dataset.clientId = d.clientId || ''; link.disabled = !d.clientId; }
    setText('#deal-amount', money(d.amount));
    setText('#deal-service', d.service || 'Услуга не указана');
    const idx = STAGES.indexOf(d.stage);
    $$('#deal-stepper button').forEach((b, i) => {
      b.classList.toggle('is-current', i === idx && !d.archived);
      b.classList.toggle('is-passed', i < idx || d.archived);
    });
    const meta = $('#deal-meta');
    if (meta) {
      meta.innerHTML = [
        ['Создана', dFull(iso(new Date(d.createdAt)))],
        ['Старт работ', dFull(d.startDate)],
        ['В текущем этапе', days(new Date(d.stageChangedAt || d.createdAt), new Date()) + ' дн'],
        ['План', d.planDays ? d.planDays + ' дней' : '—'],
        ['Оплачено по сделке', money(dealPaid(d.id))],
        ['Статус', d.archived ? 'Завершена' : STAGE_NAME[d.stage]]
      ].map((l) => '<div class="dm-line"><span>' + l[0] + '</span><b>' + l[1] + '</b></div>').join('');
    }
    const note = $('#deal-note'); if (note) { note.textContent = d.note || ''; note.hidden = !d.note; }
    const cb = $('#deal-complete-btn'); if (cb) cb.hidden = d.archived;
    const pb = $('#deal-pay-btn'); if (pb) pb.hidden = d.archived;
  }
  function renderDrawers() {
    if ($('#drawer-client') && $('#drawer-client').classList.contains('is-open') && UI.clientId) {
      const c = client(UI.clientId);
      if (c) renderClientDrawer(c); else closeLayer($('#drawer-client'));
    }
    if ($('#drawer-deal') && $('#drawer-deal').classList.contains('is-open') && UI.dealId) {
      const d = deal(UI.dealId);
      if (d) renderDealDrawer(d); else closeLayer($('#drawer-deal'));
    }
  }

  /* ═══ 20. РАССЫЛКИ ═══ */
  function renderOutreachStats() {
    const box = $('#outreach-stats'); if (!box) return;
    const all = Outreach();
    const sent = all.filter((o) => o.status !== 'draft').length;
    const replied = all.filter((o) => ['replied', 'interested', 'client'].indexOf(o.status) >= 0).length;
    const interest = all.filter((o) => ['interested', 'client'].indexOf(o.status) >= 0 || o.interest === 'hot').length;
    const clients = all.filter((o) => o.status === 'client').length;
    box.innerHTML = [
      ['i-send', all.length, 'всего'], ['i-upload', sent, 'отправлено'], ['i-chat', replied, 'ответили'],
      ['i-flame', interest, 'есть интерес'], ['i-users', clients, 'клиенты']
    ].map((r, i) => '<span class="stat-chip" style="animation-delay:' + i * 45 + 'ms"><span class="stat-chip-ic">' + svg(r[0]) + '</span><b>' + r[1] + '</b><span>' + r[2] + '</span></span>').join('');
  }
  function renderOutreach() {
    renderOutreachStats();
    const O = AppState.ui.outreach;
    const sel = $('#outreach-status-filter'); if (sel) sel.value = O.status;
    const s = $('#outreach-search'); if (s && s.value !== O.query) s.value = O.query;
    let rows = Outreach();                       // никаких лимитов на количество
    if (O.status !== 'all') rows = rows.filter((o) => o.status === O.status);
    const q = O.query.trim().toLowerCase();
    if (q) rows = rows.filter((o) => OUT_FIELDS.map((f) => o[f[0]]).join(' ').toLowerCase().indexOf(q) >= 0);
    rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.createdAt - a.createdAt);

    const cell = (o, k) => {
      const v = o[k];
      if (k === 'link') return v ? '<a class="link-a" href="' + esc(v) + '" target="_blank" rel="noopener">открыть' + svg('i-external', 'ic ic-xs') + '</a>' : '—';
      if (k === 'status') return '<span class="badge badge--' + v + '">' + (OUT_STATUS_NAME[v] || v) + '</span>';
      if (k === 'interest') return INTEREST_NAME[v] || '—';
      if (k === 'potential') return POTENTIAL_NAME[v] || '—';
      if (k === 'profileState') return PROFILE_NAME[v] || '—';
      if (k === 'price') return v ? money(v) : '—';
      if (k === 'date' || k === 'replyDate') return v ? dShort(v) : '—';
      return esc(v || '—');
    };
    const tb = $('#outreach-tbody');
    if (tb) {
      tb.innerHTML = rows.map((o, i) =>
        '<tr data-outreach-id="' + o.id + '" style="cursor:pointer"><td class="td-num">' + (i + 1) + '</td>' +
        '<td class="td-sticky">' + esc(o.business) + '</td>' +
        OUT_FIELDS.slice(1).map((f) => '<td>' + cell(o, f[0]) + '</td>').join('') +
        '<td class="td-actions"><div class="row-actions">' +
        '<button class="icon-btn icon-btn--sm" type="button" data-out-edit="' + o.id + '" title="Редактировать">' + svg('i-edit', 'ic') + '</button>' +
        '<button class="icon-btn icon-btn--sm act-del" type="button" data-out-del="' + o.id + '" title="Удалить">' + svg('i-trash', 'ic') + '</button>' +
        '</div></td></tr>').join('');
    }
    const table = $('#outreach-table'); if (table) table.hidden = !rows.length;
    const box = $('#outreach-empty');
    if (box) {
      box.innerHTML = '';
      if (!rows.length) box.appendChild(emptyBlock('i-send', 'Записей нет', 'Добавьте бизнес в аутрич-таблицу: 20 полей от зацепки до результата.', { label: '＋ Запись', fn: () => openModal('modal-outreach') }));
    }
  }
  function exportCSV() {
    const rows = Outreach();
    if (!rows.length) { toast('Нечего экспортировать', { danger: true }); return; }
    const head = OUT_FIELDS.map((f) => f[1]).join(';');
    const body = rows.map((o) => OUT_FIELDS.map((f) => {
      let v = o[f[0]] == null ? '' : o[f[0]];
      if (f[0] === 'status') v = OUT_STATUS_NAME[v] || v;
      v = String(v);
      return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }).join(';')).join('\n');
    download('fr-crm-outreach.csv', '\uFEFF' + head + '\n' + body, 'text/csv;charset=utf-8');
    toast('CSV выгружен');
  }
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ═══ 21. ПОИСК ═══ */
  function searchInto(query, box, isGlobal) {
    if (!box) return;
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
      if (isGlobal) { box.innerHTML = '<p class="sr-group-title">Начните вводить — клиенты, сделки, задачи, операции, рассылки</p>'; box.hidden = false; }
      else box.hidden = true;                    // пусто → контент не сдвигается
      return;
    }
    const hit = (s) => String(s || '').toLowerCase().indexOf(q) >= 0;
    const groups = [];
    const cs = Clients().filter((c) => hit(c.name) || hit(c.phone) || hit(c.email) || hit(c.niche)).slice(0, 5);
    const ds = Deals().filter((d) => hit(d.title) || hit(d.service) || hit(clientLabel(d.clientId))).slice(0, 5);
    const ts = Tasks().filter((t) => hit(t.title) || hit(t.description)).slice(0, 5);
    const os = Ops().filter((o) => hit(o.sender) || hit(o.recipient) || hit(o.note) || hit(clientLabel(o.clientId))).slice(0, 5);
    const ot = Outreach().filter((o) => hit(o.business) || hit(o.niche) || hit(o.city) || hit(o.offer)).slice(0, 5);
    if (cs.length) groups.push(['Клиенты', cs.map((c) => ['i-user', c.name, STATUS_NAME[c.status] + ' · оплачено ' + money(clientPaid(c.id)), 'client', c.id])]);
    if (ds.length) groups.push(['Сделки', ds.map((d) => ['i-kanban', d.title, STAGE_NAME[d.stage] + ' · ' + money(d.amount), 'deal', d.id])]);
    if (ts.length) groups.push(['Задачи', ts.map((t) => [t.done ? 'i-check' : 'i-tasks', t.title, dShort(t.date) + ' · ' + CX_NAME[t.complexity], 'task', t.id])]);
    if (os.length) groups.push(['Операции', os.map((o) => [o.type === 'income' ? 'i-arr-up' : 'i-arr-down', o.sender + ' → ' + o.recipient, money(o.amount) + ' · ' + dShort(o.date), 'op', o.id])]);
    if (ot.length) groups.push(['Рассылки', ot.map((o) => ['i-send', o.business, (OUT_STATUS_NAME[o.status] || '') + ' · ' + (o.city || o.niche || ''), 'out', o.id])]);
    box.innerHTML = groups.length
      ? groups.map((g) => '<p class="sr-group-title">' + g[0] + '</p>' + g[1].map((i) =>
        '<button class="sr-item" type="button" data-sr-kind="' + i[3] + '" data-sr-id="' + i[4] + '"><span class="sr-ic">' + svg(i[0]) + '</span><span class="sr-text"><b>' + esc(i[1]) + '</b><i>' + esc(i[2]) + '</i></span></button>').join('')).join('')
      : '<p class="sr-group-title">Ничего не найдено</p>';
    box.hidden = false;                          // блок в потоке → сдвигает счета вниз
  }
  function pickSearch(kind, id) {
    closeModals();
    const hb = $('#home-search-results'); if (hb) hb.hidden = true;
    const hi = $('#home-search-input'); if (hi) hi.value = '';
    if (kind === 'client') { navigate('clients'); openClient(id); return; }
    if (kind === 'deal') { navigate('kanban'); openDeal(id); return; }
    if (kind === 'task') {
      const t = AppState.tasks.find((x) => x.id === id);
      if (t) { AppState.ui.tasks.cursor = t.date; AppState.ui.tasks.view = 'day'; AppState.ui.tasks.status = 'all'; }
      navigate('tasks'); return;
    }
    if (kind === 'op') {
      const o = AppState.operations.find((x) => x.id === id);
      if (o) focusOperation(o);
      navigate('finance'); return;
    }
    if (kind === 'out') {
      const o = AppState.outreach.find((x) => x.id === id);
      if (o) AppState.ui.outreach.query = o.business;
      navigate('outreach');
    }
  }

  /* ═══ 22. УВЕДОМЛЕНИЯ ═══ */
  function notifications() {
    const out = [], t = today();
    Tasks().filter((x) => !x.done && x.date === t).forEach((x) => out.push({ id: 't_' + x.id, icon: 'i-clock', title: 'Задача сегодня: ' + x.title, sub: x.time ? 'в ' + x.time : 'без времени', time: 'сегодня', nav: 'tasks', date: x.date }));
    Tasks().filter((x) => !x.done && x.date < t).forEach((x) => out.push({ id: 'o_' + x.id, icon: 'i-flame', title: 'Просрочено: ' + x.title, sub: dShort(x.date), time: days(parseISO(x.date), new Date()) + ' дн', nav: 'tasks', date: x.date }));
    Clients().forEach((c) => { const d = clientDebt(c.id); if (d > 0) out.push({ id: 'd_' + c.id, icon: 'i-wallet', title: 'Долг: ' + c.name, sub: money(d), time: 'ждёт', nav: 'clients', clientId: c.id }); });
    Deals().filter((d) => !d.archived && days(new Date(d.stageChangedAt || d.createdAt), new Date()) > 7).forEach((d) => out.push({ id: 's_' + d.id, icon: 'i-kanban', title: 'Сделка без движения: ' + d.title, sub: STAGE_NAME[d.stage], time: 'давно', nav: 'kanban', dealId: d.id }));
    Outreach().filter((o) => o.status === 'replied' || o.status === 'interested').forEach((o) => out.push({ id: 'r_' + o.id, icon: 'i-send', title: 'Ответ в рассылке: ' + o.business, sub: o.nextStep || 'нужен следующий шаг', time: dShort(o.replyDate || o.date), nav: 'outreach', outId: o.id }));
    return out.slice(0, 30);
  }
  function renderNotifications() {
    const box = $('#notif-list'); if (!box) return;
    const items = notifications();
    box.innerHTML = '';
    if (!items.length) { box.appendChild(emptyBlock('i-bell', 'Тишина и порядок', 'Просроченных задач, долгов и забытых сделок нет.')); return; }
    items.forEach((n) => {
      const tpl = $('#tpl-notif'); if (!tpl) return;
      const node = tpl.content.cloneNode(true).firstElementChild;
      node.classList.toggle('is-unread', AppState.ui.notifsRead.indexOf(n.id) < 0);
      node.querySelector('.notif-ic').innerHTML = svg(n.icon, 'ic');
      node.querySelector('.notif-text b').textContent = n.title;
      node.querySelector('.notif-text i').textContent = n.sub;
      node.querySelector('.notif-time').textContent = n.time;
      node.addEventListener('click', function () {
        if (AppState.ui.notifsRead.indexOf(n.id) < 0) { AppState.ui.notifsRead.push(n.id); saveData(); }
        closeLayer($('#drawer-notifs'));
        if (n.date) { AppState.ui.tasks.cursor = n.date; AppState.ui.tasks.view = 'day'; AppState.ui.tasks.status = 'all'; }
        navigate(n.nav);
        if (n.clientId) openClient(n.clientId);
        if (n.dealId) openDeal(n.dealId);
        if (n.outId) { const o = AppState.outreach.find((x) => x.id === n.outId); if (o) { AppState.ui.outreach.query = o.business; renderOutreach(); } }
        renderChrome();
      });
      box.appendChild(node);
    });
  }

  /* ═══ 23. EMPTY-STATE ═══ */
  function emptyBlock(iconId, title, text, action) {
    const tpl = $('#tpl-empty');
    if (!tpl) { const d = document.createElement('div'); d.className = 'empty'; d.innerHTML = '<p class="empty-title">' + esc(title) + '</p><p class="empty-text">' + esc(text) + '</p>'; return d; }
    const node = tpl.content.cloneNode(true).firstElementChild;
    if (iconId) node.querySelector('.empty-ic').innerHTML = svg(iconId, 'ic');
    node.querySelector('.empty-title').textContent = title;
    node.querySelector('.empty-text').textContent = text;
    const btn = node.querySelector('.empty-btn');
    if (action) { btn.textContent = action.label; btn.addEventListener('click', action.fn); } else btn.remove();
    return node;
  }

  /* ═══ 24. СЕЛЕКТЫ КЛИЕНТОВ ═══ */
  function fillClientSelects() {
    const list = Clients().slice().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    [['#op-client', '— без клиента —'], ['#task-client', '— без клиента —'], ['#deal-client', '— без клиента (опционально) —']].forEach((pair) => {
      const sel = $(pair[0]); if (!sel) return;
      const keep = sel.value;
      const html = ['<option value="">' + pair[1] + '</option>'];
      list.forEach((c) => html.push('<option value="' + c.id + '">' + esc(c.name) + (c.status === 'archive' ? ' · архив' : '') + '</option>'));
      if (keep && !list.some((c) => c.id === keep)) html.push('<option value="' + keep + '">' + esc(clientLabel(keep)) + '</option>');
      sel.innerHTML = html.join('');
      sel.value = keep && Array.prototype.some.call(sel.options, (o) => o.value === keep) ? keep : '';
    });
  }

  /* ═══ 25. МОДАЛКИ ═══ */
  function openModal(id, ctx) {
    ctx = ctx || {};
    closeSheets(); hideMenu();
    const modal = $('#' + id); if (!modal) return;
    const form = modal.querySelector('form');
    if (form) form.reset();

    if (id === 'modal-operation') {
      setText('#op-title-h', ctx.op ? 'Редактировать операцию' : 'Новая операция');
      fillClientSelects();
      const f = $('#form-operation');
      f.elements.id.value = ctx.op ? ctx.op.id : '';
      f.elements.type.value = (ctx.op && ctx.op.type) || ctx.type || 'income';
      $('#op-account').value = (ctx.op && ctx.op.account) || ctx.account || 'business';
      $('#op-amount').value = ctx.op ? ctx.op.amount : (ctx.amount || '');
      $('#op-sender').value = ctx.op ? ctx.op.sender : (ctx.sender || (ctx.type === 'expense' ? 'Мой бизнес' : ''));
      $('#op-recipient').value = ctx.op ? ctx.op.recipient : (ctx.type === 'expense' ? '' : 'Мой бизнес');
      $('#op-date').value = (ctx.op && ctx.op.date) || today();
      $('#op-category').value = (ctx.op && ctx.op.category) || 'project';
      $('#op-client').value = (ctx.op && ctx.op.clientId) || ctx.clientId || '';
      $('#op-note').value = (ctx.op && ctx.op.note) || ctx.note || '';
      UI.pendingDealId = ctx.dealId || null;
    }

    if (id === 'modal-task') {
      setText('#task-title-h', ctx.task ? 'Редактировать задачу' : 'Новая задача');
      fillClientSelects();
      const f = $('#form-task');
      f.elements.id.value = ctx.task ? ctx.task.id : '';
      $('#task-title').value = ctx.task ? ctx.task.title : '';
      $('#task-description').value = (ctx.task && ctx.task.description) || '';
      $('#task-date').value = (ctx.task && ctx.task.date) || ctx.date || today();
      $('#task-time').value = (ctx.task && ctx.task.time) || '';
      $('#task-complexity').value = (ctx.task && ctx.task.complexity) || 'medium';
      $('#task-priority').value = (ctx.task && ctx.task.priority) || 'medium';
      $('#task-client').value = (ctx.task && ctx.task.clientId) || ctx.clientId || '';
      $('#task-done').checked = !!(ctx.task && ctx.task.done);
    }

    if (id === 'modal-client') {
      setText('#cl-title-h', ctx.client ? 'Редактировать клиента' : 'Новый клиент');
      const f = $('#form-client'), c = ctx.client;
      f.elements.id.value = c ? c.id : '';
      $('#cl-name').value = c ? c.name : '';
      $('#cl-phone').value = (c && c.phone) || '';
      $('#cl-email').value = (c && c.email) || '';
      $('#cl-telegram').value = (c && c.telegram) || '';
      $('#cl-city').value = (c && c.city) || '';
      $('#cl-niche').value = (c && c.niche) || '';
      $('#cl-status').value = (c && c.status) || 'active';
      $('#cl-source').value = (c && c.source) || 'other';
      $('#cl-notes').value = (c && c.notes) || '';
    }

    if (id === 'modal-deal') {
      setText('#deal-title-h', ctx.deal ? 'Редактировать сделку' : 'Новая сделка');
      fillClientSelects();
      const f = $('#form-deal'), d = ctx.deal;
      f.elements.id.value = d ? d.id : '';
      $('#deal-form-title').value = d ? d.title : '';
      $('#deal-client').value = (d && d.clientId) || ctx.clientId || '';   // клиент НЕ обязателен
      $('#deal-service-input').value = (d && d.service) || '';
      $('#deal-amount-input').value = d ? d.amount : '';
      $('#deal-stage').value = (d && d.stage) || ctx.stage || 'warmup';
      $('#deal-start').value = (d && d.startDate) || today();
      $('#deal-plan').value = (d && d.planDays) || '';
      $('#deal-note-input').value = (d && d.note) || '';
    }

    if (id === 'modal-funnel') {
      if (!ctx.funnel && AppState.funnels.length >= MAX_FUNNELS) { toast('Лимит: максимум ' + MAX_FUNNELS + ' воронки', { danger: true }); return; }
      setText('#fn-title-h', ctx.funnel ? 'Редактировать воронку' : 'Новая воронка');
      const f = $('#form-funnel'), x = ctx.funnel;
      f.elements.id.value = x ? x.id : '';
      $('#fn-name').value = x ? x.name : '';
      f.elements.icon.value = (x && x.icon) || 'i-pen';
      f.elements.color.value = (x && x.color) || 'blue';
      $('#fn-description').value = (x && x.description) || '';
    }

    if (id === 'modal-account') {
      $('#acc-target').value = ctx.account || 'savings';
      syncAccountForm();
    }

    if (id === 'modal-outreach') {
      setText('#out-title-h', ctx.row ? 'Редактировать запись' : 'Запись рассылки');
      const f = $('#form-outreach');
      f.elements.id.value = ctx.row ? ctx.row.id : '';
      OUT_FIELDS.forEach((p) => { if (f.elements[p[0]]) f.elements[p[0]].value = ctx.row ? (ctx.row[p[0]] == null ? '' : ctx.row[p[0]]) : ''; });
      $('#out-channel').value = (ctx.row && ctx.row.channel) || 'telegram';
      $('#out-date').value = (ctx.row && ctx.row.date) || today();
    }

    if (id === 'modal-settings') {
      const size = (JSON.stringify(AppState).length / 1024).toFixed(1);
      setText('#storage-info', AppState.funnels.length + ' воронок · ' + AppState.clients.length + ' клиентов · ' + AppState.deals.length + ' сделок · ' + AppState.operations.length + ' операций · ' + AppState.outreach.length + ' рассылок · ' + size + ' КБ');
      const t = $('#theme-toggle'); if (t) t.checked = AppState.ui.theme === 'dark';
    }

    if (id === 'modal-search') {
      const i = $('#global-search-input'); if (i) i.value = '';
      searchInto('', $('#global-search-results'), true);
    }

    openLayer('#' + id);
  }
  function syncAccountForm() {
    const t = $('#acc-target').value;
    const gw = $('#account-goal-wrap'), lw = $('#account-limit-wrap');
    if (gw) gw.hidden = t !== 'savings';
    if (lw) lw.hidden = t !== 'personal';
    $('#acc-goal').value = AppState.accounts.savingsGoal;
    $('#acc-limit').value = AppState.accounts.personalLimit;
  }

  /* ═══ 26. ФОРМЫ: preventDefault → сбор → push/patch → saveData → close → render ═══ */
  function bindForm(id, handler) {
    const form = document.getElementById(id);
    if (!form) { console.warn('[fr.CRM] форма не найдена: ' + id); return; }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const fd = {};
      new FormData(form).forEach((v, k) => { fd[k] = v; });
      try { handler(fd, form); }
      catch (err) { console.error('[fr.CRM] submit ' + id, err); toast('Ошибка сохранения', { danger: true }); }
    });
  }

  function initForms() {
    /* КЛИЕНТ */
    bindForm('form-client', function (fd) {
      const name = String(fd.name || '').trim();
      if (!name) { toast('Укажите имя клиента', { danger: true }); return; }
      const data = {
        name: name, phone: String(fd.phone || '').trim(), email: String(fd.email || '').trim(),
        telegram: String(fd.telegram || '').trim(), city: String(fd.city || '').trim(), niche: String(fd.niche || '').trim(),
        status: fd.status || 'active', source: fd.source || 'other', notes: String(fd.notes || '').trim()
      };
      const isNew = !fd.id;
      if (isNew) createItem('clients', data); else updateItem('clients', fd.id, data);
      fillClientSelects();
      closeModal('#modal-client');
      renderAll();
      if (isNew) navigate('clients');
      toast(isNew ? 'Клиент добавлен в базу' : 'Клиент обновлён');
    });

    /* ОПЕРАЦИЯ (платёж) */
    bindForm('form-operation', function (fd, form) {
      const amount = num($('#op-amount').value || fd.amount);
      const sender = String($('#op-sender').value || fd.sender || '').trim();
      const recipient = String($('#op-recipient').value || fd.recipient || '').trim();
      const date = $('#op-date').value || fd.date || today();
      if (amount <= 0 || !sender || !recipient || !date) { toast('Заполните сумму, отправителя, получателя и дату', { danger: true }); return; }
      const clientSel = $('#op-client');
      const data = {
        type: form.elements.type.value || fd.type || 'income',
        account: $('#op-account').value || 'business',
        amount: amount, sender: sender, recipient: recipient, date: date,
        category: $('#op-category').value || 'other',
        clientId: (clientSel && clientSel.value) || null,      // привязка к клиенту
        note: String($('#op-note').value || '').trim()
      };
      if (UI.pendingDealId) data.dealId = UI.pendingDealId;
      const isNew = !fd.id;
      let saved;
      if (isNew) saved = createItem('operations', data);
      else { updateItem('operations', fd.id, data); saved = AppState.operations.find((o) => o.id === fd.id); }
      if (data.dealId) {
        const d = deal(data.dealId);
        if (d) updateItem('deals', d.id, { paid: dealPaid(d.id) > 0 });
      }
      UI.pendingDealId = null;
      saveData();
      closeModal('#modal-operation');
      form.reset();
      focusOperation(saved || data);
      renderAll();
      if (AppState.currentScreen !== 'finance') navigate('finance');
      toast(isNew
        ? (data.type === 'income' && data.clientId ? 'Платёж сохранён · оплачено клиентом: ' + money(clientPaid(data.clientId)) : 'Операция сохранена — балансы и графики обновлены')
        : 'Операция обновлена');
    });

    /* СДЕЛКА (клиент опционален) */
    bindForm('form-deal', function (fd) {
      const title = String(fd.title || '').trim();
      if (!title) { toast('Укажите название сделки', { danger: true }); return; }
      const data = {
        title: title, clientId: fd.clientId || null, service: String(fd.service || '').trim(),
        amount: num(fd.amount), stage: fd.stage || 'warmup', startDate: fd.startDate || today(),
        planDays: num(fd.planDays) || null, note: String(fd.note || '').trim()
      };
      const isNew = !fd.id;
      if (isNew) {
        createItem('deals', Object.assign({ stageChangedAt: Date.now(), completedAt: null, archived: false, paid: false }, data));
      } else {
        const old = deal(fd.id);
        const patch = Object.assign({}, data);
        if (old && old.stage !== data.stage) patch.stageChangedAt = Date.now();
        updateItem('deals', fd.id, patch);
      }
      closeModal('#modal-deal');
      renderAll();
      if (isNew) navigate('kanban');
      toast(isNew ? 'Сделка на доске' : 'Сделка обновлена');
    });

    /* ЗАДАЧА */
    bindForm('form-task', function (fd) {
      const title = String(fd.title || '').trim();
      if (!title || !fd.date) { toast('Укажите название и дату задачи', { danger: true }); return; }
      const done = !!fd.done;
      const data = {
        title: title, description: String(fd.description || '').trim(), date: fd.date, time: fd.time || '',
        complexity: fd.complexity || 'medium', priority: fd.priority || 'medium', clientId: fd.clientId || null, done: done
      };
      const isNew = !fd.id;
      if (isNew) createItem('tasks', Object.assign({ doneAt: done ? Date.now() : null }, data));
      else {
        const old = AppState.tasks.find((t) => t.id === fd.id);
        updateItem('tasks', fd.id, Object.assign({ doneAt: done ? ((old && old.doneAt) || Date.now()) : null }, data));
      }
      closeModal('#modal-task');
      renderAll();
      if (isNew) navigate('tasks');
      toast(isNew ? 'Задача создана — KPI обновлён' : 'Задача обновлена');
    });

    /* ВОРОНКА (только push) */
    bindForm('form-funnel', function (fd) {
      const name = String(fd.name || '').trim();
      if (!name) { toast('Укажите название воронки', { danger: true }); return; }
      if (!fd.id && AppState.funnels.length >= MAX_FUNNELS) { toast('Лимит: максимум ' + MAX_FUNNELS + ' воронки', { danger: true }); return; }
      const data = { name: name, icon: fd.icon || 'i-pen', color: fd.color || 'blue', description: String(fd.description || '').trim() };
      const isNew = !fd.id;
      if (isNew) {
        const f = { id: uid('funnel'), createdAt: Date.now(), name: data.name, icon: data.icon, color: data.color, description: data.description };
        AppState.funnels.push(f);                 // старые воронки не затираются
        AppState.currentFunnelId = f.id;
        saveData();
      } else updateItem('funnels', fd.id, data);
      fillClientSelects();
      closeModal('#modal-funnel');
      renderAll();
      if (isNew) navigate('funnels');
      toast(isNew ? 'Воронка «' + data.name + '» создана и активна' : 'Воронка обновлена');
    });

    /* РАССЫЛКА (без лимитов) */
    bindForm('form-outreach', function (fd) {
      const business = String(fd.business || '').trim();
      if (!business) { toast('Укажите название бизнеса', { danger: true }); return; }
      const data = {};
      OUT_FIELDS.forEach((p) => { data[p[0]] = String(fd[p[0]] == null ? '' : fd[p[0]]).trim(); });
      data.channel = fd.channel || 'telegram';
      data.price = num(fd.price);
      const isNew = !fd.id;
      if (isNew) createItem('outreach', data); else updateItem('outreach', fd.id, data);
      closeModal('#modal-outreach');
      renderAll();
      if (isNew) navigate('outreach');
      toast(isNew ? 'Запись добавлена в рассылки' : 'Запись обновлена');
    });

    /* НАСТРОЙКИ СЧЕТОВ */
    bindForm('form-account', function () {
      const target = $('#acc-target').value;
      if (target === 'savings') AppState.accounts.savingsGoal = Math.max(0, num($('#acc-goal').value));
      else AppState.accounts.personalLimit = Math.max(0, num($('#acc-limit').value));
      saveData();
      closeModal('#modal-account');
      renderAll();
      toast('Настройки счёта сохранены');
    });
  }

  /* ═══ 27. НАСТРОЙКИ: экспорт / импорт / сброс ═══ */
  function initSettings() {
    const exp = $('#btn-export');
    if (exp) exp.addEventListener('click', function () {
      download('fr-crm-backup.json', JSON.stringify(AppState, null, 2), 'application/json');
      toast('Резервная копия сохранена');
    });
    const imp = $('#file-import');
    if (imp) imp.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.funnels)) throw new Error('bad structure');
          replaceState(parsed);
          saveData(); fillClientSelects(); closeModals(); applyTheme(AppState.ui.theme, true); navigate('home');
          toast('Данные импортированы');
        } catch (err) { toast('Файл повреждён или не является базой fr. CRM', { danger: true }); }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    const wipe = $('#btn-wipe');
    if (wipe) wipe.addEventListener('click', function () {
      confirmDialog('Стереть все данные?', 'Все воронки, клиенты, сделки, операции и рассылки будут удалены.', function () {
        replaceState(defaults());
        saveData(); fillClientSelects(); closeModals(); closeDrawers(); applyTheme(AppState.ui.theme, true); navigate('home');
        toast('Данные стёрты. Начнём с чистого листа');
      });
    });
    const theme = $('#theme-toggle');
    if (theme) theme.addEventListener('change', function () { applyTheme(theme.checked ? 'dark' : 'light', false); });
  }

  /* ═══ 28. КЛИКИ (единая делегация) ═══ */
  function initClicks() {
    document.addEventListener('click', function (e) {
      const t = e.target;

      const closer = t.closest('[data-close]');
      if (closer) { closeLayer(closer.closest('.modal, .drawer, .sheet')); return; }

      const menu = $('#funnel-menu');
      if (menu && !menu.hidden && !t.closest('#funnel-menu') && !t.closest('[data-action="funnel-menu"]')) hideMenu();

      const nav = t.closest('[data-nav]');
      if (nav) {
        if (nav.dataset.nav === 'finance') AppState.ui.fin.anchor = today();
        navigate(nav.dataset.nav); return;
      }

      const act = t.closest('[data-action]');
      if (act) {
        const a = act.dataset.action;
        if (a === 'funnel-menu') toggleFunnelMenu(act);
        else if (a === 'open-search') openModal('modal-search');
        else if (a === 'open-modal') openModal(act.dataset.modal, { account: act.dataset.account });
        else if (a === 'open-quick') openLayer('#sheet-quick');
        else if (a === 'open-more') openLayer('#sheet-more');
        else if (a === 'start') { const created = ensureFunnel(); fillClientSelects(); navigate('home'); toast(created ? 'Добро пожаловать в fr. CRM' : 'С возвращением'); }
        else if (a === 'edit-account') openModal('modal-account', { account: act.dataset.account });
        else if (a === 'account-op') openModal('modal-operation', { account: act.dataset.account, type: act.dataset.type });
        else if (a === 'goto-finance') { AppState.ui.fin.account = act.dataset.account || 'business'; AppState.ui.fin.anchor = today(); navigate('finance'); }
        else if (a === 'add-deal') openModal('modal-deal', { stage: act.dataset.stage });
        return;
      }

      /* воронки */
      let el;
      if ((el = t.closest('[data-funnel-switch]'))) { switchFunnel(el.dataset.funnelSwitch); return; }
      if ((el = t.closest('[data-funnel-activate]'))) { switchFunnel(el.dataset.funnelActivate); return; }
      if ((el = t.closest('[data-funnel-open]'))) { AppState.currentFunnelId = el.dataset.funnelOpen; saveData(); fillClientSelects(); navigate('kanban'); return; }
      if ((el = t.closest('[data-funnel-edit]'))) { openModal('modal-funnel', { funnel: AppState.funnels.find((f) => f.id === el.dataset.funnelEdit) }); return; }
      if ((el = t.closest('[data-funnel-del]'))) { removeFunnel(el.dataset.funnelDel); return; }

      /* финансы */
      if ((el = t.closest('[data-fin-account]'))) { AppState.ui.fin.account = el.dataset.finAccount; saveData(); renderFinance(); return; }
      if ((el = t.closest('[data-fin-period]'))) { AppState.ui.fin.period = el.dataset.finPeriod; saveData(); renderFinance(); return; }
      if ((el = t.closest('[data-fin-type]'))) { AppState.ui.fin.type = el.dataset.finType; saveData(); renderFinance(); return; }
      if ((el = t.closest('[data-op-edit]'))) { openModal('modal-operation', { op: AppState.operations.find((o) => o.id === el.dataset.opEdit) }); return; }
      if ((el = t.closest('[data-op-del]'))) {
        const o = AppState.operations.find((x) => x.id === el.dataset.opDel); if (!o) return;
        confirmDialog('Удалить операцию?', o.sender + ' → ' + o.recipient + ' · ' + money(o.amount), function () { deleteItem('operations', o.id, 'Операция удалена'); });
        return;
      }

      /* задачи */
      if ((el = t.closest('[data-tasks-view]'))) { AppState.ui.tasks.view = el.dataset.tasksView; saveData(); renderTasks(); return; }
      if ((el = t.closest('[data-task-cx]'))) { AppState.ui.tasks.complexity = el.dataset.taskCx; saveData(); renderTasks(); return; }
      if ((el = t.closest('[data-task-status]'))) { AppState.ui.tasks.status = el.dataset.taskStatus; saveData(); renderTasks(); return; }
      if (t.closest('#cal-prev')) { stepCursor(-1); return; }
      if (t.closest('#cal-next')) { stepCursor(1); return; }
      if (t.closest('#cal-today')) { AppState.ui.tasks.cursor = today(); saveData(); renderTasks(); return; }
      if ((el = t.closest('[data-cal-date]'))) { AppState.ui.tasks.cursor = el.dataset.calDate; saveData(); renderTasks(); return; }
      if ((el = t.closest('[data-task-toggle]'))) {
        const task = AppState.tasks.find((x) => x.id === el.dataset.taskToggle); if (!task) return;
        updateItem('tasks', task.id, { done: !task.done, doneAt: !task.done ? Date.now() : null });
        renderAll(); toast(!task.done ? 'Задача выполнена — KPI обновлён' : 'Задача возвращена в работу');
        return;
      }
      if ((el = t.closest('[data-task-edit]'))) { openModal('modal-task', { task: AppState.tasks.find((x) => x.id === el.dataset.taskEdit) }); return; }
      if ((el = t.closest('[data-task-del]'))) {
        const task = AppState.tasks.find((x) => x.id === el.dataset.taskDel); if (!task) return;
        confirmDialog('Удалить задачу?', '«' + task.title + '»', function () { deleteItem('tasks', task.id, 'Задача удалена'); });
        return;
      }

      /* клиенты */
      if ((el = t.closest('[data-client-status]'))) { AppState.ui.clients.status = el.dataset.clientStatus; saveData(); renderClients(); return; }
      if ((el = t.closest('[data-client-open]'))) { if (el.dataset.clientOpen) openClient(el.dataset.clientOpen); return; }
      if ((el = t.closest('[data-client-edit]'))) { openModal('modal-client', { client: client(el.dataset.clientEdit) }); return; }
      if ((el = t.closest('[data-client-del]'))) { askRemoveClient(el.dataset.clientDel); return; }
      if ((el = t.closest('tr[data-client-id]')) && !t.closest('a, button')) { openClient(el.dataset.clientId); return; }

      /* канбан */
      if (t.closest('#btn-completed')) { AppState.ui.kanban.archive = !AppState.ui.kanban.archive; saveData(); renderKanban(); return; }
      if (t.closest('#btn-completed-back')) { AppState.ui.kanban.archive = false; saveData(); renderKanban(); return; }
      if ((el = t.closest('[data-deal-prev]'))) { const d = deal(el.dataset.dealPrev); if (d) { const p = STAGES[STAGES.indexOf(d.stage) - 1]; if (p) moveDeal(d.id, p); } return; }
      if ((el = t.closest('[data-deal-next]'))) { const d = deal(el.dataset.dealNext); if (d) { const n = STAGES[STAGES.indexOf(d.stage) + 1]; if (n) moveDeal(d.id, n); } return; }
      if ((el = t.closest('[data-deal-restore]'))) {
        updateItem('deals', el.dataset.dealRestore, { archived: false, completedAt: null, stageChangedAt: Date.now(), paid: dealPaid(el.dataset.dealRestore) > 0 });
        renderAll(); toast('Сделка возвращена на доску'); return;
      }
      if ((el = t.closest('[data-deal-del]'))) {
        const d = deal(el.dataset.dealDel); if (!d) return;
        confirmDialog('Удалить сделку?', '«' + d.title + '» · ' + money(d.amount), function () { deleteItem('deals', d.id, 'Сделка удалена'); });
        return;
      }
      if ((el = t.closest('.deal-card')) && !t.closest('button')) { openDeal(el.dataset.dealId); return; }

      /* drawer клиента */
      if (t.closest('#client-add-deal')) { openModal('modal-deal', { clientId: UI.clientId }); return; }
      if (t.closest('#client-add-task')) { openModal('modal-task', { clientId: UI.clientId }); return; }
      if (t.closest('#client-add-pay')) { const c = client(UI.clientId); if (c) openModal('modal-operation', { type: 'income', account: 'business', clientId: c.id, sender: c.name }); return; }
      if (t.closest('#client-edit-btn')) { openModal('modal-client', { client: client(UI.clientId) }); return; }
      if (t.closest('#client-delete-btn')) { const id = UI.clientId; closeLayer($('#drawer-client')); askRemoveClient(id); return; }
      if (t.closest('#client-notes-save')) {
        const c = client(UI.clientId);
        if (c) { updateItem('clients', c.id, { notes: $('#client-notes').value.trim() }); renderAll(); toast('Заметка сохранена'); }
        return;
      }
      if ((el = t.closest('[data-client-deal]'))) { openDeal(el.dataset.clientDeal); return; }

      /* drawer сделки */
      if ((el = t.closest('#deal-client-link'))) { if (el.dataset.clientId) openClient(el.dataset.clientId); return; }
      if ((el = t.closest('[data-deal-stage]'))) { moveDeal(UI.dealId, el.dataset.dealStage); return; }
      if (t.closest('#deal-pay-btn')) {
        const d = deal(UI.dealId); if (!d) return;
        const rest = Math.max(0, num(d.amount) - dealPaid(d.id)) || num(d.amount);
        openModal('modal-operation', { type: 'income', account: 'business', clientId: d.clientId, sender: d.clientId ? clientLabel(d.clientId) : 'Заказчик', amount: rest, note: d.title, dealId: d.id });
        return;
      }
      if (t.closest('#deal-complete-btn')) { completeDeal(UI.dealId); return; }
      if (t.closest('#deal-edit-btn')) { openModal('modal-deal', { deal: deal(UI.dealId) }); return; }
      if (t.closest('#deal-delete-btn')) {
        const d = deal(UI.dealId); if (!d) return;
        confirmDialog('Удалить сделку?', '«' + d.title + '»', function () { closeLayer($('#drawer-deal')); deleteItem('deals', d.id, 'Сделка удалена'); });
        return;
      }

      /* рассылки */
      if ((el = t.closest('[data-out-edit]'))) { openModal('modal-outreach', { row: AppState.outreach.find((o) => o.id === el.dataset.outEdit) }); return; }
      if ((el = t.closest('[data-out-del]'))) {
        const o = AppState.outreach.find((x) => x.id === el.dataset.outDel); if (!o) return;
        confirmDialog('Удалить запись?', '«' + o.business + '»', function () { deleteItem('outreach', o.id, 'Запись удалена'); });
        return;
      }
      if ((el = t.closest('tr[data-outreach-id]')) && !t.closest('a, button')) { openModal('modal-outreach', { row: AppState.outreach.find((o) => o.id === el.dataset.outreachId) }); return; }
      if (t.closest('#btn-outreach-csv')) { exportCSV(); return; }

      /* аналитика */
      if (t.closest('#btn-report-refresh')) { renderAnalytics(); toast('Отчёт пересобран'); return; }
      if (t.closest('#btn-report-copy')) { copyText(UI.report); return; }
      if (t.closest('#btn-report-download')) { download('fr-crm-report.txt', UI.report, 'text/plain;charset=utf-8'); toast('Отчёт .txt сохранён'); return; }

      /* уведомления */
      if (t.closest('#btn-notifs')) { renderNotifications(); openLayer('#drawer-notifs'); return; }
      if (t.closest('#btn-notifs-read')) {
        notifications().forEach((n) => { if (AppState.ui.notifsRead.indexOf(n.id) < 0) AppState.ui.notifsRead.push(n.id); });
        saveData(); renderChrome(); renderNotifications(); toast('Все уведомления прочитаны'); return;
      }

      /* confirm */
      if (t.closest('#confirm-ok')) { const cb = UI.confirm; UI.confirm = null; closeModal('#modal-confirm'); if (cb) cb(); return; }

      /* результаты поиска */
      if ((el = t.closest('[data-sr-kind]'))) { pickSearch(el.dataset.srKind, el.dataset.srId); return; }

      /* клик вне домашнего поиска — скрыть выдачу */
      if (!t.closest('.home-search')) { const hb = $('#home-search-results'); if (hb) hb.hidden = true; }
    });
  }
  function stepCursor(dir) {
    const T = AppState.ui.tasks, c = parseISO(T.cursor);
    T.cursor = T.view === 'month' ? iso(new Date(c.getFullYear(), c.getMonth() + dir, 1)) : iso(shift(c, T.view === 'week' ? dir * 7 : dir));
    saveData(); renderTasks();
  }
  function askRemoveClient(id) {
    const c = client(id); if (!c) return;
    confirmDialog('Удалить клиента «' + c.name + '»?', 'Сделки, задачи и платежи останутся, но потеряют привязку.', function () {
      deleteItem('clients', id, 'Клиент удалён', function () {
        ['deals', 'tasks', 'operations'].forEach((k) => AppState[k].forEach((x) => { if (x.clientId === id) x.clientId = null; }));
      });
      fillClientSelects();
    });
  }
  function copyText(text) {
    const fallback = function () {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Отчёт скопирован'); } catch (e) { toast('Не удалось скопировать', { danger: true }); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast('Отчёт скопирован')).catch(fallback);
    else fallback();
  }

  /* ═══ 29. INPUT / CHANGE / KEYBOARD ═══ */
  function initInputs() {
    const soft = debounce(function (fn) { fn(); }, 150);
    document.addEventListener('input', function (e) {
      const id = e.target.id, v = e.target.value;
      if (id === 'home-search-input') { searchInto(v, $('#home-search-results'), false); return; }
      if (id === 'global-search-input') { searchInto(v, $('#global-search-results'), true); return; }
      if (id === 'fin-search') { AppState.ui.fin.query = v; soft(function () { saveData(); renderFinance(); }); return; }
      if (id === 'tasks-search') { AppState.ui.tasks.query = v; soft(function () { saveData(); renderTasks(); }); return; }
      if (id === 'clients-search') { AppState.ui.clients.query = v; soft(function () { saveData(); renderClients(); }); return; }
      if (id === 'kanban-search') { AppState.ui.kanban.query = v; soft(function () { saveData(); renderKanban(); }); return; }
      if (id === 'outreach-search') { AppState.ui.outreach.query = v; soft(function () { saveData(); renderOutreach(); }); return; }
    });
    document.addEventListener('change', function (e) {
      const id = e.target.id;
      if (id === 'tasks-priority') { AppState.ui.tasks.priority = e.target.value; saveData(); renderTasks(); return; }
      if (id === 'ana-period') { AppState.ui.analytics.period = e.target.value; saveData(); renderAnalytics(); return; }
      if (id === 'outreach-status-filter') { AppState.ui.outreach.status = e.target.value; saveData(); renderOutreach(); return; }
      if (id === 'acc-target') { syncAccountForm(); return; }
      if (id === 'op-client') {
        const c = client(e.target.value), sender = $('#op-sender'), form = $('#form-operation');
        if (c && sender && form && form.elements.type.value === 'income' && (!sender.value.trim() || sender.value === 'Мой бизнес')) sender.value = c.name;
      }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') { e.preventDefault(); openModal('modal-search'); return; }
      if (e.key === 'Escape') {
        const m = $('.modal.is-open'); if (m) { closeLayer(m); return; }
        const s = $('.sheet.is-open'); if (s) { closeLayer(s); return; }
        const d = $('.drawer.is-open'); if (d) { closeLayer(d); return; }
        hideMenu();
        const hb = $('#home-search-results'); if (hb) hb.hidden = true;
      }
    });
  }

  /* ═══ 30. СТАРТ ═══ */
  function init() {
    loadData();
    applyTheme(AppState.ui.theme, true);
    guard(initForms, 'forms');
    guard(initClicks, 'clicks');
    guard(initInputs, 'inputs');
    guard(initSettings, 'settings');
    guard(initDnD, 'dnd');
    guard(initCarousel, 'carousel');
    guard(initFinanceSwipe, 'swipe');
    guard(fillClientSelects, 'selects');
    const hash = String(location.hash || '').replace('#', '');
    const start = SCREENS.indexOf(hash) >= 0 ? hash : (AppState.funnels.length ? AppState.currentScreen : 'home');
    guard(function () { navigate(start); }, 'navigate');
    // живое обновление «сейчас» и бейджей
    setInterval(function () {
      guard(renderChrome, 'chrome-tick');
      if (AppState.currentScreen === 'home' && AppState.funnels.length) guard(renderHome, 'home-tick');
    }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();