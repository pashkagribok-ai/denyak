import { icon, CATEGORY_ICONS, ICONS } from './icons.js?v=0.1.6';
import { donutSVG, barsSVG, fmtCompact } from './charts.js?v=0.1.6';
import { api } from './api.js?v=0.1.6';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const PALETTE = [
  '#6366f1', '#8b5cf6', '#a855f7', '#ec4899', '#f43f5e', '#ef4444',
  '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981',
  '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#64748b', '#78716c'
];

const MONTHS_NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

const VIEWS = [
  { id: 'overview', label: 'Обзор', icon: 'grid' },
  { id: 'transactions', label: 'Операции', icon: 'receipt' },
  { id: 'categories', label: 'Категории', icon: 'tag' },
  { id: 'accounts', label: 'Счета', icon: 'wallet' },
  { id: 'family', label: 'Семья', icon: 'users' },
  { id: 'import', label: 'Импорт', icon: 'upload' },
  { id: 'settings', label: 'Настройки', icon: 'sliders' },
  { id: 'feedback', label: 'Обратная связь', icon: 'message-circle' }
];

const state = {
  categories: [],
  accounts: [],
  members: [],
  settings: {},
  balances: {},
  categoryUsage: {},
  accountUsage: {},
  memberUsage: {},
  dataPath: '',
  version: '',
  view: 'overview',
  month: startOfMonth(new Date()),
  period: 'month',
  customFrom: '',
  customTo: '',
  filters: { accountId: '', memberId: '' },
  filtersOpen: false,
  catTab: 'expense',
  catSearch: { expense: '', income: '' },
  txFilters: { type: 'all', categoryId: '', accountId: '', memberId: '', q: '' },
  txAll: [],
  aiItems: null,
  aiReply: '',
  aiRaw: '',
  aiUsedAi: false,
  aiElapsed: '',
  aiBusy: false,
  import: {
    fileId: null, parse: null, mapping: null, preview: null, commit: null,
    busy: false, skipDuplicates: true
  }
};

let renderToken = 0;
let txSwipe = null;
let massSelect = false;
let txDraft = [];
const selectedTx = new Set();
let aiTimer = null;
let updateInterval = null;
let aiAbort = null;
let aiRequestId = '';
let aiLastText = '';
let modalOnClose = null;
let activeCustomSelect = null;
let customMenuId = 0;

/* ------------------------------------------------------------------ */
/*  Dates & money                                                      */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, '0');
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const todayISO = () => iso(new Date());
const parseIsoDate = (value) => {
  const [y, m, d] = String(value).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
const monthStart = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
const addMonths = (date, delta) => new Date(date.getFullYear(), date.getMonth() + delta, 1);
const capitalize = (value) => value ? value[0].toUpperCase() + value.slice(1) : '';
const isMobileLayout = () => window.matchMedia('(max-width: 760px)').matches;
const isStandaloneApp = () => window.matchMedia('(display-mode: standalone)').matches
  || window.matchMedia('(display-mode: fullscreen)').matches
  || window.navigator.standalone === true;

function startOfMonth(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }

function rangeForPeriod() {
  const year = state.month.getFullYear();
  const month = state.month.getMonth();
  if (state.period === 'all') return { from: '', to: '' };
  if (state.period === 'year') return { from: `${year}-01-01`, to: `${year}-12-31` };
  if (state.period === 'custom') {
    return {
      from: state.customFrom || iso(new Date(year, month, 1)),
      to: state.customTo || todayISO()
    };
  }
  return {
    from: iso(new Date(year, month, 1)),
    to: iso(new Date(year, month + 1, 0))
  };
}

function fmtPeriodDate(value) {
  const date = parseIsoDate(value);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

function periodLabel() {
  if (state.period === 'all') return 'За всё время';
  if (state.period === 'year') return String(state.month.getFullYear());
  if (state.period === 'custom') {
    if (!state.customFrom || !state.customTo) return 'Период';
    return `${fmtPeriodDate(state.customFrom)} — ${fmtPeriodDate(state.customTo)}`;
  }
  return `${MONTHS_NOM[state.month.getMonth()]} ${state.month.getFullYear()}`;
}

function fmtDateLong(value) {
  const date = parseIsoDate(value);
  return `${date.getDate()} ${MONTHS_GEN[date.getMonth()]}, ${WEEKDAYS[date.getDay()]}`;
}

function fmtDateShort(value) {
  const date = parseIsoDate(value);
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

function money(value, options = {}) {
  const { sign = false } = options;
  const numeric = Number(value) || 0;
  const abs = Math.abs(numeric);
  const hasCents = Math.round(abs * 100) % 100 !== 0;
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2
  }).format(abs);
  const prefix = numeric === 0 ? '' : sign ? (numeric < 0 ? '−' : '+') : (numeric < 0 ? '−' : '');
  return `${prefix}${formatted} ${state.settings.currency || '₽'}`;
}

function moneyPlain(value) {
  const numeric = Number(value) || 0;
  const abs = Math.abs(numeric);
  const hasCents = Math.round(abs * 100) % 100 !== 0;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2
  }).format(abs);
}

function formatAmountField(input) {
  const raw = input.value;
  const caret = input.selectionStart ?? raw.length;
  const before = raw.slice(0, caret);
  const meaningfulBefore = (before.match(/[\d.,]/g) || []).length;

  const cleaned = raw.replace(/[^\d.,]/g, '');
  const separator = cleaned.search(/[.,]/);
  let integer = separator < 0 ? cleaned : cleaned.slice(0, separator);
  let decimals = separator < 0 ? '' : cleaned.slice(separator + 1).replace(/[.,]/g, '').slice(0, 2);

  integer = integer.replace(/^0+(?=\d)/, '').slice(0, 15);
  if (separator >= 0 && integer === '') integer = '0';
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const formatted = separator >= 0 ? `${grouped},${decimals}` : grouped;

  input.value = formatted;

  let seen = 0;
  let position = formatted.length;
  for (let i = 0; i < formatted.length; i++) {
    if (/[\d,]/.test(formatted[i])) {
      seen++;
      if (seen >= meaningfulBefore) {
        position = i + 1;
        break;
      }
    }
  }
  try { input.setSelectionRange(position, position); } catch { }
}

function parseAmountInput(value) {  if (typeof value === 'number') return value;
  let text = String(value ?? '').trim().toLowerCase().replace(/[\s\u00a0₽$€¥]/g, '');
  if (!text) return 0;
  let multiplier = 1;
  if (/к$|k$/.test(text)) {
    multiplier = 1000;
    text = text.slice(0, -1);
  } else if (/млн|m$/.test(text)) {
    multiplier = 1000000;
    text = text.replace(/млн|m$/, '');
  } else if (/тыс|т$/.test(text)) {
    multiplier = 1000;
    text = text.replace(/тыс|т$/, '');
  }
  text = text.replace(',', '.');
  const number = Number.parseFloat(text);
  if (!Number.isFinite(number)) return 0;
  return Math.round(number * multiplier * 100) / 100;
}

function plural(n, one, few, many) {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

/* ------------------------------------------------------------------ */
/*  Lookups & formatting                                               */
/* ------------------------------------------------------------------ */

const findCategory = (id) => state.categories.find((c) => c.id === id);
const findAccount = (id) => state.accounts.find((a) => a.id === id);
const findMember = (id) => state.members.find((m) => m.id === id);

function hexAlpha(hex, alpha) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return `rgba(148, 163, 184, ${alpha})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function autoColorForName(name) {
  const normalized = String(name || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/[.,;:!?()\[\]{}"'«»„“”]/g, '')
    .trim();
  if (!normalized) return PALETTE[0];

  let hash = 17;
  for (let i = 0; i < normalized.length; i++) {
    hash = (Math.imul(hash, 31) + normalized.charCodeAt(i)) | 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function customIconSvg(innerSvg, extra = '') {
  return `<svg class="ic ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${innerSvg}</svg>`;
}

function composeCustomIcon(mainName, accentName) {
  const main = (ICONS[mainName] || ICONS.tag).join('');
  const accent = accentName ? (ICONS[accentName] || []).join('') : '';
  let svg = `<g transform="scale(0.82)" stroke-width="2.07">${main}</g>`;
  if (accent) {
    svg += `<g transform="translate(16 16) scale(0.33)" stroke-width="5.15">${accent}</g>`;
  }
  return svg;
}

function catChip(category, extra = '') {
  const color = category?.color || '#94a3b8';
  const glyph = category?.iconSvg ? customIconSvg(category.iconSvg) : icon(category?.icon || 'tag');
  return `<span class="cat-chip ${extra}" style="color:${color};background:${hexAlpha(color, 0.13)}">${glyph}</span>`;
}

/* ------------------------------------------------------------------ */
/*  Custom selects                                                     */
/* ------------------------------------------------------------------ */

function enhanceAllSelects(root = document) {
  $$('select:not([data-cs-ready])', root).forEach(enhanceSelect);
}

function enhanceSelect(select) {
  if (select.dataset.csReady) return;
  select.dataset.csReady = '1';

  const wrapper = document.createElement('div');
  wrapper.className = 'cs';
  if (select.classList.contains('select-inline')) wrapper.classList.add('cs-inline');
  if (select.closest('.field.compact')) wrapper.classList.add('cs-compact');
  if (select.closest('.ai-fields')) wrapper.classList.add('cs-xs');

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = `<span class="cs-value"></span>${icon('chevron-down', 'cs-chevron')}`;
  if (select.getAttribute('aria-label')) trigger.setAttribute('aria-label', select.getAttribute('aria-label'));

  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(trigger);
  wrapper.appendChild(select);
  select.classList.add('cs-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    if (activeCustomSelect?.select === select) closeAllCustomSelects();
    else openCustomSelect(select);
  });
  trigger.addEventListener('keydown', (event) => handleCustomSelectKey(event, select, trigger));

  select.addEventListener('change', () => {
    updateCustomSelectTrigger(select);
    if (activeCustomSelect?.select === select) closeAllCustomSelects();
  });

  const observer = new MutationObserver(() => {
    updateCustomSelectTrigger(select);
    if (activeCustomSelect?.select === select) closeAllCustomSelects();
  });
  observer.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected'] });

  updateCustomSelectTrigger(select);
}

function updateCustomSelectTrigger(select) {
  const wrapper = select.closest('.cs');
  if (!wrapper) return;
  const trigger = $('.cs-trigger', wrapper);
  const value = $('.cs-value', wrapper);
  if (!trigger || !value) return;

  const selected = select.options[select.selectedIndex];
  const text = selected ? selected.text.trim() : '';
  value.textContent = text || '—';
  trigger.title = text || '';
  trigger.disabled = select.disabled;
}

function customMenuHTML(select) {
  const optionHTML = (option) => {
    const selected = option.selected;
    const label = option.text.trim() || '—';
    return `<button type="button" class="cs-option ${selected ? 'selected' : ''}" role="option"
      aria-selected="${selected}" data-value="${esc(option.value)}" ${option.disabled ? 'disabled' : ''}
      title="${esc(label)}">${esc(label)}${selected ? `<span class="cs-check">${icon('check')}</span>` : ''}</button>`;
  };

  let html = '';
  for (const child of select.children) {
    if (child.tagName === 'OPTGROUP') {
      html += `<div class="cs-group">${esc(child.label)}</div>`;
      for (const option of child.children) html += optionHTML(option);
    } else if (child.tagName === 'OPTION') {
      html += optionHTML(child);
    }
  }
  return html || '<div class="cs-empty">Нет вариантов</div>';
}

function openCustomSelect(select) {
  closeAllCustomSelects();
  const wrapper = select.closest('.cs');
  const trigger = wrapper?.querySelector('.cs-trigger');
  if (!wrapper || !trigger) return;

  const menu = document.createElement('div');
  menu.className = 'cs-menu';
  menu.id = `cs-menu-${++customMenuId}`;
  menu.setAttribute('role', 'listbox');
  menu.innerHTML = customMenuHTML(select);
  document.body.appendChild(menu);

  const rect = trigger.getBoundingClientRect();
  const width = Math.min(Math.max(rect.width, 170), Math.min(340, window.innerWidth - 16));
  menu.style.width = `${Math.round(width)}px`;
  menu.style.left = '0px';
  menu.style.top = '0px';

  const menuHeight = Math.min(menu.scrollHeight, 300);
  let top = rect.bottom + 6;
  if (top + menuHeight > window.innerHeight - 8) {
    const above = rect.top - menuHeight - 6;
    top = above >= 8 ? above : Math.max(8, window.innerHeight - menuHeight - 8);
  }
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.getBoundingClientRect().width - 8));
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;

  const selectedOption = menu.querySelector('.cs-option.selected') || menu.querySelector('.cs-option:not([disabled])');
  selectedOption?.classList.add('active');

  menu.addEventListener('click', (event) => {
    const option = event.target.closest('.cs-option');
    if (!option || option.disabled) return;
    select.value = option.dataset.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    closeAllCustomSelects();
    if (trigger.isConnected) trigger.focus();
  });

  wrapper.classList.add('open');
  trigger.setAttribute('aria-expanded', 'true');
  trigger.setAttribute('aria-controls', menu.id);
  activeCustomSelect = { select, wrapper, trigger, menu };
}

function closeAllCustomSelects() {
  if (!activeCustomSelect) return false;
  const { wrapper, trigger, menu } = activeCustomSelect;
  wrapper.classList.remove('open');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.removeAttribute('aria-controls');
  menu.remove();
  activeCustomSelect = null;
  return true;
}

function handleCustomSelectKey(event, select, trigger) {
  if (event.key === 'Escape') {
    if (activeCustomSelect) {
      event.preventDefault();
      closeAllCustomSelects();
    }
    return;
  }

  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!activeCustomSelect) {
      openCustomSelect(select);
    } else {
      const active = activeCustomSelect.menu.querySelector('.cs-option.active:not([disabled])');
      if (active) active.click();
    }
    return;
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!activeCustomSelect) openCustomSelect(select);
    if (!activeCustomSelect) return;
    const options = $$('.cs-option:not([disabled])', activeCustomSelect.menu);
    if (!options.length) return;
    let index = options.findIndex((option) => option.classList.contains('active'));
    index = (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options.forEach((option) => option.classList.remove('active'));
    options[index].classList.add('active');
    options[index].scrollIntoView({ block: 'nearest' });
  }
}

function setupCustomSelectObserver() {
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      enhanceAllSelects(document);
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('pointerdown', (event) => {
    if (!activeCustomSelect) return;
    if (event.target.closest('.cs') || event.target.closest('.cs-menu')) return;
    closeAllCustomSelects();
  });

  document.addEventListener('focusin', (event) => {
    if (!activeCustomSelect) return;
    if (event.target.closest('.cs') || event.target.closest('.cs-menu')) return;
    closeAllCustomSelects();
  });

  window.addEventListener('resize', () => closeAllCustomSelects());
  window.addEventListener('scroll', (event) => {
    if (!activeCustomSelect) return;
    if (activeCustomSelect.menu.contains(event.target)) return;
    closeAllCustomSelects();
  }, true);
}

function accountIcon(kind) {
  return kind === 'cash' ? 'banknote' : kind === 'savings' ? 'piggy-bank' : kind === 'other' ? 'wallet' : 'credit-card';
}

function accountKindLabel(kind) {
  return kind === 'cash' ? 'Наличные' : kind === 'savings' ? 'Накопления' : kind === 'other' ? 'Другое' : 'Карта';
}

