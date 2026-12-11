import type { Locale } from '../lib/routes';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function formatAxisTime(
  epochMs: number,
  rangeSpanMs: number,
  locale: Locale,
): string {
  const date = new Date(epochMs);
  if (rangeSpanMs <= 36 * 3600 * 1000) {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  }
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

function formatTooltipTime(epochMs: number, locale: Locale): string {
  return (
    new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(epochMs)) + ' ART'
  );
}

export interface ChartSeriesDef {
  label: string;
  color: string;
  dashed?: boolean;
  values: Array<number | null>;
}

export function renderMultiLineChart(
  container: HTMLElement,
  config: {
    locale: Locale;
    timestamps: number[];
    series: ChartSeriesDef[];
    formatValue: (v: number) => string;
    emptyText: string;
    ariaLabel: string;
  },
): void {
  container.replaceChildren();

  const allValues = config.series.flatMap((s) =>
    s.values.filter((v): v is number => v !== null && Number.isFinite(v)),
  );
  if (config.timestamps.length < 1 || allValues.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'fin-empty';
    empty.textContent = config.emptyText;
    container.appendChild(empty);
    return;
  }

  let minVal = Math.min(...allValues);
  let maxVal = Math.max(...allValues);
  if (Math.abs(maxVal - minVal) < 1e-6) {
    minVal = minVal * 0.99;
    maxVal = maxVal * 1.01;
  } else {
    const pad = (maxVal - minVal) * 0.1;
    minVal -= pad;
    maxVal += pad;
  }

  const width = 760;
  const height = 250;
  const padLeft = 64;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const n = config.timestamps.length;
  const xFor = (i: number) =>
    n <= 1 ? padLeft + plotW / 2 : padLeft + (i / (n - 1)) * plotW;
  const yFor = (v: number) =>
    padTop + ((maxVal - v) / (maxVal - minVal)) * plotH;

  const wrap = document.createElement('div');
  wrap.className = 'fin-chart-wrap';

  const legend = document.createElement('div');
  legend.className = 'fin-chart-legend';
  for (const s of config.series) {
    const item = document.createElement('span');
    item.className = 'fin-chart-legend-item';
    const swatch = document.createElement('span');
    swatch.className = 'fin-chart-swatch';
    swatch.style.background = s.color;
    if (s.dashed) swatch.style.opacity = '0.75';
    const lbl = document.createElement('span');
    lbl.textContent = s.label;
    item.append(swatch, lbl);
    legend.appendChild(item);
  }

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'fin-chart-svg',
    role: 'img',
    'aria-label': config.ariaLabel,
  });

  // Grilla Y (4 líneas)
  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const frac = t / ticks;
    const val = maxVal - frac * (maxVal - minVal);
    const y = padTop + frac * plotH;
    svg.appendChild(
      svgEl('line', {
        x1: padLeft,
        y1: y,
        x2: width - padRight,
        y2: y,
        stroke: '#263550',
        'stroke-width': 1,
      }),
    );
    const label = svgEl('text', {
      x: padLeft - 8,
      y: y + 4,
      'text-anchor': 'end',
      fill: '#a3b2ca',
      'font-size': 11,
    });
    label.textContent = config.formatValue(val);
    svg.appendChild(label);
  }

  // Eje X (5 etiquetas)
  const spanMs =
    n > 1 ? config.timestamps[n - 1] - config.timestamps[0] : 3600 * 1000;
  const xStep = Math.max(1, Math.floor((n - 1) / 4));
  for (let i = 0; i < n; i += xStep) {
    const x = xFor(i);
    const label = svgEl('text', {
      x,
      y: height - 10,
      'text-anchor':
        n === 1
          ? 'middle'
          : i === 0
            ? 'start'
            : i + xStep >= n
              ? 'end'
              : 'middle',
      fill: '#a3b2ca',
      'font-size': 11,
    });
    label.textContent = formatAxisTime(
      config.timestamps[i],
      spanMs,
      config.locale,
    );
    svg.appendChild(label);
  }

  // Trazado segmentado (corta la línea cuando falta dato para no inventar interpolación)
  for (const s of config.series) {
    let d = '';
    let inSegment = false;
    const validPts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < n; i++) {
      const val = s.values[i];
      if (val === null || !Number.isFinite(val)) {
        inSegment = false;
        continue;
      }
      const px = xFor(i);
      const py = yFor(val);
      validPts.push({ x: px, y: py });
      d += inSegment
        ? ` L ${px.toFixed(1)} ${py.toFixed(1)}`
        : ` M ${px.toFixed(1)} ${py.toFixed(1)}`;
      inSegment = true;
    }
    if (d && validPts.length >= 2) {
      const path = svgEl('path', {
        d: d.trim(),
        fill: 'none',
        stroke: s.color,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
      if (s.dashed) {
        path.setAttribute('stroke-dasharray', '5 4');
      }
      svg.appendChild(path);
    }
    if (validPts.length === 1 || n <= 12) {
      for (const pt of validPts) {
        svg.appendChild(
          svgEl('circle', {
            cx: pt.x.toFixed(1),
            cy: pt.y.toFixed(1),
            r: validPts.length === 1 ? 5 : 3.5,
            fill: s.color,
          }),
        );
      }
    }
  }

  const crosshair = svgEl('line', {
    x1: padLeft,
    y1: padTop,
    x2: padLeft,
    y2: padTop + plotH,
    stroke: '#8bb9ff',
    'stroke-width': 1,
    'stroke-dasharray': '3 3',
    opacity: 0,
  });
  svg.appendChild(crosshair);

  const tooltip = document.createElement('div');
  tooltip.className = 'fin-chart-tooltip';
  tooltip.hidden = true;

  const updatePointer = (clientX: number) => {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * width;
    const ratio = Math.min(1, Math.max(0, (svgX - padLeft) / plotW));
    const idx = n <= 1 ? 0 : Math.round(ratio * (n - 1));
    const x = xFor(idx);
    crosshair.setAttribute('x1', String(x));
    crosshair.setAttribute('x2', String(x));
    crosshair.setAttribute('opacity', '0.85');

    tooltip.replaceChildren();
    const head = document.createElement('div');
    head.className = 'fin-chart-tooltip-time';
    head.textContent = formatTooltipTime(config.timestamps[idx], config.locale);
    tooltip.appendChild(head);

    for (const s of config.series) {
      const row = document.createElement('div');
      row.className = 'fin-chart-tooltip-row';
      const dot = document.createElement('span');
      dot.className = 'fin-chart-swatch';
      dot.style.background = s.color;
      const val = s.values[idx];
      const txt = document.createElement('span');
      txt.textContent = `${s.label}: ${
        val !== null && Number.isFinite(val) ? config.formatValue(val) : '—'
      }`;
      row.append(dot, txt);
      tooltip.appendChild(row);
    }

    tooltip.hidden = false;
  };

  svg.addEventListener('pointermove', (e) => updatePointer(e.clientX));
  svg.addEventListener('pointerdown', (e) => updatePointer(e.clientX));
  svg.addEventListener('pointerleave', () => {
    crosshair.setAttribute('opacity', '0');
    tooltip.hidden = true;
  });

  wrap.append(legend, svg, tooltip);
  container.appendChild(wrap);
}

