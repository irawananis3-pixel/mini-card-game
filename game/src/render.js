// DOM rendering for every screen: title, duel table, reward, win, loss.
// The stage is a fixed 1280x800 scene scaled to fit the window, drawn
// entirely with CSS gradients and shapes — no image files.

import { SUITS, SPECIALS, suitById, valueLabel, cardName } from './cards.js';
import { rivalMood } from './ai.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function lanterns() {
  let html = '<div class="lantern-string">';
  for (let i = 0; i < 9; i++) {
    const hue = [18, 38, 350, 45, 12][i % 5];
    html += `<div class="lantern" style="--hue:${hue};--sway:${(i % 3) * 0.7}s"></div>`;
  }
  return html + '</div>';
}

function backdrop() {
  return `<div class="sky"></div><div class="moon"></div>${lanterns()}
    <div class="rooftops"></div><div class="table"></div><div class="table-mat"></div>`;
}

export function cardHtml(card, opts = {}) {
  const cls = ['card', opts.size || '', opts.extra || ''].join(' ');
  const style = opts.style ? ` style="${opts.style}"` : '';
  const data = opts.data ? ` ${opts.data}` : '';
  if (opts.faceDown) {
    return `<div class="${cls} card-back"${style}${data}><div class="back-lantern">🏮</div><div class="back-word">LANTERN<br>DUEL</div></div>`;
  }
  if (card.type === 'special') {
    const def = SPECIALS[card.kind];
    return `<div class="${cls} card-special" style="--accent:${def.color}"${data}>
      <div class="card-cost">${'🏮'.repeat(Math.max(1, def.cost))}<span>${def.cost} oil</span></div>
      <div class="special-icon">${def.icon}</div>
      <div class="special-name">${def.name}</div>
      <div class="special-desc">${def.desc}</div>
      <div class="card-tag">SPECIAL</div>
    </div>`;
  }
  const suit = suitById(card.suit);
  const trump = opts.trump === card.suit;
  return `<div class="${cls} card-num${trump ? ' is-trump' : ''}" style="--accent:${suit.color};--deep:${suit.deep}"${data}>
    <div class="card-corner"><b>${valueLabel(card.value)}</b><span>${suit.icon}</span></div>
    <div class="card-corner br"><b>${valueLabel(card.value)}</b><span>${suit.icon}</span></div>
    <div class="card-pip">${suit.icon}</div>
    <div class="card-suit-name">${suit.name.toUpperCase()}</div>
    ${trump ? '<div class="trump-badge">TRUMP +4</div>' : ''}
  </div>`;
}

function hpBar(hp, max, label) {
  const pct = Math.max(0, Math.min(100, (hp / max) * 100));
  const tone = pct > 50 ? '#57c84b' : pct > 25 ? '#e8b93c' : '#e2483d';
  return `<div class="hp-row"><span class="hp-heart">❤️</span>
    <div class="hp-track"><div class="hp-fill" style="width:${pct}%;background:${tone}"></div></div>
    <b class="hp-num">${Math.max(0, hp)}<small>/${max}</small></b></div>
    <div class="hp-label">${label}</div>`;
}

function oilLamps(energy) {
  let lamps = '';
  for (let i = 0; i < 6; i++) lamps += `<span class="oil ${i < energy ? 'lit' : ''}">🏮</span>`;
  return `<div class="oil-row" title="Lantern oil">${lamps}<b>${energy}</b></div>`;
}

function badges(shield, double) {
  let html = '';
  if (shield) html += '<span class="badge shield-badge">🛡️ SHIELD</span>';
  if (double) html += '<span class="badge double-badge">🔥🔥 DOUBLE</span>';
  return html ? `<div class="badges">${html}</div>` : '';
}

function topButtons(app) {
  return `<div class="top-buttons">
    <button data-action="help" title="Help (?)">?</button>
    <button data-action="mute" title="Mute (M)">${app.muted ? '🔇' : '🔊'}</button>
    <button data-action="pause" title="Pause (P)">⏸</button>
    <button data-action="restart" title="Restart campaign (R)">↻</button>
  </div>`;
}