function categoryOptions(type, selectedId, placeholder = 'Без категории') {
  const list = state.categories
    .filter((c) => !type || c.type === type)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return `<option value="">${esc(placeholder)}</option>` +
    list.map((c) => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}

function allCategoryOptions(selectedId) {
  const expenses = state.categories.filter((c) => c.type === 'expense').sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const incomes = state.categories.filter((c) => c.type === 'income').sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return `<option value="">Все категории</option>` +
    `<optgroup label="Расходы">${expenses.map((c) => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>` +
    `<optgroup label="Доходы">${incomes.map((c) => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`;
}

function accountOptions(selectedId, placeholder = 'Не указан') {
  return `<option value="">${esc(placeholder)}</option>` +
    state.accounts.filter((a) => !a.archived).map((a) =>
      `<option value="${a.id}" ${a.id === selectedId ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
}

function memberOptions(selectedId, placeholder = 'Не указан') {
  return `<option value="">${esc(placeholder)}</option>` +
    state.members.filter((m) => !m.archived).map((m) =>
      `<option value="${m.id}" ${m.id === selectedId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
}

/* ------------------------------------------------------------------ */
/*  Boot                                                              */
/* ------------------------------------------------------------------ */

init();

async function init() {
  bindGlobalEvents();
  setupDrawer();
  setupDrawerSwipe();
  setupTxSwipe();
  setupPullToRefresh();
  setupTopbarAutoHide();
  setupCustomSelectObserver();
  window.addEventListener('hashchange', onRoute);
  $('#ai-launch-ic').innerHTML = icon('sparkles');
  renderNav();
  try {
    await refreshState();
    applyTheme(state.settings.theme || 'light');
    renderNav();
    onRoute();
    startUpdateChecks();
  } catch (error) {
    $('#view').innerHTML = errorState(error.message);
  }
}

async function refreshState() {
  const data = await api.get('/api/state');
  state.categories = data.categories || [];
  state.accounts = data.accounts || [];
  state.members = data.members || [];
  state.settings = data.settings || {};
  try {
    const device = await api.get('/api/device-settings');
    if (device?.settings) state.settings = { ...state.settings, ...device.settings };
    state.hasDeviceSettings = !!device?.device;
  } catch {
    state.hasDeviceSettings = false;
  }
  if (!state.hasDeviceSettings) {
    try {
      const savedTheme = localStorage.getItem('denyak-theme');
      if (savedTheme) state.settings.theme = savedTheme;
    } catch { }
  }
  state.balances = data.balances || {};
  state.categoryUsage = data.categoryUsage || {};
  state.accountUsage = data.accountUsage || {};
  state.memberUsage = data.memberUsage || {};
  state.dataPath = data.dataPath || '';
  state.version = data.version || '';
  updateSideModel();
}

function updateSideModel() {
  const label = $('#side-model');
  if (!label) return;
  const model = activeAiModel() || '';
  label.textContent = state.settings.aiProvider === 'openai'
    ? (model.split('/').pop() || '')
    : model.split(':')[0];
  label.title = model;

  const badge = $('#side-local') || $('.side-local');
  if (!badge) return;
  const cloud = state.settings.aiProvider === 'openai';
  badge.classList.toggle('cloud', cloud);
  badge.innerHTML = `<i></i>${cloud ? 'через API' : 'локально'}`;
  badge.title = cloud
    ? 'Запросы к ИИ идут через выбранный вами API-провайдер. Финансовые данные по-прежнему хранятся на этом компьютере.'
    : 'Все данные хранятся только на этом компьютере';
}

function activeAiModel() {
  return state.settings.aiProvider === 'openai' ? state.settings.apiModel : state.settings.model;
}

function applyTheme(theme) {
  const value = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = value;
  try { localStorage.setItem('denyak-theme', value); } catch (e) { /* ignore */ }
}

const UPDATE_OFF_KEY = 'denyak-no-update-check';

function updatesDisabled() {
  try { return localStorage.getItem(UPDATE_OFF_KEY) === '1'; } catch (e) { return false; }
}

function setUpdatesDisabled(disabled) {
  try {
    if (disabled) localStorage.setItem(UPDATE_OFF_KEY, '1');
    else localStorage.removeItem(UPDATE_OFF_KEY);
  } catch (e) { /* ignore */ }
}

function versionParts(value) {
  return String(value || '0').split('.').map((part) => parseInt(part, 10) || 0);
}

function isNewerVersion(candidate, current) {
  const a = versionParts(candidate);
  const b = versionParts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

function hideUpdateLink() {
  const link = $('#update-link');
  if (link) link.hidden = true;
}

function showUpdateLink(data) {
  const link = $('#update-link');
  if (!link) return;
  link.hidden = false;
  link.href = data.url || 'https://denyak.ru/?utm_source=app&utm_medium=update#download';
  const label = link.querySelector('span');
  if (label) label.textContent = `Доступно обновление ${data.version}`;
  link.title = `Доступно обновление ${data.version}. Открыть страницу загрузки`;
}

async function checkForUpdates() {
  if (updatesDisabled()) {
    hideUpdateLink();
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(`https://denyak.ru/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response.ok) return;
    const data = await response.json();
    if (!data || !data.version) return;
    if (isNewerVersion(data.version, state.version || '0.1.6')) showUpdateLink(data);
    else hideUpdateLink();
  } catch (error) {
    // Офлайн или недоступный сервер — просто считаем, что обновлений нет.
  } finally {
    clearTimeout(timeout);
  }
}

function startUpdateChecks() {
  if (updatesDisabled()) {
    hideUpdateLink();
    return;
  }
  checkForUpdates();
  if (!updateInterval) updateInterval = setInterval(checkForUpdates, 6 * 60 * 60 * 1000);
}

function stopUpdateChecks() {
  if (updateInterval) {
    clearInterval(updateInterval);
    updateInterval = null;
  }
  hideUpdateLink();
}

const FEEDBACK_FORM_ID = '6b1ab56a1f1eb523d261cbaa';
let yaFormsEmbedLoading = false;

function loadYandexFormsEmbed() {
  if (window.__yaFormsEmbedLoaded || yaFormsEmbedLoading) return;
  yaFormsEmbedLoading = true;
  const script = document.createElement('script');
  script.src = 'https://forms.yandex.ru/_static/embed.js';
  script.async = true;
  script.onload = () => { window.__yaFormsEmbedLoaded = true; };
  script.onerror = () => { yaFormsEmbedLoading = false; };
  document.head.appendChild(script);
}

function feedbackUrl() {
  const url = new URL(`https://forms.yandex.ru/u/${FEEDBACK_FORM_ID}/`);
  url.searchParams.set('iframe', '1');
  url.searchParams.set('theme', document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  url.searchParams.set('app_version', state.version || '0.1.6');
  url.searchParams.set('os', 'Windows');
  url.searchParams.set('source', 'app');
  return url.toString();
}

function openFeedback() {
  const src = feedbackUrl();
  const html = `<div class="modal-head">
      <div><h2>Обратная связь</h2><p class="muted">Форма откроется на Яндексе. Не отправляйте номера карт и пароли.</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body feedback-body">
      <div class="feedback-frame">
        <iframe src="${esc(src)}" name="ya-form-${FEEDBACK_FORM_ID}" title="Обратная связь" allow="clipboard-write"></iframe>
      </div>
      <p class="feedback-note">Если форма не загрузилась, <a href="${esc(src)}" target="_blank" rel="noopener">откройте её в браузере</a>. Сообщение и контакт обрабатываются Яндекс Формами.</p>
    </div>`;
  openModal(html, () => loadYandexFormsEmbed(), { wide: true, className: 'feedback-modal' });
}

function renderFeedback() {
  const src = feedbackUrl();
  $('#view').innerHTML = pageHead('Обратная связь', 'Помогите сделать Деняк лучше') + `
    <div class="feedback-page">
      <p class="feedback-lead">Форма откроется на Яндексе. Не отправляйте номера карт, пароли и другие чувствительные данные.</p>
      <div class="feedback-frame feedback-frame-page">
        <iframe src="${esc(src)}" name="ya-form-${FEEDBACK_FORM_ID}" height="1700" title="Обратная связь" allow="clipboard-write"></iframe>
      </div>
      <p class="feedback-note">Если форма не загрузилась, <a href="${esc(src)}" target="_blank" rel="noopener">откройте её в браузере</a>. Сообщение и контакт обрабатываются Яндекс Формами.</p>
    </div>`;
  loadYandexFormsEmbed();
}

function renderNav() {
  const nav = $('#nav');
  if (!nav) return;
  nav.innerHTML = VIEWS.map((view) =>
    `<a class="nav-item ${state.view === view.id ? 'active' : ''}" href="#/${view.id}">
      ${icon(view.icon)}<span>${esc(view.label)}</span>
    </a>`).join('');
  const themeButton = $('#theme-btn');
  if (themeButton) themeButton.innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon');
}

function navigateTo(hash) {
  if (!hash || location.hash === hash) return;
  if (isStandaloneApp()) {
    // В установленном веб-приложении не копим историю: иначе системный
    // свайп «назад/вперёд» уводит на тот же экран и выглядит как баг.
    history.replaceState(null, '', hash);
    onRoute();
    return;
  }
  location.hash = hash;
}

function onRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  state.view = VIEWS.some((v) => v.id === raw) ? raw : 'overview';
  if (massSelect) setMassSelect(false);
  setDrawer(false);
  renderNav();
  window.scrollTo({ top: 0, behavior: 'auto' });
  renderView();
}

function setupDrawer() {
  const backdrop = $('#sidebar-backdrop');
  if (backdrop) backdrop.addEventListener('click', () => setDrawer(false));
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) setDrawer(false);
  });
}

function setDrawer(open) {
  const sidebar = $('.sidebar');
  const backdrop = $('#sidebar-backdrop');
  if (!sidebar || !backdrop) return;
  sidebar.classList.toggle('open', open);
  backdrop.hidden = !open;
  document.body.classList.toggle('drawer-open', open);
}

function setupDrawerSwipe() {
  const sidebar = $('.sidebar');
  const backdrop = $('#sidebar-backdrop');
  if (!sidebar || !backdrop) return;

  const width = () => sidebar.offsetWidth || 264;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  let drag = null;
  let cleanupTimer = 0;
  let clickGuard = 0;

  const clearInline = () => {
    sidebar.style.transition = '';
    sidebar.style.transform = '';
    backdrop.style.transition = '';
    backdrop.style.opacity = '';
    document.body.classList.remove('drawer-dragging');
  };

  document.addEventListener('touchstart', (event) => {
    if (!isMobileLayout() || event.touches.length !== 1) return;
    if (document.body.classList.contains('modal-open') || document.body.classList.contains('lightbox-open')) return;
    const touch = event.touches[0];
    const open = sidebar.classList.contains('open');

    if (open) {
      if (!event.target.closest('.sidebar') && !event.target.closest('#sidebar-backdrop')) return;
    } else {
      if (event.target.closest('.sidebar')) return;
      if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    }

    drag = {
      startX: touch.clientX,
      startY: touch.clientY,
      open,
      active: false,
      dx: 0,
      startedAt: 0,
    };
  }, { passive: true });

  document.addEventListener('touchmove', (event) => {
    if (!drag || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;

    if (!drag.active) {
      const horizontal = drag.open ? dx < -8 : dx > 8;
      if (horizontal && Math.abs(dx) > Math.abs(dy) * 1.2) {
        drag.active = true;
        drag.startedAt = performance.now();
        clearTimeout(cleanupTimer);
        sidebar.style.transition = 'none';
        document.body.classList.add('drawer-dragging');
        if (!drag.open) {
          backdrop.hidden = false;
          backdrop.style.transition = 'none';
          backdrop.style.opacity = '0';
        }
      } else if (Math.abs(dy) > 10) {
        drag = null;
        return;
      }
    }
    if (!drag.active) return;
    if (event.cancelable) event.preventDefault();

    const w = width();
    drag.dx = drag.open
      ? clamp(dx, -w, 0)
      : clamp(dx, 0, w);
    const offset = drag.open ? drag.dx : -w + drag.dx;
    sidebar.style.transform = `translateX(${offset}px)`;
    if (!drag.open) backdrop.style.opacity = String(clamp(drag.dx / w, 0, 1));
  }, { passive: false });

  const finish = () => {
    if (!drag) return;
    const gesture = drag;
    drag = null;
    if (!gesture.active) return;

    const w = width();
    const elapsed = Math.max(1, performance.now() - gesture.startedAt);
    const velocity = gesture.dx / elapsed;
    const open = gesture.open
      ? !(gesture.dx < -w * 0.35 || velocity < -0.45)
      : (gesture.dx > w * 0.35 || velocity > 0.45);

    clickGuard = performance.now();
    clearTimeout(cleanupTimer);
    sidebar.style.transition = '';
    sidebar.style.transform = open ? 'translateX(0)' : 'translateX(-100%)';
    backdrop.style.transition = 'opacity .22s ease';
    backdrop.style.opacity = open ? '1' : '0';
    sidebar.classList.toggle('open', open);
    backdrop.hidden = false;
    document.body.classList.toggle('drawer-open', open);

    cleanupTimer = setTimeout(() => {
      clearInline();
      backdrop.hidden = !open;
    }, 240);
  };

  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', finish, { passive: true });

  document.addEventListener('click', (event) => {
    if (clickGuard && performance.now() - clickGuard < 380) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
}

function setupTxSwipe() {
  document.addEventListener('touchstart', (event) => {
    if (!isMobileLayout() || event.touches.length !== 1) return;
    if (event.target.closest('.tx-swipe-delete')) return;
    const row = event.target.closest('.tx-row');
    if (!row) {
      closeAllSwipes();
      return;
    }
    if (event.target.closest('[data-action="delete-tx"]')) return;

    if (row.classList.contains('swipe-open')) {
      closeSwipe(row);
      txSwipe = { row, suppress: true };
      return;
    }

    closeAllSwipes();
    const touch = event.touches[0];
    txSwipe = { row, startX: touch.clientX, startY: touch.clientY, dx: 0, active: false };
  }, { passive: true });

  document.addEventListener('touchmove', (event) => {
    if (!txSwipe || txSwipe.suppress || !isMobileLayout() || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - txSwipe.startX;
    const dy = touch.clientY - txSwipe.startY;

    if (!txSwipe.active) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        txSwipe.active = true;
        txSwipe.row.classList.add('swiping');
        txSwipe.row.closest('.tx-swipe')?.classList.add('swipe-revealed');
      } else if (Math.abs(dy) > 10) {
        txSwipe = null;
        return;
      }
    }
    if (!txSwipe.active) return;
    if (event.cancelable) event.preventDefault();

    const max = Math.max(92, txSwipe.row.offsetWidth * 0.7);
    const shift = Math.max(-max, Math.min(0, dx));
    txSwipe.dx = shift;
    txSwipe.row.style.transform = `translateX(${shift}px)`;
  }, { passive: false });

  const finish = () => {
    if (!txSwipe) return;
    const swipe = txSwipe;
    txSwipe = null;
    swipe.row.classList.remove('swiping');

    if (swipe.suppress) {
      markJustSwiped(swipe.row);
      return;
    }
    if (!swipe.active) return;

    markJustSwiped(swipe.row);
    if (Math.abs(swipe.dx) > swipe.row.offsetWidth * 0.5) {
      swipe.row.style.transform = '';
      deleteTransaction(swipe.row.dataset.id, true);
      return;
    }
    if (Math.abs(swipe.dx) >= 40) {
      swipe.row.classList.add('swipe-open');
      swipe.row.style.transform = 'translateX(-92px)';
    } else {
      closeSwipe(swipe.row);
    }
  };

  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', finish, { passive: true });

  document.addEventListener('click', (event) => {
    if (event.target.closest('.tx-swipe-delete')) return;
    const row = event.target.closest('.tx-row');
    if (row && row.dataset.justSwiped) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (row && row.classList.contains('swipe-open') && !event.target.closest('[data-action="delete-tx"]')) {
      closeSwipe(row);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!row) closeAllSwipes();
  }, true);

  window.addEventListener('scroll', closeAllSwipes, { passive: true });
}

function markJustSwiped(row) {
  row.dataset.justSwiped = '1';
  setTimeout(() => { delete row.dataset.justSwiped; }, 350);
}

function closeSwipe(row) {
  row.classList.remove('swipe-open');
  row.style.transform = '';
  row.closest('.tx-swipe')?.classList.remove('swipe-revealed');
}

function closeAllSwipes() {
  document.querySelectorAll('.tx-row.swipe-open').forEach(closeSwipe);
}

function setupTopbarAutoHide() {
  let lastY = Math.max(0, window.scrollY);
  let ticking = false;

  const update = () => {
    ticking = false;
    if (!isMobileLayout()) return;
    const bar = $('.topbar');
    if (!bar) return;

    const y = Math.max(0, window.scrollY);
    if (y < 24) {
      bar.classList.remove('topbar-hidden', 'topbar-scrolled');
    } else {
      bar.classList.toggle('topbar-scrolled', y > 8);
      if (y > 64 && y > lastY + 10) bar.classList.add('topbar-hidden');
      else if (y < lastY - 8) bar.classList.remove('topbar-hidden');
    }
    lastY = y;
  };

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
}

function setupPullToRefresh() {
  if (!isMobileLayout()) return;

  const standalone = isStandaloneApp();
  document.documentElement.classList.toggle('standalone', standalone);
  const indicator = $('#ptr');
  const text = $('#ptr-text');
  if (!indicator || !text) return;

  let startY = 0;
  let pulling = false;
  let distance = 0;
  let refreshing = false;

  const reset = () => {
    pulling = false;
    startY = 0;
    distance = 0;
    indicator.classList.remove('visible');
  };

  const surface = document.body;

  surface.addEventListener('touchstart', (event) => {
    if (refreshing || event.touches.length !== 1) return;
    if (window.scrollY > 0) return;
    if (document.body.classList.contains('modal-open') || document.body.classList.contains('drawer-open')) return;
    startY = event.touches[0].clientY;
    pulling = false;
    distance = 0;
  }, { passive: true });

  surface.addEventListener('touchmove', (event) => {
    if (refreshing || !startY || event.touches.length !== 1) return;
    if (window.scrollY > 0) {
      reset();
      return;
    }

    const dy = event.touches[0].clientY - startY;
    if (dy <= 0) {
      if (pulling) reset();
      return;
    }
    if (!pulling && dy > 12) pulling = true;
    if (!pulling) return;

    if (event.cancelable) event.preventDefault();
    distance = Math.min(110, dy * 0.55);
    indicator.classList.add('visible');
    indicator.style.setProperty('--ptr-y', `${8 + distance}px`);
    text.textContent = distance >= 60 ? 'Отпустите, чтобы обновить' : 'Потяните для обновления';
  }, { passive: false });

  const finish = async () => {
    if (!pulling || refreshing) {
      reset();
      return;
    }
    pulling = false;
    startY = 0;

    if (distance < 60) {
      reset();
      return;
    }

    refreshing = true;
    indicator.classList.add('refreshing');
    indicator.style.setProperty('--ptr-y', '8px');
    text.textContent = 'Обновляем…';

    try {
      await refreshState();
      applyTheme(state.settings.theme || 'light');
      renderNav();
      await renderView();
    } catch (error) {
      toast(error.message, 'error');
    }

    await new Promise((resolve) => setTimeout(resolve, 450));
    indicator.classList.remove('refreshing', 'visible');
    text.textContent = 'Потяните для обновления';
    distance = 0;
    refreshing = false;
  };

  surface.addEventListener('touchend', finish, { passive: true });
  surface.addEventListener('touchcancel', finish, { passive: true });
}

async function renderView() {
  const token = ++renderToken;
  closeAllCustomSelects();
  try {
    if (state.view === 'overview') await renderOverview(token);
    else if (state.view === 'transactions') await renderTransactions(token);
    else if (state.view === 'categories') renderCategories();
    else if (state.view === 'accounts') renderAccounts();
    else if (state.view === 'family') renderFamily();
    else if (state.view === 'import') renderImportView();
    else if (state.view === 'settings') await renderSettings();
    else if (state.view === 'feedback') renderFeedback();
    if (token === renderToken) enhanceAllSelects($('#view'));
  } catch (error) {
    if (token === renderToken) {
      $('#view').innerHTML = errorState(error.message);
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Common UI                                                          */
/* ------------------------------------------------------------------ */

function pageHead(title, subtitle, actions = '') {
  return `<header class="topbar">
    <button class="icon-btn menu-btn" data-action="toggle-menu" type="button" title="Меню" aria-label="Открыть меню">${icon('menu')}</button>
    <div class="topbar-title">
      <h1>${esc(title)}</h1>
      ${subtitle ? `<p class="topbar-sub">${subtitle}</p>` : ''}
    </div>
    <button class="icon-btn refresh-btn" data-action="refresh-view" type="button" title="Обновить" aria-label="Обновить данные">${icon('refresh')}</button>
    <div class="topbar-actions">${actions}</div>
  </header>`;
}

function periodToolbar(extra = '') {
  const segment = `<div class="seg seg-sm" role="group" aria-label="Период">
    <button data-action="set-period" data-period="month" class="${state.period === 'month' ? 'active' : ''}">Месяц</button>
    <button data-action="set-period" data-period="year" class="${state.period === 'year' ? 'active' : ''}">Год</button>
    <button data-action="set-period" data-period="all" class="${state.period === 'all' ? 'active' : ''}">Всё</button>
    <button data-action="set-period" data-period="custom" class="${state.period === 'custom' ? 'active' : ''}">Период</button>
  </div>`;
  const shiftDisabled = state.period === 'all' || state.period === 'custom';
  const nav = `<div class="period-nav">
    <button class="icon-btn" data-action="period-prev" title="Предыдущий период" ${shiftDisabled ? 'disabled' : ''}>${icon('chevron-left')}</button>
    <span class="period-label">${esc(periodLabel())}</span>
    <button class="icon-btn" data-action="period-next" title="Следующий период" ${shiftDisabled ? 'disabled' : ''}>${icon('chevron-right')}</button>
  </div>`;
  return `<div class="toolbar">
    <div class="toolbar-left">${segment}${nav}</div>
    ${extra ? `<div class="toolbar-right">${extra}</div>` : ''}
  </div>`;
}

function openCustomPeriod() {
  const current = rangeForPeriod();
  const defaultFrom = state.customFrom || current.from || iso(monthStart(new Date()));
  const defaultTo = state.customTo || current.to || todayISO();

  const html = `<div class="modal-head">
      <div><h2>Произвольный период</h2><p class="muted">Выберите даты — обе включаются в период</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="period-presets">
        <button type="button" class="chip" data-period-preset="today">Сегодня</button>
        <button type="button" class="chip" data-period-preset="7">7 дней</button>
        <button type="button" class="chip" data-period-preset="30">30 дней</button>
        <button type="button" class="chip" data-period-preset="month">Этот месяц</button>
      </div>
      <div class="form-grid">
        <label class="field"><span>С</span><input id="period-from" type="date" value="${esc(defaultFrom)}"></label>
        <label class="field"><span>По</span><input id="period-to" type="date" value="${esc(defaultTo)}"></label>
      </div>
      <div class="form-error" id="period-error"></div>
      <div class="modal-foot">
        <span class="muted small">Включительно</span>
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="button" class="btn btn-primary" id="period-apply">Применить</button>
        </div>
      </div>
    </div>`;

  openModal(html, (root) => {
    const fromInput = $('#period-from', root);
    const toInput = $('#period-to', root);

    $$('[data-period-preset]', root).forEach((button) => {
      button.addEventListener('click', () => {
        const today = new Date();
        const preset = button.dataset.periodPreset;
        let from = today;
        let to = today;
        if (preset === '7') from = addDays(today, -6);
        else if (preset === '30') from = addDays(today, -29);
        else if (preset === 'month') {
          from = monthStart(today);
          to = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        }
        fromInput.value = iso(from);
        toInput.value = iso(to);
      });
    });

    $('#period-apply', root).addEventListener('click', () => {
      const from = fromInput.value;
      const to = toInput.value;
      const error = $('#period-error', root);
      if (!from || !to) {
        error.textContent = 'Выберите обе даты';
        return;
      }
      if (from > to) {
        error.textContent = 'Дата начала не может быть позже даты конца';
        return;
      }
      state.customFrom = from;
      state.customTo = to;
      state.period = 'custom';
      state.month = startOfMonth(parseIsoDate(from));
      closeModal();
      renderView();
      toast('Период выбран', 'ok');
    });
  });
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function errorState(message) {
  return `<div class="state-card">
    <div class="state-icon">${icon('info')}</div>
    <h2>Что-то пошло не так</h2>
    <p>${esc(message)}</p>
    <button class="btn btn-primary" data-action="reload">Попробовать снова</button>
  </div>`;
}

function skeletonOverview() {
  return `<div class="kpis">
    ${Array.from({ length: 4 }).map(() => `<div class="kpi skeleton"><div class="sk sk-line short"></div><div class="sk sk-value"></div><div class="sk sk-line"></div></div>`).join('')}
  </div>
  <div class="grid grid-12">
    <div class="card span-5"><div class="skeleton"><div class="sk sk-line short"></div><div class="sk sk-donut"></div></div></div>
    <div class="card span-7"><div class="skeleton"><div class="sk sk-line short"></div><div class="sk sk-bars"></div></div></div>
  </div>`;
}

function emptyState(title, text, buttons = '') {
  return `<div class="empty">
    <div class="empty-icon">${icon('sparkles')}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${buttons ? `<div class="empty-actions">${buttons}</div>` : ''}
  </div>`;
}

/* ------------------------------------------------------------------ */
/*  Overview                                                          */
/* ------------------------------------------------------------------ */

async function renderOverview(token) {
  const actions = `
    <button class="btn" data-action="open-import">${icon('upload')} Импорт</button>
    <button class="btn" data-action="open-ai">${icon('sparkles')} С ИИ</button>
    <button class="btn btn-primary" data-action="new-tx">${icon('plus')} Операция</button>`;

  const filterExtra = `
    <select class="select-inline" data-dash-filter="accountId" aria-label="Счёт">
      <option value="">Все счета</option>
      ${state.accounts.map((a) => `<option value="${a.id}" ${state.filters.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
    </select>
    <select class="select-inline" data-dash-filter="memberId" aria-label="Член семьи">
      <option value="">Вся семья</option>
      ${state.members.map((m) => `<option value="${m.id}" ${state.filters.memberId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
    </select>`;

  $('#view').innerHTML = pageHead('Обзор', capitalize(periodLabel()), actions) +
    periodToolbar(filterExtra) +
    skeletonOverview();

  const { from, to } = rangeForPeriod();
  const isMobile = isMobileLayout();
  const trendMonths = isMobile ? 3 : 6;
  const trendStart = iso(addMonths(state.month, -(trendMonths - 1)));
  let fetchFrom = from;
  const fetchTo = to;
  if (state.period !== 'all' && (!fetchFrom || trendStart < fetchFrom)) fetchFrom = trendStart;

  const params = new URLSearchParams();
  if (fetchFrom) params.set('from', fetchFrom);
  if (fetchTo) params.set('to', fetchTo);
  if (state.filters.accountId) params.set('accountId', state.filters.accountId);
  if (state.filters.memberId) params.set('memberId', state.filters.memberId);

  const all = await api.get('/api/transactions?' + params.toString());
  if (token !== renderToken) return;

  const txs = all.filter((t) => (!from || t.date >= from) && (!to || t.date <= to));
  const summary = summarize(txs);
  const trend = buildTrend(all, trendMonths);

  const totalBalance = state.filters.accountId
    ? Number(state.balances[state.filters.accountId] || 0)
    : state.accounts.filter((a) => !a.archived).reduce((sum, a) => sum + Number(state.balances[a.id] || 0), 0);
  const accountsTotal = state.accounts
    .filter((a) => !a.archived)
    .reduce((sum, a) => sum + Number(state.balances[a.id] || 0), 0);

  const days = countDays(from, to);
  const avg = summary.expense > 0 ? summary.expense / days : 0;

  const kpis = `<div class="kpis">
    <div class="kpi">
      <div class="kpi-top"><span>Доходы</span><span class="kpi-ic income">${icon('trending-up')}</span></div>
      <div class="kpi-value income">${money(summary.income)}</div>
      <div class="kpi-sub">${summary.incomeCount} ${plural(summary.incomeCount, 'поступление', 'поступления', 'поступлений')}</div>
    </div>
    <div class="kpi">
      <div class="kpi-top"><span>Расходы</span><span class="kpi-ic expense">${icon('cart')}</span></div>
      <div class="kpi-value expense">${money(summary.expense)}</div>
      <div class="kpi-sub">${from ? (summary.expense ? `${money(avg)} в день в среднем` : 'нет расходов') : `${summary.expenseCount} ${plural(summary.expenseCount, 'расход', 'расхода', 'расходов')}`}</div>
    </div>
    <div class="kpi">
      <div class="kpi-top"><span>Баланс периода</span><span class="kpi-ic accent">${icon('wallet')}</span></div>
      <div class="kpi-value ${summary.income - summary.expense < 0 ? 'expense' : 'accent'}">${money(summary.income - summary.expense, { sign: summary.income - summary.expense !== 0 })}</div>
      <div class="kpi-sub">${summary.txCount} ${plural(summary.txCount, 'операция', 'операции', 'операций')}</div>
    </div>
    <div class="kpi">
      <div class="kpi-top"><span>${state.filters.accountId ? 'На счёте' : 'Всего на счетах'}</span><span class="kpi-ic muted">${icon('bank')}</span></div>
      <div class="kpi-value">${money(totalBalance)}</div>
      <div class="kpi-sub">${state.accounts.filter((a) => !a.archived).length} ${plural(state.accounts.filter((a) => !a.archived).length, 'счёт', 'счёта', 'счетов')}</div>
    </div>
  </div>`;

  const cats = [...summary.byCategory.values()].sort((a, b) => b.amount - a.amount);
  const expenseCats = cats.filter((c) => c.type === 'expense');
  const incomeCats = cats.filter((c) => c.type === 'income');
  state.overviewCats = {
    expense: expenseCats,
    income: incomeCats,
    expenseTotal: summary.expense,
    incomeTotal: summary.income
  };

  let content = '';
  if (txs.length === 0) {
    content = emptyState(
      'Здесь пока тихо',
      'Добавьте первую операцию — вручную или просто опишите траты текстом, ИИ всё разберёт.',
      `<button class="btn btn-primary" data-action="open-ai">${icon('sparkles')} Добавить с ИИ</button>
       <button class="btn" data-action="new-tx">${icon('plus')} Вручную</button>`
    );
  } else {
    const donutItems = buildDonutItems(expenseCats);
    content = `<div class="grid grid-12">
    <section class="card span-5">
      <div class="card-head">
        <div><h2>Расходы по категориям</h2><p class="card-sub">${esc(periodLabel())}</p></div>
        <span class="pill">${expenseCats.length} ${plural(expenseCats.length, 'категория', 'категории', 'категорий')}</span>
      </div>
      <div class="donut-layout">
        ${donutSVG(donutItems, 'Расходы', money(summary.expense))}
        <div class="legend">
          ${donutItems.length === 0 ? '<p class="muted small">Расходов за период нет</p>' : donutItems.map((item) => `
            <div class="legend-row">
              <i style="background:${item.color}"></i>
              <span class="legend-name">${esc(item.label)}</span>
              <span class="legend-value">${money(item.value)}</span>
              <span class="legend-pct">${summary.expense ? Math.round(item.value / summary.expense * 100) : 0}%</span>
            </div>`).join('')}
        </div>
      </div>
    </section>

    <section class="card span-7">
      <div class="card-head">
        <div><h2>Доходы и расходы</h2><p class="card-sub">последние ${trendMonths} ${plural(trendMonths, 'месяц', 'месяца', 'месяцев')}</p></div>
        <div class="chart-legend">
          <span><i class="dot income"></i>Доходы</span>
          <span><i class="dot expense"></i>Расходы</span>
        </div>
      </div>
      ${barsSVG(trend, isMobile)}
    </section>

    <section class="card span-7">
      <div class="card-head">
        <div><h2>Итоги по категориям</h2><p class="card-sub">${esc(periodLabel())}</p></div>
        <div class="seg seg-sm">
          <button data-action="cat-tab" data-type="expense" class="${state.catTab === 'expense' ? 'active' : ''}">Расходы</button>
          <button data-action="cat-tab" data-type="income" class="${state.catTab === 'income' ? 'active' : ''}">Доходы</button>
        </div>
      </div>
      <div id="cat-overview-table">${categoryTable(state.catTab === 'expense' ? expenseCats : incomeCats, state.catTab === 'expense' ? summary.expense : summary.income)}</div>
    </section>

    <div class="span-5 stack">
      <section class="card">
        <div class="card-head">
          <div><h2>Счета</h2><p class="card-sub">${money(accountsTotal)} на всех счетах</p></div>
          <button class="icon-btn" data-action="new-account" title="Добавить счёт">${icon('plus')}</button>
        </div>
        <div class="mini-list">
          ${state.accounts.filter((a) => !a.archived).map((account) => `
            <button class="mini-row" data-action="edit-account" data-id="${account.id}">
              <span class="acc-ic" style="color:${account.color};background:${hexAlpha(account.color, 0.13)}">${icon(accountIcon(account.kind))}</span>
              <span class="mini-main"><b>${esc(account.name)}</b><small>${accountKindLabel(account.kind)}</small></span>
              <span class="mini-amount">${money(state.balances[account.id] || 0)}</span>
            </button>`).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div><h2>Расходы по членам семьи</h2></div>
          <button class="icon-btn" data-action="new-member" title="Добавить члена семьи">${icon('plus')}</button>
        </div>
        ${membersBreakdown(summary, summary.expense)}
      </section>
    </div>
  </div>`;
  }

  $('#view').innerHTML = pageHead('Обзор', capitalize(periodLabel()), actions) +
    periodToolbar(filterExtra) + kpis + content;
}

function countDays(from, to) {
  if (!from || !to) return 1;
  const start = parseIsoDate(from);
  const endRaw = parseIsoDate(to);
  const today = new Date();
  const end = endRaw > today && start <= today ? today : endRaw;
  const diff = Math.round((end - start) / 86400000) + 1;
  return Math.max(1, diff);
}

function summarize(txs) {
  const result = {
    income: 0, expense: 0, incomeCount: 0, expenseCount: 0, txCount: txs.length,
    byCategory: new Map(), byMember: new Map()
  };
  for (const tx of txs) {
    if (tx.type === 'transfer') continue;
    if (tx.type === 'income') {
      result.income += Number(tx.amount);
      result.incomeCount++;

      const category = findCategory(tx.categoryId) || {
        id: `none-${tx.type}`, name: 'Без категории', color: '#94a3b8', icon: 'tag', type: 'income'
      };
      let entry = result.byCategory.get(category.id + tx.type);
      if (!entry) {
        entry = { category, type: 'income', amount: 0, count: 0 };
        result.byCategory.set(category.id + tx.type, entry);
      }
      entry.amount += Number(tx.amount);
      entry.count++;
      continue;
    }

    result.expense += Number(tx.amount);
    result.expenseCount++;

    const category = findCategory(tx.categoryId) || {
      id: 'none-expense', name: 'Без категории', color: '#94a3b8', icon: 'tag', type: 'expense'
    };
    let entry = result.byCategory.get(category.id + tx.type);
    if (!entry) {
      entry = { category, type: 'expense', amount: 0, count: 0 };
      result.byCategory.set(category.id + tx.type, entry);
    }
    entry.amount += Number(tx.amount);
    entry.count++;

    const memberId = tx.memberId || 'none';
    let memberEntry = result.byMember.get(memberId);
    if (!memberEntry) {
      memberEntry = { member: findMember(tx.memberId), amount: 0, count: 0 };
      result.byMember.set(memberId, memberEntry);
    }
    memberEntry.amount += Number(tx.amount);
    memberEntry.count++;
  }
  return result;
}

function buildTrend(all, count = 6) {
  const months = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = addMonths(state.month, -i);
    const label = MONTHS_SHORT[date.getMonth()] + (date.getMonth() === 0 ? ` ${String(date.getFullYear()).slice(2)}` : '');
    months.push({ date, label, income: 0, expense: 0 });
  }
  for (const tx of all) {
    if (tx.type === 'transfer') continue;
    const date = parseIsoDate(tx.date);
    const bucket = months.find((m) => m.date.getFullYear() === date.getFullYear() && m.date.getMonth() === date.getMonth());
    if (!bucket) continue;
    if (tx.type === 'income') bucket.income += Number(tx.amount);
    else bucket.expense += Number(tx.amount);
  }
  months.forEach((m) => { m.tip = (value) => money(value); });
  return months;
}

function buildDonutItems(rows) {
  let items = rows.map((row) => ({
    label: row.category.name,
    value: row.amount,
    color: row.category.color,
    tip: money(row.amount)
  }));
  if (items.length > 7) {
    const rest = items.slice(6).reduce((sum, item) => sum + item.value, 0);
    items = items.slice(0, 6);
    items.push({ label: 'Остальное', value: rest, color: '#94a3b8', tip: money(rest) });
  }
  return items;
}

function categoryTable(rows, total) {
  if (!rows.length) {
    return `<div class="empty-small">За выбранный период данных нет</div>`;
  }
  const max = Math.max(...rows.map((row) => row.amount), 1);
  return `<table class="data-table cat-summary-table">
    <thead><tr><th>Категория</th><th class="num ops-col"><span class="ops-long">Операций</span><span class="ops-short">#</span></th><th class="share-col">Доля</th><th class="num">Сумма</th></tr></thead>
    <tbody>
      ${rows.map((row) => `
        <tr>
          <td><div class="cat-cell">${catChip(row.category)}<span>${esc(row.category.name)}</span></div></td>
          <td class="num muted">${row.count}</td>
          <td class="share-col"><span class="bar-track"><i style="width:${Math.max(2, row.amount / max * 100)}%;background:${row.category.color}"></i></span></td>
          <td class="num strong">${money(row.amount)}</td>
        </tr>`).join('')}
    </tbody>
    <tfoot><tr><td>Итого</td><td class="num muted">${rows.reduce((n, row) => n + row.count, 0)}</td><td class="share-col"></td><td class="num strong">${money(total)}</td></tr></tfoot>
  </table>`;
}

function membersBreakdown(summary, totalExpense) {
  const entries = [...summary.byMember.values()].sort((a, b) => b.amount - a.amount);
  if (!state.members.length) {
    return `<div class="empty-small">Добавьте членов семьи, чтобы видеть, кто сколько тратит</div>`;
  }
  if (!entries.length) return `<div class="empty-small">Расходов за период нет</div>`;
  return `<div class="member-list">
    ${entries.map((entry) => {
      const name = entry.member?.name || 'Не указан';
      const color = entry.member?.color || '#94a3b8';
      const share = totalExpense ? Math.round(entry.amount / totalExpense * 100) : 0;
      return `<div class="member-row">
        <span class="avatar" style="color:${color};background:${hexAlpha(color, 0.14)}">${esc(name.slice(0, 1).toUpperCase())}</span>
        <div class="member-main">
          <div class="member-line"><b>${esc(name)}</b><span>${money(entry.amount)}</span></div>
          <div class="bar-track"><i style="width:${share}%;background:${color}"></i></div>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

/* ------------------------------------------------------------------ */
/*  Transactions                                                      */
/* ------------------------------------------------------------------ */

async function renderTransactions(token) {
  const actions = `
    <button class="btn" data-action="export-tx">${icon('download')} Экспорт</button>
    <button class="btn" data-action="open-ai">${icon('sparkles')} С ИИ</button>
    <button class="btn btn-primary" data-action="new-tx">${icon('plus')} Операция</button>`;

  const filtersActive = state.txFilters.type !== 'all' || !!state.txFilters.categoryId ||
    !!state.txFilters.accountId || !!state.txFilters.memberId || !!state.txFilters.q;

  const filters = `
    <button type="button" class="filters-toggle" data-action="toggle-filters">
      ${icon('sliders')} Фильтры ${filtersActive ? '<span class="filters-badge">активны</span>' : ''}
      ${icon('chevron-down', 'filters-chev')}
    </button>
    <div class="filter-grid">
      <label class="field compact"><span>Тип</span>
        <select data-tx-filter="type">
          <option value="all">Все</option>
          <option value="expense" ${state.txFilters.type === 'expense' ? 'selected' : ''}>Расходы</option>
          <option value="income" ${state.txFilters.type === 'income' ? 'selected' : ''}>Доходы</option>
          <option value="transfer" ${state.txFilters.type === 'transfer' ? 'selected' : ''}>Переводы</option>
        </select>
      </label>
      <label class="field compact"><span>Категория</span>
        <select data-tx-filter="categoryId">${allCategoryOptions(state.txFilters.categoryId)}</select>
      </label>
      <label class="field compact"><span>Счёт</span>
        <select data-tx-filter="accountId">
          <option value="">Все счета</option>
          ${state.accounts.map((a) => `<option value="${a.id}" ${state.txFilters.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
        </select>
      </label>
      <label class="field compact"><span>Член семьи</span>
        <select data-tx-filter="memberId">
          <option value="">Вся семья</option>
          ${state.members.map((m) => `<option value="${m.id}" ${state.txFilters.memberId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
        </select>
      </label>
      <label class="field compact search-field"><span>Поиск</span>
        <span class="input-icon">${icon('search')}<input id="tx-search" type="search" placeholder="Комментарий, категория…" value="${esc(state.txFilters.q)}"></span>
      </label>
      <button class="btn btn-ghost reset-filters" data-action="reset-tx-filters">Сбросить</button>
    </div>`;

  $('#view').innerHTML = pageHead('Операции', capitalize(periodLabel()), actions) +
    periodToolbar() +
    `<div class="card filters-card ${state.filtersOpen ? 'open' : ''}">${filters}</div>
     <div id="tx-summary" class="tx-summary"></div>
     <div id="tx-list" class="tx-list">${skeletonRows()}</div>`;

  const { from, to } = rangeForPeriod();
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const data = await api.get('/api/transactions?' + params.toString());
  if (token !== renderToken) return;
  state.txAll = data;
  renderTxList();
  bindTxFilters();
}

function bindTxFilters() {
  $$('[data-tx-filter]').forEach((select) => {
    select.addEventListener('change', () => {
      state.txFilters[select.dataset.txFilter] = select.value;
      renderTxList();
    });
  });
  const search = $('#tx-search');
  if (search) {
    let timer = null;
    search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.txFilters.q = search.value;
        renderTxList();
      }, 140);
    });
  }
}

function txSearchText(tx) {
  const category = findCategory(tx.categoryId)?.name || '';
  const account = findAccount(tx.accountId)?.name || '';
  const toAccount = findAccount(tx.toAccountId)?.name || '';
  const member = findMember(tx.memberId)?.name || '';
  return [tx.comment, category, account, toAccount, member, tx.type, tx.amount].join(' ').toLowerCase();
}

function filteredTx() {
  const f = state.txFilters;
  const needle = f.q.trim().toLowerCase();
  return state.txAll.filter((tx) => {
    if (f.type !== 'all' && tx.type !== f.type) return false;
    if (f.categoryId && tx.categoryId !== f.categoryId) return false;
    if (f.accountId && tx.accountId !== f.accountId && tx.toAccountId !== f.accountId) return false;
    if (f.memberId && tx.memberId !== f.memberId) return false;
    if (needle && !txSearchText(tx).includes(needle)) return false;
    return true;
  });
}

function renderTxList() {
  const list = $('#tx-list');
  if (!list) return;
  const txs = filteredTx();
  if (!txs.length && massSelect) setMassSelect(false);
  if (massSelect) { selectedTx.clear(); updateMassBar(); }
  const summary = summarize(txs);
  const summaryEl = $('#tx-summary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <span><b class="expense">${money(summary.expense)}</b> расходы</span>
      <span><b class="income">${money(summary.income)}</b> доходы</span>
      <span class="muted">${txs.length} ${plural(txs.length, 'операция', 'операции', 'операций')}</span>
      ${txs.length ? `<button type="button" class="btn btn-sm mass-toggle" data-action="mass-toggle">${massSelect ? 'Готово' : 'Выбрать'}</button>` : ''}`;
  }

  if (!txs.length) {
    list.innerHTML = emptyState('Операций не найдено', 'Измените фильтры или добавьте новую операцию.',
      `<button class="btn btn-primary" data-action="new-tx">${icon('plus')} Добавить</button>`);
    return;
  }

  const groups = new Map();
  for (const tx of txs) {
    if (!groups.has(tx.date)) groups.set(tx.date, []);
    groups.get(tx.date).push(tx);
  }
  const dates = [...groups.keys()].sort((a, b) => b.localeCompare(a));

  list.innerHTML = dates.map((date) => {
    const items = groups.get(date).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const expense = items.filter((t) => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount), 0);
    const income = items.filter((t) => t.type === 'income').reduce((sum, t) => sum + Number(t.amount), 0);
    const net = income - expense;
    const showSums = items.length > 1 && (income > 0 || expense > 0);
    const daySum = showSums
      ? `<span class="tx-day-sums">${
        income ? `<span class="tx-sum income"><small>доход</small><b>+${moneyPlain(income)}</b></span>` : ''
      }${
        expense ? `<span class="tx-sum expense"><small>расход</small><b>−${moneyPlain(expense)}</b></span>` : ''
      }${
        income && expense
          ? `<span class="tx-sum total ${net < 0 ? 'expense' : 'income'}"><small>итого</small><b>${net < 0 ? '−' : net > 0 ? '+' : ''}${moneyPlain(Math.abs(net))}</b></span>`
          : ''
      }</span>`
      : '';
    return `<section class="tx-day">
      <div class="tx-day-head">
        <span class="tx-day-date">${fmtDateLong(date)}</span>
        ${daySum}
      </div>
      ${items.map(txRowHTML).join('')}
    </section>`;
  }).join('');
}

function updateMassBar() {
  const count = selectedTx.size;
  const countEl = $('#mass-count');
  if (countEl) countEl.textContent = count;
  const del = $('[data-action="mass-delete"]');
  if (del) del.disabled = count === 0;
}

function setMassSelect(on) {
  massSelect = on;
  document.body.classList.toggle('mass-select', on);
  if (!on) selectedTx.clear();
  const bar = $('#mass-bar');
  if (bar) bar.hidden = !on;
  const btn = $('.mass-toggle');
  if (btn) btn.textContent = on ? 'Готово' : 'Выбрать';
  document.querySelectorAll('.tx-row.selected').forEach((row) => row.classList.remove('selected'));
  document.querySelectorAll('.mass-check').forEach((check) => check.setAttribute('aria-pressed', 'false'));
  updateMassBar();
}

function toggleMassTx(row, id) {
  if (!massSelect || !row || !id) return;
  if (selectedTx.has(id)) selectedTx.delete(id);
  else selectedTx.add(id);
  const isSelected = selectedTx.has(id);
  row.classList.toggle('selected', isSelected);
  const check = row.querySelector('.mass-check');
  if (check) check.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
  updateMassBar();
}

async function massDeleteSelected() {
  const ids = [...selectedTx];
  if (!ids.length) return;
  try {
    await api.post('/api/transactions/bulk-delete', { ids });
    selectedTx.clear();
    setMassSelect(false);
    await refreshState();
    if (state.view === 'transactions') await renderView();
    else renderView();
    toast(`Удалено ${ids.length} ${plural(ids.length, 'операция', 'операции', 'операций')}`, 'ok');
  } catch (error) {
    toast(error.message, 'error');
  }
}

function txRowHTML(tx) {
  const isTransfer = tx.type === 'transfer';
  const category = findCategory(tx.categoryId);
  const account = findAccount(tx.accountId);
  const toAccount = findAccount(tx.toAccountId);
  const member = findMember(tx.memberId);

  const title = isTransfer ? 'Перевод' : (category?.name || 'Без категории');
  const showComment = tx.comment && tx.comment.trim().toLowerCase() !== title.trim().toLowerCase();
  const meta = isTransfer
    ? `${esc(account?.name || '—')} ${icon('chevron-right')} ${esc(toAccount?.name || '—')}`
    : `${esc(account?.name || '—')}${member ? ` · ${esc(member.name)}` : ''}`;
  const amount = isTransfer
    ? `<span class="tx-amount transfer">${moneyPlain(tx.amount)}</span>`
    : `<span class="tx-amount ${tx.type}">${tx.type === 'income' ? '+' : '−'}${moneyPlain(tx.amount)}</span>`;

  return `<div class="tx-swipe">
    <button type="button" class="tx-swipe-delete" data-action="delete-tx" data-id="${tx.id}" aria-label="Удалить операцию">${icon('trash')}<span>Удалить</span></button>
    <div class="tx-row${selectedTx.has(tx.id) ? ' selected' : ''}" data-action="edit-tx" data-id="${tx.id}" role="button" tabindex="0">
      <button type="button" class="mass-check" data-action="mass-check" data-id="${tx.id}" aria-label="Выбрать операцию" aria-pressed="${selectedTx.has(tx.id)}">${icon('check')}</button>
      ${isTransfer
        ? `<span class="cat-chip transfer">${icon('arrow-left-right')}</span>`
        : catChip(category)}
      <div class="tx-main">
        <div class="tx-title">${esc(title)}${showComment ? `<span class="tx-comment">${esc(tx.comment)}</span>` : ''}</div>
        <div class="tx-meta">${meta}</div>
      </div>
      ${amount}
      <button class="icon-btn tx-del" data-action="delete-tx" data-id="${tx.id}" title="Удалить">${icon('trash')}</button>
    </div>
  </div>`;
}

function skeletonRows() {
  return Array.from({ length: 5 }).map(() => `<div class="skeleton tx-skeleton"><span class="sk sk-avatar"></span><div class="sk-lines"><div class="sk sk-line"></div><div class="sk sk-line short"></div></div><div class="sk sk-value small"></div></div>`).join('');
}

/* ------------------------------------------------------------------ */
/*  Categories / accounts / family                                    */
/* ------------------------------------------------------------------ */

function renderCategories() {
  const card = (category) => `
    <button class="tile cat-tile" data-action="edit-category" data-id="${category.id}">
      ${catChip(category, 'lg')}
      <span class="tile-main"><b>${esc(category.name)}</b><small>${state.categoryUsage[category.id] || 0} ${plural(state.categoryUsage[category.id] || 0, 'операция', 'операции', 'операций')}</small></span>
      ${icon('chevron-right', 'tile-arrow')}
    </button>`;
  const addTile = `<button class="tile add-tile" data-action="new-category">${icon('plus')}<span>Новая категория</span></button>`;

  const section = (type, title) => `
    <section class="card section-card">
      <div class="section-head">
        <div><h2>${title}</h2><p id="cat-count-${type}"></p></div>
        <span class="input-icon section-search">${icon('search')}
          <input type="search" data-cat-search="${type}" placeholder="Поиск по ${type === 'expense' ? 'расходам' : 'доходам'}" value="${esc(state.catSearch[type])}">
        </span>
      </div>
      <div class="tile-grid" id="cat-grid-${type}"></div>
    </section>`;

  $('#view').innerHTML = pageHead('Категории', `${state.categories.length} ${plural(state.categories.length, 'категория', 'категории', 'категорий')}`,
    `<button class="btn btn-primary" data-action="new-category">${icon('plus')} Категория</button>`) +
    section('expense', 'Расходы') +
    section('income', 'Доходы');

  const renderGrid = (type) => {
    const grid = $(`#cat-grid-${type}`);
    if (!grid) return;
    const all = state.categories.filter((c) => c.type === type);
    const query = state.catSearch[type].trim().toLowerCase().replace(/ё/g, 'е');
    const list = query
      ? all.filter((c) => [c.name, ...(c.aliases || [])].join(' ').toLowerCase().replace(/ё/g, 'е').includes(query))
      : all;
    grid.innerHTML = (list.length ? list.map(card).join('') : '<div class="empty-small cat-empty">Ничего не найдено</div>') + addTile;
    const count = $(`#cat-count-${type}`);
    if (count) {
      const noun = type === 'expense' ? ['категория', 'категории', 'категорий'] : ['категория', 'категории', 'категорий'];
      count.textContent = query
        ? `${list.length} из ${all.length} ${plural(all.length, ...noun)}`
        : `${all.length} ${plural(all.length, ...noun)}`;
    }
  };

  $$('[data-cat-search]').forEach((input) => {
    const type = input.dataset.catSearch;
    input.addEventListener('input', () => {
      state.catSearch[type] = input.value;
      renderGrid(type);
    });
  });

  renderGrid('expense');
  renderGrid('income');
}

function renderAccounts() {
  const accounts = state.accounts.filter((a) => !a.archived);
  const total = accounts.reduce((sum, a) => sum + Number(state.balances[a.id] || 0), 0);
  const cards = accounts.map((account) => `
    <button class="tile account-tile" data-action="edit-account" data-id="${account.id}">
      <span class="account-top">
        <span class="acc-ic lg" style="color:${account.color};background:${hexAlpha(account.color, 0.13)}">${icon(accountIcon(account.kind))}</span>
        ${icon('pencil', 'tile-arrow')}
      </span>
      <span class="tile-main"><b>${esc(account.name)}</b><small>${accountKindLabel(account.kind)} · ${state.accountUsage[account.id] || 0} ${plural(state.accountUsage[account.id] || 0, 'операция', 'операции', 'операций')}</small></span>
      <span class="account-balance">${money(state.balances[account.id] || 0)}</span>
      <span class="account-note">начальный остаток ${money(account.initialBalance)}</span>
    </button>`).join('');

  $('#view').innerHTML = pageHead('Счета', `Всего ${money(total)}`,
    `<button class="btn btn-primary" data-action="new-account">${icon('plus')} Счёт</button>`) +
    `<section class="card section-card">
      <div class="section-head"><div><h2>Мои счета</h2><p>Баланс считается по всем операциям</p></div><span class="pill strong">${money(total)}</span></div>
      <div class="tile-grid">${cards}
        <button class="tile add-tile" data-action="new-account">${icon('plus')}<span>Новый счёт</span></button>
      </div>
    </section>`;
}

function renderFamily() {
  const members = state.members.filter((m) => !m.archived);
  const cards = members.map((member) => `
    <button class="tile member-tile" data-action="edit-member" data-id="${member.id}">
      <span class="avatar lg" style="color:${member.color};background:${hexAlpha(member.color, 0.14)}">${esc(member.name.slice(0, 1).toUpperCase())}</span>
      <span class="tile-main"><b>${esc(member.name)}</b><small>${state.memberUsage[member.id] || 0} ${plural(state.memberUsage[member.id] || 0, 'операция', 'операции', 'операций')}</small></span>
      ${icon('pencil', 'tile-arrow')}
    </button>`).join('');

  $('#view').innerHTML = pageHead('Семья', `${members.length} ${plural(members.length, 'участник', 'участника', 'участников')}`,
    `<button class="btn btn-primary" data-action="new-member">${icon('plus')} Участник</button>`) +
    `<section class="card section-card">
      <div class="section-head"><div><h2>Члены семьи</h2><p>Можно указывать в операциях, чтобы видеть, кто сколько тратит</p></div></div>
      <div class="tile-grid">${cards}
        <button class="tile add-tile" data-action="new-member">${icon('plus')}<span>Добавить</span></button>
      </div>
    </section>
    <div class="info-note">${icon('info')} Это необязательно. Если ведёте общий бюджет, можно оставить одного участника.</div>`;
}

/* ------------------------------------------------------------------ */
/*  Import                                                            */
/* ------------------------------------------------------------------ */

function resetImport() {
  state.import = { fileId: null, parse: null, mapping: null, preview: null, commit: null, busy: false, skipDuplicates: true };
}

function renderImportView() {
  const imp = state.import;
  const actions = imp.fileId
    ? `<button class="btn" data-action="import-reset">${icon('x')} Сбросить</button>`
    : '';

  let content = '';

  if (imp.commit) {
    content = `<div class="card success-card">
      <div class="success-icon">${icon('check')}</div>
      <h2>Импорт завершён</h2>
      <p>Добавлено <b>${imp.commit.added}</b> ${plural(imp.commit.added, 'операция', 'операции', 'операций')}${imp.commit.createdCategories ? `, создано ${imp.commit.createdCategories} ${plural(imp.commit.createdCategories, 'категория', 'категории', 'категорий')}` : ''}${imp.commit.skippedDuplicates ? `. Пропущено дубликатов: ${imp.commit.skippedDuplicates}` : ''}.</p>
      <div class="success-actions">
        <a class="btn btn-primary" href="#/transactions">${icon('receipt')} Открыть операции</a>
        <button class="btn" data-action="import-reset">Импортировать ещё</button>
      </div>
    </div>`;
  } else if (imp.busy) {
    content = `<div class="card state-card small-state"><span class="spinner"></span><p>Читаю файл…</p></div>`;
  } else if (!imp.parse) {
    content = `<div class="dropzone" data-drop tabindex="0" role="button">
      <input type="file" id="imp-file" accept=".xlsx,.xlsm,.csv,.txt" hidden>
      <span class="dropzone-icon">${icon('upload')}</span>
      <h2>Перетащите Excel или CSV</h2>
      <p>Подойдёт выгрузка из банка или ваша таблица. Колонки можно сопоставить вручную.</p>
      <span class="btn">Выбрать файл</span>
      <small>XLSX, CSV · до 30 МБ</small>
    </div>
    <div class="import-tips">
      <div class="tip-card">${icon('check')}<span>Дата, сумма, категория, комментарий, счёт и член семьи определяются автоматически</span></div>
      <div class="tip-card">${icon('check')}<span>Новые категории создадутся сами, а дубликаты можно пропустить</span></div>
      <div class="tip-card">${icon('download')}<button class="link-btn" data-action="download-template">Скачать пример CSV</button></div>
    </div>`;
  } else {
    content = renderImportMapping();
  }

  $('#view').innerHTML = pageHead('Импорт', 'Excel или CSV', actions) + content;
  bindImport();
  enhanceAllSelects($('#view'));
}

function renderImportMapping() {
  const imp = state.import;
  const parse = imp.parse;
  const m = imp.mapping;
  const mode = (m.income >= 0 || m.expense >= 0) ? 'separate' : 'single';

  const columnOptions = (selected, none = true) =>
    `${none ? '<option value="-1">— не использовать —</option>' : ''}` +
    parse.columns.map((c) =>
      `<option value="${c.index}" ${Number(selected) === c.index ? 'selected' : ''}>${c.letter} · ${esc(c.header)}</option>`).join('');

  const rawRows = parse.rows.slice(0, 5);
  const rawTable = `<details class="raw-preview">
    <summary>Показать первые строки файла</summary>
    <div class="table-scroll">
      <table class="data-table raw-table">
        <thead><tr>${parse.columns.map((c) => `<th>${esc(c.header)}</th>`).join('')}</tr></thead>
        <tbody>${rawRows.map((row) => `<tr>${parse.columns.map((c) => `<td>${esc(row[c.index] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
  </details>`;

  return `<div class="card import-file-card">
    <div class="file-summary">
      <span class="file-icon">${icon('package')}</span>
      <div><b>${esc(parse.fileName)}</b><small>${parse.totalRows} ${plural(parse.totalRows, 'строка', 'строки', 'строк')} · ${esc(parse.sheetName)}${parse.headerRow >= 0 ? ` · заголовки в строке ${parse.headerRow + 1}` : ''}</small></div>
      <button class="btn btn-sm" data-action="import-reset">Другой файл</button>
    </div>
    ${parse.note ? `<div class="inline-warning">${icon('info')} ${esc(parse.note)}</div>` : ''}
  </div>

  <div class="grid grid-12 import-grid">
    <section class="card span-7">
      <div class="card-head"><div><h2>Сопоставление колонок</h2><p class="card-sub">Проверьте, что где находится</p></div></div>
      <div class="form-grid">
        <label class="field"><span>Дата <em>*</em></span><select data-map="date">${columnOptions(m.date, false)}</select></label>
        <label class="field"><span>Тип операции</span><select data-map="type">${columnOptions(m.type)}</select></label>

        <div class="field span-2">
          <span>Сумма</span>
          <div class="seg seg-sm import-mode">
            <button type="button" data-action="import-mode" data-mode="single" class="${mode === 'single' ? 'active' : ''}">Одна колонка</button>
            <button type="button" data-action="import-mode" data-mode="separate" class="${mode === 'separate' ? 'active' : ''}">Доход и расход отдельно</button>
          </div>
        </div>

        ${mode === 'single' ? `
          <label class="field"><span>Колонка суммы</span><select data-map="amount">${columnOptions(m.amount)}</select></label>
          <label class="field"><span>Как читать знак</span>
            <select data-sign-select>
              <option value="negativeExpense" ${m.signConvention === 'negativeExpense' ? 'selected' : ''}>Минус — расход, плюс — доход</option>
              <option value="positiveExpense" ${m.signConvention === 'positiveExpense' ? 'selected' : ''}>Плюс — расход, минус — доход</option>
            </select>
          </label>` : `
          <label class="field"><span>Колонка доходов</span><select data-map="income">${columnOptions(m.income)}</select></label>
          <label class="field"><span>Колонка расходов</span><select data-map="expense">${columnOptions(m.expense)}</select></label>`}

        <label class="field"><span>Категория</span><select data-map="category">${columnOptions(m.category)}</select></label>
        <label class="field"><span>Комментарий</span><select data-map="comment">${columnOptions(m.comment)}</select></label>
        <label class="field"><span>Счёт</span><select data-map="account">${columnOptions(m.account)}</select></label>
        <label class="field"><span>Член семьи</span><select data-map="member">${columnOptions(m.member)}</select></label>
        <label class="field"><span>Категория по умолчанию</span><input id="imp-default-cat" type="text" maxlength="40" value="${esc(m.defaultCategory || 'Импорт')}" placeholder="Импорт"></label>
        <label class="check-field"><input type="checkbox" id="imp-skip-dupes" ${state.import.skipDuplicates ? 'checked' : ''}><span>Пропускать дубликаты</span></label>
      </div>
      ${rawTable}
      <div class="import-actions">
        <button class="btn btn-primary" data-action="import-preview">${icon('search')} Проверить данные</button>
        <span class="muted small">Ничего не изменится, пока вы не нажмёте «Импортировать».</span>
      </div>
    </section>

    <aside class="card span-5 import-aside">
      <h2>Как это работает</h2>
      <ol class="steps">
        <li>Находим строку заголовков и типы колонок.</li>
        <li>Читаем даты, суммы и названия категорий.</li>
        <li>Показываем предпросмотр и ошибки.</li>
        <li>Добавляем операции в журнал.</li>
      </ol>
      <div class="info-note small">${icon('info')} Переводы между счетами при импорте пропускаются. Если суммы в двух колонках — включите «Доход и расход отдельно».</div>
    </aside>
  </div>

  <div id="import-preview">${state.import.preview ? renderImportPreviewHTML() : '<div class="card preview-hint">Нажмите «Проверить данные», чтобы увидеть предпросмотр.</div>'}</div>`;
}

function renderImportPreviewHTML() {
  const preview = state.import.preview;
  if (!preview) return '';
  const items = preview.items || [];
  return `<section class="card preview-card">
    <div class="card-head">
      <div><h2>Предпросмотр</h2><p class="card-sub">${preview.validRows} из ${preview.totalRows} строк готовы к импорту</p></div>
      <div class="preview-kpis">
        <span class="pill income">+${money(preview.income)}</span>
        <span class="pill expense">−${money(preview.expense)}</span>
      </div>
    </div>

    ${preview.warnings?.length ? `<div class="inline-warning">${icon('info')} ${preview.warnings.map(esc).join('<br>')}</div>` : ''}
    ${preview.categoriesToCreate?.length ? `<div class="create-cats"><span>Будут созданы категории:</span>${preview.categoriesToCreate.map((c) => `<span class="pill soft">${esc(c.name)}</span>`).join('')}</div>` : ''}

    ${items.length ? `<div class="table-scroll preview-table">
      <table class="data-table">
        <thead><tr><th>Строка</th><th>Дата</th><th>Тип</th><th>Категория</th><th>Счёт</th><th>Член</th><th>Комментарий</th><th class="num">Сумма</th></tr></thead>
        <tbody>${items.map((item) => `
          <tr>
            <td class="muted">${item.row}</td>
            <td>${esc(fmtDateShort(item.date))}</td>
            <td><span class="type-badge ${item.type}">${item.type === 'income' ? 'Доход' : 'Расход'}</span></td>
            <td>${esc(item.categoryName || '—')}${item.categoryId ? '' : ' <span class="pill tiny">новая</span>'}</td>
            <td>${esc(item.accountName || '—')}</td>
            <td>${esc(item.memberName || '—')}</td>
            <td class="muted">${esc(item.comment || '')}</td>
            <td class="num strong ${item.type}">${item.type === 'income' ? '+' : '−'}${moneyPlain(item.amount)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>` : `<div class="empty-small">Нет строк, которые можно импортировать.</div>`}

    ${preview.errors?.length ? `<div class="errors-list">
      <div class="errors-head">${icon('info')} Ошибки: ${preview.errors.length}${preview.totalRows > preview.errors.length ? '+' : ''}</div>
      ${preview.errors.map((e) => `<div class="error-row"><span>Строка ${e.row}</span>${esc(e.message)}</div>`).join('')}
    </div>` : ''}

    <div class="preview-actions">
      <button class="btn btn-primary" data-action="import-commit" ${preview.validRows === 0 ? 'disabled' : ''}>
        ${icon('check')} Импортировать ${preview.validRows} ${plural(preview.validRows, 'операцию', 'операции', 'операций')}
      </button>
      <span class="muted small">${preview.errors?.length ? 'Строки с ошибками будут пропущены.' : 'Можно изменить сопоставление и проверить снова.'}</span>
    </div>
  </section>`;
}

function bindImport() {
  const dropzone = $('[data-drop]');
  const fileInput = $('#imp-file');
  if (dropzone && fileInput) {
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) uploadImport(fileInput.files[0]);
    });
    dropzone.addEventListener('dragover', (event) => { event.preventDefault(); dropzone.classList.add('drag'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
    dropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      dropzone.classList.remove('drag');
      if (event.dataTransfer.files && event.dataTransfer.files[0]) uploadImport(event.dataTransfer.files[0]);
    });
  }

  if (state.import.parse) {
    $$('[data-map]').forEach((select) => {
      select.addEventListener('change', updateImportMapping);
    });
    $$('[data-sign-select]').forEach((select) => select.addEventListener('change', updateImportMapping));
    const defaultCategory = $('#imp-default-cat');
    if (defaultCategory) defaultCategory.addEventListener('input', updateImportMapping);
    const skip = $('#imp-skip-dupes');
    if (skip) skip.addEventListener('change', () => { state.import.skipDuplicates = skip.checked; });
  }
}

async function uploadImport(file) {
  state.import = {
    fileId: null, parse: null, mapping: null, preview: null, commit: null,
    busy: true, skipDuplicates: true
  };
  renderImportView();
  try {
    const parse = await api.upload('/api/import/parse', file);
    state.import = {
      fileId: parse.fileId,
      parse,
      mapping: { ...parse.suggested },
      preview: null,
      commit: null,
      busy: false,
      skipDuplicates: true
    };
    renderImportView();
  } catch (error) {
    state.import.busy = false;
    renderImportView();
    toast(error.message, 'error');
  }
}

function updateImportMapping() {
  const imp = state.import;
  if (!imp.parse || !imp.mapping) return;
  $$('[data-map]').forEach((select) => {
    imp.mapping[select.dataset.map] = Number(select.value);
  });
  const sign = $('[data-sign-select]');
  if (sign) imp.mapping.signConvention = sign.value;
  const defaultCategory = $('#imp-default-cat');
  if (defaultCategory) imp.mapping.defaultCategory = defaultCategory.value.trim() || 'Импорт';
  const skip = $('#imp-skip-dupes');
  if (skip) imp.skipDuplicates = skip.checked;

  if (imp.preview) {
    imp.preview = null;
    const container = $('#import-preview');
    if (container) container.innerHTML = '<div class="card preview-hint">Настройки изменились. Нажмите «Проверить данные» ещё раз.</div>';
  }
}

async function previewImport() {
  const imp = state.import;
  if (!imp.fileId || !imp.parse) return;
  updateImportMapping();
  const mapping = { ...imp.mapping, headerRow: imp.parse.headerRow };
  if (Number(mapping.date) < 0) return toast('Выберите колонку с датой', 'error');
  const separate = Number(mapping.income) >= 0 || Number(mapping.expense) >= 0;
  if (!separate && Number(mapping.amount) < 0) return toast('Выберите колонку с суммой', 'error');
  if (separate && Number(mapping.income) < 0 && Number(mapping.expense) < 0) return toast('Выберите колонку доходов или расходов', 'error');

  const button = $('[data-action="import-preview"]');
  if (button) { button.disabled = true; button.innerHTML = '<span class="spinner small"></span> Проверяю…'; }
  try {
    const preview = await api.post('/api/import/preview', { fileId: imp.fileId, mapping });
    imp.mapping = mapping;
    imp.preview = preview;
    const container = $('#import-preview');
    if (container) container.innerHTML = renderImportPreviewHTML();
    container?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    if (button) { button.disabled = false; button.innerHTML = `${icon('search')} Проверить данные`; }
  }
}

async function commitImport() {
  const imp = state.import;
  if (!imp.fileId || !imp.mapping) return;
  const button = $('[data-action="import-commit"]');
  if (button) { button.disabled = true; button.innerHTML = '<span class="spinner small"></span> Импортирую…'; }
  try {
    const result = await api.post('/api/import/commit', {
      fileId: imp.fileId,
      mapping: { ...imp.mapping, headerRow: imp.parse.headerRow },
      skipDuplicates: imp.skipDuplicates
    });
    imp.commit = result;
    imp.preview = null;
    await refreshState();
    renderNav();
    renderImportView();
    toast(`Импортировано ${result.added} ${plural(result.added, 'операция', 'операции', 'операций')}`, 'ok');
  } catch (error) {
    toast(error.message, 'error');
    if (button) { button.disabled = false; button.innerHTML = `${icon('check')} Импортировать`; }
  }
}

function downloadTemplate() {
  const rows = [
    ['Дата', 'Тип', 'Категория', 'Сумма', 'Счёт', 'Член семьи', 'Комментарий'],
    ['01.12.2026', 'Расход', 'Продукты', '2450', 'Основная карта', 'Я', 'Пятёрочка'],
    ['02.12.2026', 'Расход', 'Кафе и рестораны', '890', 'Основная карта', 'Я', 'Обед'],
    ['05.12.2026', 'Доход', 'Зарплата', '120000', 'Основная карта', 'Я', '']
  ];
  const text = '\uFEFF' + rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  downloadBlob(text, 'denyak-import-example.csv', 'text/csv;charset=utf-8');
}

/* ------------------------------------------------------------------ */
/*  Settings                                                          */
/* ------------------------------------------------------------------ */

function lanSettingsCard(network) {
  const link = network?.primary || '';
  const links = network?.links || [];
  const isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const online = !!link;
  const alt = links.length > 1
    ? `<details class="lan-alt"><summary>Другие адреса этого компьютера</summary>${links.map((item) => `<code>${esc(item)}</code>`).join('')}</details>`
    : '';

  const steps = `<ol class="lan-steps">
    <li>Телефон и компьютер — в одной Wi-Fi сети, не в гостевой.</li>
    <li>При первом запуске Windows спросит про доступ к сети — разрешите для частных сетей.</li>
    <li>Если сеть помечена как общедоступная, Windows блокирует подключения — смените профиль на «Частная».</li>
    <li>Компьютер включён, приложение запущено.</li>
  </ol>`;

  return `<section class="card settings-card wide" id="lan-card">
    <div class="card-head">
      <div><h2>Доступ с телефона и других устройств</h2><p class="card-sub">QR-код или ссылка для телефона и компьютеров в той же сети</p></div>
      <span class="status-dot"><i class="${online ? 'ok' : 'warn'}"></i>${online ? 'доступен' : 'нет сети'}</span>
    </div>
    ${online ? `
      <div class="lan-box">
        <div class="lan-qr">
          <img src="/api/network/qr.png?ts=${Date.now()}" alt="QR-код для подключения с телефона">
          <small>Наведите камеру телефона</small>
        </div>
        <div class="lan-info">
          <label class="field"><span>Ссылка для телефона</span>
            <div class="lan-link-row">
              <input id="lan-link" type="text" readonly value="${esc(link)}">
              <button class="btn btn-sm" data-action="copy-lan-link">${icon('copy')} Скопировать</button>
            </div>
          </label>
          ${steps}
          ${alt}
          <div class="lan-note">Ссылка содержит код доступа ко всему бюджету. Не пересылайте её посторонним. Если IP компьютера изменился, обновите страницу и отсканируйте новый QR.</div>
          <details class="lan-help">
            <summary>Если телефон не открывает ссылку</summary>
            <ol>
              <li>Проверьте, что сеть в Windows — «Частная»: Параметры → Сеть и Интернет → Свойства сети.</li>
              <li>Разрешите <b>Denyak.exe</b> в брандмауэре: Брандмауэр Защитника Windows → Разрешить приложению доступ → Частные сети.</li>
              <li>Wi-Fi не должен быть гостевым, а на роутере — включена изоляция клиентов.</li>
              <li>Если IP компьютера изменился, обновите страницу настроек и QR-код.</li>
              <li>Яндекс.Браузер иногда сам подставляет <code>https://</code>. Введите адрес с <code>http://</code> или отключите «Всегда использовать HTTPS» для этого сайта.</li>
            </ol>
          </details>
          ${isLocal ? `<div class="lan-actions"><button class="btn btn-sm" data-action="rotate-lan-token">Обновить код доступа</button></div>` : ''}
        </div>
      </div>`
    : `<div class="lan-offline">Не удалось найти сетевой адрес. Подключите компьютер к Wi-Fi или Ethernet и обновите страницу.</div>${steps}`}
  </section>`;
}

async function renderSettings() {
  const settings = state.settings;
  const theme = document.documentElement.dataset.theme;
  let network = null;
  try { network = await api.get('/api/network'); } catch { }

  $('#view').innerHTML = pageHead('Настройки', 'Тема, валюта и умолчания сохраняются отдельно для каждого устройства') + `
    <div class="settings-grid">
      <section class="card settings-card">
        <div class="card-head"><div><h2>Внешний вид</h2><p class="card-sub">Тема интерфейса</p></div></div>
        <div class="theme-picker">
          <button class="theme-card ${theme !== 'dark' ? 'active' : ''}" data-action="set-theme" data-theme="light">
            <span class="theme-preview light"><i></i><i></i><i></i></span>
            <span>${icon('sun')} Светлая</span>
          </button>
          <button class="theme-card ${theme === 'dark' ? 'active' : ''}" data-action="set-theme" data-theme="dark">
            <span class="theme-preview dark"><i></i><i></i><i></i></span>
            <span>${icon('moon')} Тёмная</span>
          </button>
        </div>
      </section>

      <section class="card settings-card">
        <div class="card-head"><div><h2>Основное</h2><p class="card-sub">Валюта и значения по умолчанию</p></div></div>
        <div class="form-grid">
          <label class="field"><span>Символ валюты</span><input id="set-currency" data-setting="currency" type="text" maxlength="6" value="${esc(settings.currency || '₽')}"></label>
          <label class="field"><span>Счёт по умолчанию</span>
            <select data-setting="defaultAccountId">
              ${state.accounts.map((a) => `<option value="${a.id}" ${settings.defaultAccountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>Член семьи по умолчанию</span>
            <select data-setting="defaultMemberId">
              <option value="">Не указывать</option>
              ${state.members.map((m) => `<option value="${m.id}" ${settings.defaultMemberId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
            </select>
          </label>
        </div>
      </section>

      <section class="card settings-card wide" id="updates-card">
        <div class="card-head"><div><h2>Обновления</h2><p class="card-sub">Проверка новых версий в фоне</p></div></div>
        <label class="check-field">
          <input type="checkbox" id="set-no-updates" ${updatesDisabled() ? 'checked' : ''}>
          <span>Не проверять обновления</span>
        </label>
        <p class="muted small">Если интернета нет, приложение просто ничего не показывает.</p>
      </section>

      <section class="card settings-card wide" id="ai-settings-card">
        <div class="card-head">
          <div><h2>ИИ для ввода операций</h2><p class="card-sub">Локальная Ollama или свой API — выбор для этого устройства</p></div>
          <span class="status-dot" id="ai-status"><i></i>проверить</span>
        </div>

        <button type="button" class="ai-guide-banner" data-action="open-ai-guide">
          <span class="ai-guide-ico">${icon('graduation-cap')}</span>
          <span class="ai-guide-copy"><b>Впервые подключаете ИИ?</b><small>Инструкция с картинками: локальная модель или свой API — за 5 минут</small></span>
          <span class="ai-guide-chev">${icon('chevron-right')}</span>
        </button>

        <div class="ai-provider-tabs">
          <button type="button" class="ai-provider-card ${(settings.aiProvider || 'ollama') === 'ollama' ? 'active' : ''}" data-action="set-ai-provider" data-provider="ollama">
            <span class="ai-provider-icon">${icon('laptop')}</span>
            <span class="ai-provider-text"><b>Локальная Ollama</b><small>Бесплатно, данные не уходят в интернет</small></span>
          </button>
          <button type="button" class="ai-provider-card ${settings.aiProvider === 'openai' ? 'active' : ''}" data-action="set-ai-provider" data-provider="openai">
            <span class="ai-provider-icon">${icon('globe')}</span>
            <span class="ai-provider-text"><b>Свой API</b><small>OpenAI-совместимый, ключ хранится локально</small></span>
          </button>
        </div>

        ${(settings.aiProvider || 'ollama') === 'ollama' ? `
          <div class="form-grid">
            <label class="field"><span>Адрес Ollama</span><input id="set-ollama" data-setting="ollamaUrl" type="text" value="${esc(settings.ollamaUrl || 'http://127.0.0.1:11434')}"></label>
            <label class="field"><span>Модель</span><input id="set-model" data-setting="model" type="text" list="model-list" value="${esc(settings.model || '')}" placeholder="qwen2.5:3b-instruct"><datalist id="model-list"></datalist></label>
          </div>
          <div class="ai-model-row">
            <div class="installed-models" id="ai-models">Загружаю список моделей…</div>
            <div class="ai-buttons">
              <button class="btn" data-action="refresh-models">${icon('download')} Список</button>
              <button class="btn" data-action="test-ai">${icon('check')} Проверить</button>
            </div>
          </div>
          <div class="test-result" id="test-result"></div>
          <div class="ai-recommend">
            ${icon('sparkles')}
            <div><b>Рекомендуем qwen2.5:3b-instruct</b><p>Около 2 ГБ, полностью помещается в память видеокарты и отвечает за 1–3 секунды. Для сложных формулировок можно поставить qwen2.5:7b-instruct — она понимает лучше, но требует больше свободной видеопамяти.</p>
            <code>ollama pull qwen2.5:3b-instruct</code></div>
          </div>
        ` : `
          <div class="form-grid">
            <label class="field"><span>Адрес API</span><input id="set-api-url" data-setting="apiUrl" type="text" value="${esc(settings.apiUrl || 'https://api.openai.com/v1')}" placeholder="https://api.deepseek.com/v1"></label>
            <label class="field"><span>Модель</span><input id="set-api-model" data-setting="apiModel" type="text" value="${esc(settings.apiModel || '')}" placeholder="deepseek-chat"></label>
            <label class="field span-2"><span>API-ключ</span>
              <input id="set-api-key" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" value="" placeholder="${settings.hasApiKey ? 'Ключ сохранён. Введите новый, чтобы заменить' : 'sk-...'}">
            </label>
          </div>
          <div class="ai-key-row">
            <span id="api-key-status">${settings.hasApiKey ? `API-ключ сохранён${settings.apiKeyLast4 ? ` · ••••${esc(settings.apiKeyLast4)}` : ''}` : 'API-ключ не сохранён'}</span>
            <div class="ai-key-actions">
              <button class="btn btn-sm" data-action="save-api-key">${icon('check')} Сохранить ключ</button>
              ${settings.hasApiKey ? `<button class="btn btn-sm btn-danger" data-action="clear-api-key">Удалить</button>` : ''}
            </div>
          </div>
          <div class="ai-buttons">
            <button class="btn" data-action="test-ai">${icon('check')} Проверить подключение</button>
          </div>
          <div class="test-result" id="test-result"></div>
          <div class="ai-recommend">
            ${icon('sparkles')}
            <div><b>Подойдёт DeepSeek, OpenRouter, OpenAI или локальный LM Studio</b><p>Ключ шифруется средствами Windows и хранится только на этом компьютере. Текст операций уходит выбранному провайдеру — тариф и оплату запросов устанавливает он.</p>
            <code>OpenAI: https://api.openai.com/v1 · DeepSeek: https://api.deepseek.com/v1</code></div>
          </div>
        `}
      </section>

      ${lanSettingsCard(network)}

      <section class="card settings-card wide">
        <div class="card-head"><div><h2>Данные</h2><p class="card-sub">Резервные копии и экспорт</p></div></div>
        <div class="data-path"><span>Файл данных</span><code>${esc(state.dataPath)}</code></div>
        <div class="data-actions">
          <a class="btn" href="/api/backup" download>${icon('download')} Резервная копия</a>
          <button class="btn" data-action="restore-backup">${icon('upload')} Восстановить</button>
          <button class="btn" data-action="export-all">${icon('download')} Экспорт всех операций</button>
          <input type="file" id="restore-input" accept=".json,application/json" hidden>
        </div>
        <div class="danger-zone">
          <div><b>Очистить все операции</b><p>Категории, счета и настройки останутся. Действие необратимо.</p></div>
          <button class="btn btn-danger" data-action="clear-transactions">Очистить</button>
        </div>
      </section>

      <section class="card settings-card wide about-card">
        <div class="about-mark">${icon('wallet')}</div>
        <div><b>Деняк ${esc(state.version || '0.1.6')}</b><p>Локальный семейный бюджет. Работает без интернета, данные не покидают компьютер.</p><p class="about-links"><a href="https://t.me/denyak_app" target="_blank" rel="noopener">Telegram</a> · <a href="https://boosty.to/pashkagribok/donate" target="_blank" rel="noopener">Boosty</a> · <a href="https://denyak.ru/privacy" target="_blank" rel="noopener">Конфиденциальность</a></p></div>
      </section>
    </div>`;

  bindSettings();
  loadAiModels();
}

function bindSettings() {
  $$('[data-setting]').forEach((element) => {
    if (element.tagName === 'SELECT') {
      element.addEventListener('change', () => saveSettingFromElement(element));
    } else if (element.tagName === 'INPUT') {
      element.addEventListener('blur', () => saveSettingFromElement(element));
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); element.blur(); }
      });
    }
  });
  const restore = $('#restore-input');
  if (restore) {
    restore.addEventListener('change', async () => {
      const file = restore.files && restore.files[0];
      if (!file) return;
      await restoreBackup(file);
      restore.value = '';
    });
  }
  const apiKey = $('#set-api-key');
  if (apiKey) {
    apiKey.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); saveApiKey(); }
    });
  }
  const noUpdates = $('#set-no-updates');
  if (noUpdates) {
    noUpdates.addEventListener('change', () => {
      setUpdatesDisabled(noUpdates.checked);
      if (noUpdates.checked) stopUpdateChecks();
      else startUpdateChecks();
    });
  }
}

async function saveSettingFromElement(element) {
  const key = element.dataset.setting;
  let value = element.value.trim();
  if (String(state.settings[key] ?? '') === String(value ?? '')) return;
  await saveSettings({ [key]: value });
}

async function saveSettings(patch, silent = false) {
  try {
    const result = await api.put('/api/device-settings', patch);
    state.settings = result?.settings || { ...state.settings, ...patch };
    state.hasDeviceSettings = true;
    updateSideModel();
    if (!silent) toast('Сохранено', 'ok');
    return true;
  } catch (error) {
    toast(error.message, 'error');
    return false;
  }
}

async function saveAiForm() {
  const provider = state.settings.aiProvider || 'ollama';
  const patch = {};
  if (provider === 'openai') {
    const url = $('#set-api-url')?.value.trim();
    const model = $('#set-api-model')?.value.trim();
    const key = $('#set-api-key')?.value.trim();
    if (url) patch.apiUrl = url;
    if (model) patch.apiModel = model;
    if (key) patch.apiKey = key;
  } else {
    const url = $('#set-ollama')?.value.trim();
    const model = $('#set-model')?.value.trim();
    if (url) patch.ollamaUrl = url;
    if (model) patch.model = model;
  }
  if (Object.keys(patch).length) await saveSettings(patch, true);
  if (patch.apiKey) {
    const input = $('#set-api-key');
    if (input) input.value = '';
    const status = $('#api-key-status');
    if (status) status.textContent = 'API-ключ сохранён';
  }
}

async function saveApiKey() {
  const input = $('#set-api-key');
  const key = input?.value.trim();
  if (!key) return toast('Введите API-ключ', 'error');
  await saveSettings({ apiKey: key }, true);
  if (state.settings.hasApiKey) {
    input.value = '';
    toast('API-ключ сохранён', 'ok');
    renderView();
  }
}

async function clearApiKey() {
  const ok = await confirmDialog({
    title: 'Удалить API-ключ?',
    message: 'Сохранённый ключ будет удалён с этого компьютера. Без него свой API работать не будет.',
    confirmText: 'Удалить'
  });
  if (!ok) return;
  await saveSettings({ clearApiKey: true }, true);
  renderView();
  toast('API-ключ удалён', 'ok');
}

async function loadAiModels() {
  const box = $('#ai-models');
  if (!box) return;
  if (state.settings.aiProvider === 'openai') return;
  const urlInput = $('#set-ollama');
  const url = urlInput?.value.trim() || '';
  try {
    const list = await api.get('/api/ai/models' + (url ? `?url=${encodeURIComponent(url)}` : ''));
    if (!$('#ai-models') || state.view !== 'settings') return;
    const datalist = $('#model-list');
    if (datalist) datalist.innerHTML = list.map((m) => `<option value="${esc(m.name)}">`).join('');
    if (!list.length) {
      $('#ai-models').innerHTML = '<span class="muted">Моделей пока нет. Скачайте модель командой ниже.</span>';
      return;
    }
    const current = state.settings.model || '';
    $('#ai-models').innerHTML = list.map((m) =>
      `<button class="model-chip ${m.name === current ? 'active' : ''}" data-action="pick-model" data-model="${esc(m.name)}">
        <b>${esc(m.name)}</b><small>${esc(m.parameterSize || '')}${m.size ? ` · ${(m.size / 1024 / 1024 / 1024).toFixed(1)} ГБ` : ''}</small>
      </button>`).join('');
    const status = $('#ai-status');
    if (status) {
      const has = list.some((m) => m.name === current);
      status.innerHTML = `<i class="${has ? 'ok' : 'warn'}"></i>${has ? 'модель на месте' : 'выберите модель'}`;
    }
  } catch (error) {
    if (!$('#ai-models')) return;
    $('#ai-models').innerHTML = `<span class="muted">${esc(error.message)}</span>`;
    const status = $('#ai-status');
    if (status) status.innerHTML = '<i class="warn"></i>Ollama недоступна';
  }
}

async function testAi() {
  const provider = state.settings.aiProvider || 'ollama';
  const model = provider === 'openai' ? $('#set-api-model')?.value.trim() : $('#set-model')?.value.trim();
  const result = $('#test-result');
  const button = $('[data-action="test-ai"]');
  if (!model) return toast('Укажите модель', 'error');
  if (provider === 'openai' && !$('#set-api-url')?.value.trim()) return toast('Укажите адрес API', 'error');

  if (button) { button.disabled = true; button.innerHTML = '<span class="spinner small"></span> Проверяю…'; }
  if (result) result.innerHTML = '<span class="muted">Сохраняю настройки и отправляю короткий запрос…</span>';
  try {
    await saveAiForm();
    const response = await api.post('/api/ai/test');
    if (result) result.innerHTML = `<span class="test-ok">${icon('check')} Ответ: «${esc(response.reply)}» · ${(response.elapsedMs / 1000).toFixed(1)} с</span>`;
    const status = $('#ai-status');
    if (status) status.innerHTML = '<i class="ok"></i>работает';
  } catch (error) {
    if (result) result.innerHTML = `<span class="test-error">${icon('info')} ${esc(error.message)}</span>`;
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = provider === 'openai'
        ? `${icon('check')} Проверить подключение`
        : `${icon('check')} Проверить`;
    }
  }
}

async function restoreBackup(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return toast('Файл не похож на JSON-копию', 'error');
  }
  if (!Array.isArray(data.transactions) || !Array.isArray(data.categories)) {
    return toast('Это не резервная копия приложения Деняк', 'error');
  }
  const ok = await confirmDialog({
    title: 'Восстановить данные?',
    message: `Текущие данные будут заменены копией от ${esc(file.name)}. Перед заменой приложение сохранит резервную копию текущего файла.`,
    confirmText: 'Восстановить'
  });
  if (!ok) return;
  try {
    const result = await api.post('/api/restore', data);
    await refreshState();
    renderNav();
    renderView();
    toast(`Восстановлено операций: ${result.transactions}`, 'ok');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function clearTransactions() {
  const total = state.transactionCount || 0;
  if (!total) return toast('Операций и так нет');
  const ok = await confirmDialog({
    title: 'Удалить все операции?',
    message: `Будет удалено ${total} ${plural(total, 'операция', 'операции', 'операций')}. Категории, счета и настройки останутся. Это действие нельзя отменить.`,
    confirmText: 'Удалить всё'
  });
  if (!ok) return;
  try {
    await api.post('/api/transactions/clear', { confirm: true });
    state.txAll = [];
    await refreshState();
    renderNav();
    renderView();
    toast('Все операции удалены', 'ok');
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/*  Transactions modal                                                 */
/* ------------------------------------------------------------------ */

function openTxModal(tx = null) {
  let type = tx?.type || 'expense';
  const selectedCategory = tx?.categoryId || '';
  const accountId = tx?.accountId || state.settings.defaultAccountId || state.accounts[0]?.id || '';
  const memberId = tx?.memberId || state.settings.defaultMemberId || '';
  const otherAccount = state.accounts.find((a) => a.id !== accountId)?.id || accountId;

  const html = `<div class="modal-head">
      <div><h2>${tx ? 'Операция' : 'Новая операция'}</h2><p class="muted">${tx ? 'Измените поля и сохраните' : 'Запишите доход, расход или перевод'}</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <form id="tx-form" class="modal-body">
      <div class="seg seg-lg" id="tx-type">
        <button type="button" data-type="expense" class="${type === 'expense' ? 'active' : ''}">Расход</button>
        <button type="button" data-type="income" class="${type === 'income' ? 'active' : ''}">Доход</button>
        <button type="button" data-type="transfer" class="${type === 'transfer' ? 'active' : ''}">Перевод</button>
      </div>

      <div class="amount-field">
        <input id="tx-amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${tx ? moneyPlain(tx.amount) : ''}" aria-label="Сумма">
        <span>${esc(state.settings.currency || '₽')}</span>
      </div>

      <div class="form-grid">
        <label class="field"><span>Дата</span><input id="tx-date" type="date" value="${tx?.date || todayISO()}"></label>
        <label class="field cat-field"><span>Категория</span><select id="tx-cat">${categoryOptions(type, selectedCategory)}</select></label>
        <label class="field acc-field"><span>Счёт</span><select id="tx-acc">${accountOptions(accountId, 'Выберите счёт')}</select></label>
        <label class="field mem-field"><span>Член семьи</span><select id="tx-member">${memberOptions(memberId)}</select></label>
        <label class="field transfer-field"><span>Со счёта</span><select id="tx-from">${accountOptions(accountId, 'Выберите счёт')}</select></label>
        <label class="field transfer-field"><span>На счёт</span><select id="tx-to">${accountOptions(tx?.toAccountId || otherAccount, 'Выберите счёт')}</select></label>
        <label class="field span-2"><span>Комментарий</span><input id="tx-comment" maxlength="200" placeholder="Необязательно" value="${esc(tx?.comment || '')}"></label>
      </div>
      <div class="form-error" id="tx-error"></div>

      <div class="modal-foot">
        ${tx ? `<button type="button" class="btn btn-danger" id="tx-delete">${icon('trash')} Удалить</button>` : '<span></span>'}
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="submit" class="btn btn-primary">${tx ? 'Сохранить' : 'Добавить'}</button>
        </div>
      </div>
    </form>`;

  const modal = openModal(html, (root) => {
    const amount = $('#tx-amount', root);
    const category = $('#tx-cat', root);
    const error = $('#tx-error', root);
    amount.addEventListener('input', () => formatAmountField(amount));

    const syncType = (nextType) => {
      type = nextType;
      $$('#tx-type [data-type]', root).forEach((button) => button.classList.toggle('active', button.dataset.type === type));
      $('.cat-field', root).style.display = type === 'transfer' ? 'none' : '';
      $('.acc-field', root).style.display = type === 'transfer' ? 'none' : '';
      $('.mem-field', root).style.display = '';
      $$('.transfer-field', root).forEach((field) => { field.style.display = type === 'transfer' ? '' : 'none'; });
      category.innerHTML = categoryOptions(type, type === 'transfer' ? '' : category.value);
      const amountField = $('.amount-field', root);
      amountField.classList.remove('expense', 'income', 'transfer');
      amountField.classList.add(type === 'transfer' ? 'transfer' : type);
    };

    $$('#tx-type [data-type]', root).forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.type === type) return;
        const previous = type;
        if (previous !== 'transfer' && button.dataset.type !== 'transfer') {
          category.innerHTML = categoryOptions(button.dataset.type, '');
        }
        syncType(button.dataset.type);
      });
    });

    syncType(type);
    amount.focus();
    amount.select();

    $('#tx-form', root).addEventListener('submit', async (event) => {
      event.preventDefault();
      const value = parseAmountInput(amount.value);
      if (value <= 0) { error.textContent = 'Введите сумму больше нуля'; amount.focus(); return; }

      const payload = {
        date: $('#tx-date', root).value || todayISO(),
        type,
        amount: value,
        categoryId: type === 'transfer' ? null : (category.value || null),
        accountId: type === 'transfer' ? $('#tx-from', root).value : $('#tx-acc', root).value,
        toAccountId: type === 'transfer' ? $('#tx-to', root).value : null,
        memberId: $('#tx-member', root).value || null,
        comment: $('#tx-comment', root).value.trim()
      };

      if (!payload.accountId) { error.textContent = 'Выберите счёт'; return; }
      if (type === 'transfer') {
        if (!payload.toAccountId) { error.textContent = 'Выберите счёт зачисления'; return; }
        if (payload.accountId === payload.toAccountId) { error.textContent = 'Счета перевода должны различаться'; return; }
      }

      const submit = $('button[type="submit"]', root);
      submit.disabled = true;
      try {
        if (tx) await api.put(`/api/transactions/${tx.id}`, payload);
        else await api.post('/api/transactions', payload);
        await refreshState();
        closeModal();
        renderNav();
        await renderView();
        toast(tx ? 'Операция обновлена' : 'Операция добавлена', 'ok');
      } catch (err) {
        error.textContent = err.message;
      } finally {
        submit.disabled = false;
      }
    });

    if (tx) {
      $('#tx-delete', root).addEventListener('click', async () => {
        closeModal();
        const ok = await confirmDialog({
          title: 'Удалить операцию?',
          message: 'Операция будет удалена без возможности отмены.',
          confirmText: 'Удалить'
        });
        if (!ok) return;
        try {
          await api.del(`/api/transactions/${tx.id}`);
          await refreshState();
          renderView();
          toast('Операция удалена', 'ok');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  });

  return modal;
}

function blankTxItem() {
  const accountId = state.settings.defaultAccountId || state.accounts[0]?.id || '';
  return {
    type: 'expense',
    amount: 0,
    date: todayISO(),
    categoryId: null,
    accountId,
    toAccountId: state.accounts.find((a) => a.id !== accountId)?.id || '',
    memberId: state.settings.defaultMemberId || '',
    comment: ''
  };
}

function txCardHTML(item, index) {
  const isTransfer = item.type === 'transfer';
  return `<div class="ai-card" data-tx="${index}">
    <div class="ai-card-top">
      <div class="seg seg-xs">
        <button type="button" data-tx-type="expense" class="${item.type === 'expense' ? 'active' : ''}">Расход</button>
        <button type="button" data-tx-type="income" class="${item.type === 'income' ? 'active' : ''}">Доход</button>
        <button type="button" data-tx-type="transfer" class="${item.type === 'transfer' ? 'active' : ''}">Перевод</button>
      </div>
      <div class="ai-amount">
        <input data-tx-field="amount" inputmode="decimal" placeholder="0" value="${item.amount ? esc(moneyPlain(item.amount)) : ''}" aria-label="Сумма">
        <span>${esc(state.settings.currency || '₽')}</span>
      </div>
      <button type="button" class="icon-btn" data-tx-remove title="Убрать">${icon('x')}</button>
    </div>
    <div class="ai-fields">
      <label class="field"><span>Дата</span><input type="date" data-tx-field="date" value="${esc(item.date)}"></label>
      ${isTransfer ? `
        <label class="field"><span>Со счёта</span><select data-tx-select="account">${accountOptions(item.accountId, 'Выберите счёт')}</select></label>
        <label class="field"><span>На счёт</span><select data-tx-select="toAccount">${accountOptions(item.toAccountId, 'Выберите счёт')}</select></label>
      ` : `
        <label class="field"><span>Категория</span><select data-tx-select="category">${categoryOptions(item.type, item.categoryId || '')}</select></label>
        <label class="field"><span>Счёт</span><select data-tx-select="account">${accountOptions(item.accountId, 'По умолчанию')}</select></label>
      `}
      <label class="field"><span>Член семьи</span><select data-tx-select="member">${memberOptions(item.memberId)}</select></label>
      <label class="field span-2"><span>Комментарий</span><input data-tx-field="comment" maxlength="200" placeholder="Необязательно" value="${esc(item.comment || '')}"></label>
    </div>
  </div>`;
}

function renderTxCards(root) {
  const cards = $('#tx-cards', root);
  if (!cards) return;
  cards.innerHTML = txDraft.map(txCardHTML).join('') || '<p class="muted">Добавьте операцию</p>';
  const save = $('[data-action="tx-cards-save"]', root);
  if (save) {
    save.disabled = !txDraft.length;
    save.textContent = `Сохранить ${txDraft.length} ${plural(txDraft.length, 'операцию', 'операции', 'операций')}`;
  }

  $$('[data-tx]', cards).forEach((card) => {
    const index = Number(card.dataset.tx);
    const item = txDraft[index];

    $$('[data-tx-type]', card).forEach((button) => {
      button.addEventListener('click', () => {
        if (item.type === button.dataset.txType) return;
        item.type = button.dataset.txType;
        item.categoryId = null;
        if (item.type === 'transfer' && !item.toAccountId) {
          item.toAccountId = state.accounts.find((a) => a.id !== item.accountId)?.id || '';
        }
        renderTxCards(root);
      });
    });

    $$('[data-tx-field]', card).forEach((input) => {
      input.addEventListener('input', () => {
        const field = input.dataset.txField;
        if (field === 'amount') {
          formatAmountField(input);
          item.amount = parseAmountInput(input.value);
        } else {
          item[field] = input.value;
        }
      });
    });

    $$('[data-tx-select]', card).forEach((select) => {
      select.addEventListener('change', () => {
        const field = select.dataset.txSelect;
        if (field === 'category') item.categoryId = select.value || null;
        if (field === 'account') item.accountId = select.value || null;
        if (field === 'toAccount') item.toAccountId = select.value || null;
        if (field === 'member') item.memberId = select.value || null;
      });
    });

    $('[data-tx-remove]', card)?.addEventListener('click', () => {
      txDraft.splice(index, 1);
      renderTxCards(root);
    });
  });
  enhanceAllSelects(cards);
}

function openTxCardsModal() {
  txDraft = [blankTxItem()];
  const html = `<div class="modal-head">
      <div><h2>Новая операция</h2><p class="muted">Можно внести несколько операций за один раз</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="tx-cards" id="tx-cards"></div>
      <button type="button" class="btn btn-ghost tx-card-add" data-action="tx-card-add">${icon('plus')} Ещё операция</button>
      <div class="form-error" id="tx-error"></div>
      <div class="modal-foot">
        <span></span>
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="button" class="btn btn-primary" data-action="tx-cards-save">Сохранить 1 операцию</button>
        </div>
      </div>
    </div>`;

  openModal(html, (root) => {
    renderTxCards(root);
    $('[data-tx="0"] [data-tx-field="amount"]', root)?.focus();
  });
}

async function saveTxCards(element) {
  const error = $('#tx-error');
  if (!txDraft.length) {
    if (error) error.textContent = 'Добавьте хотя бы одну операцию';
    return;
  }
  const items = [];
  for (const item of txDraft) {
    const amount = Number(item.amount) || 0;
    if (amount <= 0) {
      if (error) error.textContent = 'У одной из операций нулевая сумма';
      return;
    }
    if (!item.accountId) {
      if (error) error.textContent = 'Выберите счёт';
      return;
    }
    if (item.type === 'transfer') {
      if (!item.toAccountId) {
        if (error) error.textContent = 'Выберите счёт зачисления';
        return;
      }
      if (item.accountId === item.toAccountId) {
        if (error) error.textContent = 'Счета перевода должны различаться';
        return;
      }
    }
    items.push({
      date: item.date || todayISO(),
      type: item.type,
      amount,
      categoryId: item.type === 'transfer' ? null : (item.categoryId || null),
      accountId: item.accountId,
      toAccountId: item.type === 'transfer' ? item.toAccountId : null,
      memberId: item.memberId || null,
      comment: item.comment || '',
      source: 'manual'
    });
  }

  element.disabled = true;
  try {
    await api.post('/api/transactions/bulk', { items, skipDuplicates: false });
    await refreshState();
    closeModal();
    renderNav();
    await renderView();
    toast(`Добавлено ${items.length} ${plural(items.length, 'операцию', 'операции', 'операций')}`, 'ok');
  } catch (err) {
    if (error) error.textContent = err.message;
  } finally {
    element.disabled = false;
  }
}

async function deleteTransaction(id, skipConfirm = false) {
  const tx = state.txAll.find((t) => t.id === id);
  if (!tx) return;
  const ok = skipConfirm || await confirmDialog({
    title: 'Удалить операцию?',
    message: `${esc(findCategory(tx.categoryId)?.name || 'Операция')} на ${money(tx.amount)}. Это действие нельзя отменить.`,
    confirmText: 'Удалить'
  });
  if (!ok) return;
  try {
    await api.del(`/api/transactions/${id}`);
    await refreshState();
    if (state.view === 'transactions') await renderView();
    else renderView();
    toast('Операция удалена', 'ok');
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/*  Category / account / member modals                                */
/* ------------------------------------------------------------------ */

function openCategoryModal(category = null) {
  let type = category?.type || 'expense';
  let color = category?.color || PALETTE[0];
  let iconName = category?.icon || 'tag';
  let iconSvg = category?.iconSvg || null;
  let colorManual = Boolean(category);

  const swatches = PALETTE.map((value) =>
    `<button type="button" class="swatch ${value === color ? 'active' : ''}" data-color="${value}" style="background:${value}" title="${value}" aria-label="${value}"></button>`).join('');

  const html = `<div class="modal-head">
      <div><h2>${category ? 'Категория' : 'Новая категория'}</h2><p class="muted">Название, цвет и иконка</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="cat-preview" id="cat-preview">
        <span class="cat-chip lg" id="cat-preview-chip"></span>
        <div><b id="cat-preview-name">${esc(category?.name || 'Новая категория')}</b><small id="cat-preview-type">${type === 'income' ? 'Доход' : 'Расход'}</small></div>
      </div>

      <div class="seg" id="cat-type">
        <button type="button" data-type="expense" class="${type === 'expense' ? 'active' : ''}">Расход</button>
        <button type="button" data-type="income" class="${type === 'income' ? 'active' : ''}">Доход</button>
      </div>

      <label class="field"><span>Название</span><input id="cat-name" maxlength="40" placeholder="Например, Продукты" value="${esc(category?.name || '')}"></label>

      <label class="field">
        <span>Ассоциации</span>
        <input id="cat-aliases" maxlength="500" placeholder="ozon, озон, wildberries, вб, wb" value="${esc((category?.aliases || []).join(', '))}">
        <small class="field-hint">Магазины, сервисы и варианты написания, которые относятся к этой категории. ИИ будет выбирать её автоматически.</small>
      </label>

      <div class="field">
        <div class="field-head"><span>Цвет</span><button type="button" class="link-mini" id="cat-color-auto">по названию</button></div>
        <div class="swatches" id="cat-colors">${swatches}</div>
      </div>

      <div class="field">
        <div class="field-head">
          <span>Иконка</span>
          <div class="icon-ai-actions">
            <button type="button" class="btn btn-sm" id="cat-ai-pick">${icon('sparkles')} Подобрать</button>
            <button type="button" class="btn btn-sm" id="cat-ai-draw">${icon('sparkles')} Собрать</button>
            <button type="button" class="btn btn-sm" id="cat-ai-upload">${icon('upload')} Своя SVG</button>
          </div>
        </div>
        <input type="file" id="cat-svg-file" accept=".svg,image/svg+xml" hidden>
        <input type="search" class="icon-search" id="cat-icon-search" placeholder="Поиск иконки: house, cat, food…">
        <div class="icon-grid" id="cat-icons"></div>
        <div class="icon-status" id="cat-icon-status"></div>
      </div>
      <div class="form-error" id="cat-error"></div>

      <div class="modal-foot">
        ${category ? `<button type="button" class="btn btn-danger" id="cat-delete">${icon('trash')} Удалить</button>` : '<span></span>'}
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="button" class="btn btn-primary" id="cat-save">${category ? 'Сохранить' : 'Создать'}</button>
        </div>
      </div>
    </div>`;

  openModal(html, (root) => {
    const nameInput = $('#cat-name', root);
    const aliasesInput = $('#cat-aliases', root);
    const previewChip = $('#cat-preview-chip', root);
    const previewName = $('#cat-preview-name', root);
    const previewType = $('#cat-preview-type', root);
    const error = $('#cat-error', root);
    const iconGrid = $('#cat-icons', root);
    const iconSearch = $('#cat-icon-search', root);
    const iconStatus = $('#cat-icon-status', root);
    const aiPick = $('#cat-ai-pick', root);
    const aiDraw = $('#cat-ai-draw', root);
    const aiUpload = $('#cat-ai-upload', root);
    const svgFile = $('#cat-svg-file', root);

    const updatePreview = () => {
      previewChip.style.color = color;
      previewChip.style.background = hexAlpha(color, 0.13);
      previewChip.innerHTML = iconSvg ? customIconSvg(iconSvg) : icon(iconName);
      previewName.textContent = nameInput.value.trim() || 'Новая категория';
      previewType.textContent = type === 'income' ? 'Доход' : 'Расход';
    };

    const applyColor = (value) => {
      color = value;
      $$('#cat-colors .swatch', root).forEach((swatch) => {
        swatch.classList.toggle('active', swatch.dataset.color === value);
      });
      updatePreview();
    };

    const setStatus = (text, kind = '') => {
      iconStatus.className = `icon-status ${kind}`.trim();
      iconStatus.innerHTML = text;
    };

    const renderIcons = () => {
      const query = iconSearch.value.trim().toLowerCase();
      const names = query ? CATEGORY_ICONS.filter((name) => name.includes(query)) : CATEGORY_ICONS;
      if (!names.length) {
        iconGrid.innerHTML = `<div class="icon-empty">Ничего не найдено. Можно нарисовать свою.</div>`;
        return;
      }
      iconGrid.innerHTML = names.map((name) =>
        `<button type="button" class="icon-choice ${!iconSvg && name === iconName ? 'active' : ''}" data-icon="${name}" title="${name}">${icon(name)}</button>`).join('');
      $$('.icon-choice', iconGrid).forEach((button) => {
        button.addEventListener('click', () => {
          iconName = button.dataset.icon;
          iconSvg = null;
          setStatus('');
          renderIcons();
          updatePreview();
        });
      });
      if (!query) {
        const active = iconGrid.querySelector('.icon-choice.active');
        if (active) active.scrollIntoView({ block: 'nearest' });
      }
    };

    nameInput.addEventListener('input', () => {
      if (!colorManual) applyColor(autoColorForName(nameInput.value));
      updatePreview();
    });
    nameInput.focus();
    updatePreview();
    renderIcons();
    setStatus(`Выберите из ${CATEGORY_ICONS.length} иконок, нажмите «Подобрать» или «Собрать».`);
    iconSearch.addEventListener('input', renderIcons);

    $('#cat-color-auto', root).addEventListener('click', () => {
      colorManual = false;
      applyColor(autoColorForName(nameInput.value));
    });

    $$('#cat-type [data-type]', root).forEach((button) => {
      button.addEventListener('click', () => {
        type = button.dataset.type;
        $$('#cat-type [data-type]', root).forEach((b) => b.classList.toggle('active', b === button));
        updatePreview();
      });
    });

    $$('#cat-colors .swatch', root).forEach((button) => {
      button.addEventListener('click', () => {
        colorManual = true;
        applyColor(button.dataset.color);
      });
    });

    const runIconAi = async (kind) => {
      const name = nameInput.value.trim();
      if (!name) {
        setStatus('Сначала введите название категории.', 'error');
        nameInput.focus();
        return;
      }
      aiPick.disabled = true;
      aiDraw.disabled = true;
      setStatus(`<span class="spinner small"></span> ${kind === 'pick' ? 'Подбираю иконку…' : 'Собираю иконку…'}`);
      try {
        if (kind === 'pick') {
          const result = await api.post('/api/ai/icon/pick', { name, type, icons: CATEGORY_ICONS });
          iconName = result.icon;
          iconSvg = null;
          setStatus(`Подобрано: <b>${esc(result.icon)}</b>. Можно выбрать другую.`, 'success');
        } else {
          const result = await api.post('/api/ai/icon/compose', { name, type, icons: CATEGORY_ICONS });
          iconName = result.main;
          if (result.accent) {
            iconSvg = composeCustomIcon(result.main, result.accent);
            setStatus(`Собрано: <b>${esc(result.main)}</b> + <b>${esc(result.accent)}</b>. Можно нажать ещё раз или выбрать готовую.`, 'success');
          } else {
            iconSvg = null;
            setStatus(`Подобрано: <b>${esc(result.main)}</b>. Для этой категории акцент не понадобился.`, 'success');
          }
        }
        renderIcons();
        updatePreview();
      } catch (err) {
        setStatus(esc(err.message), 'error');
      } finally {
        aiPick.disabled = false;
        aiDraw.disabled = false;
      }
    };

    aiPick.addEventListener('click', () => runIconAi('pick'));
    aiDraw.addEventListener('click', () => runIconAi('draw'));

    aiUpload.addEventListener('click', () => svgFile.click());
    svgFile.addEventListener('change', async () => {
      const file = svgFile.files && svgFile.files[0];
      if (!file) return;
      if (file.size > 30000) {
        setStatus('SVG-файл слишком большой (максимум 30 КБ).', 'error');
        svgFile.value = '';
        return;
      }
      setStatus('<span class="spinner small"></span> Проверяю SVG…');
      try {
        const text = await file.text();
        const result = await api.post('/api/icon/sanitize', { svg: text });
        iconSvg = result.svg;
        setStatus('Своя SVG загружена. Не забудьте сохранить категорию.', 'success');
        renderIcons();
        updatePreview();
      } catch (err) {
        setStatus(esc(err.message), 'error');
      } finally {
        svgFile.value = '';
      }
    });

    $('#cat-save', root).addEventListener('click', async () => {
      const name = nameInput.value.trim();
      if (!name) { error.textContent = 'Введите название'; nameInput.focus(); return; }
      const aliases = aliasesInput.value
        .split(/[,;\n]+/)
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 20);
      const payload = { name, type, color, icon: iconName, iconSvg, aliases };
      try {
        if (category) await api.put(`/api/categories/${category.id}`, payload);
        else await api.post('/api/categories', payload);
        await refreshState();
        closeModal();
        renderView();
        toast(category ? 'Категория обновлена' : 'Категория создана', 'ok');
      } catch (err) {
        error.textContent = err.message;
      }
    });

    if (category) {
      $('#cat-delete', root).addEventListener('click', async () => {
        closeModal();
        const ok = await confirmDialog({
          title: 'Удалить категорию?',
          message: `Категория «${esc(category.name)}» будет удалена. Если в ней есть операции, приложение попросит сначала перенести их.`,
          confirmText: 'Удалить'
        });
        if (!ok) return;
        try {
          await api.del(`/api/categories/${category.id}`);
          await refreshState();
          renderView();
          toast('Категория удалена', 'ok');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  });
}

function openAccountModal(account = null) {
  let color = account?.color || '#0ea5e9';
  const swatches = PALETTE.map((value) =>
    `<button type="button" class="swatch ${value === color ? 'active' : ''}" data-color="${value}" style="background:${value}"></button>`).join('');

  const html = `<div class="modal-head">
      <div><h2>${account ? 'Счёт' : 'Новый счёт'}</h2><p class="muted">Карта, наличные или накопления</p></div>
      <button class="icon-btn" data-close>${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        <label class="field span-2"><span>Название</span><input id="acc-name" maxlength="40" placeholder="Например, Основная карта" value="${esc(account?.name || '')}"></label>
        <label class="field"><span>Тип</span>
          <select id="acc-kind">
            <option value="card" ${account?.kind === 'card' || !account ? 'selected' : ''}>Карта</option>
            <option value="cash" ${account?.kind === 'cash' ? 'selected' : ''}>Наличные</option>
            <option value="savings" ${account?.kind === 'savings' ? 'selected' : ''}>Накопления</option>
            <option value="other" ${account?.kind === 'other' ? 'selected' : ''}>Другое</option>
          </select>
        </label>
        <label class="field"><span>Начальный остаток</span><input id="acc-balance" inputmode="decimal" value="${account ? moneyPlain(account.initialBalance) : '0'}"></label>
      </div>
      <div class="field"><span>Цвет</span><div class="swatches" id="acc-colors">${swatches}</div></div>
      <div class="form-error" id="acc-error"></div>
      <div class="modal-foot">
        ${account ? `<button type="button" class="btn btn-danger" id="acc-delete">${icon('trash')} Удалить</button>` : '<span></span>'}
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="button" class="btn btn-primary" id="acc-save">${account ? 'Сохранить' : 'Создать'}</button>
        </div>
      </div>
    </div>`;

  openModal(html, (root) => {
    const error = $('#acc-error', root);
    $('#acc-name', root).focus();
    $$('#acc-colors .swatch', root).forEach((button) => {
      button.addEventListener('click', () => {
        color = button.dataset.color;
        $$('#acc-colors .swatch', root).forEach((b) => b.classList.toggle('active', b === button));
      });
    });

    $('#acc-save', root).addEventListener('click', async () => {
      const name = $('#acc-name', root).value.trim();
      if (!name) { error.textContent = 'Введите название'; return; }
      const payload = {
        name,
        kind: $('#acc-kind', root).value,
        initialBalance: parseAmountInput($('#acc-balance', root).value),
        color
      };
      try {
        if (account) await api.put(`/api/accounts/${account.id}`, payload);
        else await api.post('/api/accounts', payload);
        await refreshState();
        closeModal();
        renderView();
        toast(account ? 'Счёт обновлён' : 'Счёт создан', 'ok');
      } catch (err) {
        error.textContent = err.message;
      }
    });

    if (account) {
      $('#acc-delete', root).addEventListener('click', async () => {
        closeModal();
        const ok = await confirmDialog({
          title: 'Удалить счёт?',
          message: `Счёт «${esc(account.name)}» будет удалён. Если на нём есть операции, приложение попросит сначала перенести их.`,
          confirmText: 'Удалить'
        });
        if (!ok) return;
        try {
          await api.del(`/api/accounts/${account.id}`);
          await refreshState();
          renderView();
          toast('Счёт удалён', 'ok');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  });
}

function openMemberModal(member = null) {
  let color = member?.color || '#6366f1';
  const swatches = PALETTE.map((value) =>
    `<button type="button" class="swatch ${value === color ? 'active' : ''}" data-color="${value}" style="background:${value}"></button>`).join('');

  const html = `<div class="modal-head">
      <div><h2>${member ? 'Участник' : 'Новый участник'}</h2><p class="muted">Кто тратит из общего бюджета</p></div>
      <button class="icon-btn" data-close>${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="member-preview">
        <span class="avatar lg" id="mem-avatar">${esc((member?.name || '?').slice(0, 1).toUpperCase())}</span>
        <div><b id="mem-preview">${esc(member?.name || 'Новый участник')}</b><small>член семьи</small></div>
      </div>
      <label class="field"><span>Имя</span><input id="mem-name" maxlength="30" placeholder="Например, Аня" value="${esc(member?.name || '')}"></label>
      <div class="field"><span>Цвет</span><div class="swatches" id="mem-colors">${swatches}</div></div>
      <div class="form-error" id="mem-error"></div>
      <div class="modal-foot">
        ${member ? `<button type="button" class="btn btn-danger" id="mem-delete">${icon('trash')} Удалить</button>` : '<span></span>'}
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="button" class="btn btn-primary" id="mem-save">${member ? 'Сохранить' : 'Добавить'}</button>
        </div>
      </div>
    </div>`;

  openModal(html, (root) => {
    const nameInput = $('#mem-name', root);
    const avatar = $('#mem-avatar', root);
    const preview = $('#mem-preview', root);
    const error = $('#mem-error', root);

    const update = () => {
      avatar.textContent = (nameInput.value.trim() || '?').slice(0, 1).toUpperCase();
      avatar.style.color = color;
      avatar.style.background = hexAlpha(color, 0.14);
      preview.textContent = nameInput.value.trim() || 'Новый участник';
    };
    nameInput.addEventListener('input', update);
    nameInput.focus();
    update();

    $$('#mem-colors .swatch', root).forEach((button) => {
      button.addEventListener('click', () => {
        color = button.dataset.color;
        $$('#mem-colors .swatch', root).forEach((b) => b.classList.toggle('active', b === button));
        update();
      });
    });

    $('#mem-save', root).addEventListener('click', async () => {
      const name = nameInput.value.trim();
      if (!name) { error.textContent = 'Введите имя'; return; }
      try {
        if (member) await api.put(`/api/members/${member.id}`, { name, color });
        else await api.post('/api/members', { name, color });
        await refreshState();
        closeModal();
        renderView();
        toast(member ? 'Участник обновлён' : 'Участник добавлен', 'ok');
      } catch (err) {
        error.textContent = err.message;
      }
    });

    if (member) {
      $('#mem-delete', root).addEventListener('click', async () => {
        closeModal();
        const ok = await confirmDialog({
          title: 'Удалить участника?',
          message: `«${esc(member.name)}» будет удалён. Если он указан в операциях, приложение попросит сначала убрать его.`,
          confirmText: 'Удалить'
        });
        if (!ok) return;
        try {
          await api.del(`/api/members/${member.id}`);
          await refreshState();
          renderView();
          toast('Участник удалён', 'ok');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  });
}

/* ------------------------------------------------------------------ */
/*  AI setup guide                                                     */
/* ------------------------------------------------------------------ */

function openAiGuide() {
  const defaultUrl = 'https://polza.ai/api/v1';
  const defaultModel = 'qwen/qwen3.5-9b';
  const defaultOllamaUrl = 'http://127.0.0.1:11434';
  const defaultOllamaModel = 'qwen2.5:3b-instruct';
  const hasKey = !!state.settings.hasApiKey;
  const models = [
    { id: 'qwen/qwen3.5-9b', name: 'Qwen3.5-9B', price: '1,67 ₽ / 5 ₽', note: 'Рекомендую: хватает для разбора трат' },
    { name: 'Qwen3.5-35B-A3B', price: '7,50 ₽ / 22,01 ₽', note: 'Умнее, если 9B не справляется' },
    { name: 'Qwen3.6 Flash', price: '22,48 ₽ / 134,87 ₽', note: 'Мультимодальная, для нас избыточна' },
    { name: 'Qwen Plus 0728', price: '31,17 ₽ / 93,51 ₽', note: 'Для длинных документов' }
  ];
  const modelCards = models.map((model) => model.id
    ? `<button type="button" class="guide-model guide-model-pick active" data-guide-model="${esc(model.id)}">
        <span class="guide-model-top"><b>${esc(model.name)}</b><span class="guide-model-best">лучший выбор</span></span>
        <span class="guide-model-price">${esc(model.price)}</span>
        <small>${esc(model.note)}</small>
      </button>`
    : `<div class="guide-model">
        <span class="guide-model-top"><b>${esc(model.name)}</b></span>
        <span class="guide-model-price">${esc(model.price)}</span>
        <small>${esc(model.note)}</small>
      </div>`).join('');

  const html = `<div class="modal-head guide-head">
      <span class="guide-badge">${icon('graduation-cap')}</span>
      <div><h2>Подключить ИИ</h2><p class="muted">Четыре коротких шага — с картинками и полями.</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <div class="guide-progress">
      <span class="guide-step-label" id="guide-step-label">Шаг 1 из 4</span>
      <div class="guide-dots" aria-hidden="true">
        <span class="guide-dot is-done"></span><span class="guide-dot"></span><span class="guide-dot"></span><span class="guide-dot"></span>
      </div>
    </div>
    <div class="modal-body guide-body" id="guide-body">

      <section class="guide-page is-active" data-step="0">
        <h2 class="guide-page-title">Как подключить ИИ?</h2>
        <p class="guide-page-lead">Есть два способа. Оба работают с приложением, и способ можно поменять позже в настройках. Выберите тот, что вам ближе.</p>
        <div class="guide-choice">
          <button type="button" class="guide-choice-card" data-guide-path="ollama">
            <span class="guide-choice-head">
              <span class="guide-choice-ico">${icon('shield')}</span>
              <b>Локальная Ollama</b>
              <span class="guide-pill">бесплатно</span>
            </span>
            <span class="guide-choice-desc">Модель работает на вашем компьютере. Текст трат никуда не отправляется.</span>
            <span class="guide-choice-list">
              <span class="guide-pro">${icon('check')} Без оплаты и ключей</span>
              <span class="guide-pro">${icon('check')} Данные остаются дома</span>
              <span class="guide-con"><span class="guide-minus">—</span> Скачать 2–5 ГБ моделей</span>
              <span class="guide-con"><span class="guide-minus">—</span> Первый ответ дольше</span>
            </span>
            <span class="guide-choice-foot">Подойдёт, если важна приватность и на компьютере 8 ГБ ОЗУ или больше.</span>
          </button>
          <button type="button" class="guide-choice-card" data-guide-path="api">
            <span class="guide-choice-head">
              <span class="guide-choice-ico">${icon('globe')}</span>
              <b>Свой API</b>
              <span class="guide-pill">проще</span>
            </span>
            <span class="guide-choice-desc">Запросы идут в облако через ваш ключ. Устанавливать ничего не нужно.</span>
            <span class="guide-choice-list">
              <span class="guide-pro">${icon('check')} Запуск за 5 минут</span>
              <span class="guide-pro">${icon('check')} Работает на слабом компьютере</span>
              <span class="guide-con"><span class="guide-minus">—</span> Платно — копейки за разбор</span>
              <span class="guide-con"><span class="guide-minus">—</span> Нужны интернет и ключ</span>
            </span>
            <span class="guide-choice-foot">Подойдёт, если не хочется ничего скачивать и компьютер слабый.</span>
          </button>
        </div>
        <p class="guide-choice-note">${icon('info')} Переключить способ можно в любой момент: Настройки → ИИ для ввода операций.</p>
      </section>

      <section class="guide-page" data-step="1" data-path="api">
        <h2 class="guide-page-title">Аккаунт Polza.ai и модель</h2>
        <p class="guide-page-lead">Регистрация и оплата — на стороне Polza.ai. Для запросов нужен положительный баланс, пополните его в разделе «Платежи».</p>
        <div class="guide-hero">
          <div class="guide-hero-text">
            <b>Что будем делать</b>
            <p>Зарегистрируемся на Polza.ai, выберем недорогую модель, создадим ключ и сохраним настройки в приложении.</p>
          </div>
          <a class="btn btn-primary" href="https://polza.ai/?referral=qykKwlMMF7" target="_blank" rel="noopener">${icon('arrow-up-right')} Открыть Polza.ai</a>
          <span class="guide-referral">Это реферальная ссылка. Вам — та же цена, проекту — небольшая поддержка.</span>
        </div>

        <h3 class="guide-sub">Адрес API</h3>
        <p class="guide-text">Уже заполнен, менять не нужно — это адрес OpenAI-совместимого API Polza.ai.</p>
        <label class="field guide-field"><span>Адрес API</span>
          <input id="guide-api-url" type="text" value="${esc(defaultUrl)}" spellcheck="false">
        </label>

        <h3 class="guide-sub">Модель</h3>
        <p class="guide-text">В Polza.ai откройте раздел «Модели ИИ». Найдите <b>Qwen: Qwen3.5-9B</b> и нажмите значок копирования рядом с названием — скопируется ID модели. Именно его вставьте в поле ниже.</p>
        <figure class="guide-shot">
          <button type="button" class="guide-shot-link" data-guide-image="assets/guide/polza-models-full.png">
            <img src="assets/guide/polza-models.jpg" alt="Раздел «Модели ИИ» в Polza.ai">
            <span class="guide-zoom">Открыть крупно</span>
          </button>
          <figcaption>Откройте раздел «Модели ИИ» и нажмите копирование рядом с названием модели.</figcaption>
        </figure>
        <div class="guide-model-grid">${modelCards}</div>
        <p class="guide-price-note">Цены за 1 млн токенов на момент публикации. Они могут меняться — проверяйте на Polza.ai.</p>
        <label class="field guide-field"><span>Модель</span>
          <input id="guide-api-model" type="text" value="${esc(defaultModel)}" spellcheck="false">
          <span class="field-hint">Можно вставить ID, скопированный на Polza.ai. Для старта подойдёт qwen/qwen3.5-9b.</span>
        </label>
      </section>

      <section class="guide-page" data-step="2" data-path="api">
        <h2 class="guide-page-title">Создайте API-ключ</h2>
        <p class="guide-page-lead">Ключ — это пароль для доступа к модели. Он показывается один раз, храните его как обычный пароль.</p>
        <figure class="guide-shot">
          <button type="button" class="guide-shot-link" data-guide-image="assets/guide/polza-key-create-full.png">
            <img src="assets/guide/polza-key-create.jpg" alt="Создание API-ключа в Polza.ai">
            <span class="guide-zoom">Открыть крупно</span>
          </button>
          <figcaption>1 — раздел «API-ключи», 2 — создать ключ, 3 — название, 4 — подтвердить.</figcaption>
        </figure>
        <figure class="guide-shot guide-shot-small">
          <button type="button" class="guide-shot-link" data-guide-image="assets/guide/polza-key-copy-full.png">
            <img src="assets/guide/polza-key-copy.jpg" alt="Ключ создан — скопируйте его">
            <span class="guide-zoom">Открыть крупно</span>
          </button>
          <figcaption>Ключ показывается один раз — скопируйте его. На скриншоте ключ скрыт.</figcaption>
        </figure>
        ${hasKey ? `<div class="guide-note">${icon('check')} Ключ уже сохранён на этом компьютере. Можно оставить поле пустым — приложение продолжит использовать его.</div>` : ''}
        <label class="field guide-field"><span>API-ключ</span>
          <input id="guide-api-key" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" value="" placeholder="${hasKey ? 'Ключ уже сохранён — оставьте пустым' : 'pza_...'}">
          <span class="field-hint">Вставьте свой ключ из Polza.ai. Он сохранится зашифрованным и больше не будет отображаться. Никому не передавайте ключ. В приложении нет общего ключа — у каждого пользователя свой.</span>
        </label>
      </section>

      <section class="guide-page" data-step="3" data-path="api">
        <h2 class="guide-page-title">Проверьте и сохраните</h2>
        <p class="guide-page-lead">Вот что приложение запишет в настройки. Ключ хранится зашифрованным средствами Windows.</p>
        <div class="guide-summary">
          <div><small>Способ</small><b>Свой API (Polza.ai)</b></div>
          <div><small>Адрес API</small><b id="guide-summary-url">—</b></div>
          <div><small>Модель</small><b id="guide-summary-model">—</b></div>
          <div><small>Ключ</small><b id="guide-summary-key">—</b></div>
        </div>
        <figure class="guide-shot guide-shot-app">
          <button type="button" class="guide-shot-link" data-guide-image="assets/guide/app-settings-full.png">
            <img src="assets/guide/app-settings.jpg" alt="Блок настроек ИИ в приложении">
            <span class="guide-zoom">Открыть крупно</span>
          </button>
          <figcaption>Так будет выглядеть блок «ИИ для ввода операций» после сохранения.</figcaption>
        </figure>
        <div class="guide-note">${icon('info')} После сохранения нажмите «Проверить подключение» в настройках. Если модель ответила — можно вводить траты текстом.</div>
      </section>

      <section class="guide-page" data-step="1" data-path="ollama">
        <h2 class="guide-page-title">Установите Ollama</h2>
        <p class="guide-page-lead">Ollama — бесплатная программа, которая запускает модели на вашем компьютере. Аккаунт и оплата не нужны.</p>
        <ol class="guide-list">
          <li>Откройте <b>ollama.com/download</b>, выберите <b>Windows</b> и нажмите <b>Download manually</b> — скачается установщик.</li>
          <li>Запустите скачанный установщик и дождитесь окончания установки.</li>
          <li>После установки Ollama останется работать в фоне — на этом шаге больше ничего делать не нужно.</li>
        </ol>
        <p style="margin-top:14px">
          <a class="btn btn-primary" href="https://ollama.com/download/windows" target="_blank" rel="noopener">${icon('download')} Открыть ollama.com/download</a>
        </p>
        <figure class="guide-shot">
          <button type="button" class="guide-shot-link" data-guide-image="assets/guide/ollama-download-full.png">
            <img src="assets/guide/ollama-download.jpg" alt="Страница загрузки Ollama для Windows">
            <span class="guide-zoom">Открыть крупно</span>
          </button>
          <figcaption>1 — выберите Windows, 2 — нажмите «Download manually».</figcaption>
        </figure>
        <div class="guide-note">${icon('info')} Нужен Windows 10/11 64-bit. Установщик занимает около 1 ГБ, модели скачиваются отдельно на следующем шаге.</div>
      </section>

      <section class="guide-page" data-step="2" data-path="ollama">
        <h2 class="guide-page-title">Скачайте модель</h2>
        <p class="guide-page-lead">Модель — это «мозг», который разбирает ваши траты. Её нужно скачать один раз, потом интернет не нужен.</p>
        <ol class="guide-list">
          <li>Нажмите <b>Win + R</b>, введите <b>cmd</b> и нажмите Enter.</li>
          <li>Вставьте команду ниже и нажмите Enter.</li>
          <li>Дождитесь надписи <b>success</b>. Скачается около 2 ГБ.</li>
        </ol>
        <div class="guide-code">
          <code>ollama pull qwen2.5:3b-instruct</code>
          <button type="button" class="btn btn-sm" data-copy="ollama pull qwen2.5:3b-instruct">Скопировать</button>
        </div>
        <figure class="guide-shot">
          <button type="button" class="guide-shot-link" data-guide-image="assets/guide/ollama-pull-full.png">
            <img src="assets/guide/ollama-pull.jpg" alt="Команда ollama pull в командной строке">
            <span class="guide-zoom">Открыть крупно</span>
          </button>
          <figcaption>1 — команда для скачивания модели, 2 — сообщение «success» в конце.</figcaption>
        </figure>
        <h3 class="guide-sub">Если компьютер мощный</h3>
        <p class="guide-text">Можно взять модель поумнее — она точнее разбирает сложные фразы, но отвечает медленнее и занимает около 4,7 ГБ. Скачивается такой же командой:</p>
        <div class="guide-code">
          <code>ollama pull qwen2.5:7b-instruct</code>
          <button type="button" class="btn btn-sm" data-copy="ollama pull qwen2.5:7b-instruct">Скопировать</button>
        </div>
        <div class="guide-note">${icon('info')} Ориентир: 8 ГБ ОЗУ — берите 3B, 16 ГБ — можно 7B. После скачивания модель остаётся на диске.</div>
      </section>

      <section class="guide-page" data-step="3" data-path="ollama">
        <h2 class="guide-page-title">Сохраните настройки</h2>
        <p class="guide-page-lead">Модель уже работает локально. Осталось указать её в приложении — адрес обычно менять не нужно.</p>
        <label class="field guide-field"><span>Адрес Ollama</span>
          <input id="guide-ollama-url" type="text" value="${esc(defaultOllamaUrl)}" spellcheck="false">
          <span class="field-hint">Локальный адрес Ollama. Менять не нужно, если программа установлена на этом компьютере.</span>
        </label>
        <label class="field guide-field"><span>Модель</span>
          <input id="guide-ollama-model" type="text" value="${esc(defaultOllamaModel)}" spellcheck="false">
          <span class="field-hint">Должна совпадать с той, что вы скачали командой ollama pull.</span>
        </label>
        <div class="guide-model-grid">
          <button type="button" class="guide-model guide-model-pick active" data-ollama-model="qwen2.5:3b-instruct">
            <span class="guide-model-top"><b>qwen2.5:3b-instruct</b><span class="guide-model-best">лучший выбор</span></span>
            <span class="guide-model-price">около 2 ГБ</span>
            <small>Для 8 ГБ ОЗУ. Быстрее, хватает для трат.</small>
          </button>
          <button type="button" class="guide-model guide-model-pick" data-ollama-model="qwen2.5:7b-instruct">
            <span class="guide-model-top"><b>qwen2.5:7b-instruct</b></span>
            <span class="guide-model-price">около 4,7 ГБ</span>
            <small>Для 16 ГБ ОЗУ. Точнее, но медленнее.</small>
          </button>
        </div>
        <div class="guide-note">${icon('info')} После сохранения нажмите «Проверить подключение» в настройках. Первый ответ может занять несколько секунд — модель загружается в память.</div>
      </section>

    </div>
    <div class="guide-nav">
      <div class="form-error guide-error" id="guide-error"></div>
      <div class="guide-nav-row">
        <button type="button" class="btn" id="guide-back" disabled>Назад</button>
        <span class="guide-nav-hint" id="guide-nav-hint">Выберите способ подключения</span>
        <button type="button" class="btn btn-primary" id="guide-next">Далее</button>
      </div>
    </div>`;

  openModal(html, (root) => {
    const guideBody = $('#guide-body', root);
    const pages = $$('.guide-page', root);
    const dots = $$('.guide-dot', root);
    const back = $('#guide-back', root);
    const next = $('#guide-next', root);
    const stepLabel = $('#guide-step-label', root);
    const navHint = $('#guide-nav-hint', root);
    const error = $('#guide-error', root);
    let step = 0;
    let path = '';

    const hints = {
      '0': 'Выберите способ подключения',
      '1:api': 'Адрес уже заполнен — выберите модель',
      '2:api': 'Ключ хранится только на этом компьютере',
      '3:api': 'Проверьте данные и сохраните',
      '1:ollama': 'Ollama работает в фоне, окно закрывать не нужно',
      '2:ollama': 'Модель скачивается один раз',
      '3:ollama': 'Модель должна совпадать со скачанной'
    };

    function updateApiSummary() {
      const url = $('#guide-api-url', root);
      const model = $('#guide-api-model', root);
      const key = $('#guide-api-key', root);
      const summaryUrl = $('#guide-summary-url', root);
      const summaryModel = $('#guide-summary-model', root);
      const summaryKey = $('#guide-summary-key', root);
      if (summaryUrl) summaryUrl.textContent = url?.value.trim() || '—';
      if (summaryModel) summaryModel.textContent = model?.value.trim() || '—';
      if (summaryKey) {
        summaryKey.textContent = key?.value.trim()
          ? 'Новый ключ будет сохранён'
          : (hasKey ? 'Используется сохранённый ключ' : 'Ключ не указан');
      }
    }

    function apply() {
      pages.forEach((page) => {
        const pageStep = Number(page.dataset.step);
        const pagePath = page.dataset.path || '';
        page.classList.toggle('is-active', pageStep === step && (pageStep === 0 || pagePath === path));
      });
      dots.forEach((dot, index) => dot.classList.toggle('is-done', index <= step));
      stepLabel.textContent = `Шаг ${step + 1} из 4`;
      back.disabled = step === 0;
      next.disabled = step === 0 && !path;
      next.innerHTML = step === 3 ? `${icon('check')} Сохранить настройки` : 'Далее';
      navHint.textContent = step === 0 ? hints['0'] : (hints[`${step}:${path}`] || '');
      error.textContent = '';
      if (guideBody) guideBody.scrollTop = 0;
    }

    $$('[data-guide-path]', root).forEach((card) => {
      card.addEventListener('click', () => {
        path = card.dataset.guidePath;
        $$('[data-guide-path]', root).forEach((item) => item.classList.toggle('active', item === card));
        next.disabled = false;
      });
    });

    $$('[data-guide-model]', root).forEach((button) => {
      button.addEventListener('click', () => {
        const input = $('#guide-api-model', root);
        if (input) input.value = button.dataset.guideModel;
        $$('[data-guide-model]', root).forEach((item) => item.classList.toggle('active', item === button));
      });
    });

    $$('[data-ollama-model]', root).forEach((button) => {
      button.addEventListener('click', () => {
        const input = $('#guide-ollama-model', root);
        if (input) input.value = button.dataset.ollamaModel;
        $$('[data-ollama-model]', root).forEach((item) => item.classList.toggle('active', item === button));
      });
    });

    $$('[data-guide-image]', root).forEach((button) => {
      button.addEventListener('click', () => openImageLightbox(button.dataset.guideImage));
    });

    $$('[data-copy]', root).forEach((button) => {
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(button.dataset.copy);
          toast('Команда скопирована', 'ok');
        } catch {
          toast('Не удалось скопировать', 'error');
        }
      });
    });

    back.addEventListener('click', () => {
      if (step === 0) return;
      step -= 1;
      apply();
    });

    next.addEventListener('click', async () => {
      error.textContent = '';

      if (step === 0) {
        if (!path) return;
        step = 1;
        apply();
        return;
      }

      if (path === 'api' && step === 1) {
        const url = $('#guide-api-url', root)?.value.trim() || '';
        const model = $('#guide-api-model', root)?.value.trim() || '';
        if (!/^https?:\/\//i.test(url)) {
          error.textContent = 'Адрес API должен начинаться с http:// или https://';
          return;
        }
        if (!model) {
          error.textContent = 'Укажите модель — например, qwen/qwen3.5-9b';
          return;
        }
      }

      if (path === 'api' && step === 2) {
        const key = $('#guide-api-key', root)?.value.trim() || '';
        if (!key && !hasKey) {
          error.textContent = 'Вставьте API-ключ из Polza.ai';
          return;
        }
      }

      if (step < 3) {
        step += 1;
        if (path === 'api' && step === 3) updateApiSummary();
        apply();
        return;
      }

      const original = next.innerHTML;
      next.disabled = true;
      next.innerHTML = '<span class="spinner small"></span> Сохраняю…';

      let patch;
      if (path === 'api') {
        const url = $('#guide-api-url', root)?.value.trim() || '';
        const model = $('#guide-api-model', root)?.value.trim() || '';
        const key = $('#guide-api-key', root)?.value.trim() || '';
        patch = { aiProvider: 'openai', apiUrl: url, apiModel: model };
        if (key) patch.apiKey = key;
      } else {
        const url = $('#guide-ollama-url', root)?.value.trim() || '';
        const model = $('#guide-ollama-model', root)?.value.trim() || '';
        if (!/^https?:\/\//i.test(url)) {
          next.disabled = false;
          next.innerHTML = original;
          error.textContent = 'Адрес Ollama должен начинаться с http://';
          return;
        }
        if (!model) {
          next.disabled = false;
          next.innerHTML = original;
          error.textContent = 'Укажите модель, которую скачали';
          return;
        }
        patch = { aiProvider: 'ollama', ollamaUrl: url, model };
      }

      const ok = await saveSettings(patch, true);
      if (!ok) {
        next.disabled = false;
        next.innerHTML = original;
        error.textContent = 'Не удалось сохранить настройки. Попробуйте ещё раз.';
        return;
      }

      closeModal();
      toast('Настройки сохранены. Проверьте подключение', 'ok');
      if (location.hash !== '#/settings') {
        navigateTo('#/settings');
      } else {
        renderView();
      }
      setTimeout(() => {
        const card = document.getElementById('ai-settings-card');
        if (card) card.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, 80);
    });

    apply();
  }, { wide: true, className: 'guide-modal' });
}

/* ------------------------------------------------------------------ */
/*  AI modal                                                          */
/* ------------------------------------------------------------------ */

function openAiModal() {
  state.aiItems = null;
  state.aiReply = '';
  state.aiRaw = '';
  state.aiUsedAi = false;
  state.aiElapsed = '';
  state.aiBusy = false;
  clearInterval(aiTimer);

  const examples = [
    'вчера продукты 2450 и такси 380',
    'зарплата 120000 на основную карту',
    'перевёл 5000 с карты на наличные',
    '3 декабря кафе 1200, аптека 640'
  ];

  const html = `<div class="modal-head ai-head">
      <span class="ai-badge">${icon('sparkles')}</span>
      <div><h2>Добавить с помощью ИИ</h2><p class="muted">Опишите траты текстом</p></div>
      <button class="icon-btn" data-close title="Закрыть">${icon('x')}</button>
    </div>
    <div class="modal-body" id="ai-body">
      <textarea id="ai-text" class="ai-text" rows="4" placeholder="Например: вчера продукты 2450, такси 380, зарплата 120000…" autofocus></textarea>
      <div class="examples">
        ${examples.map((example) => `<button type="button" class="chip" data-example="${esc(example)}">${esc(example)}</button>`).join('')}
      </div>
      <div class="ai-hint">${icon('info')} Модель: <b>${esc(activeAiModel() || 'не выбрана')}</b> · понимает несколько операций, даты, суммы и переводы</div>
      <div class="form-error" id="ai-error"></div>
      <div class="modal-foot">
        <span class="muted small ai-shortcut-hint">Ctrl + Enter — разобрать</span>
        <div class="foot-right">
          <button type="button" class="btn" data-close>Отмена</button>
          <button type="button" class="btn btn-primary" id="ai-parse">${icon('sparkles')} Разобрать</button>
        </div>
      </div>
    </div>`;

  openModal(html, (root) => {
    const textarea = $('#ai-text', root);
    textarea.focus();
    $$('[data-example]', root).forEach((button) => {
      button.addEventListener('click', () => {
        textarea.value = button.dataset.example;
        textarea.focus();
      });
    });
    const start = () => parseAiText(textarea.value);
    $('#ai-parse', root).addEventListener('click', start);
    textarea.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        start();
      }
    });
  }, { wide: true });
}

async function parseAiText(text) {
  if (state.aiBusy) return;
  if (!text.trim()) return toast('Опишите операции текстом', 'error');
  const body = $('#ai-body');
  if (!body) return;

  aiLastText = text;
  state.aiBusy = true;
  const started = Date.now();
  body.innerHTML = `<div class="ai-wait">
    <span class="ai-orbit">${icon('sparkles')}</span>
    <h3>Разбираю текст</h3>
    <p class="muted" id="ai-wait-label">Модель думает…</p>
    <div class="ai-wait-actions">
      <button type="button" class="btn" id="ai-cancel">Прервать</button>
    </div>
    <p class="ai-wait-note">Отмена останавливает генерацию, но провайдер может списать уже обработанные токены.</p>
  </div>`;
  $('#ai-cancel', body).addEventListener('click', cancelAiParse);
  clearInterval(aiTimer);
  aiTimer = setInterval(() => {
    const label = $('#ai-wait-label');
    if (label) label.textContent = `Модель думает… ${((Date.now() - started) / 1000).toFixed(0)} с`;
  }, 500);

  const controller = new AbortController();
  aiAbort = controller;
  const requestId = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  aiRequestId = requestId;

  try {
    const response = await api.post('/api/ai/parse', { text, requestId }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    state.aiItems = response.items || [];
    state.aiReply = response.reply || '';
    state.aiRaw = response.rawResponse || '';
    state.aiUsedAi = !!response.usedAi;
    state.aiElapsed = response.elapsedMs ? (response.elapsedMs / 1000).toFixed(1) : '';
    renderAiResults();
  } catch (error) {
    if (controller.signal.aborted || (error && error.name === 'AbortError')) return;
    renderAiError(error.message);
  } finally {
    if (aiAbort === controller) aiAbort = null;
    if (aiRequestId === requestId) aiRequestId = '';
    state.aiBusy = false;
    clearInterval(aiTimer);
  }
}

function cancelAiRequest(requestId) {
  if (!requestId) return;
  try {
    fetch('/api/ai/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
      keepalive: true
    }).catch(() => {});
  } catch {
    /* отмена — вспомогательный запрос, ошибку не показываем */
  }
}

function cancelAiParse() {
  const text = aiLastText;
  cancelAiRequest(aiRequestId);
  if (aiAbort) {
    aiAbort.abort();
    aiAbort = null;
  }
  aiRequestId = '';
  state.aiBusy = false;
  clearInterval(aiTimer);
  aiTimer = null;
  openAiModal();
  const textarea = $('#ai-text');
  if (textarea) {
    textarea.value = text;
    textarea.focus();
  }
  toast('Разбор прерван, текст сохранён');
}

function renderAiError(message) {
  const body = $('#ai-body');
  if (!body) return;
  body.innerHTML = `<div class="ai-error-box">
    <span class="state-icon">${icon('info')}</span>
    <h3>Не получилось</h3>
    <p>${esc(message)}</p>
    ${aiRawBlock()}
    <div class="empty-actions">
      <button class="btn btn-primary" data-action="ai-again">Попробовать ещё</button>
      <button class="btn" data-action="ai-settings">Настройки ИИ</button>
    </div>
  </div>`;
}

function aiCategoryOptions(item) {
  const type = item.type === 'income' ? 'income' : 'expense';
  const list = state.categories.filter((c) => c.type === type).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  let options = '<option value="">Без категории</option>';
  const hasSelected = item.categoryId && list.some((c) => c.id === item.categoryId);
  if (!hasSelected && item.categoryName) {
    options = `<option value="__custom" selected>Создать «${esc(item.categoryName)}»</option>` + options;
  }
  options += list.map((c) =>
    `<option value="${c.id}" ${c.id === item.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  return options;
}

function aiItemHTML(item, index) {
  const isTransfer = item.type === 'transfer';
  return `<div class="ai-card" data-ai="${index}">
    <div class="ai-card-top">
      <div class="seg seg-xs">
        <button type="button" data-ai-type="expense" class="${item.type === 'expense' ? 'active' : ''}">Расход</button>
        <button type="button" data-ai-type="income" class="${item.type === 'income' ? 'active' : ''}">Доход</button>
        <button type="button" data-ai-type="transfer" class="${item.type === 'transfer' ? 'active' : ''}">Перевод</button>
      </div>
      ${item.manual ? '<span class="ai-manual">вручную</span>' : ''}
      <div class="ai-amount">
        <input data-ai-field="amount" inputmode="decimal" placeholder="0" value="${item.amount ? esc(moneyPlain(item.amount)) : ''}" aria-label="Сумма">
        <span>${esc(state.settings.currency || '₽')}</span>
      </div>
      <button type="button" class="icon-btn" data-ai-remove title="Убрать">${icon('x')}</button>
    </div>
    <div class="ai-fields">
      <label class="field"><span>Дата</span><input type="date" data-ai-field="date" value="${esc(item.date)}"></label>
      ${isTransfer ? `
        <label class="field"><span>Со счёта</span><select data-ai-select="account">${accountOptions(item.accountId, 'Выберите счёт')}</select></label>
        <label class="field"><span>На счёт</span><select data-ai-select="toAccount">${accountOptions(item.toAccountId, 'Выберите счёт')}</select></label>
      ` : `
        <label class="field"><span>Категория</span><select data-ai-select="category">${aiCategoryOptions(item)}</select></label>
        <label class="field"><span>Счёт</span><select data-ai-select="account">${accountOptions(item.accountId, 'По умолчанию')}</select></label>
      `}
      <label class="field"><span>Член семьи</span><select data-ai-select="member">${memberOptions(item.memberId)}</select></label>
      <label class="field span-2"><span>Комментарий</span><input data-ai-field="comment" maxlength="200" value="${esc(item.comment || '')}" placeholder="Необязательно"></label>
    </div>
  </div>`;
}

function blankAiItem() {
  return {
    type: 'expense',
    amount: 0,
    date: todayISO(),
    categoryId: null,
    categoryName: '',
    accountId: state.settings.defaultAccountId || state.accounts[0]?.id || '',
    toAccountId: null,
    memberId: state.settings.defaultMemberId || '',
    comment: '',
    manual: true
  };
}

function aiRawBlock() {
  if (!state.aiRaw) return '';
  const raw = state.aiRaw.length > 8000 ? state.aiRaw.slice(0, 8000) + '\n…' : state.aiRaw;
  return `<details class="ai-raw">
    <summary>Ответ ИИ</summary>
    <div class="ai-raw-head"><span>Сырой ответ модели</span><button type="button" class="btn btn-sm" data-action="copy-ai-raw">Скопировать</button></div>
    <pre>${esc(raw)}</pre>
  </details>`;
}

function renderAiResults() {
  const body = $('#ai-body');
  if (!body) return;
  const items = state.aiItems || [];

  if (!items.length) {
    body.innerHTML = `<div class="ai-empty">
      <span class="state-icon">${icon('search')}</span>
      <h3>${esc(state.aiReply || 'Не нашёл операций')}</h3>
      <p>Попробуйте написать конкретнее: «продукты 2400», «вчера такси 380», «зарплата 120000».</p>
      ${aiRawBlock()}
      <div class="empty-actions">
        <button class="btn btn-primary" data-action="ai-again">Попробовать ещё</button>
        <button class="btn" data-action="new-tx">Добавить вручную</button>
      </div>
    </div>`;
    return;
  }

  const manualCount = items.filter((item) => item.manual).length;
  body.innerHTML = `<div class="ai-reply">${icon('check')} ${esc(state.aiReply)}<span class="ai-source ${state.aiUsedAi ? 'ai' : 'local'}">${state.aiUsedAi ? 'ИИ' : 'локально'}${state.aiElapsed ? ` · ${state.aiElapsed} с` : ''}</span></div>
    ${state.aiUsedAi ? `<div class="ai-parsed">${manualCount ? `Распознано: <b>${items.length - manualCount}</b> · вручную: <b>${manualCount}</b>` : `Приложение распознало: <b>${items.length}</b> ${plural(items.length, 'операцию', 'операции', 'операций')}`}</div>` : ''}
    <div class="ai-list">${items.map(aiItemHTML).join('')}</div>
    <button type="button" class="btn btn-ghost ai-add" data-action="ai-add">${icon('plus')} Добавить операцию</button>
    ${aiRawBlock()}
    <div class="form-error" id="ai-error"></div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-action="ai-again">${icon('pencil')} Ещё раз</button>
      <div class="foot-right">
        <button type="button" class="btn" data-close>Отмена</button>
        <button type="button" class="btn btn-primary" data-action="ai-confirm">${icon('check')} Добавить ${items.length} ${plural(items.length, 'операцию', 'операции', 'операций')}</button>
      </div>
    </div>`;

  const root = body;
  $$('[data-ai]', root).forEach((card) => {
    const index = Number(card.dataset.ai);
    const item = state.aiItems[index];

    $$('[data-ai-type]', card).forEach((button) => {
      button.addEventListener('click', () => {
        const nextType = button.dataset.aiType;
        if (item.type === nextType) return;
        item.type = nextType;
        if (nextType === 'transfer') {
          item.categoryId = null;
          item.categoryName = '';
          if (!item.toAccountId) {
            item.toAccountId = state.accounts.find((a) => a.id !== item.accountId)?.id || '';
            item.toAccountName = findAccount(item.toAccountId)?.name || '';
          }
        } else {
          item.categoryType = nextType;
          item.categoryId = null;
          item.categoryName = '';
        }
        renderAiResults();
      });
    });

    $$('[data-ai-field]', card).forEach((input) => {
      input.addEventListener('input', () => {
        const field = input.dataset.aiField;
        item[field] = field === 'amount' ? parseAmountInput(input.value) : input.value;
      });
    });

    $$('[data-ai-select]', card).forEach((select) => {
      select.addEventListener('change', () => {
        const field = select.dataset.aiSelect;
        if (field === 'category') {
          if (select.value === '__custom') {
            item.categoryId = null;
          } else if (!select.value) {
            item.categoryId = null;
            item.categoryName = '';
          } else {
            item.categoryId = select.value;
            item.categoryName = findCategory(select.value)?.name || '';
          }
        } else if (field === 'account') {
          item.accountId = select.value || null;
          item.accountName = findAccount(select.value)?.name || '';
        } else if (field === 'toAccount') {
          item.toAccountId = select.value || null;
          item.toAccountName = findAccount(select.value)?.name || '';
        } else if (field === 'member') {
          item.memberId = select.value || null;
          item.memberName = findMember(select.value)?.name || '';
        }
      });
    });

    $('[data-ai-remove]', card)?.addEventListener('click', () => {
      state.aiItems.splice(index, 1);
      renderAiResults();
    });
  });
  enhanceAllSelects(body);
}

async function confirmAi() {
  const items = state.aiItems || [];
  if (!items.length) return;
  const error = $('#ai-error');
  const payload = [];

  for (const item of items) {
    const amount = Number(item.amount) || 0;
    if (amount <= 0) {
      if (error) error.textContent = 'У одной из операций нулевая сумма';
      return;
    }
    if (item.type === 'transfer') {
      if (!item.accountId || !item.toAccountId) {
        if (error) error.textContent = 'Для перевода выберите оба счёта';
        return;
      }
      if (item.accountId === item.toAccountId) {
        if (error) error.textContent = 'Счета перевода должны различаться';
        return;
      }
    }
    payload.push({
      date: item.date || todayISO(),
      type: item.type,
      amount,
      categoryId: item.type === 'transfer' ? null : (item.categoryId || null),
      categoryName: item.type === 'transfer' ? null : (item.categoryId ? null : (item.categoryName || null)),
      accountId: item.accountId || state.settings.defaultAccountId,
      toAccountId: item.type === 'transfer' ? item.toAccountId : null,
      memberId: item.memberId || null,
      comment: item.comment || '',
      source: 'ai'
    });
  }

  const button = $('[data-action="ai-confirm"]');
  if (button) { button.disabled = true; button.innerHTML = '<span class="spinner small"></span> Добавляю…'; }
  try {
    const result = await api.post('/api/transactions/bulk', { items: payload });
    await refreshState();
    closeModal();
    renderNav();
    await renderView();
    const skipped = result.skipped ? `, пропущено ${result.skipped}` : '';
    toast(`Добавлено ${result.added} ${plural(result.added, 'операция', 'операции', 'операций')}${skipped}`, 'ok');
    if (result.errors?.length) toast(result.errors[0], 'error');
  } catch (err) {
    if (error) error.textContent = err.message;
    if (button) { button.disabled = false; button.innerHTML = `${icon('check')} Попробовать снова`; }
  }
}

/* ------------------------------------------------------------------ */
/*  Modal & toast                                                     */
/* ------------------------------------------------------------------ */

function openModal(html, onMount, options = {}) {
  setDrawer(false);
  closeModal();
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay" data-overlay>
    <div class="modal ${options.wide ? 'modal-wide' : ''} ${options.className || ''}" role="dialog" aria-modal="true">${html}</div>
  </div>`;
  document.body.classList.add('modal-open');
  modalOnClose = options.onClose || null;

  const overlay = $('[data-overlay]', root);
  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay) closeModal();
  });
  $$('[data-close]', root).forEach((button) => button.addEventListener('click', closeModal));

  if (onMount) onMount($('.modal', root));
  enhanceAllSelects($('.modal', root));
  return $('.modal', root);
}

function openImageLightbox(src) {
  const root = $('#image-lightbox');
  if (!root || !src) return;
  const image = $('#image-lightbox-img', root);
  if (!image) return;
  image.src = src;
  image.alt = 'Скриншот из инструкции';
  root.hidden = false;
  document.body.classList.add('lightbox-open');
}

function closeImageLightbox() {
  const root = $('#image-lightbox');
  if (!root || root.hidden) return;
  root.hidden = true;
  const image = $('#image-lightbox-img', root);
  if (image) image.removeAttribute('src');
  document.body.classList.remove('lightbox-open');
}

function closeModal() {
  const root = $('#modal-root');
  closeAllCustomSelects();
  closeImageLightbox();
  if (aiAbort) {
    cancelAiRequest(aiRequestId);
    aiAbort.abort();
    aiAbort = null;
    aiRequestId = '';
    state.aiBusy = false;
  }
  if (!root || !root.innerHTML.trim()) return;
  const callback = modalOnClose;
  modalOnClose = null;
  root.innerHTML = '';
  document.body.classList.remove('modal-open');
  clearInterval(aiTimer);
  aiTimer = null;
  if (callback) callback();
}

function confirmDialog({ title, message, confirmText = 'Удалить', danger = true }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    openModal(`<div class="modal-head">
        <div><h2>${esc(title)}</h2></div>
        <button class="icon-btn" data-close>${icon('x')}</button>
      </div>
      <div class="modal-body">
        <p class="confirm-text">${message}</p>
        <div class="modal-foot">
          <span></span>
          <div class="foot-right">
            <button class="btn" data-confirm-cancel>Отмена</button>
            <button class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-confirm-ok>${esc(confirmText)}</button>
          </div>
        </div>
      </div>`, (root) => {
      $('[data-confirm-ok]', root).addEventListener('click', () => { finish(true); closeModal(); });
      $('[data-confirm-cancel]', root).addEventListener('click', () => { finish(false); closeModal(); });
      $('[data-close]', root).addEventListener('click', () => finish(false));
    }, { onClose: () => finish(false) });
  });
}

function toast(message, type = 'ok') {
  const root = $('#toast-root');
  if (!root) return;
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.innerHTML = `${icon(type === 'error' ? 'info' : 'check')}<span>${esc(message)}</span>`;
  root.appendChild(item);
  requestAnimationFrame(() => item.classList.add('show'));
  setTimeout(() => {
    item.classList.remove('show');
    setTimeout(() => item.remove(), 250);
  }, 3600);
}

function downloadBlob(text, filename, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportTransactions(txs, filename) {
  const typeLabel = (type) => type === 'income' ? 'Доход' : type === 'transfer' ? 'Перевод' : 'Расход';
  const rows = [['Дата', 'Тип', 'Категория', 'Сумма', 'Счёт', 'Член семьи', 'Комментарий']];
  const sorted = txs.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  for (const tx of sorted) {
    rows.push([
      tx.date,
      typeLabel(tx.type),
      findCategory(tx.categoryId)?.name || '',
      String(tx.amount).replace('.', ','),
      findAccount(tx.accountId)?.name || '',
      findMember(tx.memberId)?.name || '',
      tx.comment || ''
    ]);
  }
  const text = '\uFEFF' + rows.map((row) =>
    row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  downloadBlob(text, filename || `denyak-${todayISO()}.csv`, 'text/csv;charset=utf-8');
}

/* ------------------------------------------------------------------ */
/*  Global events                                                     */
/* ------------------------------------------------------------------ */

function bindGlobalEvents() {
  document.addEventListener('click', (event) => {
    const hashLink = event.target.closest('a[href^="#/"]');
    if (hashLink && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      navigateTo(hashLink.getAttribute('href'));
      return;
    }
    if (event.target.closest('[data-lightbox-close]')) {
      closeImageLightbox();
      return;
    }
    const lightbox = $('#image-lightbox');
    if (lightbox && !lightbox.hidden && event.target === lightbox) {
      closeImageLightbox();
      return;
    }
    const element = event.target.closest('[data-action]');
    if (!element) return;
    const action = element.dataset.action;
    handleAction(action, element, event);
  });

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape' && !$('#image-lightbox')?.hidden) {
      event.preventDefault();
      closeImageLightbox();
      return;
    }
    if (event.key === 'Escape' && activeCustomSelect) {
      event.preventDefault();
      closeAllCustomSelects();
      return;
    }
    if (event.key === 'Escape' && $('#modal-root')?.innerHTML.trim()) {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyK') {
      event.preventDefault();
      if (!$('#modal-root')?.innerHTML.trim()) openAiModal();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      if (!$('#modal-root')?.innerHTML.trim()) openTxCardsModal();
      return;
    }
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
      const target = event.target.closest('[data-action][role="button"]');
      if (target) { event.preventDefault(); target.click(); }
    }
  });

  document.addEventListener('change', (event) => {
    const filter = event.target.closest('[data-dash-filter]');
    if (filter) {
      state.filters[filter.dataset.dashFilter] = filter.value;
      renderView();
    }
  });

  document.addEventListener('mouseover', (event) => {
    const target = event.target.closest('[data-tip]');
    const tooltip = $('#tooltip');
    if (!target || !tooltip) return;
    tooltip.textContent = target.dataset.tip;
    tooltip.hidden = false;
    placeChartTip(event.clientX, event.clientY);
  });
  document.addEventListener('mousemove', (event) => {
    placeChartTip(event.clientX, event.clientY);
  });
  document.addEventListener('mouseout', (event) => {
    if (event.target.closest('[data-tip]')) hideChartTip();
  });
  document.addEventListener('touchstart', (event) => {
    const target = event.target.closest('[data-tip]');
    if (!target) {
      hideChartTip();
      return;
    }
    const tooltip = $('#tooltip');
    if (!tooltip) return;
    const touch = event.touches[0];
    tooltip.textContent = target.dataset.tip;
    tooltip.hidden = false;
    placeChartTip(touch.clientX, touch.clientY);
  }, { passive: true });
  window.addEventListener('scroll', hideChartTip, { passive: true });
}

function placeChartTip(x, y) {
  const tooltip = $('#tooltip');
  if (!tooltip || tooltip.hidden) return;
  const pad = 8;
  const width = tooltip.offsetWidth;
  const height = tooltip.offsetHeight;
  let left = x + 12;
  let top = y - 10;
  if (left + width > window.innerWidth - pad) left = window.innerWidth - width - pad;
  if (left < pad) left = pad;
  if (top + height > window.innerHeight - pad) top = window.innerHeight - height - pad;
  if (top < pad) top = pad;
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideChartTip() {
  const tooltip = $('#tooltip');
  if (tooltip) tooltip.hidden = true;
}

async function handleAction(action, element, event) {
  switch (action) {
    case 'reload':
      renderView();
      break;
    case 'open-ai':
      openAiModal();
      break;
    case 'feedback':
      openFeedback();
      break;
    case 'toggle-menu':
      setDrawer(!$('.sidebar')?.classList.contains('open'));
      break;
    case 'refresh-view':
      try {
        await refreshState();
        applyTheme(state.settings.theme || 'light');
        renderNav();
        await renderView();
        toast('Данные обновлены', 'ok');
      } catch (error) {
        toast(error.message, 'error');
      }
      break;
    case 'toggle-filters': {
      const card = $('.filters-card');
      state.filtersOpen = !state.filtersOpen;
      if (card) card.classList.toggle('open', state.filtersOpen);
      break;
    }
    case 'copy-lan-link':
      try {
        await navigator.clipboard.writeText($('#lan-link')?.value || '');
        toast('Ссылка скопирована', 'ok');
      } catch {
        toast('Не удалось скопировать ссылку', 'error');
      }
      break;
    case 'rotate-lan-token': {
      const confirmed = await confirmDialog({
        title: 'Обновить код доступа?',
        message: 'Старые ссылки и QR-коды перестанут работать. Телефонам и другим компьютерам нужно будет отсканировать новый QR.',
        confirmText: 'Обновить код'
      });
      if (!confirmed) break;
      try {
        await api.post('/api/network/rotate');
        toast('Код доступа обновлён', 'ok');
        await renderSettings();
      } catch (error) {
        toast(error.message, 'error');
      }
      break;
    }
    case 'copy-ai-raw':
      if (!state.aiRaw) break;
      try {
        await navigator.clipboard.writeText(state.aiRaw);
        toast('Ответ ИИ скопирован', 'ok');
      } catch {
        toast('Не удалось скопировать ответ', 'error');
      }
      break;
    case 'open-ai-guide':
      openAiGuide();
      break;
    case 'new-tx':
      openTxCardsModal();
      break;
    case 'tx-card-add': {
      const root = element.closest('.modal');
      txDraft.push(blankTxItem());
      renderTxCards(root);
      const list = $('#tx-cards', root);
      if (list) list.scrollTop = list.scrollHeight;
      const amount = $(`[data-tx="${txDraft.length - 1}"] [data-tx-field="amount"]`, root);
      if (amount) amount.focus({ preventScroll: true });
      break;
    }
    case 'tx-cards-save':
      await saveTxCards(element);
      break;
    case 'open-import':
      navigateTo('#/import');
      break;
    case 'period-prev':
      shiftPeriod(-1);
      break;
    case 'period-next':
      shiftPeriod(1);
      break;
    case 'set-period': {
      const period = element.dataset.period;
      if (period === 'custom') {
        openCustomPeriod();
        return;
      }
      if (!['month', 'year', 'all'].includes(period)) return;
      state.period = period;
      renderView();
      break;
    }
    case 'toggle-theme': {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      renderNav();
      if (state.view === 'settings') renderView();
      await saveSettings({ theme: next }, true);
      break;
    }
    case 'set-theme':
      applyTheme(element.dataset.theme);
      renderNav();
      renderView();
      await saveSettings({ theme: element.dataset.theme }, true);
      break;
    case 'cat-tab': {
      const type = element.dataset.type === 'income' ? 'income' : 'expense';
      state.catTab = type;
      $$('[data-action="cat-tab"]').forEach((button) => {
        button.classList.toggle('active', button.dataset.type === type);
      });

      const holder = $('#cat-overview-table');
      const data = state.overviewCats;
      if (holder && data) {
        // Обновляем только таблицу: без скелетона и полной перерисовки,
        // поэтому страница не прыгает вверх на телефоне.
        const card = holder.closest('.card');
        const topBefore = card ? card.getBoundingClientRect().top : null;
        holder.innerHTML = categoryTable(
          type === 'income' ? data.income : data.expense,
          type === 'income' ? data.incomeTotal : data.expenseTotal
        );
        const topAfter = card ? card.getBoundingClientRect().top : null;
        if (topBefore != null && topAfter != null && Math.abs(topAfter - topBefore) > 1) {
          window.scrollBy(0, topAfter - topBefore);
        }
      } else {
        const scrollY = window.scrollY;
        await renderView();
        window.scrollTo({ top: scrollY, left: 0, behavior: 'auto' });
      }
      break;
    }
    case 'new-category':
      openCategoryModal();
      break;
    case 'edit-category':
      openCategoryModal(findCategory(element.dataset.id));
      break;
    case 'new-account':
      openAccountModal();
      break;
    case 'edit-account':
      openAccountModal(findAccount(element.dataset.id));
      break;
    case 'new-member':
      openMemberModal();
      break;
    case 'edit-member':
      openMemberModal(findMember(element.dataset.id));
      break;
    case 'edit-tx': {
      if (event.target.closest('[data-action="delete-tx"], [data-action="mass-check"]')) return;
      if (massSelect) {
        toggleMassTx(element, element.dataset.id);
        break;
      }
      const tx = state.txAll.find((t) => t.id === element.dataset.id);
      if (tx) openTxModal(tx);
      break;
    }
    case 'mass-check':
      toggleMassTx(element.closest('.tx-row'), element.dataset.id);
      break;
    case 'mass-toggle':
      if (!state.txAll.length) break;
      setMassSelect(!massSelect);
      break;
    case 'mass-cancel':
      setMassSelect(false);
      break;
    case 'mass-delete': {
      const count = selectedTx.size;
      if (!count) break;
      const ok = await confirmDialog({
        title: `Удалить ${count} ${plural(count, 'операцию', 'операции', 'операций')}?`,
        message: 'Выбранные операции исчезнут из списка. Это действие нельзя отменить.',
        confirmText: 'Удалить'
      });
      if (ok) await massDeleteSelected();
      break;
    }
    case 'delete-tx':
      event.stopPropagation();
      await deleteTransaction(element.dataset.id);
      break;
    case 'export-tx':
      exportTransactions(filteredTx(), `denyak-${periodLabel().replace(/\s/g, '-')}.csv`);
      break;
    case 'reset-tx-filters':
      state.txFilters = { type: 'all', categoryId: '', accountId: '', memberId: '', q: '' };
      await renderView();
      break;
    case 'import-reset':
      resetImport();
      renderImportView();
      break;
    case 'import-mode': {
      const mode = element.dataset.mode;
      const mapping = state.import.mapping;
      if (!mapping) return;
      if (mode === 'separate') {
        mapping.income = mapping.income >= 0 ? mapping.income : -1;
        mapping.expense = mapping.expense >= 0 ? mapping.expense : -1;
        mapping.amount = -1;
      } else {
        mapping.amount = mapping.amount >= 0 ? mapping.amount : -1;
        mapping.income = -1;
        mapping.expense = -1;
      }
      state.import.preview = null;
      renderImportView();
      break;
    }
    case 'import-preview':
      await previewImport();
      break;
    case 'import-commit':
      await commitImport();
      break;
    case 'download-template':
      downloadTemplate();
      break;
    case 'refresh-models':
      await loadAiModels();
      break;
    case 'test-ai':
      await testAi();
      break;
    case 'set-ai-provider': {
      const provider = element.dataset.provider;
      if (provider !== 'ollama' && provider !== 'openai') break;
      if (provider === state.settings.aiProvider) break;
      await saveSettings({ aiProvider: provider }, true);
      renderView();
      break;
    }
    case 'save-api-key':
      await saveApiKey();
      break;
    case 'clear-api-key':
      await clearApiKey();
      break;
    case 'pick-model': {
      const model = element.dataset.model;
      const input = $('#set-model');
      if (input) input.value = model;
      await saveSettings({ model });
      await loadAiModels();
      break;
    }
    case 'restore-backup':
      $('#restore-input')?.click();
      break;
    case 'export-all': {
      const all = await api.get('/api/transactions');
      exportTransactions(all, 'denyak-all.csv');
      break;
    }
    case 'clear-transactions':
      await clearTransactions();
      break;
    case 'ai-again':
      openAiModal();
      break;
    case 'ai-add': {
      if (!state.aiItems) break;
      state.aiItems.push(blankAiItem());
      renderAiResults();
      const list = $('#ai-body .ai-list');
      if (list) list.scrollTop = list.scrollHeight;
      const amounts = $$('[data-ai-field="amount"]');
      amounts[amounts.length - 1]?.focus({ preventScroll: true });
      break;
    }
    case 'ai-confirm':
      await confirmAi();
      break;
    case 'ai-settings':
      closeModal();
      navigateTo('#/settings');
      break;
    default:
      break;
  }
}

function shiftPeriod(delta) {
  if (state.period === 'all' || state.period === 'custom') return;
  if (state.period === 'year') {
    state.month = new Date(state.month.getFullYear() + delta, 0, 1);
  } else {
    state.month = addMonths(state.month, delta);
  }
  renderView();
}
