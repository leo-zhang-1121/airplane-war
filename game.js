(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const elScore = document.getElementById('score');
  const elLives = document.getElementById('lives');
  const elLevel = document.getElementById('level');

  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayText = document.getElementById('overlayText');
  const restartBtn = document.getElementById('restartBtn');

  const W = canvas.width;
  const H = canvas.height;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d',' ','r'].includes(k)) {
      e.preventDefault();
    }
    keys.add(k);

    if (k === 'r' && state.gameOver) {
      reset();
      start();
    }
  }, { passive: false });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  restartBtn.addEventListener('click', () => {
    reset();
    start();
  });

  // --- Game objects ---
  const player = {
    x: W / 2,
    y: H - 90,
    r: 18,
    speed: 420,
    fireCooldown: 0,
    fireRate: 0.14, // seconds
    invuln: 0,
  };

  /** @type {{x:number,y:number,vx:number,vy:number,r:number}[]} */
  let bullets = [];
  /** @type {{x:number,y:number,vx:number,vy:number,r:number,hp:number,score:number}[]} */
  let enemies = [];
  /** @type {{x:number,y:number,vx:number,vy:number,life:number}[]} */
  let sparks = [];

  const stars = Array.from({ length: 140 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    s: 0.5 + Math.random() * 1.8,
    v: 15 + Math.random() * 90,
  }));

  const state = {
    running: false,
    gameOver: false,
    t: 0,
    score: 0,
    lives: 3,
    level: 1,
    spawnTimer: 0,
    spawnEvery: 1.0,
  };

  function setOverlay(show, title = 'Game Over', text = '') {
    overlay.hidden = !show;
    overlayTitle.textContent = title;
    overlayText.textContent = text;
  }

  function reset() {
    state.running = false;
    state.gameOver = false;
    state.t = 0;
    state.score = 0;
    state.lives = 3;
    state.level = 1;
    state.spawnTimer = 0;
    state.spawnEvery = 1.0;

    player.x = W / 2;
    player.y = H - 90;
    player.fireCooldown = 0;
    player.invuln = 0;

    bullets = [];
    enemies = [];
    sparks = [];

    setOverlay(false);
    syncHud();
  }

  function syncHud() {
    elScore.textContent = String(state.score);
    elLives.textContent = String(state.lives);
    elLevel.textContent = String(state.level);
  }

  function start() {
    state.running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function difficulty() {
    // Increase level every 400 score.
    state.level = 1 + Math.floor(state.score / 400);

    // Spawn faster as level increases.
    const base = 1.05;
    const min = 0.28;
    state.spawnEvery = Math.max(min, base - (state.level - 1) * 0.07);
  }

  function shoot() {
    bullets.push({
      x: player.x,
      y: player.y - player.r - 6,
      vx: 0,
      vy: -780,
      r: 4,
    });
  }

  function spawnEnemy() {
    const level = state.level;

    // Enemy types scale with level.
    const roll = Math.random();
    let r = 16;
    let hp = 1;
    let score = 10;
    let speed = 140 + level * 12;

    if (roll > 0.82) {
      r = 26;
      hp = 3;
      score = 40;
      speed = 95 + level * 10;
    } else if (roll > 0.55) {
      r = 20;
      hp = 2;
      score = 20;
      speed = 120 + level * 11;
    }

    const x = r + Math.random() * (W - 2 * r);
    const y = -r - 10;

    // Gentle drift.
    const vx = (Math.random() * 2 - 1) * (30 + level * 2);
    const vy = speed;

    enemies.push({ x, y, vx, vy, r, hp, score });
  }

  function burst(x, y, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 320;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.25 + Math.random() * 0.35,
      });
    }
  }

  function circleHit(ax, ay, ar, bx, by, br) {
    const dx = ax - bx;
    const dy = ay - by;
    const rr = ar + br;
    return dx * dx + dy * dy <= rr * rr;
  }

  function endGame() {
    state.running = false;
    state.gameOver = true;
    setOverlay(true, 'Game Over', `Final score: ${state.score}`);
  }

  // --- Update / Render ---
  let last = performance.now();

  function update(dt) {
    state.t += dt;

    // Background stars
    for (const st of stars) {
      st.y += st.v * dt;
      if (st.y > H + 5) {
        st.y = -5;
        st.x = Math.random() * W;
      }
    }

    if (player.invuln > 0) player.invuln -= dt;
    if (player.fireCooldown > 0) player.fireCooldown -= dt;

    // Movement
    let mx = 0, my = 0;
    if (keys.has('arrowleft') || keys.has('a')) mx -= 1;
    if (keys.has('arrowright') || keys.has('d')) mx += 1;
    if (keys.has('arrowup') || keys.has('w')) my -= 1;
    if (keys.has('arrowdown') || keys.has('s')) my += 1;

    if (mx !== 0 || my !== 0) {
      const mag = Math.hypot(mx, my) || 1;
      mx /= mag;
      my /= mag;
      player.x += mx * player.speed * dt;
      player.y += my * player.speed * dt;
    }

    player.x = clamp(player.x, player.r, W - player.r);
    player.y = clamp(player.y, player.r, H - player.r);

    // Shooting
    if ((keys.has(' ') || keys.has('space')) && player.fireCooldown <= 0) {
      shoot();
      player.fireCooldown = player.fireRate;
    }

    // Difficulty
    difficulty();

    // Spawning
    state.spawnTimer += dt;
    while (state.spawnTimer >= state.spawnEvery) {
      state.spawnTimer -= state.spawnEvery;
      spawnEnemy();
    }

    // Update bullets
    for (const b of bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    bullets = bullets.filter(b => b.y > -30 && b.y < H + 30);

    // Update enemies
    for (const e of enemies) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Bounce a bit off walls
      if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); }
      if (e.x > W - e.r) { e.x = W - e.r; e.vx = -Math.abs(e.vx); }
    }
    enemies = enemies.filter(e => e.y < H + 80);

    // Update sparks
    for (const p of sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.001, dt); // strong damping
      p.vy *= Math.pow(0.001, dt);
      p.life -= dt;
    }
    sparks = sparks.filter(p => p.life > 0);

    // Bullet-enemy collisions
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (circleHit(e.x, e.y, e.r, b.x, b.y, b.r)) {
          bullets.splice(j, 1);
          e.hp -= 1;
          burst(b.x, b.y, 7);
          if (e.hp <= 0) {
            state.score += e.score;
            burst(e.x, e.y, 18);
            enemies.splice(i, 1);
          }
          syncHud();
          break;
        }
      }
    }

    // Enemy-player collisions
    if (player.invuln <= 0) {
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (circleHit(e.x, e.y, e.r, player.x, player.y, player.r)) {
          enemies.splice(i, 1);
          state.lives -= 1;
          player.invuln = 1.2;
          burst(player.x, player.y, 26);
          syncHud();

          if (state.lives <= 0) {
            endGame();
          }
          break;
        }
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Stars
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const st of stars) {
      ctx.globalAlpha = 0.22 + st.s * 0.22;
      ctx.fillRect(st.x, st.y, st.s, st.s);
    }
    ctx.globalAlpha = 1;

    // Subtle horizon glow
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(98,208,255,0.08)');
    g.addColorStop(0.4, 'rgba(98,208,255,0.00)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Bullets
    ctx.fillStyle = '#62d0ff';
    for (const b of bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const e of enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.hp >= 3 ? '#ff5f7a' : e.hp === 2 ? '#ffbf5f' : '#c8f7ff';
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Player
    ctx.save();
    ctx.translate(player.x, player.y);

    // Flicker when invulnerable
    if (player.invuln > 0) {
      const blink = Math.floor(state.t * 16) % 2 === 0;
      ctx.globalAlpha = blink ? 0.25 : 1.0;
    }

    // Draw a triangle ship
    ctx.fillStyle = 'rgba(98,208,255,0.95)';
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -player.r - 6);
    ctx.lineTo(player.r, player.r + 6);
    ctx.lineTo(0, player.r - 2);
    ctx.lineTo(-player.r, player.r + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // cockpit
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, -4, 6, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.globalAlpha = 1;

    // Sparks
    for (const p of sparks) {
      ctx.globalAlpha = clamp(p.life * 2.2, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(p.x, p.y, 2, 2);
    }
    ctx.globalAlpha = 1;

    // Border vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function frame(now) {
    if (!state.running) return;
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;

    update(dt);
    draw();

    if (state.running) requestAnimationFrame(frame);
  }

  // Boot
  reset();
  start();
})();
