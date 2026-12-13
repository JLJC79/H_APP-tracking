// Overview: key metrics for a selectable time range, plus lab flags (latest result per test,
// whatever the range), retest reminders and a backup reminder.
import { getAll, getSetting, setSetting } from '../db.js';
import { sparkline } from '../chart.js';
import { latestByTest, dueInfo, dueText, DUE_SOON_DAYS } from './labs.js';
import { isConnected } from '../onedrive.js';
import { buildBackup, backupFileName } from '../backup.js';
import {
  esc, fmtDate, fmtNum, rangeStatus, statusBadge, rangeText, segControl, rangeStart, inRange,
  byDate, mean, groupBy, prettyName, todayISO, labValue, changeSince, changeLine, metricUnit,
  RANGES, daysFromToday, downloadFile, toast, isoDate, parseISO,
} from '../util.js';

const MAX_DEFAULT_TILES = 8;
export const BACKUP_REMINDER_DAYS = 30;

/** Average of the equal-length period just before the current range, for a "vs previous" line. */
function previousPeriodMean(points, rangeKey) {
  const r = RANGES.find((x) => x.key === rangeKey);
  if (!r || r.months === null) return null;
  const end = rangeStart(rangeKey);
  const d = parseISO(end);
  d.setMonth(d.getMonth() - r.months);
  const startPrev = isoDate(d);
  const prev = points.filter((p) => p.date >= startPrev && p.date < end).map((p) => p.value);
  return prev.length ? mean(prev) : null;
}

