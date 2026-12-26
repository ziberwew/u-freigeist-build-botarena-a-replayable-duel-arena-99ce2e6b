// Deterministic sealed-bid duel engine: same seed + same bots => same log, always.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;          // capacity units, reset for each of the two playings
export const COST_PER_UNIT = 3;            // points; a valid bid must be strictly above cost
export const TIE_PRIORITY_SEAT = 'A';      // fixed rule, shown in the UI: seat A wins equal bids

export function hashSeedText(seedText) {
  let h = 2166136261 >>> 0;
  for (const ch of String(seedText)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function createSeededRandom(seedText) {           // mulberry32 PRNG, fully deterministic
  let a = hashSeedText(seedText);
  return function nextRandom() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generateOrderSequence(seed) {            // 30 orders: size 1..5, ceiling 8..28
  const rnd = createSeededRandom('orders:' + seed);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i,
    size: 1 + Math.floor(rnd() * 5),
    ceiling: 8 + Math.floor(rnd() * 21),
  }));
}
export function orderCost(order) { return COST_PER_UNIT * order.size; }

// A bid is valid only if: integer, above cost, not above ceiling, capacity covers the size.
export function validateSealedBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer' };
  if (bid <= orderCost(order)) return { valid: false, reason: 'at or below cost ' + orderCost(order) };
  if (bid > order.ceiling) return { valid: false, reason: 'above ceiling ' + order.ceiling };
  if (capacityLeft < order.size) return { valid: false, reason: 'capacity ' + capacityLeft + ' < size ' + order.size };
  return { valid: true, reason: 'valid' };
}

// Lowest valid bid wins; equal bids go to the fixed tie-priority seat; no valid bid => nobody.
export function resolveSealedBidOrder(order, bidSeatA, bidSeatB, capSeatA, capSeatB) {
  const a = validateSealedBid(bidSeatA, order, capSeatA);
  const b = validateSealedBid(bidSeatB, order, capSeatB);
  let winnerSeat = null, why;
  if (a.valid && b.valid) {
    if (bidSeatA < bidSeatB) { winnerSeat = 'A'; why = 'lower bid ' + bidSeatA + ' < ' + bidSeatB; }
    else if (bidSeatB < bidSeatA) { winnerSeat = 'B'; why = 'lower bid ' + bidSeatB + ' < ' + bidSeatA; }
    else { winnerSeat = TIE_PRIORITY_SEAT; why = 'equal bids ' + bidSeatA + ' — fixed tie priority: seat ' + TIE_PRIORITY_SEAT; }
  } else if (a.valid) { winnerSeat = 'A'; why = 'only valid bid (seat B: ' + b.reason + ')'; }
  else if (b.valid) { winnerSeat = 'B'; why = 'only valid bid (seat A: ' + a.reason + ')'; }
  else why = 'no valid bid — order goes to nobody (A: ' + a.reason + '; B: ' + b.reason + ')';
  return { winnerSeat, why, validity: { A: a, B: b } };
}

function playOnePlaying(botSeatA, botSeatB, orders, seed, playing) {
  const bots = { A: botSeatA, B: botSeatB };
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rng = { A: createSeededRandom(seed + ':' + playing + ':A:' + botSeatA.id),
                B: createSeededRandom(seed + ':' + playing + ':B:' + botSeatB.id) };
  const steps = orders.map((order) => {
    const bid = {};
    for (const seat of ['A', 'B']) {
      // Visible state only: order size, ceiling, own capacity/score, orders left, seat.
      bid[seat] = bots[seat].decideBid({
        orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size, ceiling: order.ceiling, cost: orderCost(order),
        myCapacity: capacity[seat], myScore: score[seat], seat,
        tiePrioritySeat: TIE_PRIORITY_SEAT, random: rng[seat],
      });
    }
    const capBefore = { ...capacity };
    const { winnerSeat, why, validity } = resolveSealedBidOrder(order, bid.A, bid.B, capacity.A, capacity.B);
    let profit = 0;
    if (winnerSeat) {
      profit = bid[winnerSeat] - orderCost(order);       // winner earns own bid minus cost
      capacity[winnerSeat] -= order.size;                // winner spends the capacity
      score[winnerSeat] += profit;
    }
    return { playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling,
      cost: orderCost(order), bidA: bid.A ?? null, bidB: bid.B ?? null,
      validA: validity.A.valid, validB: validity.B.valid,
      reasonA: validity.A.reason, reasonB: validity.B.reason,
      winnerSeat, winnerBotId: winnerSeat ? bots[winnerSeat].id : null, why, profit,
      capBeforeA: capBefore.A, capBeforeB: capBefore.B,
      capAfterA: capacity.A, capAfterB: capacity.B, scoreA: score.A, scoreB: score.B };
  });
  return { playing, seatA: botSeatA.id, seatB: botSeatB.id, steps, scoreA: score.A, scoreB: score.B,
           capLeftA: capacity.A, capLeftB: capacity.B };
}

