// Duel-log JSON export / import: export the full log, re-import it anywhere and verify its hash.
import { hashDuelLog } from './duel-engine-deterministic-replay.js';

export function exportDuelLogAsJson(log) {
  return JSON.stringify(log, null, 2);
}
export function downloadDuelLogJsonFile(log) {
  const blob = new Blob([exportDuelLogAsJson(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'botarena-duel-seed-' + log.seed + '-' + log.hash + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
}
// Import validates shape AND recomputes the hash, so a tampered or truncated log is rejected loudly.
export function importDuelLogFromJson(text) {
  let log;
  try { log = JSON.parse(text); } catch { return { ok: false, error: 'not valid JSON' }; }
  if (!log || log.kind !== 'botarena-duel-log/v1')
    return { ok: false, error: 'missing kind "botarena-duel-log/v1"' };
  if (!Array.isArray(log.orders) || log.orders.length !== 30)
    return { ok: false, error: 'expected exactly 30 orders' };
  if (!Array.isArray(log.playings) || log.playings.length !== 2 ||
      log.playings.some((p) => !Array.isArray(p.steps) || p.steps.length !== 30))
    return { ok: false, error: 'expected 2 playings of 30 steps (seat swap)' };
  if (log.startCapacity !== 24 || log.costPerUnit !== 3 || log.tiePrioritySeat !== 'A')
    return { ok: false, error: 'rule constants differ (capacity 24, cost 3/unit, tie seat A)' };
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash)
    return { ok: false, error: 'hash mismatch: file says ' + log.hash + ', recomputed ' + recomputed };
  return { ok: true, log, message: 'verified ✓ hash ' + log.hash + ' · seed ' + log.seed +
    ' · ' + log.botX + ' ' + log.totalX + ' — ' + log.totalY + ' ' + log.botY };
}