function rivalHandHtml(match) {
  return match.oHand.map((card, i) => {
    const revealed = match.peeked || i === match.openIndex;
    const tag = match.peeked ? 'peeked' : i === match.openIndex ? 'open-card' : '';
    return cardHtml(card, {
      size: 'rival-card', faceDown: !revealed, trump: match.trump,
      extra: `${tag} ${match.justDealt ? 'deal-in' : ''}`,
      style: `animation-delay:${i * 60}ms`,
    });
  }).join('');
}

function playerHandHtml(app, match) {
  return match.pHand.map((card, i) => {
    const afford = card.type !== 'special' || card.cost <= match.pEnergy;
    return `<div class="hand-slot ${app.focus === i ? 'focused' : ''}">
      ${cardHtml(card, {
        size: 'player-card', trump: match.trump,
        extra: `${match.justDealt ? 'deal-in' : ''} ${afford ? '' : 'cant-afford'}`,
        style: `animation-delay:${i * 70}ms`,
        data: `data-action="play" data-index="${i}" role="button" aria-label="${esc(cardName(card))}"`,
      })}
      <div class="key-hint">${i + 1}</div>
    </div>`;
  }).join('');
}

function trickHtml(match) {
  const t = match.lastTrick;
  if (!t) {
    return `<div class="trick-slot empty"><span>your<br>card</span></div>
      <div class="vs-badge">VS</div>
      <div class="trick-slot empty rival-slot"><span>?</span></div>`;
  }
  const pWin = t.pEff > t.oEff;
  const oWin = t.oEff > t.pEff;
  return `<div class="trick-wrap">${cardHtml(t.pCard, { size: 'trick-card', trump: match.trump, extra: `slide-in ${pWin ? 'trick-winner' : ''}` })}
      ${t.oDamage ? `<div class="dmg-float good">-${t.oDamage} ❤️</div>` : ''}</div>
    <div class="vs-badge">${t.pEff} : ${t.oEff}</div>
    <div class="trick-wrap">${cardHtml(t.oCard, { size: 'trick-card', trump: match.trump, extra: `flip-in ${oWin ? 'trick-winner' : ''}` })}
      ${t.pDamage ? `<div class="dmg-float bad">-${t.pDamage} ❤️</div>` : ''}</div>`;
}

