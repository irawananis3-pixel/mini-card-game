// Lantern Duel boot: screen flow, mouse + keyboard input, screenshot
// staging (?shot=cover|title|win|loss) and the headless auto-player
// (?test=1) that plays real matches through the core rules.

import { makeRng, seedFromUrl } from './rng.js';
import { numberCard, specialCard, effectiveValue } from './cards.js';
import {
  newCampaign, startMatch, playPlayerCard, playPlayerSpecial,
  advanceRound, claimReward,
} from './game.js';
import { render } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const stage = document.getElementById('stage');
const params = new URLSearchParams(location.search);
const urlSeed = seedFromUrl(location.search);
const seed = urlSeed ?? (Date.now() >>> 0);
const jsErrors = [];
window.addEventListener('error', (e) => jsErrors.push(String(e.message || e.type)));

const app = {
  screen: 'title',
  campaign: newCampaign(makeRng(seed)),
  focus: 0,
  paused: false,
  help: false,
  muted: false,
  busy: false,
  message: '',
};

function draw() {
  render(app, stage);
}

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

function beginDuel() {
  startMatch(app.campaign);
  app.screen = 'duel';
  app.focus = 0;
  app.busy = false;
  const rival = app.campaign.match.rival;
  app.message = `${rival.name}: ${rival.taunt} Read the intent, then play a card!`;
  sfx('deal');
  draw();
}

function afterTrick() {
  const winner = advanceRound(app.campaign);
  app.busy = false;
  app.focus = 0;
  if (winner === 'player') {
    app.screen = 'reward';
    sfx('win');
  } else if (winner === 'rival') {
    app.screen = 'loss';
    sfx('lose');
  } else {
    const match = app.campaign.match;
    app.message = `Round ${match.round} — ${match.rival.name} intends a ${match.intent.band.label} card. Your move.`;
    sfx('deal');
  }
  draw();
}

function playHandIndex(index) {
  const match = app.campaign.match;
  if (app.screen !== 'duel' || app.busy || app.paused || app.help || !match) return;
  const card = match.pHand[index];
  if (!card) return;
  if (card.type === 'special') {
    const report = playPlayerSpecial(app.campaign, index);
    if (!report) {
      app.message = 'That special cannot be played now — check your lantern oil 🏮, or it is already active.';
      sfx('hurt');
    } else {
      app.message = report + ' Now play a number card.';
      sfx(card.kind === 'heal' ? 'heal' : card.kind === 'shield' ? 'shield' : 'special');
    }
    app.focus = Math.min(app.focus, match.pHand.length - 1);
    draw();
    return;
  }
  const trick = playPlayerCard(app.campaign, index);
  if (!trick) return;
  app.busy = true;
  const notes = trick.rivalSpecialNotes.length ? trick.rivalSpecialNotes.join(' ') + ' ' : '';
  app.message = notes + trick.text;
  sfx('flip');
  if (trick.oDamage > 0) setTimeout(() => sfx('hit'), 220);
  if (trick.pDamage > 0) setTimeout(() => sfx('hurt'), 220);
  draw();
  setTimeout(afterTrick, 1650);
}

function chooseReward(index) {
  if (app.screen !== 'reward') return;
  sfx('special');
  const champion = claimReward(app.campaign, index);
  if (champion) {
    app.screen = 'champion';
    draw();
  } else {
    beginDuel();
  }
}

function restartCampaign() {
  // A seeded URL replays the same campaign; normal play reshuffles.
  app.campaign = newCampaign(makeRng(urlSeed ?? (Date.now() >>> 0)));
  app.paused = false;
  app.help = false;
  beginDuel();
}

const actions = {
  start: () => { sfx('click'); restartCampaign(); },
  play: (el) => playHandIndex(Number(el.dataset.index)),
  reward: (el) => chooseReward(Number(el.dataset.index)),
  retry: () => { sfx('click'); app.campaign.playerHpCarry = 20; beginDuel(); },
  restart: () => { sfx('click'); restartCampaign(); },
  help: () => { app.help = !app.help; sfx('click'); draw(); },
  pause: () => { if (app.screen === 'duel') { app.paused = !app.paused; draw(); } },
  mute: () => { app.muted = !app.muted; setMuted(app.muted); draw(); },
};

