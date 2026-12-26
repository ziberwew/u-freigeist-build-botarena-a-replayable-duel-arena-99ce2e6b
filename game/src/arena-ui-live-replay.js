// Arena + replay UI driven by the real engine (no hard-coded results anywhere).
import { builtinBots, botById, botInterfaceExampleCode } from './bot-interface-sealed-bid.js';
import { playDuelTwiceWithSeatSwap, counterfactualForStep, auditDuelLog, START_CAPACITY } from './duel-engine-deterministic-replay.js';
import { runRoundRobinLeaderboard, compareBotVersionsOnSameSeeds } from './leaderboard-version-comparison.js';
import { exportDuelLogAsJson, downloadDuelLogJsonFile, importDuelLogFromJson } from './duel-log-export-import-json.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let log, cursor = 0, timer = null;
const flatSteps = () => log.playings.flatMap((p) => p.steps);
const seatBot = (playing, seat) => botById(seat === 'A' ? log.playings[playing].seatA : log.playings[playing].seatB);

function capacityForecast(step, seat) {   // innovation: will this capacity outlast the orders?
  const left = log.orders.slice(step.orderIndex + 1);
  const avgSize = left.length ? left.reduce((a, o) => a + o.size, 0) / left.length : 0;
  const cap = seat === 'A' ? step.capAfterA : step.capAfterB;
  const cover = avgSize ? Math.floor(cap / avgSize) : left.length;
  return 'forecast: ' + cap + ' units cover ~' + Math.min(cover, left.length) + ' of ' + left.length +
    ' remaining orders' + (cover < left.length ? ' — scarcity: bid selectively' : ' — comfortable: bid for volume');
}
function botCard(step, seat) {
  const bot = seatBot(step.playing - 1, seat);
  const bid = seat === 'A' ? step.bidA : step.bidB;
  const valid = seat === 'A' ? step.validA : step.validB;
  const reason = seat === 'A' ? step.reasonA : step.reasonB;
  const cap = seat === 'A' ? step.capAfterA : step.capAfterB;
  const score = seat === 'A' ? step.scoreA : step.scoreB;
  const won = step.winnerSeat === seat;
  return `<div class="botcard ${won ? 'winner' : ''}">
    <span class="seat">SEAT ${seat}${seat === 'A' ? ' · tie priority' : ''}</span>
    <h2 style="color:${bot.color}">${bot.name} <span class="ver">v${bot.version}</span></h2>
    <div class="bidlabel">SEALED BID ${won ? '· 🏆 WINS +' + step.profit : ''}</div>
    <div class="bigbid ${bid === null ? 'pass' : valid ? '' : 'invalid'}">${bid === null ? 'PASS' : bid}</div>
    <div class="hint">${valid ? 'valid: cost ' + step.cost + ' &lt; ' + bid + ' ≤ ceiling ' + step.ceiling
      : 'not valid — ' + reason}</div>
    <div class="capbar"><div class="capfill" style="width:${cap / START_CAPACITY * 100}%;background:${bot.color}"></div></div>
    <div class="score">capacity <b>${cap}</b>/${START_CAPACITY} · score this playing <b>${score}</b></div>
    <div class="hint">${capacityForecast(step, seat)}</div></div>`;
}
function totalsSoFar() {
  let x = 0, y = 0;
  for (const s of flatSteps().slice(0, cursor + 1)) {
    if (s.winnerBotId === log.botX) x += s.profit;
    if (s.winnerBotId === log.botY) y += s.profit;
  }
  return { x, y };
}
function renderArena() {
  const step = flatSteps()[cursor];
  const t = totalsSoFar();
  const bx = botById(log.botX), by = botById(log.botY);
  $('seedHash').textContent = 'seed ' + log.seed + ' · log hash ' + log.hash;
  $('arenaStage').innerHTML = `
    <div class="totals"><span>Playing ${step.playing}/2 ${step.playing === 2 ? '(seats swapped, capacity reset to 24)' : ''}</span>
    <span>${bx.name} v${bx.version} <b>${t.x}</b> — <b>${t.y}</b> ${by.name} v${by.version}</span>
    <span>final: ${log.totalX} — ${log.totalY}${log.winnerBotId ? ' · ' + botById(log.winnerBotId).name + ' wins the duel' : ' · draw'}</span></div>
    <div class="stage">${botCard(step, 'A')}
      <div class="ordercard"><div class="onum">ORDER ${step.orderIndex + 1} / 30 · PLAYING ${step.playing}</div>
        <div class="size">${step.size} <small style="font-size:20px">units</small></div>
        <div class="units">${'▦'.repeat(step.size)}${'▢'.repeat(5 - step.size)}</div>
        <p>price ceiling <b>${step.ceiling}</b> · cost <b>${step.cost}</b> (3/unit)<br>
        <span class="hint">both bids were sealed, then revealed together</span></p>
        <div class="why"><b>Why:</b> ${step.why}${step.winnerSeat ? '<br>Winner spends ' + step.size +
          ' capacity, earns bid − cost = <b>+' + step.profit + '</b>.' : '<br>No capacity spent, no points.'}</div></div>
      ${botCard(step, 'B')}</div>`;
  $('heatmap').innerHTML = flatSteps().map((s, i) => {
    const bot = s.winnerBotId ? botById(s.winnerBotId) : null;
    const tie = s.validA && s.validB && s.bidA === s.bidB;
    const label = !s.winnerSeat ? '✕' : tie ? '=' : s.profit;
    const bg = bot ? bot.color + Math.round(70 + Math.min(60, s.profit * 7)).toString(16).padStart(2, '0') : '';
    return `<div class="cell ${s.winnerSeat ? '' : 'nobody'} ${i === cursor ? 'cur' : ''}" data-i="${i}"
      style="${bg ? 'background:' + bg : ''}" title="playing ${s.playing} order ${s.orderIndex + 1}: ${s.why}">${label}</div>`;
  }).join('');
  document.querySelectorAll('.cell').forEach((c) => c.onclick = () => { cursor = +c.dataset.i; renderAll(); });
}
function renderReplay() {
  const step = flatSteps()[cursor];
  $('replayStage').innerHTML = `<div class="card">
    <div class="bigseed"><small>REPLAY · SEED</small>${log.seed}
      <small>DUEL-LOG HASH (same seed + bots ⇒ same hash)</small>#${log.hash}</div>
    <p>${botById(log.botX).name} v${botById(log.botX).version} <b>${log.totalX}</b> — <b>${log.totalY}</b>
       ${botById(log.botY).name} v${botById(log.botY).version} · tie priority: seat A (fixed) ·
       order sequence played twice, seats swapped, capacity 24 reset each playing<br>
       <span class="hint">🛡 rules audit: ${auditDuelLog(log).join('; ')}</span></p>
    <input type="range" id="scrub" min="0" max="59" value="${cursor}">
    <div class="row"><button id="rBack">⏮ Prev order</button><button id="rFwd">Next order ⏭</button>
    <span class="hint">step ${cursor + 1}/60 · playing ${step.playing}, order ${step.orderIndex + 1}/30</span></div></div>
    <div class="stage">${botCard(step, 'A')}
      <div class="ordercard"><div class="onum">WHY THIS ORDER WENT ${step.winnerSeat ? 'TO SEAT ' + step.winnerSeat : 'TO NOBODY'}</div>
        <div class="size">${step.size}u · ≤${step.ceiling}</div>
        <div class="why">${step.why}<br><br>🔮 <b>Counterfactual replay:</b> ${counterfactualForStep(step)}</div></div>
      ${botCard(step, 'B')}</div>`;
  $('scrub').oninput = (e) => { cursor = +e.target.value; renderAll(); };
  $('rBack').onclick = () => { cursor = Math.max(0, cursor - 1); renderAll(); };
  $('rFwd').onclick = () => { cursor = Math.min(59, cursor + 1); renderAll(); };
}
function renderLeague() {
  const { rows } = runRoundRobinLeaderboard(builtinBots, 'league-2026');
  $('leagueTable').innerHTML = `<table><tr><th>Bot</th><th>P</th><th>W</th><th>D</th><th>L</th>
    <th>League pts</th><th>Avg score</th><th>Elo</th></tr>` + rows.map((r, i) =>
    `<tr class="${i === 0 ? 'top' : ''}"><td><span class="dot" style="background:${r.bot.color}"></span>
     ${r.bot.name} v${r.bot.version}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td>
     <td>${r.losses}</td><td><b>${r.leaguePoints}</b></td><td>${r.avgScore.toFixed(1)}</td><td>${r.elo}</td></tr>`).join('') +
    `</table><p class="hint">30 duels from seed league-2026 · every duel = 30 orders × 2 playings, seats swapped,
     capacity 24 reset · Elo K=24 from 1500 · re-running gives this exact table (deterministic).</p>
     <p class="hint">Reading it: Sprint wins volume but starves (0 pts); Marge/Taktik trade wins for margin —
     average score separates bots on equal league points.</p>`;
  const cmp = compareBotVersionsOnSameSeeds(botById('taktik-v1'), botById('taktik-v2'),
    [botById('sprint'), botById('marge'), botById('zufall-fix')], ['lab-1', 'lab-2', 'lab-3']);
  $('versionPanel').innerHTML = `
    <p>Taktik <b>v1.0</b> total <b>${cmp.totalX}</b> (${cmp.winsX}/${cmp.duelCount} duels won) vs
       Taktik <b>v2.0</b> total <b>${cmp.totalY}</b> (${cmp.winsY}/${cmp.duelCount} won)
       — same 3 opponents × same 3 seeds, seat-swapped playings.</p>
    <div class="diff ${cmp.diff >= 0 ? 'pos' : 'neg'}">v2 − v1 = ${cmp.diff >= 0 ? '+' : ''}${cmp.diff} points</div>
    <table><tr><th>Opponent</th><th>Seed</th><th>v1 score</th><th>v2 score</th></tr>` +
    cmp.matches.map((m) => `<tr><td>${m.opponent.name}</td><td>${m.seed}</td>
      <td>${m.xScore}–${m.xOpp}</td><td>${m.yScore}–${m.yOpp}</td></tr>`).join('') + `</table>
    <h4>Orders where the result changed (${cmp.changedOrders.length})</h4>
    <div class="changed">` + cmp.changedOrders.slice(0, 14).map((c) =>
      `vs ${c.opponent} · ${c.seed} · playing ${c.playing} order ${c.order} (${c.size}u ≤${c.ceiling}):
       v1 ${c.xText} → v2 ${c.yText}`).join('<br>') + '</div>';
}
function renderDev() {
  $('botCode').textContent = botInterfaceExampleCode;
  if (!$('logText').value) $('logText').value = exportDuelLogAsJson(log);
  $('botRoster').innerHTML = '<h4>Built-in bots (all deterministic)</h4><div class="roster">' +
    builtinBots.map((b) => `<span class="dot" style="background:${b.color}"></span> <b>${b.name} v${b.version}</b> — ${b.blurb}`).join('<br>') + '</div>';
}
function renderAll() { renderArena(); renderReplay(); }
function runDuel() {
  log = playDuelTwiceWithSeatSwap(botById($('selX').value), botById($('selY').value), $('seedInput').value || 'arena-42');
  cursor = Math.min(cursor, 59); renderAll();
}
for (const sel of [$('selX'), $('selY')])
  sel.innerHTML = builtinBots.map((b) => `<option value="${b.id}">${b.name} v${b.version}</option>`).join('');