export function renderProfitChart(
  container: HTMLElement,
  config: {
    locale: Locale;
    timestamps: number[];
    pctValues: Array<number | null>;
    arsValues: Array<number | null>;
    estPctValues?: Array<number | null>;
    formatPctVal: (v: number) => string;
    formatArsVal: (v: number) => string;
    emptyText: string;
    ariaLabel: string;
  },
): void {
  container.replaceChildren();

  const validVals = config.pctValues.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (config.timestamps.length < 1 || validVals.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'fin-empty';
    empty.textContent = config.emptyText;
    container.appendChild(empty);
    return;
  }

  let minVal = Math.min(0, ...validVals);
  let maxVal = Math.max(0, ...validVals);
  if (Math.abs(maxVal - minVal) < 0.5) {
    minVal -= 1;
    maxVal += 1;
  } else {
    const pad = (maxVal - minVal) * 0.12;
    minVal -= pad;
    maxVal += pad;
  }

  const width = 760;
  const height = 250;
  const padLeft = 58;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const n = config.timestamps.length;
  const barSlotW = plotW / n;
  const barW = Math.max(2, Math.min(14, barSlotW * 0.68));
  const yFor = (v: number) =>
    padTop + ((maxVal - v) / (maxVal - minVal)) * plotH;
  const zeroY = yFor(0);

  const wrap = document.createElement('div');
  wrap.className = 'fin-chart-wrap';

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'fin-chart-svg',
    role: 'img',
    'aria-label': config.ariaLabel,
  });

  // Grilla
  for (let t = 0; t <= 4; t++) {
    const frac = t / 4;
    const val = maxVal - frac * (maxVal - minVal);
    const y = padTop + frac * plotH;
    svg.appendChild(
      svgEl('line', {
        x1: padLeft,
        y1: y,
        x2: width - padRight,
        y2: y,
        stroke: '#263550',
        'stroke-width': 1,
      }),
    );
    const label = svgEl('text', {
      x: padLeft - 8,
      y: y + 4,
      'text-anchor': 'end',
      fill: '#a3b2ca',
      'font-size': 11,
    });
    label.textContent = config.formatPctVal(val);
    svg.appendChild(label);
  }

  // Línea cero destacada
  svg.appendChild(
    svgEl('line', {
      x1: padLeft,
      y1: zeroY,
      x2: width - padRight,
      y2: zeroY,
      stroke: '#8bb9ff',
      'stroke-width': 1.2,
      opacity: 0.7,
    }),
  );

  // Barras + marca de datos faltantes
  for (let i = 0; i < n; i++) {
    const xCenter = padLeft + (i + 0.5) * barSlotW;
    const val = config.pctValues[i];
    if (val === null || !Number.isFinite(val)) {
      svg.appendChild(
        svgEl('rect', {
          x: xCenter - barW / 2,
          y: padTop,
          width: barW,
          height: plotH,
          fill: '#263550',
          opacity: 0.25,
          rx: 2,
        }),
      );
      continue;
    }
    const yVal = yFor(val);
    const yTop = Math.min(yVal, zeroY);
    const barH = Math.max(2, Math.abs(zeroY - yVal));
    svg.appendChild(
      svgEl('rect', {
        x: xCenter - barW / 2,
        y: yTop,
        width: barW,
        height: barH,
        fill: val >= 0 ? '#4ade80' : '#f87171',
        opacity: 0.85,
        rx: 2,
      }),
    );
  }

  // Eje X
  const spanMs =
    n > 1 ? config.timestamps[n - 1] - config.timestamps[0] : 3600 * 1000;
  const xStep = Math.max(1, Math.floor((n - 1) / 4));
  for (let i = 0; i < n; i += xStep) {
    const x = padLeft + (i + 0.5) * barSlotW;
    const label = svgEl('text', {
      x,
      y: height - 10,
      'text-anchor':
        n === 1
          ? 'middle'
          : i === 0
            ? 'start'
            : i + xStep >= n
              ? 'end'
              : 'middle',
      fill: '#a3b2ca',
      'font-size': 11,
    });
    label.textContent = formatAxisTime(
      config.timestamps[i],
      spanMs,
      config.locale,
    );
    svg.appendChild(label);
  }

  const tooltip = document.createElement('div');
  tooltip.className = 'fin-chart-tooltip';
  tooltip.hidden = true;

  const updatePointer = (clientX: number) => {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * width;
    const idx = Math.min(
      n - 1,
      Math.max(0, Math.floor((svgX - padLeft) / barSlotW)),
    );
    const pct = config.pctValues[idx];
    const ars = config.arsValues[idx];
    const est = config.estPctValues?.[idx];

    tooltip.replaceChildren();
    const head = document.createElement('div');
    head.className = 'fin-chart-tooltip-time';
    head.textContent = formatTooltipTime(config.timestamps[idx], config.locale);
    tooltip.appendChild(head);

    const row = document.createElement('div');
    row.className = 'fin-chart-tooltip-row';
    if (pct !== null && Number.isFinite(pct)) {
      row.textContent = `${config.formatPctVal(pct)} (${
        ars !== null && Number.isFinite(ars) ? config.formatArsVal(ars) : '—'
      })`;
    } else {
      row.textContent =
        config.locale === 'en'
          ? 'No contemporaneous data'
          : 'Sin datos contemporáneos';
    }
    tooltip.appendChild(row);

    if (est !== null && est !== undefined && Number.isFinite(est)) {
      const estRow = document.createElement('div');
      estRow.className = 'fin-chart-tooltip-row';
      estRow.textContent = `${
        config.locale === 'en' ? 'Est. local spread' : 'Est. spread local'
      }: ${config.formatPctVal(est)}`;
      tooltip.appendChild(estRow);
    }
    tooltip.hidden = false;
  };

  svg.addEventListener('pointermove', (e) => updatePointer(e.clientX));
  svg.addEventListener('pointerdown', (e) => updatePointer(e.clientX));
  svg.addEventListener('pointerleave', () => {
    tooltip.hidden = true;
  });

  wrap.append(svg, tooltip);
  container.appendChild(wrap);
}
