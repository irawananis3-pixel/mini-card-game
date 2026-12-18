// Card definitions for Lantern Duel: four kampung suits, number cards,
// and the six special "trick" cards paid for with lantern oil (energy).

export const SUITS = [
  { id: 'bara', name: 'Ember', icon: '🔥', color: '#e2483d', deep: '#8f1f16' },
  { id: 'daun', name: 'Leaf', icon: '🌿', color: '#35a852', deep: '#175c2c' },
  { id: 'air', name: 'Water', icon: '💧', color: '#2f7fd6', deep: '#144a82' },
  { id: 'bintang', name: 'Star', icon: '⭐', color: '#e09a12', deep: '#8a5a05' },
];

export const suitById = (id) => SUITS.find((s) => s.id === id) || SUITS[0];

export const SPECIALS = {
  shield: {
    kind: 'shield', name: 'Bamboo Shield', icon: '🛡️', cost: 1,
    color: '#2e9e8b', desc: 'Block the next damage you take, completely.',
  },
  double: {
    kind: 'double', name: 'Double Flame', icon: '🔥🔥', cost: 2,
    color: '#e2483d', desc: 'Your next won trick deals double damage.',
  },
  peek: {
    kind: 'peek', name: 'Peek', icon: '👁️', cost: 1,
    color: '#7a5fd0', desc: "Reveal the opponent's whole hand this round.",
  },
  swap: {
    kind: 'swap', name: 'Sleight Swap', icon: '🃏', cost: 3,
    color: '#c04a9e', desc: 'Trade your lowest card for their highest card.',
  },
  heal: {
    kind: 'heal', name: 'Warm Tea', icon: '🍵', cost: 2,
    color: '#35a852', desc: 'Restore 5 health right away.',
  },
  surge: {
    kind: 'surge', name: 'Fresh Oil', icon: '🏮', cost: 0,
    color: '#e09a12', desc: 'Gain 2 lantern oil and draw a card.',
  },
};

let nextCardId = 1;

export function numberCard(suitId, value) {
  return { id: nextCardId++, type: 'num', suit: suitId, value };
}

export function specialCard(kind) {
  const def = SPECIALS[kind];
  return { id: nextCardId++, type: 'special', kind, cost: def.cost };
}

export function valueLabel(value) {
  if (value === 14) return 'A';
  if (value === 13) return 'K';
  if (value === 12) return 'Q';
  if (value === 11) return 'J';
  return String(value);
}

export function cardName(card) {
  if (card.type === 'special') return SPECIALS[card.kind].name;
  return `${valueLabel(card.value)} of ${suitById(card.suit).name}`;
}

// A card's strength in a trick: face value, plus 4 when its suit is trump.
export function effectiveValue(card, trumpSuit) {
  if (card.type !== 'num') return 0;
  return card.value + (card.suit === trumpSuit ? 4 : 0);
}

// Build a shuffled deck. `power` trims the top values for weaker rivals,
// `specials` lists the special kinds mixed in.
export function buildDeck(rng, power, specials) {
  const values = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].filter((v) => v <= power);
  const deck = [];
  for (const suit of SUITS) {
    for (const v of values) deck.push(numberCard(suit.id, v));
  }
  for (const kind of specials) deck.push(specialCard(kind));
  return rng.shuffle(deck);
}

export const PLAYER_SPECIALS = ['shield', 'double', 'peek', 'swap', 'heal', 'surge', 'shield', 'double'];

// The three rivals of the night market, weakest first.
export const RIVALS = [
  {
    name: 'Bu Sri', title: 'Warung Keeper', face: '👵', hp: 20, power: 11,
    specials: ['heal', 'shield'], skill: 0.25, bluff: 0,
    taunt: '"Eat first, duel later, nak."',
    moodCalm: '😌', moodHurt: '😟', moodSmug: '😏',
  },
  {
    name: 'Bang Becak', title: 'Pedicab Racer', face: '🚲', hp: 24, power: 13,
    specials: ['double', 'shield', 'surge'], skill: 0.55, bluff: 0.1,
    taunt: '"Fast hands, faster wheels!"',
    moodCalm: '😎', moodHurt: '😤', moodSmug: '🤠',
  },
  {
    name: 'Master Lentera', title: 'Lantern Master', face: '🧙', hp: 28, power: 14,
    specials: ['shield', 'double', 'heal', 'swap', 'peek'], skill: 0.85, bluff: 0.3,
    taunt: '"The lantern sees every card."',
    moodCalm: '🧐', moodHurt: '😠', moodSmug: '😈',
  },
];

// Reward cards offered between matches (pick 1 of 3, it joins your deck).
export function rewardChoices(rng) {
  const pool = [
    () => numberCard('bintang', 14),
    () => numberCard('bara', 13),
    () => numberCard('air', 14),
    () => specialCard('double'),
    () => specialCard('swap'),
    () => specialCard('heal'),
    () => specialCard('shield'),
    () => numberCard('daun', 13),
  ];
  return rng.shuffle(pool).slice(0, 3).map((make) => make());
}