$('selX').value = params.get('x') || 'taktik-v1';
$('selY').value = params.get('y') || 'marge';
if (params.get('seed')) $('seedInput').value = params.get('seed');
cursor = Math.max(0, Math.min(59, +(params.get('step') ?? 17)));
document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab));
});
$('runBtn').onclick = () => { cursor = 0; runDuel(); };
$('fwdBtn').onclick = () => { cursor = Math.min(59, cursor + 1); renderAll(); };
$('backBtn').onclick = () => { cursor = Math.max(0, cursor - 1); renderAll(); };
$('playBtn').onclick = (e) => {
  if (timer) { clearInterval(timer); timer = null; e.target.textContent = '⏵ Play'; return; }
  e.target.textContent = '⏸ Pause';
  timer = setInterval(() => { if (cursor >= 59) { $('playBtn').click(); return; } cursor++; renderAll(); }, 900);
};
$('exportBtn').onclick = () => { $('logText').value = exportDuelLogAsJson(log); };
$('downloadBtn').onclick = () => downloadDuelLogJsonFile(log);
$('importBtn').onclick = () => {
  const r = importDuelLogFromJson($('logText').value);
  $('importResult').textContent = r.ok ? r.message + ' — loaded into Arena/Replay.' : '✕ import rejected: ' + r.error;
  if (r.ok) { log = r.log; cursor = 0; renderAll(); }
};
runDuel(); renderLeague(); renderDev();
const shot = params.get('shot');
if (shot) document.querySelector(`#tabs button[data-tab="${shot}"]`)?.click();
