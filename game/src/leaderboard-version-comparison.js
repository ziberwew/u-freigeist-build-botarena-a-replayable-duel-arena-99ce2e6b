// Leaderboard (round-robin, both seat orders) + version comparison on identical seeds/opponents.
import { playDuelTwiceWithSeatSwap } from './duel-engine-deterministic-replay.js';

export function runRoundRobinLeaderboard(bots, baseSeed) {
  const table = new Map(bots.map((b) => [b.id,
    { bot: b, played: 0, wins: 0, draws: 0, losses: 0, leaguePoints: 0, scoreFor: 0, elo: 1500 }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    // Both seat orders: listed order and reversed listing (tie-priority seat changes hands).
    for (const [x, y, tag] of [[bots[i], bots[j], 'fwd'], [bots[j], bots[i], 'rev']]) {
      const log = playDuelTwiceWithSeatSwap(x, y, baseSeed + ':' + x.id + '-vs-' + y.id + ':' + tag);
      duels.push(log);
      const tx = table.get(x.id), ty = table.get(y.id);
      tx.played++; ty.played++; tx.scoreFor += log.totalX; ty.scoreFor += log.totalY;
      const expectedX = 1 / (1 + 10 ** ((ty.elo - tx.elo) / 400));
      const actualX = log.totalX > log.totalY ? 1 : log.totalX === log.totalY ? 0.5 : 0;
      tx.elo += 24 * (actualX - expectedX); ty.elo += 24 * ((1 - actualX) - (1 - expectedX));
      if (actualX === 1) { tx.wins++; ty.losses++; tx.leaguePoints += 3; }
      else if (actualX === 0) { ty.wins++; tx.losses++; ty.leaguePoints += 3; }
      else { tx.draws++; ty.draws++; tx.leaguePoints++; ty.leaguePoints++; }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.scoreFor / r.played, elo: Math.round(r.elo) }))
    .map((r) => ({ ...r, winRate: (r.wins + 0.5 * r.draws) / r.played }))
    .sort((a, b) => b.leaguePoints - a.leaguePoints || b.avgScore - a.avgScore);
  return { rows, duels };
}

// Same three opponents, same seeds for X and Y — only the bot version changes.
export function compareBotVersionsOnSameSeeds(botX, botY, opponents, seeds) {
  const matches = [], changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opp of opponents) for (const seed of seeds) {
    const lx = playDuelTwiceWithSeatSwap(botX, opp, seed);
    const ly = playDuelTwiceWithSeatSwap(botY, opp, seed);
    totalX += lx.totalX; totalY += ly.totalX;
    if (lx.totalX > lx.totalY) winsX++;
    if (ly.totalX > ly.totalY) winsY++;
    matches.push({ opponent: opp, seed, xScore: lx.totalX, xOpp: lx.totalY,
                   yScore: ly.totalX, yOpp: ly.totalY, hashX: lx.hash, hashY: ly.hash });
    lx.playings.forEach((p, pi) => p.steps.forEach((sx, si) => {
      const sy = ly.playings[pi].steps[si];
      const xWon = sx.winnerBotId === botX.id, yWon = sy.winnerBotId === botY.id;
      if (xWon !== yWon || sx.profit !== sy.profit)
        changedOrders.push({ opponent: opp.name, seed, playing: pi + 1, order: si + 1,
          size: sx.size, ceiling: sx.ceiling,
          xText: xWon ? 'won +' + sx.profit : 'lost/passed',
          yText: yWon ? 'won +' + sy.profit : 'lost/passed' });
    }));
  }
  return { botX, botY, matches, changedOrders, totalX, totalY,
           diff: totalY - totalX, winsX, winsY, duelCount: matches.length };
}
