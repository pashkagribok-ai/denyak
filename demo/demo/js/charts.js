const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function fmtCompact(value) {
  const v = Math.abs(value);
  const trim = (n) => {
    const s = n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace('.', ',').replace(',0', '');
    return s;
  };
  if (v >= 1_000_000_000) return trim(v / 1_000_000_000) + ' млрд';
  if (v >= 1_000_000) return trim(v / 1_000_000) + ' млн';
  if (v >= 1_000) return trim(v / 1_000) + ' тыс';
  return numberFormat.format(Math.round(v));
}

function niceMax(value) {
  if (value <= 0) return 1000;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const n = value / power;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * power;
}

export function donutSVG(items, centerLabel, centerValue) {
  const clean = items.filter((item) => item.value > 0);
  const total = clean.reduce((sum, item) => sum + item.value, 0);
  const radius = 63;
  const circumference = 2 * Math.PI * radius;

  let segments = '';
  if (clean.length === 0) {
    segments = `<circle class="donut-track" cx="90" cy="90" r="${radius}" fill="none" stroke-width="22"/>`;
  } else if (clean.length === 1) {
    segments = `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="${clean[0].color}" stroke-width="22"/>`;
  } else {
    let offset = 0;
    clean.forEach((item, index) => {
      const fraction = item.value / total;
      const gap = 3;
      const length = Math.max(1, fraction * circumference - gap);
      segments += `<circle class="donut-seg" cx="90" cy="90" r="${radius}" fill="none"
        stroke="${item.color}" stroke-width="22" stroke-dasharray="${length} ${circumference - length}"
        stroke-dashoffset="${-offset}" data-tip="${esc(item.label)}: ${esc(item.tip ?? '')}"/>`;
      offset += fraction * circumference;
    });
  }

  return `<div class="donut-wrap">
    <svg viewBox="0 0 180 180" class="donut-svg" role="img" aria-label="${esc(centerLabel)}">
      <g transform="rotate(-90 90 90)">${segments}</g>
    </svg>
    <div class="donut-center">
      <span>${esc(centerLabel)}</span>
      <strong>${esc(centerValue)}</strong>
    </div>
  </div>`;
}

export function barsSVG(months, compact = false) {
  const width = compact ? 360 : 640;
  const height = compact ? 236 : 250;
  const pad = compact
    ? { left: 38, right: 8, top: 14, bottom: 28 }
    : { left: 54, right: 10, top: 16, bottom: 32 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxValue = Math.max(...months.flatMap((m) => [m.income, m.expense]), 1);
  const max = niceMax(maxValue);

  const y = (value) => pad.top + plotH * (1 - value / max);
  const baseY = pad.top + plotH;

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const value = (max / 4) * i;
    const gy = y(value);
    grid += `<line x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}" class="bar-grid"/>`;
    grid += `<text x="${pad.left - 8}" y="${gy + 4}" text-anchor="end" class="bar-axis">${fmtCompact(value)}</text>`;
  }

  const groupWidth = plotW / months.length;
  const barWidth = Math.min(compact ? 26 : 16, Math.max(8, groupWidth * (compact ? 0.34 : 0.22)));
  const gap = 4;
  let bars = '';
  let labels = '';

  months.forEach((month, index) => {
    const center = pad.left + groupWidth * (index + 0.5);
    labels += `<text x="${center}" y="${height - 9}" text-anchor="middle" class="bar-label">${esc(month.label)}</text>`;

    const pairs = [
      { value: month.income, x: center - barWidth - gap / 2, cls: 'bar-income', name: 'Доходы' },
      { value: month.expense, x: center + gap / 2, cls: 'bar-expense', name: 'Расходы' }
    ];
    pairs.forEach((pair) => {
      const top = y(pair.value);
      const barHeight = Math.max(pair.value > 0 ? 2 : 0, baseY - top);
      const tip = `${month.label} · ${pair.name}: ${month.tip ? month.tip(pair.value) : pair.value}`;
      if (barHeight > 0) {
        bars += `<rect class="bar ${pair.cls}" x="${pair.x}" y="${top}" width="${barWidth}" height="${barHeight}" rx="4"
          data-tip="${esc(tip)}"/>`;
      }
      bars += `<rect class="bar-hit" x="${pair.x - 5}" y="${pad.top}" width="${barWidth + 10}" height="${plotH}"
        data-tip="${esc(tip)}"/>`;
    });
  });

  return `<svg viewBox="0 0 ${width} ${height}" class="bars-svg${compact ? ' is-compact' : ''}" role="img" aria-label="Доходы и расходы по месяцам">
    ${grid}${bars}${labels}
  </svg>`;
}
