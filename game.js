(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // HUD & UI Elements
  const hudLevelNum = document.getElementById('hud-level-num');
  const hudLevelName = document.getElementById('hud-level-name');
  const hudBellowsCount = document.getElementById('hud-bellows-count');
  const topInstruction = document.getElementById('top-instruction');
  const hudMoves = document.getElementById('hud-moves');
  const hudTemp = document.getElementById('hud-temp');
  const hudHearthsTemps = document.getElementById('hud-hearths-temps');
  const hudProgressBar = document.getElementById('hud-progress-bar');
  const btnPuff = document.getElementById('btn-puff');
  const btnPuffLabel = document.getElementById('btn-puff-label');
  const btnReset = document.getElementById('btn-reset');
  const btnLevels = document.getElementById('btn-levels');
  const btnSound = document.getElementById('btn-sound');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnHelp = document.getElementById('btn-help');

  const modalWin = document.getElementById('modal-win');
  const winSubtitle = document.getElementById('win-subtitle');
  const btnReplay = document.getElementById('btn-replay');
  const btnNext = document.getElementById('btn-next');

  const modalLevels = document.getElementById('modal-levels');
  const levelsGrid = document.getElementById('levels-grid');
  const btnCloseLevels = document.getElementById('btn-close-levels');

  const modalHelp = document.getElementById('modal-help');
  const btnCloseHelp = document.getElementById('btn-close-help');
  const btnStartPlay = document.getElementById('btn-start-play');

  const mainMenu = document.getElementById('main-menu');
  const menuPlay = document.getElementById('menu-play');
  const menuLevels = document.getElementById('menu-levels');
  const menuHelp = document.getElementById('menu-help');
  const menuSound = document.getElementById('menu-sound');

  // Game State
  let width = 800;
  let height = 500;
  let dpr = 1;
  let currentLevelIdx = 0;
  let completedLevels = new Set(JSON.parse(localStorage.getItem('bonsai_bellows_done') || '[]'));

  let state = 'idle'; // 'idle' | 'blowing' | 'won'
  let time = 0;
  let lastTs = 0;
  let movesLeft = 8;
  let temperature = 18;
  let tempHoldTimer = 0;

  // Active level entities (in pixel coordinates)
  let bonsai = null;
  let seeds = [];
  let basins = [];
  let bellows = [];
  let forges = [];
  let knots = [];
  let rocks = [];
  let chimes = [];
  let gates = [];
  let particles = [];

  // Pointer & Keyboard interaction state
  let activeBellows = null;
  let selectedBellowsIdx = 0;
  let dragOffset = { x: 0, y: 0 };
  let pointerStart = { x: 0, y: 0 };
  let didDrag = false;

  // Resize & HiDPI setup
  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Re-project normalized coordinates if level is loaded
    if (bonsai) {
      projectEntities();
    }
  }

  function minDim() {
    return Math.min(width, height);
  }

  function loadLevel(idx) {
    currentLevelIdx = idx;
    const lvl = LEVELS[idx];
    state = 'idle';
    particles = [];

    hudLevelNum.textContent = lvl.id;
    hudLevelName.textContent = lvl.name;
    hudBellowsCount.textContent = lvl.bellows.length;
    topInstruction.innerHTML = lvl.hint;
    movesLeft = lvl.maxMoves || 8 + idx * 2;
    temperature = 18;
    tempHoldTimer = 0;
    hudMoves.textContent = movesLeft;
    hudTemp.textContent = `${temperature}°C`;
    btnPuff.classList.remove('blowing');
    btnPuffLabel.textContent = 'Puff!';
    modalWin.classList.add('hidden');

    // Store normalized + pixel state
    bonsai = { ...lvl.bonsai };
    seeds = lvl.seeds.map(s => ({
      nx: s.x, ny: s.y,
      x: 0, y: 0, vx: 0, vy: 0,
      r: 10,
      captured: false,
      trail: []
    }));
    basins = lvl.basins.map(b => ({
      nx: b.x, ny: b.y, nr: b.r,
      x: 0, y: 0, r: 0,
      filled: false,
      pulse: 0
    }));
    bellows = lvl.bellows.map(bel => ({
      nx: bel.x, ny: bel.y,
      x: 0, y: 0,
      angle: bel.angle, // degrees
      r: 24,
      puffAnim: 0,
      bladderSquish: 0
    }));
    forges = (lvl.forges || []).map(fg => ({
      nx: fg.x, ny: fg.y,
      x: 0, y: 0,
      r: 22,
      temp: 20,
      heat: 0.2
    }));
    knots = (lvl.knots || []).map(kn => ({
      nx: kn.x, ny: kn.y, nr: kn.r,
      x: 0, y: 0, r: 0
    }));
    rocks = lvl.rocks.map(rk => ({
      nx: rk.x, ny: rk.y, nr: rk.r,
      x: 0, y: 0, r: 0
    }));
    chimes = lvl.chimes.map(ch => ({
      id: ch.id,
      nx: ch.x, ny: ch.y, nr: ch.r,
      x: 0, y: 0, r: 0,
      rung: false,
      swing: 0
    }));
    gates = lvl.gates.map(gt => ({
      id: gt.id,
      chimeId: gt.chimeId,
      nx: gt.x, ny: gt.y, nw: gt.w, nh: gt.h,
      x: 0, y: 0, w: 0, h: 0,
      openProgress: 0 // 0 = closed, 1 = open
    }));

    projectEntities();
  }

  function projectEntities() {
    const m = minDim();
    seeds.forEach(s => {
      if (state === 'idle') {
        s.x = s.nx * width;
        s.y = s.ny * height;
        s.vx = 0;
        s.vy = 0;
        s.captured = false;
        s.trail = [];
      }
      s.r = Math.max(8, m * 0.022);
    });
    basins.forEach(b => {
      b.x = b.nx * width;
      b.y = b.ny * height;
      b.r = b.nr * m;
    });
    bellows.forEach(bel => {
      bel.x = bel.nx * width;
      bel.y = bel.ny * height;
      bel.r = Math.max(22, m * 0.055);
    });
    forges.forEach(fg => {
      fg.x = fg.nx * width;
      fg.y = fg.ny * height;
      fg.r = Math.max(20, m * 0.048);
    });
    knots.forEach(kn => {
      kn.x = kn.nx * width;
      kn.y = kn.ny * height;
      kn.r = kn.nr * m;
    });
    rocks.forEach(rk => {
      rk.x = rk.nx * width;
      rk.y = rk.ny * height;
      rk.r = rk.nr * m;
    });
    chimes.forEach(ch => {
      ch.x = ch.nx * width;
      ch.y = ch.ny * height;
      ch.r = ch.nr * m;
    });
    gates.forEach(gt => {
      gt.x = gt.nx * width;
      gt.y = gt.ny * height;
      gt.w = Math.max(12, gt.nw * width);
      gt.h = gt.nh * height;
    });
  }

  function consumeMove() {
    if (movesLeft <= 0) {
      topInstruction.innerHTML = '<strong>Out of moves!</strong> Press <strong>Restart</strong> to try again.';
      return false;
    }
    movesLeft--;
    hudMoves.textContent = movesLeft;
    if (movesLeft === 0 && state !== 'won') {
      topInstruction.innerHTML = 'Last move used! Press <strong>Restart</strong> if needed.';
    }
    return true;
  }

  function resetSimulation() {
    state = 'idle';
    particles = [];
    const lvl = LEVELS[currentLevelIdx];
    movesLeft = lvl.maxMoves || 8 + currentLevelIdx * 2;
    tempHoldTimer = 0;
    hudMoves.textContent = movesLeft;
    topInstruction.innerHTML = lvl.hint;
    btnPuff.classList.remove('blowing');
    btnPuffLabel.textContent = 'Puff!';
    basins.forEach(b => { b.filled = false; b.pulse = 0; });
    chimes.forEach(c => { c.rung = false; c.swing = 0; });
    gates.forEach(g => { g.openProgress = 0; });
    projectEntities();
  }

  function triggerPuff() {
    if (state === 'won') return;
    if (state === 'blowing') {
      resetSimulation();
      ZenAudio.playClick(240);
      return;
    }
    if (!consumeMove()) return;
    state = 'blowing';
    temperature = Math.min(26, temperature + 1);
    hudTemp.textContent = `${temperature}°C`;
    btnPuff.classList.add('blowing');
    btnPuffLabel.textContent = 'Restart';
    ZenAudio.playPuff();

    // Give seeds a tiny initial release nudge
    seeds.forEach(s => {
      s.vx = 0;
      s.vy = 15;
    });
    bellows.forEach(b => {
      b.puffAnim = 1.0;
      b.bladderSquish = 1.0;
    });
  }

  // Pointer Events (Mouse + Touch)
  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function resolveBellowsCollision(bel) {
    const pad = bel.r;
    bel.x = Math.max(pad, Math.min(width - pad, bel.x));
    bel.y = Math.max(pad, Math.min(height - pad, bel.y));

    const obstacles = [...rocks, ...knots, ...forges, ...basins];
    obstacles.forEach(obs => {
      const dx = bel.x - obs.x;
      const dy = bel.y - obs.y;
      const dist = Math.hypot(dx, dy);
      const minD = bel.r + (obs.r || 20);
      if (dist < minD && dist > 0.001) {
        bel.x = obs.x + (dx / dist) * minD;
        bel.y = obs.y + (dy / dist) * minD;
      }
    });

    bellows.forEach(other => {
      if (other === bel) return;
      const dx = bel.x - other.x;
      const dy = bel.y - other.y;
      const dist = Math.hypot(dx, dy);
      const minD = bel.r + other.r;
      if (dist < minD && dist > 0.001) {
        bel.x = other.x + (dx / dist) * minD;
        bel.y = other.y + (dy / dist) * minD;
      }
    });

    bel.x = Math.max(pad, Math.min(width - pad, bel.x));
    bel.y = Math.max(pad, Math.min(height - pad, bel.y));
    bel.nx = bel.x / width;
    bel.ny = bel.y / height;
  }

  function isPathBlockedByKnot(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) return false;
    for (const kn of knots) {
      const t = Math.max(0, Math.min(1, ((kn.x - x1) * dx + (kn.y - y1) * dy) / lenSq));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      if (Math.hypot(kn.x - px, kn.y - py) < kn.r * 0.95) {
        return true;
      }
    }
    return false;
  }

  function spawnAirflowStream(x1, y1, x2, y2, color = 'rgba(130, 214, 184, 0.85)') {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const speed = (dist / 0.35) * (0.85 + Math.random() * 0.3);
      particles.push({
        x: x1 + (dx * i) / steps * 0.2,
        y: y1 + (dy * i) / steps * 0.2,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        life: 0,
        maxLife: 0.35,
        size: 3.2,
        color
      });
    }
  }

  function compressBladder(bel) {
    if (!consumeMove()) return;
    bel.bladderSquish = 1.0;
    bel.puffAnim = 1.0;
    ZenAudio.playCompress();
    ZenAudio.playPuff();

    // Spawn a burst of wind particles from the connected bellows nozzle
    const rad = (bel.angle * Math.PI) / 180;
    const bladderX = bel.x - Math.cos(rad) * (bel.r * 1.45);
    const bladderY = bel.y - Math.sin(rad) * (bel.r * 1.45);
    // Airflow from air bladder -> bellows
    spawnAirflowStream(bladderX, bladderY, bel.x, bel.y, 'rgba(152, 224, 198, 0.9)');

    for (let i = 0; i < 12; i++) {
      const spread = (Math.random() - 0.5) * 0.36;
      const speed = 260 + Math.random() * 140;
      particles.push({
        x: bel.x + Math.cos(rad) * (bel.r * 0.9),
        y: bel.y + Math.sin(rad) * (bel.r * 0.9),
        vx: Math.cos(rad + spread) * speed,
        vy: Math.sin(rad + spread) * speed,
        life: 0,
        maxLife: 0.7,
        size: 3.6,
        color: 'rgba(116, 196, 168, 0.7)'
      });
    }

    // Transfer compressed air across bellows array & towards nearby forge stations (unless blocked by a branch knot)
    const transferRange = minDim() * 0.42;
    bellows.forEach(other => {
      if (other === bel) return;
      if (Math.hypot(other.x - bel.x, other.y - bel.y) <= transferRange && !isPathBlockedByKnot(bel.x, bel.y, other.x, other.y)) {
        other.puffAnim = Math.max(other.puffAnim, 0.7);
        spawnAirflowStream(bel.x, bel.y, other.x, other.y, 'rgba(116, 196, 168, 0.8)');
      }
    });
    forges.forEach(fg => {
      if (Math.hypot(fg.x - bel.x, fg.y - bel.y) <= transferRange && !isPathBlockedByKnot(bel.x, bel.y, fg.x, fg.y)) {
        fg.temp = Math.min(100, fg.temp + 18);
        fg.heat = (fg.temp - 18) / 82;
        temperature = Math.min(32, temperature + 1);
        hudTemp.textContent = `${temperature}°C`;
        spawnAirflowStream(bel.x, bel.y, fg.x, fg.y, 'rgba(245, 165, 95, 0.85)');
        for (let i = 0; i < 8; i++) {
          particles.push({
            x: fg.x + (Math.random() - 0.5) * fg.r,
            y: fg.y - fg.r * 0.2,
            vx: (Math.random() - 0.5) * 50,
            vy: -70 - Math.random() * 70,
            life: 0,
            maxLife: 0.65,
            size: 2.8,
            color: 'rgba(245, 130, 65, 0.85)'
          });
        }
      }
    });
  }

  canvas.addEventListener('pointerdown', e => {
    if (state === 'won') return;
    const pos = getPointerPos(e);
    // Check if player clicked an air bladder bulb first
    for (let i = bellows.length - 1; i >= 0; i--) {
      const bel = bellows[i];
      const rad = (bel.angle * Math.PI) / 180;
      const bx = bel.x - Math.cos(rad) * (bel.r * 1.45);
      const by = bel.y - Math.sin(rad) * (bel.r * 1.45);
      if (Math.hypot(pos.x - bx, pos.y - by) <= bel.r * 0.75) {
        selectedBellowsIdx = i;
        compressBladder(bel);
        return;
      }
    }
    // Find topmost bellows under pointer
    for (let i = bellows.length - 1; i >= 0; i--) {
      const bel = bellows[i];
      const dx = pos.x - bel.x;
      const dy = pos.y - bel.y;
      if (Math.hypot(dx, dy) <= bel.r * 1.35) {
        activeBellows = bel;
        selectedBellowsIdx = i;
        dragOffset.x = dx;
        dragOffset.y = dy;
        pointerStart = { ...pos };
        didDrag = false;
        canvas.setPointerCapture(e.pointerId);
        break;
      }
    }
  });

  canvas.addEventListener('pointermove', e => {
    if (!activeBellows) return;
    const pos = getPointerPos(e);
    if (Math.hypot(pos.x - pointerStart.x, pos.y - pointerStart.y) > 7) {
      didDrag = true;
    }
    activeBellows.x = pos.x - dragOffset.x;
    activeBellows.y = pos.y - dragOffset.y;
    resolveBellowsCollision(activeBellows);
  });

  function endPointer(e) {
    if (!activeBellows) return;
    if (!didDrag) {
      // Tap/click rotates 45 degrees
      if (consumeMove()) {
        activeBellows.angle = (activeBellows.angle + 45) % 360;
        ZenAudio.playClick(360);
      }
    } else {
      if (consumeMove()) {
        ZenAudio.playClick(260);
      }
    }
    activeBellows = null;
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // Physics & Update
  function update(dt) {
    time += dt;

    // Spawn ambient wind particles from bellows
    bellows.forEach(bel => {
      if (bel.puffAnim > 0) bel.puffAnim = Math.max(0, bel.puffAnim - dt * 2.5);
      if (bel.bladderSquish > 0) bel.bladderSquish = Math.max(0, bel.bladderSquish - dt * 2.8);
      const rate = state === 'blowing' ? 0.55 : 0.14;
      if (Math.random() < rate) {
        const rad = (bel.angle * Math.PI) / 180;
        const spread = (Math.random() - 0.5) * 0.28;
        const speed = state === 'blowing' ? 240 + Math.random() * 100 : 90 + Math.random() * 40;
        particles.push({
          x: bel.x + Math.cos(rad) * (bel.r * 0.9),
          y: bel.y + Math.sin(rad) * (bel.r * 0.9),
          vx: Math.cos(rad + spread) * speed,
          vy: Math.sin(rad + spread) * speed,
          life: 0,
          maxLife: state === 'blowing' ? 0.75 : 0.55,
          size: state === 'blowing' ? 3.2 : 2.0,
          color: state === 'blowing' ? 'rgba(92, 122, 91, 0.45)' : 'rgba(107, 112, 99, 0.22)'
        });
      }
    });

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life += dt;
      if (p.life >= p.maxLife) particles.splice(i, 1);
    }

    // Update hearth temperature (gradually cools over time)
    forges.forEach(fg => {
      if (fg.temp > 18) {
        fg.temp = Math.max(18, fg.temp - dt * 4.5);
      }
      fg.heat = Math.max(0.15, (fg.temp - 18) / 82);
    });

    // Check target temperature hold condition
    const lvl = LEVELS[currentLevelIdx];
    if (lvl.targetTemp && forges.length > 0 && state !== 'won') {
      const atTarget = lvl.requireAllHearths
        ? forges.every(fg => fg.temp >= lvl.targetTemp)
        : forges.some(fg => fg.temp >= lvl.targetTemp);
      if (atTarget) {
        tempHoldTimer = Math.min(lvl.holdDuration, tempHoldTimer + dt);
        topInstruction.innerHTML = `🔥 Maintaining ${lvl.targetTemp}°C: <strong>${tempHoldTimer.toFixed(1)}s / ${lvl.holdDuration.toFixed(1)}s</strong>`;
        if (tempHoldTimer >= lvl.holdDuration) {
          checkWin();
        }
      } else if (tempHoldTimer > 0) {
        tempHoldTimer = Math.max(0, tempHoldTimer - dt * 0.5);
      }
    }

    // Update status strip: hearths temperatures & progress bar
    if (forges.length > 0) {
      hudHearthsTemps.textContent = forges.map((fg, i) => `H${i + 1}: ${Math.round(fg.temp)}°C`).join(' · ');
    } else {
      hudHearthsTemps.textContent = 'Hearths: None';
    }
    const seedPct = seeds.length ? seeds.filter(s => s.captured).length / seeds.length : 1;
    const tempPct = lvl.targetTemp && lvl.holdDuration ? Math.min(1, tempHoldTimer / lvl.holdDuration) : 1;
    const totalPct = Math.round(((seedPct + tempPct) / 2) * 100);
    hudProgressBar.style.width = `${totalPct}%`;

    // Update chimes & gates
    chimes.forEach(ch => {
      if (ch.swing > 0) ch.swing = Math.max(0, ch.swing - dt * 1.5);
    });
    gates.forEach(gt => {
      const linkedChime = chimes.find(c => c.id === gt.chimeId);
      if (linkedChime && linkedChime.rung && gt.openProgress < 1) {
        gt.openProgress = Math.min(1, gt.openProgress + dt * 2.2);
      }
    });

    if (state !== 'blowing') return;

    const gravity = minDim() * 0.34;
    const windRange = minDim() * 0.42;
    const windHalfAngle = 0.42; // radians (~24 deg cone)
    const windForce = minDim() * 1.55;

    seeds.forEach(s => {
      if (s.captured) return;

      // Gravity & air resistance
      s.vy += gravity * dt;
      s.vx *= Math.pow(0.985, dt * 60);
      s.vy *= Math.pow(0.985, dt * 60);

      // Bellows wind cones
      bellows.forEach(bel => {
        const dx = s.x - bel.x;
        const dy = s.y - bel.y;
        const dist = Math.hypot(dx, dy);
        if (dist < windRange && dist > 4) {
          const rad = (bel.angle * Math.PI) / 180;
          const angleToSeed = Math.atan2(dy, dx);
          let diff = angleToSeed - rad;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= windHalfAngle && !isPathBlockedByKnot(bel.x, bel.y, s.x, s.y)) {
            const falloff = 1 - dist / windRange;
            const strength = windForce * (0.45 + 0.55 * falloff);
            s.vx += Math.cos(rad) * strength * dt;
            s.vy += Math.sin(rad) * strength * dt;
          }
        }
      });

      // Integrate position
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      // Trail
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 14) s.trail.shift();

      // Wall collisions
      if (s.x - s.r < 0) { s.x = s.r; s.vx = Math.abs(s.vx) * 0.65; ZenAudio.playBounce(); }
      if (s.x + s.r > width) { s.x = width - s.r; s.vx = -Math.abs(s.vx) * 0.65; ZenAudio.playBounce(); }
      if (s.y - s.r < 0) { s.y = s.r; s.vy = Math.abs(s.vy) * 0.65; ZenAudio.playBounce(); }
      if (s.y + s.r > height) { s.y = height - s.r; s.vy = -Math.abs(s.vy) * 0.55; s.vx *= 0.85; }

      // Rock & Branch Knot collisions
      [...rocks, ...knots].forEach(rk => {
        const dx = s.x - rk.x;
        const dy = s.y - rk.y;
        const dist = Math.hypot(dx, dy);
        const minD = s.r + rk.r;
        if (dist < minD && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          s.x = rk.x + nx * minD;
          s.y = rk.y + ny * minD;
          const dot = s.vx * nx + s.vy * ny;
          if (dot < 0) {
            s.vx -= 1.65 * dot * nx;
            s.vy -= 1.65 * dot * ny;
            ZenAudio.playBounce();
          }
        }
      });

      // Closed gate collisions
      gates.forEach(gt => {
        if (gt.openProgress > 0.85) return;
        const curH = gt.h * (1 - gt.openProgress);
        const gx = gt.x - gt.w / 2;
        const gy = gt.y - gt.h / 2;
        const closestX = Math.max(gx, Math.min(s.x, gx + gt.w));
        const closestY = Math.max(gy, Math.min(s.y, gy + curH));
        const dx = s.x - closestX;
        const dy = s.y - closestY;
        const dist = Math.hypot(dx, dy);
        if (dist < s.r && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          s.x = closestX + nx * s.r;
          s.y = closestY + ny * s.r;
          const dot = s.vx * nx + s.vy * ny;
          if (dot < 0) {
            s.vx -= 1.6 * dot * nx;
            s.vy -= 1.6 * dot * ny;
            ZenAudio.playBounce();
          }
        }
      });

      // Chime triggers
      chimes.forEach((ch, idx) => {
        const dist = Math.hypot(s.x - ch.x, s.y - ch.y);
        if (dist < s.r + ch.r) {
          if (!ch.rung) {
            ch.rung = true;
            ch.swing = 1.0;
            ZenAudio.playChime(idx + 2);
          }
        }
      });

      // Basin capture
      basins.forEach(b => {
        if (b.filled) return;
        const dist = Math.hypot(s.x - b.x, s.y - b.y);
        if (dist < b.r * 0.95) {
          s.captured = true;
          b.filled = true;
          b.pulse = 1.0;
          // Move refund only on exact target match (center of basin)
          if (dist < b.r * 0.38) {
            movesLeft++;
            hudMoves.textContent = movesLeft;
            topInstruction.innerHTML = '🌸 <strong>Exact Target Match!</strong> +1 Move Refunded!';
          }
          ZenAudio.playChime(4);
          checkWin();
        }
      });
    });
  }

  function checkWin() {
    const lvl = LEVELS[currentLevelIdx];
    const seedsDone = seeds.every(s => s.captured);
    const tempDone = !lvl.targetTemp || tempHoldTimer >= lvl.holdDuration;
    if (seedsDone && tempDone && state !== 'won') {
      state = 'won';
      completedLevels.add(LEVELS[currentLevelIdx].id);
      localStorage.setItem('bonsai_bellows_done', JSON.stringify([...completedLevels]));
      ZenAudio.playWin();

      const isLast = currentLevelIdx === LEVELS.length - 1;
      winSubtitle.textContent = isLast
        ? 'You have mastered all gardens of Bonsai Bellows!'
        : `Level ${LEVELS[currentLevelIdx].id} complete.`;
      btnNext.style.display = isLast ? 'none' : 'inline-flex';
      setTimeout(() => {
        modalWin.classList.remove('hidden');
      }, 450);
    }
  }

  // Rendering
  function draw() {
    ctx.clearRect(0, 0, width, height);

    // Draw Japanese miniature garden terraces, paths, wooden platforms & small trees
    drawGardenBackdrop();

    // Draw Bonsai Tree
    drawBonsai();

    // Draw Gates
    gates.forEach(gt => {
      const curH = gt.h * (1 - gt.openProgress);
      if (curH <= 2) return;
      const x = gt.x - gt.w / 2;
      const y = gt.y - gt.h / 2;
      ctx.fillStyle = '#7c8c5e';
      ctx.strokeStyle = '#4e5b38';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, gt.w, curH, 6);
      ctx.fill();
      ctx.stroke();
      // Bamboo segments
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      for (let sy = y + 18; sy < y + curH - 6; sy += 22) {
        ctx.beginPath();
        ctx.moveTo(x + 2, sy);
        ctx.lineTo(x + gt.w - 2, sy);
        ctx.stroke();
      }
    });

    // Draw Chimes
    chimes.forEach(ch => {
      ctx.save();
      ctx.translate(ch.x, ch.y);
      const tilt = Math.sin(time * 8) * ch.swing * 0.25;
      ctx.rotate(tilt);

      // Glow if rung
      if (ch.rung) {
        ctx.beginPath();
        ctx.arc(0, 0, ch.r * 1.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212, 163, 70, 0.22)';
        ctx.fill();
      }

      ctx.fillStyle = ch.rung ? '#e8b954' : '#d4a346';
      ctx.strokeStyle = '#8b6520';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -ch.r * 0.25, ch.r * 0.55, Math.PI, 0);
      ctx.lineTo(ch.r * 0.65, ch.r * 0.45);
      ctx.lineTo(-ch.r * 0.65, ch.r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Clapper
      ctx.beginPath();
      ctx.arc(0, ch.r * 0.55, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#8b6520';
      ctx.fill();
      ctx.restore();
    });

    // Draw Rocks
    rocks.forEach(rk => {
      ctx.save();
      ctx.translate(rk.x, rk.y);
      ctx.fillStyle = '#8f8b81';
      ctx.strokeStyle = '#5e5b53';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rk.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Moss highlight
      ctx.fillStyle = '#6f8b63';
      ctx.beginPath();
      ctx.arc(-rk.r * 0.22, -rk.r * 0.35, rk.r * 0.48, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.restore();
    });

    // Draw Basins (Goals)
    basins.forEach(b => {
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.filled) {
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 1.35, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(232, 138, 154, 0.25)';
        ctx.fill();
      }
      // Stone bowl
      ctx.fillStyle = '#737067';
      ctx.strokeStyle = '#4a4842';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, b.r * 0.15, b.r, b.r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Water/glow inner
      ctx.fillStyle = b.filled ? '#f093a4' : '#9cc4c9';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.r * 0.72, b.r * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Draw Wind Particles
    particles.forEach(p => {
      const alpha = 1 - p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Draw air-transfer links between bellows arrays and nearby forge stations
    const transferRange = minDim() * 0.42;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.6;
    bellows.forEach(bel => {
      forges.forEach(fg => {
        if (Math.hypot(fg.x - bel.x, fg.y - bel.y) <= transferRange) {
          const blocked = isPathBlockedByKnot(bel.x, bel.y, fg.x, fg.y);
          ctx.strokeStyle = blocked
            ? 'rgba(200, 90, 70, 0.45)'
            : (bel.puffAnim > 0.1 ? 'rgba(245, 145, 75, 0.7)' : 'rgba(130, 180, 160, 0.35)');
          ctx.beginPath();
          ctx.moveTo(bel.x, bel.y);
          ctx.lineTo(fg.x, fg.y);
          ctx.stroke();
        }
      });
    });
    ctx.restore();

    // Draw Overgrowing Branch Knots
    knots.forEach(kn => drawKnot(kn));

    // Draw Forge Stations
    forges.forEach(fg => drawForge(fg));

    // Draw Bellows
    bellows.forEach((bel, idx) => {
      drawBellows(bel, idx === selectedBellowsIdx);
    });

    // Draw Seeds
    seeds.forEach(s => {
      if (s.captured) return;
      // Trail
      for (let i = 0; i < s.trail.length; i++) {
        const t = s.trail[i];
        const a = (i / s.trail.length) * 0.35;
        ctx.fillStyle = `rgba(235, 118, 140, ${a})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, s.r * (0.3 + 0.5 * (i / s.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      // Glowing blossom seed
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.shadowColor = 'rgba(235, 118, 140, 0.7)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#f28ca0';
      ctx.beginPath();
      ctx.arc(0, 0, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5f7';
      ctx.beginPath();
      ctx.arc(-s.r * 0.25, -s.r * 0.25, s.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawGardenBackdrop() {
    // 0. Peaceful sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.65);
    skyGrad.addColorStop(0, '#eef3eb');
    skyGrad.addColorStop(0.6, '#f6f1e7');
    skyGrad.addColorStop(1, '#efe7d6');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Soft drifting clouds
    const clouds = [
      { base: 0.15, y: 0.14, s: 1.0, speed: 6 },
      { base: 0.55, y: 0.10, s: 1.25, speed: 4.5 },
      { base: 0.85, y: 0.20, s: 0.85, speed: 5.5 }
    ];
    clouds.forEach(c => {
      const cx = ((c.base * width + time * c.speed) % (width + 160)) - 80;
      const cy = c.y * height;
      const r = minDim() * 0.055 * c.s;
      ctx.fillStyle = 'rgba(255, 253, 248, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.9, cy + r * 0.15, r * 0.75, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.85, cy + r * 0.2, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Distant layered mountains
    const mountains = [
      { y: height * 0.56, peak: height * 0.26, offset: 0.2, color: 'rgba(154, 173, 162, 0.35)' },
      { y: height * 0.60, peak: height * 0.34, offset: 0.65, color: 'rgba(130, 152, 139, 0.42)' }
    ];
    mountains.forEach(m => {
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(0, m.y);
      ctx.quadraticCurveTo(width * m.offset, m.peak, width * (m.offset + 0.35), m.y);
      ctx.quadraticCurveTo(width * 0.85, m.peak + 30, width, m.y);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();
    });

    // Swaying background bamboo stalks
    const bambooClusters = [
      { x: width * 0.05, h: height * 0.52, count: 3 },
      { x: width * 0.93, h: height * 0.55, count: 3 }
    ];
    bambooClusters.forEach(bc => {
      for (let i = 0; i < bc.count; i++) {
        const bx = bc.x + (i - 1) * 11;
        const sway = Math.sin(time * 1.1 + i * 0.8 + bc.x) * 6;
        const topY = height * 0.64 - bc.h * (0.85 + i * 0.08);
        ctx.strokeStyle = 'rgba(116, 145, 106, 0.55)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, height * 0.65);
        ctx.quadraticCurveTo(bx + sway * 0.4, (height * 0.65 + topY) / 2, bx + sway, topY);
        ctx.stroke();
      }
    });

    // Warm glowing stone lanterns (toro)
    drawLantern(width * 0.27, height * 0.61, minDim() * 0.045);
    drawLantern(width * 0.72, height * 0.74, minDim() * 0.042);

    // 1. Japanese-inspired layered terraces (back to front)
    const terraces = [
      { y: height * 0.62, amp: 14, freq: 0.005, fill: '#ebe3d0', edge: '#cfc4ab', moss: '#8aa37e' },
      { y: height * 0.76, amp: 10, freq: 0.0065, fill: '#e5dbc4', edge: '#c4b79b', moss: '#7c996f' },
      { y: height * 0.88, amp: 7, freq: 0.008, fill: '#dfd3b8', edge: '#b8aa8c', moss: '#6f8b63' }
    ];

    terraces.forEach((t, idx) => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 18) {
        const y = t.y + Math.sin(x * t.freq + idx * 1.7) * t.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = t.fill;
      ctx.fill();

      // Stone terrace retaining edge
      ctx.beginPath();
      for (let x = 0; x <= width; x += 18) {
        const y = t.y + Math.sin(x * t.freq + idx * 1.7) * t.amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = t.edge;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Soft moss trim along terrace lip
      ctx.strokeStyle = t.moss;
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // 2. Subtle zen raked sand ripples in foreground
    ctx.strokeStyle = 'rgba(184, 170, 140, 0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const yBase = height - 14 - i * 9;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const y = yBase + Math.sin(x * 0.02 + i) * 2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 3. Short winding stepping-stone paths (tobi-ishi)
    const stones = [
      { x: width * 0.34, y: height * 0.87, rx: 14, ry: 7, rot: -0.1 },
      { x: width * 0.41, y: height * 0.84, rx: 12, ry: 6, rot: 0.15 },
      { x: width * 0.48, y: height * 0.86, rx: 15, ry: 7, rot: -0.05 },
      { x: width * 0.56, y: height * 0.83, rx: 13, ry: 6, rot: 0.1 },
      { x: width * 0.63, y: height * 0.86, rx: 14, ry: 7, rot: -0.12 }
    ];
    stones.forEach(st => {
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.rot);
      ctx.fillStyle = '#aba393';
      ctx.strokeStyle = '#8a8273';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, st.rx, st.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // 4. Wooden platforms (hinoki/cedar decks)
    drawWoodenPlatform(width * 0.12, height * 0.77, minDim() * 0.22, 14);
    drawWoodenPlatform(width * 0.74, height * 0.64, minDim() * 0.20, 12);

    // 5. Small decorative miniature trees on terraces
    drawSmallTree(width * 0.08, height * 0.64, minDim() * 0.09, '#c96450', '#d97a66'); // Japanese maple (momiji)
    drawSmallTree(width * 0.91, height * 0.63, minDim() * 0.10, '#4f6e4e', '#638562'); // Miniature pine (matsu)
    drawSmallTree(width * 0.86, height * 0.88, minDim() * 0.075, '#5c7a5b', '#739471');
  }

  function drawWoodenPlatform(x, y, w, h) {
    ctx.save();
    ctx.translate(x, y);
    // Support posts
    ctx.fillStyle = '#6e4c36';
    ctx.fillRect(w * 0.12, h * 0.5, 5, 14);
    ctx.fillRect(w * 0.82, h * 0.5, 5, 14);

    // Main cedar deck
    ctx.fillStyle = '#b5845b';
    ctx.strokeStyle = '#754e32';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 4);
    ctx.fill();
    ctx.stroke();

    // Plank lines
    ctx.strokeStyle = 'rgba(117, 78, 50, 0.45)';
    ctx.lineWidth = 1;
    for (let px = w * 0.25; px < w * 0.9; px += w * 0.25) {
      ctx.beginPath();
      ctx.moveTo(px, 1);
      ctx.lineTo(px, h - 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSmallTree(x, y, s, c1, c2) {
    const sway = Math.sin(time * 1.6 + x) * 2;
    ctx.save();
    ctx.translate(x, y);
    // Trunk
    ctx.strokeStyle = '#5a4232';
    ctx.lineWidth = Math.max(3, s * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-s * 0.15, -s * 0.45, sway * 0.4, -s * 0.85);
    ctx.stroke();

    // Foliage
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.arc(-s * 0.22 + sway, -s * 0.72, s * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(s * 0.16 + sway, -s * 0.92, s * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLantern(x, y, s) {
    const flicker = 0.85 + 0.15 * Math.sin(time * 4.2 + x);
    ctx.save();
    ctx.translate(x, y);

    // Pedestal
    ctx.fillStyle = '#8f8b81';
    ctx.fillRect(-s * 0.22, -s * 0.35, s * 0.44, s * 0.35);

    // Glowing paper/firebox
    ctx.shadowColor = `rgba(245, 195, 100, ${0.7 * flicker})`;
    ctx.shadowBlur = 14 * flicker;
    ctx.fillStyle = `rgba(255, 224, 150, ${0.9 * flicker})`;
    ctx.fillRect(-s * 0.26, -s * 0.78, s * 0.52, s * 0.43);
    ctx.shadowBlur = 0;

    // Stone roof
    ctx.fillStyle = '#737067';
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, -s * 0.75);
    ctx.lineTo(0, -s * 1.15);
    ctx.lineTo(s * 0.5, -s * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBonsai() {
    if (!bonsai) return;
    const bx = bonsai.x * width;
    const by = bonsai.y * height;
    const s = minDim() * 0.22 * (bonsai.scale || 1);
    const sway = Math.sin(time * 1.4) * 3;

    ctx.save();
    ctx.translate(bx, by);

    // Ceramic Pot
    ctx.fillStyle = '#b85c42';
    ctx.strokeStyle = '#7d3a27';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-s * 0.45, 0);
    ctx.lineTo(s * 0.45, 0);
    ctx.lineTo(s * 0.35, s * 0.28);
    ctx.lineTo(-s * 0.35, s * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trunk
    ctx.strokeStyle = '#5a4232';
    ctx.lineWidth = s * 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-s * 0.18, -s * 0.45, sway * 0.5, -s * 0.95);
    ctx.stroke();

    // Foliage clouds
    const clouds = [
      { x: -s * 0.28 + sway, y: -s * 0.85, r: s * 0.32, c: '#5c7a5b' },
      { x: s * 0.22 + sway, y: -s * 0.95, r: s * 0.34, c: '#6b8e68' },
      { x: sway, y: -s * 1.18, r: s * 0.38, c: '#799c75' }
    ];
    clouds.forEach(cl => {
      ctx.fillStyle = cl.c;
      ctx.beginPath();
      ctx.arc(cl.x, cl.y, cl.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  function drawKnot(kn) {
    ctx.save();
    ctx.translate(kn.x, kn.y);

    // Gnarled wooden knot base
    ctx.fillStyle = '#5e4330';
    ctx.strokeStyle = '#3b281b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, kn.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Twisted wood grain rings
    ctx.strokeStyle = 'rgba(140, 102, 72, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-kn.r * 0.15, 0, kn.r * 0.55, 0.3, Math.PI * 1.6);
    ctx.stroke();

    // Overgrowing moss/vine tendrils
    ctx.fillStyle = '#5c7a5b';
    ctx.beginPath();
    ctx.arc(-kn.r * 0.45, -kn.r * 0.45, kn.r * 0.36, 0, Math.PI * 2);
    ctx.arc(kn.r * 0.42, kn.r * 0.38, kn.r * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawForge(fg) {
    ctx.save();
    ctx.translate(fg.x, fg.y);

    // Heat glow aura
    ctx.beginPath();
    ctx.arc(0, 0, fg.r * (1.2 + fg.heat * 0.5), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(245, 120, 55, ${0.15 + fg.heat * 0.28})`;
    ctx.fill();

    // Stone & iron hearth base
    ctx.fillStyle = '#524f4a';
    ctx.strokeStyle = '#33312e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-fg.r * 0.85, -fg.r * 0.35, fg.r * 1.7, fg.r * 0.9, 6);
    ctx.fill();
    ctx.stroke();

    // Glowing embers
    ctx.fillStyle = `rgba(255, ${Math.floor(110 + fg.heat * 100)}, 40, ${0.7 + fg.heat * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(0, -fg.r * 0.3, fg.r * 0.58, fg.r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hearth Temperature Meter
    const barW = fg.r * 1.9;
    const barH = 6;
    const barY = fg.r * 0.78;
    const pct = Math.max(0, Math.min(1, (fg.temp - 18) / 82));

    ctx.fillStyle = 'rgba(44, 48, 40, 0.75)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2, barY, barW, barH, 3);
    ctx.fill();

    if (pct > 0.02) {
      ctx.fillStyle = pct > 0.65 ? '#e85d3f' : pct > 0.3 ? '#e8a23f' : '#74c4a8';
      ctx.beginPath();
      ctx.roundRect(-barW / 2 + 1, barY + 1, (barW - 2) * pct, barH - 2, 2);
      ctx.fill();
    }

    ctx.fillStyle = '#2c3028';
    ctx.font = '600 10px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(fg.temp)}°C`, 0, barY + 16);

    ctx.restore();
  }

  function drawBellows(bel, isSelected) {
    ctx.save();
    ctx.translate(bel.x, bel.y);

    // Selection ring for keyboard/pointer feedback
    if (isSelected && state === 'idle') {
      ctx.beginPath();
      ctx.arc(0, 0, bel.r * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(200, 100, 70, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const rad = (bel.angle * Math.PI) / 180;
    ctx.rotate(rad);

    // Glowing force area (spirit-wind field)
    const coneLen = minDim() * 0.28;
    const pulse = 0.75 + 0.25 * Math.sin(time * 3.5);
    const activeBoost = state === 'blowing' ? 1.45 : 1.0;

    ctx.save();
    ctx.shadowColor = 'rgba(116, 196, 168, 0.55)';
    ctx.shadowBlur = 14 * activeBoost;

    const grad = ctx.createLinearGradient(bel.r * 0.6, 0, coneLen, 0);
    grad.addColorStop(0, `rgba(116, 196, 168, ${0.34 * pulse * activeBoost})`);
    grad.addColorStop(0.55, `rgba(152, 218, 192, ${0.16 * pulse * activeBoost})`);
    grad.addColorStop(1, 'rgba(152, 218, 192, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bel.r * 0.6, 0);
    ctx.lineTo(coneLen, -coneLen * 0.4);
    ctx.lineTo(coneLen, coneLen * 0.4);
    ctx.closePath();
    ctx.fill();

    // Glowing animated force arcs inside the cone
    ctx.strokeStyle = `rgba(130, 214, 184, ${0.42 * activeBoost})`;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const progress = ((time * (state === 'blowing' ? 1.8 : 0.7) + i * 0.33) % 1);
      const dist = bel.r * 0.8 + progress * (coneLen - bel.r);
      const arcR = dist * 0.32;
      ctx.globalAlpha = (1 - progress) * 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, dist, -0.34, 0.34);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Connected Air Tube & Compressible Air Bladder (behind bellows)
    const squish = 1 - bel.bladderSquish * 0.35;
    ctx.strokeStyle = bel.bladderSquish > 0.1 ? '#74c4a8' : '#7a6855';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-bel.r * 0.6, 0);
    ctx.lineTo(-bel.r * 1.15, 0);
    ctx.stroke();

    ctx.save();
    ctx.translate(-bel.r * 1.45, 0);
    ctx.scale(squish, 1 + (1 - squish) * 0.4);
    ctx.fillStyle = bel.bladderSquish > 0.1 ? '#d89b6c' : '#c48456';
    ctx.strokeStyle = '#6b4026';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, bel.r * 0.48, bel.r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bladder highlight
    ctx.fillStyle = 'rgba(255, 248, 235, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-bel.r * 0.12, -bel.r * 0.12, bel.r * 0.18, bel.r * 0.1, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Squeeze animation
    const squeeze = 1 - bel.puffAnim * 0.18;
    ctx.scale(1, squeeze);

    // Brass Nozzle
    ctx.fillStyle = '#d4a346';
    ctx.strokeStyle = '#8b6520';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bel.r * 0.35, -6);
    ctx.lineTo(bel.r * 0.95, -4);
    ctx.lineTo(bel.r * 0.95, 4);
    ctx.lineTo(bel.r * 0.35, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wooden Body
    ctx.fillStyle = '#a66b46';
    ctx.strokeStyle = '#6b4026';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-bel.r * 0.65, -bel.r * 0.55);
    ctx.lineTo(bel.r * 0.4, -bel.r * 0.28);
    ctx.lineTo(bel.r * 0.4, bel.r * 0.28);
    ctx.lineTo(-bel.r * 0.65, bel.r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center pivot dot
    ctx.fillStyle = '#efe7d6';
    ctx.beginPath();
    ctx.arc(-bel.r * 0.1, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Main Loop
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // UI Event Listeners
  btnPuff.addEventListener('click', triggerPuff);
  btnReset.addEventListener('click', () => {
    resetSimulation();
    ZenAudio.playClick(240);
  });

  btnReplay.addEventListener('click', () => {
    modalWin.classList.add('hidden');
    resetSimulation();
  });

  btnNext.addEventListener('click', () => {
    modalWin.classList.add('hidden');
    if (currentLevelIdx < LEVELS.length - 1) {
      loadLevel(currentLevelIdx + 1);
    }
  });

  function toggleSound() {
    const next = !ZenAudio.isEnabled();
    ZenAudio.setEnabled(next);
    iconSoundOn.classList.toggle('hidden', !next);
    iconSoundOff.classList.toggle('hidden', next);
    menuSound.textContent = `Sound: ${next ? 'On' : 'Off'}`;
    if (next) ZenAudio.playClick(400);
  }

  btnSound.addEventListener('click', toggleSound);
  menuSound.addEventListener('click', toggleSound);

  menuPlay.addEventListener('click', () => {
    mainMenu.classList.add('hidden');
    ZenAudio.playClick(360);
    ZenAudio.startMusic();
  });

  menuHelp.addEventListener('click', () => modalHelp.classList.remove('hidden'));
  menuLevels.addEventListener('click', () => btnLevels.click());

  btnHelp.addEventListener('click', () => modalHelp.classList.remove('hidden'));
  btnCloseHelp.addEventListener('click', () => modalHelp.classList.add('hidden'));
  btnStartPlay.addEventListener('click', () => modalHelp.classList.add('hidden'));

  btnLevels.addEventListener('click', () => {
    levelsGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const tile = document.createElement('button');
      tile.className = 'level-tile' + (idx === currentLevelIdx ? ' active' : '');
      const done = completedLevels.has(lvl.id);
      const locked = idx > 0 && !completedLevels.has(LEVELS[idx - 1].id);
      tile.innerHTML = `<span class="num">${lvl.id}</span><span class="status">${locked ? '🔒 Locked' : (done ? '🌸 Done' : lvl.name)}</span>`;
      if (!locked) {
        tile.addEventListener('click', () => {
          modalLevels.classList.add('hidden');
          mainMenu.classList.add('hidden');
          loadLevel(idx);
        });
      } else {
        tile.style.opacity = '0.55';
        tile.style.cursor = 'not-allowed';
      }
      levelsGrid.appendChild(tile);
    });
    modalLevels.classList.remove('hidden');
  });

  btnCloseLevels.addEventListener('click', () => modalLevels.classList.add('hidden'));

  // Keyboard shortcuts for Desktop (Air Bladder / Bellows & Game Controls)
  window.addEventListener('keydown', e => {
    if (!mainMenu.classList.contains('hidden')) return;

    if (e.code === 'Space') {
      e.preventDefault();
      triggerPuff();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      resetSimulation();
      return;
    }

    if (!bellows.length || state === 'won') return;
    const bel = bellows[selectedBellowsIdx % bellows.length];
    const step = 18;

    if (e.key === 'Tab') {
      e.preventDefault();
      selectedBellowsIdx = (selectedBellowsIdx + 1) % bellows.length;
      ZenAudio.playClick(300);
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = parseInt(e.key, 10) - 1;
      if (idx < bellows.length) {
        selectedBellowsIdx = idx;
        ZenAudio.playClick(300);
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      if (!consumeMove()) return;
      bel.x -= step;
      resolveBellowsCollision(bel);
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      if (!consumeMove()) return;
      bel.x += step;
      resolveBellowsCollision(bel);
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!consumeMove()) return;
      bel.y -= step;
      resolveBellowsCollision(bel);
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      if (!consumeMove()) return;
      bel.y += step;
      resolveBellowsCollision(bel);
    } else if (e.key === 'e' || e.key === 'E' || e.key === ']') {
      if (!consumeMove()) return;
      bel.angle = (bel.angle + 45) % 360;
      ZenAudio.playClick(360);
    } else if (e.key === 'q' || e.key === 'Q' || e.key === '[') {
      if (!consumeMove()) return;
      bel.angle = (bel.angle + 315) % 360;
      ZenAudio.playClick(340);
    }
  });

  window.addEventListener('resize', resize);

  // Init
  resize();
  loadLevel(0);
  requestAnimationFrame(loop);
})();
