// Screens and touch controls.
(function () {
  const E = window.Engine;
  const app = document.getElementById('app');
  const KEY = 'hoops-run', BEST = 'hoops-best';
  const KW_ICON = { fast: '⚡', defender: '🛡️', block: '✋', rebound: '🔁', leader: '⭐', dd: '✌️', cleave: '🐍' };

  let run = load(KEY);
  // mode: 'run' (1 player run), 'practice' (1 player single game), 'pvp' (2 players, one phone)
  let mode = 'run', match = null, ui = {}, busy = false, pvp = null, passing = false;

  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save() { run ? localStorage.setItem(KEY, JSON.stringify(run)) : localStorage.removeItem(KEY); }
  const best = () => +(localStorage.getItem(BEST) || 0);
  const coachById = (id) => E.COACHES.find((c) => c.id === id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Whose eyes the match screen is drawn for: always you vs the computer, the current player in 2-player games.
  const P = () => (mode === 'pvp' ? match.turn : 0);
  const isHuman = (i) => mode === 'pvp' || i === 0;

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1500);
  }
  function overlay(html) {
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="panel">${html}</div>`;
    document.body.appendChild(o);
    return o;
  }
  function confirmBox(msg, yes) {
    const o = overlay(`<p>${msg}</p><div class="row"><button id="cy">Yes</button><button id="cn" class="secondary">No</button></div>`);
    o.querySelector('#cy').onclick = () => { o.remove(); yes(); };
    o.querySelector('#cn').onclick = () => o.remove();
  }

  // ---------- Card art ----------
  function team(t) { return (window.TEAMS || {})[t] || ['', '#334155', '#e2e8f0']; }
  function logo(t, cls = 'logo') {
    const [code, c1, c2] = team(t);
    if (!code) return `<div class="${cls}" style="--t1:#475569;--t2:#fff">🏀</div>`;
    return `<div class="${cls}" style="--t1:${c1};--t2:${c2}"><span>${code}</span><img src="logos/${code}.png" alt="" onload="this.parentNode.classList.add('has');this.previousElementSibling&&this.previousElementSibling.remove()" onerror="this.remove()"></div>`;
  }
  function art(c) {
    if (!c.ph) return logo(c.t);
    const shine = c.r === 'Legendary' ? `<i class="shine" style="animation-delay:-${(Date.now() % 2600) / 1000}s"></i>` : '';
    return `<div class="photo"><img class="ph" src="photos/${c.ph}.png" alt="" onerror="this.remove()">${shine}${logo(c.t, 'logo mini')}</div>`;
  }
  // NBA 2K MyTEAM gem tier from the 2K27 overall rating. Retired Legends are Dark Matter.
  function gem(c) {
    if (c.spell || c.id === 'bench') return 'Gold';
    if (c.g === 'Legends') return 'Dark Matter';
    const o = c.ovr || 0;
    return o >= 99 ? 'Dark Matter' : o >= 97 ? 'Galaxy Opal' : o >= 95 ? 'Pink Diamond' : o >= 92 ? 'Diamond' : o >= 90 ? 'Amethyst'
      : o >= 87 ? 'Ruby' : o >= 84 ? 'Sapphire' : o >= 80 ? 'Emerald' : 'Gold';
  }
  const gemCls = (c) => 'g-' + gem(c).replace(' ', '');
  function cardHTML(c, cls = '', attrs = '') {
    const [, c1] = team(c.t);
    const label = c.spell ? 'Play' : c.g === 'Legends' ? 'Legend' : gem(c);
    return `<div class="card ${gemCls(c)} ${c.ph ? 'hasph' : ''} ${c.r === 'Legendary' ? 'legend' : ''} ${cls}" style="--t1:${c.t ? c1 : '#334155'}" ${attrs}>
      <div class="cost">${c.c}</div>${art(c)}
      <div class="name">${esc(c.n)}</div><div class="rar">${label}${c.ovr && c.g !== 'Legends' ? ` <b>${c.ovr}</b>` : ''}</div>
      <div class="txt">${esc(c.txt || '')}</div>
      ${c.spell ? '' : `<div class="stats"><span class="pts">${c.p}</span><span class="sta">${c.s}</span></div>`}</div>`;
  }

  function coachFace(c, cls = 'cimg') {
    return `<span class="${cls}" style="--c:${c.color}"><b>${c.short[0]}</b><img src="photos/${c.ph}.png" alt="" onload="this.previousElementSibling&&this.previousElementSibling.remove()" onerror="this.remove()"></span>`;
  }

  // ---------- Home ----------
  function home() {
    match = null; mode = 'run'; pvp = null; passing = false;
    const cont = run && run.phase !== 'done';
    app.innerHTML = `<div class="center">
      <img src="logos/NBA.png" alt="" style="height:90px" onerror="this.outerHTML='<div class=ball>🏀</div>'"><h1>HOOPS ARENA</h1>
      <div class="muted">Draft a team. Win 12 before you lose 3.</div>
      <div class="modehead">1 Player vs Computer</div>
      ${cont ? `<button id="cont">Continue run (${run.wins}-${run.losses})</button>` : ''}
      <button id="new" class="${cont ? 'secondary' : ''}">New run</button>
      <button id="prac" class="secondary">Quick game</button>
      <div class="modehead">2 Players, one phone</div>
      <button id="pvp" class="pvpbtn">2 Players</button>
      <button id="help" class="secondary small">How to play</button>
      <div class="muted">Best run: ${best()} wins</div></div>`;
    if (cont) document.getElementById('cont').onclick = () => (run.phase === 'draft' ? draft() : hub());
    document.getElementById('new').onclick = () => (cont ? confirmBox('Start over? Your current run will end.', () => pickCoach(startRun)) : pickCoach(startRun));
    document.getElementById('prac').onclick = () => pickCoach((coach) => { mode = 'practice'; startMatch(coach, autoDeck(coach), 0.5); }, 'Quick game: pick your coach');
    document.getElementById('pvp').onclick = startPvp;
    document.getElementById('help').onclick = help;
  }

  function help() {
    const o = overlay(`<h2>How to play</h2><ul>
      <li>Knock the other coach's <b>Hype</b> from 25 to 0.</li>
      <li>You get 1 more <b>energy</b> each turn (up to 10). Players cost energy.</li>
      <li>Cards that <b>glow green</b> can be played. Tap one to play it. Up to 5 players on the court.</li>
      <li>Players can attack the turn after they come in. Tap a green player, then tap what to hit.</li>
      <li>Orange = Points (damage). Red = Stamina (health). At 0 Stamina a player fouls out.</li>
      <li>⚡ Fast Break: attacks right away. 🛡️ Defender: must be attacked first. ✋ Block: ignores the first hit. 🔁 Rebound: draw a card when it fouls out. ⭐ Leader: your other players +1 Points. ✌️ Double-Double: attacks twice. 🐍 Mamba: also hits the players next to the target. 🔒 Lock Down: the locked player can't attack on its next turn.</li>
      <li><b>Clutch</b> happens when you play the card.</li>
      <li>Your coach power costs 2 energy, once per turn.</li>
      <li><b>2 Players:</b> pass the phone after each turn. The next player taps Ready to see their cards. Each team gets 2 random Legends, shown at your first turn.</li></ul>
      <button id="ok">Got it</button>`);
    o.querySelector('#ok').onclick = () => o.remove();
  }

  // ---------- Coach pick ----------
  function pickCoach(done, title = 'Pick your coach', color) {
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2 ${color ? `style="color:${color}"` : ''}>${title}</h2><span></span></div>
      <div class="center" style="justify-content:flex-start">${E.COACHES.map((c) => `
        <button class="coach" data-id="${c.id}" style="--c:${c.color}">${coachFace(c, 'cface')}<div><b>${c.name}</b><p class="muted" style="margin-top:2px">${c.bio}</p>
        <p>Drafts <b style="font-size:14px">${c.group}</b> + Legends</p>
        <p>Power (2): <b style="font-size:14px">${c.power}</b>. ${c.powerText}</p></div></button>`).join('')}</div>`;
    document.getElementById('back').onclick = home;
    app.querySelectorAll('.coach').forEach((b) => (b.onclick = () => done(coachById(b.dataset.id))));
  }
  function startRun(coach) {
    run = { coach: coach.id, deck: [], wins: 0, losses: 0, phase: 'draft', offer: E.draftOffer(coach, []) };
    save(); draft();
  }
  // A good ready-made deck for quick games and 2-player games.
  function autoDeck(coach) {
    const deck = [];
    while (deck.length < E.RULES.deck) {
      const offer = E.draftOffer(coach, deck);
      deck.push(offer.slice().sort((a, b) => E.cardValue(E.byId(b)) - E.cardValue(E.byId(a)))[0]);
    }
    return deck;
  }

  // ---------- Draft ----------
  function curveHTML(ids) {
    const n = [0, 0, 0, 0, 0, 0, 0, 0];
    ids.forEach((id) => n[Math.min(7, E.byId(id).c)]++);
    return `<div class="curve">${n.slice(1).map((v) => `<div style="height:${8 + v * 7}px">${v || ''}</div>`).join('')}</div>
      <div class="muted" style="font-size:10px;text-align:center">Cost 1 → 7+</div>`;
  }
  function deckListHTML(ids) {
    const counts = {};
    ids.forEach((id) => (counts[id] = (counts[id] || 0) + 1));
    return Object.keys(counts).map((id) => E.byId(+id)).sort((a, b) => a.c - b.c || a.n.localeCompare(b.n))
      .map((p) => `<div class="dl-${p.r}"><span>${p.c} · ${esc(p.n)}</span><span>${counts[p.id] > 1 ? '×' + counts[p.id] : ''} ${p.p}/${p.s}</span></div>`).join('');
  }
  function draft() {
    const coach = coachById(run.coach);
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>Pick ${run.deck.length + 1} of 20</h2><span class="muted">${coach.name}</span></div>
      ${E.byId(run.offer[0]).r === 'Legendary' ? `<div class="legendround">👑 LEGENDARY ROUND 👑<br><span>${run.deck.length ? 'Bonus! Pick one more Legend.' : 'Pick your star.'}</span></div>` : ''}
      <div class="offer">${run.offer.map((id) => cardHTML(E.byId(id), 'big', `data-id="${id}"`)).join('')}</div>
      ${curveHTML(run.deck)}<div class="decklist">${deckListHTML(run.deck) || '<div class="muted">Tap a player to add them to your deck.</div>'}</div>`;
    document.getElementById('back').onclick = home;
    app.querySelectorAll('.offer .card').forEach((el) => (el.onclick = () => {
      run.deck.push(+el.dataset.id);
      if (run.deck.length >= E.RULES.deck) { run.phase = 'hub'; run.offer = null; save(); hub(); }
      else { run.offer = E.draftOffer(coach, run.deck); save(); draft(); }
    }));
  }

  // ---------- Run hub ----------
  function hub() {
    mode = 'run';
    const coach = coachById(run.coach);
    const pips = [...Array(12)].map((_, i) => `<span class="pip ${i < run.wins ? 'win' : ''}"></span>`).join('');
    const lpips = [...Array(3)].map((_, i) => `<span class="pip ${i < run.losses ? 'loss' : ''}"></span>`).join('');
    const over = run.phase === 'done';
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>${coach.name}</h2><span></span></div>
      <div class="center" style="flex:none;gap:8px"><h1>${run.wins} - ${run.losses}</h1><div class="pips">${pips}</div><div class="pips">${lpips}</div>
      ${over ? `<div>${run.wins >= 12 ? '🏆 Perfect run! You are the champion!' : 'Run over. Great effort!'}</div><button id="again">New run</button>`
        : `<button id="play">Play game ${run.wins + run.losses + 1}</button><button id="retire" class="secondary">Retire run</button>`}</div>
      <div style="height:18px"></div>${curveHTML(run.deck)}<div class="decklist">${deckListHTML(run.deck)}</div>`;
    document.getElementById('back').onclick = home;
    if (over) document.getElementById('again').onclick = () => { run = null; save(); pickCoach(startRun); };
    else {
      document.getElementById('play').onclick = () => startMatch(coach, run.deck, Math.min(1, 0.35 + run.wins * 0.06));
      document.getElementById('retire').onclick = () => confirmBox('End this run now?', () => { run.phase = 'done'; save(); hub(); });
    }
  }

  // ---------- 2 players ----------
  const PCOL = ['#38bdf8', '#f472b6'];
  function startPvp() {
    pickCoach((c1) => {
      pickCoach((c2) => {
        mode = 'pvp';
        pvp = { coaches: [c1, c2] };
        newPvpMatch();
        busy = false;
      }, 'Player 2: pick a coach', PCOL[1]);
    }, 'Player 1: pick a coach', PCOL[0]);
  }
  // Each team gets 2 Legendary cards, shuffled from all Legends, all 4 different.
  function newPvpMatch() {
    const [c1, c2] = pvp.coaches;
    pvp.legends = E.dealLegends(2);
    pvp.shown = [false, false];
    match = E.newMatch(c1, E.deckWithLegends(c1, pvp.legends[0]), c2, E.deckWithLegends(c2, pvp.legends[1]), ['Player 1', 'Player 2']);
    ui = { mode: null };
    passScreen();
  }
  function showLegends(i) {
    pvp.shown[i] = true;
    const o = overlay(`<div class="legendsdeal"><div class="legendround">👑 YOUR LEGENDS 👑</div>
      <div class="muted" style="margin-top:6px">${match.sides[i].name}, these 2 Legends are shuffled into your deck this game.</div>
      <div class="offer">${pvp.legends[i].map((id) => cardHTML(E.byId(id), 'big')).join('')}</div>
      <button id="lgok">Let's go!</button></div>`);
    o.querySelector('#lgok').onclick = () => o.remove();
  }
  function passScreen() {
    passing = true;
    const i = match.turn;
    app.innerHTML = `<div class="center pass" style="--pc:${PCOL[i]}"><div class="ball">📱</div>
      <h1 style="color:${PCOL[i]}">Player ${i + 1}</h1><div>Your turn! Pass the phone to Player ${i + 1}.</div>
      <div class="muted">Player 1 ❤ ${match.sides[0].hype} · Player 2 ❤ ${match.sides[1].hype}</div>
      <button id="ready">Ready</button><button id="quit" class="secondary small">Quit game</button></div>`;
    document.getElementById('ready').onclick = () => { passing = false; renderMatch(); if (pvp && pvp.legends && !pvp.shown[i]) showLegends(i); };
    document.getElementById('quit').onclick = () => confirmBox('Quit this 2-player game?', home);
  }

  // ---------- Match ----------
  function startMatch(coach, deck, skill) {
    const ai = E.aiDraft(skill);
    match = E.newMatch(coach, deck, ai.coach, ai.deck);
    ui = { mode: null }; busy = false;
    renderMatch();
    if (match.turn === 1) aiTurn();
  }

  function isTarget(t) {
    if (!ui.targets) return false;
    return ui.targets.some((x) => (t.unit && x.unit === t.unit) || (t.coach !== undefined && x.coach === t.coach));
  }

  function unitHTML(side, u, sideIdx) {
    const [, c1] = team(u.t);
    const atk = E.attackOf(side, u);
    const cls = ['unit', gemCls(u)];
    if (u.ph) cls.push('hasph');
    if (u.r === 'Legendary') cls.push('legend');
    if (u.kw.includes('defender')) cls.push('defender');
    if (u.block) cls.push('block');
    if (sideIdx === P() && match.turn === P() && u.attacks > 0 && atk > 0 && !busy && match.winner === null) cls.push('ready');
    if (ui.attacker === u.uid) cls.push('selected');
    if (isTarget({ unit: u.uid })) cls.push(sideIdx === P() ? 'friendtarget' : 'target');
    const tags = u.kw.filter((k) => k !== 'block').map((k) => KW_ICON[k]).join('') + (u.locked ? '🔒' : '');
    if (u.locked) cls.push('locked');
    const parts = u.n.split(' ');
    const last = u.id === 'bench' ? 'Bench' : parts[parts.length - 1].length > 3 ? parts[parts.length - 1] : u.n;
    const sync = u.r === 'Legendary' ? `;animation-delay:-${(Date.now() % 6000) / 1000}s` : '';
    return `<div class="${cls.join(' ')}" data-unit="${u.uid}" style="--t1:${u.t ? c1 : '#334155'}${sync}">
      <div class="tags">${tags}</div>${art(u)}<div class="name">${esc(last)}</div>
      <div class="stats"><span class="pts">${atk}</span><span class="sta ${u.s < u.maxS ? 'hurt' : ''}">${u.s}</span></div></div>`;
  }

  function coachBar(i) {
    const s = match.sides[i];
    const energy = [...Array(s.maxEnergy)].map((_, k) => `<i class="${k < s.energy ? 'on' : ''}"></i>`).join('');
    const tgt = isTarget({ coach: i }) ? 'target' : '';
    const hand = i !== P() ? `<div class="oppHand">${s.hand.map(() => '<i></i>').join('')}</div>` : '';
    const who = mode === 'pvp' ? `<b style="color:${PCOL[i]}">${s.name}</b> · ` : i === 1 ? 'CPU · ' : '';
    return `<div class="coachbar" data-coach="${i}" style="--c:${s.coach.color}">
      <div class="face ${tgt}" data-coach="${i}">${coachFace(s.coach)}</div>
      <div class="hype">❤ ${s.hype}</div>
      <div class="info">${who}${s.coach.name}<br>Deck ${s.deck.length} ${hand}</div>
      <div><div class="muted" style="font-size:11px">${s.energy}/${s.maxEnergy}</div><div class="energy">${energy}</div></div></div>`;
  }

  function renderMatch() {
    if (passing) return;
    const m = match, me = P(), op = 1 - me, S = m.sides[me];
    const myTurn = m.turn === me && !busy && m.winner === null && isHuman(m.turn);
    const handHTML = S.hand.map((c) => {
      const ok = myTurn && E.canPlay(m, me, c);
      return cardHTML(c, `${ok ? 'playable' : myTurn ? 'dim' : ''} ${ui.card === c.uid ? 'chosen' : ''}`, `data-card="${c.uid}"`);
    }).join('');
    const pText = ui.mode ? (ui.mode === 'attack' ? 'Pick who to attack' : 'Pick a target') : (myTurn ? (mode === 'pvp' ? `${S.name}: your turn` : 'Your turn') : m.winner === null ? 'CPU is playing…' : '');
    app.innerHTML = `<div class="match">
      ${coachBar(op)}
      <div class="court">${m.sides[op].court.map((u) => unitHTML(m.sides[op], u, op)).join('')}</div>
      <div class="divider"></div><div class="log">${esc(m.log[m.log.length - 1] || '')}</div>
      <div class="court">${S.court.map((u) => unitHTML(S, u, me)).join('')}</div>
      ${coachBar(me)}
      <div class="hand">${handHTML}</div>
      <div class="controls">
        ${ui.mode ? `<button class="secondary" id="cancel">Cancel</button>` : `<button class="secondary" id="quit">⌂</button>`}
        <button class="power" id="power" style="--c:${S.coach.color}" ${myTurn && E.canPower(m, me) && !ui.mode ? '' : 'disabled'}>${S.coach.power} (2)</button>
        <button id="end" ${myTurn && !ui.mode ? '' : 'disabled'}>End turn</button></div>
      <div class="muted" style="text-align:center;font-size:12px">${pText}</div></div>`;
    bindMatch();
    flushEvents();
    if (m.winner !== null) setTimeout(matchOver, 900);
  }

  function flushEvents() {
    const evs = match.events.splice(0);
    for (const e of evs) {
      if (e.type === 'play') { legendEntrance(e.uid); continue; }
      if (e.type === 'heal') {
        const bar = app.querySelector(`.coachbar[data-coach="${e.side}"]`);
        if (bar) { const f = document.createElement('div'); f.className = 'float heal'; f.textContent = '+' + e.n; bar.appendChild(f); }
        continue;
      }
      if (e.type !== 'hit' && e.type !== 'block') continue;
      const el = e.target === 'coach' ? app.querySelector(`.coachbar[data-coach="${e.side}"]`) : app.querySelector(`[data-unit="${e.uid}"]`);
      if (!el) continue;
      el.classList.add('shake');
      const f = document.createElement('div');
      f.className = 'float' + (e.n === 'MINE' ? ' mine' : ''); f.textContent = e.type === 'block' ? 'BLOCK' : e.n === 'OUT' ? 'OUT!' : e.n === 'LOCK' ? '🔒' : e.n === 'MINE' ? 'MINE!' : '-' + e.n;
      el.appendChild(f);
    }
  }

  // A Legend checking in gets a big splash and slams onto the court.
  function legendEntrance(uid) {
    const found = match.sides.map((s) => s.court.find((u) => u.uid === uid)).find(Boolean);
    if (!found || found.r !== 'Legendary') return;
    const el = app.querySelector(`[data-unit="${uid}"]`);
    if (el) el.classList.add('legend-enter');
    document.querySelectorAll('.legend-splash').forEach((x) => x.remove());
    const sp = document.createElement('div');
    sp.className = 'legend-splash';
    sp.innerHTML = `<div class="rays"></div>${cardHTML(found, 'big')}<div class="tag">LEGEND!</div>`;
    document.body.appendChild(sp);
    setTimeout(() => sp.remove(), 1650);
  }

  function bindMatch() {
    const m = match, me = P();
    const q = (id) => document.getElementById(id);
    if (q('quit')) q('quit').onclick = () => {
      if (mode === 'pvp') return confirmBox('Quit this 2-player game?', home);
      if (mode === 'practice') return confirmBox('Leave this game?', home);
      confirmBox('Leave this game? It counts as a loss.', () => { run.losses++; if (run.losses >= 3) run.phase = 'done'; save(); match = null; hub(); });
    };
    if (q('cancel')) q('cancel').onclick = () => { ui = { mode: null }; renderMatch(); };
    q('end').onclick = () => {
      ui = { mode: null }; E.endTurn(m);
      if (mode === 'pvp') { if (m.winner === null) passScreen(); else renderMatch(); }
      else { renderMatch(); aiTurn(); }
    };
    q('power').onclick = () => {
      const kind = E.powerTargetKind(m.sides[me].coach);
      if (!kind) { E.usePower(m, me); renderMatch(); return; }
      ui = { mode: 'power', targets: E.validTargets(m, me, kind, null) };
      renderMatch();
    };
    app.querySelectorAll('[data-card]').forEach((el) => (el.onclick = () => onCard(+el.dataset.card)));
    app.querySelectorAll('[data-unit]').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onTarget({ unit: +el.dataset.unit }); }));
    app.querySelectorAll('.face[data-coach]').forEach((el) => (el.onclick = () => onTarget({ coach: +el.dataset.coach })));
  }

  function onCard(cardUid) {
    const m = match, me = P();
    if (m.turn !== me || busy || m.winner !== null || !isHuman(me)) return;
    const c = m.sides[me].hand.find((x) => x.uid === cardUid);
    if (!E.canPlay(m, me, c)) {
      toast(`${c.n}${c.txt ? ': ' + c.txt : ''}. ` + (c.c > m.sides[me].energy ? 'Not enough energy.' : 'The court is full.'));
      return;
    }
    const kind = E.targetKind(c);
    if (kind) {
      const targets = E.validTargets(m, me, kind, null);
      if (targets.length) { ui = { mode: 'play', card: cardUid, targets }; renderMatch(); return; }
    }
    E.playCard(m, me, cardUid, null);
    ui = { mode: null }; renderMatch();
  }

  function onTarget(t) {
    const m = match, me = P();
    if (m.turn !== me || busy || m.winner !== null || !isHuman(me)) return;
    if (ui.mode && isTarget(t)) {
      if (ui.mode === 'play') E.playCard(m, me, ui.card, t);
      else if (ui.mode === 'power') E.usePower(m, me, t);
      else if (ui.mode === 'attack') E.attack(m, me, ui.attacker, t);
      ui = { mode: null }; renderMatch(); return;
    }
    if (t.unit) {
      const u = m.sides[me].court.find((x) => x.uid === t.unit);
      if (u) {
        if (u.attacks > 0 && E.attackOf(m.sides[me], u) > 0) { ui = { mode: 'attack', attacker: u.uid, targets: E.attackTargets(m, me) }; renderMatch(); }
        else toast(u.attacks > 0 ? 'This player has 0 Points' : 'Not ready yet: players attack the turn after they come in');
        return;
      }
      const o = m.sides[1 - me].court.find((x) => x.uid === t.unit);
      if (o) toast(`${o.n}: ${o.txt || 'no ability'}`);
    }
  }

  async function aiTurn() {
    const m = match;
    if (mode === 'pvp' || m.turn !== 1 || m.winner !== null) return;
    busy = true; renderMatch();
    await sleep(700);
    let guard = 0;
    while (match === m && m.turn === 1 && m.winner === null && guard++ < 60) {
      const act = E.aiNextAction(m, 1);
      if (!E.runAction(m, 1, act)) E.endTurn(m);
      if (m.turn === 0) busy = false;
      renderMatch();
      await sleep(act && act.type === 'end' ? 100 : 750);
    }
    if (match !== m) return;
    if (m.turn === 1 && m.winner === null) E.endTurn(m);
    busy = false;
    renderMatch();
  }

  function matchOver() {
    if (!match || match.done) return;
    match.done = true;
    const w = match.winner;
    let title, icon, extra = '';
    if (mode === 'pvp') { title = `Player ${w + 1} wins!`; icon = '🏆'; }
    else {
      const won = w === 0;
      title = won ? 'You win!' : 'You lose'; icon = won ? '🏆' : '😤';
      if (mode === 'run' && run) {
        if (won) run.wins++; else run.losses++;
        if (run.wins >= 12 || run.losses >= 3) { run.phase = 'done'; if (run.wins > best()) localStorage.setItem(BEST, run.wins); }
        save();
        extra = `<p>Record: ${run.wins} - ${run.losses}</p>`;
      }
    }
    const o = overlay(`<div style="text-align:center"><div class="ball">${icon}</div><h2>${title}</h2>${extra}
      ${mode === 'pvp' ? '<button id="rematch">Rematch</button> ' : ''}<button id="ok" class="${mode === 'pvp' ? 'secondary' : ''}">Continue</button></div>`);
    o.querySelector('#ok').onclick = () => { o.remove(); const md = mode; match = null; md === 'run' ? hub() : home(); };
    if (o.querySelector('#rematch')) o.querySelector('#rematch').onclick = () => {
      o.remove();
      newPvpMatch();
    };
  }

  // Test hook for automated checks.
  window.HoopsDebug = { get match() { return match; }, get mode() { return mode; }, render: () => renderMatch(), cardHTML: (c) => cardHTML(c) };

  home();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
