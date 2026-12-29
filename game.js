(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // HUD & UI Elements
  const hudLevelNum = document.getElementById('hud-level-num');
  const hudLevelName = document.getElementById('hud-level-name');
  const hudBellowsCount = document.getElementById('hud-bellows-count');
  const hintBanner = document.getElementById('hint-banner');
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

  // Game State
  let width = 800;
  let height = 500;
  let dpr = 1;
  let currentLevelIdx = 0;
  let completedLevels = new Set(JSON.parse(localStorage.getItem('bonsai_bellows_done') || '[]'));

  let state = 'idle'; // 'idle' | 'blowing' | 'won'
  let time = 0;
  let lastTs = 0;

  // Active level entities (in pixel coordinates)
  let bonsai = null;
  let seeds = [];
  let basins = [];
  let bellows = [];
  let rocks = [];
  let chimes = [];
  let gates = [];
  let particles = [];

  // Pointer interaction state
  let activeBellows = null;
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
    hintBanner.innerHTML = lvl.hint;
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
      puffAnim: 0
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

  function resetSimulation() {
    state = 'idle';
    particles = [];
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
    state = 'blowing';
    btnPuff.classList.add('blowing');
    btnPuffLabel.textContent = 'Reset';
    ZenAudio.playPuff();

    // Give seeds a tiny initial release nudge
    seeds.forEach(s => {
      s.vx = 0;
      s.vy = 15;
    });
    bellows.forEach(b => {
      b.puffAnim = 1.0;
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

  canvas.addEventListener('pointerdown', e => {
    if (state === 'won') return;
    const pos = getPointerPos(e);
    // Find topmost bellows under pointer
    for (let i = bellows.length - 1; i >= 0; i--) {
      const bel = bellows[i];
      const dx = pos.x - bel.x;
      const dy = pos.y - bel.y;
      if (Math.hypot(dx, dy) <= bel.r * 1.35) {
        activeBellows = bel;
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
    const pad = activeBellows.r;
    activeBellows.x = Math.max(pad, Math.min(width - pad, pos.x - dragOffset.x));
    activeBellows.y = Math.max(pad, Math.min(height - pad, pos.y - dragOffset.y));
    activeBellows.nx = activeBellows.x / width;
    activeBellows.ny = activeBellows.y / height;
  });

  function endPointer(e) {
    if (!activeBellows) return;
    if (!didDrag) {
      // Tap/click rotates 45 degrees
      activeBellows.angle = (activeBellows.angle + 45) % 360;
      ZenAudio.playClick(360);
    } else {
      ZenAudio.playClick(260);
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
          if (Math.abs(diff) <= windHalfAngle) {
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

      // Rock collisions
      rocks.forEach(rk => {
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
          ZenAudio.playChime(4);
          checkWin();
        }
      });
    });
  }

  function checkWin() {
    if (seeds.every(s => s.captured)) {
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

    // Subtle zen sand ripples at bottom
    ctx.strokeStyle = 'rgba(200, 188, 165, 0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const yBase = height - 18 - i * 10;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const y = yBase + Math.sin(x * 0.02 + i) * 2.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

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

    // Draw Bellows
    bellows.forEach(bel => {
      drawBellows(bel);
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

  function drawBellows(bel) {
    ctx.save();
    ctx.translate(bel.x, bel.y);
    const rad = (bel.angle * Math.PI) / 180;
    ctx.rotate(rad);

    // Wind cone preview
    const coneLen = minDim() * 0.24;
    const grad = ctx.createLinearGradient(bel.r * 0.6, 0, coneLen, 0);
    grad.addColorStop(0, 'rgba(92, 122, 91, 0.18)');
    grad.addColorStop(1, 'rgba(92, 122, 91, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bel.r * 0.6, 0);
    ctx.lineTo(coneLen, -coneLen * 0.38);
    ctx.lineTo(coneLen, coneLen * 0.38);
    ctx.closePath();
    ctx.fill();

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

  btnSound.addEventListener('click', () => {
    const next = !ZenAudio.isEnabled();
    ZenAudio.setEnabled(next);
    iconSoundOn.classList.toggle('hidden', !next);
    iconSoundOff.classList.toggle('hidden', next);
    if (next) ZenAudio.playClick(400);
  });

  btnHelp.addEventListener('click', () => modalHelp.classList.remove('hidden'));
  btnCloseHelp.addEventListener('click', () => modalHelp.classList.add('hidden'));
  btnStartPlay.addEventListener('click', () => modalHelp.classList.add('hidden'));

  btnLevels.addEventListener('click', () => {
    levelsGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const tile = document.createElement('button');
      tile.className = 'level-tile' + (idx === currentLevelIdx ? ' active' : '');
      const done = completedLevels.has(lvl.id);
      tile.innerHTML = `<span class="num">${lvl.id}</span><span class="status">${done ? '🌸 Done' : lvl.name}</span>`;
      tile.addEventListener('click', () => {
        modalLevels.classList.add('hidden');
        loadLevel(idx);
      });
      levelsGrid.appendChild(tile);
    });
    modalLevels.classList.remove('hidden');
  });

  btnCloseLevels.addEventListener('click', () => modalLevels.classList.add('hidden'));

  // Keyboard shortcuts for Desktop
  window.addEventListener('keydown', e => {
    if (e.code === 'Space') {
      e.preventDefault();
      triggerPuff();
    } else if (e.key === 'r' || e.key === 'R') {
      resetSimulation();
    }
  });

  window.addEventListener('resize', resize);

  // Init
  resize();
  loadLevel(0);
  requestAnimationFrame(loop);
})();