export async function render(el) {
  const [labs, metrics, fields, entries] = await Promise.all(['labs', 'metrics', 'logFields', 'logEntries'].map(getAll));
  const starred = await getSetting('overviewKeys', []);
  const range = await getSetting('overviewRange', '1m');
  const schedule = await getSetting('labSchedule', {});
  const lastExport = await getSetting('lastExport', null);
  const demo = await getSetting('demoLoaded', false);
  const syncBtn = (await isConnected()) ? '<a class="btn btn-sm" href="#/sync">⟳ Sync OneDrive</a>' : '';
  const start = rangeStart(range);

  if (!labs.length && !metrics.length && !fields.length) {
    el.innerHTML = `<div class="card">
      <h2>Welcome</h2>
      <p>This dashboard keeps your health data on this phone only. Nothing is uploaded.</p>
      <ul class="list">
        <li><a href="#/labs/new">Add a lab result</a></li>
        <li><a href="#/log">Set up a daily log</a></li>
        <li><a href="#/metrics/import">Import wearable data (CSV)</a></li>
        <li><a href="#/settings">Restore a backup, or load fake demo data to explore</a></li>
        ${syncBtn ? '<li><a href="#/sync">Sync from OneDrive</a></li>' : ''}
      </ul></div>`;
    return;
  }

  // Candidate tiles: wearable metrics and numeric/scale log fields.
  const activeFields = fields.filter((f) => !f.archived && (f.type === 'number' || f.type === 'scale'));
  const candidates = [
    ...[...groupBy(metrics, (m) => m.metric).entries()].map(([metric, items]) => ({
      key: `metric:${metric}`, label: prettyName(metric), unit: metricUnit(metric), href: '#/metrics',
      points: items.map((m) => ({ date: m.date, value: m.value })),
    })),
    ...activeFields.map((f) => ({
      key: `log:${f.id}`, label: f.name, unit: f.unit || (f.type === 'scale' ? '/10' : ''), href: '#/log/history',
      points: entries.filter((e) => e.fieldId === f.id).map((e) => ({ date: e.date, value: Number(e.value) })),
    })),
  ];
  const chosen = starred.length
    ? starred.map((k) => candidates.find((c) => c.key === k)).filter(Boolean)
    : candidates.slice(0, MAX_DEFAULT_TILES);

  const rangeLabel = RANGES.find((r) => r.key === range)?.label || '';
  const tiles = chosen.map((c) => {
    const all = [...c.points].sort(byDate);
    const pts = all.filter((p) => inRange(p.date, start));
    const last = pts[pts.length - 1];
    const lastEver = all[all.length - 1];
    const avg = mean(pts.map((p) => p.value));
    const prevAvg = previousPeriodMean(all, range);
    const vs = last && prevAvg !== null ? changeLine(avg - prevAvg, `vs previous ${rangeLabel}`, 1) : '';
    return `<a class="tile" href="${c.href}" style="color:inherit;text-decoration:none">
      <div class="label">${esc(c.label)}</div>
      <div class="value">${last ? fmtNum(last.value, 1) : '–'}<small style="font-size:.85rem;font-weight:500"> ${esc(c.unit)}</small></div>
      <div class="sub">${last ? `avg ${fmtNum(avg, 1)} · ${fmtDate(last.date, { year: false })}`
        : lastEver ? `no data in range · last ${fmtNum(lastEver.value, 1)} on ${fmtDate(lastEver.date)}` : 'no data yet'}</div>
      ${vs ? `<div class="sub change">avg ${esc(vs)}</div>` : ''}
      ${sparkline(pts.map((p) => p.value))}
    </a>`;
  }).join('');

  // Lab flags: the latest result for every test, whatever the time range, so an old
  // out-of-range result is not hidden just because it falls outside the period.
  const labGroups = latestByTest(labs);
  const flagged = labGroups.filter((g) => ['low', 'high'].includes(rangeStatus(g.latest.value, g.latest.low, g.latest.high)));
  const okCount = labGroups.length - flagged.length;

  // Retest reminders: due within DUE_SOON_DAYS, or overdue.
  const dueSoon = labGroups.map((g) => ({ ...g, due: dueInfo(g.test, g.latest, schedule) }))
    .filter((g) => g.due && g.due.days <= DUE_SOON_DAYS)
    .sort((a, b) => a.due.days - b.due.days);

  // Backup reminder: data exists and no backup for BACKUP_REMINDER_DAYS days.
  const backupAge = lastExport ? daysFromToday(lastExport.slice(0, 10)) * -1 : null;
  const needsBackup = !demo && (backupAge === null || backupAge >= BACKUP_REMINDER_DAYS);

  // Today's log progress.
  const today = todayISO();
  const logFields = fields.filter((f) => !f.archived);
  const doneToday = new Set(entries.filter((e) => e.date === today).map((e) => e.fieldId));
  const loggedToday = logFields.filter((f) => doneToday.has(f.id)).length;

  el.innerHTML = `
    <div class="row" style="margin-bottom:1rem"><div class="grow">${segControl('range', range)}</div>${syncBtn}</div>

    ${needsBackup ? `<section class="card notice" id="backup-reminder">
      <h2>Back up your data</h2>
      <p>${backupAge === null ? 'You have not exported a backup yet.' : `Your last backup was ${backupAge} days ago.`}
        Your data is only on this phone, so a lost or reset phone would lose it.</p>
      <div class="row"><button class="btn btn-primary grow" type="button" id="backup-now">Back up now</button>
        <a class="btn grow" href="#/settings">Backup options</a></div>
      <p class="hint">Save the file somewhere private. In Settings you can protect it with a passphrase.</p>
    </section>` : ''}

    ${logFields.length ? `<a class="card row" href="#/log" style="color:inherit;text-decoration:none">
      <span class="grow"><strong>Today's log</strong><br><small>${loggedToday} of ${logFields.length} fields filled</small></span>
      <span class="btn btn-primary btn-sm">${loggedToday ? 'Continue' : 'Log today'}</span></a>` : ''}

    <section class="card">
      <div class="card-head"><h2>Lab flags</h2><a href="#/labs">All labs</a></div>
      ${!labGroups.length ? '<p class="muted">No lab results yet.</p>' : `
        <p class="muted">Latest result for each test, any date: ${flagged.length} out of range, ${okCount} in range or without a range.</p>
        ${flagged.length ? `<ul class="list">${flagged.map(({ test, items, latest }) => {
          const change = changeSince(items);
          return `<li>
          <a class="grow" href="#/labs/test/${encodeURIComponent(test)}" style="color:inherit;text-decoration:none">
          <strong>${esc(test)}</strong> <span class="num">${esc(labValue(latest))} ${esc(latest.units)}</span><br>
          <small>${fmtDate(latest.date)} · ref ${esc(rangeText(latest.low, latest.high))}</small>
          ${change ? `<br><span class="change">${esc(change)}</span>` : ''}</a>
          ${statusBadge(rangeStatus(latest.value, latest.low, latest.high))}</li>`;
        }).join('')}</ul>`
          : '<p><span class="badge badge-ok">All in range</span></p>'}`}
    </section>

    ${dueSoon.length ? `<section class="card">
      <div class="card-head"><h2>Due for retest</h2><a href="#/labs">All labs</a></div>
      <ul class="list">${dueSoon.map(({ test, due }) => `<li>
        <a class="grow" href="#/labs/test/${encodeURIComponent(test)}" style="color:inherit;text-decoration:none">
        <strong>${esc(test)}</strong><br><small>${esc(dueText(due))} · every ${due.months} month${due.months === 1 ? '' : 's'}</small></a>
        ${due.days < 0 ? '<span class="badge badge-high">Overdue</span>' : '<span class="badge">Due soon</span>'}</li>`).join('')}</ul>
    </section>` : ''}

    <section>
      <h2>Key metrics</h2>
      <p class="muted"><small>${starred.length ? 'Your starred metrics.' : 'Showing all. Tap ☆ on Wearables or Log history to choose which appear here.'}</small></p>
      ${chosen.length ? `<div class="tiles">${tiles}</div>` : '<div class="card empty-state">No metrics yet.</div>'}
    </section>`;

  el.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', async () => {
    await setSetting('overviewRange', b.dataset.range);
    await render(el);
  }));

  el.querySelector('#backup-now')?.addEventListener('click', async () => {
    const backup = await buildBackup();
    downloadFile(backupFileName(), JSON.stringify(backup, null, 2));
    await setSetting('lastExport', backup.exportedAt);
    toast('Backup downloaded');
    await render(el);
  });
}