function duelHtml(app) {
  const match = app.campaign.match;
  const rival = match.rival;
  const trump = suitById(match.trump);
  const intent = match.intent;
  const message = app.message || match.log[match.log.length - 1] || '';
  const pShake = match.lastTrick && match.lastTrick.pDamage > 0 ? 'shake' : '';
  const oShake = match.lastTrick && match.lastTrick.oDamage > 0 ? 'shake' : '';
  return `${backdrop()}
  <div class="duel">
    <div class="brand">🏮 LANTERN DUEL</div>
    ${topButtons(app)}
    <div class="panel rival-panel ${oShake}">
      <div class="panel-head"><span class="face">${rival.face}</span>
        <div><div class="panel-name">${rival.name}</div><div class="panel-title">${rival.title} · Rival ${app.campaign.rivalIndex + 1}/3</div></div></div>
      ${hpBar(match.oHP, match.oMax, 'RIVAL HEALTH')}
      ${oilLamps(match.oEnergy)}
      ${badges(match.oShield, match.oDouble)}
    </div>
    <div class="rival-hand">${rivalHandHtml(match)}</div>
    <div class="intent-bubble">
      <div class="intent-mood">${rivalMood(match)}</div>
      <div class="intent-text"><small>${rival.name.toUpperCase()} INTENDS</small>
        <b class="band-${intent.band.id}">${intent.band.label} card ${intent.band.range}</b>
        <small>${match.peeked ? '👁️ hand revealed!' : 'one card lies face-up'}</small></div>
    </div>
    <div class="trump-pill" style="--accent:${trump.color}">
      <span class="trump-icon">${trump.icon}</span>
      <div><b>TRUMP: ${trump.name.toUpperCase()} +4</b><small>rotates in ${match.trumpRoundsLeft} round${match.trumpRoundsLeft > 1 ? 's' : ''} · Round ${match.round}</small></div>
    </div>
    <div class="deck-pile rival-deck">${cardHtml(null, { size: 'mini-card', faceDown: true })}<span>${match.oDeck.length}</span></div>
    <div class="trick-zone">${trickHtml(match)}</div>
    <div class="discard-pile">${match.discard.length ? cardHtml(match.discard[match.discard.length - 1], { size: 'mini-card', trump: match.trump }) : '<div class="mini-empty"></div>'}<span>discard ${match.discard.length}</span></div>
    <div class="deck-pile player-deck">${cardHtml(null, { size: 'mini-card', faceDown: true })}<span>${match.pDeck.length}</span></div>
    <div class="message-bar">${esc(message)}</div>
    <div class="panel player-panel ${pShake}">
      <div class="panel-head"><span class="face">🧑</span>
        <div><div class="panel-name">You</div><div class="panel-title">Kampung challenger</div></div></div>
      ${hpBar(match.pHP, match.pMax, 'YOUR HEALTH')}
      ${oilLamps(match.pEnergy)}
      ${badges(match.pShield, match.pDouble)}
    </div>
    <div class="player-hand">${playerHandHtml(app, match)}</div>
    <div class="controls-hint">Click a card or press <b>1–7</b><br>←→ + Enter · specials 🏮<br><b>?</b> help · <b>P</b> pause · <b>M</b> mute<br><b>R</b> restart campaign</div>
  </div>`;
}

function statsHtml(app) {
  const s = app.campaign.stats;
  const cells = [
    ['🏆', s.matchesWon, 'matches won'],
    ['🃏', s.tricksWon, 'tricks won'],
    ['💥', s.damageDealt, 'damage dealt'],
    ['✨', s.specialsUsed, 'specials played'],
  ];
  return `<div class="stats-grid">${cells.map(([icon, n, label]) =>
    `<div class="stat-cell"><div class="stat-icon">${icon}</div><b>${n}</b><small>${label}</small></div>`).join('')}</div>`;
}

function titleHtml(app) {
  const rivals = [
    ['👵', 'Bu Sri', 'Warung Keeper · 20 ❤️'],
    ['🚲', 'Bang Becak', 'Pedicab Racer · 24 ❤️'],
    ['🧙', 'Master Lentera', 'Lantern Master · 28 ❤️'],
  ];
  return `${backdrop()}
  <div class="title-screen">
    <div class="title-lantern">🏮</div>
    <h1 class="game-title">LANTERN<br>DUEL</h1>
    <div class="game-subtitle">— Kampung Card Table —</div>
    <p class="title-blurb">One card each, higher card wins the trick — the difference is damage.
    Trump suit rotates, specials burn lantern oil, and every rival telegraphs their intent.
    Beat all three night-market rivals!</p>
    <div class="rival-cards">${rivals.map(([face, name, sub], i) => `
      <div class="rival-preview"><div class="rival-preview-face">${face}</div>
      <b>${name}</b><small>${sub}</small><span class="rival-step">RIVAL ${i + 1}</span></div>`).join('')}
    </div>
    <button class="big-button" data-action="start">▶ &nbsp;SIT AT THE TABLE</button>
    <div class="title-controls">🖱️ Click cards &nbsp;·&nbsp; ⌨️ 1–7 / ←→ Enter &nbsp;·&nbsp; ? help &nbsp;·&nbsp; M mute</div>
  </div>`;
}

