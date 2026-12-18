// Core duel rules for Lantern Duel — pure state transitions with no DOM,
// so the headless auto-player in main.js can play whole matches through
// exactly the same code the mouse and keyboard use.

import {
  SUITS, SPECIALS, buildDeck, effectiveValue, cardName, rewardChoices,
  PLAYER_SPECIALS, RIVALS,
} from './cards.js';
import { chooseRivalCard, intentFor, rivalSpecialPlay } from './ai.js';

export const HAND_SIZE = 6;
export const PLAYER_MAX_HP = 20;
export const TRUMP_EVERY = 3; // trump suit rotates every 3 rounds

export function newCampaign(rng) {
  return {
    rng,
    rivalIndex: 0,
    bonusCards: [],       // reward cards earned between matches
    playerHpCarry: PLAYER_MAX_HP,
    stats: { tricksWon: 0, tricksLost: 0, damageDealt: 0, damageTaken: 0, specialsUsed: 0, matchesWon: 0 },
    match: null,
    rewards: [],
  };
}

function drawUpTo(match, side) {
  const hand = side === 'p' ? match.pHand : match.oHand;
  let deck = side === 'p' ? match.pDeck : match.oDeck;
  while (hand.length < HAND_SIZE) {
    if (deck.length === 0) {
      // Reshuffle the discard pile back in so a match never stalls.
      if (match.discard.length === 0) break;
      deck = match.rng.shuffle(match.discard.splice(0));
      if (side === 'p') match.pDeck = deck; else match.oDeck = deck;
    }
    hand.push(deck.pop());
  }
}

export function startMatch(campaign) {
  const rng = campaign.rng;
  const rival = RIVALS[campaign.rivalIndex];
  const playerDeck = buildDeck(rng, 14, PLAYER_SPECIALS);
  for (const card of campaign.bonusCards) playerDeck.push(card);
  const match = {
    rng,
    rival,
    round: 1,
    trump: SUITS[rng.int(0, 3)].id,
    trumpRoundsLeft: TRUMP_EVERY,
    pHP: campaign.playerHpCarry, pMax: PLAYER_MAX_HP,
    oHP: rival.hp, oMax: rival.hp,
    pHand: [], oHand: [],
    pDeck: rng.shuffle(playerDeck),
    oDeck: buildDeck(rng, rival.power, rival.specials),
    pEnergy: 3, oEnergy: 3,
    pShield: false, oShield: false,
    pDouble: false, oDouble: false,
    peeked: false,
    committed: null,      // rival's secret card for this round
    openIndex: -1,        // one rival card lying face-up on the table
    intent: null,
    lastTrick: null,      // {pCard, oCard, text, pDamage, oDamage}
    discard: [],
    log: [`${rival.name} sits down across the warung table.`],
    over: false,
    winner: null,
    justDealt: true,
  };
  campaign.match = match;
  drawUpTo(match, 'p');
  drawUpTo(match, 'o');
  beginRound(match);
  return match;
}

// Rival commits a card, shows one other card face-up, telegraphs intent.
export function beginRound(match) {
  match.peeked = false;
  const idx = chooseRivalCard(match, match.rng);
  match.committed = idx >= 0 ? match.oHand.splice(idx, 1)[0] : null;
  const nums = match.oHand.map((c, i) => ({ c, i })).filter((x) => x.c.type === 'num');
  match.openIndex = nums.length ? match.rng.pick(nums).i : -1;
  match.intent = intentFor(match, match.committed, match.rng);
}