stage.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el);
});

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'm' || key === 'M') { actions.mute(); return; }
  if (key === '?') { actions.help(); return; }
  if (key === 'p' || key === 'P' || key === 'Escape') {
    if (app.help) { app.help = false; draw(); } else actions.pause();
    return;
  }
  if (app.help || app.paused) return;
  if (key === 'r' || key === 'R') { restartCampaign(); return; }
  if (app.screen === 'title' && (key === 'Enter' || key === ' ')) { restartCampaign(); return; }
  if (app.screen === 'reward' && ['1', '2', '3'].includes(key)) { chooseReward(Number(key) - 1); return; }
  if ((app.screen === 'loss' || app.screen === 'champion') && key === 'Enter') {
    if (app.screen === 'loss') actions.retry(); else restartCampaign();
    return;
  }
  if (app.screen !== 'duel') return;
  const hand = app.campaign.match.pHand;
  if (/^[1-9]$/.test(key)) { playHandIndex(Number(key) - 1); return; }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const step = key === 'ArrowLeft' ? -1 : 1;
    app.focus = (app.focus + step + hand.length) % hand.length;
    sfx('click');
    draw();
    event.preventDefault();
  } else if (key === 'Enter' || key === ' ') {
    playHandIndex(app.focus);
    event.preventDefault();
  }
});

/* ---------------- screenshot staging ---------------- */

function stageShot(kind) {
  const campaign = newCampaign(makeRng(987654));
  app.campaign = campaign;
  if (kind === 'title') {
    app.screen = 'title';
    draw();
    return;
  }
  if (kind === 'cover') {
    campaign.rivalIndex = 1;
    const match = startMatch(campaign);
    match.round = 5;
    match.trump = 'bara';
    match.trumpRoundsLeft = 2;
    match.pHP = 14; match.oHP = 11;
    match.pEnergy = 4; match.oEnergy = 3;
    match.pShield = true;
    match.pHand = [
      numberCard('bintang', 14), numberCard('daun', 8), specialCard('double'),
      specialCard('peek'), numberCard('air', 12), numberCard('bara', 10),
    ];
    match.oHand = [
      numberCard('air', 6), numberCard('daun', 12), numberCard('bara', 7),
      specialCard('shield'), numberCard('bintang', 9),
    ];
    match.openIndex = 1;
    match.intent = { band: { id: 'high', label: 'HIGH', range: 'J–A' }, bluff: false };
    match.discard = [numberCard('daun', 5), numberCard('air', 9)];
    match.lastTrick = {
      pCard: numberCard('bara', 13), oCard: numberCard('daun', 9),
      pEff: 17, oEff: 9, pDamage: 0, oDamage: 8,
      text: 'Your K of Ember (trump!) crushes 9 of Leaf — 8 damage!',
      rivalSpecialNotes: [],
    };
    app.message = 'Your K of Ember (trump +4) crushes the 9 of Leaf — 8 damage! Bang Becak intends HIGH next…';
    app.focus = 0;
    app.screen = 'duel';
    match.justDealt = false;
    draw();
    return;
  }
  if (kind === 'win') {
    campaign.rivalIndex = 0;
    const match = startMatch(campaign);
    match.oHP = 0; match.pHP = 13; match.over = true; match.winner = 'player';
    campaign.stats = { tricksWon: 9, tricksLost: 4, damageDealt: 31, damageTaken: 14, specialsUsed: 5, matchesWon: 1 };
    campaign.rewards = [numberCard('bintang', 14), specialCard('double'), specialCard('swap')];
    app.screen = 'reward';
    draw();
    return;
  }
  if (kind === 'loss') {
    campaign.rivalIndex = 2;
    const match = startMatch(campaign);
    match.pHP = 0; match.oHP = 9; match.over = true; match.winner = 'rival';
    campaign.stats = { tricksWon: 11, tricksLost: 13, damageDealt: 44, damageTaken: 52, specialsUsed: 8, matchesWon: 2 };
    app.screen = 'loss';
    draw();
  }
}

/* ---------------- headless auto-player (?test=1) ---------------- */

function freshMatch(rivalIndex, testSeed) {
  const campaign = newCampaign(makeRng(testSeed));
  campaign.rivalIndex = rivalIndex;
  startMatch(campaign);
  return campaign;
}

