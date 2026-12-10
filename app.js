/* ═══════════════════════════════════════════════════════════════════
   fr. CRM · app.js · v1.5
   КРИТИЧЕСКИЕ ИСПРАВЛЕНИЯ:
   1. populateClientSelects() — селекты #op-client / #task-client /
      #deal-client заполняются клиентами текущей воронки при КАЖДОМ
      открытии модалки, после создания/удаления клиента и смены воронки.
   2. Обработчик submit формы операции: читает поля прямо из DOM
      (включая #op-client), push в State.data.operations, saveData(state),
      closeModal(), renderFinance() + renderClients().
   3. getClientTotalPaid(clientId) — реальная сумма доходов клиента,
      используется в таблице клиентов, drawer, долге и отчёте.
   Дополнительно: слой данных больше не может «стереть» базу —
   sanitizeDB чинит битые записи вместо сброса всего хранилища.
   ═══════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  /* ─── 1. КОНСТАНТЫ ─── */
  const LS_KEY = 'fr-crm-v1';
  const THEME_KEY = 'fr-crm-theme';
  const STAGES = ['warmup', 'discussion', 'payment', 'development', 'completion'];
  const STAGE_LABELS = { warmup: 'Прогрев', discussion: 'Обсуждение', payment: 'Оплата', development: 'Разработка', completion: 'Завершение' };
  const STAGE_COLORS = { warmup: '#D97706', discussion: '#1D35F5', payment: '#0EA5E9', development: '#0891B2', completion: '#0E9F6E' };
  const CX_LABELS = { easy: 'Лёгкая', medium: 'Средняя', hard: 'Сложная' };
  const PRIO_LABELS = { low: 'Низкий', medium: 'Средний', high: 'Высокий', critical: 'Критический' };
  const CLIENT_STATUS = { lead: 'Лид', active: 'Активный', vip: 'VIP', archive: 'Архив' };
  const CAT_LABELS = { project: 'Проект', prepay: 'Предоплата', subscription: 'Подписка', ads: 'Реклама', tools: 'Инструменты', tax: 'Налоги', personal: 'Личное', other: 'Прочее' };
  const OUT_STATUS = { draft: 'Черновик', sent: 'Отправлено', replied: 'Ответил', interested: 'Интерес', rejected: 'Отказ', client: 'Клиент' };
  const INTEREST = { hot: 'Горячий', warm: 'Тёплый', cold: 'Холодный', none: '—' };
  const POTENTIAL = { high: 'Высокий', medium: 'Средний', low: 'Низкий' };
  const PROFILE = { great: 'Отличное', good: 'Хорошее', average: 'Среднее', weak: 'Слабое', empty: 'Пустое' };
  const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const FUNNEL_COLORS = { blue: '#1D35F5', navy: '#12308F', sky: '#0EA5E9', cyan: '#0891B2', steel: '#4A6FA5', teal: '#0E7490' };
  const SCREENS = ['home', 'finance', 'tasks', 'analytics', 'funnels', 'kanban', 'clients', 'outreach'];
  const EMOJI_TO_ICON = { '🎨': 'i-pen', '💻': 'i-code', '📣': 'i-megaphone', '📸': 'i-camera', '✍️': 'i-edit', '🚀': 'i-rocket', '🧠': 'i-sparkle', '💼': 'i-briefcase' };
  const LEGACY_COLORS = { violet: 'sky', emerald: 'teal', amber: 'steel', rose: 'navy' };
  const MAX_FUNNELS = 3;

  /* ─── 2. УТИЛИТЫ ─── */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => {
    try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const icon = (id, cls = 'ic ic-s') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const safe = (fn, name) => { try { fn(); } catch (e) { console.error('fr.CRM:', name, e); } };
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const iso = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const fromISO = (s) => { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1); };
  const todayISO = () => iso(new Date());
  const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
  const mondayOf = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
  const fmtMoney = (n) => { const v = Math.round(Math.abs(num(n))); return (n < 0 ? '−' : '') + new Intl.NumberFormat('ru-RU').format(v).replace(/\u00A0/g, ' ') + ' ₽'; };
  const fmtShort = (n) => { const a = Math.abs(n); if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'М'; if (a >= 1e3) return Math.round(n / 1e3) + 'к'; return String(Math.round(n)); };
  const fmtDate = (s) => { if (!s) return '—'; const d = fromISO(s); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  const fmtDateFull = (s) => { if (!s) return '—'; const d = fromISO(s); return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`; };
  const fmtMonthYear = (ts) => { const d = new Date(ts || Date.now()); return `${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`; };
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const minToTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const val = (id) => (document.getElementById(id)?.value ?? '').toString().trim();

  /* ─── 3. DATA LAYER · санитайзер вместо сброса базы ─── */
  function emptyDB() {
    return { version: 1, funnels: [], clients: [], deals: [], tasks: [], operations: [], outreach: [],
      accounts: { savingsGoal: 300000, personalLimit: 60000 }, notifsRead: [], ui: { currentFunnelId: null } };
  }
  const objArray = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : []);

  /** Чинит любую структуру, НИКОГДА не бросает и не стирает данные */
  function sanitizeDB(raw) {
    const db = emptyDB();
    if (!raw || typeof raw !== 'object') return db;

    db.funnels = objArray(raw.funnels).map(f => {
      const c = LEGACY_COLORS[f.color] || f.color;
      return { id: String(f.id || uid()), name: String(f.name || 'Воронка'),
        icon: f.icon || EMOJI_TO_ICON[f.emoji] || 'i-layers',
        color: FUNNEL_COLORS[c] ? c : 'blue',
        description: String(f.description || ''), createdAt: num(f.createdAt) || Date.now() };
    });

    const uiId = raw.ui && raw.ui.currentFunnelId ? String(raw.ui.currentFunnelId) : null;
    const fallback = (uiId && db.funnels.some(f => f.id === uiId)) ? uiId : (db.funnels[0]?.id || null);
    const fid = (x) => (x.funnelId ? String(x.funnelId) : fallback);
    const cid = (x) => (x.clientId ? String(x.clientId) : null);

    db.clients = objArray(raw.clients).map(c => ({ ...c, id: String(c.id || uid()), funnelId: fid(c),
      name: String(c.name || 'Без имени'), status: CLIENT_STATUS[c.status] ? c.status : 'active',
      createdAt: num(c.createdAt) || Date.now() }));

    db.deals = objArray(raw.deals).map(d => ({ ...d, id: String(d.id || uid()), funnelId: fid(d), clientId: cid(d),
      title: String(d.title || 'Сделка'), amount: num(d.amount), stage: STAGES.includes(d.stage) ? d.stage : 'warmup',
      startDate: d.startDate || todayISO(), createdAt: num(d.createdAt) || Date.now(),
      stageChangedAt: num(d.stageChangedAt) || num(d.createdAt) || Date.now(),
      archived: !!d.archived, paid: !!d.paid }));

    db.tasks = objArray(raw.tasks).map(t => ({ ...t, id: String(t.id || uid()), funnelId: fid(t), clientId: cid(t),
      title: String(t.title || 'Задача'), date: t.date || todayISO(),
      complexity: CX_LABELS[t.complexity] ? t.complexity : 'medium',
      priority: PRIO_LABELS[t.priority] ? t.priority : 'medium',
      done: !!t.done, createdAt: num(t.createdAt) || Date.now() }));

    /* операции: сохраняем clientId и funnelId — от них зависит «Оплачено» */
    db.operations = objArray(raw.operations).map(o => ({ ...o, id: String(o.id || uid()), funnelId: fid(o), clientId: cid(o),
      type: o.type === 'expense' ? 'expense' : 'income',
      account: ['business', 'personal', 'savings'].includes(o.account) ? o.account : 'business',
      amount: num(o.amount), sender: String(o.sender || '—'), recipient: String(o.recipient || '—'),
      date: o.date || todayISO(), category: CAT_LABELS[o.category] ? o.category : 'other',
      note: String(o.note || ''), createdAt: num(o.createdAt) || Date.now() }));

    db.outreach = objArray(raw.outreach).map(o => ({ ...o, id: String(o.id || uid()), funnelId: fid(o),
      business: String(o.business || 'Без названия'), status: OUT_STATUS[o.status] ? o.status : 'draft',
      price: num(o.price), createdAt: num(o.createdAt) || Date.now() }));

    db.accounts = { savingsGoal: num(raw.accounts?.savingsGoal) || 300000, personalLimit: num(raw.accounts?.personalLimit) || 60000 };
    db.notifsRead = Array.isArray(raw.notifsRead) ? raw.notifsRead.map(String) : [];
    db.ui = { currentFunnelId: fallback };
    return db;
  }
  const normalizeDB = sanitizeDB;

  function getData(key = LS_KEY) {
    let raw = null;
    try {
      const s = localStorage.getItem(key);
      if (s) raw = JSON.parse(s);
    } catch (e) {
      console.warn('fr.CRM: JSON повреждён, создаю резервную копию', e);
      try { localStorage.setItem(key + '-backup', localStorage.getItem(key) || ''); } catch (_) {}
      return emptyDB();
    }
    return sanitizeDB(raw);
  }
  /** saveData(state) или saveData(key, state) */
  function saveData(a = LS_KEY, b) {
    const key = typeof a === 'string' ? a : LS_KEY;
    const data = (a && typeof a === 'object') ? a : (b || State.data);
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch (e) { showToast('Хранилище переполнено — данные не сохранены', { danger: true }); }
  }
  /** read → mutate → save (для сущностей, кроме операций — там явный push) */
  function commit(mutator) {
    const data = getData();
    const out = mutator(data);
    if (!data.funnels.some(f => f.id === State.currentFunnelId)) State.currentFunnelId = data.funnels[0]?.id || null;
    data.ui.currentFunnelId = State.currentFunnelId;
    saveData(data);
    State.data = data;
    return out;
  }

  /* ─── 4. STATE ─── */
  const State = {
    currentScreen: 'home', currentFunnelId: null, data: null,
    fin: { account: 'business', period: 'month', type: 'all', search: '', anchor: todayISO() },
    tasks: { view: 'week', cursor: startOfDay(new Date()), complexity: 'all', priority: 'all', status: 'active', search: '' },
    clients: { status: 'all', search: '' },
    kanban: { search: '', showCompleted: false },
    outreach: { search: '', status: 'all' },
    analytics: { period: 'month' },
    drawer: { clientId: null, dealId: null },
    confirmCb: null, pendingDealId: null, reportPlain: ''
  };
  window.frCRM = { State, getData, saveData, commit, populateClientSelects: () => populateClientSelects(), getClientTotalPaid: (id) => getClientTotalPaid(id) };

  const inFunnel = (x) => x.funnelId === State.currentFunnelId;
  const fClients = () => State.data.clients.filter(inFunnel);
  const fDeals = () => State.data.deals.filter(inFunnel);
  const fTasks = () => State.data.tasks.filter(inFunnel);
  const fOps = () => State.data.operations.filter(inFunnel);
  const fOutreach = () => State.data.outreach.filter(inFunnel);
  const currentFunnel = () => State.data.funnels.find(f => f.id === State.currentFunnelId) || null;
  const clientById = (id) => State.data.clients.find(c => c.id === String(id)) || null;
  const dealById = (id) => State.data.deals.find(d => d.id === String(id)) || null;
  const clientName = (id) => clientById(id)?.name || 'Без клиента';

  /* ═══ ПРОБЛЕМА 3: реальная сумма оплат клиента ═══ */
  function getClientTotalPaid(clientId) {
    if (!clientId) return 0;
    const id = String(clientId);
    let total = 0;
    for (const op of State.data.operations) {
      if (op.type === 'income' && String(op.clientId ?? '') === id && op.funnelId === State.currentFunnelId) total += num(op.amount);
    }
    return total;
  }
  const getClientPaid = getClientTotalPaid;
  function getClientPayments(clientId) {
    if (!clientId) return [];
    const id = String(clientId);
    return State.data.operations
      .filter(o => String(o.clientId ?? '') === id && o.funnelId === State.currentFunnelId)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  }
  const clientDebt = (id) => Math.max(0, fDeals().filter(d => String(d.clientId ?? '') === String(id)).reduce((s, d) => s + num(d.amount), 0) - getClientTotalPaid(id));
  const dealPaid = (id) => State.data.operations.filter(o => o.dealId === String(id) && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);

  function ensureFunnel() {
    if (State.data.funnels.length) return false;
    const id = uid();
    State.currentFunnelId = id;
    commit(d => { d.funnels.push({ id, name: 'Основная', icon: 'i-pen', color: 'blue', description: 'Первая воронка fr. CRM', createdAt: Date.now() }); });
    return true;
  }

  /* ═══ ПРОБЛЕМА 1: заполнение всех селектов клиентов ═══ */
  function buildClientOptions(sel, want, emptyLabel) {
    if (!sel) return;
    const clients = State.data.clients
      .filter(c => c.funnelId === State.currentFunnelId)
      .slice()
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru'));
    let html = `<option value="">${emptyLabel}</option>`;
    clients.forEach(c => { html += `<option value="${esc(c.id)}">${esc(c.name)}${c.status === 'archive' ? ' · архив' : ''}</option>`; });
    const target = want ? String(want) : '';
    if (target && !clients.some(c => c.id === target)) {
      const known = clientById(target);
      html += `<option value="${esc(target)}">${esc(known ? known.name + ' · другая воронка' : 'Клиент ' + target.slice(0, 6))}</option>`;
    }
    sel.innerHTML = html;
    sel.value = target && [...sel.options].some(o => o.value === target) ? target : '';
  }
  /** Вызывается при каждом открытии модалки и после любых изменений клиентов */
  function populateClientSelects(selected = {}) {
    const op = $('#op-client'), task = $('#task-client'), deal = $('#deal-client');
    buildClientOptions(op, selected['op-client'] ?? op?.value ?? '', '— без клиента —');
    buildClientOptions(task, selected['task-client'] ?? task?.value ?? '', '— без клиента —');
    buildClientOptions(deal, selected['deal-client'] ?? deal?.value ?? '', '— без клиента (опционально) —');
  }
  function fillClientSelect(sel, selected = '', emptyLabel = '— без клиента —') { buildClientOptions(sel, selected, emptyLabel); }

  /* ─── 5. ТЕМА ─── */
  function applyTheme(theme, silent = true) {
    const dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0B1220' : '#F3F6FC');
    const t = $('#theme-toggle'); if (t) t.checked = dark;
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) {}
    if (!silent) showToast(dark ? 'Тёмная тема включена' : 'Светлая тема включена');
  }
  function initTheme() {
    let s = 'light'; try { s = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) {}
    applyTheme(s, true);
    $('#theme-toggle')?.addEventListener('change', e => applyTheme(e.target.checked ? 'dark' : 'light', false));
  }

  /* ─── 6. ТОСТЫ / UNDO / CONFIRM ─── */
  function showToast(message, opts = {}) {
    const wrap = $('#toasts'), tpl = $('#tpl-toast'); if (!wrap || !tpl) return;
    const node = tpl.content.cloneNode(true).firstElementChild;
    node.querySelector('.toast-msg').textContent = message;
    if (opts.danger) { node.classList.add('toast--danger'); node.querySelector('.toast-ic use').setAttribute('href', '#i-alert'); }
    const u = node.querySelector('.toast-undo');
    if (opts.undo) { u.hidden = false; u.addEventListener('click', () => { opts.undo(); dismiss(); }); }
    wrap.appendChild(node);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    const timer = setTimeout(dismiss, opts.undo ? 6500 : 3800);
    function dismiss() { clearTimeout(timer); node.classList.add('toast--out'); setTimeout(() => node.remove(), 320); }
  }
  function removeWithUndo(label, mutate) {
    const snapshot = JSON.stringify(State.data);
    commit(mutate); populateClientSelects(); refresh();
    showToast(label, { undo: () => { State.data = sanitizeDB(JSON.parse(snapshot)); saveData(State.data); populateClientSelects(); refresh(); showToast('Восстановлено'); } });
  }
  function askConfirm(title, text, cb) {
    $('#confirm-title').textContent = title; $('#confirm-text').textContent = text;
    State.confirmCb = cb; openOverlay('#modal-confirm');
  }

  /* ─── 7. ОВЕРЛЕИ ─── */
  const syncScrollLock = () => document.body.classList.toggle('no-scroll', !!$('.modal.is-open, .drawer.is-open, .sheet.is-open'));
  function openOverlay(sel) {
    const el = typeof sel === 'string' ? $(sel) : sel; if (!el) return;
    el.classList.add('is-open'); el.setAttribute('aria-hidden', 'false'); syncScrollLock();
    const f = el.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), select, textarea');
    if (f) setTimeout(() => f.focus({ preventScroll: true }), 340);
  }
  function closeOverlay(el) { if (!el) return; el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true'); syncScrollLock(); }
  /** closeModal('modal-operation') | closeModal(element) | closeModal() */
  function closeModal(target) {
    const el = typeof target === 'string' ? document.getElementById(target) : (target || $('.modal.is-open'));
    closeOverlay(el);
  }
  const closeAllModals = () => $$('.modal.is-open').forEach(closeOverlay);
  const closeSheets = () => $$('.sheet.is-open').forEach(closeOverlay);
  const closeDrawers = () => { $$('.drawer.is-open').forEach(closeOverlay); State.drawer = { clientId: null, dealId: null }; };
  const hidePopover = () => { const p = $('#funnel-menu'); if (p) p.hidden = true; };

  function openModal(id, ctx = {}) {
    closeSheets(); hidePopover();
    if (!$('#' + id)) return;

    if (id === 'modal-operation') {
      const f = $('#form-operation'); f.reset();
      $('#op-title-h').textContent = ctx.op ? 'Редактировать операцию' : 'Новая операция';
      /* селект заполняется ДО установки значения */
      populateClientSelects({ 'op-client': ctx.op?.clientId || ctx.clientId || '' });
      $('#op-date').value = ctx.op?.date || todayISO();
      $('#op-account').value = ctx.op?.account || ctx.account || 'business';
      f.elements.type.value = ctx.op?.type || ctx.type || 'income';
      if (ctx.op) {
        f.elements.id.value = ctx.op.id; f.elements.amount.value = ctx.op.amount;
        f.elements.sender.value = ctx.op.sender; f.elements.recipient.value = ctx.op.recipient;
        f.elements.category.value = ctx.op.category; f.elements.note.value = ctx.op.note || '';
      } else {
        f.elements.recipient.value = ctx.type === 'expense' ? '' : 'Мой бизнес';
        f.elements.sender.value = ctx.type === 'expense' ? 'Мой бизнес' : (ctx.sender || '');
        if (ctx.amount) f.elements.amount.value = ctx.amount;
        if (ctx.note) f.elements.note.value = ctx.note;
      }
      State.pendingDealId = ctx.dealId || null;
    }

    if (id === 'modal-task') {
      const f = $('#form-task'); f.reset();
      $('#task-title-h').textContent = ctx.task ? 'Редактировать задачу' : 'Новая задача';
      populateClientSelects({ 'task-client': ctx.task?.clientId || ctx.clientId || '' });
      $('#task-date').value = ctx.task?.date || ctx.date || todayISO();
      if (ctx.task) {
        f.elements.id.value = ctx.task.id; f.elements.title.value = ctx.task.title;
        f.elements.description.value = ctx.task.description || ''; f.elements.time.value = ctx.task.time || '';
        f.elements.complexity.value = ctx.task.complexity; f.elements.priority.value = ctx.task.priority;
        f.elements.done.checked = !!ctx.task.done;
      }
    }

    if (id === 'modal-client') {
      const f = $('#form-client'); f.reset();
      $('#cl-title-h').textContent = ctx.client ? 'Редактировать клиента' : 'Новый клиент';
      if (ctx.client) {
        const c = ctx.client;
        f.elements.id.value = c.id; f.elements.name.value = c.name; f.elements.phone.value = c.phone || '';
        f.elements.email.value = c.email || ''; f.elements.telegram.value = c.telegram || '';
        f.elements.city.value = c.city || ''; f.elements.niche.value = c.niche || '';
        f.elements.status.value = c.status; f.elements.source.value = c.source || 'other'; f.elements.notes.value = c.notes || '';
      }
    }

    if (id === 'modal-deal') {
      const f = $('#form-deal'); f.reset();
      $('#deal-title-h').textContent = ctx.deal ? 'Редактировать сделку' : 'Новая сделка';
      populateClientSelects({ 'deal-client': ctx.deal?.clientId || ctx.clientId || '' });
      $('#deal-stage').value = ctx.deal?.stage || ctx.stage || 'warmup';
      $('#deal-start').value = ctx.deal?.startDate || todayISO();
      if (ctx.deal) {
        const d = ctx.deal;
        f.elements.id.value = d.id; f.elements.title.value = d.title; f.elements.service.value = d.service || '';
        f.elements.amount.value = d.amount; f.elements.planDays.value = d.planDays || ''; f.elements.note.value = d.note || '';
      }
    }

    if (id === 'modal-funnel') {
      if (!ctx.funnel && State.data.funnels.length >= MAX_FUNNELS) { showToast(`Лимит: максимум ${MAX_FUNNELS} воронки`, { danger: true }); return; }
      const f = $('#form-funnel'); f.reset();
      $('#fn-title-h').textContent = ctx.funnel ? 'Редактировать воронку' : 'Новая воронка';
      if (ctx.funnel) {
        f.elements.id.value = ctx.funnel.id; f.elements.name.value = ctx.funnel.name;
        f.elements.icon.value = ctx.funnel.icon || 'i-pen'; f.elements.color.value = ctx.funnel.color || 'blue';
        f.elements.description.value = ctx.funnel.description || '';
      }
    }

    if (id === 'modal-account') { $('#acc-target').value = ctx.account || 'savings'; syncAccountForm(); }

    if (id === 'modal-outreach') {
      const f = $('#form-outreach'); f.reset();
      $('#out-title-h').textContent = ctx.row ? 'Редактировать запись' : 'Запись рассылки';
      $('#out-date').value = todayISO();
      if (ctx.row) Object.entries(ctx.row).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v ?? ''; });
    }

    if (id === 'modal-settings') {
      const d = State.data, kb = (JSON.stringify(d).length / 1024).toFixed(1);
      $('#storage-info').textContent = `${d.funnels.length} воронок · ${d.clients.length} клиентов · ${d.deals.length} сделок · ${d.operations.length} операций · ${kb} КБ`;
      const t = $('#theme-toggle'); if (t) t.checked = document.documentElement.getAttribute('data-theme') === 'dark';
    }

    if (id === 'modal-search') { $('#global-search-input').value = ''; renderSearchResults('', $('#global-search-results'), true); }

    openOverlay('#' + id);
  }
  function syncAccountForm() {
    const t = $('#acc-target').value;
    $('#account-goal-wrap').hidden = t !== 'savings';
    $('#account-limit-wrap').hidden = t !== 'personal';
    $('#acc-goal').value = State.data.accounts.savingsGoal;
    $('#acc-limit').value = State.data.accounts.personalLimit;
  }

  /* ─── 8. РОУТИНГ ─── */
  function navigate(screenId) {
    if (!SCREENS.includes(screenId)) screenId = 'home';
    if (!State.data.funnels.length && screenId !== 'home') ensureFunnel();
    State.currentScreen = screenId;
    closeDrawers();
    $$('.screen').forEach(s => { const on = s.dataset.screen === screenId; s.hidden = !on; s.classList.toggle('is-active', on); });
    $$('[data-nav]').forEach(b => b.classList.toggle('is-active', b.dataset.nav === screenId));
    $('#topbar-title').textContent = $(`.screen[data-screen="${screenId}"]`)?.dataset.title || 'fr. CRM';
    closeSheets(); hidePopover();
    renderScreen(screenId);
    history.replaceState(null, '', '#' + screenId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const renderScreen = (id) => ({ home: renderHome, finance: renderFinance, tasks: renderTasks, analytics: renderAnalytics,
    funnels: renderFunnels, kanban: renderKanban, clients: renderClients, outreach: renderOutreach }[id] || renderHome)();
  function refresh() { renderGlobal(); renderScreen(State.currentScreen); renderOutreachStats(); refreshOpenDrawers(); }

  /* ─── 9. ГЛОБАЛЬНЫЙ РЕНДЕР ─── */
  function renderGlobal() {
    const f = currentFunnel();
    $('#top-funnel-icon').innerHTML = icon(f?.icon || 'i-pen');
    $('#top-funnel-name').textContent = f?.name || '—';
    $('#side-funnel-icon').innerHTML = icon(f?.icon || 'i-pen');
    $('#side-funnel-name').textContent = f?.name || 'Нет воронки';
    setBadge('#nav-badge-tasks', fTasks().filter(t => !t.done).length);
    setBadge('#nav-badge-kanban', fDeals().filter(d => !d.archived).length);
    setBadge('#nav-badge-outreach', fOutreach().filter(o => ['replied', 'interested'].includes(o.status)).length);
    $('#bn-dot-tasks').hidden = !fTasks().some(t => !t.done && t.date <= todayISO());
    setBadge('#notif-badge', computeNotifs().filter(n => !State.data.notifsRead.includes(n.id)).length);
  }
  function setBadge(sel, n) { const el = $(sel); if (!el) return; el.hidden = !n; el.textContent = n > 99 ? '99+' : n; }

  function buildFunnelMenu() {
    const list = $('#funnel-menu-list');
    if (!State.data.funnels.length) { list.innerHTML = `<button class="fm-item" type="button" data-action="open-modal" data-modal="modal-funnel"><span class="fm-icon">${icon('i-plus')}</span>Создать воронку</button>`; return; }
    list.innerHTML = State.data.funnels.map(f => `
      <button class="fm-item ${f.id === State.currentFunnelId ? 'is-active' : ''}" type="button" data-funnel-switch="${f.id}">
        <span class="fm-icon">${icon(f.icon || 'i-layers')}</span>${esc(f.name)}${f.id === State.currentFunnelId ? icon('i-check') : ''}
      </button>`).join('');
  }
  function toggleFunnelMenu(anchor) {
    const pop = $('#funnel-menu');
    if (!pop.hidden) { hidePopover(); return; }
    buildFunnelMenu(); pop.hidden = false;
    const r = anchor.getBoundingClientRect();
    pop.style.left = clamp(r.left, 8, window.innerWidth - 272) + 'px';
    const below = r.bottom + 8;
    pop.style.top = (below + 220 > window.innerHeight ? Math.max(8, r.top - 8 - Math.min(220, pop.offsetHeight)) : below) + 'px';
  }
  function switchFunnel(id) {
    if (!State.data.funnels.some(f => f.id === id)) return;
    State.currentFunnelId = id;
    commit(d => { d.ui.currentFunnelId = id; });
    populateClientSelects();
    closeDrawers(); hidePopover(); renderGlobal(); renderScreen(State.currentScreen);
    showToast(`Воронка «${currentFunnel().name}» активна`);
  }

  /* ─── 10. УВЕДОМЛЕНИЯ ─── */
  function computeNotifs() {
    const out = [], today = todayISO();
    fTasks().filter(t => !t.done && t.date === today).forEach(t => out.push({ id: 'task-' + t.id, icon: 'i-clock', title: `Задача сегодня: ${t.title}`, sub: t.time ? `в ${t.time}` : 'без времени', time: 'сегодня', nav: 'tasks', taskDate: t.date }));
    fTasks().filter(t => !t.done && t.date < today).forEach(t => out.push({ id: 'over-' + t.id, icon: 'i-flame', title: `Просрочено: ${t.title}`, sub: fmtDate(t.date), time: `${dayDiff(fromISO(t.date), new Date())} дн`, nav: 'tasks', taskDate: t.date }));
    fClients().forEach(c => { const d = clientDebt(c.id); if (d > 0) out.push({ id: 'debt-' + c.id, icon: 'i-wallet', title: `Долг: ${c.name}`, sub: fmtMoney(d), time: 'ждёт', nav: 'clients', clientId: c.id }); });
    fDeals().filter(d => !d.archived && dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date()) > 7).forEach(d => out.push({ id: 'stuck-' + d.id, icon: 'i-kanban', title: `Сделка без движения: ${d.title}`, sub: STAGE_LABELS[d.stage], time: 'давно', nav: 'kanban', dealId: d.id }));
    fOutreach().filter(o => ['replied', 'interested'].includes(o.status)).forEach(o => out.push({ id: 'reply-' + o.id, icon: 'i-send', title: `Ответ в рассылке: ${o.business}`, sub: o.nextStep || 'нужен следующий шаг', time: fmtDate(o.replyDate || o.date), nav: 'outreach', outreachId: o.id }));
    return out.slice(0, 30);
  }
  function renderNotifs() {
    const list = $('#notif-list'), read = State.data.notifsRead, items = computeNotifs();
    list.innerHTML = '';
    if (!items.length) { list.appendChild(emptyNode('i-bell', 'Тишина и порядок', 'Просроченных задач, долгов и забытых сделок нет.')); return; }
    items.forEach(n => {
      const node = $('#tpl-notif').content.cloneNode(true).firstElementChild;
      node.classList.toggle('is-unread', !read.includes(n.id));
      node.querySelector('.notif-ic').innerHTML = icon(n.icon, 'ic');
      node.querySelector('.notif-text b').textContent = n.title;
      node.querySelector('.notif-text i').textContent = n.sub;
      node.querySelector('.notif-time').textContent = n.time;
      node.addEventListener('click', () => {
        commit(d => { if (!d.notifsRead.includes(n.id)) d.notifsRead.push(n.id); });
        renderGlobal(); closeOverlay($('#drawer-notifs'));
        if (n.taskDate) { State.tasks.cursor = fromISO(n.taskDate); State.tasks.view = 'day'; State.tasks.status = 'all'; }
        navigate(n.nav);
        if (n.clientId) openClientDrawer(n.clientId);
        if (n.dealId) openDealDrawer(n.dealId);
        if (n.outreachId) { State.outreach.search = State.data.outreach.find(o => o.id === n.outreachId)?.business || ''; renderOutreach(); }
      });
      list.appendChild(node);
    });
  }
  function emptyNode(iconId, title, text, btn) {
    const node = $('#tpl-empty').content.cloneNode(true).firstElementChild;
    if (iconId) node.querySelector('.empty-ic').innerHTML = icon(iconId, 'ic');
    node.querySelector('.empty-title').textContent = title;
    node.querySelector('.empty-text').textContent = text;
    const b = node.querySelector('.empty-btn');
    if (btn) { b.textContent = btn.label; b.addEventListener('click', btn.fn); } else b.remove();
    return node;
  }

  /* ─── 11. ПЕРИОДЫ ─── */
  function getRange(period, offset = 0, anchor = new Date()) {
    const a = anchor instanceof Date ? anchor : fromISO(anchor);
    const y = a.getFullYear(), m = a.getMonth();
    let start, end;
    if (period === 'week') { start = addDays(mondayOf(a), offset * 7); end = addDays(start, 6); }
    else if (period === 'month') { start = new Date(y, m + offset, 1); end = new Date(y, m + offset + 1, 0); }
    else if (period === 'quarter') { const q = Math.floor(m / 3) * 3; start = new Date(y, q + offset * 3, 1); end = new Date(y, q + offset * 3 + 3, 0); }
    else { start = new Date(y + offset, 0, 1); end = new Date(y + offset, 11, 31); }
    return { start: startOfDay(start), end: startOfDay(end), sISO: iso(start), eISO: iso(end) };
  }
  function getBuckets(period, anchor = new Date()) {
    const r = getRange(period, 0, anchor), n = period === 'week' ? 7 : period === 'month' ? 10 : 12;
    const size = (dayDiff(r.start, r.end) + 1) / n;
    return Array.from({ length: n }, (_, i) => {
      const s = addDays(r.start, Math.floor(i * size)), e = addDays(r.start, Math.max(Math.floor(i * size), Math.floor((i + 1) * size) - 1));
      return { sISO: iso(s), eISO: iso(e), label: period === 'year' ? MONTHS_SHORT[s.getMonth()] : `${s.getDate()}.${String(s.getMonth() + 1).padStart(2, '0')}`, income: 0, expense: 0 };
    });
  }
  const bucketize = (ops, b) => { ops.forEach(o => { const x = b.find(b => o.date >= b.sISO && o.date <= b.eISO); if (x) x[o.type === 'income' ? 'income' : 'expense'] += num(o.amount); }); return b; };
  const inRange = (d, r) => d >= r.sISO && d <= r.eISO;

  /* ─── 12. ГЛАВНАЯ ─── */
  function renderHome() {
    const has = State.data.funnels.length > 0;
    $('#onboarding').hidden = has; $('#dashboard').hidden = !has;
    if (!has) return;
    const now = new Date(), h = now.getHours(), f = currentFunnel();
    $('#dash-greeting').textContent = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
    $('#dash-date').textContent = `Сегодня · ${WEEKDAYS[(now.getDay() + 6) % 7]}, ${now.getDate()} ${MONTHS_GEN[now.getMonth()]}`;
    const activeDeals = fDeals().filter(d => !d.archived);
    const activeClients = fClients().filter(c => c.status === 'active').length;
    $('#dash-funnel-label').innerHTML = `${icon(f?.icon || 'i-pen')}<span>${esc(f?.name || '—')} · ${fClients().length} контактов · ${activeDeals.length} сделок в работе</span>`;

    const monthR = getRange('month');
    const mOps = fOps().filter(o => o.account === 'business' && inRange(o.date, monthR));
    const mProfit = mOps.reduce((s, o) => s + (o.type === 'income' ? num(o.amount) : -num(o.amount)), 0);
    $('#home-stats').innerHTML = [
      ['i-users', activeClients, 'активных клиентов'],
      ['i-kanban', activeDeals.length, 'сделок в работе'],
      ['i-tasks', fTasks().filter(t => t.date === todayISO() && !t.done).length, 'задач на сегодня'],
      ['i-wallet', fmtMoney(mProfit), 'прибыль месяца']
    ].map(([ic, v, l], i) => `<span class="stat-chip" style="animation-delay:${i * 60}ms"><span class="stat-chip-ic">${icon(ic)}</span><b>${esc(String(v))}</b><span>${l}</span></span>`).join('');

    const ops = fOps();
    const sav = ops.filter(o => o.account === 'savings').reduce((s, o) => s + (o.type === 'income' ? num(o.amount) : -num(o.amount)), 0);
    const goal = num(State.data.accounts.savingsGoal) || 1;
    $('#savings-balance').textContent = fmtMoney(sav);
    $('#savings-goal-label').textContent = `Цель: ${fmtMoney(goal)}`;
    $('#savings-progress').style.width = clamp(sav / goal * 100, 0, 100) + '%';
    $('#savings-left').textContent = goal - sav > 0 ? `Не хватает ${fmtMoney(goal - sav)}` : 'Цель достигнута';

    const spent = ops.filter(o => o.account === 'personal' && o.type === 'expense' && inRange(o.date, monthR)).reduce((s, o) => s + num(o.amount), 0);
    const limit = num(State.data.accounts.personalLimit) || 1;
    $('#personal-spent').textContent = fmtMoney(spent);
    $('#personal-limit-label').textContent = `Лимит на месяц: ${fmtMoney(limit)}`;
    $('#personal-progress').style.width = clamp(spent / limit * 100, 0, 100) + '%';
    const p = $('#personal-left');
    p.textContent = limit - spent >= 0 ? `Осталось ${fmtMoney(limit - spent)}` : `Перерасход ${fmtMoney(spent - limit)}`;
    p.classList.toggle('is-over', limit - spent < 0);

    const bIn = mOps.filter(o => o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
    const bOut = mOps.filter(o => o.type === 'expense').reduce((s, o) => s + num(o.amount), 0);
    $('#business-profit').textContent = fmtMoney(bIn - bOut);
    $('#business-income').textContent = fmtMoney(bIn);
    $('#business-expense').textContent = fmtMoney(bOut);

    const items = [];
    fTasks().filter(t => t.date === todayISO()).forEach(t => items.push({ min: t.time ? toMin(t.time) : 540, type: 'task', done: t.done, title: t.title, meta: `${t.time || 'весь день'} · ${CX_LABELS[t.complexity]}${t.clientId ? ' · ' + clientName(t.clientId) : ''}` }));
    fOps().filter(o => o.date === todayISO()).forEach(o => { const d = new Date(o.createdAt); items.push({ min: d.getHours() * 60 + d.getMinutes(), type: 'pay', title: `${o.type === 'income' ? 'Получено' : 'Потрачено'} ${fmtMoney(o.amount)}`, meta: `${o.sender} → ${o.recipient}${o.clientId ? ' · ' + clientName(o.clientId) : ''}` }); });
    fDeals().filter(d => d.startDate === todayISO() && !d.archived).forEach(d => items.push({ min: 540, type: 'deal', title: `Старт сделки: ${d.title}`, meta: `${STAGE_LABELS[d.stage]} · ${fmtMoney(d.amount)}` }));
    items.sort((a, b) => a.min - b.min);
    $('#today-count').textContent = items.length;
    const tl = $('#today-list'); tl.innerHTML = '';
    if (!items.length) tl.appendChild(emptyNode('i-sun', 'Сегодня спокойно', 'Задач и платежей на сегодня нет.', { label: '＋ Задача', fn: () => openModal('modal-task', { date: todayISO() }) }));
    else {
      const nowMin = now.getHours() * 60 + now.getMinutes(); let placed = false;
      const line = () => { const d = document.createElement('div'); d.className = 'now-line'; d.innerHTML = `<span class="now-time">${minToTime(nowMin)}</span>`; return d; };
      items.forEach((it, i) => {
        if (!placed && it.min > nowMin) { tl.appendChild(line()); placed = true; }
        const row = document.createElement('div');
        row.className = `tl-item tl-item--${it.type}${it.done ? ' is-done' : ''}`;
        row.style.animationDelay = (i * 50) + 'ms';
        row.innerHTML = `<span class="tl-time">${minToTime(it.min)}</span><span class="tl-dot"></span><div><p class="tl-title">${esc(it.title)}</p><p class="tl-meta">${esc(it.meta)}</p></div>`;
        tl.appendChild(row);
      });
      if (!placed) tl.appendChild(line());
    }
    syncCarouselDots();
  }
  function syncCarouselDots() {
    const t = $('#accounts-track'); if (!t || !t.children.length) return;
    const max = t.scrollWidth - t.clientWidth;
    const idx = max > 4 ? clamp(Math.round(t.scrollLeft / (t.children[0].getBoundingClientRect().width + 14)), 0, 2) : 0;
    $$('#accounts-dots .carousel-dot').forEach((d, i) => d.classList.toggle('is-active', i === idx));
  }
  function initAccountsCarousel() {
    const t = $('#accounts-track'); if (!t) return;
    t.addEventListener('scroll', debounce(syncCarouselDots, 50), { passive: true });
    $('#accounts-dots')?.addEventListener('click', e => {
      const dot = e.target.closest('[data-slide]'); if (!dot) return;
      const i = +dot.dataset.slide, card = t.children[i]; if (!card) return;
      t.scrollTo({ left: card.offsetLeft - t.offsetLeft - 4, behavior: 'smooth' });
      $$('#accounts-dots .carousel-dot').forEach((d, k) => d.classList.toggle('is-active', k === i));
    });
    window.addEventListener('resize', debounce(syncCarouselDots, 120));
  }

  /* ─── 13. ФИНАНСЫ ─── */
  function renderFinance() {
    const { account, period, type, search } = State.fin;
    const anchor = fromISO(State.fin.anchor || todayISO());
    $$('#fin-account-switch button').forEach(b => b.classList.toggle('is-active', b.dataset.finAccount === account));
    $$('#fin-period button').forEach(b => b.classList.toggle('is-active', b.dataset.finPeriod === period));
    $$('#fin-type-filter .chip').forEach(b => b.classList.toggle('is-active', b.dataset.finType === type));
    const r = getRange(period, 0, anchor), prev = getRange(period, -1, anchor);
    $('#fin-sub').textContent = `${account === 'business' ? 'Бизнес-счёт' : account === 'personal' ? 'Личный счёт' : 'Сбережения'} · ${fmtDate(r.sISO)} — ${fmtDateFull(r.eISO)}`;

    const ops = fOps().filter(o => o.account === account);
    const cur = ops.filter(o => inRange(o.date, r)), prv = ops.filter(o => inRange(o.date, prev));
    const sum = (a, t) => a.filter(o => o.type === t).reduce((s, o) => s + num(o.amount), 0);
    const income = sum(cur, 'income'), expense = sum(cur, 'expense'), profit = income - expense;
    const pProfit = sum(prv, 'income') - sum(prv, 'expense');
    $('#fin-profit').textContent = fmtMoney(profit);
    const delta = pProfit !== 0 ? (profit - pProfit) / Math.abs(pProfit) * 100 : (profit > 0 ? 100 : 0);
    const dEl = $('#fin-profit-delta');
    dEl.classList.toggle('is-up', delta >= 0); dEl.classList.toggle('is-down', delta < 0);
    dEl.querySelector('use').setAttribute('href', delta >= 0 ? '#i-arr-up' : '#i-arr-down');
    dEl.querySelector('b').textContent = `${delta >= 0 ? '+' : ''}${Math.round(delta)}%`;
    const buckets = bucketize(cur, getBuckets(period, anchor));
    $('#fin-income').textContent = fmtMoney(income);
    $('#fin-expense').textContent = fmtMoney(expense);
    const maxBar = Math.max(1, ...buckets.map(b => Math.max(b.income, b.expense)));
    $('#fin-income-bars').innerHTML = buckets.map((b, i) => `<i style="height:${Math.max(5, b.income / maxBar * 100)}%;animation-delay:${i * 40}ms" title="${fmtMoney(b.income)}"></i>`).join('');
    $('#fin-expense-bars').innerHTML = buckets.map((b, i) => `<i style="height:${Math.max(5, b.expense / maxBar * 100)}%;animation-delay:${i * 40}ms" title="${fmtMoney(b.expense)}"></i>`).join('');
    $('#fin-spark').innerHTML = sparkSVG(buckets.map(b => b.income - b.expense));

    const q = search.trim().toLowerCase();
    let rows = cur.filter(o => type === 'all' || o.type === type);
    if (q) rows = rows.filter(o => [o.sender, o.recipient, o.note, CAT_LABELS[o.category], clientName(o.clientId)].join(' ').toLowerCase().includes(q));
    rows.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
    $('#ops-count').textContent = rows.length;
    $('#ops-tbody').innerHTML = rows.map((o, i) => `
      <tr data-op-id="${o.id}">
        <td data-label="№" class="td-num">${String(i + 1).padStart(2, '0')}</td>
        <td data-label="Отправитель"><span class="cell-main">${esc(o.sender)}</span>${o.clientId ? `<span class="cell-sub">${esc(clientName(o.clientId))}</span>` : ''}</td>
        <td data-label="Получатель">${esc(o.recipient)}</td>
        <td data-label="Сумма"><span class="amount ${o.type === 'income' ? 'amount-in' : 'amount-out'}">${o.type === 'income' ? '+' : '−'}${fmtMoney(o.amount)}</span></td>
        <td data-label="Дата" class="td-num">${fmtDate(o.date)}</td>
        <td data-label="Примечание"><span class="notes-cell" style="display:inline-block;max-width:180px">${esc(o.note || '—')}</span><span class="cat-chip">${CAT_LABELS[o.category] || 'Прочее'}</span></td>
        <td class="td-actions"><div class="row-actions">
          <button class="icon-btn icon-btn--sm" type="button" data-op-edit="${o.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-op-del="${o.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
        </div></td>
      </tr>`).join('');
    $('#ops-table').hidden = !rows.length;
    const ew = $('#ops-empty'); ew.innerHTML = '';
    if (!rows.length) ew.appendChild(emptyNode('i-wallet', 'Операций в этом периоде нет', 'Добавьте доход или расход — он сразу появится в таблице и на графиках.', { label: '＋ Добавить операцию', fn: () => openModal('modal-operation', { account }) }));
  }
  function focusOperationInFinance(op) {
    State.fin.account = op.account || 'business';
    State.fin.type = 'all';
    State.fin.search = '';
    const inp = $('#fin-search'); if (inp) inp.value = '';
    State.fin.anchor = op.date || todayISO();
  }
  function sparkSVG(v) {
    const W = 100, H = 40, max = Math.max(1, ...v.map(Math.abs));
    const pts = v.map((x, i) => [i / Math.max(1, v.length - 1) * W, H - 6 - (x / max) * (H - 14)]);
    const line = pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="spg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--blue-600)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue-600)" stop-opacity="0"/></linearGradient></defs>
      <polygon points="0,${H} ${line} ${W},${H}" fill="url(#spg)"/><polyline points="${line}" fill="none" stroke="var(--blue-600)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function initFinanceSwipe() {
    const s = $('#screen-finance'); if (!s) return; let x0 = 0, y0 = 0;
    s.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    s.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 64 || Math.abs(dy) > 70 || e.target.closest('input, select, textarea, .table-wrap--hscroll')) return;
      const next = dx > 0 ? 'personal' : 'business';
      if (next !== State.fin.account) { State.fin.account = next; renderFinance(); }
    }, { passive: true });
  }

  /* ─── 14. ЗАДАЧИ ─── */
  function renderTasks() {
    const T = State.tasks, c = T.cursor;
    $$('#tasks-view button').forEach(b => b.classList.toggle('is-active', b.dataset.tasksView === T.view));
    $$('#tasks-complexity .chip').forEach(b => b.classList.toggle('is-active', b.dataset.taskCx === T.complexity));
    $$('#tasks-status button').forEach(b => b.classList.toggle('is-active', b.dataset.taskStatus === T.status));
    $('#tasks-priority').value = T.priority;
    $('#tasks-month-label').textContent = `${MONTHS[c.getMonth()]} ${c.getFullYear()}`;
    const all = fTasks(), active = all.filter(t => !t.done).length;
    $('#tasks-sub').textContent = `${active} активных · ${all.length - active} выполнено`;
    const byDay = {}; all.forEach(t => byDay[t.date] = (byDay[t.date] || 0) + 1);
    const dots = n => '<span class="dp-dots">' + '<i></i>'.repeat(Math.min(3, n || 0)) + '</span>';
    const cal = $('#tasks-calendar');
    if (T.view === 'month') {
      const start = mondayOf(new Date(c.getFullYear(), c.getMonth(), 1));
      let html = '<div class="month-grid">' + WEEKDAYS.map(w => `<span class="mg-head">${w}</span>`).join('');
      for (let i = 0; i < 42; i++) {
        const d = addDays(start, i), di = iso(d);
        html += `<button type="button" class="mg-cell${d.getMonth() !== c.getMonth() ? ' is-other' : ''}${di === todayISO() ? ' is-today' : ''}${di === iso(c) ? ' is-active' : ''}" data-cal-date="${di}">${d.getDate()}<span class="mg-dots">${'<i></i>'.repeat(Math.min(3, byDay[di] || 0))}</span></button>`;
      }
      cal.innerHTML = html + '</div>';
    } else if (T.view === 'week') {
      const start = mondayOf(c);
      cal.innerHTML = '<div class="week-strip">' + Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i), di = iso(d);
        return `<button type="button" class="day-pill${di === iso(c) ? ' is-active' : ''}${di === todayISO() ? ' is-today' : ''}" data-cal-date="${di}"><span class="dp-week">${WEEKDAYS[i]}</span><span class="dp-num">${d.getDate()}</span>${dots(byDay[di])}</button>`;
      }).join('') + '</div>';
    } else cal.innerHTML = `<p class="day-head">${WEEKDAYS[(c.getDay() + 6) % 7].toUpperCase()}, ${c.getDate()} ${MONTHS_GEN[c.getMonth()]} · ${byDay[iso(c)] || 0} задач</p>`;

    let list = all.slice();
    if (T.view === 'day') list = list.filter(t => t.date === iso(c));
    else if (T.view === 'week') { const s = iso(mondayOf(c)), e = iso(addDays(mondayOf(c), 6)); list = list.filter(t => t.date >= s && t.date <= e); }
    else list = list.filter(t => t.date.startsWith(`${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}`));
    if (T.status === 'active') list = list.filter(t => !t.done);
    if (T.status === 'done') list = list.filter(t => t.done);
    if (T.complexity !== 'all') list = list.filter(t => t.complexity === T.complexity);
    if (T.priority !== 'all') list = list.filter(t => t.priority === T.priority);
    const q = T.search.trim().toLowerCase();
    if (q) list = list.filter(t => (t.title + ' ' + (t.description || '')).toLowerCase().includes(q));
    list.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99:99').localeCompare(b.time || '99:99'));
    const wrap = $('#tasks-list'); wrap.innerHTML = '';
    if (!list.length) wrap.appendChild(emptyNode('i-tasks', 'Задач не найдено', 'Создайте задачу — она сразу попадёт в KPI аналитики.', { label: '＋ Новая задача', fn: () => openModal('modal-task', { date: iso(c) }) }));
    else wrap.innerHTML = list.map((t, i) => `
      <article class="task-card prio-${t.priority}${t.done ? ' is-done' : ''}" style="animation-delay:${Math.min(i, 8) * 45}ms">
        <button class="task-check" type="button" data-task-toggle="${t.id}" title="${t.done ? 'Вернуть в работу' : 'Выполнить'}">${icon('i-check', 'ic')}</button>
        <div><p class="task-title">${esc(t.title)}</p>
          <div class="task-meta"><span>${icon('i-calendar', 'ic ic-xs')} ${fmtDate(t.date)}${t.time ? ' · ' + t.time : ''}</span>
            <span class="cx-chip cx-chip--${t.complexity}">${CX_LABELS[t.complexity]}</span>
            ${['high', 'critical'].includes(t.priority) ? `<span class="task-flag">${icon('i-flag', 'ic ic-xs')}${PRIO_LABELS[t.priority]}</span>` : ''}
            ${t.clientId ? `<button class="task-client" type="button" data-client-open="${t.clientId}">${esc(clientName(t.clientId))}</button>` : ''}
          </div></div>
        <div class="task-actions">
          <button class="icon-btn icon-btn--sm" type="button" data-task-edit="${t.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-task-del="${t.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
        </div>
      </article>`).join('');
    renderAllEvents();
  }
  function renderAllEvents() {
    const wrap = $('#all-events-list'), from = iso(addDays(new Date(), -7)), to = iso(addDays(new Date(), 21)), map = {};
    const push = (d, i) => { if (d >= from && d <= to) (map[d] = map[d] || []).push(i); };
    fTasks().forEach(t => push(t.date, { type: 'task', icon: t.done ? 'i-check' : 'i-tasks', title: t.title, sub: `${CX_LABELS[t.complexity]} · ${PRIO_LABELS[t.priority]} приоритет`, time: t.time || '' }));
    fDeals().filter(d => !d.archived).forEach(d => push(d.startDate, { type: 'deal', icon: 'i-kanban', title: d.title, sub: `${STAGE_LABELS[d.stage]} · ${fmtMoney(d.amount)}`, time: '' }));
    fOps().forEach(o => push(o.date, { type: 'pay', icon: o.type === 'income' ? 'i-arr-up' : 'i-arr-down', title: `${o.sender} → ${o.recipient}`, sub: `${o.type === 'income' ? '+' : '−'}${fmtMoney(o.amount)}${o.clientId ? ' · ' + clientName(o.clientId) : ''}`, time: '' }));
    const dates = Object.keys(map).sort();
    if (!dates.length) { wrap.innerHTML = ''; wrap.appendChild(emptyNode('i-calendar', 'Событий в ближайшие 3 недели нет', 'Задачи, сделки и платежи собираются здесь автоматически.')); return; }
    wrap.innerHTML = dates.slice(0, 14).map(d => {
      const label = d === todayISO() ? `Сегодня · ${fmtDate(d)}` : d === iso(addDays(new Date(), 1)) ? `Завтра · ${fmtDate(d)}` : fmtDateFull(d);
      return `<div class="ev-group"><p class="ev-date">${label}</p>` + map[d].slice(0, 8).map(i => `
        <div class="ev-item"><span class="ev-ic ev-ic--${i.type}">${icon(i.icon)}</span><span class="ev-text"><b>${esc(i.title)}</b><i>${esc(i.sub)}</i></span><span class="ev-time">${i.time || ''}</span></div>`).join('') + '</div>';
    }).join('');
  }

  /* ─── 15. АНАЛИТИКА ─── */
  function renderAnalytics() {
    const period = State.analytics.period; $('#ana-period').value = period;
    const r = getRange(period);
    const completed = fDeals().filter(d => d.archived && d.completedAt);
    const avg = completed.length ? completed.reduce((s, d) => s + Math.max(1, dayDiff(new Date(d.createdAt), new Date(d.completedAt))), 0) / completed.length : 0;
    $('#ana-avg-days').textContent = completed.length ? (Math.round(avg * 10) / 10).toString().replace('.', ',') : '—';
    $('#ana-avg-sub').textContent = completed.length ? `по ${completed.length} завершённым · ${fmtMoney(completed.reduce((s, d) => s + num(d.amount), 0))}` : 'завершите первую сделку на канбане';
    $('#ana-sales-chart').innerHTML = salesChartSVG(bucketize(fOps().filter(o => o.account === 'business' && inRange(o.date, r)), getBuckets(period)));
    const tasks = fTasks().filter(t => inRange(t.date, r)), done = tasks.filter(t => t.done).length;
    const pct = tasks.length ? Math.round(done / tasks.length * 100) : 0;
    $('#kpi-ring').setAttribute('stroke-dasharray', `${pct} 100`);
    $('#kpi-percent').textContent = pct + '%'; $('#kpi-done').textContent = done; $('#kpi-total').textContent = tasks.length;
    $('#kpi-sub').textContent = tasks.length ? `осталось ${tasks.length - done}` : 'задач в периоде нет';
    const active = fDeals().filter(d => !d.archived);
    const maxS = Math.max(1, ...STAGES.map(s => active.filter(d => d.stage === s).length));
    $('#ana-funnel-bars').innerHTML = STAGES.map(s => {
      const ds = active.filter(d => d.stage === s);
      return `<div class="stage-bar-row"><span class="sb-label">${STAGE_LABELS[s]}</span><span class="sb-track"><span class="sb-fill" style="--sb:${STAGE_COLORS[s]};width:${ds.length / maxS * 100}%"></span></span><span class="sb-val">${ds.length} · ${fmtShort(ds.reduce((a, d) => a + num(d.amount), 0))} ₽</span></div>`;
    }).join('');
    buildReport(period, r, { completed, avg, tasks, done, pct, active });
  }
  function salesChartSVG(b) {
    const W = 640, H = 190, P = { l: 40, r: 8, t: 12, b: 26 }, iw = W - P.l - P.r, ih = H - P.t - P.b;
    const pr = b.map(x => x.income - x.expense), max = Math.max(1, ...b.map(x => Math.max(x.income, x.expense)), ...pr.map(Math.abs));
    const step = iw / b.length, y = v => P.t + ih - (v / max) * ih;
    let grid = '';
    for (let i = 0; i <= 4; i++) { const v = max * i / 4, yy = y(v); grid += `<line x1="${P.l}" y1="${yy}" x2="${W - P.r}" y2="${yy}" stroke="var(--line)" stroke-width="1" ${i ? 'stroke-dasharray="3 4"' : ''}/><text x="${P.l - 6}" y="${yy + 3}" text-anchor="end">${fmtShort(v)}</text>`; }
    const bars = b.map((x, i) => { const bx = P.l + i * step + step * .18, bw = step * .26;
      return `<rect x="${bx.toFixed(1)}" y="${y(x.income).toFixed(1)}" width="${bw.toFixed(1)}" height="${(P.t + ih - y(x.income)).toFixed(1)}" rx="3" fill="#0E9F6E" opacity=".85"><title>Выручка: ${fmtMoney(x.income)}</title></rect><rect x="${(bx + bw + 2).toFixed(1)}" y="${y(x.expense).toFixed(1)}" width="${bw.toFixed(1)}" height="${(P.t + ih - y(x.expense)).toFixed(1)}" rx="3" fill="#E11D48" opacity=".8"><title>Расходы: ${fmtMoney(x.expense)}</title></rect>`; }).join('');
    const pts = pr.map((v, i) => [P.l + i * step + step / 2, y(Math.max(0, v))]);
    return `<svg viewBox="0 0 ${W} ${H}">${grid}${bars}<polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--blue-600)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="var(--blue-600)"/>`).join('')}${b.map((x, i) => (b.length > 8 && i % 2) ? '' : `<text x="${(P.l + i * step + step / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${x.label}</text>`).join('')}</svg>`;
  }
  function buildReport(period, r, m) {
    const ops = fOps().filter(o => o.account === 'business' && inRange(o.date, r));
    const income = ops.filter(o => o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
    const expense = ops.filter(o => o.type === 'expense').reduce((s, o) => s + num(o.amount), 0);
    const prev = getRange(period, -1), pOps = fOps().filter(o => o.account === 'business' && inRange(o.date, prev));
    const pP = pOps.filter(o => o.type === 'income').reduce((s, o) => s + num(o.amount), 0) - pOps.filter(o => o.type === 'expense').reduce((s, o) => s + num(o.amount), 0);
    const profit = income - expense, delta = pP !== 0 ? Math.round((profit - pP) / Math.abs(pP) * 100) : 0;
    const out = fOutreach(), sent = out.filter(o => o.status !== 'draft').length;
    const replied = out.filter(o => ['replied', 'interested', 'client'].includes(o.status)).length;
    const interest = out.filter(o => ['interested', 'client'].includes(o.status)).length;
    const top = fClients().map(c => ({ c, p: getClientTotalPaid(c.id) })).sort((a, b) => b.p - a.p)[0];
    const pn = { week: 'неделю', month: 'месяц', quarter: 'квартал', year: 'год' }[period], f = currentFunnel();
    const doneSum = m.completed.reduce((s, d) => s + num(d.amount), 0);
    const lines = [
      [`Воронка «${f?.name}» · отчёт за ${pn} (${fmtDate(r.sISO)} — ${fmtDate(r.eISO)}).`, `<b>Воронка «${esc(f?.name)}»</b> · отчёт за ${pn} (${fmtDate(r.sISO)} — ${fmtDate(r.eISO)}).`],
      [`Выручка ${fmtMoney(income)}, расходы ${fmtMoney(expense)}, прибыль ${fmtMoney(profit)} (${delta >= 0 ? '+' : ''}${delta}% к прошлому периоду).`, `Выручка <b>${fmtMoney(income)}</b>, расходы <b>${fmtMoney(expense)}</b>, прибыль <b>${fmtMoney(profit)}</b> (${delta >= 0 ? '+' : ''}${delta}%).`],
      [`В работе ${m.active.length} сделок на ${fmtMoney(m.active.reduce((s, d) => s + num(d.amount), 0))}. Завершено ${m.completed.length} на ${fmtMoney(doneSum)}.`, `В работе <b>${m.active.length}</b> сделок. Завершено <b>${m.completed.length}</b> на <b>${fmtMoney(doneSum)}</b>.`],
      [`KPI задач: ${m.done} из ${m.tasks.length} (${m.pct}%). Активных клиентов: ${fClients().filter(c => c.status === 'active').length}.`, `KPI задач: <b>${m.done} из ${m.tasks.length}</b> (${m.pct}%). Активных клиентов: <b>${fClients().filter(c => c.status === 'active').length}</b>.`],
      [`Рассылки: всего ${out.length}, отправлено ${sent}, ответов ${replied}, есть интерес ${interest}.`, `Рассылки: всего <b>${out.length}</b>, отправлено <b>${sent}</b>, ответов <b>${replied}</b>, есть интерес <b>${interest}</b>.`],
      [top && top.p > 0 ? `Ключевой клиент: ${top.c.name} — оплачено ${fmtMoney(top.p)}.` : 'Ключевой клиент пока не определён — проведите первый платёж.', top && top.p > 0 ? `Ключевой клиент: <b>${esc(top.c.name)}</b> — оплачено <b>${fmtMoney(top.p)}</b>.` : 'Ключевой клиент пока не определён — проведите первый платёж.']
    ];
    $('#report-text').innerHTML = lines.map(l => `<p>${l[1]}</p>`).join('');
    State.reportPlain = lines.map(l => l[0]).join('\n');
  }

  /* ─── 16. МУЛЬТИВОРОНКИ ─── */
  function renderFunnels() {
    const cards = State.data.funnels.map((f, i) => {
      const cl = State.data.clients.filter(c => c.funnelId === f.id).length;
      const dl = State.data.deals.filter(d => d.funnelId === f.id && !d.archived).length;
      const rev = State.data.operations.filter(o => o.funnelId === f.id && o.account === 'business' && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
      const act = f.id === State.currentFunnelId;
      return `<article class="funnel-card${act ? ' is-active' : ''}" style="--fc:${FUNNEL_COLORS[f.color] || '#1D35F5'};animation-delay:${i * 70}ms">
        <div class="fc-head"><span class="fc-icon">${icon(f.icon || 'i-layers', 'ic')}</span><h3>${esc(f.name)}</h3>${act ? '<span class="fc-badge">Активна</span>' : ''}</div>
        <p class="fc-desc">${esc(f.description || 'Без описания')}</p>
        <div class="fc-stats"><div><b>${cl}</b><span>клиентов</span></div><div><b>${dl}</b><span>сделок</span></div><div><b>${fmtShort(rev)} ₽</b><span>выручка</span></div></div>
        <div class="fc-actions">${act ? '' : `<button class="btn btn-primary btn-sm" type="button" data-funnel-activate="${f.id}">Сделать активной</button>`}
          <button class="btn btn-soft btn-sm" type="button" data-funnel-open="${f.id}">${icon('i-kanban')}Канбан</button>
          <button class="icon-btn icon-btn--sm" type="button" data-funnel-edit="${f.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-funnel-del="${f.id}" title="Удалить">${icon('i-trash', 'ic')}</button></div>
      </article>`;
    });
    if (State.data.funnels.length < MAX_FUNNELS) cards.push(`<button class="funnel-create-card" type="button" data-action="open-modal" data-modal="modal-funnel"><span>${icon('i-plus', 'ic')}Создать воронку<br><small style="font-weight:600;color:var(--muted)">осталось ${MAX_FUNNELS - State.data.funnels.length} из ${MAX_FUNNELS}</small></span></button>`);
    $('#funnels-grid').innerHTML = cards.join('');
    $('#funnel-limit').hidden = State.data.funnels.length < MAX_FUNNELS;
    $('#btn-new-funnel').disabled = State.data.funnels.length >= MAX_FUNNELS;
  }
  function deleteFunnel(id) {
    const f = State.data.funnels.find(x => x.id === id); if (!f) return;
    askConfirm(`Удалить воронку «${f.name}»?`, 'Вместе с ней удалятся все её клиенты, сделки, задачи, операции и рассылки.', () => {
      removeWithUndo(`Воронка «${f.name}» удалена`, d => {
        d.funnels = d.funnels.filter(x => x.id !== id);
        ['clients', 'deals', 'tasks', 'operations', 'outreach'].forEach(k => d[k] = d[k].filter(x => x.funnelId !== id));
        if (State.currentFunnelId === id) State.currentFunnelId = d.funnels[0]?.id || null;
      });
      if (!State.data.funnels.length) navigate('home');
    });
  }

  /* ─── 17. КАНБАН ─── */
  function renderKanban() {
    const f = currentFunnel(), all = fDeals();
    const active = all.filter(d => !d.archived);
    const archived = all.filter(d => d.archived).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    $('#kanban-title').textContent = f ? `${f.name} · Воронка` : 'Воронка продаж';
    $('#kanban-sub').textContent = `${active.length} в работе · pipeline ${fmtMoney(active.reduce((s, d) => s + num(d.amount), 0))}`;
    $('#completed-count').textContent = archived.length;
    const cs = $('#completed-sum'); if (cs) cs.textContent = fmtMoney(archived.reduce((s, d) => s + num(d.amount), 0));
    $('#kanban-board').hidden = State.kanban.showCompleted;
    $('#kanban-completed').hidden = !State.kanban.showCompleted;

    const q = State.kanban.search.trim().toLowerCase();
    const match = d => !q || (d.title + ' ' + clientName(d.clientId) + ' ' + (d.service || '')).toLowerCase().includes(q);
    STAGES.forEach(stage => {
      const col = $(`.kanban-col[data-stage="${stage}"]`); if (!col) return;
      const ds = active.filter(d => d.stage === stage && match(d));
      col.querySelector('[data-col-count]').textContent = ds.length;
      col.querySelector('[data-col-sum]').textContent = fmtShort(ds.reduce((s, d) => s + num(d.amount), 0)) + ' ₽';
      const idx = STAGES.indexOf(stage), prev = STAGES[idx - 1], next = STAGES[idx + 1];
      col.querySelector('.kanban-drop').innerHTML = ds.map((d, i) => `
        <article class="deal-card" draggable="true" data-deal-id="${d.id}" style="animation-delay:${i * 45}ms">
          <div class="dc-top">
            ${d.clientId ? `<button class="dc-client" type="button" data-client-open="${d.clientId}">${esc(clientName(d.clientId))}</button>` : '<span class="dc-client dc-client--none">Без клиента</span>'}
            ${icon('i-grip', 'ic ic-xs dc-grip')}
          </div>
          <h4 class="dc-title">${esc(d.title)}</h4>
          <div class="dc-bottom">
            <span class="dc-amount">${fmtMoney(d.amount)}</span>
            <span class="dc-days">${dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date())} дн</span>
            ${d.paid ? '<span class="dc-paid">оплачено</span>' : ''}
            <span class="dc-nav">
              ${prev ? `<button class="dc-prev" type="button" data-deal-prev="${d.id}" title="Назад: ${STAGE_LABELS[prev]}">${icon('i-chev-left', 'ic')}</button>` : ''}
              ${next ? `<button class="dc-next" type="button" data-deal-next="${d.id}" title="Вперёд: ${STAGE_LABELS[next]}">${icon('i-chev-right', 'ic')}</button>` : ''}
            </span>
          </div>
        </article>`).join('') || '<div style="padding:14px 6px;text-align:center;color:var(--muted);font-size:11.5px;font-weight:600">Перетащите сделку сюда</div>';
    });

    const cl = $('#completed-list'); cl.innerHTML = '';
    if (!archived.length) cl.appendChild(emptyNode('i-flag', 'Завершённых сделок пока нет', 'Нажмите «Завершить сделку» — сумма и доход попадут в Финансы и Аналитику.'));
    else cl.innerHTML = archived.map(d => `
      <div class="completed-item">
        <span class="ev-ic ev-ic--pay">${icon('i-check')}</span>
        <span class="ci-text"><b>${esc(d.title)}</b><i>${esc(clientName(d.clientId))} · ${fmtDate(iso(new Date(d.completedAt)))} · ${Math.max(1, dayDiff(new Date(d.createdAt), new Date(d.completedAt)))} дн</i></span>
        <span class="amount amount-in">${fmtMoney(d.amount)}</span>
        <button class="btn btn-soft btn-sm" type="button" data-deal-restore="${d.id}">${icon('i-undo')}Вернуть</button>
        <button class="icon-btn icon-btn--sm act-del" type="button" data-deal-del="${d.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
      </div>`).join('');
  }
  function moveDeal(id, stage) {
    const d = dealById(id);
    if (!d || !STAGES.includes(stage) || d.stage === stage) return;
    commit(data => { const x = data.deals.find(v => v.id === String(id)); if (x) { x.stage = stage; x.stageChangedAt = Date.now(); } });
    renderKanban(); renderGlobal();
    if (State.currentScreen === 'analytics') renderAnalytics();
    if (State.drawer.dealId === id) renderDealDrawer(id);
    showToast(`«${d.title}» → ${STAGE_LABELS[stage]}`);
  }
  function completeDeal(id) {
    let added = 0;
    commit(data => {
      const d = data.deals.find(x => x.id === String(id)); if (!d) return;
      d.archived = true; d.completedAt = Date.now(); d.stage = 'completion'; d.stageChangedAt = Date.now();
      const paid = data.operations.filter(o => o.dealId === d.id && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
      const rest = Math.max(0, num(d.amount) - paid);
      if (rest > 0) {
        added = rest;
        data.operations.push({ id: uid(), funnelId: d.funnelId, type: 'income', account: 'business', amount: rest,
          sender: data.clients.find(c => c.id === d.clientId)?.name || 'Заказчик', recipient: 'Мой бизнес',
          date: todayISO(), category: 'project', clientId: d.clientId || null, dealId: d.id,
          note: `Завершение сделки: ${d.title}`, createdAt: Date.now() });
      }
      d.paid = true;
    });
    closeOverlay($('#drawer-deal')); refresh();
    showToast(added > 0 ? `Сделка завершена · доход ${fmtMoney(added)} проведён в Финансах` : 'Сделка завершена');
  }
  function initDragAndDrop() {
    const b = $('#kanban-board'); if (!b) return;
    b.addEventListener('dragstart', e => { const c = e.target.closest('.deal-card'); if (!c) return; e.dataTransfer.setData('text/plain', c.dataset.dealId); e.dataTransfer.effectAllowed = 'move'; requestAnimationFrame(() => c.classList.add('is-dragging')); });
    b.addEventListener('dragend', e => { e.target.closest('.deal-card')?.classList.remove('is-dragging'); $$('.kanban-drop.is-over').forEach(d => d.classList.remove('is-over')); });
    b.addEventListener('dragover', e => { const d = e.target.closest('.kanban-drop'); if (!d) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; $$('.kanban-drop.is-over').forEach(x => { if (x !== d) x.classList.remove('is-over'); }); d.classList.add('is-over'); });
    b.addEventListener('dragleave', e => { const d = e.target.closest('.kanban-drop'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('is-over'); });
    b.addEventListener('drop', e => { const d = e.target.closest('.kanban-drop'); if (!d) return; e.preventDefault(); d.classList.remove('is-over'); moveDeal(e.dataTransfer.getData('text/plain'), d.dataset.drop); });
  }

  /* ─── 18. КЛИЕНТЫ ─── */
  function renderClients() {
    $$('#clients-status .chip').forEach(b => b.classList.toggle('is-active', b.dataset.clientStatus === State.clients.status));
    let rows = fClients();
    $('#clients-count').textContent = rows.length;
    if (State.clients.status !== 'all') rows = rows.filter(c => c.status === State.clients.status);
    const q = State.clients.search.trim().toLowerCase();
    if (q) rows = rows.filter(c => [c.name, c.phone, c.email, c.telegram, c.city, c.niche].join(' ').toLowerCase().includes(q));
    rows.sort((a, b) => (a.status === 'vip' ? -1 : 0) - (b.status === 'vip' ? -1 : 0) || b.createdAt - a.createdAt);
    $('#clients-tbody').innerHTML = rows.map(c => {
      const deals = fDeals().filter(d => String(d.clientId ?? '') === c.id);
      const paid = getClientTotalPaid(c.id);
      const debt = clientDebt(c.id);
      const pays = getClientPayments(c.id).filter(o => o.type === 'income').length;
      return `<tr data-client-id="${c.id}" style="cursor:pointer">
        <td data-label="Клиент"><span class="client-cell"><span class="avatar avatar-sm">${esc(initials(c.name))}</span><span><span class="cell-main">${esc(c.name)}</span><span class="cell-sub">${esc(c.niche || c.city || '—')}</span></span></span></td>
        <td data-label="Контакты"><span>${c.phone ? `<span class="contact-line">${icon('i-phone', 'ic ic-xs')}<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></span>` : ''}${c.email ? `<span class="contact-line">${icon('i-mail', 'ic ic-xs')}<a href="mailto:${esc(c.email)}">${esc(c.email)}</a></span>` : ''}${c.telegram ? `<span class="contact-line">${icon('i-send', 'ic ic-xs')}${esc(c.telegram)}</span>` : ''}${!c.phone && !c.email && !c.telegram ? '—' : ''}</span></td>
        <td data-label="Заказы"><span class="cell-main">${deals.length}</span><span class="cell-sub">${fmtMoney(deals.reduce((s, d) => s + num(d.amount), 0))}</span></td>
        <td data-label="Платежи"><span class="amount amount-in">${fmtMoney(paid)}</span><span class="cell-sub">${pays ? `${pays} ${pays === 1 ? 'платёж' : pays < 5 ? 'платежа' : 'платежей'}` : 'платежей нет'}</span>${debt > 0 ? `<span class="cell-sub txt-danger">долг ${fmtMoney(debt)}</span>` : ''}</td>
        <td data-label="Заметки"><span class="notes-cell">${esc(c.notes || '—')}</span></td>
        <td data-label="Статус"><span class="badge badge--${c.status}">${CLIENT_STATUS[c.status]}</span></td>
        <td class="td-actions"><div class="row-actions">
          <button class="icon-btn icon-btn--sm" type="button" data-client-edit="${c.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-client-del="${c.id}" title="Удалить">${icon('i-trash', 'ic')}</button></div></td>
      </tr>`;
    }).join('');
    $('#clients-table').hidden = !rows.length;
    const ew = $('#clients-empty'); ew.innerHTML = '';
    if (!rows.length) ew.appendChild(emptyNode('i-users', 'Клиентов не найдено', 'Добавьте первого клиента — карточка свяжет сделки, платежи и задачи.', { label: '＋ Новый клиент', fn: () => openModal('modal-client') }));
  }
  function openClientDrawer(id) { const c = clientById(id); if (!c) return; State.drawer.clientId = c.id; renderClientDrawer(c); openOverlay('#drawer-client'); }
  function renderClientDrawer(c) {
    $('#client-avatar').textContent = initials(c.name);
    $('#client-name').textContent = c.name;
    $('#client-since').textContent = `Клиент с ${fmtMonthYear(c.createdAt)} · ${c.niche || 'ниша не указана'}`;
    const b = $('#client-status-badge'); b.textContent = CLIENT_STATUS[c.status]; b.className = `pill badge--${c.status}`;
    const deals = fDeals().filter(d => String(d.clientId ?? '') === c.id);
    $('#client-deals-count').textContent = deals.length;
    $('#client-paid').textContent = fmtMoney(getClientTotalPaid(c.id));
    $('#client-debt').textContent = fmtMoney(clientDebt(c.id));
    const call = $('#client-call'), mail = $('#client-mail');
    if (c.phone) { call.href = 'tel:' + c.phone.replace(/[^\d+]/g, ''); call.style.opacity = 1; call.style.pointerEvents = 'auto'; } else { call.href = '#'; call.style.opacity = .35; call.style.pointerEvents = 'none'; }
    if (c.email) { mail.href = 'mailto:' + c.email; mail.style.opacity = 1; mail.style.pointerEvents = 'auto'; } else { mail.href = '#'; mail.style.opacity = .35; mail.style.pointerEvents = 'none'; }
    const lines = [];
    if (c.phone) lines.push(['i-phone', 'Телефон', `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`]);
    if (c.email) lines.push(['i-mail', 'Почта', `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`]);
    if (c.telegram) lines.push(['i-send', 'Telegram', `<a href="https://t.me/${esc(c.telegram.replace('@', ''))}" target="_blank" rel="noopener">${esc(c.telegram)}</a>`]);
    if (c.city) lines.push(['i-target', 'Город', `<b>${esc(c.city)}</b>`]);
    $('#client-contacts').innerHTML = lines.map(l => `<div class="cc-line"><span class="mini-ic mini-ic--blue">${icon(l[0])}</span><span><span class="lbl">${l[1]}</span>${l[2]}</span></div>`).join('') || '<p class="card-sub">Контакты не заполнены</p>';
    $('#client-deals').innerHTML = deals.length ? '<div class="mini-list">' + deals.map(d => `<div class="ml-item" data-client-deal="${d.id}" style="cursor:pointer"><span class="ev-ic">${icon('i-kanban')}</span><span class="ml-text"><span class="ml-title">${esc(d.title)}</span><span class="ml-sub">${STAGE_LABELS[d.stage]}${d.archived ? ' · завершена' : ''}</span></span><span class="ml-amount">${fmtMoney(d.amount)}</span></div>`).join('') + '</div>' : '<p class="card-sub">Сделок пока нет</p>';
    const pays = getClientPayments(c.id);
    $('#client-payments').innerHTML = pays.length ? '<div class="mini-list">' + pays.map(o => `<div class="ml-item ml-item--${o.type === 'income' ? 'in' : 'out'}"><span class="ev-ic ev-ic--pay">${icon(o.type === 'income' ? 'i-arr-up' : 'i-arr-down')}</span><span class="ml-text"><span class="ml-title">${esc(o.note || CAT_LABELS[o.category])}</span><span class="ml-sub">${fmtDate(o.date)} · ${CAT_LABELS[o.category]}</span></span><span class="ml-amount">${o.type === 'income' ? '+' : '−'}${fmtMoney(o.amount)}</span></div>`).join('') + '</div>' : '<p class="card-sub">Платежей пока нет</p>';
    $('#client-notes').value = c.notes || '';
  }

  /* ─── 19. DRAWER СДЕЛКИ ─── */
  function openDealDrawer(id) { const d = dealById(id); if (!d) return; State.drawer.dealId = d.id; renderDealDrawer(d.id); openOverlay('#drawer-deal'); }
  function renderDealDrawer(id) {
    const d = dealById(id); if (!d) return;
    $('#deal-title').textContent = d.title;
    const link = $('#deal-client-link');
    $('#deal-client-name').textContent = d.clientId ? clientName(d.clientId) : 'Клиент не указан';
    link.dataset.clientId = d.clientId || '';
    link.disabled = !d.clientId;
    $('#deal-amount').textContent = fmtMoney(d.amount);
    $('#deal-service').textContent = d.service || 'Услуга не указана';
    const idx = STAGES.indexOf(d.stage);
    $$('#deal-stepper button').forEach((b, i) => { b.classList.toggle('is-current', i === idx && !d.archived); b.classList.toggle('is-passed', i < idx || d.archived); });
    $('#deal-meta').innerHTML = [
      ['Создана', fmtDateFull(iso(new Date(d.createdAt)))], ['Старт работ', fmtDateFull(d.startDate)],
      ['В текущем этапе', `${dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date())} дн`],
      ['План', d.planDays ? `${d.planDays} дней` : '—'], ['Оплачено по сделке', fmtMoney(dealPaid(d.id))],
      ['Статус', d.archived ? 'Завершена' : STAGE_LABELS[d.stage]]
    ].map(l => `<div class="dm-line"><span>${l[0]}</span><b>${l[1]}</b></div>`).join('');
    const n = $('#deal-note'); n.textContent = d.note || ''; n.hidden = !d.note;
    $('#deal-complete-btn').hidden = d.archived;
    $('#deal-pay-btn').hidden = d.archived;
  }
  function refreshOpenDrawers() {
    if ($('#drawer-client')?.classList.contains('is-open') && State.drawer.clientId) { const c = clientById(State.drawer.clientId); c ? renderClientDrawer(c) : closeOverlay($('#drawer-client')); }
    if ($('#drawer-deal')?.classList.contains('is-open') && State.drawer.dealId) { const d = dealById(State.drawer.dealId); d ? renderDealDrawer(d.id) : closeOverlay($('#drawer-deal')); }
  }

  /* ─── 20. РАССЫЛКИ ─── */
  const OUT_FIELDS = [
    ['business', 'Бизнес'], ['niche', 'Ниша'], ['date', 'Дата'], ['city', 'Город'], ['link', 'Ссылка'],
    ['owner', 'Владелец'], ['profileState', 'Состояние профиля'], ['improve', 'Что улучшить'], ['potential', 'Потенциал'],
    ['offer', 'Оффер'], ['hook', 'Зацепка'], ['replyDate', 'Дата ответа'], ['status', 'Статус'], ['reaction', 'Реакция'],
    ['nextStep', 'Следующий шаг'], ['interest', 'Интерес'], ['concept', 'Концепция'], ['price', 'Стоимость'],
    ['result', 'Результат'], ['comment', 'Комментарий']
  ];
  function renderOutreachStats() {
    const wrap = $('#outreach-stats'); if (!wrap) return;
    const all = fOutreach();
    const sent = all.filter(o => o.status !== 'draft').length;
    const replied = all.filter(o => ['replied', 'interested', 'client'].includes(o.status)).length;
    const interest = all.filter(o => ['interested', 'client'].includes(o.status) || o.interest === 'hot').length;
    const clients = all.filter(o => o.status === 'client').length;
    wrap.innerHTML = [
      ['i-send', all.length, 'всего'], ['i-upload', sent, 'отправлено'], ['i-chat', replied, 'ответили'],
      ['i-flame', interest, 'есть интерес'], ['i-users', clients, 'клиенты']
    ].map(([ic, v, l], i) => `<span class="stat-chip" style="animation-delay:${i * 50}ms"><span class="stat-chip-ic">${icon(ic)}</span><b>${v}</b><span>${l}</span></span>`).join('');
  }
  function renderOutreach() {
    renderOutreachStats();
    let rows = fOutreach();
    if (State.outreach.status !== 'all') rows = rows.filter(o => o.status === State.outreach.status);
    const q = State.outreach.search.trim().toLowerCase();
    if (q) rows = rows.filter(o => OUT_FIELDS.map(f => o[f[0]]).join(' ').toLowerCase().includes(q));
    rows.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
    const cell = (o, k) => {
      const v = o[k];
      if (k === 'link') return v ? `<a class="link-a" href="${esc(v)}" target="_blank" rel="noopener">открыть${icon('i-external', 'ic ic-xs')}</a>` : '—';
      if (k === 'status') return `<span class="badge badge--${v}">${OUT_STATUS[v] || v}</span>`;
      if (k === 'interest') return INTEREST[v] || '—';
      if (k === 'potential') return POTENTIAL[v] || '—';
      if (k === 'profileState') return PROFILE[v] || '—';
      if (k === 'price') return v ? fmtMoney(v) : '—';
      if (k === 'date' || k === 'replyDate') return v ? fmtDate(v) : '—';
      return esc(v || '—');
    };
    $('#outreach-tbody').innerHTML = rows.map((o, i) => `
      <tr data-outreach-id="${o.id}" style="cursor:pointer">
        <td class="td-num">${i + 1}</td><td class="td-sticky">${esc(o.business)}</td>
        ${OUT_FIELDS.slice(1).map(f => `<td>${cell(o, f[0])}</td>`).join('')}
        <td class="td-actions"><div class="row-actions">
          <button class="icon-btn icon-btn--sm" type="button" data-outreach-edit="${o.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-outreach-del="${o.id}" title="Удалить">${icon('i-trash', 'ic')}</button></div></td>
      </tr>`).join('');
    $('#outreach-table').hidden = !rows.length;
    const ew = $('#outreach-empty'); ew.innerHTML = '';
    if (!rows.length) ew.appendChild(emptyNode('i-send', 'Записей нет', 'Добавьте бизнес в аутрич-таблицу: 20 полей от зацепки до результата.', { label: '＋ Запись', fn: () => openModal('modal-outreach') }));
  }
  function exportCSV() {
    const rows = fOutreach();
    if (!rows.length) { showToast('Нечего экспортировать', { danger: true }); return; }
    const head = OUT_FIELDS.map(f => f[1]).join(';');
    const body = rows.map(o => OUT_FIELDS.map(f => { let v = o[f[0]] ?? ''; if (f[0] === 'status') v = OUT_STATUS[v] || v; v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\n');
    downloadFile('fr-crm-outreach.csv', '\uFEFF' + head + '\n' + body, 'text/csv;charset=utf-8');
    showToast('CSV выгружен');
  }
  function downloadFile(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ─── 21. ПОИСК ─── */
  function renderSearchResults(q, wrap, isGlobal = false) {
    if (!wrap) return;
    q = q.trim().toLowerCase();
    if (!q) { if (isGlobal) { wrap.innerHTML = '<p class="sr-group-title">Начните вводить — клиенты, сделки, задачи, операции, рассылки</p>'; wrap.hidden = false; } else wrap.hidden = true; return; }
    const hit = s => String(s || '').toLowerCase().includes(q), g = [];
    const cl = fClients().filter(c => hit(c.name) || hit(c.phone) || hit(c.email) || hit(c.niche)).slice(0, 5);
    const dl = fDeals().filter(d => hit(d.title) || hit(d.service) || hit(clientName(d.clientId))).slice(0, 5);
    const tk = fTasks().filter(t => hit(t.title) || hit(t.description)).slice(0, 5);
    const op = fOps().filter(o => hit(o.sender) || hit(o.recipient) || hit(o.note) || hit(clientName(o.clientId))).slice(0, 5);
    const ot = fOutreach().filter(o => hit(o.business) || hit(o.niche) || hit(o.city) || hit(o.offer)).slice(0, 5);
    if (cl.length) g.push(['Клиенты', cl.map(c => ['i-user', c.name, `${CLIENT_STATUS[c.status]} · оплачено ${fmtMoney(getClientTotalPaid(c.id))}`, 'client', c.id])]);
    if (dl.length) g.push(['Сделки', dl.map(d => ['i-kanban', d.title, `${STAGE_LABELS[d.stage]} · ${fmtMoney(d.amount)}`, 'deal', d.id])]);
    if (tk.length) g.push(['Задачи', tk.map(t => [t.done ? 'i-check' : 'i-tasks', t.title, `${fmtDate(t.date)} · ${CX_LABELS[t.complexity]}`, 'task', t.id])]);
    if (op.length) g.push(['Операции', op.map(o => [o.type === 'income' ? 'i-arr-up' : 'i-arr-down', `${o.sender} → ${o.recipient}`, `${fmtMoney(o.amount)} · ${fmtDate(o.date)}`, 'op', o.id])]);
    if (ot.length) g.push(['Рассылки', ot.map(o => ['i-send', o.business, `${OUT_STATUS[o.status]} · ${o.city || o.niche || ''}`, 'outreach', o.id])]);
    wrap.innerHTML = g.length ? g.map(x => `<p class="sr-group-title">${x[0]}</p>` + x[1].map(i => `<button class="sr-item" type="button" data-sr-type="${i[3]}" data-sr-id="${i[4]}"><span class="sr-ic">${icon(i[0])}</span><span class="sr-text"><b>${esc(i[1])}</b><i>${esc(i[2])}</i></span></button>`).join('')).join('') : '<p class="sr-group-title">Ничего не найдено</p>';
    wrap.hidden = false;
  }
  function handleSearchPick(type, id) {
    closeAllModals(); $('#home-search-results').hidden = true; $('#home-search-input').value = '';
    if (type === 'client') { navigate('clients'); openClientDrawer(id); }
    if (type === 'deal') { navigate('kanban'); openDealDrawer(id); }
    if (type === 'task') { const t = State.data.tasks.find(x => x.id === id); if (t) { State.tasks.cursor = fromISO(t.date); State.tasks.view = 'day'; State.tasks.status = 'all'; } navigate('tasks'); }
    if (type === 'op') { const o = State.data.operations.find(x => x.id === id); if (o) focusOperationInFinance(o); navigate('finance'); }
    if (type === 'outreach') { const o = State.data.outreach.find(x => x.id === id); if (o) State.outreach.search = o.business; navigate('outreach'); }
  }

  /* ═══ 22. ФОРМЫ ═══ */
  const FORM_HANDLERS = {};
  function runForm(id, e) {
    if (e.defaultPrevented) return;
    e.preventDefault(); e.stopPropagation();
    const form = (e.target && e.target.closest && e.target.closest('form')) || document.getElementById(id);
    if (!form) return;
    const fd = Object.fromEntries(new FormData(form).entries());
    try { FORM_HANDLERS[id](fd, form); }
    catch (err) { console.error('fr.CRM submit:', id, err); showToast('Ошибка сохранения', { danger: true }); }
  }
  function bindForm(id, handler) {
    FORM_HANDLERS[id] = handler;
    const form = document.getElementById(id);
    if (form) form.addEventListener('submit', e => runForm(id, e));
    else console.warn('fr.CRM: форма не найдена', id);
  }
  function upsert(arrName, fd, base, extra = {}) {
    const isNew = !fd.id;
    const id = fd.id || uid();
    commit(data => {
      const arr = data[arrName];
      const found = isNew ? null : arr.find(x => x.id === String(id));
      if (found) Object.assign(found, base);
      else arr.push({ id, funnelId: State.currentFunnelId, createdAt: Date.now(), ...extra, ...base });
    });
    return { id, isNew };
  }

  function initForms() {
    /* КЛИЕНТЫ */
    bindForm('form-client', fd => {
      if (!fd.name?.trim()) { showToast('Укажите имя клиента', { danger: true }); return; }
      const base = { name: fd.name.trim(), phone: (fd.phone || '').trim(), email: (fd.email || '').trim(), telegram: (fd.telegram || '').trim(), city: (fd.city || '').trim(), niche: (fd.niche || '').trim(), status: fd.status || 'active', source: fd.source || 'other', notes: (fd.notes || '').trim() };
      const { isNew } = upsert('clients', fd, base);
      closeModal('modal-client');
      populateClientSelects();
      refresh();
      if (isNew) navigate('clients');
      showToast(isNew ? 'Клиент добавлен в базу' : 'Клиент обновлён');
    });

    /* СДЕЛКИ */
    bindForm('form-deal', fd => {
      if (!fd.title?.trim()) { showToast('Укажите название сделки', { danger: true }); return; }
      const clientId = (val('deal-client') || fd.clientId || '') || null;
      const base = { title: fd.title.trim(), clientId, service: (fd.service || '').trim(), amount: num(fd.amount), stage: fd.stage || 'warmup', startDate: fd.startDate || todayISO(), planDays: num(fd.planDays) || null, note: (fd.note || '').trim() };
      const isNew = !fd.id, id = fd.id || uid();
      commit(data => {
        const found = isNew ? null : data.deals.find(x => x.id === String(id));
        if (found) { const changed = found.stage !== base.stage; Object.assign(found, base); if (changed) found.stageChangedAt = Date.now(); }
        else data.deals.push({ id, funnelId: State.currentFunnelId, createdAt: Date.now(), stageChangedAt: Date.now(), completedAt: null, archived: false, paid: false, ...base });
      });
      closeModal('modal-deal'); refresh();
      if (isNew) navigate('kanban');
      showToast(isNew ? 'Сделка на доске' : 'Сделка обновлена');
    });

    /* ЗАДАЧИ */
    bindForm('form-task', fd => {
      if (!fd.title?.trim() || !fd.date) { showToast('Укажите название и дату задачи', { danger: true }); return; }
      const base = { title: fd.title.trim(), description: (fd.description || '').trim(), date: fd.date, time: fd.time || '', complexity: fd.complexity || 'medium', priority: fd.priority || 'medium', clientId: (val('task-client') || fd.clientId || '') || null, done: !!fd.done };
      const isNew = !fd.id, id = fd.id || uid();
      commit(data => {
        const f = isNew ? null : data.tasks.find(x => x.id === String(id));
        if (f) { Object.assign(f, base); f.doneAt = base.done ? (f.doneAt || Date.now()) : null; }
        else data.tasks.push({ id, funnelId: State.currentFunnelId, createdAt: Date.now(), doneAt: base.done ? Date.now() : null, ...base });
      });
      closeModal('modal-task'); refresh();
      if (isNew) navigate('tasks');
      showToast(isNew ? 'Задача создана — KPI обновлён' : 'Задача обновлена');
    });

    /* ═══ ПРОБЛЕМА 2: сохранение операции ═══ */
    bindForm('form-operation', (fd, form) => {
      const type = form.elements.type?.value || fd.type || 'income';
      const account = val('op-account') || fd.account || 'business';
      const amount = num(val('op-amount') || fd.amount);
      const sender = val('op-sender') || (fd.sender || '').trim();
      const recipient = val('op-recipient') || (fd.recipient || '').trim();
      const date = val('op-date') || fd.date || todayISO();
      const category = val('op-category') || fd.category || 'other';
      const note = val('op-note') || (fd.note || '').trim();
      /* clientId читаем напрямую из селекта #op-client */
      const clientId = (document.getElementById('op-client')?.value || fd.clientId || '').trim() || null;
      const editId = form.elements.id?.value || fd.id || '';

      if (!(amount > 0)) { showToast('Введите сумму больше нуля', { danger: true }); $('#op-amount')?.focus(); return; }
      if (!sender) { showToast('Укажите отправителя', { danger: true }); $('#op-sender')?.focus(); return; }
      if (!recipient) { showToast('Укажите получателя', { danger: true }); $('#op-recipient')?.focus(); return; }
      if (!date) { showToast('Укажите дату операции', { danger: true }); $('#op-date')?.focus(); return; }

      const payload = { type, account, amount, sender, recipient, date, category, clientId, note };
      if (State.pendingDealId) payload.dealId = State.pendingDealId;

      let saved;
      if (editId) {
        const idx = State.data.operations.findIndex(o => o.id === String(editId));
        if (idx >= 0) { Object.assign(State.data.operations[idx], payload); saved = State.data.operations[idx]; }
      }
      if (!saved) {
        saved = { id: uid(), funnelId: State.currentFunnelId, createdAt: Date.now(), ...payload };
        State.data.operations.push(saved);           // ← push, не перезапись
      }
      if (saved.dealId) {
        const d = dealById(saved.dealId);
        if (d) d.paid = State.data.operations.some(o => o.dealId === d.id && o.type === 'income');
      }
      State.data.ui.currentFunnelId = State.currentFunnelId;
      saveData(State.data);                          // ← localStorage
      State.pendingDealId = null;

      closeModal('modal-operation');                 // ← закрыть модалку
      form.reset();
      focusOperationInFinance(saved);
      renderFinance();                               // ← таблица и графики
      renderClients();                               // ← «Оплачено» у клиента
      renderHome();
      renderGlobal();
      refreshOpenDrawers();
      navigate('finance');

      const total = clientId ? getClientTotalPaid(clientId) : 0;
      showToast(editId
        ? 'Операция обновлена'
        : (type === 'income' && clientId ? `Платёж сохранён · оплачено клиентом: ${fmtMoney(total)}` : 'Операция сохранена'));
    });

    /* ВОРОНКИ */
    bindForm('form-funnel', fd => {
      if (!fd.name?.trim()) { showToast('Укажите название воронки', { danger: true }); return; }
      if (!fd.id && State.data.funnels.length >= MAX_FUNNELS) { showToast(`Лимит: максимум ${MAX_FUNNELS} воронки`, { danger: true }); return; }
      const base = { name: fd.name.trim(), icon: fd.icon || 'i-pen', color: fd.color || 'blue', description: (fd.description || '').trim() };
      const isNew = !fd.id, id = fd.id || uid();
      commit(data => {
        const f = isNew ? null : data.funnels.find(x => x.id === String(id));
        if (f) Object.assign(f, base);
        else { data.funnels.push({ id, createdAt: Date.now(), ...base }); State.currentFunnelId = id; }
      });
      closeModal('modal-funnel'); populateClientSelects(); refresh();
      if (isNew) navigate('funnels');
      showToast(isNew ? `Воронка «${base.name}» создана и активна` : 'Воронка обновлена');
    });

    /* РАССЫЛКИ */
    bindForm('form-outreach', fd => {
      if (!fd.business?.trim()) { showToast('Укажите название бизнеса', { danger: true }); return; }
      const base = {};
      OUT_FIELDS.forEach(f => base[f[0]] = (fd[f[0]] || '').toString().trim());
      base.channel = fd.channel || 'telegram';
      base.price = num(fd.price);
      const { isNew } = upsert('outreach', fd, base);
      closeModal('modal-outreach'); refresh();
      if (isNew) navigate('outreach');
      showToast(isNew ? 'Запись добавлена в рассылки' : 'Запись обновлена');
    });

    /* СЧЕТА */
    bindForm('form-account', () => {
      const t = $('#acc-target').value;
      commit(data => {
        if (t === 'savings') data.accounts.savingsGoal = Math.max(0, num($('#acc-goal').value));
        else data.accounts.personalLimit = Math.max(0, num($('#acc-limit').value));
      });
      closeModal('modal-account'); refresh(); showToast('Настройки счёта сохранены');
    });

    /* страховка: если прямой listener не сработал — делегируем на документ */
    document.addEventListener('submit', e => {
      const id = e.target?.id;
      if (id && FORM_HANDLERS[id]) runForm(id, e);
    });
  }

  /* ─── 23. НАСТРОЙКИ ─── */
  function initSettings() {
    $('#btn-export')?.addEventListener('click', () => { downloadFile('fr-crm-backup.json', JSON.stringify(State.data, null, 2), 'application/json'); showToast('Резервная копия сохранена'); });
    $('#file-import')?.addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const p = JSON.parse(r.result);
          if (!p || !Array.isArray(p.funnels)) throw new Error('bad');
          State.data = sanitizeDB(p);
          State.currentFunnelId = State.data.ui.currentFunnelId || State.data.funnels[0]?.id || null;
          saveData(State.data); closeAllModals(); populateClientSelects(); renderGlobal(); navigate('home');
          showToast('Данные импортированы');
        } catch (err) { showToast('Файл повреждён или не является базой fr. CRM', { danger: true }); }
      };
      r.readAsText(file); e.target.value = '';
    });
    $('#btn-wipe')?.addEventListener('click', () => askConfirm('Стереть все данные?', 'Все воронки, клиенты, сделки и рассылки будут удалены.', () => {
      State.data = emptyDB(); State.currentFunnelId = null; saveData(State.data);
      closeAllModals(); closeDrawers(); populateClientSelects(); renderGlobal(); navigate('home'); showToast('Данные стёрты');
    }));
  }

  /* ─── 24. КЛИКИ ─── */
  function initClicks() {
    document.addEventListener('click', e => {
      const closer = e.target.closest('[data-close]');
      if (closer) { closeOverlay(closer.closest('.modal, .drawer, .sheet')); return; }
      if (!$('#funnel-menu').hidden && !e.target.closest('#funnel-menu') && !e.target.closest('[data-action="funnel-menu"]')) hidePopover();
      const nav = e.target.closest('[data-nav]');
      if (nav) { if (nav.dataset.nav === 'finance') State.fin.anchor = todayISO(); navigate(nav.dataset.nav); return; }
      const act = e.target.closest('[data-action]');
      if (act) {
        const a = act.dataset.action;
        if (a === 'funnel-menu') toggleFunnelMenu(act);
        if (a === 'open-search') openModal('modal-search');
        if (a === 'open-modal') openModal(act.dataset.modal, { account: act.dataset.account });
        if (a === 'open-quick') openOverlay('#sheet-quick');
        if (a === 'open-more') openOverlay('#sheet-more');
        if (a === 'start') { const c = ensureFunnel(); populateClientSelects(); renderGlobal(); navigate('home'); showToast(c ? 'Добро пожаловать в fr. CRM' : 'С возвращением'); }
        if (a === 'edit-account') openModal('modal-account', { account: act.dataset.account });
        if (a === 'account-op') openModal('modal-operation', { account: act.dataset.account, type: act.dataset.type });
        if (a === 'goto-finance') { State.fin.account = act.dataset.account || 'business'; State.fin.anchor = todayISO(); navigate('finance'); }
        if (a === 'add-deal') openModal('modal-deal', { stage: act.dataset.stage });
        return;
      }
      const fs = e.target.closest('[data-funnel-switch]'); if (fs) { switchFunnel(fs.dataset.funnelSwitch); return; }
      const fa = e.target.closest('[data-funnel-activate]'); if (fa) { switchFunnel(fa.dataset.funnelActivate); renderFunnels(); return; }
      const fo = e.target.closest('[data-funnel-open]'); if (fo) { State.currentFunnelId = fo.dataset.funnelOpen; commit(d => { d.ui.currentFunnelId = State.currentFunnelId; }); populateClientSelects(); renderGlobal(); navigate('kanban'); return; }
      const fe = e.target.closest('[data-funnel-edit]'); if (fe) { openModal('modal-funnel', { funnel: State.data.funnels.find(f => f.id === fe.dataset.funnelEdit) }); return; }
      const fdl = e.target.closest('[data-funnel-del]'); if (fdl) { deleteFunnel(fdl.dataset.funnelDel); return; }

      const fac = e.target.closest('[data-fin-account]'); if (fac) { State.fin.account = fac.dataset.finAccount; renderFinance(); return; }
      const fp = e.target.closest('[data-fin-period]'); if (fp) { State.fin.period = fp.dataset.finPeriod; renderFinance(); return; }
      const ft = e.target.closest('[data-fin-type]'); if (ft) { State.fin.type = ft.dataset.finType; renderFinance(); return; }
      const oe = e.target.closest('[data-op-edit]'); if (oe) { openModal('modal-operation', { op: State.data.operations.find(o => o.id === oe.dataset.opEdit) }); return; }
      const od = e.target.closest('[data-op-del]'); if (od) { const o = State.data.operations.find(x => x.id === od.dataset.opDel); askConfirm('Удалить операцию?', `${o.sender} → ${o.recipient} · ${fmtMoney(o.amount)}`, () => removeWithUndo('Операция удалена', d => { d.operations = d.operations.filter(x => x.id !== o.id); })); return; }

      const tv = e.target.closest('[data-tasks-view]'); if (tv) { State.tasks.view = tv.dataset.tasksView; renderTasks(); return; }
      const tc = e.target.closest('[data-task-cx]'); if (tc) { State.tasks.complexity = tc.dataset.taskCx; renderTasks(); return; }
      const ts = e.target.closest('[data-task-status]'); if (ts) { State.tasks.status = ts.dataset.taskStatus; renderTasks(); return; }
      if (e.target.closest('#cal-prev')) { const T = State.tasks; T.cursor = T.view === 'month' ? new Date(T.cursor.getFullYear(), T.cursor.getMonth() - 1, 1) : addDays(T.cursor, T.view === 'week' ? -7 : -1); renderTasks(); return; }
      if (e.target.closest('#cal-next')) { const T = State.tasks; T.cursor = T.view === 'month' ? new Date(T.cursor.getFullYear(), T.cursor.getMonth() + 1, 1) : addDays(T.cursor, T.view === 'week' ? 7 : 1); renderTasks(); return; }
      if (e.target.closest('#cal-today')) { State.tasks.cursor = startOfDay(new Date()); renderTasks(); return; }
      const cd = e.target.closest('[data-cal-date]'); if (cd) { State.tasks.cursor = fromISO(cd.dataset.calDate); renderTasks(); return; }
      const tt = e.target.closest('[data-task-toggle]'); if (tt) {
        commit(d => { const t = d.tasks.find(x => x.id === tt.dataset.taskToggle); if (t) { t.done = !t.done; t.doneAt = t.done ? Date.now() : null; } });
        renderTasks(); renderGlobal(); if (State.currentScreen === 'analytics') renderAnalytics();
        showToast('Статус задачи обновлён — KPI пересчитан'); return;
      }
      const te = e.target.closest('[data-task-edit]'); if (te) { openModal('modal-task', { task: State.data.tasks.find(x => x.id === te.dataset.taskEdit) }); return; }
      const td = e.target.closest('[data-task-del]'); if (td) { const t = State.data.tasks.find(x => x.id === td.dataset.taskDel); askConfirm('Удалить задачу?', `«${t.title}»`, () => removeWithUndo('Задача удалена', d => { d.tasks = d.tasks.filter(x => x.id !== t.id); })); return; }

      const cs = e.target.closest('[data-client-status]'); if (cs) { State.clients.status = cs.dataset.clientStatus; renderClients(); return; }
      const co = e.target.closest('[data-client-open]'); if (co) { if (co.dataset.clientOpen) openClientDrawer(co.dataset.clientOpen); return; }
      const ce = e.target.closest('[data-client-edit]'); if (ce) { openModal('modal-client', { client: clientById(ce.dataset.clientEdit) }); return; }
      const cdel = e.target.closest('[data-client-del]'); if (cdel) {
        const c = clientById(cdel.dataset.clientDel); if (!c) return;
        askConfirm(`Удалить клиента «${c.name}»?`, 'Сделки и платежи останутся без привязки.', () => removeWithUndo('Клиент удалён', d => {
          d.clients = d.clients.filter(x => x.id !== c.id);
          ['deals', 'tasks', 'operations'].forEach(k => d[k].forEach(x => { if (x.clientId === c.id) x.clientId = null; }));
        })); return;
      }
      const crow = e.target.closest('tr[data-client-id]'); if (crow && !e.target.closest('a, button')) { openClientDrawer(crow.dataset.clientId); return; }

      if (e.target.closest('#btn-completed')) { State.kanban.showCompleted = !State.kanban.showCompleted; renderKanban(); return; }
      if (e.target.closest('#btn-completed-back')) { State.kanban.showCompleted = false; renderKanban(); return; }
      const dp = e.target.closest('[data-deal-prev]'); if (dp) { const d = dealById(dp.dataset.dealPrev); const p = STAGES[STAGES.indexOf(d.stage) - 1]; if (p) moveDeal(d.id, p); return; }
      const dn = e.target.closest('[data-deal-next]'); if (dn) { const d = dealById(dn.dataset.dealNext); const n = STAGES[STAGES.indexOf(d.stage) + 1]; if (n) moveDeal(d.id, n); return; }
      const dr = e.target.closest('[data-deal-restore]'); if (dr) {
        commit(d => { const x = d.deals.find(v => v.id === dr.dataset.dealRestore); if (x) { x.archived = false; x.completedAt = null; x.stageChangedAt = Date.now(); x.paid = d.operations.some(o => o.dealId === x.id && o.type === 'income'); } });
        renderKanban(); renderGlobal(); showToast('Сделка возвращена на доску'); return;
      }
      const ddel = e.target.closest('[data-deal-del]'); if (ddel) { const d = dealById(ddel.dataset.dealDel); askConfirm('Удалить сделку?', `«${d.title}» · ${fmtMoney(d.amount)}`, () => removeWithUndo('Сделка удалена', x => { x.deals = x.deals.filter(v => v.id !== d.id); })); return; }
      const dcard = e.target.closest('.deal-card'); if (dcard && !e.target.closest('button')) { openDealDrawer(dcard.dataset.dealId); return; }

      if (e.target.closest('#client-add-deal')) { openModal('modal-deal', { clientId: State.drawer.clientId }); return; }
      if (e.target.closest('#client-add-task')) { openModal('modal-task', { clientId: State.drawer.clientId }); return; }
      if (e.target.closest('#client-add-pay')) { const c = clientById(State.drawer.clientId); if (c) openModal('modal-operation', { type: 'income', account: 'business', clientId: c.id, sender: c.name }); return; }
      if (e.target.closest('#client-edit-btn')) { openModal('modal-client', { client: clientById(State.drawer.clientId) }); return; }
      if (e.target.closest('#client-delete-btn')) {
        const c = clientById(State.drawer.clientId); if (!c) return;
        askConfirm(`Удалить клиента «${c.name}»?`, 'Сделки и платежи останутся без привязки.', () => { closeOverlay($('#drawer-client')); removeWithUndo('Клиент удалён', d => { d.clients = d.clients.filter(x => x.id !== c.id); ['deals', 'tasks', 'operations'].forEach(k => d[k].forEach(x => { if (x.clientId === c.id) x.clientId = null; })); }); });
        return;
      }
      if (e.target.closest('#client-notes-save')) { const c = clientById(State.drawer.clientId); if (c) { commit(d => { const x = d.clients.find(v => v.id === c.id); if (x) x.notes = $('#client-notes').value.trim(); }); renderClients(); showToast('Заметка сохранена'); } return; }
      const cdeal = e.target.closest('[data-client-deal]'); if (cdeal) { openDealDrawer(cdeal.dataset.clientDeal); return; }

      const dlink = e.target.closest('#deal-client-link'); if (dlink) { if (dlink.dataset.clientId) openClientDrawer(dlink.dataset.clientId); return; }
      const dst = e.target.closest('[data-deal-stage]'); if (dst) { moveDeal(State.drawer.dealId, dst.dataset.dealStage); return; }
      if (e.target.closest('#deal-pay-btn')) {
        const d = dealById(State.drawer.dealId); if (!d) return;
        openModal('modal-operation', { type: 'income', account: 'business', clientId: d.clientId, sender: d.clientId ? clientName(d.clientId) : 'Заказчик', amount: Math.max(0, num(d.amount) - dealPaid(d.id)) || d.amount, note: d.title, dealId: d.id });
        return;
      }
      if (e.target.closest('#deal-complete-btn')) { completeDeal(State.drawer.dealId); return; }
      if (e.target.closest('#deal-edit-btn')) { openModal('modal-deal', { deal: dealById(State.drawer.dealId) }); return; }
      if (e.target.closest('#deal-delete-btn')) { const d = dealById(State.drawer.dealId); if (!d) return; askConfirm('Удалить сделку?', `«${d.title}»`, () => { closeOverlay($('#drawer-deal')); removeWithUndo('Сделка удалена', x => { x.deals = x.deals.filter(v => v.id !== d.id); }); }); return; }

      const ore = e.target.closest('[data-outreach-edit]'); if (ore) { openModal('modal-outreach', { row: State.data.outreach.find(o => o.id === ore.dataset.outreachEdit) }); return; }
      const ord = e.target.closest('[data-outreach-del]'); if (ord) { const o = State.data.outreach.find(x => x.id === ord.dataset.outreachDel); askConfirm('Удалить запись?', `«${o.business}»`, () => removeWithUndo('Запись удалена', d => { d.outreach = d.outreach.filter(x => x.id !== o.id); })); return; }
      const orow = e.target.closest('tr[data-outreach-id]'); if (orow && !e.target.closest('a, button')) { openModal('modal-outreach', { row: State.data.outreach.find(o => o.id === orow.dataset.outreachId) }); return; }
      if (e.target.closest('#btn-outreach-csv')) { exportCSV(); return; }

      if (e.target.closest('#btn-report-refresh')) { renderAnalytics(); showToast('Отчёт пересобран'); return; }
      if (e.target.closest('#btn-report-copy')) {
        const t = State.reportPlain;
        (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => showToast('Отчёт скопирован')).catch(() => { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); showToast('Отчёт скопирован'); });
        return;
      }
      if (e.target.closest('#btn-report-download')) { downloadFile('fr-crm-report.txt', State.reportPlain, 'text/plain;charset=utf-8'); showToast('Отчёт .txt сохранён'); return; }
      if (e.target.closest('#btn-notifs')) { renderNotifs(); openOverlay('#drawer-notifs'); return; }
      if (e.target.closest('#btn-notifs-read')) { commit(d => { computeNotifs().forEach(n => { if (!d.notifsRead.includes(n.id)) d.notifsRead.push(n.id); }); }); renderGlobal(); renderNotifs(); showToast('Все уведомления прочитаны'); return; }
      if (e.target.closest('#confirm-ok')) { const cb = State.confirmCb; State.confirmCb = null; closeModal('modal-confirm'); cb && cb(); return; }
      const sr = e.target.closest('[data-sr-type]'); if (sr) { handleSearchPick(sr.dataset.srType, sr.dataset.srId); return; }
    });
  }

  /* ─── 25. INPUT / CHANGE / KEYBOARD ─── */
  function initInputs() {
    const dr = debounce(fn => fn(), 140);
    document.addEventListener('input', e => {
      const id = e.target.id;
      if (id === 'home-search-input') renderSearchResults(e.target.value, $('#home-search-results'), false);
      if (id === 'global-search-input') renderSearchResults(e.target.value, $('#global-search-results'), true);
      if (id === 'fin-search') { State.fin.search = e.target.value; dr(renderFinance); }
      if (id === 'tasks-search') { State.tasks.search = e.target.value; dr(renderTasks); }
      if (id === 'clients-search') { State.clients.search = e.target.value; dr(renderClients); }
      if (id === 'kanban-search') { State.kanban.search = e.target.value; dr(renderKanban); }
      if (id === 'outreach-search') { State.outreach.search = e.target.value; dr(renderOutreach); }
    });
    document.addEventListener('change', e => {
      const id = e.target.id;
      if (id === 'theme-toggle') { applyTheme(e.target.checked ? 'dark' : 'light', false); return; }
      if (id === 'tasks-priority') { State.tasks.priority = e.target.value; renderTasks(); }
      if (id === 'ana-period') { State.analytics.period = e.target.value; renderAnalytics(); }
      if (id === 'outreach-status-filter') { State.outreach.status = e.target.value; renderOutreach(); }
      if (id === 'acc-target') syncAccountForm();
      if (id === 'op-client') {
        const c = clientById(e.target.value);
        const sender = $('#op-sender');
        const type = $('#form-operation')?.elements.type.value;
        if (c && sender && type === 'income' && (!sender.value.trim() || sender.value === 'Мой бизнес')) sender.value = c.name;
      }
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openModal('modal-search'); return; }
      if (e.key === 'Escape') {
        const m = $('.modal.is-open'); if (m) { closeOverlay(m); return; }
        const s = $('.sheet.is-open'); if (s) { closeOverlay(s); return; }
        const d = $('.drawer.is-open'); if (d) { closeOverlay(d); return; }
        hidePopover(); const r = $('#home-search-results'); if (r) r.hidden = true;
      }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.home-search')) { const r = $('#home-search-results'); if (r) r.hidden = true; } });
  }

  /* ─── 26. INIT ─── */
  function init() {
    State.data = getData();
    State.currentFunnelId = State.data.ui.currentFunnelId || State.data.funnels[0]?.id || null;
    if (State.currentFunnelId && !State.data.funnels.some(f => f.id === State.currentFunnelId)) State.currentFunnelId = State.data.funnels[0]?.id || null;

    safe(initTheme, 'theme');
    safe(initForms, 'forms');
    safe(initClicks, 'clicks');
    safe(initInputs, 'inputs');
    safe(initSettings, 'settings');
    safe(initDragAndDrop, 'dnd');
    safe(initFinanceSwipe, 'swipe');
    safe(initAccountsCarousel, 'carousel');
    safe(() => populateClientSelects(), 'client-selects');
    safe(renderGlobal, 'global');
    const hash = location.hash.slice(1);
    safe(() => navigate(SCREENS.includes(hash) ? hash : 'home'), 'navigate');

    setInterval(() => {
      const fresh = getData();
      State.data = fresh;
      if (!fresh.funnels.some(f => f.id === State.currentFunnelId)) State.currentFunnelId = fresh.funnels[0]?.id || null;
      renderGlobal();
      if (State.currentScreen === 'home' && fresh.funnels.length) renderHome();
    }, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();