// Apply a special card for one side. Returns a short report line, or null
// when the play is not legal (not enough oil). Caller removes the card.
export function applySpecial(campaign, side, card) {
  const match = campaign.match;
  const def = SPECIALS[card.kind];
  const energyKey = side === 'p' ? 'pEnergy' : 'oEnergy';
  if (match[energyKey] < def.cost) return null;
  // Refuse plays that would do nothing, before charging any oil:
  // a second shield/double, peeking twice, healing at full health,
  // or a swap with no number card on either side to trade.
  if (card.kind === 'shield' && (side === 'p' ? match.pShield : match.oShield)) return null;
  if (card.kind === 'double' && (side === 'p' ? match.pDouble : match.oDouble)) return null;
  if (card.kind === 'peek' && side === 'p' && match.peeked) return null;
  if (card.kind === 'heal' && (side === 'p' ? match.pHP >= match.pMax : match.oHP >= match.oMax)) return null;
  if (card.kind === 'swap') {
    const myHand = side === 'p' ? match.pHand : match.oHand;
    const theirHand = side === 'p' ? match.oHand : match.pHand;
    if (!myHand.some((c) => c.type === 'num') || !theirHand.some((c) => c.type === 'num')) return null;
  }
  match[energyKey] -= def.cost;
  if (side === 'p') campaign.stats.specialsUsed += 1;

  switch (card.kind) {
    case 'shield':
      if (side === 'p') match.pShield = true; else match.oShield = true;
      return `${def.icon} Bamboo Shield up — next damage blocked.`;
    case 'double':
      if (side === 'p') match.pDouble = true; else match.oDouble = true;
      return `${def.icon} Double Flame lit — next won trick hits twice as hard.`;
    case 'peek':
      if (side === 'p') match.peeked = true;
      return `${def.icon} Peek! The rival's whole hand is revealed.`;
    case 'heal': {
      if (side === 'p') match.pHP = Math.min(match.pMax, match.pHP + 5);
      else match.oHP = Math.min(match.oMax, match.oHP + 5);
      return `${def.icon} Warm Tea — restored 5 health.`;
    }
    case 'surge': {
      match[energyKey] = Math.min(6, match[energyKey] + 2);
      const deck = side === 'p' ? match.pDeck : match.oDeck;
      const hand = side === 'p' ? match.pHand : match.oHand;
      if (deck.length) hand.push(deck.pop());
      return `${def.icon} Fresh Oil — +2 oil and draw a card.`;
    }
    case 'swap': {
      const myHand = side === 'p' ? match.pHand : match.oHand;
      const theirHand = side === 'p' ? match.oHand : match.pHand;
      const mine = myHand.map((c, i) => ({ c, i })).filter((x) => x.c.type === 'num')
        .sort((a, b) => a.c.value - b.c.value)[0];
      const theirs = theirHand.map((c, i) => ({ c, i })).filter((x) => x.c.type === 'num')
        .sort((a, b) => b.c.value - a.c.value)[0];
      if (!mine || !theirs) return `${def.icon} Sleight Swap fizzles — nothing to trade.`; // unreachable: pre-checked above
      myHand[mine.i] = theirs.c;
      theirHand[theirs.i] = mine.c;
      return `${def.icon} Sleight Swap! Your ${cardName(mine.c)} for their ${cardName(theirs.c)}.`;
    }
    default:
      return null;
  }
}

// Player plays a special from hand by index. Returns report or null.
export function playPlayerSpecial(campaign, handIndex) {
  const match = campaign.match;
  const card = match.pHand[handIndex];
  if (!card || card.type !== 'special' || match.over) return null;
  const report = applySpecial(campaign, 'p', card);
  if (!report) return null;
  match.pHand.splice(handIndex, 1);
  match.discard.push(card);
  match.log.push(report);
  ensurePlayable(match);
  return report;
}

// If a hand somehow holds no number card, draw until it does.
function ensurePlayable(match) {
  let guard = 0;
  while (!match.pHand.some((c) => c.type === 'num') && match.pDeck.length && guard++ < 8) {
    match.pHand.push(match.pDeck.pop());
  }
}