function winHtml(app) {
  const champion = app.screen === 'champion';
  const match = app.campaign.match;
  const rewards = app.campaign.rewards.map((card, i) => `
    <div class="reward-slot">${cardHtml(card, {
      size: 'reward-card', trump: match ? match.trump : null,
      data: `data-action="reward" data-index="${i}" role="button"`,
    })}<div class="key-hint">${i + 1}</div></div>`).join('');
  return `${backdrop()}
  <div class="end-screen win-screen">
    <div class="trophy">${champion ? '🏆👑🏆' : '🏆'}</div>
    <h1 class="end-title win-title">${champion ? 'CHAMPION OF THE NIGHT MARKET!' : 'YOU WIN!'}</h1>
    <p class="end-blurb">${champion
      ? 'All three rivals bow to your lantern. The kampung table is yours!'
      : `${match.rival.name} pushes back their chair. "Well played, nak." Pick one reward card for your deck:`}</p>
    ${statsHtml(app)}
    ${champion ? '<button class="big-button" data-action="restart">↻ &nbsp;PLAY AGAIN</button>'
      : `<div class="reward-row">${rewards}</div>
         <div class="reward-note">Click a card (or press 1–3) — it joins your deck for the next rival. You also recover 6 ❤️.</div>`}
  </div>`;
}

function lossHtml(app) {
  const match = app.campaign.match;
  return `${backdrop()}
  <div class="end-screen loss-screen">
    <div class="trophy dim">🏮</div>
    <h1 class="end-title loss-title">YOUR LANTERN GOES OUT…</h1>
    <p class="end-blurb">${match.rival.name} wins this time. ${esc(match.rival.taunt)}
    Watch the intent bubble, save aces for trump rounds, and shield when they telegraph HIGH.</p>
    ${statsHtml(app)}
    <div class="end-buttons">
      <button class="big-button" data-action="retry">↻ &nbsp;REMATCH ${esc(match.rival.name.toUpperCase())}</button>
      <button class="big-button secondary" data-action="restart">RESTART CAMPAIGN</button>
    </div>
  </div>`;
}

function overlayHtml(app) {
  if (app.help) {
    return `<div class="overlay"><div class="overlay-box help-box">
      <h2>🏮 How to play Lantern Duel</h2>
      <ul>
        <li><b>Each round</b> the rival secretly commits a card and telegraphs its band: <b class="band-low">LOW 3–6</b>, <b class="band-mid">MID 7–10</b> or <b class="band-high">HIGH J–A</b>. One of their cards also lies face-up. The Master sometimes bluffs!</li>
        <li><b>Play one number card.</b> Higher effective value wins the trick; the <b>difference is damage</b> to the loser's health. Ties sting both sides for 1.</li>
        <li><b>Trump suit</b> (shown in the pill) adds <b>+4</b> and rotates every 3 rounds.</li>
        <li><b>Specials</b> cost lantern oil 🏮 (you gain 1 oil each round): 🛡️ Shield blocks damage, 🔥🔥 Double Flame doubles yours, 👁️ Peek reveals their hand, 🔀 Sleight Swap trades your lowest for their highest, 🍵 Warm Tea heals 5, 🏮 Fresh Oil refills oil and draws.</li>
        <li><b>Campaign:</b> beat Bu Sri, Bang Becak, then Master Lentera. Between matches pick 1 of 3 reward cards for your deck.</li>
        <li><b>Keys:</b> 1–7 play a card, ←→ + Enter choose, ? help, P pause, M mute, R restart.</li>
      </ul>
      <button class="big-button" data-action="help">BACK TO THE TABLE</button>
    </div></div>`;
  }
  if (app.paused) {
    return `<div class="overlay"><div class="overlay-box">
      <h2>⏸ Paused</h2><p>The warung tea is getting cold…</p>
      <button class="big-button" data-action="pause">RESUME</button>
    </div></div>`;
  }
  return '';
}

export function render(app, stage) {
  let html;
  if (app.screen === 'title') html = titleHtml(app);
  else if (app.screen === 'duel') html = duelHtml(app);
  else if (app.screen === 'reward' || app.screen === 'champion') html = winHtml(app);
  else html = lossHtml(app);
  stage.innerHTML = html + overlayHtml(app);
  const match = app.campaign.match;
  if (match) match.justDealt = false;
}

export { SUITS };
