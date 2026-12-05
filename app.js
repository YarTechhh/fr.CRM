/* ═══════════════════════════════════════════════════════════════════
   fr. CRM · app.js · v1.2
   ИСПРАВЛЕНО (Задача 1): прямые submit-обработчики на КАЖДУЮ форму
   (form-client / form-deal / form-task / form-operation / form-funnel /
   form-outreach / form-account). Каждый handler: e.preventDefault() →
   FormData → мутация State.data → saveData() → закрытие модалки →
   перерисовка экрана и глобальных бейджей.
   ИСПРАВЛЕНО: инициализация отказоустойчива — формы биндятся ПЕРВЫМИ,
   каждый subsystem обёрнут в safe(), поэтому одна ошибка не ломает остальные.
   ДОБАВЛЕНО (Задача 3): переключение Dark/Light с сохранением в localStorage.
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

  /* ─── 2. УТИЛИТЫ ─── */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const icon = (id, cls = 'ic ic-s') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const safe = (fn, name) => { try { fn(); } catch (err) { console.error('fr.CRM init error:', name, err); } };

  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const iso = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const fromISO = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const todayISO = () => iso(new Date());
  const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
  const mondayOf = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
  const fmtMoney = (n) => { const v = Math.round(Math.abs(num(n))); const s = new Intl.NumberFormat('ru-RU').format(v).replace(/\u00A0/g, ' '); return (n < 0 ? '−' : '') + s + ' ₽'; };
  const fmtShort = (n) => { const a = Math.abs(n); if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'М'; if (a >= 1e3) return Math.round(n / 1e3) + 'к'; return String(Math.round(n)); };
  const fmtDate = (s) => { if (!s) return '—'; const d = fromISO(s); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  const fmtDateFull = (s) => { if (!s) return '—'; const d = fromISO(s); return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`; };
  const fmtMonthYear = (ts) => { const d = new Date(ts); return `${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`; };
  const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const debounce = (fn, ms = 160) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const minToTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  /* ─── 3. DATA LAYER ─── */
  function emptyDB() {
    return {
      version: 1,
      funnels: [], clients: [], deals: [], tasks: [], operations: [], outreach: [],
      accounts: { savingsGoal: 300000, personalLimit: 60000 },
      notifsRead: [],
      ui: { currentFunnelId: null }
    };
  }
  function normalizeDB(db) {
    db.funnels.forEach(f => {
      if (!f.icon) f.icon = EMOJI_TO_ICON[f.emoji] || 'i-layers';
      delete f.emoji;
      if (LEGACY_COLORS[f.color]) f.color = LEGACY_COLORS[f.color];
      if (!FUNNEL_COLORS[f.color]) f.color = 'blue';
    });
    return db;
  }
  function getData(key = LS_KEY) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return emptyDB();
      const parsed = JSON.parse(raw);
      return normalizeDB(Object.assign(emptyDB(), parsed, { accounts: Object.assign(emptyDB().accounts, parsed.accounts || {}) }));
    } catch (e) { console.warn('fr.CRM: повреждённые данные, сброс', e); return emptyDB(); }
  }
  function saveData(key = LS_KEY, data = State.data) {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch (e) { showToast('Не удалось сохранить: хранилище переполнено', { danger: true }); }
  }
  const persist = () => saveData(LS_KEY, State.data);

  /* ─── 4. STATE ─── */
  const State = {
    currentScreen: 'home',
    currentFunnelId: null,
    data: null,
    fin: { account: 'business', period: 'month', type: 'all', search: '' },
    tasks: { view: 'week', cursor: startOfDay(new Date()), complexity: 'all', priority: 'all', status: 'active', search: '' },
    clients: { status: 'all', search: '' },
    kanban: { search: '', showCompleted: false },
    outreach: { search: '', status: 'all' },
    analytics: { period: 'month' },
    drawer: { clientId: null, dealId: null },
    confirmCb: null,
    pendingDealId: null,
    afterClientCreate: null,
    reportPlain: ''
  };
  window.frCRM = { State, getData, saveData };

  const inFunnel = (x) => x.funnelId === State.currentFunnelId;
  const fClients = () => State.data.clients.filter(inFunnel);
  const fDeals = () => State.data.deals.filter(inFunnel);
  const fTasks = () => State.data.tasks.filter(inFunnel);
  const fOps = () => State.data.operations.filter(inFunnel);
  const fOutreach = () => State.data.outreach.filter(inFunnel);
  const currentFunnel = () => State.data.funnels.find(f => f.id === State.currentFunnelId) || null;
  const clientById = (id) => State.data.clients.find(c => c.id === id) || null;
  const dealById = (id) => State.data.deals.find(d => d.id === id) || null;
  const clientName = (id) => clientById(id)?.name || 'Без клиента';
  const clientPaid = (id) => fOps().filter(o => o.clientId === id && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
  const clientDebt = (id) => Math.max(0, fDeals().filter(d => d.clientId === id).reduce((s, d) => s + num(d.amount), 0) - clientPaid(id));

  function ensureFunnel() {
    if (State.data.funnels.length) return false;
    const id = uid();
    State.data.funnels.push({ id, name: 'Дизайн', icon: 'i-pen', color: 'blue', description: 'Основная воронка', createdAt: Date.now() });
    State.currentFunnelId = id;
    State.data.ui.currentFunnelId = id;
    persist();
    return true;
  }

  /* ─── 5. ТЕМА (Задача 3) ─── */
  function applyTheme(theme, silent = true) {
    const dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0B1220' : '#F3F6FC');
    const toggle = $('#theme-toggle');
    if (toggle) toggle.checked = dark;
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) { /* private mode */ }
    if (!silent) showToast(dark ? 'Тёмная тема включена' : 'Светлая тема включена');
  }
  function initTheme() {
    let stored = 'light';
    try { stored = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) { /* ignore */ }
    applyTheme(stored, true);
    const toggle = $('#theme-toggle');
    if (toggle) toggle.addEventListener('change', () => applyTheme(toggle.checked ? 'dark' : 'light', false));
  }

  /* ─── 6. ТОСТЫ / UNDO / CONFIRM ─── */
  function showToast(message, opts = {}) {
    const wrap = $('#toasts'); if (!wrap) return;
    const tpl = $('#tpl-toast'); if (!tpl) return;
    const node = tpl.content.cloneNode(true).firstElementChild;
    node.querySelector('.toast-msg').textContent = message;
    if (opts.danger) { node.classList.add('toast--danger'); node.querySelector('.toast-ic use').setAttribute('href', '#i-alert'); }
    const undoBtn = node.querySelector('.toast-undo');
    if (opts.undo) { undoBtn.hidden = false; undoBtn.addEventListener('click', () => { opts.undo(); dismiss(); }); }
    wrap.appendChild(node);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    const timer = setTimeout(dismiss, opts.undo ? 6500 : 3800);
    function dismiss() { clearTimeout(timer); node.classList.add('toast--out'); setTimeout(() => node.remove(), 320); }
  }
  function removeWithUndo(label, mutate) {
    const snapshot = JSON.stringify(State.data);
    mutate(); persist(); refresh();
    showToast(label, {
      undo: () => {
        State.data = normalizeDB(JSON.parse(snapshot));
        State.currentFunnelId = State.data.ui.currentFunnelId || State.data.funnels[0]?.id || null;
        persist(); refresh(); showToast('Восстановлено');
      }
    });
  }
  function askConfirm(title, text, cb) {
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    State.confirmCb = cb;
    openOverlay('#modal-confirm');
  }

  /* ─── 7. ОВЕРЛЕИ ─── */
  function syncScrollLock() { document.body.classList.toggle('no-scroll', !!$('.modal.is-open, .drawer.is-open, .sheet.is-open')); }
  function openOverlay(sel) {
    const el = $(sel); if (!el) return;
    el.classList.add('is-open'); el.setAttribute('aria-hidden', 'false');
    syncScrollLock();
    const f = el.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), select, textarea');
    if (f) setTimeout(() => f.focus({ preventScroll: true }), 340);
  }
  function closeOverlay(el) { if (!el) return; el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true'); syncScrollLock(); }
  function closeAllModals() { $$('.modal.is-open').forEach(closeOverlay); }
  function closeSheets() { $$('.sheet.is-open').forEach(closeOverlay); }
  function closeDrawers() { $$('.drawer.is-open').forEach(closeOverlay); State.drawer = { clientId: null, dealId: null }; }
  function hidePopover() { const p = $('#funnel-menu'); if (p) p.hidden = true; }

  function fillClientSelect(sel, selected = '', withNew = false) {
    if (!sel) return;
    const opts = ['<option value="">— без клиента —</option>'];
    if (withNew) opts.push('<option value="__new">＋ Создать нового клиента…</option>');
    fClients().filter(c => c.status !== 'archive').forEach(c => opts.push(`<option value="${c.id}">${esc(c.name)}</option>`));
    sel.innerHTML = opts.join('');
    sel.value = selected || '';
  }

  function openModal(id, ctx = {}) {
    closeSheets(); hidePopover();
    const modal = $('#' + id); if (!modal) return;

    if (id === 'modal-operation') {
      const f = $('#form-operation'); f.reset();
      $('#op-title-h').textContent = ctx.op ? 'Редактировать операцию' : 'Новая операция';
      fillClientSelect($('#op-client'), ctx.op?.clientId || ctx.clientId || '');
      $('#op-date').value = ctx.op?.date || todayISO();
      $('#op-account').value = ctx.op?.account || ctx.account || 'business';
      f.elements.type.value = ctx.op?.type || ctx.type || 'income';
      if (ctx.op) {
        f.elements.id.value = ctx.op.id; f.elements.amount.value = ctx.op.amount;
        f.elements.sender.value = ctx.op.sender; f.elements.recipient.value = ctx.op.recipient;
        f.elements.category.value = ctx.op.category; f.elements.note.value = ctx.op.note || '';
      } else {
        f.elements.recipient.value = (ctx.type === 'expense') ? '' : 'Мой бизнес';
        f.elements.sender.value = (ctx.type === 'expense') ? 'Мой бизнес' : (ctx.sender || '');
        if (ctx.amount) f.elements.amount.value = ctx.amount;
        if (ctx.note) f.elements.note.value = ctx.note;
      }
      State.pendingDealId = ctx.dealId || null;
    }

    if (id === 'modal-task') {
      const f = $('#form-task'); f.reset();
      $('#task-title-h').textContent = ctx.task ? 'Редактировать задачу' : 'Новая задача';
      fillClientSelect($('#task-client'), ctx.task?.clientId || ctx.clientId || '');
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
        f.elements.status.value = c.status; f.elements.source.value = c.source || 'other';
        f.elements.notes.value = c.notes || '';
      }
    }

    if (id === 'modal-deal') {
      const f = $('#form-deal'); f.reset();
      $('#deal-title-h').textContent = ctx.deal ? 'Редактировать сделку' : 'Новая сделка';
      fillClientSelect($('#deal-client'), ctx.deal?.clientId || ctx.clientId || '', true);
      $('#deal-stage').value = ctx.deal?.stage || ctx.stage || 'warmup';
      $('#deal-start').value = ctx.deal?.startDate || todayISO();
      if (ctx.deal) {
        const d = ctx.deal;
        f.elements.id.value = d.id; f.elements.title.value = d.title; f.elements.service.value = d.service || '';
        f.elements.amount.value = d.amount; f.elements.planDays.value = d.planDays || ''; f.elements.note.value = d.note || '';
      }
    }

    if (id === 'modal-funnel') {
      if (!ctx.funnel && State.data.funnels.length >= 3) { showToast('Лимит: максимум 3 воронки', { danger: true }); return; }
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
      const d = State.data;
      const kb = (JSON.stringify(d).length / 1024).toFixed(1);
      $('#storage-info').textContent = `${d.funnels.length} воронок · ${d.clients.length} клиентов · ${d.deals.length} сделок · ${d.operations.length} операций · ${kb} КБ в localStorage`;
      const toggle = $('#theme-toggle');
      if (toggle) toggle.checked = document.documentElement.getAttribute('data-theme') === 'dark';
    }

    if (id === 'modal-search') { $('#global-search-input').value = ''; renderSearchResults('', $('#global-search-results'), true); }

    openOverlay('#' + id);
  }

  function syncAccountForm() {
    const target = $('#acc-target').value;
    $('#account-goal-wrap').hidden = target !== 'savings';
    $('#account-limit-wrap').hidden = target !== 'personal';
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
    const sec = $(`.screen[data-screen="${screenId}"]`);
    $('#topbar-title').textContent = sec?.dataset.title || 'fr. CRM';
    closeSheets(); hidePopover();
    renderScreen(screenId);
    history.replaceState(null, '', '#' + screenId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function renderScreen(id) {
    ({ home: renderHome, finance: renderFinance, tasks: renderTasks, analytics: renderAnalytics,
       funnels: renderFunnels, kanban: renderKanban, clients: renderClients, outreach: renderOutreach }[id] || renderHome)();
  }
  function refresh() { persist(); renderGlobal(); renderScreen(State.currentScreen); refreshOpenDrawers(); }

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
    if (!State.data.funnels.length) {
      list.innerHTML = `<button class="fm-item" type="button" data-action="open-modal" data-modal="modal-funnel"><span class="fm-icon">${icon('i-plus')}</span>Создать воронку</button>`;
      return;
    }
    list.innerHTML = State.data.funnels.map(f => `
      <button class="fm-item ${f.id === State.currentFunnelId ? 'is-active' : ''}" type="button" data-funnel-switch="${f.id}">
        <span class="fm-icon">${icon(f.icon || 'i-layers')}</span>${esc(f.name)}
        ${f.id === State.currentFunnelId ? icon('i-check') : ''}
      </button>`).join('');
  }
  function toggleFunnelMenu(anchor) {
    const pop = $('#funnel-menu');
    if (!pop.hidden) { hidePopover(); return; }
    buildFunnelMenu();
    pop.hidden = false;
    const r = anchor.getBoundingClientRect();
    pop.style.left = clamp(r.left, 8, window.innerWidth - 272) + 'px';
    const below = r.bottom + 8;
    pop.style.top = (below + 220 > window.innerHeight ? Math.max(8, r.top - 8 - Math.min(220, pop.offsetHeight)) : below) + 'px';
  }
  function switchFunnel(id) {
    if (!State.data.funnels.some(f => f.id === id)) return;
    State.currentFunnelId = id;
    State.data.ui.currentFunnelId = id;
    closeDrawers(); hidePopover();
    persist(); renderGlobal(); renderScreen(State.currentScreen);
    showToast(`Воронка «${currentFunnel().name}» активна`);
  }

  /* ─── 10. УВЕДОМЛЕНИЯ ─── */
  function computeNotifs() {
    const out = []; const today = todayISO();
    fTasks().filter(t => !t.done && t.date === today).forEach(t =>
      out.push({ id: 'task-' + t.id, icon: 'i-clock', title: `Задача сегодня: ${t.title}`, sub: t.time ? `в ${t.time}` : 'без времени', time: 'сегодня', nav: 'tasks', taskDate: t.date }));
    fTasks().filter(t => !t.done && t.date < today).forEach(t =>
      out.push({ id: 'over-' + t.id, icon: 'i-flame', title: `Просрочено: ${t.title}`, sub: fmtDate(t.date), time: `${dayDiff(fromISO(t.date), new Date())} дн`, nav: 'tasks', taskDate: t.date }));
    fClients().forEach(c => { const debt = clientDebt(c.id); if (debt > 0) out.push({ id: 'debt-' + c.id, icon: 'i-wallet', title: `Долг: ${c.name}`, sub: fmtMoney(debt), time: 'ждёт', nav: 'clients', clientId: c.id }); });
    fDeals().filter(d => !d.archived && dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date()) > 7).forEach(d =>
      out.push({ id: 'stuck-' + d.id, icon: 'i-kanban', title: `Сделка без движения: ${d.title}`, sub: `${STAGE_LABELS[d.stage]} · ${dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date())} дн`, time: 'давно', nav: 'kanban', dealId: d.id }));
    fOutreach().filter(o => ['replied', 'interested'].includes(o.status)).forEach(o =>
      out.push({ id: 'reply-' + o.id, icon: 'i-send', title: `Ответ в рассылке: ${o.business}`, sub: o.nextStep || 'нужен следующий шаг', time: fmtDate(o.replyDate || o.date), nav: 'outreach', outreachId: o.id }));
    return out.slice(0, 30);
  }
  function renderNotifs() {
    const list = $('#notif-list'); const read = State.data.notifsRead;
    const items = computeNotifs();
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
        if (!State.data.notifsRead.includes(n.id)) State.data.notifsRead.push(n.id);
        persist(); renderGlobal();
        closeOverlay($('#drawer-notifs'));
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
  function getRange(period, offset = 0) {
    const now = new Date(); const y = now.getFullYear(), m = now.getMonth();
    let start, end;
    if (period === 'week') { start = addDays(mondayOf(now), offset * 7); end = addDays(start, 6); }
    else if (period === 'month') { start = new Date(y, m + offset, 1); end = new Date(y, m + offset + 1, 0); }
    else if (period === 'quarter') { const q = Math.floor(m / 3) * 3; start = new Date(y, q + offset * 3, 1); end = new Date(y, q + offset * 3 + 3, 0); }
    else { start = new Date(y + offset, 0, 1); end = new Date(y + offset, 11, 31); }
    return { start: startOfDay(start), end: startOfDay(end), sISO: iso(start), eISO: iso(end) };
  }
  function getBuckets(period) {
    const r = getRange(period, 0);
    const n = period === 'week' ? 7 : period === 'month' ? 10 : 12;
    const days = dayDiff(r.start, r.end) + 1;
    const size = days / n;
    return Array.from({ length: n }, (_, i) => {
      const s = addDays(r.start, Math.floor(i * size));
      const e = addDays(r.start, Math.max(Math.floor(i * size), Math.floor((i + 1) * size) - 1));
      return { sISO: iso(s), eISO: iso(e), label: period === 'year' ? MONTHS_SHORT[s.getMonth()] : `${s.getDate()}.${String(s.getMonth() + 1).padStart(2, '0')}`, income: 0, expense: 0 };
    });
  }
  function bucketize(ops, buckets) {
    ops.forEach(o => { const b = buckets.find(b => o.date >= b.sISO && o.date <= b.eISO); if (b) b[o.type === 'income' ? 'income' : 'expense'] += num(o.amount); });
    return buckets;
  }
  const inRange = (dateStr, r) => dateStr >= r.sISO && dateStr <= r.eISO;

  /* ─── 12. ГЛАВНАЯ ─── */
  function renderHome() {
    const hasData = State.data.funnels.length > 0;
    $('#onboarding').hidden = hasData;
    $('#dashboard').hidden = !hasData;
    if (!hasData) return;

    const now = new Date(); const h = now.getHours();
    $('#dash-greeting').textContent = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
    $('#dash-date').textContent = `Сегодня · ${WEEKDAYS[(now.getDay() + 6) % 7]}, ${now.getDate()} ${MONTHS_GEN[now.getMonth()]}`;
    const f = currentFunnel();
    const activeDeals = fDeals().filter(d => !d.archived);
    $('#dash-funnel-label').innerHTML = `${icon(f.icon || 'i-pen')}<span>${esc(f.name)} · ${fClients().length} клиентов · ${activeDeals.length} активных сделок</span>`;

    const monthR = getRange('month');
    const mOps = fOps().filter(o => o.account === 'business' && inRange(o.date, monthR));
    const mProfit = mOps.reduce((s, o) => s + (o.type === 'income' ? num(o.amount) : -num(o.amount)), 0);
    $('#home-stats').innerHTML = [
      ['i-users', fClients().length, 'клиентов'],
      ['i-kanban', activeDeals.length, 'сделок в работе'],
      ['i-tasks', fTasks().filter(t => t.date === todayISO() && !t.done).length, 'задач на сегодня'],
      ['i-wallet', fmtMoney(mProfit), 'прибыль месяца']
    ].map(([ic, v, l], i) => `<span class="stat-chip" style="animation-delay:${i * 60}ms"><span class="stat-chip-ic">${icon(ic)}</span><b>${esc(String(v))}</b><span>${l}</span></span>`).join('');

    const ops = fOps();
    const savBalance = ops.filter(o => o.account === 'savings').reduce((s, o) => s + (o.type === 'income' ? num(o.amount) : -num(o.amount)), 0);
    const goal = num(State.data.accounts.savingsGoal) || 1;
    $('#savings-balance').textContent = fmtMoney(savBalance);
    $('#savings-goal-label').textContent = `Цель: ${fmtMoney(goal)}`;
    $('#savings-progress').style.width = clamp(savBalance / goal * 100, 0, 100) + '%';
    const savLeft = goal - savBalance;
    $('#savings-left').textContent = savLeft > 0 ? `Не хватает ${fmtMoney(savLeft)}` : 'Цель достигнута';

    const personalSpent = ops.filter(o => o.account === 'personal' && o.type === 'expense' && inRange(o.date, monthR)).reduce((s, o) => s + num(o.amount), 0);
    const limit = num(State.data.accounts.personalLimit) || 1;
    $('#personal-spent').textContent = fmtMoney(personalSpent);
    $('#personal-limit-label').textContent = `Лимит на месяц: ${fmtMoney(limit)}`;
    $('#personal-progress').style.width = clamp(personalSpent / limit * 100, 0, 100) + '%';
    const pLeft = limit - personalSpent;
    const pEl = $('#personal-left');
    pEl.textContent = pLeft >= 0 ? `Осталось ${fmtMoney(pLeft)}` : `Перерасход ${fmtMoney(-pLeft)}`;
    pEl.classList.toggle('is-over', pLeft < 0);

    const bIn = mOps.filter(o => o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
    const bOut = mOps.filter(o => o.type === 'expense').reduce((s, o) => s + num(o.amount), 0);
    $('#business-profit').textContent = fmtMoney(bIn - bOut);
    $('#business-income').textContent = fmtMoney(bIn);
    $('#business-expense').textContent = fmtMoney(bOut);

    const items = [];
    fTasks().filter(t => t.date === todayISO()).forEach(t => items.push({ min: t.time ? toMin(t.time) : 540, type: 'task', done: t.done, title: t.title, meta: `${t.time || 'весь день'} · ${CX_LABELS[t.complexity]}${t.clientId ? ' · ' + clientName(t.clientId) : ''}` }));
    fOps().filter(o => o.date === todayISO()).forEach(o => { const d = new Date(o.createdAt); items.push({ min: d.getHours() * 60 + d.getMinutes(), type: 'pay', title: `${o.type === 'income' ? 'Получено' : 'Потрачено'} ${fmtMoney(o.amount)}`, meta: `${o.sender} → ${o.recipient}` }); });
    fDeals().filter(d => d.startDate === todayISO() && !d.archived).forEach(d => items.push({ min: 540, type: 'deal', title: `Старт сделки: ${d.title}`, meta: `${STAGE_LABELS[d.stage]} · ${fmtMoney(d.amount)}` }));
    items.sort((a, b) => a.min - b.min);
    $('#today-count').textContent = items.length;
    const tl = $('#today-list'); tl.innerHTML = '';
    if (!items.length) {
      tl.appendChild(emptyNode('i-sun', 'Сегодня спокойно', 'Задач и платежей на сегодня нет. Самое время заняться стратегией.', { label: '＋ Задача', fn: () => openModal('modal-task', { date: todayISO() }) }));
    } else {
      const nowMin = now.getHours() * 60 + now.getMinutes();
      let nowPlaced = false;
      const nowLine = () => { const d = document.createElement('div'); d.className = 'now-line'; d.innerHTML = `<span class="now-time">${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}</span>`; return d; };
      items.forEach((it, i) => {
        if (!nowPlaced && it.min > nowMin) { tl.appendChild(nowLine()); nowPlaced = true; }
        const row = document.createElement('div');
        row.className = `tl-item tl-item--${it.type}${it.done ? ' is-done' : ''}`;
        row.style.animationDelay = (i * 50) + 'ms';
        row.innerHTML = `<span class="tl-time">${minToTime(it.min)}</span><span class="tl-dot"></span><div><p class="tl-title">${esc(it.title)}</p><p class="tl-meta">${esc(it.meta)}</p></div>`;
        tl.appendChild(row);
      });
      if (!nowPlaced) tl.appendChild(nowLine());
    }
    syncCarouselDots();
  }

  function syncCarouselDots() {
    const track = $('#accounts-track'); if (!track || !track.children.length) return;
    const max = track.scrollWidth - track.clientWidth;
    let idx = 0;
    if (max > 4) idx = clamp(Math.round(track.scrollLeft / (track.children[0].getBoundingClientRect().width + 14)), 0, 2);
    $$('#accounts-dots .carousel-dot').forEach((d, i) => d.classList.toggle('is-active', i === idx));
  }
  function initAccountsCarousel() {
    const track = $('#accounts-track');
    track.addEventListener('scroll', debounce(syncCarouselDots, 50), { passive: true });
    $('#accounts-dots').addEventListener('click', e => {
      const dot = e.target.closest('[data-slide]'); if (!dot) return;
      const i = +dot.dataset.slide;
      const card = track.children[i]; if (!card) return;
      track.scrollTo({ left: card.offsetLeft - track.offsetLeft - 4, behavior: 'smooth' });
      $$('#accounts-dots .carousel-dot').forEach((d, k) => d.classList.toggle('is-active', k === i));
    });
    window.addEventListener('resize', debounce(syncCarouselDots, 120));
  }

  /* ─── 13. ФИНАНСЫ ─── */
  function renderFinance() {
    const { account, period, type, search } = State.fin;
    $$('#fin-account-switch button').forEach(b => b.classList.toggle('is-active', b.dataset.finAccount === account));
    $$('#fin-period button').forEach(b => b.classList.toggle('is-active', b.dataset.finPeriod === period));
    $$('#fin-type-filter .chip').forEach(b => b.classList.toggle('is-active', b.dataset.finType === type));
    $('#fin-sub').textContent = account === 'business' ? 'Бизнес-счёт текущей воронки' : 'Личный счёт · свайпните для смены';

    const r = getRange(period); const prev = getRange(period, -1);
    const ops = fOps().filter(o => o.account === account);
    const cur = ops.filter(o => inRange(o.date, r));
    const prv = ops.filter(o => inRange(o.date, prev));
    const sum = (arr, t) => arr.filter(o => o.type === t).reduce((s, o) => s + num(o.amount), 0);
    const income = sum(cur, 'income'), expense = sum(cur, 'expense'), profit = income - expense;
    const pProfit = sum(prv, 'income') - sum(prv, 'expense');

    $('#fin-profit').textContent = fmtMoney(profit);
    const delta = pProfit !== 0 ? (profit - pProfit) / Math.abs(pProfit) * 100 : (profit > 0 ? 100 : 0);
    const dEl = $('#fin-profit-delta');
    dEl.classList.toggle('is-up', delta >= 0); dEl.classList.toggle('is-down', delta < 0);
    dEl.querySelector('use').setAttribute('href', delta >= 0 ? '#i-arr-up' : '#i-arr-down');
    dEl.querySelector('b').textContent = `${delta >= 0 ? '+' : ''}${Math.round(delta)}%`;

    const buckets = bucketize(cur, getBuckets(period));
    $('#fin-income').textContent = fmtMoney(income);
    $('#fin-expense').textContent = fmtMoney(expense);
    const maxBar = Math.max(1, ...buckets.map(b => Math.max(b.income, b.expense)));
    $('#fin-income-bars').innerHTML = buckets.map((b, i) => `<i style="height:${Math.max(5, b.income / maxBar * 100)}%;animation-delay:${i * 40}ms" title="${fmtMoney(b.income)}"></i>`).join('');
    $('#fin-expense-bars').innerHTML = buckets.map((b, i) => `<i style="height:${Math.max(5, b.expense / maxBar * 100)}%;animation-delay:${i * 40}ms" title="${fmtMoney(b.expense)}"></i>`).join('');
    $('#fin-spark').innerHTML = sparkSVG(buckets.map(b => b.income - b.expense));

    const q = search.trim().toLowerCase();
    let rows = cur.filter(o => type === 'all' || o.type === type);
    if (q) rows = rows.filter(o => [o.sender, o.recipient, o.note, CAT_LABELS[o.category]].join(' ').toLowerCase().includes(q));
    rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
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
    const emptyWrap = $('#ops-empty'); emptyWrap.innerHTML = '';
    $('#ops-table').hidden = !rows.length;
    if (!rows.length) emptyWrap.appendChild(emptyNode('i-wallet', 'Операций пока нет', 'Добавьте доход или расход — они сразу появятся в аналитике и на графиках.', { label: '＋ Добавить операцию', fn: () => openModal('modal-operation', { account }) }));
  }

  function sparkSVG(values) {
    const W = 100, H = 40;
    const max = Math.max(1, ...values.map(Math.abs));
    const pts = values.map((v, i) => [i / Math.max(1, values.length - 1) * W, H - 6 - (v / max) * (H - 14)]);
    const line = pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="spg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--blue-600)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue-600)" stop-opacity="0"/></linearGradient></defs>
      <polygon points="0,${H} ${line} ${W},${H}" fill="url(#spg)"/>
      <polyline points="${line}" fill="none" stroke="var(--blue-600)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>`;
  }

  function initFinanceSwipe() {
    const scr = $('#screen-finance'); let x0 = 0, y0 = 0;
    scr.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    scr.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) < 64 || Math.abs(dy) > 70) return;
      if (e.target.closest('input, select, textarea, .table-wrap--hscroll')) return;
      const next = dx > 0 ? 'personal' : 'business';
      if (next !== State.fin.account) { State.fin.account = next; renderFinance(); }
    }, { passive: true });
  }

  /* ─── 14. ЗАДАЧИ ─── */
  function renderTasks() {
    const T = State.tasks; const cursor = T.cursor;
    $$('#tasks-view button').forEach(b => b.classList.toggle('is-active', b.dataset.tasksView === T.view));
    $$('#tasks-complexity .chip').forEach(b => b.classList.toggle('is-active', b.dataset.taskCx === T.complexity));
    $$('#tasks-status button').forEach(b => b.classList.toggle('is-active', b.dataset.taskStatus === T.status));
    $('#tasks-priority').value = T.priority;
    $('#tasks-month-label').textContent = `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`;

    const all = fTasks();
    const active = all.filter(t => !t.done).length;
    $('#tasks-sub').textContent = `${active} активных · ${all.length - active} выполнено`;

    const cal = $('#tasks-calendar');
    const countByDay = {};
    all.forEach(t => { countByDay[t.date] = (countByDay[t.date] || 0) + 1; });
    const dots = (n) => '<span class="dp-dots">' + '<i></i>'.repeat(Math.min(3, n || 0)) + '</span>';
    if (T.view === 'month') {
      const start = mondayOf(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
      let html = '<div class="month-grid">' + WEEKDAYS.map(w => `<span class="mg-head">${w}</span>`).join('');
      for (let i = 0; i < 42; i++) {
        const d = addDays(start, i); const dISO = iso(d);
        html += `<button type="button" class="mg-cell${d.getMonth() !== cursor.getMonth() ? ' is-other' : ''}${dISO === todayISO() ? ' is-today' : ''}${dISO === iso(cursor) ? ' is-active' : ''}" data-cal-date="${dISO}">
          ${d.getDate()}<span class="mg-dots">${'<i></i>'.repeat(Math.min(3, countByDay[dISO] || 0))}</span></button>`;
      }
      cal.innerHTML = html + '</div>';
    } else if (T.view === 'week') {
      const start = mondayOf(cursor);
      cal.innerHTML = '<div class="week-strip">' + Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i); const dISO = iso(d);
        return `<button type="button" class="day-pill${dISO === iso(cursor) ? ' is-active' : ''}${dISO === todayISO() ? ' is-today' : ''}" data-cal-date="${dISO}">
          <span class="dp-week">${WEEKDAYS[i]}</span><span class="dp-num">${d.getDate()}</span>${dots(countByDay[dISO])}</button>`;
      }).join('') + '</div>';
    } else {
      cal.innerHTML = `<p class="day-head">${WEEKDAYS[(cursor.getDay() + 6) % 7].toUpperCase()}, ${cursor.getDate()} ${MONTHS_GEN[cursor.getMonth()]} · ${countByDay[iso(cursor)] || 0} задач</p>`;
    }

    let list = all.slice();
    if (T.view === 'day') list = list.filter(t => t.date === iso(cursor));
    else if (T.view === 'week') { const s = iso(mondayOf(cursor)), e = iso(addDays(mondayOf(cursor), 6)); list = list.filter(t => t.date >= s && t.date <= e); }
    else list = list.filter(t => t.date.startsWith(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`));
    if (T.status === 'active') list = list.filter(t => !t.done);
    if (T.status === 'done') list = list.filter(t => t.done);
    if (T.complexity !== 'all') list = list.filter(t => t.complexity === T.complexity);
    if (T.priority !== 'all') list = list.filter(t => t.priority === T.priority);
    const q = T.search.trim().toLowerCase();
    if (q) list = list.filter(t => (t.title + ' ' + (t.description || '')).toLowerCase().includes(q));
    list.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99:99').localeCompare(b.time || '99:99') || a.createdAt - b.createdAt);

    const wrap = $('#tasks-list'); wrap.innerHTML = '';
    if (!list.length) {
      wrap.appendChild(emptyNode('i-tasks', 'Задач не найдено', 'Измените фильтры или создайте новую задачу — она сразу попадёт в KPI аналитики.', { label: '＋ Новая задача', fn: () => openModal('modal-task', { date: iso(cursor) }) }));
    } else {
      wrap.innerHTML = list.map((t, i) => `
        <article class="task-card prio-${t.priority}${t.done ? ' is-done' : ''}" style="animation-delay:${Math.min(i, 8) * 45}ms" data-task-id="${t.id}">
          <button class="task-check" type="button" data-task-toggle="${t.id}" title="${t.done ? 'Вернуть в работу' : 'Выполнить'}">${icon('i-check', 'ic')}</button>
          <div>
            <p class="task-title">${esc(t.title)}</p>
            <div class="task-meta">
              <span>${icon('i-calendar', 'ic ic-xs')} ${fmtDate(t.date)}${t.time ? ' · ' + t.time : ''}</span>
              <span class="cx-chip cx-chip--${t.complexity}">${CX_LABELS[t.complexity]}</span>
              ${['high', 'critical'].includes(t.priority) ? `<span class="task-flag">${icon('i-flag', 'ic ic-xs')}${PRIO_LABELS[t.priority]}</span>` : ''}
              ${t.clientId ? `<button class="task-client" type="button" data-client-open="${t.clientId}">${esc(clientName(t.clientId))}</button>` : ''}
            </div>
          </div>
          <div class="task-actions">
            <button class="icon-btn icon-btn--sm" type="button" data-task-edit="${t.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
            <button class="icon-btn icon-btn--sm act-del" type="button" data-task-del="${t.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
          </div>
        </article>`).join('');
    }
    renderAllEvents();
  }

  function renderAllEvents() {
    const wrap = $('#all-events-list');
    const from = iso(addDays(new Date(), -7)), to = iso(addDays(new Date(), 21));
    const map = {};
    const push = (date, item) => { if (date >= from && date <= to) (map[date] = map[date] || []).push(item); };
    fTasks().forEach(t => push(t.date, { type: 'task', icon: t.done ? 'i-check' : 'i-tasks', title: t.title, sub: `${CX_LABELS[t.complexity]} · ${PRIO_LABELS[t.priority]} приоритет`, time: t.time || '' }));
    fDeals().filter(d => !d.archived).forEach(d => push(d.startDate, { type: 'deal', icon: 'i-kanban', title: d.title, sub: `${STAGE_LABELS[d.stage]} · ${fmtMoney(d.amount)}`, time: '' }));
    fOps().forEach(o => push(o.date, { type: 'pay', icon: o.type === 'income' ? 'i-arr-up' : 'i-arr-down', title: `${o.sender} → ${o.recipient}`, sub: `${o.type === 'income' ? '+' : '−'}${fmtMoney(o.amount)} · ${CAT_LABELS[o.category]}`, time: '' }));
    const dates = Object.keys(map).sort();
    if (!dates.length) { wrap.innerHTML = ''; wrap.appendChild(emptyNode('i-calendar', 'Событий в ближайшие 3 недели нет', 'Задачи, старты сделок и платежи собираются здесь автоматически.')); return; }
    const today = todayISO();
    wrap.innerHTML = dates.slice(0, 14).map(date => {
      const label = date === today ? `Сегодня · ${fmtDate(date)}` : date === iso(addDays(new Date(), 1)) ? `Завтра · ${fmtDate(date)}` : fmtDateFull(date);
      return `<div class="ev-group"><p class="ev-date">${label}</p>` +
        map[date].sort((a, b) => (a.time || '99').localeCompare(b.time || '99')).slice(0, 8).map(it => `
          <div class="ev-item"><span class="ev-ic ev-ic--${it.type}">${icon(it.icon)}</span>
            <span class="ev-text"><b>${esc(it.title)}</b><i>${esc(it.sub)}</i></span>
            <span class="ev-time">${it.time || ''}</span></div>`).join('') + '</div>';
    }).join('');
  }

  /* ─── 15. АНАЛИТИКА ─── */
  function renderAnalytics() {
    const period = State.analytics.period;
    $('#ana-period').value = period;
    const r = getRange(period);

    const completed = fDeals().filter(d => d.archived && d.completedAt);
    const avg = completed.length ? completed.reduce((s, d) => s + Math.max(1, dayDiff(new Date(d.createdAt), new Date(d.completedAt))), 0) / completed.length : 0;
    $('#ana-avg-days').textContent = completed.length ? (Math.round(avg * 10) / 10).toString().replace('.', ',') : '—';
    $('#ana-avg-sub').textContent = completed.length ? `по ${completed.length} завершённым сделкам` : 'завершите первую сделку на канбане';

    const ops = fOps().filter(o => o.account === 'business' && inRange(o.date, r));
    $('#ana-sales-chart').innerHTML = salesChartSVG(bucketize(ops, getBuckets(period)));

    const tasks = fTasks().filter(t => inRange(t.date, r));
    const done = tasks.filter(t => t.done).length;
    const pct = tasks.length ? Math.round(done / tasks.length * 100) : 0;
    $('#kpi-ring').setAttribute('stroke-dasharray', `${pct} 100`);
    $('#kpi-percent').textContent = pct + '%';
    $('#kpi-done').textContent = done; $('#kpi-total').textContent = tasks.length;
    $('#kpi-sub').textContent = tasks.length ? `осталось ${tasks.length - done}` : 'задач в периоде нет';

    const active = fDeals().filter(d => !d.archived);
    const maxStage = Math.max(1, ...STAGES.map(s => active.filter(d => d.stage === s).length));
    $('#ana-funnel-bars').innerHTML = STAGES.map(s => {
      const ds = active.filter(d => d.stage === s);
      return `<div class="stage-bar-row"><span class="sb-label">${STAGE_LABELS[s]}</span>
        <span class="sb-track"><span class="sb-fill" style="--sb:${STAGE_COLORS[s]};width:${ds.length / maxStage * 100}%"></span></span>
        <span class="sb-val">${ds.length} · ${fmtShort(ds.reduce((a, d) => a + num(d.amount), 0))} ₽</span></div>`;
    }).join('');

    buildReport(period, r, { completed, avg, tasks, done, pct, active });
  }

  function salesChartSVG(buckets) {
    const W = 640, H = 190, P = { l: 40, r: 8, t: 12, b: 26 };
    const iw = W - P.l - P.r, ih = H - P.t - P.b;
    const profits = buckets.map(b => b.income - b.expense);
    const max = Math.max(1, ...buckets.map(b => Math.max(b.income, b.expense)), ...profits.map(Math.abs));
    const step = iw / buckets.length;
    const y = (v) => P.t + ih - (v / max) * ih;
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const v = max * i / 4, yy = y(v);
      grid += `<line x1="${P.l}" y1="${yy}" x2="${W - P.r}" y2="${yy}" stroke="var(--line)" stroke-width="1" ${i === 0 ? '' : 'stroke-dasharray="3 4"'}/><text x="${P.l - 6}" y="${yy + 3}" text-anchor="end">${fmtShort(v)}</text>`;
    }
    const bars = buckets.map((b, i) => {
      const x = P.l + i * step + step * 0.18, bw = step * 0.26;
      return `<rect x="${x.toFixed(1)}" y="${y(b.income).toFixed(1)}" width="${bw.toFixed(1)}" height="${(P.t + ih - y(b.income)).toFixed(1)}" rx="3" fill="#0E9F6E" opacity=".85"><title>Выручка: ${fmtMoney(b.income)}</title></rect>
        <rect x="${(x + bw + 2).toFixed(1)}" y="${y(b.expense).toFixed(1)}" width="${bw.toFixed(1)}" height="${(P.t + ih - y(b.expense)).toFixed(1)}" rx="3" fill="#E11D48" opacity=".8"><title>Расходы: ${fmtMoney(b.expense)}</title></rect>`;
    }).join('');
    const pts = profits.map((v, i) => [P.l + i * step + step / 2, y(Math.max(0, v))]);
    const line = pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
    const dots = pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="var(--blue-600)"><title>Прибыль</title></circle>`).join('');
    const labels = buckets.map((b, i) => (buckets.length > 8 && i % 2) ? '' : `<text x="${(P.l + i * step + step / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${b.label}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}">${grid}${bars}<polyline points="${line}" fill="none" stroke="var(--blue-600)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${dots}${labels}</svg>`;
  }

  function buildReport(period, r, m) {
    const ops = fOps().filter(o => o.account === 'business' && inRange(o.date, r));
    const income = ops.filter(o => o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
    const expense = ops.filter(o => o.type === 'expense').reduce((s, o) => s + num(o.amount), 0);
    const prev = getRange(period, -1);
    const pOps = fOps().filter(o => o.account === 'business' && inRange(o.date, prev));
    const pProfit = pOps.filter(o => o.type === 'income').reduce((s, o) => s + num(o.amount), 0) - pOps.filter(o => o.type === 'expense').reduce((s, o) => s + num(o.amount), 0);
    const profit = income - expense;
    const delta = pProfit !== 0 ? Math.round((profit - pProfit) / Math.abs(pProfit) * 100) : 0;
    const pipeline = m.active.reduce((s, d) => s + num(d.amount), 0);
    const out = fOutreach();
    const sent = out.filter(o => o.status !== 'draft').length;
    const replied = out.filter(o => ['replied', 'interested', 'client'].includes(o.status)).length;
    const interested = out.filter(o => ['interested', 'client'].includes(o.status)).length;
    const newClients = fClients().filter(c => inRange(iso(new Date(c.createdAt)), r)).length;
    const topClient = fClients().map(c => ({ c, paid: clientPaid(c.id) })).sort((a, b) => b.paid - a.paid)[0];
    const periodName = { week: 'неделю', month: 'месяц', quarter: 'квартал', year: 'год' }[period];
    const f = currentFunnel();
    const lines = [
      [`Воронка «${f?.name}» · отчёт за ${periodName} (${fmtDate(r.sISO)} — ${fmtDate(r.eISO)}).`, `<b>Воронка «${esc(f?.name)}»</b> · отчёт за ${periodName} (${fmtDate(r.sISO)} — ${fmtDate(r.eISO)}).`],
      [`Выручка ${fmtMoney(income)}, расходы ${fmtMoney(expense)}, прибыль ${fmtMoney(profit)} (${delta >= 0 ? '+' : ''}${delta}% к прошлому периоду).`, `Выручка <b>${fmtMoney(income)}</b>, расходы <b>${fmtMoney(expense)}</b>, прибыль <b>${fmtMoney(profit)}</b> (${delta >= 0 ? '+' : ''}${delta}% к прошлому периоду).`],
      [`В работе ${m.active.length} сделок на сумму ${fmtMoney(pipeline)}. Средняя длительность завершённых — ${m.completed.length ? (Math.round(m.avg * 10) / 10) + ' дн' : 'нет данных'}.`, `В работе <b>${m.active.length}</b> сделок на сумму <b>${fmtMoney(pipeline)}</b>. Средняя длительность завершённых — <b>${m.completed.length ? (Math.round(m.avg * 10) / 10) + ' дн' : 'нет данных'}</b>.`],
      [`KPI задач: закрыто ${m.done} из ${m.tasks.length} (${m.pct}%). Новых клиентов за период: ${newClients}.`, `KPI задач: закрыто <b>${m.done} из ${m.tasks.length}</b> (${m.pct}%). Новых клиентов за период: <b>${newClients}</b>.`],
      [`Рассылки: отправлено ${sent}, ответов ${replied}, в интересе ${interested}. Конверсия в ответ ${sent ? Math.round(replied / sent * 100) : 0}%.`, `Рассылки: отправлено <b>${sent}</b>, ответов <b>${replied}</b>, в интересе <b>${interested}</b>. Конверсия в ответ ${sent ? Math.round(replied / sent * 100) : 0}%.`],
      [topClient && topClient.paid > 0 ? `Ключевой клиент: ${topClient.c.name} — оплачено ${fmtMoney(topClient.paid)}.` : 'Ключевой клиент пока не определён — проведите первую оплату.', topClient && topClient.paid > 0 ? `Ключевой клиент: <b>${esc(topClient.c.name)}</b> — оплачено <b>${fmtMoney(topClient.paid)}</b>.` : 'Ключевой клиент пока не определён — проведите первую оплату.']
    ];
    $('#report-text').innerHTML = lines.map(l => `<p>${l[1]}</p>`).join('');
    State.reportPlain = lines.map(l => l[0]).join('\n');
  }

  /* ─── 16. МУЛЬТИВОРОНКИ ─── */
  function renderFunnels() {
    const cards = State.data.funnels.map((f, i) => {
      const clients = State.data.clients.filter(c => c.funnelId === f.id).length;
      const deals = State.data.deals.filter(d => d.funnelId === f.id && !d.archived).length;
      const revenue = State.data.operations.filter(o => o.funnelId === f.id && o.account === 'business' && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
      const active = f.id === State.currentFunnelId;
      return `<article class="funnel-card${active ? ' is-active' : ''}" style="--fc:${FUNNEL_COLORS[f.color] || '#1D35F5'};animation-delay:${i * 70}ms">
        <div class="fc-head"><span class="fc-icon">${icon(f.icon || 'i-layers', 'ic')}</span><h3>${esc(f.name)}</h3>${active ? '<span class="fc-badge">Активна</span>' : ''}</div>
        <p class="fc-desc">${esc(f.description || 'Без описания')}</p>
        <div class="fc-stats"><div><b>${clients}</b><span>клиентов</span></div><div><b>${deals}</b><span>сделок</span></div><div><b>${fmtShort(revenue)} ₽</b><span>выручка</span></div></div>
        <div class="fc-actions">
          ${active ? '' : `<button class="btn btn-primary btn-sm" type="button" data-funnel-activate="${f.id}">Сделать активной</button>`}
          <button class="btn btn-soft btn-sm" type="button" data-funnel-open="${f.id}">${icon('i-kanban')}Канбан</button>
          <button class="icon-btn icon-btn--sm" type="button" data-funnel-edit="${f.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-funnel-del="${f.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
        </div>
      </article>`;
    });
    if (State.data.funnels.length < 3) cards.push(`<button class="funnel-create-card" type="button" data-action="open-modal" data-modal="modal-funnel"><span>${icon('i-plus', 'ic')}Создать воронку<br><small style="font-weight:600;color:var(--muted)">осталось ${3 - State.data.funnels.length} из 3</small></span></button>`);
    $('#funnels-grid').innerHTML = cards.join('');
    $('#funnel-limit').hidden = State.data.funnels.length < 3;
    $('#btn-new-funnel').disabled = State.data.funnels.length >= 3;
  }

  function deleteFunnel(id) {
    const f = State.data.funnels.find(x => x.id === id); if (!f) return;
    askConfirm(`Удалить воронку «${f.name}»?`, 'Вместе с ней удалятся все клиенты, сделки, задачи, операции и рассылки этой ниши.', () => {
      removeWithUndo(`Воронка «${f.name}» удалена`, () => {
        State.data.funnels = State.data.funnels.filter(x => x.id !== id);
        ['clients', 'deals', 'tasks', 'operations', 'outreach'].forEach(k => { State.data[k] = State.data[k].filter(x => x.funnelId !== id); });
        if (State.currentFunnelId === id) {
          State.currentFunnelId = State.data.funnels[0]?.id || null;
          State.data.ui.currentFunnelId = State.currentFunnelId;
        }
      });
      if (!State.data.funnels.length) navigate('home');
    });
  }

  /* ─── 17. КАНБАН + DnD ─── */
  function renderKanban() {
    const f = currentFunnel();
    const all = fDeals();
    const active = all.filter(d => !d.archived);
    const archived = all.filter(d => d.archived).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    $('#kanban-title').textContent = f ? `${f.name} · Воронка` : 'Воронка продаж';
    $('#kanban-sub').textContent = `${active.length} сделок в работе · pipeline ${fmtMoney(active.reduce((s, d) => s + num(d.amount), 0))}`;
    $('#completed-count').textContent = archived.length;
    $('#kanban-board').hidden = State.kanban.showCompleted;
    $('#kanban-completed').hidden = !State.kanban.showCompleted;

    const q = State.kanban.search.trim().toLowerCase();
    const match = (d) => !q || (d.title + ' ' + clientName(d.clientId) + ' ' + (d.service || '')).toLowerCase().includes(q);

    STAGES.forEach(stage => {
      const col = $(`.kanban-col[data-stage="${stage}"]`);
      const ds = active.filter(d => d.stage === stage && match(d));
      col.querySelector('[data-col-count]').textContent = ds.length;
      col.querySelector('[data-col-sum]').textContent = fmtShort(ds.reduce((s, d) => s + num(d.amount), 0)) + ' ₽';
      col.querySelector('.kanban-drop').innerHTML = ds.map((d, i) => {
        const days = dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date());
        const next = STAGES[STAGES.indexOf(stage) + 1];
        return `<article class="deal-card" draggable="true" data-deal-id="${d.id}" style="animation-delay:${i * 45}ms">
          <div class="dc-top">
            <button class="dc-client" type="button" data-client-open="${d.clientId || ''}">${esc(clientName(d.clientId))}</button>
            ${icon('i-grip', 'ic ic-xs dc-grip')}
          </div>
          <h4 class="dc-title">${esc(d.title)}</h4>
          <div class="dc-bottom">
            <span class="dc-amount">${fmtMoney(d.amount)}</span>
            <span class="dc-days">${days} дн</span>
            ${d.paid ? '<span class="dc-paid">оплачено</span>' : ''}
            ${next ? `<button class="dc-next" type="button" data-deal-next="${d.id}" title="→ ${STAGE_LABELS[next]}">${icon('i-chev-right', 'ic')}</button>` : ''}
          </div>
        </article>`;
      }).join('') || '<div style="padding:14px 6px;text-align:center;color:var(--muted);font-size:11.5px;font-weight:600">Перетащите сделку сюда</div>';
    });

    const cl = $('#completed-list'); cl.innerHTML = '';
    if (!archived.length) cl.appendChild(emptyNode('i-flag', 'Завершённых сделок пока нет', 'Нажмите «Завершить сделку» в карточке — она попадёт сюда и в среднюю длительность аналитики.'));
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
    d.stage = stage; d.stageChangedAt = Date.now();
    persist(); renderKanban(); renderGlobal();
    if (State.currentScreen === 'analytics') renderAnalytics();
    if (State.drawer.dealId === id) renderDealDrawer(id);
    showToast(`«${d.title}» → ${STAGE_LABELS[stage]}`);
  }

  function initDragAndDrop() {
    const board = $('#kanban-board');
    board.addEventListener('dragstart', e => {
      const card = e.target.closest('.deal-card'); if (!card) return;
      e.dataTransfer.setData('text/plain', card.dataset.dealId);
      e.dataTransfer.effectAllowed = 'move';
      requestAnimationFrame(() => card.classList.add('is-dragging'));
    });
    board.addEventListener('dragend', e => {
      e.target.closest('.deal-card')?.classList.remove('is-dragging');
      $$('.kanban-drop.is-over').forEach(d => d.classList.remove('is-over'));
    });
    board.addEventListener('dragover', e => {
      const drop = e.target.closest('.kanban-drop'); if (!drop) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      $$('.kanban-drop.is-over').forEach(d => { if (d !== drop) d.classList.remove('is-over'); });
      drop.classList.add('is-over');
    });
    board.addEventListener('dragleave', e => {
      const drop = e.target.closest('.kanban-drop');
      if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove('is-over');
    });
    board.addEventListener('drop', e => {
      const drop = e.target.closest('.kanban-drop'); if (!drop) return;
      e.preventDefault(); drop.classList.remove('is-over');
      moveDeal(e.dataTransfer.getData('text/plain'), drop.dataset.drop);
    });
  }

  /* ─── 18. КЛИЕНТЫ + DRAWER ─── */
  function renderClients() {
    $$('#clients-status .chip').forEach(b => b.classList.toggle('is-active', b.dataset.clientStatus === State.clients.status));
    let rows = fClients();
    $('#clients-count').textContent = rows.length;
    if (State.clients.status !== 'all') rows = rows.filter(c => c.status === State.clients.status);
    const q = State.clients.search.trim().toLowerCase();
    if (q) rows = rows.filter(c => [c.name, c.phone, c.email, c.telegram, c.city, c.niche].join(' ').toLowerCase().includes(q));
    rows.sort((a, b) => (a.status === 'vip' ? -1 : 0) - (b.status === 'vip' ? -1 : 0) || b.createdAt - a.createdAt);

    $('#clients-tbody').innerHTML = rows.map(c => {
      const deals = fDeals().filter(d => d.clientId === c.id);
      const paid = clientPaid(c.id); const debt = clientDebt(c.id);
      return `<tr data-client-id="${c.id}" style="cursor:pointer">
        <td data-label="Клиент"><span class="client-cell"><span class="avatar avatar-sm">${esc(initials(c.name))}</span><span><span class="cell-main">${esc(c.name)}</span><span class="cell-sub">${esc(c.niche || c.city || '—')}</span></span></span></td>
        <td data-label="Контакты"><span>${c.phone ? `<span class="contact-line">${icon('i-phone', 'ic ic-xs')}<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></span>` : ''}${c.email ? `<span class="contact-line">${icon('i-mail', 'ic ic-xs')}<a href="mailto:${esc(c.email)}">${esc(c.email)}</a></span>` : ''}${c.telegram ? `<span class="contact-line">${icon('i-send', 'ic ic-xs')}${esc(c.telegram)}</span>` : ''}${!c.phone && !c.email && !c.telegram ? '—' : ''}</span></td>
        <td data-label="Заказы"><span class="cell-main">${deals.length}</span><span class="cell-sub">${fmtMoney(deals.reduce((s, d) => s + num(d.amount), 0))}</span></td>
        <td data-label="Платежи"><span class="amount amount-in">${fmtMoney(paid)}</span>${debt > 0 ? `<span class="cell-sub txt-danger">долг ${fmtMoney(debt)}</span>` : ''}</td>
        <td data-label="Заметки"><span class="notes-cell">${esc(c.notes || '—')}</span></td>
        <td data-label="Статус"><span class="badge badge--${c.status}">${CLIENT_STATUS[c.status]}</span></td>
        <td class="td-actions"><div class="row-actions">
          <button class="icon-btn icon-btn--sm" type="button" data-client-edit="${c.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-client-del="${c.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
        </div></td>
      </tr>`;
    }).join('');
    $('#clients-table').hidden = !rows.length;
    const ew = $('#clients-empty'); ew.innerHTML = '';
    if (!rows.length) ew.appendChild(emptyNode('i-users', 'Клиентов не найдено', 'Добавьте первого клиента — его карточка свяжет сделки, платежи и задачи.', { label: '＋ Новый клиент', fn: () => openModal('modal-client') }));
  }

  function openClientDrawer(id) { const c = clientById(id); if (!c) return; State.drawer.clientId = id; renderClientDrawer(c); openOverlay('#drawer-client'); }
  function renderClientDrawer(c) {
    $('#client-avatar').textContent = initials(c.name);
    $('#client-name').textContent = c.name;
    $('#client-since').textContent = `Клиент с ${fmtMonthYear(c.createdAt)} · ${c.niche || 'ниша не указана'}`;
    const badge = $('#client-status-badge');
    badge.textContent = CLIENT_STATUS[c.status];
    badge.className = `pill badge--${c.status}`;
    const deals = fDeals().filter(d => d.clientId === c.id);
    $('#client-deals-count').textContent = deals.length;
    $('#client-paid').textContent = fmtMoney(clientPaid(c.id));
    $('#client-debt').textContent = fmtMoney(clientDebt(c.id));

    const call = $('#client-call'), mail = $('#client-mail');
    if (c.phone) { call.href = 'tel:' + c.phone.replace(/[^\d+]/g, ''); call.style.opacity = 1; call.style.pointerEvents = 'auto'; }
    else { call.href = '#'; call.style.opacity = .35; call.style.pointerEvents = 'none'; }
    if (c.email) { mail.href = 'mailto:' + c.email; mail.style.opacity = 1; mail.style.pointerEvents = 'auto'; }
    else { mail.href = '#'; mail.style.opacity = .35; mail.style.pointerEvents = 'none'; }

    const lines = [];
    if (c.phone) lines.push(['i-phone', 'Телефон', `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`]);
    if (c.email) lines.push(['i-mail', 'Почта', `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`]);
    if (c.telegram) lines.push(['i-send', 'Telegram', `<a href="https://t.me/${esc(c.telegram.replace('@', ''))}" target="_blank" rel="noopener">${esc(c.telegram)}</a>`]);
    if (c.city) lines.push(['i-target', 'Город', `<b>${esc(c.city)}</b>`]);
    $('#client-contacts').innerHTML = lines.map(l => `<div class="cc-line"><span class="mini-ic mini-ic--blue">${icon(l[0])}</span><span><span class="lbl">${l[1]}</span>${l[2]}</span></div>`).join('') || '<p class="card-sub">Контакты не заполнены</p>';

    $('#client-deals').innerHTML = deals.length ? '<div class="mini-list">' + deals.map(d => `
      <div class="ml-item" data-client-deal="${d.id}" style="cursor:pointer"><span class="ev-ic">${icon('i-kanban')}</span>
        <span class="ml-text"><span class="ml-title">${esc(d.title)}</span><span class="ml-sub">${STAGE_LABELS[d.stage]}${d.archived ? ' · завершена' : ''}</span></span>
        <span class="ml-amount">${fmtMoney(d.amount)}</span></div>`).join('') + '</div>'
      : '<p class="card-sub">Сделок пока нет</p>';

    const pays = fOps().filter(o => o.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
    $('#client-payments').innerHTML = pays.length ? '<div class="mini-list">' + pays.map(o => `
      <div class="ml-item ml-item--${o.type === 'income' ? 'in' : 'out'}"><span class="ev-ic ev-ic--pay">${icon(o.type === 'income' ? 'i-arr-up' : 'i-arr-down')}</span>
        <span class="ml-text"><span class="ml-title">${esc(o.note || CAT_LABELS[o.category])}</span><span class="ml-sub">${fmtDate(o.date)} · ${CAT_LABELS[o.category]}</span></span>
        <span class="ml-amount">${o.type === 'income' ? '+' : '−'}${fmtMoney(o.amount)}</span></div>`).join('') + '</div>'
      : '<p class="card-sub">Платежей пока нет</p>';

    $('#client-notes').value = c.notes || '';
  }

  /* ─── 19. DRAWER СДЕЛКИ ─── */
  function openDealDrawer(id) { const d = dealById(id); if (!d) return; State.drawer.dealId = id; renderDealDrawer(id); openOverlay('#drawer-deal'); }
  function renderDealDrawer(id) {
    const d = dealById(id); if (!d) return;
    $('#deal-title').textContent = d.title;
    $('#deal-client-name').textContent = clientName(d.clientId);
    $('#deal-client-link').dataset.clientId = d.clientId || '';
    $('#deal-amount').textContent = fmtMoney(d.amount);
    $('#deal-service').textContent = d.service || 'Услуга не указана';
    const idx = STAGES.indexOf(d.stage);
    $$('#deal-stepper button').forEach((b, i) => {
      b.classList.toggle('is-current', i === idx && !d.archived);
      b.classList.toggle('is-passed', i < idx || d.archived);
    });
    const paid = State.data.operations.filter(o => o.dealId === d.id && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
    $('#deal-meta').innerHTML = [
      ['Создана', fmtDateFull(iso(new Date(d.createdAt)))],
      ['Старт работ', fmtDateFull(d.startDate)],
      ['В текущем этапе', `${dayDiff(new Date(d.stageChangedAt || d.createdAt), new Date())} дн`],
      ['План', d.planDays ? `${d.planDays} дней` : '—'],
      ['Оплачено по сделке', fmtMoney(paid)],
      ['Статус', d.archived ? 'Завершена' : STAGE_LABELS[d.stage]]
    ].map(l => `<div class="dm-line"><span>${l[0]}</span><b>${l[1]}</b></div>`).join('');
    const note = $('#deal-note');
    note.textContent = d.note || ''; note.hidden = !d.note;
    $('#deal-complete-btn').hidden = d.archived;
    $('#deal-pay-btn').hidden = d.archived;
  }
  function refreshOpenDrawers() {
    if ($('#drawer-client').classList.contains('is-open') && State.drawer.clientId) {
      const c = clientById(State.drawer.clientId); c ? renderClientDrawer(c) : closeOverlay($('#drawer-client'));
    }
    if ($('#drawer-deal').classList.contains('is-open') && State.drawer.dealId) {
      const d = dealById(State.drawer.dealId); d ? renderDealDrawer(d.id) : closeOverlay($('#drawer-deal'));
    }
  }

  /* ─── 20. РАССЫЛКИ ─── */
  const OUT_FIELDS = [
    ['business', 'Бизнес'], ['niche', 'Ниша'], ['date', 'Дата'], ['city', 'Город'], ['link', 'Ссылка'],
    ['owner', 'Владелец'], ['profileState', 'Состояние профиля'], ['improve', 'Что улучшить'], ['potential', 'Потенциал'],
    ['offer', 'Оффер'], ['hook', 'Зацепка'], ['replyDate', 'Дата ответа'], ['status', 'Статус'], ['reaction', 'Реакция'],
    ['nextStep', 'Следующий шаг'], ['interest', 'Интерес'], ['concept', 'Концепция'], ['price', 'Стоимость'],
    ['result', 'Результат'], ['comment', 'Комментарий']
  ];
  function renderOutreach() {
    const all = fOutreach();
    const stat = (s) => all.filter(o => o.status === s).length;
    $('#outreach-stats').innerHTML = [
      ['i-send', all.length, 'всего'], ['i-upload', all.filter(o => o.status !== 'draft').length, 'отправлено'],
      ['i-chat', stat('replied') + stat('interested') + stat('client'), 'ответили'],
      ['i-flame', stat('interested'), 'интерес'], ['i-users', stat('client'), 'клиенты']
    ].map(([ic, v, l]) => `<span class="stat-chip"><span class="stat-chip-ic">${icon(ic)}</span><b>${v}</b><span>${l}</span></span>`).join('');

    let rows = all.slice();
    if (State.outreach.status !== 'all') rows = rows.filter(o => o.status === State.outreach.status);
    const q = State.outreach.search.trim().toLowerCase();
    if (q) rows = rows.filter(o => OUT_FIELDS.map(f => o[f[0]]).join(' ').toLowerCase().includes(q));
    rows.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);

    const cell = (o, key) => {
      const v = o[key];
      if (key === 'link') return v ? `<a class="link-a" href="${esc(v)}" target="_blank" rel="noopener">открыть${icon('i-external', 'ic ic-xs')}</a>` : '—';
      if (key === 'status') return `<span class="badge badge--${v}">${OUT_STATUS[v] || v}</span>`;
      if (key === 'interest') return INTEREST[v] || '—';
      if (key === 'potential') return POTENTIAL[v] || '—';
      if (key === 'profileState') return PROFILE[v] || '—';
      if (key === 'price') return v ? fmtMoney(v) : '—';
      if (key === 'date' || key === 'replyDate') return v ? fmtDate(v) : '—';
      return esc(v || '—');
    };
    $('#outreach-tbody').innerHTML = rows.map((o, i) => `
      <tr data-outreach-id="${o.id}" style="cursor:pointer">
        <td class="td-num">${i + 1}</td>
        <td class="td-sticky">${esc(o.business)}</td>
        ${OUT_FIELDS.slice(1).map(f => `<td>${cell(o, f[0])}</td>`).join('')}
        <td class="td-actions"><div class="row-actions">
          <button class="icon-btn icon-btn--sm" type="button" data-outreach-edit="${o.id}" title="Редактировать">${icon('i-edit', 'ic')}</button>
          <button class="icon-btn icon-btn--sm act-del" type="button" data-outreach-del="${o.id}" title="Удалить">${icon('i-trash', 'ic')}</button>
        </div></td>
      </tr>`).join('');
    $('#outreach-table').hidden = !rows.length;
    const ew = $('#outreach-empty'); ew.innerHTML = '';
    if (!rows.length) ew.appendChild(emptyNode('i-send', 'Записей нет', 'Добавьте бизнес в аутрич-таблицу: 20 полей от зацепки до результата.', { label: '＋ Запись', fn: () => openModal('modal-outreach') }));
  }

  function exportCSV() {
    const rows = fOutreach();
    if (!rows.length) { showToast('Нечего экспортировать', { danger: true }); return; }
    const head = OUT_FIELDS.map(f => f[1]).join(';');
    const body = rows.map(o => OUT_FIELDS.map(f => {
      let v = o[f[0]] ?? '';
      if (f[0] === 'status') v = OUT_STATUS[v] || v;
      v = String(v);
      return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }).join(';')).join('\n');
    downloadFile('fr-crm-outreach.csv', '﻿' + head + '\n' + body, 'text/csv;charset=utf-8');
    showToast('CSV выгружен');
  }
  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ─── 21. ПОИСК ─── */
  function renderSearchResults(q, wrap, isGlobal = false) {
    q = q.trim().toLowerCase();
    if (!q) {
      if (isGlobal) { wrap.innerHTML = '<p class="sr-group-title">Начните вводить — клиенты, сделки, задачи, операции, рассылки</p>'; wrap.hidden = false; }
      else wrap.hidden = true;
      return;
    }
    const groups = [];
    const hit = (s) => String(s || '').toLowerCase().includes(q);
    const cl = fClients().filter(c => hit(c.name) || hit(c.phone) || hit(c.email) || hit(c.niche)).slice(0, 5);
    const dl = fDeals().filter(d => hit(d.title) || hit(d.service) || hit(clientName(d.clientId))).slice(0, 5);
    const tk = fTasks().filter(t => hit(t.title) || hit(t.description)).slice(0, 5);
    const op = fOps().filter(o => hit(o.sender) || hit(o.recipient) || hit(o.note)).slice(0, 5);
    const ot = fOutreach().filter(o => hit(o.business) || hit(o.niche) || hit(o.city) || hit(o.offer)).slice(0, 5);
    if (cl.length) groups.push(['Клиенты', cl.map(c => ['i-user', c.name, `${CLIENT_STATUS[c.status]} · ${c.niche || c.city || ''}`, 'client', c.id])]);
    if (dl.length) groups.push(['Сделки', dl.map(d => ['i-kanban', d.title, `${STAGE_LABELS[d.stage]} · ${fmtMoney(d.amount)}`, 'deal', d.id])]);
    if (tk.length) groups.push(['Задачи', tk.map(t => [t.done ? 'i-check' : 'i-tasks', t.title, `${fmtDate(t.date)} · ${CX_LABELS[t.complexity]}`, 'task', t.id])]);
    if (op.length) groups.push(['Операции', op.map(o => [o.type === 'income' ? 'i-arr-up' : 'i-arr-down', `${o.sender} → ${o.recipient}`, `${fmtMoney(o.amount)} · ${fmtDate(o.date)}`, 'op', o.id])]);
    if (ot.length) groups.push(['Рассылки', ot.map(o => ['i-send', o.business, `${OUT_STATUS[o.status]} · ${o.city || o.niche || ''}`, 'outreach', o.id])]);
    wrap.innerHTML = groups.length ? groups.map(g => `<p class="sr-group-title">${g[0]}</p>` + g[1].map(it => `
      <button class="sr-item" type="button" data-sr-type="${it[3]}" data-sr-id="${it[4]}">
        <span class="sr-ic">${icon(it[0])}</span><span class="sr-text"><b>${esc(it[1])}</b><i>${esc(it[2])}</i></span>
      </button>`).join('')).join('')
      : '<p class="sr-group-title">Ничего не найдено — попробуйте другой запрос</p>';
    wrap.hidden = false;
  }
  function handleSearchPick(type, id) {
    closeAllModals();
    $('#home-search-results').hidden = true;
    $('#home-search-input').value = '';
    if (type === 'client') { navigate('clients'); openClientDrawer(id); }
    if (type === 'deal') { navigate('kanban'); openDealDrawer(id); }
    if (type === 'task') { const t = State.data.tasks.find(x => x.id === id); if (t) { State.tasks.cursor = fromISO(t.date); State.tasks.view = 'day'; State.tasks.status = 'all'; } navigate('tasks'); }
    if (type === 'op') { const o = State.data.operations.find(x => x.id === id); if (o) { State.fin.account = o.account; State.fin.search = o.sender; } navigate('finance'); }
    if (type === 'outreach') { const o = State.data.outreach.find(x => x.id === id); if (o) State.outreach.search = o.business; navigate('outreach'); }
  }

  /* ═══ 22. ФОРМЫ · ЗАДАЧА 1: прямые submit-обработчики на каждую форму ═══ */
  function bindForm(id, handler) {
    const form = document.getElementById(id);
    if (!form) { console.warn('fr.CRM: форма не найдена:', id); return; }
    form.addEventListener('submit', e => {
      e.preventDefault();                 // никогда не перезагружаем страницу
      e.stopPropagation();
      const fd = Object.fromEntries(new FormData(form).entries());
      try { handler(fd, form); }
      catch (err) { console.error('fr.CRM submit error:', id, err); showToast('Ошибка сохранения', { danger: true }); }
    });
  }

  function initForms() {
    /* КЛИЕНТЫ → clients[] + привязка к воронке */
    bindForm('form-client', fd => {
      if (!fd.name?.trim()) { showToast('Укажите имя клиента', { danger: true }); return; }
      const base = { name: fd.name.trim(), phone: (fd.phone || '').trim(), email: (fd.email || '').trim(), telegram: (fd.telegram || '').trim(), city: (fd.city || '').trim(), niche: (fd.niche || '').trim(), status: fd.status || 'active', source: fd.source || 'other', notes: (fd.notes || '').trim() };
      let id = fd.id;
      if (id) Object.assign(clientById(id), base);
      else { id = uid(); State.data.clients.push({ id, funnelId: State.currentFunnelId, createdAt: Date.now(), ...base }); }
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-client'));
      if (State.afterClientCreate === 'deal') { State.afterClientCreate = null; renderGlobal(); openModal('modal-deal', { clientId: id }); showToast('Клиент создан — выберите детали сделки'); return; }
      refresh();
      if (!fd.id) navigate('clients');
      showToast(fd.id ? 'Клиент обновлён' : 'Клиент добавлен в базу');
    });

    /* СДЕЛКИ → deals[] + воронка + клиент, сразу на канбан */
    bindForm('form-deal', fd => {
      if (!fd.title?.trim() || !fd.clientId || fd.clientId === '__new') { showToast('Укажите название и клиента сделки', { danger: true }); return; }
      const base = { title: fd.title.trim(), clientId: fd.clientId, service: (fd.service || '').trim(), amount: num(fd.amount), stage: fd.stage || 'warmup', startDate: fd.startDate || todayISO(), planDays: num(fd.planDays) || null, note: (fd.note || '').trim() };
      if (fd.id) { const d = dealById(fd.id); const changed = d.stage !== base.stage; Object.assign(d, base); if (changed) d.stageChangedAt = Date.now(); }
      else State.data.deals.push({ id: uid(), funnelId: State.currentFunnelId, createdAt: Date.now(), stageChangedAt: Date.now(), completedAt: null, archived: false, paid: false, ...base });
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-deal'));
      refresh();
      if (!fd.id) navigate('kanban');
      showToast(fd.id ? 'Сделка обновлена' : 'Сделка на доске');
    });

    /* ЗАДАЧИ → tasks[] + KPI */
    bindForm('form-task', fd => {
      if (!fd.title?.trim() || !fd.date) { showToast('Укажите название и дату задачи', { danger: true }); return; }
      const base = { title: fd.title.trim(), description: (fd.description || '').trim(), date: fd.date, time: fd.time || '', complexity: fd.complexity || 'medium', priority: fd.priority || 'medium', clientId: fd.clientId || '', done: !!fd.done };
      if (fd.id) { const t = State.data.tasks.find(x => x.id === fd.id); Object.assign(t, base); t.doneAt = base.done ? (t.doneAt || Date.now()) : null; }
      else State.data.tasks.push({ id: uid(), funnelId: State.currentFunnelId, createdAt: Date.now(), doneAt: base.done ? Date.now() : null, ...base });
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-task'));
      refresh();
      if (!fd.id) navigate('tasks');
      showToast(fd.id ? 'Задача обновлена' : 'Задача создана — KPI обновлён');
    });

    /* ОПЕРАЦИИ → operations[] + балансы + графики */
    bindForm('form-operation', fd => {
      if (!fd.amount || num(fd.amount) <= 0 || !fd.sender?.trim() || !fd.recipient?.trim() || !fd.date) { showToast('Заполните сумму, отправителя, получателя и дату', { danger: true }); return; }
      const base = { type: fd.type || 'income', account: fd.account || 'business', amount: num(fd.amount), sender: fd.sender.trim(), recipient: fd.recipient.trim(), date: fd.date, category: fd.category || 'other', clientId: fd.clientId || '', note: (fd.note || '').trim() };
      if (State.pendingDealId) base.dealId = State.pendingDealId;
      if (fd.id) Object.assign(State.data.operations.find(o => o.id === fd.id) || {}, base);
      else State.data.operations.push({ id: uid(), funnelId: State.currentFunnelId, createdAt: Date.now(), ...base });
      if (base.dealId) { const d = dealById(base.dealId); if (d) d.paid = State.data.operations.some(o => o.dealId === d.id && o.type === 'income'); }
      State.pendingDealId = null;
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-operation'));
      refresh();
      showToast(fd.id ? 'Операция обновлена' : 'Операция сохранена — балансы и графики обновлены');
    });

    /* ВОРОНКИ → funnels[] (лимит 3) + активная + селектор */
    bindForm('form-funnel', fd => {
      if (!fd.name?.trim()) { showToast('Укажите название воронки', { danger: true }); return; }
      if (!fd.id && State.data.funnels.length >= 3) { showToast('Лимит: максимум 3 воронки', { danger: true }); return; }
      const base = { name: fd.name.trim(), icon: fd.icon || 'i-pen', color: fd.color || 'blue', description: (fd.description || '').trim() };
      if (fd.id) Object.assign(State.data.funnels.find(f => f.id === fd.id), base);
      else {
        const id = uid();
        State.data.funnels.push({ id, createdAt: Date.now(), ...base });
        State.currentFunnelId = id;
        State.data.ui.currentFunnelId = id;
      }
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-funnel'));
      refresh();
      if (!fd.id) navigate('funnels');
      showToast(fd.id ? 'Воронка обновлена' : `Воронка «${base.name}» создана и активна`);
    });

    /* РАССЫЛКИ → outreach[] (все 20+ полей) */
    bindForm('form-outreach', fd => {
      if (!fd.business?.trim()) { showToast('Укажите название бизнеса', { danger: true }); return; }
      const base = {};
      OUT_FIELDS.forEach(f => base[f[0]] = (fd[f[0]] || '').toString().trim());
      base.channel = fd.channel || 'telegram';
      base.price = num(fd.price);
      if (fd.id) Object.assign(State.data.outreach.find(o => o.id === fd.id), base);
      else State.data.outreach.push({ id: uid(), funnelId: State.currentFunnelId, createdAt: Date.now(), ...base });
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-outreach'));
      refresh();
      if (!fd.id) navigate('outreach');
      showToast(fd.id ? 'Запись обновлена' : 'Запись добавлена в рассылки');
    });

    /* НАСТРОЙКИ СЧЕТОВ */
    bindForm('form-account', () => {
      const target = $('#acc-target').value;
      if (target === 'savings') State.data.accounts.savingsGoal = Math.max(0, num($('#acc-goal').value));
      else State.data.accounts.personalLimit = Math.max(0, num($('#acc-limit').value));
      saveData(LS_KEY, State.data);
      closeOverlay($('#modal-account'));
      refresh();
      showToast('Настройки счёта сохранены');
    });
  }

  /* ─── 23. НАСТРОЙКИ / ЭКСПОРТ / ИМПОРТ ─── */
  function initSettings() {
    $('#btn-export').addEventListener('click', () => {
      downloadFile('fr-crm-backup.json', JSON.stringify(State.data, null, 2), 'application/json');
      showToast('Резервная копия JSON сохранена');
    });
    $('#file-import').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.funnels)) throw new Error('bad structure');
          State.data = normalizeDB(Object.assign(emptyDB(), parsed));
          State.currentFunnelId = State.data.ui.currentFunnelId || State.data.funnels[0]?.id || null;
          persist(); closeAllModals(); renderGlobal(); navigate('home');
          showToast('Данные импортированы');
        } catch (err) { showToast('Файл повреждён или не является базой fr. CRM', { danger: true }); }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    $('#btn-wipe').addEventListener('click', () => {
      askConfirm('Стереть все данные?', 'Все воронки, клиенты, сделки и операции будут удалены без возможности восстановления.', () => {
        State.data = emptyDB(); State.currentFunnelId = null;
        persist(); closeAllModals(); closeDrawers(); renderGlobal(); navigate('home');
        showToast('Данные стёрты. Начнём с чистого листа');
      });
    });
  }

  /* ─── 24. КЛИКИ (делегация) ─── */
  function initClicks() {
    document.addEventListener('click', e => {
      const closer = e.target.closest('[data-close]');
      if (closer) { closeOverlay(closer.closest('.modal, .drawer, .sheet')); return; }
      if (!$('#funnel-menu').hidden && !e.target.closest('#funnel-menu') && !e.target.closest('[data-action="funnel-menu"]')) hidePopover();

      const nav = e.target.closest('[data-nav]');
      if (nav) { navigate(nav.dataset.nav); return; }

      const act = e.target.closest('[data-action]');
      if (act) {
        const a = act.dataset.action;
        if (a === 'funnel-menu') toggleFunnelMenu(act);
        if (a === 'open-search') openModal('modal-search');
        if (a === 'open-modal') openModal(act.dataset.modal, { account: act.dataset.account });
        if (a === 'open-quick') openOverlay('#sheet-quick');
        if (a === 'open-more') openOverlay('#sheet-more');
        if (a === 'start') { const created = ensureFunnel(); renderGlobal(); navigate('home'); showToast(created ? 'Добро пожаловать в fr. CRM' : 'С возвращением'); }
        if (a === 'edit-account') openModal('modal-account', { account: act.dataset.account });
        if (a === 'account-op') openModal('modal-operation', { account: act.dataset.account, type: act.dataset.type });
        if (a === 'goto-finance') { State.fin.account = act.dataset.account || 'business'; navigate('finance'); }
        if (a === 'add-deal') openModal('modal-deal', { stage: act.dataset.stage });
        return;
      }

      const fs = e.target.closest('[data-funnel-switch]');
      if (fs) { switchFunnel(fs.dataset.funnelSwitch); return; }
      const fa = e.target.closest('[data-funnel-activate]');
      if (fa) { switchFunnel(fa.dataset.funnelActivate); renderFunnels(); return; }
      const fo = e.target.closest('[data-funnel-open]');
      if (fo) { State.currentFunnelId = fo.dataset.funnelOpen; State.data.ui.currentFunnelId = State.currentFunnelId; persist(); renderGlobal(); navigate('kanban'); return; }
      const fe = e.target.closest('[data-funnel-edit]');
      if (fe) { openModal('modal-funnel', { funnel: State.data.funnels.find(f => f.id === fe.dataset.funnelEdit) }); return; }
      const fdel = e.target.closest('[data-funnel-del]');
      if (fdel) { deleteFunnel(fdel.dataset.funnelDel); return; }

      const fac = e.target.closest('[data-fin-account]');
      if (fac) { State.fin.account = fac.dataset.finAccount; renderFinance(); return; }
      const fp = e.target.closest('[data-fin-period]');
      if (fp) { State.fin.period = fp.dataset.finPeriod; renderFinance(); return; }
      const ft = e.target.closest('[data-fin-type]');
      if (ft) { State.fin.type = ft.dataset.finType; renderFinance(); return; }
      const oe = e.target.closest('[data-op-edit]');
      if (oe) { openModal('modal-operation', { op: State.data.operations.find(o => o.id === oe.dataset.opEdit) }); return; }
      const od = e.target.closest('[data-op-del]');
      if (od) { const o = State.data.operations.find(x => x.id === od.dataset.opDel); askConfirm('Удалить операцию?', `${o.sender} → ${o.recipient} · ${fmtMoney(o.amount)}`, () => removeWithUndo('Операция удалена', () => { State.data.operations = State.data.operations.filter(x => x.id !== o.id); })); return; }

      const tv = e.target.closest('[data-tasks-view]');
      if (tv) { State.tasks.view = tv.dataset.tasksView; renderTasks(); return; }
      const tc = e.target.closest('[data-task-cx]');
      if (tc) { State.tasks.complexity = tc.dataset.taskCx; renderTasks(); return; }
      const tst = e.target.closest('[data-task-status]');
      if (tst) { State.tasks.status = tst.dataset.taskStatus; renderTasks(); return; }
      if (e.target.closest('#cal-prev')) { const T = State.tasks; T.cursor = T.view === 'month' ? new Date(T.cursor.getFullYear(), T.cursor.getMonth() - 1, 1) : addDays(T.cursor, T.view === 'week' ? -7 : -1); renderTasks(); return; }
      if (e.target.closest('#cal-next')) { const T = State.tasks; T.cursor = T.view === 'month' ? new Date(T.cursor.getFullYear(), T.cursor.getMonth() + 1, 1) : addDays(T.cursor, T.view === 'week' ? 7 : 1); renderTasks(); return; }
      if (e.target.closest('#cal-today')) { State.tasks.cursor = startOfDay(new Date()); renderTasks(); return; }
      const cd = e.target.closest('[data-cal-date]');
      if (cd) { State.tasks.cursor = fromISO(cd.dataset.calDate); renderTasks(); return; }
      const tt = e.target.closest('[data-task-toggle]');
      if (tt) {
        const t = State.data.tasks.find(x => x.id === tt.dataset.taskToggle);
        t.done = !t.done; t.doneAt = t.done ? Date.now() : null;
        persist(); renderTasks(); renderGlobal();
        if (State.currentScreen === 'analytics') renderAnalytics();
        showToast(t.done ? 'Задача выполнена — KPI обновлён' : 'Задача возвращена в работу');
        return;
      }
      const te = e.target.closest('[data-task-edit]');
      if (te) { openModal('modal-task', { task: State.data.tasks.find(x => x.id === te.dataset.taskEdit) }); return; }
      const td = e.target.closest('[data-task-del]');
      if (td) { const t = State.data.tasks.find(x => x.id === td.dataset.taskDel); askConfirm('Удалить задачу?', `«${t.title}»`, () => removeWithUndo('Задача удалена', () => { State.data.tasks = State.data.tasks.filter(x => x.id !== t.id); })); return; }

      const cs = e.target.closest('[data-client-status]');
      if (cs) { State.clients.status = cs.dataset.clientStatus; renderClients(); return; }
      const co = e.target.closest('[data-client-open]');
      if (co) { if (co.dataset.clientOpen) openClientDrawer(co.dataset.clientOpen); return; }
      const ce = e.target.closest('[data-client-edit]');
      if (ce) { openModal('modal-client', { client: clientById(ce.dataset.clientEdit) }); return; }
      const cdel = e.target.closest('[data-client-del]');
      if (cdel) {
        const c = clientById(cdel.dataset.clientDel);
        askConfirm(`Удалить клиента «${c.name}»?`, 'Сделки и платежи останутся, но потеряют привязку к клиенту.', () =>
          removeWithUndo('Клиент удалён', () => {
            State.data.clients = State.data.clients.filter(x => x.id !== c.id);
            ['deals', 'tasks', 'operations'].forEach(k => State.data[k].forEach(x => { if (x.clientId === c.id) x.clientId = ''; }));
          }));
        return;
      }
      const crow = e.target.closest('tr[data-client-id]');
      if (crow && !e.target.closest('a, button')) { openClientDrawer(crow.dataset.clientId); return; }

      if (e.target.closest('#btn-completed')) { State.kanban.showCompleted = !State.kanban.showCompleted; renderKanban(); return; }
      if (e.target.closest('#btn-completed-back')) { State.kanban.showCompleted = false; renderKanban(); return; }
      const dn = e.target.closest('[data-deal-next]');
      if (dn) { const d = dealById(dn.dataset.dealNext); const next = STAGES[STAGES.indexOf(d.stage) + 1]; if (next) moveDeal(d.id, next); return; }
      const dr = e.target.closest('[data-deal-restore]');
      if (dr) { const d = dealById(dr.dataset.dealRestore); d.archived = false; d.completedAt = null; d.stageChangedAt = Date.now(); persist(); renderKanban(); renderGlobal(); showToast('Сделка возвращена на доску'); return; }
      const ddel = e.target.closest('[data-deal-del]');
      if (ddel) { const d = dealById(ddel.dataset.dealDel); askConfirm('Удалить сделку?', `«${d.title}» · ${fmtMoney(d.amount)}`, () => removeWithUndo('Сделка удалена', () => { State.data.deals = State.data.deals.filter(x => x.id !== d.id); })); return; }
      const dcard = e.target.closest('.deal-card');
      if (dcard && !e.target.closest('button')) { openDealDrawer(dcard.dataset.dealId); return; }

      if (e.target.closest('#client-add-deal')) { openModal('modal-deal', { clientId: State.drawer.clientId }); return; }
      if (e.target.closest('#client-add-task')) { openModal('modal-task', { clientId: State.drawer.clientId }); return; }
      if (e.target.closest('#client-add-pay')) { const c = clientById(State.drawer.clientId); openModal('modal-operation', { type: 'income', account: 'business', clientId: c.id, sender: c.name }); return; }
      if (e.target.closest('#client-edit-btn')) { openModal('modal-client', { client: clientById(State.drawer.clientId) }); return; }
      if (e.target.closest('#client-delete-btn')) {
        const c = clientById(State.drawer.clientId);
        askConfirm(`Удалить клиента «${c.name}»?`, 'Сделки и платежи останутся без привязки.', () => {
          closeOverlay($('#drawer-client'));
          removeWithUndo('Клиент удалён', () => {
            State.data.clients = State.data.clients.filter(x => x.id !== c.id);
            ['deals', 'tasks', 'operations'].forEach(k => State.data[k].forEach(x => { if (x.clientId === c.id) x.clientId = ''; }));
          });
        });
        return;
      }
      if (e.target.closest('#client-notes-save')) { const c = clientById(State.drawer.clientId); c.notes = $('#client-notes').value.trim(); persist(); renderClients(); showToast('Заметка сохранена'); return; }
      const cdeal = e.target.closest('[data-client-deal]');
      if (cdeal) { openDealDrawer(cdeal.dataset.clientDeal); return; }

      const dlink = e.target.closest('#deal-client-link');
      if (dlink) { if (dlink.dataset.clientId) openClientDrawer(dlink.dataset.clientId); return; }
      const dstage = e.target.closest('[data-deal-stage]');
      if (dstage) { moveDeal(State.drawer.dealId, dstage.dataset.dealStage); return; }
      if (e.target.closest('#deal-pay-btn')) {
        const d = dealById(State.drawer.dealId);
        const paid = State.data.operations.filter(o => o.dealId === d.id && o.type === 'income').reduce((s, o) => s + num(o.amount), 0);
        openModal('modal-operation', { type: 'income', account: 'business', clientId: d.clientId, sender: clientName(d.clientId), amount: Math.max(0, num(d.amount) - paid) || d.amount, note: d.title, dealId: d.id });
        return;
      }
      if (e.target.closest('#deal-complete-btn')) {
        const d = dealById(State.drawer.dealId);
        d.archived = true; d.completedAt = Date.now(); d.stage = 'completion'; d.stageChangedAt = Date.now();
        closeOverlay($('#drawer-deal')); refresh();
        showToast('Сделка завершена — длительность учтена в аналитике');
        return;
      }
      if (e.target.closest('#deal-edit-btn')) { openModal('modal-deal', { deal: dealById(State.drawer.dealId) }); return; }
      if (e.target.closest('#deal-delete-btn')) {
        const d = dealById(State.drawer.dealId);
        askConfirm('Удалить сделку?', `«${d.title}»`, () => { closeOverlay($('#drawer-deal')); removeWithUndo('Сделка удалена', () => { State.data.deals = State.data.deals.filter(x => x.id !== d.id); }); });
        return;
      }

      const ore = e.target.closest('[data-outreach-edit]');
      if (ore) { openModal('modal-outreach', { row: State.data.outreach.find(o => o.id === ore.dataset.outreachEdit) }); return; }
      const ord = e.target.closest('[data-outreach-del]');
      if (ord) { const o = State.data.outreach.find(x => x.id === ord.dataset.outreachDel); askConfirm('Удалить запись?', `«${o.business}»`, () => removeWithUndo('Запись удалена', () => { State.data.outreach = State.data.outreach.filter(x => x.id !== o.id); })); return; }
      const orow = e.target.closest('tr[data-outreach-id]');
      if (orow && !e.target.closest('a, button')) { openModal('modal-outreach', { row: State.data.outreach.find(o => o.id === orow.dataset.outreachId) }); return; }
      if (e.target.closest('#btn-outreach-csv')) { exportCSV(); return; }

      if (e.target.closest('#btn-report-refresh')) { renderAnalytics(); showToast('Отчёт пересобран из актуальных данных'); return; }
      if (e.target.closest('#btn-report-copy')) {
        const text = State.reportPlain;
        (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => showToast('Отчёт скопирован')).catch(() => {
          const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); showToast('Отчёт скопирован');
        });
        return;
      }
      if (e.target.closest('#btn-report-download')) { downloadFile('fr-crm-report.txt', State.reportPlain, 'text/plain;charset=utf-8'); showToast('Отчёт .txt сохранён'); return; }

      if (e.target.closest('#btn-notifs')) { renderNotifs(); openOverlay('#drawer-notifs'); return; }
      if (e.target.closest('#btn-notifs-read')) { computeNotifs().forEach(n => { if (!State.data.notifsRead.includes(n.id)) State.data.notifsRead.push(n.id); }); persist(); renderGlobal(); renderNotifs(); showToast('Все уведомления прочитаны'); return; }

      if (e.target.closest('#confirm-ok')) { const cb = State.confirmCb; State.confirmCb = null; closeOverlay($('#modal-confirm')); cb && cb(); return; }

      const sr = e.target.closest('[data-sr-type]');
      if (sr) { handleSearchPick(sr.dataset.srType, sr.dataset.srId); return; }
    });
  }

  /* ─── 25. INPUT / CHANGE / KEYBOARD ─── */
  function initInputs() {
    const debouncedRender = debounce((fn) => fn(), 140);
    document.addEventListener('input', e => {
      const id = e.target.id;
      if (id === 'home-search-input') renderSearchResults(e.target.value, $('#home-search-results'), false);
      if (id === 'global-search-input') renderSearchResults(e.target.value, $('#global-search-results'), true);
      if (id === 'fin-search') { State.fin.search = e.target.value; debouncedRender(renderFinance); }
      if (id === 'tasks-search') { State.tasks.search = e.target.value; debouncedRender(renderTasks); }
      if (id === 'clients-search') { State.clients.search = e.target.value; debouncedRender(renderClients); }
      if (id === 'kanban-search') { State.kanban.search = e.target.value; debouncedRender(renderKanban); }
      if (id === 'outreach-search') { State.outreach.search = e.target.value; debouncedRender(renderOutreach); }
    });
    document.addEventListener('change', e => {
      const id = e.target.id;
      if (id === 'theme-toggle') { applyTheme(e.target.checked ? 'dark' : 'light', false); return; }
      if (id === 'tasks-priority') { State.tasks.priority = e.target.value; renderTasks(); }
      if (id === 'ana-period') { State.analytics.period = e.target.value; renderAnalytics(); }
      if (id === 'outreach-status-filter') { State.outreach.status = e.target.value; renderOutreach(); }
      if (id === 'acc-target') syncAccountForm();
      if (id === 'deal-client' && e.target.value === '__new') { State.afterClientCreate = 'deal'; e.target.value = ''; openModal('modal-client'); }
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openModal('modal-search'); return; }
      if (e.key === 'Escape') {
        const modal = $('.modal.is-open'); if (modal) { closeOverlay(modal); return; }
        const sheet = $('.sheet.is-open'); if (sheet) { closeOverlay(sheet); return; }
        const drawer = $('.drawer.is-open'); if (drawer) { closeOverlay(drawer); return; }
        hidePopover();
        $('#home-search-results').hidden = true;
      }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.home-search')) $('#home-search-results').hidden = true; });
  }

  /* ─── 26. ИНИЦИАЛИЗАЦИЯ · отказоустойчивая, формы первыми ─── */
  function init() {
    State.data = getData();
    State.currentFunnelId = State.data.ui.currentFunnelId || State.data.funnels[0]?.id || null;
    if (State.currentFunnelId && !State.data.funnels.some(f => f.id === State.currentFunnelId)) State.currentFunnelId = State.data.funnels[0]?.id || null;

    safe(initTheme, 'theme');
    safe(initForms, 'forms');        // КРИТИЧНО: биндим формы до всего остального
    safe(initClicks, 'clicks');
    safe(initInputs, 'inputs');
    safe(initSettings, 'settings');
    safe(initDragAndDrop, 'dnd');
    safe(initFinanceSwipe, 'swipe');
    safe(initAccountsCarousel, 'carousel');

    safe(renderGlobal, 'global');
    const hash = location.hash.slice(1);
    safe(() => navigate(SCREENS.includes(hash) ? hash : 'home'), 'navigate');

    setInterval(() => { renderGlobal(); if (State.currentScreen === 'home' && State.data.funnels.length) renderHome(); }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();