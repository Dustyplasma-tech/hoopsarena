// Game rules: draft and match engine. No UI code here, so it can be tested on its own.
(function (root) {
  const PLAYERS = root.PLAYERS || (typeof require !== 'undefined' ? require('./players.js') : []);

  const COACHES = [
    { id: 'splash', powerShort: '1 damage', team: 'Warriors', arena: 'Chase Center', name: 'Steve Kerr', short: 'Kerr', ph: 'kerr', group: 'Guards', power: 'Three Ball', powerText: 'Deal 1 damage to an enemy player or the enemy coach.', bio: '9 rings as player and coach. Built the Warriors around shooters.', color: '#f59e0b' },
    { id: 'hustle', powerShort: '1/1 Bench Player', team: 'Bulls', arena: 'United Center', name: 'Phil Jackson', short: 'Jackson', ph: 'phil', group: 'Wings', power: 'Sub In', powerText: 'Put a 1/1 Bench Player on the court.', bio: '11 titles as coach with Jordan, Pippen, Kobe and Shaq.', color: '#10b981' },
    { id: 'paint', powerShort: '+2 Stamina', team: 'Spurs', arena: 'Frost Bank Center', name: 'Gregg Popovich', short: 'Popovich', ph: 'pop', group: 'Bigs', power: 'Box Out', powerText: 'Give one of your players +2 Stamina.', bio: '5 titles with Duncan and the Spurs big men.', color: '#6366f1' },
    { id: 'gm', powerShort: '1 Legend, once', team: 'Heat', arena: 'Kaseya Center', name: 'Pat Riley', short: 'Riley', ph: 'riley', group: 'All', power: 'Big Trade', powerText: 'Pick 1 of 5 random Legends and add it to your hand. Only once per game.', bio: 'Showtime Lakers coach, then built 3 title teams as Heat boss.', color: '#e11d48', uses: 1, cost: 5 },
    { id: 'cigar', powerShort: 'draw 1', team: 'Celtics', arena: 'TD Garden', name: 'Red Auerbach', short: 'Auerbach', ph: 'red', group: 'Bigs', power: 'Victory Cigar', powerText: 'Draw a card.', bio: '9 titles coaching Bill Russell\'s Celtics. Lit a cigar when the win was sure.', color: '#16a34a' },
    { id: 'heat', powerShort: '+2 Points', team: 'Heat', arena: 'Kaseya Center', name: 'Erik Spoelstra', short: 'Spoelstra', ph: 'spo', group: 'Wings', power: 'Heat Check', powerText: 'Give one of your players +2 Points.', bio: '2 titles coaching LeBron, Wade and Bosh. Still leads the Heat.', color: '#f97316' },
  ];
  // Riley ('All') drafts from every group except the retired Legends.
  // Coach power cost: 2 energy, except Riley's Big Trade (3).
  const powerCost = (coach) => coach.cost || RULES.powerCost;
  const inGroup = (p, coach) => (coach.group === 'All' ? p.g !== 'Legends' : p.g === coach.group);

  const RULES = { hype: 25, maxHype: 30, maxEnergy: 10, court: 5, hand: 8, deck: 20, powerCost: 2, winsToFinish: 12, lossesToEnd: 3 };
  const BENCH = { id: 'bench', n: 'Bench Player', t: '', g: 'Token', r: 'Common', c: 1, p: 1, s: 1, kw: [], fx: null, txt: '' };
  const TIMEOUT = { id: 'timeout', n: 'Timeout', t: '', g: 'Token', r: 'Common', c: 0, p: 0, s: 0, kw: [], fx: { energy: 1 }, txt: 'Gain 1 energy this turn.', spell: true };

  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const byId = (id) => PLAYERS.find((p) => p.id === id);

  // ---------- Draft ----------
  // Normal rounds never offer Legendary cards. Round 1 is always a Legendary round,
  // and the last round (20) has a 1 in 3 chance to be a Legendary round again.
  const RARITY_WEIGHTS = [['Common', 62], ['Rare', 26], ['Epic', 12]];
  function rollRarity() {
    let x = rnd(100);
    for (const [r, w] of RARITY_WEIGHTS) { if (x < w) return r; x -= w; }
    return 'Common';
  }
  function isLegendRound(pickIndex) {
    return pickIndex === 0 || (pickIndex === RULES.deck - 1 && rnd(3) === 0);
  }
  // Three choices of one rarity from the coach's group (+ Legends in Legendary rounds). Max 2 copies, 1 of each Legendary.
  function draftOffer(coach, deckIds) {
    const rarity = isLegendRound(deckIds.length) ? 'Legendary' : rollRarity();
    const count = (id) => deckIds.filter((x) => x === id).length;
    let pool = PLAYERS.filter((p) => (inGroup(p, coach) || (rarity === 'Legendary' && p.g === 'Legends')) && p.r === rarity);
    pool = pool.filter((p) => count(p.id) < (p.r === 'Legendary' ? 1 : 2));
    if (pool.length < 3) pool = PLAYERS.filter((p) => inGroup(p, coach) && p.r !== 'Legendary' && count(p.id) < 2);
    return shuffle(pool.slice()).slice(0, 3).map((p) => p.id);
  }

  function cardValue(p) {
    let v = p.p + p.s - p.c * 2;
    if (p.fx) v += 1.5 + (p.fx.dmg || 0) * 0.5;
    v += p.kw.length;
    return v + p.c * 0.3; // slight preference for impactful cards
  }

  // Computer opponent drafts a deck; skill 0..1 makes it pick smarter.
  function aiDraft(skill) {
    const coach = pick(COACHES);
    const deck = [];
    while (deck.length < RULES.deck) {
      const offer = draftOffer(coach, deck);
      const best = Math.random() < skill ? offer.slice().sort((a, b) => cardValue(byId(b)) - cardValue(byId(a)))[0] : pick(offer);
      deck.push(best);
    }
    return { coach, deck };
  }

  // Every Legendary card in the game.
  const LEGENDARIES = () => PLAYERS.filter((p) => p.r === 'Legendary').map((p) => p.id);
  // Deal Legendary cards for a 2-player game: n per team, all different, picked at random.
  function dealLegends(n) {
    const all = shuffle(LEGENDARIES());
    return [all.slice(0, n), all.slice(n, n * 2)];
  }
  // Best non-Legendary deck for a coach, plus the given Legendary cards.
  function deckWithLegends(coach, legendIds) {
    const deck = [];
    let guard = 0;
    while (deck.length < RULES.deck - legendIds.length && guard++ < 500) {
      const rarity = rollRarity(), count = (id) => deck.filter((x) => x === id).length;
      const offer = shuffle(PLAYERS.filter((p) => inGroup(p, coach) && p.r === rarity && count(p.id) < 2).map((p) => p.id)).slice(0, 3);
      if (!offer.length) continue;
      deck.push(offer.slice().sort((a, b) => cardValue(byId(b)) - cardValue(byId(a)))[0]);
    }
    return deck.concat(legendIds);
  }

  // ---------- Match ----------
  let uid = 1;
  function makeSide(coach, deckIds, name) {
    return { name, coach, hype: RULES.hype, energy: 0, maxEnergy: 0, deck: shuffle(deckIds.map((id) => byId(id))), hand: [], court: [], powerUsed: false, powerLeft: coach.uses || Infinity, fatigue: 1 };
  }

  function newMatch(myCoach, myDeck, aiCoach, aiDeck, names, opts = {}) {
    names = names || ['You', 'CPU'];
    const youFirst = Math.random() < 0.5;
    const m = { sides: [makeSide(myCoach, myDeck, names[0]), makeSide(aiCoach, aiDeck, names[1])], turn: youFirst ? 0 : 1, winner: null, log: [], events: [] };
    if (opts.legends) for (const s of m.sides) { // Legends Clash: every card 3 cheaper, start with 2 more energy
      s.deck = s.deck.map((c) => ({ ...c, c: Math.max(1, c.c - 3) }));
      s.maxEnergy = 2;
    }
    const first = m.sides[m.turn], second = m.sides[1 - m.turn];
    for (let i = 0; i < 3; i++) draw(m, first);
    for (let i = 0; i < 4; i++) draw(m, second);
    second.hand.push({ ...TIMEOUT, uid: uid++ });
    startTurn(m);
    return m;
  }

  const poss = (s) => (s.name === 'You' ? 'Your' : s.name + "'s");
  function log(m, msg) { m.log.push(msg); if (m.log.length > 40) m.log.shift(); }
  function ev(m, e) { m.events.push(e); }

  function draw(m, side) {
    if (!side.deck.length) {
      m.src = { n: 'Tired legs', fatigue: true };
      damageCoach(m, side, side.fatigue + 1, 'Tired legs');
      side.fatigue++;
      return;
    }
    const c = side.deck.shift();
    if (side.hand.length >= RULES.hand) { log(m, `Hand full: ${c.n} was lost.`); return; }
    side.hand.push({ ...c, uid: uid++ });
  }

  function startTurn(m) {
    const s = m.sides[m.turn];
    s.maxEnergy = Math.min(RULES.maxEnergy, s.maxEnergy + 1);
    s.energy = s.maxEnergy;
    s.powerUsed = false;
    for (const u of s.court) { u.attacks = u.locked ? 0 : u.kw.includes('dd') ? 2 : 1; if (u.locked) log(m, `${u.n} is locked down this turn.`); }
    draw(m, s);
    log(m, `${poss(s)} turn.`);
  }

  function endTurn(m) {
    if (m.winner !== null) return;
    for (const u of m.sides[m.turn].court) u.locked = false; // lock wears off after the locked player's turn
    m.turn = 1 - m.turn;
    const nx = m.sides[m.turn];
    if (nx.frozen) {
      // Frozen: this side's whole turn is skipped (energy still grows), then it's the other side's turn again.
      nx.frozen = false;
      nx.maxEnergy = Math.min(RULES.maxEnergy, nx.maxEnergy + 1);
      for (const u of nx.court) u.locked = false;
      log(m, `❄️ ${nx.name} ${nx.name === 'You' ? 'are' : 'is'} frozen and skip${nx.name === 'You' ? '' : 's'} a turn!`);
      ev(m, { type: 'frozen', side: m.turn });
      m.turn = 1 - m.turn;
    }
    startTurn(m);
  }

  const leaderBonus = (side, u) => side.court.filter((o) => o !== u && o.kw.includes('leader')).length;
  const attackOf = (side, u) => Math.max(0, u.p + leaderBonus(side, u));

  function checkWin(m) {
    for (let i = 0; i < 2; i++) if (m.sides[i].hype <= 0 && m.winner === null) {
      m.winner = 1 - i;
      // Who hit the game winner (for the buzzer-beater scene).
      const f = m.src || {};
      m.finisher = { n: f.n || 'Tired legs', ph: f.ph || '', t: f.t || '', coach: !!f.coach, fatigue: !!f.fatigue }; log(m, `${m.sides[1 - i].name} win${m.sides[1 - i].name === 'You' ? '' : 's'}!`); }
  }

  function damageCoach(m, side, n, why) {
    side.hype -= n;
    ev(m, { type: 'hit', target: 'coach', side: m.sides.indexOf(side), n });
    if (why) log(m, `${why}: ${poss(side)} coach -${n} Hype.`);
    checkWin(m);
  }

  function damageUnit(m, side, u, n) {
    if (n <= 0) return;
    if (u.block) { u.block = false; log(m, `${u.n} blocked it!`); ev(m, { type: 'block', uid: u.uid }); return; }
    u.s -= n;
    ev(m, { type: 'hit', target: 'unit', uid: u.uid, n });
  }

  function cleanup(m) {
    for (const side of m.sides) {
      const dead = side.court.filter((u) => u.s <= 0);
      side.court = side.court.filter((u) => u.s > 0);
      for (const u of dead) {
        log(m, `${u.n} fouled out.`);
        if (u.kw.includes('rebound')) { log(m, `Rebound! ${side.name === 'You' ? 'You draw' : side.name + ' draws'} a card.`); draw(m, side); }
      }
    }
    checkWin(m);
  }

  function summon(side, card) {
    if (side.court.length >= RULES.court) return null;
    const u = { ...card, uid: uid++, maxS: card.s, attacks: 0, block: card.kw.includes('block') };
    if (card.kw.includes('fast')) u.attacks = card.kw.includes('dd') ? 2 : 1;
    side.court.push(u);
    return u;
  }

  // What kind of target does a card's Clutch effect need?
  function targetKind(card) {
    const fx = card.fx;
    if (!fx) return null;
    if (fx.dmg) return 'enemyAny';
    if (fx.steal || fx.destroy || fx.lock || fx.control || fx.dream || fx.drain) return 'enemyUnit';
    if (fx.buff || fx.stam || fx.pump) return 'friendUnit';
    return null;
  }

  function validTargets(m, sideIdx, kind, self) {
    const me = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    if (kind === 'enemyAny') return [...op.court.map((u) => ({ unit: u.uid })), { coach: 1 - sideIdx }];
    if (kind === 'enemyUnit') return op.court.map((u) => ({ unit: u.uid }));
    if (kind === 'friendUnit') return me.court.filter((u) => u !== self).map((u) => ({ unit: u.uid }));
    return [];
  }

  function findUnit(m, id) {
    for (const side of m.sides) { const u = side.court.find((x) => x.uid === id); if (u) return { side, u }; }
    return null;
  }

  function canPlay(m, sideIdx, card) {
    const s = m.sides[sideIdx];
    if (m.winner !== null || m.turn !== sideIdx || card.c > s.energy) return false;
    if (!card.spell && s.court.length >= RULES.court) return false;
    return true;
  }

  // Play a card from hand. target = {unit: uid} or {coach: sideIdx} when the effect needs one.
  function playCard(m, sideIdx, cardUid, target) {
    const s = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    const i = s.hand.findIndex((c) => c.uid === cardUid);
    if (i < 0) return false;
    const card = s.hand[i];
    if (!canPlay(m, sideIdx, card)) return false;
    s.hand.splice(i, 1);
    s.energy -= card.c;
    if (card.spell) { s.energy += card.fx.energy; log(m, `Timeout: +1 energy.`); return true; }
    const self = summon(s, card);
    m.src = card;
    log(m, `${card.n} checks in.`);
    ev(m, { type: 'play', side: sideIdx, uid: self.uid });
    const fx = card.fx;
    if (fx) {
      const kind = targetKind(card);
      if (kind) {
        const valid = validTargets(m, sideIdx, kind, self);
        const ok = target && valid.some((t) => (t.unit && t.unit === target.unit) || (t.coach !== undefined && t.coach === target.coach));
        if (!ok) target = valid.length ? valid[0] : null; // fallback so the effect is never wasted silently
      }
      if (fx.dmg && target) {
        if (target.coach !== undefined) damageCoach(m, op, fx.dmg, `Clutch shot by ${card.n}`);
        else { const f = findUnit(m, target.unit); if (f) damageUnit(m, f.side, f.u, fx.dmg); }
      }
      if (fx.steal && target) { const f = findUnit(m, target.unit); if (f) { f.u.p = Math.max(0, f.u.p - fx.steal); log(m, `${card.n} steals: ${f.u.n} -${fx.steal} Points.`); } }
      if (fx.buff && target) { const f = findUnit(m, target.unit); if (f) { f.u.p += 1; f.u.s += 1; f.u.maxS += 1; log(m, `Assist! ${f.u.n} +1/+1.`); } }
      if (fx.heal) {
        // Duncan's heal ("over") ignores the Hype cap, so it works even at full Hype.
        s.hype = fx.over ? s.hype + fx.heal : Math.max(s.hype, Math.min(RULES.maxHype, s.hype + fx.heal));
        log(m, `The crowd goes wild: +${fx.heal} Hype.`);
        ev(m, { type: 'heal', side: sideIdx, n: fx.heal });
      }
      if (fx.destroy && target) { const f = findUnit(m, target.unit); if (f) { f.u.s = 0; log(m, `Dream Shake! ${f.u.n} is gone.`); ev(m, { type: 'hit', target: 'unit', uid: f.u.uid, n: 'OUT' }); } }
      if (fx.lock && target) { const f = findUnit(m, target.unit); if (f) { f.u.locked = true; log(m, `Lock Down! ${f.u.n} can't attack next turn.`); ev(m, { type: 'hit', target: 'unit', uid: f.u.uid, n: 'LOCK' }); } }
      if (fx.wipe) {
        // Clears both courts. Only the card that did it stays.
        for (const side of m.sides) for (const u of side.court) if (u !== self) { u.s = 0; ev(m, { type: 'hit', target: 'unit', uid: u.uid, n: 'OUT' }); }
        log(m, `${card.n} clears both courts!`);
      }
      if (fx.control && target) {
        const f = findUnit(m, target.unit);
        if (f && f.side === op) {
          op.court.splice(op.court.indexOf(f.u), 1);
          if (s.court.length < RULES.court) {
            f.u.attacks = 0; f.u.locked = false;
            s.court.push(f.u);
            log(m, `The Worm! ${card.n} takes control of ${f.u.n}.`);
            ev(m, { type: 'hit', target: 'unit', uid: f.u.uid, n: 'MINE' });
          } else { log(m, `${f.u.n} had nowhere to go and fouled out.`); }
        }
      }
      if (fx.bench) summon(s, BENCH);
      if (fx.buffAll) for (const u of s.court) if (u !== self) { u.p += fx.buffAll; u.s += fx.buffAll; u.maxS += fx.buffAll; }
      if (fx.wall) { for (const u of s.court) if (u !== self) { u.s += fx.wall; u.maxS += fx.wall; } log(m, `Great Wall! ${card.n}'s teammates get +${fx.wall} Stamina.`); }
      if (fx.aoe) for (const u of op.court.slice()) damageUnit(m, op, u, fx.aoe);
      if (fx.rand) for (let k = 0; k < fx.rand[1]; k++) {
        const opts = [...op.court.filter((u) => u.s > 0), null];
        const t = pick(opts);
        if (t) damageUnit(m, op, t, fx.rand[0]); else damageCoach(m, op, fx.rand[0]);
      }
      if (fx.stam && target) { const f = findUnit(m, target.unit); if (f) { f.u.s += fx.stam; f.u.maxS += fx.stam; log(m, `${card.n}: ${f.u.n} +${fx.stam} Stamina.`); ev(m, { type: 'heal', target: 'unit', uid: f.u.uid, n: fx.stam }); } }
      if (fx.pump && target) { const f = findUnit(m, target.unit); if (f) { f.u.p += fx.pump; log(m, `${card.n}: ${f.u.n} +${fx.pump} Points.`); ev(m, { type: 'heal', target: 'unit', uid: f.u.uid, n: fx.pump, pts: true }); } }
      if (fx.unlock) {
        const freed = s.court.filter((u) => u.locked);
        for (const u of freed) { u.locked = false; if (u !== self) u.attacks = u.kw.includes('dd') ? 2 : 1; ev(m, { type: 'hit', target: 'unit', uid: u.uid, n: 'FREE' }); }
        log(m, freed.length ? `${card.n} unlocks ${freed.map((u) => u.n).join(', ')}!` : `${card.n}: nobody is locked.`);
      }
      if (fx.lockAll) { for (const u of op.court) { u.locked = true; ev(m, { type: 'hit', target: 'unit', uid: u.uid, n: 'LOCK' }); } log(m, `${card.n} locks down the whole enemy team!`); }
      if (fx.rally) {
        for (const u of s.court) if (u !== self) { u.p += fx.rally; if (!u.locked && u.attacks < 1) u.attacks = 1; }
        log(m, `Seven Seconds! ${poss(s)} other players +${fx.rally} Points and can attack now.`);
      }
      if (fx.freeze) { op.frozen = true; log(m, `❄️ ${card.n} freezes ${op.name}: ${op.name === 'You' ? 'your' : 'their'} next turn is skipped!`); ev(m, { type: 'freeze', side: 1 - sideIdx }); }
      if (fx.drain && target) {
        // Wade: take all of an enemy player's Stamina and add it to his own.
        const f = findUnit(m, target.unit);
        if (f && f.side === op && f.u.s > 0) {
          const n = f.u.s; f.u.s = 0; self.s += n; self.maxS += n;
          log(m, `Flash! ${card.n} takes ${f.u.n}'s ${n} Stamina.`);
          ev(m, { type: 'hit', target: 'unit', uid: f.u.uid, n: 'OUT' });
          ev(m, { type: 'heal', target: 'unit', uid: self.uid, n });
        }
      }
      if (fx.dream) {
        // Deal fx.dream to an enemy player (if there is one) and to the enemy coach.
        const f = target && findUnit(m, target.unit);
        if (f) damageUnit(m, f.side, f.u, fx.dream);
        damageCoach(m, op, fx.dream, `Big Dream by ${card.n}`);
      }
      if (fx.face) damageCoach(m, op, fx.face, `${card.n} from deep`);
      if (fx.draw) for (let k = 0; k < fx.draw; k++) draw(m, s);
      cleanup(m);
    }
    return true;
  }

  function attackTargets(m, sideIdx) {
    const op = m.sides[1 - sideIdx];
    const defenders = op.court.filter((u) => u.kw.includes('defender'));
    if (defenders.length) return defenders.map((u) => ({ unit: u.uid }));
    return [...op.court.map((u) => ({ unit: u.uid })), { coach: 1 - sideIdx }];
  }

  function attack(m, sideIdx, attackerUid, target) {
    if (m.winner !== null || m.turn !== sideIdx) return false;
    const s = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    const a = s.court.find((u) => u.uid === attackerUid);
    if (!a || a.attacks <= 0) return false;
    const valid = attackTargets(m, sideIdx);
    if (!valid.some((t) => (target.unit && t.unit === target.unit) || (target.coach !== undefined && t.coach === target.coach))) return false;
    a.attacks--;
    m.src = a;
    const dmg = attackOf(s, a);
    if (target.coach !== undefined) {
      log(m, `${a.n} scores ${dmg}!`);
      damageCoach(m, op, dmg);
    } else {
      const d = op.court.find((u) => u.uid === target.unit);
      log(m, `${a.n} goes at ${d.n}.`);
      if (a.kw.includes('cleave')) {
        const k = op.court.indexOf(d);
        for (const nb of [op.court[k - 1], op.court[k + 1]]) if (nb) damageUnit(m, op, nb, dmg);
        log(m, `Mamba! ${a.n} hits the players next to ${d.n} too.`);
      }
      damageUnit(m, op, d, dmg);
      damageUnit(m, s, a, attackOf(op, d));
      cleanup(m);
    }
    ev(m, { type: 'attack', side: sideIdx, uid: a.uid, target });
    return true;
  }

  function powerTargetKind(coach) {
    return coach.id === 'splash' ? 'enemyAny' : coach.id === 'paint' || coach.id === 'heat' ? 'friendUnit' : null;
  }
  // Riley's Big Trade: 5 random Legendary cards, kept until he picks one.
  function tradeOffer(m, sideIdx) {
    const s = m.sides[sideIdx];
    if (!s.tradeOffer) s.tradeOffer = shuffle(PLAYERS.filter((p) => p.r === 'Legendary').map((p) => p.id)).slice(0, 5);
    return s.tradeOffer;
  }
  function canPower(m, sideIdx) {
    const s = m.sides[sideIdx];
    if (m.winner !== null || m.turn !== sideIdx || s.powerUsed || s.energy < powerCost(s.coach)) return false;
    if ((s.coach.id === 'gm' && s.powerLeft <= 0) || ((s.coach.id === 'gm' || s.coach.id === 'cigar') && s.hand.length >= RULES.hand)) return false;
    if (s.coach.id === 'heat' && !s.court.length) return false;
    if (s.coach.id === 'hustle' && s.court.length >= RULES.court) return false;
    if (s.coach.id === 'paint' && !s.court.length) return false;
    return true;
  }
  function usePower(m, sideIdx, target) {
    if (!canPower(m, sideIdx)) return false;
    const s = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    s.energy -= powerCost(s.coach); s.powerUsed = true;
    m.src = { n: s.coach.name, ph: s.coach.ph, coach: true };
    if (s.coach.id === 'gm') {
      // target = {card: id} chosen by the player; the computer picks the best card it can play soon.
      const offer = tradeOffer(m, sideIdx);
      let p = target && target.card && offer.includes(target.card) && byId(target.card);
      if (!p) p = offer.map(byId).sort((a, b) => cardValue(b) - cardValue(a))[0];
      s.tradeOffer = null;
      s.powerLeft--;
      s.hand.push({ ...p, uid: uid++ });
      log(m, `Big Trade! ${poss(s)} coach gets ${p.n}. (${s.powerLeft} left)`);
      ev(m, { type: 'trade', side: sideIdx });
    } else if (s.coach.id === 'cigar') {
      log(m, `Victory Cigar! ${poss(s)} coach draws a card.`); draw(m, s);
    } else if (s.coach.id === 'heat') {
      const f = (target && findUnit(m, target.unit)) || { u: s.court.slice().sort((a, b) => b.s - a.s)[0] };
      f.u.p += 2; log(m, `Heat Check: ${f.u.n} +2 Points.`); ev(m, { type: 'heal', target: 'unit', uid: f.u.uid, n: 2, pts: true });
    } else if (s.coach.id === 'splash') {
      if (target && target.coach !== undefined) damageCoach(m, op, 1, 'Three Ball');
      else { const f = target && findUnit(m, target.unit); if (f) damageUnit(m, f.side, f.u, 1); else damageCoach(m, op, 1, 'Three Ball'); }
      cleanup(m);
    } else if (s.coach.id === 'paint') {
      const f = (target && findUnit(m, target.unit)) || { u: s.court[0] };
      f.u.s += 2; f.u.maxS += 2; log(m, `Box Out: ${f.u.n} +2 Stamina.`);
    } else {
      summon(s, BENCH); log(m, `Sub In: a Bench Player checks in.`);
    }
    return true;
  }

  // ---------- Computer opponent ----------
  // Returns a list of actions to run one by one (so the UI can animate them).
  function aiNextAction(m, sideIdx) {
    const s = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    if (m.winner !== null) return null;
    // 1. Play the most expensive card it can afford (Timeout first if it unlocks something).
    const power = (side) => side.court.reduce((n, u) => n + attackOf(side, u) + u.s, 0);
    const playable = s.hand.filter((c) => !c.spell && canPlay(m, sideIdx, c))
      .filter((c) => !(c.fx && c.fx.wipe) || power(op) > power(s)) // only clear both courts when behind
      .filter((c) => !(c.fx && c.fx.control) || op.court.length) // nothing to take yet
      .sort((a, b) => b.c - a.c);
    const timeout = s.hand.find((c) => c.spell);
    if (timeout && !playable.length && s.hand.some((c) => !c.spell && c.c === s.energy + 1) && s.court.length < RULES.court) return { type: 'play', uid: timeout.uid };
    if (playable.length) {
      const c = playable[0];
      return { type: 'play', uid: c.uid, target: aiTarget(m, sideIdx, targetKind(c), c.fx && (c.fx.destroy || c.fx.control || c.fx.drain ? 99 : c.fx.dmg || c.fx.steal || c.fx.dream)) };
    }
    // 2. Coach power. Riley saves his 2 trades until turn 5 or later.
    if (canPower(m, sideIdx) && !(s.coach.id === 'gm' && s.maxEnergy < 5)) return { type: 'power', target: aiTarget(m, sideIdx, powerTargetKind(s.coach), 1) };
    // 3. Attacks.
    const attacker = s.court.find((u) => u.attacks > 0 && attackOf(s, u) > 0);
    if (attacker) return { type: 'attack', uid: attacker.uid, target: aiAttackTarget(m, sideIdx, attacker) };
    return { type: 'end' };
  }

  function aiTarget(m, sideIdx, kind, amount) {
    if (!kind) return null;
    const me = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    if (kind === 'friendUnit') {
      if (!me.court.length) return null;
      const best = me.court.slice().sort((a, b) => b.p + b.s - (a.p + a.s))[0];
      return best ? { unit: best.uid } : null;
    }
    // Damage/steal: kill the best enemy it can, otherwise hit the strongest attacker, otherwise the coach.
    if (amount >= 99) { const u = op.court.slice().sort((a, b) => attackOf(op, b) + b.s - attackOf(op, a) - a.s)[0]; return u ? { unit: u.uid } : null; }
    const killable = op.court.filter((u) => !u.block && u.s <= amount).sort((a, b) => attackOf(op, b) - attackOf(op, a));
    if (killable.length) return { unit: killable[0].uid };
    if (kind === 'enemyUnit') { const u = op.court.slice().sort((a, b) => b.p - a.p)[0]; return u ? { unit: u.uid } : null; }
    return { coach: 1 - sideIdx };
  }

  function aiAttackTarget(m, sideIdx, a) {
    const me = m.sides[sideIdx], op = m.sides[1 - sideIdx];
    const valid = attackTargets(m, sideIdx);
    const units = valid.filter((t) => t.unit).map((t) => op.court.find((u) => u.uid === t.unit));
    const atk = attackOf(me, a);
    // Go for the win.
    if (valid.some((t) => t.coach !== undefined) && op.hype <= me.court.reduce((n, u) => n + (u.attacks > 0 ? attackOf(me, u) : 0), 0)) return { coach: 1 - sideIdx };
    // Good trades: kill it and survive, or kill something stronger than us.
    const good = units.filter((u) => !u.block && u.s <= atk && (attackOf(op, u) < a.s || attackOf(op, u) + u.s > atk + a.s))
      .sort((x, y) => attackOf(op, y) + y.s - (attackOf(op, x) + x.s));
    if (good.length) return { unit: good[0].uid };
    if (valid.some((t) => t.coach !== undefined)) return { coach: 1 - sideIdx };
    return { unit: units.sort((x, y) => x.s - y.s)[0].uid };
  }

  // ---------- 5 vs 5 Showdown: draft a starting five, the computer plays it out ----------
  const POS_LIST = ['PG', 'SG', 'SF', 'PF', 'C'];
  const POS_IDS = {
    PG: [1, 2, 3, 5, 6, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 24, 27, 28, 30, 32, 33, 34, 35, 40, 41, 42, 43, 49, 50, 153, 165, 168, 171, 172],
    SG: [4, 7, 9, 21, 22, 23, 25, 26, 29, 31, 36, 37, 38, 39, 44, 45, 46, 47, 48, 63, 85, 88, 90, 91, 93, 95, 97, 98, 99, 151, 152, 164],
    SF: [51, 52, 53, 54, 55, 56, 57, 58, 59, 61, 62, 64, 65, 66, 67, 68, 69, 70, 71, 72, 74, 76, 77, 78, 79, 80, 82, 83, 84, 86, 87, 89, 92, 94, 96, 100, 154, 160, 170],
    PF: [60, 73, 75, 81, 102, 105, 108, 112, 113, 114, 115, 119, 123, 131, 133, 135, 136, 142, 145, 157, 159, 162, 166, 167],
    C: [101, 103, 104, 106, 107, 109, 110, 111, 116, 117, 118, 120, 121, 122, 124, 125, 126, 127, 128, 129, 130, 132, 134, 137, 138, 139, 140, 141, 143, 144, 146, 147, 148, 149, 150, 155, 156, 158, 161, 163, 169],
  };
  // Legends: all-time NBA 2K27 ratings (2kratings.com all-time teams). Barkley, Harper and Billups are not in
  // 2K27's all-time teams, so they use our own estimate.
  const LEGEND_OVR = { 151: 99, 152: 99, 153: 99, 154: 99, 155: 99, 156: 96, 157: 99, 158: 99, 159: 98, 160: 99, 161: 91, 162: 93, 163: 93, 164: 97, 165: 96, 166: 98, 167: 95, 168: 96, 169: 98, 170: 98, 171: 85, 172: 90 };
  const simOvr = (p) => LEGEND_OVR[p.id] || p.ovr || 78;
  // 3 players for one position, none already taken. About 1 in 3 offers has a Legend in it.
  function fiveOffer(pos, taken = []) {
    const pool = POS_IDS[pos].filter((id) => !taken.includes(id) && byId(id));
    const legends = shuffle(pool.filter((id) => byId(id).g === 'Legends'));
    const current = shuffle(pool.filter((id) => byId(id).g !== 'Legends'));
    const stars = current.filter((id) => simOvr(byId(id)) >= 86), rest = current.filter((id) => simOvr(byId(id)) < 86);
    const out = [];
    if (legends.length && Math.random() < 0.35) out.push(legends[0]);
    if (stars.length) out.push(stars[0]);
    for (const id of [...rest, ...stars.slice(1)]) { if (out.length >= 3) break; if (!out.includes(id)) out.push(id); }
    return shuffle(out);
  }
  // Simulate a full game. teams: [[5 ids], [5 ids]] in PG, SG, SF, PF, C order.
  function sim5(teams) {
    const THREE = [0.42, 0.44, 0.36, 0.24, 0.08];
    const R = teams.map((t) => t.map((id) => simOvr(byId(id))));
    const avg = R.map((r) => r.reduce((a, b) => a + b, 0) / 5);
    const box = teams.map(() => [0, 0, 0, 0, 0]);
    const score = [0, 0], quarters = [], plays = [];
    const name = (s, i) => byId(teams[s][i]).n;
    function possession(s, q) {
      const o = 1 - s;
      if (Math.random() < 0.13 - (avg[s] - avg[o]) * 0.002) { if (Math.random() < 0.15) plays.push({ q, s: o, t: `${name(o, rnd(5))} steals it!` }); return 0; }
      const w = R[s].map((r) => Math.pow(Math.max(1, r - 55), 1.3));
      let x = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
      while (x > w[i] && i < 4) x -= w[i++];
      const edge = (R[s][i] - R[o][i]) * 0.0035 + (avg[s] - avg[o]) * 0.003;
      if (Math.random() < 0.1) { // fouled: 2 free throws
        let n = 0; for (let k = 0; k < 2; k++) if (Math.random() < 0.72 + (R[s][i] - 80) * 0.006) n++;
        box[s][i] += n; return n;
      }
      const three = Math.random() < THREE[i];
      const make = Math.random() < (three ? 0.355 : 0.52) + edge;
      if (!make) { if (Math.random() < 0.06) plays.push({ q, s: o, t: `${name(o, 3 + rnd(2))} blocks ${name(s, i)}!` }); return 0; }
      const pts = three ? 3 : 2;
      box[s][i] += pts;
      if (Math.random() < (three ? 0.35 : 0.12)) {
        const lines = three ? ['drills a deep three', 'splashes a three', 'hits a corner three', 'buries a step-back three']
          : ['throws it down', 'scores in the paint', 'finishes the layup', 'hits the mid-range jumper', 'slams it home'];
        plays.push({ q, s, t: `${name(s, i)} ${lines[rnd(lines.length)]}` });
      }
      return pts;
    }
    function period(q, n) {
      const qs = [0, 0];
      for (let k = 0; k < n; k++) for (const s of [0, 1]) { const p = possession(s, q); qs[s] += p; score[s] += p; }
      quarters.push(qs);
    }
    for (let q = 1; q <= 4; q++) period(q, 26);
    let ot = 0;
    while (score[0] === score[1] && ot < 9) period(5 + ot++, 10);
    if (score[0] === score[1]) { const s = rnd(2); score[s] += 2; quarters[quarters.length - 1][s] += 2; box[s][0] += 2; }
    const win = score[0] > score[1] ? 0 : 1;
    // Game winner for the last play of the game.
    const top = box[win].indexOf(Math.max(...box[win]));
    plays.push({ q: quarters.length, s: win, t: score[win] - score[1 - win] <= 3 ? `${name(win, top)} hits the buzzer-beater!` : `${name(win, top)} seals the win!`, last: true });
    let mvp = { s: win, i: top };
    return { score, quarters, box, plays, win, mvp, ratings: R, avg };
  }

  function runAction(m, sideIdx, act) {
    if (!act) return false;
    if (act.type === 'play') return playCard(m, sideIdx, act.uid, act.target);
    if (act.type === 'power') return usePower(m, sideIdx, act.target);
    if (act.type === 'attack') return attack(m, sideIdx, act.uid, act.target);
    if (act.type === 'end') { endTurn(m); return true; }
    return false;
  }

  // Legends Clash deck: 20 different Legends at random.
  const legendsDeck = () => shuffle(PLAYERS.filter((p) => p.g === 'Legends').map((p) => p.id)).slice(0, RULES.deck);
  const API = { legendsDeck, powerCost, tradeOffer, PLAYERS, COACHES, RULES, byId, draftOffer, aiDraft, newMatch, playCard, attack, usePower, endTurn, canPlay, canPower,
    targetKind, validTargets, dealLegends, deckWithLegends, LEGENDARIES, poss, attackTargets, powerTargetKind, attackOf, aiNextAction, runAction, shuffle, pick, cardValue, POS_LIST, POS_IDS, fiveOffer, sim5, simOvr };
  if (typeof module !== 'undefined') module.exports = API; else root.Engine = API;
})(typeof window !== 'undefined' ? window : globalThis);
