// Bot interface: a bot is { id, name, version, blurb, decideBid(visibleState) -> integer bid | null (pass) }.
// visibleState = { orderIndex, ordersLeft, size, ceiling, cost, myCapacity, myScore, seat,
//                  tiePrioritySeat, random }  — own capacity only; the rival bid stays hidden.
// A returned bid counts only if cost < bid <= ceiling and myCapacity >= size (engine validates).
export function clampBidToValidRange(wanted, state) {
  if (state.myCapacity < state.size) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}
const marginRoom = (s) => s.ceiling - s.cost;   // points available above cost

export const sprintBotBidsLowForVolume = {
  id: 'sprint', name: 'Sprint', version: '1.0', color: '#ffb454',
  blurb: 'Bids cost+1 to win volume; burns capacity fast, starves late.',
  decideBid: (s) => clampBidToValidRange(s.cost + 1, s),
};
export const margeBotBidsForMargin = {
  id: 'marge', name: 'Marge', version: '1.0', color: '#4dd8c3',
  blurb: 'Holds out for a fat margin per unit; passes thin orders.',
  decideBid(s) {
    if (marginRoom(s) < s.size * 2) return null;
    return clampBidToValidRange(s.cost + Math.ceil(s.size * 2.4), s);
  },
};
export const taktikV1AdaptsToCapacity = {
  id: 'taktik-v1', name: 'Taktik', version: '1.0', color: '#7aa8ff',
  blurb: 'v1: margin scales with capacity scarcity and orders left.',
  decideBid(s) {
    const scarcity = s.myCapacity / Math.max(1, s.ordersLeft);       // units per remaining order
    const perUnit = scarcity > 1.2 ? 1 : scarcity > 0.7 ? 2 : 3;
    if (s.ordersLeft <= 4 && s.myCapacity >= s.size)                  // endgame: spend it or lose it
      return clampBidToValidRange(s.cost + 1, s);
    return clampBidToValidRange(s.cost + perUnit * s.size, s);
  },
};
export const taktikV2ForecastsCapacity = {
  id: 'taktik-v2', name: 'Taktik', version: '2.0', color: '#c792ff',
  blurb: 'v2: forecasts capacity exhaustion, skips low value-density orders early, undercuts ties.',
  decideBid(s) {
    const density = marginRoom(s) / s.size;                          // profit potential per unit
    // v2 lesson from v1's logs: capacity (24) is the scarce resource, not wins — so skip
    // thin orders early and price rich ones near the ceiling instead of chasing volume.
    if (s.ordersLeft > 8 && density < 2) return null;
    const frac = s.ordersLeft <= 5 ? 1 : 0.55;                       // endgame: spend capacity
    // Seat B loses ties, so it must bid one point keener than seat A for the same plan.
    const tieTax = s.seat === s.tiePrioritySeat ? 0 : -1;
    const margin = Math.max(1, Math.round(marginRoom(s) * frac) + tieTax);
    return clampBidToValidRange(s.cost + margin, s);
  },
};
export const zufallFixSeededRandomBot = {
  id: 'zufall-fix', name: 'Zufall-fix', version: '1.0', color: '#ff7a9c',
  blurb: 'Seeded pseudo-random margin — same seed, same bids, every replay.',
  decideBid(s) {
    if (marginRoom(s) < 1 || s.myCapacity < s.size) return null;
    if (s.random() < 0.18) return null;
    return clampBidToValidRange(s.cost + 1 + Math.floor(s.random() * marginRoom(s)), s);
  },
};
export const blockerBotDeniesBigOrders = {
  id: 'blocker', name: 'Blocker', version: '1.0', color: '#9be15d',
  blurb: 'Denial bot: snipes large orders cheap so the rival cannot score them.',
  decideBid: (s) => clampBidToValidRange(s.cost + (s.size >= 4 ? 1 : s.size), s),
};
export const builtinBots = [sprintBotBidsLowForVolume, margeBotBidsForMargin,
  taktikV1AdaptsToCapacity, taktikV2ForecastsCapacity, zufallFixSeededRandomBot, blockerBotDeniesBigOrders];
export const botById = (id) => builtinBots.find((b) => b.id === id) ?? builtinBots[0];
export const botInterfaceExampleCode = `// Add a bot: one object, one function. Return an integer bid, or null to pass.
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0',
  decideBid(state) {
    // state: { size, ceiling, cost, myCapacity, myScore,
    //          orderIndex, ordersLeft, seat, tiePrioritySeat, random }
    if (state.myCapacity < state.size) return null;   // cannot fulfil
    const bid = state.cost + state.size;               // 1 pt margin / unit
    return bid <= state.ceiling ? bid : null;          // valid: cost < bid <= ceiling
  },
};
// Register it in builtinBots (bot-interface-sealed-bid.js) and it joins
// the arena, the round-robin league and version comparison automatically.`;
