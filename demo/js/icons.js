import { EXTRA_ICONS, EXTRA_ICON_NAMES } from './icons-extra.js';

const BASE_ICONS = {
  grid: ['<rect x="3" y="3" width="7" height="7" rx="2"/>', '<rect x="14" y="3" width="7" height="7" rx="2"/>', '<rect x="3" y="14" width="7" height="7" rx="2"/>', '<rect x="14" y="14" width="7" height="7" rx="2"/>'],
  wallet: ['<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h11a2 2 0 0 1 2 2v1"/>', '<path d="M3.5 7.5V18a2 2 0 0 0 2 2H19a2 2 0 0 0 2-2v-2"/>', '<path d="M21 12h-4.5a2.5 2.5 0 0 0 0 5H21z"/>', '<path d="M17.5 14.5h.01"/>'],
  banknote: ['<rect x="2.5" y="6" width="19" height="12" rx="2"/>', '<circle cx="12" cy="12" r="2.5"/>', '<path d="M6 10v4M18 10v4"/>'],
  cart: ['<path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.6L20.5 7H6"/>', '<circle cx="9.5" cy="20" r="1.2"/>', '<circle cx="17.5" cy="20" r="1.2"/>'],
  coffee: ['<path d="M4 8h12v5.5a4.5 4.5 0 0 1-4.5 4.5h-3A4.5 4.5 0 0 1 4 13.5z"/>', '<path d="M16 9h2.2a2.3 2.3 0 0 1 0 4.6H16"/>', '<path d="M7 3v2M11 3v2"/>'],
  home: ['<path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'],
  car: ['<path d="M4.6 16.5 5.8 11a2 2 0 0 1 2-1.5h8.4a2 2 0 0 1 2 1.5l1.2 5.5"/>', '<path d="M3.5 16.5h17v2.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-9v1a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1z"/>', '<path d="M6.5 11h11"/>'],
  bus: ['<rect x="4" y="4" width="16" height="13" rx="2"/>', '<path d="M4 12h16M8 4v8M16 4v8"/>', '<circle cx="7.5" cy="20" r="1.3"/>', '<circle cx="16.5" cy="20" r="1.3"/>'],
  fuel: ['<path d="M5 21V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v16"/>', '<path d="M4 21h10M5 11h8"/>', '<path d="M13 8h3a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-2-2"/>'],
  heart: ['<path d="M12 20s-7-4.4-7-9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7 3.5C19 15.6 12 20 12 20z"/>'],
  pill: ['<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-45 12 12)"/>', '<path d="m8.5 8.5 7 7"/>'],
  shirt: ['<path d="M9 3 4 5.5l2 4 2-.8V21h8V8.7l2 .8 2-4L15 3a3 3 0 0 1-6 0z"/>'],
  film: ['<rect x="3" y="5" width="18" height="14" rx="2"/>', '<path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>'],
  wifi: ['<path d="M2.5 8.5a15 15 0 0 1 19 0"/>', '<path d="M6 12a10 10 0 0 1 12 0"/>', '<path d="M9.5 15.5a5 5 0 0 1 5 0"/>', '<circle cx="12" cy="19" r="1"/>'],
  baby: ['<circle cx="12" cy="12" r="8"/>', '<path d="M9 10h.01M15 10h.01M9.5 14.5a3 3 0 0 0 5 0"/>', '<path d="M12 4V2"/>'],
  paw: ['<circle cx="7" cy="9" r="1.8"/>', '<circle cx="12" cy="6.5" r="1.8"/>', '<circle cx="17" cy="9" r="1.8"/>', '<path d="M12 11c3 0 5 2.2 5 4.4 0 1.8-1.4 2.8-3 2.4-1.3-.3-2.7-.3-4 0-1.6.4-3-.6-3-2.4C7 13.2 9 11 12 11z"/>'],
  plane: ['<path d="M21 3 3 10.5l6 2.5 2.5 6L21 3z"/>', '<path d="M9 13.5 21 3"/>'],
  gift: ['<rect x="3" y="8" width="18" height="4"/>', '<path d="M5 12v8h14v-8M12 8v12"/>', '<path d="M12 8S10.5 3 8 3a2.5 2.5 0 0 0 0 5zM12 8s1.5-5 4-5a2.5 2.5 0 0 1 0 5z"/>'],
  'credit-card': ['<rect x="2.5" y="5" width="19" height="14" rx="2"/>', '<path d="M2.5 10h19M6 15h4"/>'],
  book: ['<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22.5z"/>', '<path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>'],
  scissors: ['<circle cx="6" cy="6" r="2.5"/>', '<circle cx="6" cy="18" r="2.5"/>', '<path d="M8.2 7.8 20 20M8.2 16.2 20 4"/>'],
  wrench: ['<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L3 18l3 3 5.8-5.8a4.5 4.5 0 0 0 5.9-5.9l-2.8 2.8-2.1-2.1z"/>'],
  receipt: ['<path d="M5 3h14v19l-3-2-2 2-2-2-2 2-2-2-3 2z"/>', '<path d="M9 7h6M9 11h6M9 15h4"/>'],
  tag: ['<path d="M20 13 13 20 3 10V3h7l10 10z"/>', '<circle cx="7.5" cy="7.5" r="1.2"/>'],
  briefcase: ['<rect x="3" y="7" width="18" height="13" rx="2"/>', '<path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>'],
  'trending-up': ['<path d="m3 17 6-6 4 4 7-7"/>', '<path d="M15 8h5v5"/>'],
  percent: ['<path d="M19 5 5 19"/>', '<circle cx="7" cy="7" r="2.5"/>', '<circle cx="17" cy="17" r="2.5"/>'],
  'plus-circle': ['<circle cx="12" cy="12" r="9"/>', '<path d="M12 8v8M8 12h8"/>'],
  bank: ['<path d="M3 9 12 3l9 6"/>', '<path d="M5 9v9M9 9v9M15 9v9M19 9v9M3 21h18"/>'],
  smartphone: ['<rect x="7" y="2.5" width="10" height="19" rx="2"/>', '<path d="M11 18.5h2"/>'],
  music: ['<path d="M9 18V6l10-2v12"/>', '<circle cx="6.5" cy="18" r="2.5"/>', '<circle cx="16.5" cy="16" r="2.5"/>'],
  gamepad: ['<rect x="2.5" y="8" width="19" height="10" rx="4"/>', '<path d="M7 11v4M5 13h4M16 12h.01M18.5 14.5h.01"/>'],
  dumbbell: ['<path d="m6 6 12 12"/>', '<path d="M4 8 2 10M8 4l2-2M16 20l2-2M20 16l2-2M3 9l2 2M9 3l2 2M19 15l2 2M15 21l2 2"/>'],
  tv: ['<rect x="2.5" y="5" width="19" height="13" rx="2"/>', '<path d="M8 21h8M12 18v3"/>'],
  train: ['<rect x="5" y="3" width="14" height="14" rx="3"/>', '<path d="M5 10h14M9 14h.01M15 14h.01M8 17l-2 3M16 17l2 3"/>'],
  bike: ['<circle cx="6" cy="17" r="3.5"/>', '<circle cx="18" cy="17" r="3.5"/>', '<path d="M6 17 10 7h4l4 10M9 7h6"/>'],
  umbrella: ['<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9z"/>', '<path d="M12 12v7a2 2 0 0 0 4 0"/>'],
  shield: ['<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z"/>'],
  star: ['<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'],
  flower: ['<circle cx="12" cy="12" r="2.3"/>', '<path d="M12 9.7c0-3 1.2-6.5 0-6.5s0 3.5 0 6.5zM14.3 12c3 0 6.5 1.2 6.5 0s-3.5 0-6.5 0zM12 14.3c0 3-1.2 6.5 0 6.5s0-3.5 0-6.5zM9.7 12c-3 0-6.5-1.2-6.5 0s3.5 0 6.5 0z"/>'],
  sofa: ['<path d="M5 10V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/>', '<path d="M3 11a2 2 0 0 1 2 2v3h14v-3a2 2 0 0 1 4 0v5H1v-5a2 2 0 0 1 2-2z"/>', '<path d="M5 18v2M19 18v2"/>'],
  droplet: ['<path d="M12 3s6 6.3 6 10.5a6 6 0 0 1-12 0C6 9.3 12 3 12 3z"/>'],
  bolt: ['<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>'],
  'piggy-bank': ['<path d="M5 10a6 6 0 0 1 6-5h3a6 6 0 0 1 5 8v3a2 2 0 0 1-2 2h-1v2h-3v-2H9v2H6v-3a6 6 0 0 1-1-4z"/>', '<path d="M19 9h2v3h-2M8 16h.01"/>', '<path d="M9 5 7 3"/>'],
  'arrow-left-right': ['<path d="M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4"/>'],
  calendar: ['<rect x="3" y="5" width="18" height="16" rx="2"/>', '<path d="M3 10h18M8 3v4M16 3v4"/>'],
  search: ['<circle cx="11" cy="11" r="7"/>', '<path d="m16.5 16.5 4 4"/>'],
  plus: ['<path d="M12 5v14M5 12h14"/>'],
  trash: ['<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>'],
  pencil: ['<path d="M4 20h4L19 9l-4-4L4 16z"/>', '<path d="m14 6 4 4"/>'],
  x: ['<path d="M6 6l12 12M18 6 6 18"/>'],
  check: ['<path d="m4 12.5 5 5L20 6"/>'],
  'chevron-left': ['<path d="m15 5-7 7 7 7"/>'],
  'chevron-right': ['<path d="m9 5 7 7-7 7"/>'],
  'chevron-down': ['<path d="m5 9 7 7 7-7"/>'],
  menu: ['<path d="M4 7h16M4 12h16M4 17h16"/>'],
  refresh: ['<path d="M20 12a8 8 0 1 1-2.3-5.7"/>', '<path d="M20 4v5h-5"/>'],
  copy: ['<rect x="9" y="9" width="11" height="11" rx="2"/>', '<path d="M5 15V5a2 2 0 0 1 2-2h10"/>'],
  moon: ['<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'],
  sun: ['<circle cx="12" cy="12" r="4"/>', '<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'],
  upload: ['<path d="M12 16V4M7 9l5-5 5 5"/>', '<path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'],
  download: ['<path d="M12 4v12M7 11l5 5 5-5"/>', '<path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'],
  user: ['<circle cx="12" cy="8" r="4"/>', '<path d="M4 21a8 8 0 0 1 16 0"/>'],
  users: ['<circle cx="9" cy="8" r="3.5"/>', '<path d="M2.5 21a6.5 6.5 0 0 1 13 0"/>', '<path d="M16 5a3.5 3.5 0 0 1 0 7M17.5 15a6.5 6.5 0 0 1 4 6"/>'],
  chart: ['<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  sliders: ['<path d="M4 6h16M4 12h16M4 18h16"/>', '<circle cx="9" cy="6" r="2"/>', '<circle cx="15" cy="12" r="2"/>', '<circle cx="7" cy="18" r="2"/>'],
  sparkles: ['<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/>', '<path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z"/>'],
  info: ['<circle cx="12" cy="12" r="9"/>', '<path d="M12 11v5M12 8h.01"/>'],
  more: ['<circle cx="5" cy="12" r="1"/>', '<circle cx="12" cy="12" r="1"/>', '<circle cx="19" cy="12" r="1"/>'],
  coins: ['<ellipse cx="12" cy="6" rx="7" ry="3"/>', '<path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/>', '<path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>'],
  target: ['<circle cx="12" cy="12" r="8"/>', '<circle cx="12" cy="12" r="4"/>', '<circle cx="12" cy="12" r="1"/>'],
  key: ['<circle cx="8" cy="15" r="4"/>', '<path d="m11 12 9-9M17 3l3 3M14 6l3 3"/>'],
  package: ['<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/>', '<path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>'],
  leaf: ['<path d="M20 4C10 4 4 9 4 16c0 2 1 4 1 4s2-9 15-11c-2 6-7 9-13 10"/>'],
  globe: ['<circle cx="12" cy="12" r="9"/>', '<path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>']
};

const BASE_CATEGORY_ICONS = [
  'cart', 'coffee', 'home', 'car', 'bus', 'fuel', 'heart', 'pill', 'shirt', 'film',
  'wifi', 'smartphone', 'baby', 'paw', 'plane', 'gift', 'credit-card', 'book', 'scissors', 'wrench',
  'receipt', 'tag', 'wallet', 'banknote', 'briefcase', 'trending-up', 'percent', 'plus-circle', 'bank', 'piggy-bank',
  'music', 'gamepad', 'dumbbell', 'tv', 'train', 'bike', 'umbrella', 'shield', 'star', 'flower',
  'sofa', 'droplet', 'bolt', 'coins', 'target', 'package', 'leaf', 'globe', 'key', 'calendar'
];

const ICONS = { ...EXTRA_ICONS, ...BASE_ICONS };
const CATEGORY_ICONS = [...new Set([...BASE_CATEGORY_ICONS, ...EXTRA_ICON_NAMES])];
const ICON_NAMES = Object.keys(ICONS);

function icon(name, cls = '') {
  const paths = ICONS[name] || ICONS.tag;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths.join('')}</svg>`;
}

export { icon, ICONS, ICON_NAMES, CATEGORY_ICONS };