// Resolve one trick: player number card vs the rival's committed card.
// Damage is the difference in effective value; shields negate it and
// Double Flame doubles it. Returns the trick report.
export function playPlayerCard(campaign, handIndex) {
  const match = campaign.match;
  const pCard = match.pHand[handIndex];
  if (!pCard || pCard.type !== 'num' || match.over || !match.committed) return null;
  match.pHand.splice(handIndex, 1);

  // Rival may flash a special before the cards land.
  const rivalSpecialNotes = [];
  const spIdx = rivalSpecialPlay(match, match.committed, match.rng);
  if (spIdx >= 0) {
    const sp = match.oHand[spIdx];
    const note = applySpecial(campaign, 'o', sp);
    if (note) {
      match.oHand.splice(spIdx, 1);
      match.discard.push(sp);
      rivalSpecialNotes.push(`${match.rival.name}: ${note}`);
    }
  }

  const oCard = match.committed;
  match.committed = null;
  const pEff = effectiveValue(pCard, match.trump);
  const oEff = effectiveValue(oCard, match.trump);
  let pDamage = 0;
  let oDamage = 0;
  let text;

  if (pEff > oEff) {
    oDamage = (pEff - oEff) * (match.pDouble ? 2 : 1);
    if (match.oShield) { oDamage = 0; match.oShield = false; text = `Your ${cardName(pCard)} wins, but the Bamboo Shield eats all the damage!`; }
    else text = `Your ${cardName(pCard)} beats ${cardName(oCard)} — ${oDamage} damage!`;
    campaign.stats.tricksWon += 1;
  } else if (oEff > pEff) {
    pDamage = (oEff - pEff) * (match.oDouble ? 2 : 1);
    if (match.pShield) { pDamage = 0; match.pShield = false; text = `${cardName(oCard)} beats yours, but your Bamboo Shield blocks it all!`; }
    else text = `${match.rival.name}'s ${cardName(oCard)} beats your ${cardName(pCard)} — you take ${pDamage}.`;
    campaign.stats.tricksLost += 1;
  } else {
    pDamage = match.pShield ? 0 : 1;
    oDamage = match.oShield ? 0 : 1;
    match.pShield = false;
    match.oShield = false;
    text = `Dead tie at ${pEff}! Both lanterns sputter — 1 damage each.`;
  }
  // Double Flame is spent only by the side that WON the trick, as its
  // card text promises ("next won trick"); losing or tying keeps it lit.
  if (pEff > oEff) match.pDouble = false;
  if (oEff > pEff) match.oDouble = false;
  match.pHP -= pDamage;
  match.oHP -= oDamage;
  campaign.stats.damageDealt += oDamage;
  campaign.stats.damageTaken += pDamage;
  match.discard.push(pCard, oCard);
  match.lastTrick = { pCard, oCard, pEff, oEff, pDamage, oDamage, text, rivalSpecialNotes };
  match.log.push(text);
  return match.lastTrick;
}

// After the trick animation: refill hands and oil, rotate trump, check end.
export function advanceRound(campaign) {
  const match = campaign.match;
  match.lastTrick = null;
  if (match.oHP <= 0 || match.pHP <= 0) {
    match.over = true;
    match.winner = match.oHP <= 0 && match.pHP > 0 ? 'player' : 'rival';
    if (match.winner === 'player') {
      campaign.stats.matchesWon += 1;
      campaign.playerHpCarry = Math.min(PLAYER_MAX_HP, match.pHP + 6);
      campaign.rewards = rewardChoices(match.rng);
    }
    return match.winner;
  }
  match.round += 1;
  match.pEnergy = Math.min(6, match.pEnergy + 1);
  match.oEnergy = Math.min(6, match.oEnergy + 1);
  match.trumpRoundsLeft -= 1;
  if (match.trumpRoundsLeft <= 0) {
    const others = SUITS.filter((s) => s.id !== match.trump);
    match.trump = match.rng.pick(others).id;
    match.trumpRoundsLeft = TRUMP_EVERY;
    match.log.push(`The trump lantern swings — trump is now ${SUITS.find((s) => s.id === match.trump).name}.`);
  }
  drawUpTo(match, 'p');
  drawUpTo(match, 'o');
  ensurePlayable(match);
  match.justDealt = true;
  beginRound(match);
  return null;
}

// Take a reward card into the deck and move to the next rival.
export function claimReward(campaign, rewardIndex) {
  const card = campaign.rewards[rewardIndex];
  if (card) campaign.bonusCards.push(card);
  campaign.rewards = [];
  campaign.rivalIndex += 1;
  return campaign.rivalIndex >= RIVALS.length;
}
