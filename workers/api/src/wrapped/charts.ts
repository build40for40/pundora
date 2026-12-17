const PORT = "#5c0f2c";
const BAIZE = "#00804d";
const TISSUE = "#e9ecef";
const PORT_FADED = "#7f4a5c";

/**
 * Strictly escapes HTML and SVG special characters to prevent XSS.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  return safe.toLocaleString("en-GB");
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

/**
 * Renders a crisp, flat-block inline SVG horizontal bar chart for top talkers.
 * Highlights the highest-volume talker in Baize and others in Port.
 */
export function renderTopTalkersSvg(
  talkers: { name: string; count: number }[],
): string {
  const items = talkers
    .slice(0, 8)
    .map((t) => ({
      name: t.name,
      count: Number.isFinite(t.count) ? Math.max(0, Math.round(t.count)) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  if (items.length === 0) {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80" width="100%" role="img" aria-label="No top talkers data" class="chart-svg chart-talkers">`,
      `<rect x="0" y="0" width="320" height="80" fill="${TISSUE}"/>`,
      `<text x="160" y="45" text-anchor="middle" fill="${PORT_FADED}" font-family="Figtree, system-ui, sans-serif" font-size="14" font-weight="600">No message counts yet</text>`,
      `</svg>`,
    ].join("");
  }

  const maxCount = Math.max(1, ...items.map((i) => i.count));
  const rowHeight = 36;
  const topPad = 8;
  const bottomPad = 8;
  const height = topPad + items.length * rowHeight + bottomPad;

  const labelWidth = 84;
  const countWidth = 52;
  const barX = labelWidth + 8;
  const maxBarWidth = 320 - barX - countWidth - 8;
  const barHeight = 20;

  const rows = items.map((item, idx) => {
    const y = topPad + idx * rowHeight;
    const barY = y + Math.floor((rowHeight - barHeight) / 2);
    const ratio = item.count / maxCount;
    const barWidth =
      item.count > 0 ? Math.max(8, Math.round(ratio * maxBarWidth)) : 0;
    const isLeader = idx === 0 && item.count > 0;
    const fill = isLeader ? BAIZE : PORT;
    const textY = barY + 15;
    const safeName = escapeHtml(truncateLabel(item.name, 11));
    const safeCount = escapeHtml(formatNumber(item.count));

    return [
      `<g class="talker-row" data-rank="${idx + 1}">`,
      `<text x="${labelWidth}" y="${textY}" text-anchor="end" fill="${PORT}" font-family="Figtree, system-ui, sans-serif" font-size="13" font-weight="${isLeader ? "700" : "600"}">${safeName}</text>`,
      `<rect x="${barX}" y="${barY}" width="${maxBarWidth}" height="${barHeight}" fill="${TISSUE}"/>`,
      barWidth > 0
        ? `<rect x="${barX}" y="${barY}" width="${barWidth}" height="${barHeight}" fill="${fill}"/>`
        : "",
      `<text x="${barX + maxBarWidth + 8}" y="${textY}" text-anchor="start" fill="${isLeader ? BAIZE : PORT}" font-family="Figtree, system-ui, sans-serif" font-size="13" font-weight="700">${safeCount}</text>`,
      `</g>`,
    ].join("");
  });

  const ariaSummary = items
    .slice(0, 3)
    .map((i) => `${i.name} ${formatNumber(i.count)}`)
    .join(", ");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 ${height}" width="100%" role="img" aria-label="${escapeHtml(`Top talkers: ${ariaSummary}`)}" class="chart-svg chart-talkers">`,
    ...rows,
    `</svg>`,
  ].join("");
}

/**
 * Renders a 24-bar inline SVG histogram for hourly message counts (00:00–23:00),
 * highlighting the peak hour in Baize with an explicit label.
 */
export function renderBusiestHourSvg(
  hourlyCounts: number[],
  peakHour: number,
): string {
  const buckets = Array.from({ length: 24 }, (_, hour) => {
    const raw = hourlyCounts[hour] ?? 0;
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  });

  const safePeakHour =
    Number.isInteger(peakHour) && peakHour >= 0 && peakHour <= 23
      ? peakHour
      : buckets.indexOf(Math.max(...buckets));

  const maxCount = Math.max(1, ...buckets);
  const width = 320;
  const height = 184;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 32;
  const padBottom = 28;
  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;
  const slotWidth = chartWidth / 24;
  const barWidth = Math.max(4, Math.floor(slotWidth - 3));
  const baselineY = padTop + chartHeight;

  const bars = buckets.map((count, hour) => {
    const x = +(padLeft + hour * slotWidth + (slotWidth - barWidth) / 2).toFixed(2);
    const rawH = count > 0 ? Math.max(4, Math.round((count / maxCount) * chartHeight)) : 2;
    const y = baselineY - rawH;
    const isPeak = hour === safePeakHour;
    const fill = isPeak ? BAIZE : PORT;
    const opacity = count === 0 && !isPeak ? ' opacity="0.22"' : "";
    const hourStr = String(hour).padStart(2, "0");

    return `<rect class="hour-bar${isPeak ? " hour-bar-peak" : ""}" data-hour="${hour}" data-count="${count}" x="${x}" y="${y}" width="${barWidth}" height="${rawH}" fill="${fill}"${opacity}><title>${hourStr}:00 — ${formatNumber(count)} messages</title></rect>`;
  });

  const peakLabelText = `${String(safePeakHour).padStart(2, "0")}:00`;
  const peakCenterX = Math.min(
    width - 28,
    Math.max(28, +(padLeft + safePeakHour * slotWidth + slotWidth / 2).toFixed(2)),
  );
  const peakCount = buckets[safePeakHour] ?? 0;
  const peakBarH =
    peakCount > 0 ? Math.max(4, Math.round((peakCount / maxCount) * chartHeight)) : 2;
  const peakLabelY = Math.max(16, baselineY - peakBarH - 8);

  const ticks = [0, 6, 12, 18, 23].map((hour) => {
    const tx = +(padLeft + hour * slotWidth + slotWidth / 2).toFixed(2);
    const label = String(hour).padStart(2, "0");
    return `<text x="${tx}" y="${baselineY + 18}" text-anchor="middle" fill="${PORT}" font-family="Figtree, system-ui, sans-serif" font-size="11" font-weight="600">${label}</text>`;
  });

  const ariaLabel = `Hourly messages from 00:00 to 23:00. Peak hour is ${peakLabelText} with ${formatNumber(peakCount)} messages.`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${escapeHtml(ariaLabel)}" class="chart-svg chart-hourly">`,
    `<line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="${PORT}" stroke-width="2"/>`,
    ...bars,
    `<text x="${peakCenterX}" y="${peakLabelY}" text-anchor="middle" fill="${BAIZE}" font-family="Figtree, system-ui, sans-serif" font-size="12" font-weight="700">${escapeHtml(peakLabelText)}</text>`,
    ...ticks,
    `</svg>`,
  ].join("");
}