// The same order sequence is played twice with the seats swapped; higher total wins.
export function playDuelTwiceWithSeatSwap(botX, botY, seed) {
  const orders = generateOrderSequence(seed);
  const first = playOnePlaying(botX, botY, orders, seed, 1);
  const second = playOnePlaying(botY, botX, orders, seed, 2);   // seats swapped, capacity reset to 24
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const log = { kind: 'botarena-duel-log/v1', seed: String(seed), botX: botX.id, botY: botY.id,
    tiePrioritySeat: TIE_PRIORITY_SEAT, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT,
    orders, playings: [first, second], totalX, totalY,
    winnerBotId: totalX > totalY ? botX.id : totalY > totalX ? botY.id : null };
  log.hash = hashDuelLog(log);
  return log;
}
export function canonicalLogText(log) {
  const { hash, ...rest } = log;
  return JSON.stringify(rest);
}
export function hashDuelLog(log) {                        // short FNV-1a hash of the canonical log
  let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
  const text = canonicalLogText(log);
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 2654435761);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}
// Innovation: counterfactual replay — what single-point bid change would flip this order?
export function auditDuelLog(log) {   // innovation: rules audit — recount every invariant from the log
  const problems = [];
  if (log.orders.length !== ORDERS_PER_DUEL) problems.push('orders != 30');
  log.playings.forEach((p, i) => {
    if (p.steps[0].capBeforeA !== START_CAPACITY || p.steps[0].capBeforeB !== START_CAPACITY)
      problems.push('playing ' + (i + 1) + ' did not start at 24 capacity');
    for (const s of p.steps) {
      if (s.winnerSeat && s.profit !== (s.winnerSeat === 'A' ? s.bidA : s.bidB) - s.cost)
        problems.push('profit mismatch at order ' + s.orderIndex);
      if (s.capAfterA < 0 || s.capAfterB < 0) problems.push('negative capacity');
    }
  });
  if (log.playings[0].seatA !== log.playings[1].seatB) problems.push('seats not swapped');
  return problems.length ? problems : ['all invariants hold: 30 orders ×2 playings, 24 capacity, seat swap, profit = bid − cost'];
}
export function counterfactualForStep(step) {
  const order = { size: step.size, ceiling: step.ceiling };
  const flips = [];
  for (const seat of ['A', 'B']) {
    const mine = seat === 'A' ? step.bidA : step.bidB;
    for (const delta of [-2, -1, 1, 2]) {
      const alt = (mine ?? step.cost) + delta;
      const r = resolveSealedBidOrder(order, seat === 'A' ? alt : step.bidA,
        seat === 'B' ? alt : step.bidB, step.capBeforeA, step.capBeforeB);
      if (r.winnerSeat !== step.winnerSeat)
        flips.push('seat ' + seat + ' bidding ' + alt + ' instead of ' + (mine ?? 'pass') +
          ' → winner ' + (r.winnerSeat ?? 'nobody'));
    }
  }
  return flips.length ? flips[0] : 'no ±1/±2 bid change flips this order — the result was robust';
}