function testSpecials(results) {
  // Shield blocks a losing trick completely.
  let c = freshMatch(0, 111);
  let m = c.match;
  m.pHand = [specialCard('shield'), numberCard('daun', 3)];
  m.committed = numberCard('bara', 14);
  m.trump = 'air';
  playPlayerSpecial(c, 0);
  const hpBefore = m.pHP;
  playPlayerCard(c, 0);
  results.shieldBlocks = m.pHP === hpBefore;

  // Double Flame doubles a won trick's damage.
  c = freshMatch(0, 222);
  m = c.match;
  m.pHand = [specialCard('double'), numberCard('daun', 12)];
  m.committed = numberCard('air', 7);
  m.trump = 'bintang';
  m.oHP = 20;
  playPlayerSpecial(c, 0);
  playPlayerCard(c, 0);
  results.doubleDamage = m.oHP === 20 - (12 - 7) * 2;

  // Peek reveals, heal restores, surge refills oil and draws.
  c = freshMatch(0, 333);
  m = c.match;
  m.pHP = 10;
  m.pHand = [specialCard('peek'), specialCard('heal'), specialCard('surge'), numberCard('air', 8)];
  playPlayerSpecial(c, 0);
  results.peekReveals = m.peeked === true;
  playPlayerSpecial(c, 0);
  results.healRestores = m.pHP === 15;
  const oilBefore = m.pEnergy;
  const handBefore = m.pHand.length;
  playPlayerSpecial(c, 0);
  results.surgeRefills = m.pEnergy === Math.min(6, oilBefore + 2) && m.pHand.length === handBefore;

  // Sleight Swap trades your lowest for their highest.
  c = freshMatch(0, 444);
  m = c.match;
  m.pEnergy = 6;
  m.pHand = [specialCard('swap'), numberCard('daun', 3), numberCard('air', 8)];
  m.oHand = [numberCard('bara', 13), numberCard('daun', 6)];
  playPlayerSpecial(c, 0);
  results.swapTrades = m.pHand.some((card) => card.type === 'num' && card.value === 13)
    && m.oHand.some((card) => card.type === 'num' && card.value === 3);
}

function autoPlayCampaign() {
  const campaign = newCampaign(makeRng(seed));
  let matchesFinished = 0;
  let turns = 0;
  let finalScreen = 'duel';
  for (let guard = 0; guard < 900; guard++) {
    startMatch(campaign);
    const match = campaign.match;
    let winner = null;
    while (!winner && turns < 900) {
      turns += 1;
      // Spend specials with simple table sense.
      let acted = true;
      while (acted) {
        acted = false;
        const idx = match.pHand.findIndex((card) => {
          if (card.type !== 'special' || card.cost > match.pEnergy) return false;
          if (card.kind === 'heal') return match.pHP <= 11;
          if (card.kind === 'shield') return !match.pShield && match.intent.band.id === 'high';
          if (card.kind === 'double') return !match.pDouble && match.pHand.some((x) => x.type === 'num' && effectiveValue(x, match.trump) >= 13);
          if (card.kind === 'swap') return match.pHand.some((x) => x.type === 'num' && x.value <= 5);
          if (card.kind === 'peek') return match.round % 4 === 0 && !match.peeked;
          if (card.kind === 'surge') return match.pEnergy <= 2;
          return false;
        });
        if (idx >= 0 && playPlayerSpecial(campaign, idx)) acted = true;
      }
      // Play the cheapest card that likely beats the telegraphed band,
      // otherwise dump the lowest card and save the big ones.
      const bandTop = match.intent.band.id === 'low' ? 6 : match.intent.band.id === 'mid' ? 10 : 14;
      const nums = match.pHand.map((card, i) => ({ card, i, eff: effectiveValue(card, match.trump) }))
        .filter((x) => x.card.type === 'num').sort((a, b) => a.eff - b.eff);
      if (!nums.length) break;
      const beater = nums.find((x) => x.eff > bandTop);
      const choice = beater && beater.eff <= bandTop + 5 ? beater : nums[0];
      playPlayerCard(campaign, choice.i);
      winner = advanceRound(campaign);
    }
    matchesFinished += 1;
    if (winner !== 'player') { finalScreen = 'loss'; break; }
    if (claimReward(campaign, 0)) { finalScreen = 'champion'; break; }
  }
  return { campaign, matchesFinished, turns, finalScreen };
}

function runTest() {
  const results = {};
  try {
    testSpecials(results);
    const played = autoPlayCampaign();
    const stats = played.campaign.stats;
    const specialsOk = Object.values(results).every(Boolean);
    const report = {
      pass: specialsOk && played.matchesFinished >= 1 && jsErrors.length === 0,
      specials: results,
      matchesFinished: played.matchesFinished,
      turns: played.turns,
      finalScreen: played.finalScreen,
      tricksWon: stats.tricksWon,
      tricksLost: stats.tricksLost,
      damageDealt: stats.damageDealt,
      specialsUsed: stats.specialsUsed,
      jsErrors,
    };
    const el = document.getElementById('test-result');
    el.hidden = false;
    el.setAttribute('data-test-result', JSON.stringify(report));
    el.textContent = JSON.stringify(report);
  } catch (err) {
    const el = document.getElementById('test-result');
    el.hidden = false;
    const report = { pass: false, error: String(err && err.stack || err), jsErrors };
    el.setAttribute('data-test-result', JSON.stringify(report));
    el.textContent = JSON.stringify(report);
  }
}

/* ---------------- boot ---------------- */

const shot = params.get('shot');
if (params.get('test') === '1') {
  app.screen = 'title';
  draw();
  runTest();
} else if (shot) {
  stageShot(shot);
} else {
  draw();
}
