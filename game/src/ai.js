// Rival brain: readable, not random. Each rival commits a card at the
// start of the round and telegraphs a rough band ("intent") so the player
// can counter — the Lantern Master sometimes bluffs the band.

import { effectiveValue } from './cards.js';

export function bandOf(value) {
  if (value <= 6) return { id: 'low', label: 'LOW', range: '3–6' };
  if (value <= 10) return { id: 'mid', label: 'MID', range: '7–10' };
  return { id: 'high', label: 'HIGH', range: 'J–A' };
}

const BANDS = ['low', 'mid', 'high'];

function shiftedBand(band, rng) {
  const i = BANDS.indexOf(band.id);
  const j = i === 0 ? 1 : i === 2 ? 1 : rng.chance(0.5) ? 0 : 2;
  return { low: { id: 'low', label: 'LOW', range: '3–6' },
           mid: { id: 'mid', label: 'MID', range: '7–10' },
           high: { id: 'high', label: 'HIGH', range: 'J–A' } }[BANDS[j]];
}

// Choose which number card the rival commits this round. Returns an index
// into match.oHand. Habits: dump a low card into a player shield, save
// aces for later, strike hard when the player is nearly out, and (for
// skilled rivals) aim just above the player's likely play.
export function chooseRivalCard(match, rng) {
  const rival = match.rival;
  const nums = match.oHand
    .map((card, index) => ({ card, index, eff: effectiveValue(card, match.trump) }))
    .filter((x) => x.card.type === 'num')
    .sort((a, b) => a.eff - b.eff);
  if (nums.length === 0) return -1;

  // Weak rivals mostly play whatever is on top of their thoughts.
  if (!rng.chance(rival.skill)) return rng.pick(nums).index;

  const low = nums[0];
  const high = nums[nums.length - 1];
  const mid = nums[Math.floor(nums.length / 2)];

  // Player is shielded: waste the smallest card, keep the good ones.
  if (match.pShield) return low.index;
  // Player nearly finished: go for the kill with the biggest card.
  if (match.pHP <= 7) return high.index;
  // Rival is hurting and holding a trump ace: cash it in now.
  if (match.oHP <= 8 && high.card.suit === match.trump) return high.index;
  // Early rounds: probe with a middle card, save J/Q/K/A for later.
  if (match.round <= 3 && mid.eff <= 10) return mid.index;
  // Otherwise aim a little above a typical player card (around 9),
  // preferring the cheapest card that still wins that guess.
  const target = 9 + Math.round(rival.skill * 3);
  const winner = nums.find((x) => x.eff > target);
  if (winner && winner.eff <= 13) return winner.index;
  return mid.index;
}

// The telegraphed intent for the committed card (maybe a bluff).
export function intentFor(match, committedCard, rng) {
  const band = bandOf(committedCard ? committedCard.value : 5);
  if (match.rival.bluff > 0 && rng.chance(match.rival.bluff)) {
    return { band: shiftedBand(band, rng), bluff: true };
  }
  return { band, bluff: false };
}

// Before the trick resolves, a rival may spend a special from hand:
// shield or heal when hurt, double flame behind a big committed card.
export function rivalSpecialPlay(match, committedCard, rng) {
  const hand = match.oHand;
  const find = (kind) => hand.findIndex((c) => c.type === 'special' && c.kind === kind && c.cost <= match.oEnergy);
  if (!rng.chance(0.35 + match.rival.skill * 0.6)) return -1;
  if (match.oHP <= 9) {
    const heal = find('heal');
    if (heal >= 0) return heal;
    const shield = find('shield');
    if (shield >= 0 && !match.oShield) return shield;
  }
  if (committedCard && effectiveValue(committedCard, match.trump) >= 13 && !match.oDouble) {
    const dbl = find('double');
    if (dbl >= 0) return dbl;
  }
  if (match.oHP <= 14 && !match.oShield) {
    const shield = find('shield');
    if (shield >= 0) return shield;
  }
  return -1;
}

// Mood face shown next to the intent, so the rival reads at a glance.
export function rivalMood(match) {
  if (match.oHP <= match.oMax * 0.35) return match.rival.moodHurt;
  if (match.intent && match.intent.band.id === 'high') return match.rival.moodSmug;
  return match.rival.moodCalm;
}
