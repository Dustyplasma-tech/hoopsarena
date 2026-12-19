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

  const S_fx = () => {}; // sound was removed in v1.6.4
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
  const VER = window.HOOPS_VERSION || { v: '?', date: '', notes: [] };
  const HELP_HTML = `<ul class="howto">
      <li>Knock the other coach's <b>Hype</b> from 25 to 0.</li>
      <li>You get 1 more <b>energy</b> each turn (up to 10). Players cost energy.</li>
      <li>Cards that <b>glow green</b> can be played. Tap one to play it. Up to 5 players on the court.</li>
      <li>Players can attack the turn after they come in. Tap a green player, then tap what to hit.</li>
      <li>Orange = Points (damage). Red = Stamina (health). At 0 Stamina a player fouls out.</li>
      <li>⚡ Fast Break: attacks right away. 🛡️ Defender: must be attacked first. ✋ Block: ignores the first hit. 🔁 Rebound: draw a card when it fouls out. ⭐ Leader: your other players +1 Points. ✌️ Double-Double: attacks twice. 🐍 Mamba: also hits the players next to the target. 🔒 Lock Down: the locked player can't attack on its next turn.</li>
      <li><b>Clutch</b> happens when you play the card.</li>
      <li>Your coach power costs 2 energy, once per turn. Pat Riley's Big Trade costs 5 energy and picks 1 of 5 random Legends, only once per game.</li>
      <li>❄️ <b>Freeze</b> (Bill Russell, Scottie Pippen): the opponent skips their whole next turn.</li>
      <li>🔒 A locked player shows a big lock and can't attack until the lock wears off at the end of its turn.</li>
      <li><b>1 Player:</b> draft 20 cards and try to win 12 games before you lose 3, or play a quick game.</li>
      <li><b>2 Players:</b> pass the phone after each turn. The next player taps Ready to see their cards. With <b>Preset teams</b>, each team gets 2 random Legends, shown at your first turn. With <b>Each player drafts</b>, both players draft their own 20 cards first.</li>
      <li><b>Legends Clash:</b> both decks are 20 random Legends. Every card costs 3 less and you start with more energy.</li>
      <li><b>Card Stat Duel:</b> each player gets 7 cards. The round leader secretly picks a card and a stat (OVR, Points or Stamina). The other player, told the stat, picks a card. Higher stat wins the round. A tie carries the point over to the next round. First to 4 wins.</li>
      <li><b>5 vs 5 Showdown:</b> take turns picking 1 of 3 players at PG, SG, SF, PF and C. Then the computer plays the game and shows the final score.</li></ul>`;
  const verLine = () => `<button class="verbadge" id="ver"><b>v${VER.v}</b><span>${VER.date} · What's new ›</span></button>`;
  function bindVer() {
    const b = document.getElementById('ver');
    if (b) b.onclick = () => {
      const o = overlay(`<h2>Hoops Arena ${VER.v}</h2><div class="muted">Updated ${VER.date}</div><h3>What's new</h3>
        <ul>${VER.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><button id="ok">OK</button>`);
      o.querySelector('#ok').onclick = () => o.remove();
    };
  }

  function home() {
    setTheme(false);
    match = null; mode = 'run'; pvp = null; passing = false;
    app.innerHTML = `<button class="secondary homehelp" id="help" aria-label="How to play">?</button><div class="center homepage">
      <img src="logos/NBA.png" alt="" style="height:90px" onerror="this.outerHTML='<div class=ball>🏀</div>'"><h1>HOOPS ARENA</h1>
      ${verLine()}
      <button id="one" class="bigmode">🏀 1 Player<span>vs the computer</span></button>
      <button id="two" class="bigmode pvpbtn">👥 2 Players<span>one phone</span></button>
      <button id="help2" class="secondary small">❓ How to play</button></div>`;
    document.getElementById('one').onclick = onePlayerMenu;
    document.getElementById('two').onclick = twoPlayerMenu;
    document.getElementById('help').onclick = help;
    document.getElementById('help2').onclick = help;
    bindVer();
  }
  function help() {
    const o = overlay(`<h2>How to play</h2>${HELP_HTML}<button id="ok">Got it</button>`);
    o.querySelector('#ok').onclick = () => o.remove();
  }

  // 1 Player sub-page: run (draft) and quick game.
  function onePlayerMenu() {
    setTheme(false);
    match = null; mode = 'run'; pvp = null; passing = false;
    const cont = run && run.phase !== 'done';
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>1 Player</h2><span></span></div>
      <div class="center">
      <div class="modehead">Arena run</div>
      <div class="muted">Draft a team. Win 12 before you lose 3.</div>
      ${cont ? `<button id="cont">Continue run (${run.wins}-${run.losses})</button>` : ''}
      <button id="new" class="${cont ? 'secondary' : ''}">New run</button>
      <div class="modehead">Quick game</div>
      <div class="muted">One game with a ready-made deck.</div>
      <button id="prac" class="secondary">Quick game</button>
      <div class="muted">Best run: ${best()} wins</div></div>`;
    document.getElementById('back').onclick = home;
    if (cont) document.getElementById('cont').onclick = () => (run.phase === 'draft' ? draft() : hub());
    document.getElementById('new').onclick = () => (cont ? confirmBox('Start over? Your current run will end.', () => pickCoach(startRun)) : pickCoach(startRun));
    document.getElementById('prac').onclick = () => pickCoach((coach) => { mode = 'practice'; startMatch(coach, autoDeck(coach), 0.5); }, 'Quick game: pick your coach');
  }

  // 2 Players sub-page: preset teams or each player drafts.
  function twoPlayerMenu() {
    setTheme(false);
    match = null; mode = 'run'; pvp = null; passing = false;
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>2 Players</h2><span></span></div>
      <div class="center">
      <div class="muted">Two players, one phone. Pass it after each turn.</div>
      <button id="preset" class="bigmode pvpbtn twoline">Preset teams<span>Ready-made decks,<br>plus 2 random Legends each.</span></button>
      <button id="drafted" class="bigmode pvpbtn twoline">Each player drafts<span>Both players first draft<br>their own 20 cards.</span></button>
      <button id="legclash" class="bigmode pvpbtn twoline">Legends Clash<span>Decks made only of Legends.<br>Every card costs 3 less.</span></button>
      <button id="duel" class="bigmode pvpbtn twoline">Card Stat Duel<span>Secretly pick a card and a stat.<br>Higher stat wins. First to 4.</span></button>
      <button id="five" class="bigmode pvpbtn twoline">5 vs 5 Showdown<span>Pick 1 of 3 at PG, SG, SF, PF, C.<br>The computer plays it out.</span></button></div>`;
    document.getElementById('back').onclick = home;
    document.getElementById('five').onclick = startFive;
    document.getElementById('duel').onclick = startDuel;
    document.getElementById('legclash').onclick = () => startPvp('legends');
    document.getElementById('preset').onclick = () => startPvp('preset');
    document.getElementById('drafted').onclick = () => startPvp('draft');
  }

  // ---------- 2 players: 5 vs 5 Showdown ----------
  // Players take turns picking 1 of 3 at each position, PG first. Then the computer plays the game.
  const POS_NAME = { PG: 'Point Guard', SG: 'Shooting Guard', SF: 'Small Forward', PF: 'Power Forward', C: 'Center' };
  let five = null;
  function startFive() {
    setTheme(false);
    match = null; mode = 'run'; pvp = null;
    five = { teams: [[], []], step: 0, offer: null };
    fivePick();
  }
  function fiveRosterHTML() {
    return `<div class="fiveroster">${[0, 1].map((s) => `<div class="fivecol" style="--pc:${PCOL[s]}"><b>Player ${s + 1}${five.teams[s].length ? ` <small>· team OVR ${Math.round(five.teams[s].reduce((a, id) => a + E.simOvr(E.byId(id)), 0) / five.teams[s].length)}</small>` : ''}</b>${E.POS_LIST.map((pos, i) => {
      const id = five.teams[s][i], p = id && E.byId(id);
      return `<div class="fiverow ${p ? '' : 'empty'}"><span class="pos">${pos}</span><span class="nm">${p ? esc(p.n) : '—'}</span><span class="ov">${p ? E.simOvr(p) : ''}</span></div>`;
    }).join('')}</div>`).join('')}</div>`;
  }
  function fivePick() {
    const s = five.step % 2, pos = E.POS_LIST[Math.floor(five.step / 2)];
    if (!five.offer) five.offer = E.fiveOffer(pos, five.teams.flat());
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2><span style="color:${PCOL[s]}">P${s + 1}</span> · Pick your ${pos}</h2><span class="muted">${five.step + 1}/10</span></div>
      <div class="muted" style="text-align:center">${POS_NAME[pos]}: tap one. Players are compared by their NBA 2K27 overall rating (OVR).</div>
      <div class="offer">${five.offer.map((id) => { const p = E.byId(id); return `<div class="fivepick" data-id="${id}">${cardHTML(p, 'big')}<div class="fivebadge"><b>${E.simOvr(p)}</b><span>OVR · ${pos}</span></div></div>`; }).join('')}</div>
      ${fiveRosterHTML()}`;
    document.getElementById('back').onclick = () => confirmBox('Quit this 5 vs 5 game?', twoPlayerMenu);
    app.querySelectorAll('.fivepick').forEach((el) => (el.onclick = () => {
      five.teams[s].push(+el.dataset.id);
      five.step++; five.offer = null;
      if (five.step >= 10) fiveGame(); else fivePick();
    }));
  }
  async function fiveGame() {
    const r = E.sim5(five.teams);
    const token = (five.token = {});
    let fast = false;
    const qLabel = (q) => (q <= 4 ? 'Q' + q : q === 5 ? 'OT' : 'OT' + (q - 4));
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>5 vs 5 Showdown</h2><span></span></div>
      <div class="fiveboard">${[0, 1].map((s) => `<div class="fiveteam" style="--pc:${PCOL[s]}"><div class="tn">Player ${s + 1}</div><div class="sc" id="sc${s}">0</div></div>`).join('<div class="fivevs">VS</div>')}</div>
      <div class="fiveclock" id="clock">Tip-off!</div>
      <table class="fiveq" id="qt"></table>
      <div class="fivefeed" id="feed"></div>
      <div class="center" style="flex:none" id="end"><button id="skip" class="secondary">Skip to final</button></div>`;
    document.getElementById('back').onclick = () => { five.token = null; twoPlayerMenu(); };
    document.getElementById('skip').onclick = () => (fast = true);
    const sc = [0, 0], shown = [];
    const live = () => token === five.token && document.getElementById('feed');
    const drawQ = () => {
      document.getElementById('qt').innerHTML = `<tr><th></th>${shown.map((_, k) => `<th>${qLabel(k + 1)}</th>`).join('')}</tr>` +
        [0, 1].map((s) => `<tr style="color:${PCOL[s]}"><td>P${s + 1}</td>${shown.map((q) => `<td>${q[s]}</td>`).join('')}</tr>`).join('');
    };
    for (let k = 0; k < r.quarters.length; k++) {
      if (!live()) return;
      const q = k + 1, qs = r.quarters[k];
      document.getElementById('clock').textContent = q <= 4 ? `${['1st', '2nd', '3rd', '4th'][k]} quarter` : 'Overtime!';
      const plays = r.plays.filter((p) => p.q === q && !p.last).slice(0, 4);
      const steps = 12, start = sc.slice();
      for (let t = 1; t <= steps; t++) {
        if (!live()) return;
        if (!fast) await sleep(130);
        for (const s of [0, 1]) { sc[s] = start[s] + Math.round(qs[s] * t / steps); document.getElementById('sc' + s).textContent = sc[s]; }
        const pi = Math.floor((t - 1) / (steps / Math.max(1, plays.length)));
        if (plays[pi] && !plays[pi].done) {
          plays[pi].done = true;
          const f = document.getElementById('feed');
          f.insertAdjacentHTML('afterbegin', `<div style="color:${PCOL[plays[pi].s]}">${qLabel(q)} · ${esc(plays[pi].t)}</div>`);
        }
      }
      shown.push(qs); drawQ();
      if (!fast) await sleep(450);
    }
    if (!live()) return;
    const last = r.plays.find((p) => p.last);
    document.getElementById('feed').insertAdjacentHTML('afterbegin', `<div class="buzz" style="color:${PCOL[last.s]}">🚨 ${esc(last.t)}</div>`);
    document.getElementById('clock').textContent = 'Final';
    const w = r.win, mvp = E.byId(five.teams[r.mvp.s][r.mvp.i]);
    document.querySelectorAll('.fiveteam')[w].classList.add('won');
    const boxHTML = [0, 1].map((s) => `<div class="fivecol" style="--pc:${PCOL[s]}"><b>Player ${s + 1}</b>${five.teams[s].map((id, i) =>
      `<div class="fiverow"><span class="pos">${E.POS_LIST[i]}</span><span class="nm">${esc(E.byId(id).n)}</span><span class="ov">${r.box[s][i]} pts</span></div>`).join('')}</div>`).join('');
    document.getElementById('end').innerHTML = `<div class="fivewin" style="color:${PCOL[w]}">🏆 Player ${w + 1} wins ${r.score[w]}-${r.score[1 - w]}!</div>
      <div class="muted">MVP: <b>${esc(mvp.n)}</b> with ${r.box[r.mvp.s][r.mvp.i]} points</div>
      <div class="fiveroster">${boxHTML}</div>
      <div class="row"><button id="again">Run it back</button><button id="redraft" class="secondary">New draft</button></div>
      <button id="home2" class="secondary small">Home</button>`;
    document.getElementById('again').onclick = fiveGame;
    document.getElementById('redraft').onclick = startFive;
    document.getElementById('home2').onclick = home;
  }

  // ---------- 2 players: Card Stat Duel ----------
  // Each player gets 7 cards. Each round the leader secretly picks a card and a stat (OVR, Points or Stamina),
  // then the other player, told the stat, picks a card. Higher stat wins the round. First to 4 wins.
  const DUEL_STATS = [['ovr', 'OVR'], ['p', 'Points'], ['s', 'Stamina']];
  const duelVal = (c, k) => (k === 'ovr' ? E.simOvr(c) : c[k]);
  let duel = null;
  function startDuel() {
    setTheme(false);
    match = null; mode = 'run'; pvp = null;
    const legends = E.shuffle(E.PLAYERS.filter((p) => p.g === 'Legends').map((p) => p.id));
    const rest = E.shuffle(E.PLAYERS.filter((p) => p.g !== 'Legends').map((p) => p.id));
    // Each hand: 1 Legend + 6 current players, all different.
    const hands = [0, 1].map((s) => [legends[s], ...rest.slice(s * 6, s * 6 + 6)]);
    duel = { hands, score: [0, 0], round: 1, lead: Math.random() < 0.5 ? 0 : 1, pick: [null, null], stat: null, history: [], pot: 0 };
    duelPass(duel.lead);
  }
  const duelQuit = () => confirmBox('Quit this Stat Duel?', twoPlayerMenu);
  function duelScore() {
    return `<div class="duelscore">${[0, 1].map((s) => `<span style="color:${PCOL[s]}">P${s + 1} <b>${duel.score[s]}</b></span>`).join('<i>·</i>')}<span class="muted">first to 4${duel.pot ? ` · ${duel.pot + 1} points up for grabs` : ''}</span></div>`;
  }
  function duelPass(i) {
    const leading = i === duel.lead;
    app.innerHTML = `<div class="center pass" style="--pc:${PCOL[i]}"><div class="ball">📱</div>
      <h1 style="color:${PCOL[i]}">Player ${i + 1}</h1>
      <div>Round ${duel.round}. Pass the phone to Player ${i + 1}.</div>
      <div class="muted">${leading ? 'You lead: pick a card and a stat.' : `Player ${duel.lead + 1} picked <b>${DUEL_STATS.find((d) => d[0] === duel.stat)[1]}</b>. Pick your card to beat it.`}</div>
      ${duelScore()}
      <button id="ready">Ready</button><button id="quit" class="secondary small">Quit game</button></div>`;
    document.getElementById('ready').onclick = () => duelPick(i);
    document.getElementById('quit').onclick = duelQuit;
  }
  function duelPick(i) {
    const leading = i === duel.lead;
    let sel = null, stat = leading ? null : duel.stat;
    const draw = () => {
      const hand = duel.hands[i].map((id) => E.byId(id));
      app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2><span style="color:${PCOL[i]}">P${i + 1}</span> · Round ${duel.round}</h2><span></span></div>
        ${duelScore()}
        <div class="muted" style="text-align:center">${leading ? '1. Tap a card. 2. Pick the stat to battle with.' : `Stat: <b style="color:#fde047">${DUEL_STATS.find((d) => d[0] === stat)[1]}</b>. Tap the card to play.`}</div>
        <div class="duelhand">${hand.map((c) => `<div class="duelcard ${sel === c.id ? 'sel' : ''}" data-id="${c.id}">${cardHTML(c, 'big')}<div class="duelstats">${DUEL_STATS.map(([k, l]) => `<span class="${stat === k ? 'on' : ''}">${l} <b>${duelVal(c, k)}</b></span>`).join('')}</div></div>`).join('')}</div>
        ${leading ? `<div class="row duelbtns">${DUEL_STATS.map(([k, l]) => `<button class="${stat === k ? '' : 'secondary'}" data-stat="${k}" ${sel ? '' : 'disabled'}>${l}${sel ? ' ' + duelVal(E.byId(sel), k) : ''}</button>`).join('')}</div>` : ''}
        <div class="center" style="flex:none"><button id="lock" ${sel && stat ? '' : 'disabled'}>Lock in</button></div>`;
      document.getElementById('back').onclick = duelQuit;
      app.querySelectorAll('.duelcard').forEach((el) => (el.onclick = () => { sel = +el.dataset.id; draw(); }));
      app.querySelectorAll('[data-stat]').forEach((el) => (el.onclick = () => { stat = el.dataset.stat; draw(); }));
      document.getElementById('lock').onclick = () => {
        if (!sel || !stat) return;
        duel.pick[i] = sel;
        duel.hands[i] = duel.hands[i].filter((id) => id !== sel);
        if (leading) { duel.stat = stat; duelPass(1 - i); } else duelReveal();
      };
    };
    draw();
  }
  function duelReveal() {
    const k = duel.stat, label = DUEL_STATS.find((d) => d[0] === k)[1];
    const cards = duel.pick.map((id) => E.byId(id));
    const v = cards.map((c) => duelVal(c, k));
    const w = v[0] === v[1] ? -1 : v[0] > v[1] ? 0 : 1;
    const won = 1 + duel.pot;
    if (w >= 0) { duel.score[w] += won; duel.pot = 0; } else duel.pot++;
    duel.history.push({ k, cards: duel.pick.slice(), w });
    const over = duel.score[0] >= 4 || duel.score[1] >= 4 || !duel.hands[0].length;
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>Round ${duel.round} · ${label}</h2><span></span></div>
      <div class="duelreveal">${[0, 1].map((s) => `<div class="duelside ${w === s ? 'won' : w >= 0 ? 'lost' : ''}" style="--pc:${PCOL[s]}"><b>Player ${s + 1}</b>${cardHTML(cards[s], 'big')}<div class="duelbig">${v[s]}</div></div>`).join('<div class="fivevs">VS</div>')}</div>
      <div class="fivewin" style="color:${w >= 0 ? PCOL[w] : '#e2e8f0'};font-size:20px">${w >= 0 ? `Player ${w + 1} wins the round!${won > 1 ? ` +${won} points` : ''}` : 'Tie! The point carries over to the next round.'}</div>
      ${duelScore()}
      <div class="center" style="flex:none"><button id="next">${over ? 'See result' : 'Next round'}</button></div>`;
    document.getElementById('back').onclick = duelQuit;
    document.getElementById('next').onclick = () => {
      if (over) return duelEnd();
      duel.round++; duel.lead = 1 - duel.lead; duel.pick = [null, null]; duel.stat = null;
      duelPass(duel.lead);
    };
  }
  function duelEnd() {
    const [a, b] = duel.score, w = a === b ? -1 : a > b ? 0 : 1;
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>Card Stat Duel</h2><span></span></div>
      <div class="center"><div class="fivewin" style="color:${w >= 0 ? PCOL[w] : '#e2e8f0'}">${w >= 0 ? `🏆 Player ${w + 1} wins ${duel.score[w]}-${duel.score[1 - w]}!` : `It's a tie, ${a}-${b}!`}</div>
      <div class="duelhist">${duel.history.map((h, r) => `<div><span class="muted">R${r + 1} ${DUEL_STATS.find((d) => d[0] === h.k)[1]}</span> <span style="color:${PCOL[0]}">${esc(E.byId(h.cards[0]).n)}</span> vs <span style="color:${PCOL[1]}">${esc(E.byId(h.cards[1]).n)}</span> ${h.w >= 0 ? `<b style="color:${PCOL[h.w]}">P${h.w + 1}</b>` : '<b>tie</b>'}</div>`).join('')}</div>
      <div class="row"><button id="again">Play again</button><button id="home2" class="secondary">Home</button></div></div>`;
    document.getElementById('back').onclick = twoPlayerMenu;
    document.getElementById('again').onclick = startDuel;
    document.getElementById('home2').onclick = home;
  }

  // ---------- Coach pick ----------
  function pickCoach(done, title = 'Pick your coach', color, back = onePlayerMenu) {
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2 ${color ? `style="color:${color}"` : ''}>${title}</h2><span></span></div>
      <div class="center" style="justify-content:flex-start">${E.COACHES.map((c) => `
        <button class="coach" data-id="${c.id}" style="--c:${c.color}">${coachFace(c, 'cface')}<div><b>${c.name}</b><p class="muted" style="margin-top:2px">${c.bio}</p>
        <p>Drafts <b style="font-size:14px">${c.group === 'All' ? 'every group' : c.group}</b> + Legends</p>
        <p>Power (${E.powerCost(c)}): <b style="font-size:14px">${c.power}</b>. ${c.powerText}</p></div></button>`).join('')}</div>`;
    document.getElementById('back').onclick = back;
    app.querySelectorAll('.coach').forEach((b) => (b.onclick = () => done(coachById(b.dataset.id))));
  }
  // 2 Players: tap a coach to select it, see it below the list, then Confirm.
  function pickCoachConfirm(done, title, color, back) {
    let chosen = null;
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2 style="color:${color}">${title}</h2><span></span></div>
      <div class="center" style="justify-content:flex-start">${E.COACHES.map((c) => `
        <button class="coach" data-id="${c.id}" style="--c:${c.color}">${coachFace(c, 'cface')}<div><b>${c.name}</b>
        <p class="oneline">Drafts <b>${c.group === 'All' ? 'every group' : c.group}</b> + Legends</p>
        <p class="oneline">Power: <b>${c.power}</b> (${E.powerCost(c)}) · ${c.powerShort}</p></div></button>`).join('')}
        <div class="chosen-coach" id="chosen"><div class="muted">Tap a coach to select it.</div></div>
        <button id="confirm" disabled>Confirm</button></div>`;
    document.getElementById('back').onclick = back;
    const btn = document.getElementById('confirm');
    app.querySelectorAll('.coach').forEach((b) => (b.onclick = () => {
      chosen = coachById(b.dataset.id);
      app.querySelectorAll('.coach').forEach((x) => x.classList.toggle('picked', x === b));
      document.getElementById('chosen').innerHTML = `<div class="muted">Selected coach</div>
        <div class="chosen-row" style="--c:${chosen.color}">${coachFace(chosen, 'cface')}<div><b>${chosen.name}</b><br><span class="muted">${chosen.group === 'All' ? 'Every group' : chosen.group} · ${chosen.power}</span></div></div>`;
      btn.disabled = false;
      btn.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }));
    btn.onclick = () => chosen && done(chosen);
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
  // One draft pick: 3 cards on offer, tap one. Used by 1 Player runs and 2 Player drafts.
  function draftScreen(coach, deck, offer, prefix, onPick, onBack) {
    app.innerHTML = `<div class="top"><button class="secondary" id="back">⌂</button><h2>${prefix || ''}Pick ${deck.length + 1} of 20</h2><span class="muted">${coach.name}</span></div>
      ${E.byId(offer[0]).r === 'Legendary' ? `<div class="legendround">👑 LEGENDARY ROUND 👑<br><span>${deck.length ? 'Bonus! Pick one more Legend.' : 'Pick your star.'}</span></div>` : ''}
      <div class="offer">${offer.map((id) => cardHTML(E.byId(id), 'big', `data-id="${id}"`)).join('')}</div>
      ${curveHTML(deck)}<div class="decklist">${deckListHTML(deck) || '<div class="muted">Tap a player to add them to your deck.</div>'}</div>`;
    document.getElementById('back').onclick = onBack;
    app.querySelectorAll('.offer .card').forEach((el) => (el.onclick = () => onPick(+el.dataset.id)));
  }
  function draft() {
    const coach = coachById(run.coach);
    draftScreen(coach, run.deck, run.offer, '', (id) => {
      run.deck.push(id);
      if (run.deck.length >= E.RULES.deck) { run.phase = 'hub'; run.offer = null; save(); hub(); }
      else { run.offer = E.draftOffer(coach, run.deck); save(); draft(); }
    }, onePlayerMenu);
  }

  // ---------- Run hub ----------
  function hub() {
    setTheme(false);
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
    document.getElementById('back').onclick = onePlayerMenu;
    if (over) document.getElementById('again').onclick = () => { run = null; save(); pickCoach(startRun); };
    else {
      document.getElementById('play').onclick = () => startMatch(coach, run.deck, Math.min(1, 0.35 + run.wins * 0.06));
      document.getElementById('retire').onclick = () => confirmBox('End this run now?', () => { run.phase = 'done'; save(); hub(); });
    }
  }

  // ---------- 2 players ----------
  const PCOL = ['#38bdf8', '#f472b6'];
  function startPvp(kind) {
    const quit = () => confirmBox('Quit this 2-player game?', twoPlayerMenu);
    pickCoachConfirm((c1) => {
      pickCoachConfirm((c2) => {
        mode = 'pvp';
        pvp = { kind, coaches: [c1, c2] };
        busy = false;
        if (kind === 'draft') { pvp.decks = [[], []]; pvp.offer = null; draftPass(0); }
        else newPvpMatch();
      }, 'Player 2: pick a coach', PCOL[1], quit);
    }, 'Player 1: pick a coach', PCOL[0], twoPlayerMenu);
  }
  // Each player drafts in private: hand the phone over first.
  function draftPass(i) {
    app.innerHTML = `<div class="center pass" style="--pc:${PCOL[i]}"><div class="ball">📱</div>
      <h1 style="color:${PCOL[i]}">Player ${i + 1}</h1><div>Time to draft your team! Pass the phone to Player ${i + 1}.</div>
      <div class="muted">${pvp.coaches[i].name} · pick 20 cards</div>
      <button id="ready">Ready</button><button id="quit" class="secondary small">Quit game</button></div>`;
    document.getElementById('ready').onclick = () => { pvp.offer = E.draftOffer(pvp.coaches[i], pvp.decks[i]); pvpDraft(i); };
    document.getElementById('quit').onclick = () => confirmBox('Quit this 2-player game?', twoPlayerMenu);
  }
  function pvpDraft(i) {
    draftScreen(pvp.coaches[i], pvp.decks[i], pvp.offer, `<span style="color:${PCOL[i]}">P${i + 1}</span> · `, (id) => {
      pvp.decks[i].push(id);
      if (pvp.decks[i].length < E.RULES.deck) { pvp.offer = E.draftOffer(pvp.coaches[i], pvp.decks[i]); pvpDraft(i); }
      else if (i === 0) draftPass(1);
      else newPvpMatch();
    }, () => confirmBox('Quit this 2-player game?', twoPlayerMenu));
  }

  // Each team gets 2 Legendary cards, shuffled from all Legends, all 4 different.
  // Preset teams: new random Legends every game. Drafted teams: the decks the players drafted.
  function newPvpMatch() {
    const [c1, c2] = pvp.coaches;
    if (pvp.kind === 'legends') {
      pvp.legends = null;
      match = E.newMatch(c1, E.legendsDeck(), c2, E.legendsDeck(), ['Player 1', 'Player 2'], { legends: true });
    } else if (pvp.kind === 'draft') {
      pvp.legends = null;
      match = E.newMatch(c1, pvp.decks[0], c2, pvp.decks[1], ['Player 1', 'Player 2']);
    } else {
      pvp.legends = E.dealLegends(2);
      pvp.shown = [false, false];
      match = E.newMatch(c1, E.deckWithLegends(c1, pvp.legends[0]), c2, E.deckWithLegends(c2, pvp.legends[1]), ['Player 1', 'Player 2']);
    }
    startTheme();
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
    document.getElementById('quit').onclick = () => confirmBox('Quit this 2-player game?', twoPlayerMenu);
  }

  // ---------- Match ----------
  function startMatch(coach, deck, skill) {
    const ai = E.aiDraft(skill);
    match = E.newMatch(coach, deck, ai.coach, ai.deck);
    startTheme();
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
      <div class="tags">${tags}</div>${u.locked ? '<div class="lockbadge" title="Locked: can\'t attack this turn">🔒<span>LOCKED</span></div>' : ''}${art(u)}<div class="name">${esc(last)}</div>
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
      <div class="hype">❤ ${s.hype}</div>${s.frozen ? '<div class="frozenbadge">❄️ FROZEN</div>' : ''}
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
        ${ui.mode ? `<button class="secondary" id="cancel">Cancel</button>` : `<button class="secondary narrow" id="quit">⌂</button>`}
        <div class="helpwrap" id="helpwrap"><button class="secondary narrow helpq" id="helpq">?</button>${abilityNotes()}</div>
        <button class="power" id="power" style="--c:${S.coach.color}" ${myTurn && E.canPower(m, me) && !ui.mode ? '' : 'disabled'}>${S.coach.power} (${E.powerCost(S.coach)})${S.coach.uses ? ` · ${S.powerLeft} left` : ''}</button>
        <button id="end" ${myTurn && !ui.mode ? '' : 'disabled'}>End turn</button></div>
      <div class="muted" style="text-align:center;font-size:12px">${pText}</div></div>`;
    bindMatch();
    fitCourt();
    flushEvents();
    if (m.winner !== null) setTimeout(matchOver, 900);
  }

  function flushEvents() {
    const evs = match.events.splice(0);
    for (const e of evs) {
      if (e.type === 'play') { legendEntrance(e.uid); continue; }
      if (e.type === 'trade') { S_fx('trade'); continue; }
      if (e.type === 'freeze') { S_fx('lock'); bigBanner('❄️ FROZEN!', `${match.sides[e.side].name} will skip the next turn`, 'ice'); continue; }
      if (e.type === 'frozen') { bigBanner('❄️ TURN SKIPPED', `${match.sides[e.side].name} ${match.sides[e.side].name === 'You' ? 'are' : 'is'} frozen`, 'ice'); continue; }
      if (e.type === 'attack') { animateAttack(e); continue; }
      if (e.type === 'heal') {
        S_fx('heal');
        const bar = e.target === 'unit' ? app.querySelector(`[data-unit="${e.uid}"]`) : app.querySelector(`.coachbar[data-coach="${e.side}"]`);
        if (bar) { const f = document.createElement('div'); f.className = 'float heal'; f.textContent = '+' + e.n + (e.pts ? ' PTS' : ''); bar.appendChild(f); }
        continue;
      }
      if (e.type !== 'hit' && e.type !== 'block') continue;
      const el = e.target === 'coach' ? app.querySelector(`.coachbar[data-coach="${e.side}"]`) : app.querySelector(`[data-unit="${e.uid}"]`);
      S_fx(e.n === 'LOCK' ? 'lock' : 'hit');
      if (!el) continue;
      if (e.type === 'block') blockBurst(el);
      el.classList.add('shake');
      const f = document.createElement('div');
      f.className = 'float' + (e.n === 'MINE' ? ' mine' : ''); f.textContent = e.type === 'block' ? 'BLOCK' : e.n === 'OUT' ? 'OUT!' : e.n === 'LOCK' ? '🔒' : e.n === 'MINE' ? 'MINE!' : e.n === 'FREE' ? '🔓' : '-' + e.n;
      el.appendChild(f);
    }
  }

  function abilityNotes() {
    const row = (icon, name, txt) => `<div class="an-row"><span class="an-i">${icon}</span><div><b>${name}</b> ${txt}</div></div>`;
    return `<div class="abilitynotes" onclick="event.stopPropagation()"><div class="an-head">Ability notes</div>
      ${row('⚡', 'Fast Break', 'attacks the turn it comes in.')}
      ${row('🛡️', 'Defender', 'must be attacked first.')}
      ${row('✋', 'Block', 'ignores the first hit it takes.')}
      ${row('🔁', 'Rebound', 'draw a card when it fouls out.')}
      ${row('⭐', 'Leader', 'your other players get +1 Points.')}
      ${row('✌️', 'Double-Double', 'attacks twice each turn.')}
      ${row('🐍', 'Mamba', 'also hits the players next to the target.')}
      ${row('🔒', 'Lock Down', "the locked player can't attack on its next turn.")}
      ${row('🔓', 'Unlock', 'some players free your locked players so they can attack right away.')}
      ${row('💪', 'Boosts', 'some players give a teammate +4 Stamina or +3 Points.')}
      ${row('❄️', 'Freeze', 'Bill Russell and Scottie Pippen make the opponent skip their whole next turn.')}
      ${row('🎯', 'Clutch', 'happens once, when you play the card (damage, draw, heal, buffs and more).')}
      ${row('👑', 'Legends', 'MJ clears both courts · Rodman steals a player · Wade takes a player’s Stamina · Hakeem Big Dream 5 + 5 · Duncan +10 Hype past full · Garnett locks all enemies · Nash: team +2 Points and attack now · Iverson attacks twice.')}
      ${row('🧑‍💼', 'Coach power', "2 energy, once per turn. Auerbach draws a card, Spoelstra gives +2 Points. Riley's Big Trade: 5 energy, pick 1 of 5 Legends, once per game.")}
      <div class="an-foot">Orange = Points (damage) · Red = Stamina (health)</div></div>`;
  }
  document.addEventListener('click', () => { const h = document.getElementById('helpwrap'); if (h) h.classList.remove('open'); });

  // Riley's Big Trade: pick 1 of 5 random Legends (once per game).
  function tradePicker(me) {
    const m = match;
    const offer = E.tradeOffer(m, me).map((id) => E.byId(id));
    const o = overlay(`<h2>Big Trade</h2><div class="muted">Pick 1 of these 5 Legends for your hand. You can only trade once per game.</div>
      <div class="pickgrid five">${offer.map((p) => cardHTML(p, 'pick', `data-pid="${p.id}"`)).join('')}</div>
      <button class="secondary" id="tx">Not now</button>`);
    o.classList.add('tradeov');
    o.querySelectorAll('[data-pid]').forEach((el) => (el.onclick = () => {
      o.remove();
      if (E.usePower(m, me, { card: +el.dataset.pid })) { S_fx('trade'); toast(`${E.byId(+el.dataset.pid).n} joins your hand!`); }
      ui = { mode: null }; renderMatch();
    }));
    o.querySelector('#tx').onclick = () => o.remove();
  }

  // ---------- Attack, block and banner animations ----------
  const scaleNow = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
  function animateAttack(e) {
    const a = app.querySelector(`[data-unit="${e.uid}"]`);
    const t = e.target && (e.target.coach !== undefined ? app.querySelector(`.coachbar[data-coach="${e.target.coach}"] .face`) : app.querySelector(`[data-unit="${e.target.unit}"]`));
    if (t) {
      const boom = document.createElement('div'); boom.className = 'impact'; boom.textContent = '💥';
      t.appendChild(boom); setTimeout(() => boom.remove(), 700);
    }
    if (!a || !t || !a.animate) return;
    const ra = a.getBoundingClientRect(), rt = t.getBoundingClientRect(), sc = scaleNow();
    const dx = ((rt.left + rt.width / 2) - (ra.left + ra.width / 2)) / sc * 0.75, dy = ((rt.top + rt.height / 2) - (ra.top + ra.height / 2)) / sc * 0.75;
    a.style.zIndex = 8;
    a.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.15}px, ${dy * 0.15}px) scale(1.12) rotate(-4deg)`, offset: 0.25 },
      { transform: `translate(${dx}px, ${dy}px) scale(1.05)`, offset: 0.55 }, { transform: 'none' }], { duration: 520, easing: 'ease-in-out' })
      .onfinish = () => { a.style.zIndex = ''; };
  }
  function blockBurst(el) {
    const b = document.createElement('div'); b.className = 'blockfx'; b.innerHTML = '<i></i><span>✋</span>';
    el.appendChild(b); setTimeout(() => b.remove(), 900);
  }
  function bigBanner(title, sub, cls) {
    document.querySelectorAll('.banner').forEach((x) => x.remove());
    const d = document.createElement('div'); d.className = 'banner ' + (cls || '');
    d.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`;
    document.body.appendChild(d); setTimeout(() => d.remove(), 1900);
  }

  // ---------- Home court: the arena of Player 1's coach ----------
  // A top-down court in real proportions (50 x 94 ft, 1 unit = 1 inch / 1.2), in the team's colors with its logo at center court.
  function courtSVG(coach) {
    const [code, c1, c2] = team(coach.team);
    const light = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };
    const paint = light(c1) ? c2 : c1, trim = light(c1) ? c1 : c2;
    const end = (flip) => {
      const y = (v) => (flip ? 940 - v : v), sg = flip ? -1 : 1;
      const arc = `M30 ${y(0)} L30 ${y(140)} A237.5 237.5 0 0 ${flip ? 1 : 0} 470 ${y(140)} L470 ${y(0)}`;
      return `<rect x="170" y="${flip ? 750 : 0}" width="160" height="190" fill="${paint}" opacity=".85"/>
        <path d="${arc}" fill="none" stroke="#fff" stroke-width="4" opacity=".85"/>
        <circle cx="250" cy="${y(190)}" r="60" fill="none" stroke="#fff" stroke-width="4" opacity=".85"/>
        <path d="M210 ${y(52.5)} A40 40 0 0 ${flip ? 1 : 0} 290 ${y(52.5)}" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>
        <line x1="220" x2="280" y1="${y(40)}" y2="${y(40)}" stroke="#fff" stroke-width="6"/>
        <circle cx="250" cy="${y(52.5)}" r="9" fill="none" stroke="#f97316" stroke-width="4"/>
        <text x="250" y="${y(120) + (flip ? 10 : 22)}" fill="#fff" opacity=".35" font-size="34" font-weight="900" text-anchor="middle" letter-spacing="4">${esc(coach.team.toUpperCase())}</text>`;
    };
    return `<svg viewBox="-50 -70 600 1080" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs><pattern id="wood" width="36" height="240" patternUnits="userSpaceOnUse">
        <rect width="36" height="240" fill="#c8894b"/><rect width="17" height="240" fill="#d39758"/><rect x="17" width="1.5" height="240" fill="#a86c35" opacity=".5"/>
        <rect x="35" width="1" height="240" fill="#a86c35" opacity=".6"/><rect y="118" width="17" height="1.5" fill="#a86c35" opacity=".5"/><rect x="18" y="40" width="17" height="1.5" fill="#a86c35" opacity=".5"/></pattern></defs>
      <rect x="-50" y="-70" width="600" height="1080" fill="${c1}"/>
      <rect x="-50" y="-70" width="600" height="1080" fill="#000" opacity=".25"/>
      <rect x="0" y="0" width="500" height="940" fill="url(#wood)"/>
      <rect x="0" y="0" width="500" height="940" fill="none" stroke="${trim}" stroke-width="8"/>
      ${end(false)}${end(true)}
      <line x1="0" x2="500" y1="470" y2="470" stroke="#fff" stroke-width="4" opacity=".85"/>
      <circle cx="250" cy="470" r="60" fill="${paint}" opacity=".85" stroke="#fff" stroke-width="4"/>
      <image href="logos/${code}.png" x="185" y="405" width="130" height="130" opacity=".95"/>
      <text x="250" y="-25" fill="#fff" font-size="28" font-weight="800" text-anchor="middle" letter-spacing="6" opacity=".8">${esc((coach.arena || '').toUpperCase())}</text>
    </svg>`;
  }
  function setTheme(coach) {
    let bg = document.getElementById('courtbg');
    document.body.classList.toggle('themed', !!coach);
    if (!coach) { if (bg) bg.remove(); return null; }
    if (!bg) { bg = document.createElement('div'); bg.id = 'courtbg'; document.body.insertBefore(bg, document.body.firstChild); }
    bg.innerHTML = courtSVG(coach);
    return coach;
  }
  // Keep the arena picture above the buttons at the bottom of the match screen.
  function fitCourt() {
    const bg = document.getElementById('courtbg'), c = app.querySelector('.controls');
    if (!bg || !c) return;
    bg.style.bottom = Math.max(0, window.innerHeight - c.getBoundingClientRect().top + 4) + 'px';
  }
  window.addEventListener('resize', () => setTimeout(fitCourt, 50));
  function startTheme() {
    const c = mode === 'pvp' ? pvp.coaches[0] : match.sides[0].coach;
    setTheme(c);
    match.log.push(`Tonight: ${c.arena}, home of the ${c.team}`);
    toast(`🏟️ ${c.arena} · ${c.team}`);
  }

  // A Legend checking in gets a big splash and slams onto the court.
  function legendEntrance(uid) {
    const found = match.sides.map((s) => s.court.find((u) => u.uid === uid)).find(Boolean);
    if (!found || found.r !== 'Legendary') { S_fx('play'); return; }
    S_fx('legend');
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
      if (mode === 'pvp') return confirmBox('Quit this 2-player game?', twoPlayerMenu);
      if (mode === 'practice') return confirmBox('Leave this game?', onePlayerMenu);
      confirmBox('Leave this game? It counts as a loss.', () => { run.losses++; if (run.losses >= 3) run.phase = 'done'; save(); match = null; hub(); });
    };
    // Ability notes: hover on a computer, tap on iPhone/iPad (tap again or tap anywhere to close).
    q('helpq').onclick = (ev) => { ev.stopPropagation(); q('helpwrap').classList.toggle('open'); };
    if (q('cancel')) q('cancel').onclick = () => { ui = { mode: null }; renderMatch(); };
    q('end').onclick = () => {
      ui = { mode: null }; E.endTurn(m); S_fx('turn');
      if (mode === 'pvp') { if (m.winner === null) passScreen(); else renderMatch(); }
      else { renderMatch(); aiTurn(); }
    };
    q('power').onclick = () => {
      if (m.sides[me].coach.id === 'gm') return tradePicker(me);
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
    while (match === m && m.turn === 1 && m.winner === null && guard++ < 120) {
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
    buzzerBeater(match, w, () => showResult(w));
  }

  // 4th quarter, 0.4 seconds left: the player who knocked out the coach hits the buzzer beater.
  function buzzerBeater(m, w, done) {
    const f = m.finisher || { n: 'Game winner' };
    const winName = m.sides[w].name;
    const team = winName === 'You' ? 'You' : winName;
    const who = f.fatigue ? 'The other coach runs out of gas!' : f.coach ? `${f.n} draws up the winning play!` : `${f.n} for the win…`;
    const photo = f.ph ? `<img src="photos/${f.ph}.png" alt="" onerror="this.remove()">` : '<span>🏀</span>';
    const el = document.createElement('div');
    el.className = 'buzzer';
    el.innerHTML = `<div class="bz-board"><div><small>QTR</small><b>4</b></div><div class="bz-clock"><small>TIME</small><b id="bzc">0:03.0</b></div><div><small>${esc(team === 'You' ? 'YOU' : team.toUpperCase())}</small><b>🏀</b></div></div>
      <div class="bz-court"><div class="bz-hoop"><i class="bz-board2"></i><i class="bz-rim"></i><i class="bz-net"></i></div>
        <div class="bz-player">${photo}</div><div class="bz-ballx"><div class="bz-bally">🏀</div></div></div>
      <div class="bz-who">${esc(who)}</div><div class="bz-big">BUZZER BEATER!</div><div class="bz-tap">Tap to skip</div>`;
    document.body.appendChild(el);
    let finished = false, t0 = performance.now();
    const clock = el.querySelector('#bzc');
    const tick = () => {
      if (finished) return;
      const left = Math.max(0, 3 - (performance.now() - t0) / 700);
      clock.textContent = '0:0' + left.toFixed(1);
      if (left > 0) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    S_fx('swish');
    setTimeout(() => { if (!finished) { el.classList.add('scored'); S_fx('buzzer'); } }, 2100);
    const finish = () => { if (finished) return; finished = true; el.remove(); done(); };
    setTimeout(finish, 4300);
    el.onclick = finish;
  }

  function showResult(w) {
    S_fx(mode === 'pvp' || w === 0 ? 'win' : 'hit');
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
    o.querySelector('#ok').onclick = () => { o.remove(); const md = mode; match = null; md === 'run' ? hub() : md === 'pvp' ? twoPlayerMenu() : onePlayerMenu(); };
    if (o.querySelector('#rematch')) o.querySelector('#rematch').onclick = () => {
      o.remove();
      newPvpMatch();
    };
  }

  // Test hook for automated checks.
  window.HoopsDebug = { get match() { return match; }, get mode() { return mode; }, render: () => renderMatch(), cardHTML: (c) => cardHTML(c) };

  // iPad and other big screens: the game is laid out for a phone (560 px wide), so scale it up to fill the screen.
  function fitScreen() {
    const w = window.innerWidth, h = window.innerHeight;
    const sc = w >= 700 ? Math.max(1, Math.min(w / 560, h / 820, 2)) : 1;
    document.documentElement.style.setProperty('--s', sc);
    app.classList.toggle('scaled', sc > 1);
    app.style.height = sc > 1 ? h / sc + 'px' : '';
  }
  window.addEventListener('resize', fitScreen);
  window.addEventListener('orientationchange', () => setTimeout(fitScreen, 300));
  fitScreen();

  home();
  // Offline support + automatic updates: check for a new version every time the game opens or comes back to the front,
  // and reload once when the new version has taken over.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded || match) return; // never interrupt a game in progress
      reloaded = true; location.reload();
    });
  }
})();
