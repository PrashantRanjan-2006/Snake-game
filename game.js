(() => {
  const GRID_COLS = 30;
  const GRID_ROWS = 20;
  const CELL_SIZE = 30; // 900 x 600 logical canvas
  const HIGHSCORE_KEY = "snakegame11_highscore";

  const DIRECTIONS = {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 }
  };

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("score-value");
  const highscoreEl = document.getElementById("highscore-value");
  const levelEl = document.getElementById("level-value");
  const speedEl = document.getElementById("speed-value");
  const menuHighscoreEl = document.getElementById("menu-highscore-value");
  const finalScoreEl = document.getElementById("final-score-value");
  const finalHighscoreEl = document.getElementById("final-highscore-value");
  const newHighscoreBadge = document.getElementById("new-highscore-badge");

  const menuOverlay = document.getElementById("menu-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");

  const startBtn = document.getElementById("start-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseMenuBtn = document.getElementById("pause-menu-btn");
  const restartBtn = document.getElementById("restart-btn");
  const gameoverMenuBtn = document.getElementById("gameover-menu-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");

  let state = "MENU"; // MENU | PLAYING | PAUSED | GAME_OVER
  let snake = [];
  let direction = DIRECTIONS.RIGHT;
  let directionQueue = [];
  let food = { x: 15, y: 10 };
  let particles = [];
  let score = 0;
  let highScore = loadHighScore();
  let level = 1;
  let speedFps = 10;
  let lastFrameTime = 0;
  let moveAccumulator = 0;
  let animClock = 0;

  function loadHighScore() {
    try {
      const saved = parseInt(localStorage.getItem(HIGHSCORE_KEY) || "0", 10);
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  }

  function saveHighScore(value) {
    try {
      localStorage.setItem(HIGHSCORE_KEY, String(value));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    highscoreEl.textContent = String(highScore);
    menuHighscoreEl.textContent = String(highScore);
    levelEl.textContent = String(level);
    speedEl.textContent = `${speedFps} FPS`;
    pauseBtn.textContent = state === "PAUSED" ? "Resume" : "Pause";
  }

  function setOverlay(activeState) {
    menuOverlay.classList.toggle("active", activeState === "MENU");
    pauseOverlay.classList.toggle("active", activeState === "PAUSED");
    gameoverOverlay.classList.toggle("active", activeState === "GAME_OVER");
  }

  function spawnFood() {
    const occupied = new Set(snake.map((seg) => `${seg.x},${seg.y}`));
    const freeCells = [];
    for (let x = 0; x < GRID_COLS; x++) {
      for (let y = 0; y < GRID_ROWS; y++) {
        if (!occupied.has(`${x},${y}`)) {
          freeCells.push({ x, y });
        }
      }
    }
    if (freeCells.length === 0) return;
    food = freeCells[Math.floor(Math.random() * freeCells.length)];
  }

  function spawnParticles(gridX, gridY, color) {
    const cx = gridX * CELL_SIZE + CELL_SIZE / 2;
    const cy = gridY * CELL_SIZE + CELL_SIZE / 2;
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.35;
      const speed = 70 + Math.random() * 140;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 2.5 + Math.random() * 3,
        color
      });
    }
  }

  function resetGame() {
    const startX = Math.floor(GRID_COLS / 2);
    const startY = Math.floor(GRID_ROWS / 2);
    snake = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY }
    ];
    direction = DIRECTIONS.RIGHT;
    directionQueue = [];
    particles = [];
    score = 0;
    level = 1;
    speedFps = 10;
    moveAccumulator = 0;
    spawnFood();
    updateHud();
  }

  function startGame() {
    resetGame();
    state = "PLAYING";
    setOverlay(state);
    updateHud();
  }

  function togglePause() {
    if (state === "PLAYING") {
      state = "PAUSED";
      setOverlay(state);
      updateHud();
    } else if (state === "PAUSED") {
      state = "PLAYING";
      setOverlay(state);
      updateHud();
    }
  }

  function goToMenu() {
    state = "MENU";
    setOverlay(state);
    updateHud();
  }

  function triggerGameOver() {
    state = "GAME_OVER";
    let isNewRecord = false;
    if (score > highScore) {
      highScore = score;
      saveHighScore(highScore);
      isNewRecord = true;
    }
    finalScoreEl.textContent = String(score);
    finalHighscoreEl.textContent = String(highScore);
    newHighscoreBadge.classList.toggle("hidden", !isNewRecord);
    setOverlay(state);
    updateHud();
  }

  function queueDirection(nextDir) {
    if (state !== "PLAYING") return;
    const lastPlanned = directionQueue.length > 0
      ? directionQueue[directionQueue.length - 1]
      : direction;

    // Prevent reversing directly into self or queueing duplicate directions
    if (nextDir.x + lastPlanned.x === 0 && nextDir.y + lastPlanned.y === 0) return;
    if (nextDir.x === lastPlanned.x && nextDir.y === lastPlanned.y) return;
    if (directionQueue.length < 3) {
      directionQueue.push(nextDir);
    }
  }

  function stepSnake() {
    if (directionQueue.length > 0) {
      direction = directionQueue.shift();
    }

    const head = snake[0];
    const nextHead = {
      x: head.x + direction.x,
      y: head.y + direction.y
    };

    // Wall collision
    if (
      nextHead.x < 0 ||
      nextHead.x >= GRID_COLS ||
      nextHead.y < 0 ||
      nextHead.y >= GRID_ROWS
    ) {
      spawnParticles(head.x, head.y, "#ff007f");
      triggerGameOver();
      return;
    }

    const ateFood = nextHead.x === food.x && nextHead.y === food.y;
    const bodyToCheck = ateFood ? snake : snake.slice(0, -1);

    // Self collision
    if (bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
      spawnParticles(nextHead.x, nextHead.y, "#ff007f");
      triggerGameOver();
      return;
    }

    snake.unshift(nextHead);

    if (ateFood) {
      score += 10;
      level = Math.min(15, Math.floor(score / 50) + 1);
      speedFps = Math.min(25, 10 + (level - 1));
      if (score > highScore) {
        highScore = score;
        saveHighScore(highScore);
      }
      spawnParticles(food.x, food.y, "#ffff00");
      spawnFood();
      updateHud();
    } else {
      snake.pop();
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function drawGrid() {
    ctx.fillStyle = "#0f0f23";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#282850";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= GRID_COLS; x++) {
      const px = x * CELL_SIZE + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, canvas.height);
    }
    for (let y = 0; y <= GRID_ROWS; y++) {
      const py = y * CELL_SIZE + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(canvas.width, py);
    }
    ctx.stroke();
  }

  function drawFood() {
    const cx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const cy = food.y * CELL_SIZE + CELL_SIZE / 2;
    const pulse = 1 + Math.sin(animClock * 6) * 0.14;
    const radius = (CELL_SIZE * 0.34) * pulse;

    ctx.save();
    ctx.shadowColor = "#ffff00";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#ffff00";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffb800";
    ctx.stroke();
    ctx.restore();
  }

  function drawSnake() {
    const total = snake.length;
    for (let i = total - 1; i >= 0; i--) {
      const seg = snake[i];
      const x = seg.x * CELL_SIZE + 2;
      const y = seg.y * CELL_SIZE + 2;
      const size = CELL_SIZE - 4;
      const ratio = 1 - i / Math.max(total, 1);

      ctx.save();
      if (i === 0) {
        ctx.fillStyle = "#00ff96";
        ctx.shadowColor = "#00ff96";
        ctx.shadowBlur = 14;
      } else {
        const g = Math.round(140 + ratio * 115);
        const b = Math.round(255 - ratio * 80);
        ctx.fillStyle = `rgb(0, ${g}, ${b})`;
      }

      ctx.beginPath();
      ctx.roundRect(x, y, size, size, 7);
      ctx.fill();
      ctx.restore();

      if (i === 0) {
        drawSnakeEyes(seg);
      }
    }
  }

  function drawSnakeEyes(head) {
    const cx = head.x * CELL_SIZE + CELL_SIZE / 2;
    const cy = head.y * CELL_SIZE + CELL_SIZE / 2;
    const forward = 5;
    const side = 5;

    let eye1 = { x: cx + forward, y: cy - side };
    let eye2 = { x: cx + forward, y: cy + side };

    if (direction === DIRECTIONS.LEFT) {
      eye1 = { x: cx - forward, y: cy - side };
      eye2 = { x: cx - forward, y: cy + side };
    } else if (direction === DIRECTIONS.UP) {
      eye1 = { x: cx - side, y: cy - forward };
      eye2 = { x: cx + side, y: cy - forward };
    } else if (direction === DIRECTIONS.DOWN) {
      eye1 = { x: cx - side, y: cy + forward };
      eye2 = { x: cx + side, y: cy + forward };
    }

    ctx.fillStyle = "#0a0a14";
    ctx.beginPath();
    ctx.arc(eye1.x, eye1.y, 3, 0, Math.PI * 2);
    ctx.arc(eye2.x, eye2.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function loop(timestamp) {
    if (!lastFrameTime) lastFrameTime = timestamp;
    const dt = Math.min(0.1, (timestamp - lastFrameTime) / 1000);
    lastFrameTime = timestamp;
    animClock += dt;

    if (state === "PLAYING") {
      moveAccumulator += dt;
      const stepInterval = 1 / speedFps;
      while (moveAccumulator >= stepInterval && state === "PLAYING") {
        moveAccumulator -= stepInterval;
        stepSnake();
      }
    }

    updateParticles(dt);
    drawGrid();
    drawFood();
    drawSnake();
    drawParticles();

    requestAnimationFrame(loop);
  }

  function toggleFullscreen() {
    const target = document.documentElement;
    if (!document.fullscreenElement) {
      target.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Keyboard Controls
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }

    if (key === "arrowup" || key === "w") queueDirection(DIRECTIONS.UP);
    else if (key === "arrowdown" || key === "s") queueDirection(DIRECTIONS.DOWN);
    else if (key === "arrowleft" || key === "a") queueDirection(DIRECTIONS.LEFT);
    else if (key === "arrowright" || key === "d") queueDirection(DIRECTIONS.RIGHT);
    else if (key === "p" || key === " ") togglePause();
    else if (key === "escape") goToMenu();
    else if (key === "f" || key === "f11") {
      event.preventDefault();
      toggleFullscreen();
    } else if (key === "enter") {
      if (state === "MENU" || state === "GAME_OVER") startGame();
    }
  });

  // Button Bindings
  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  resumeBtn.addEventListener("click", togglePause);
  pauseMenuBtn.addEventListener("click", goToMenu);
  restartBtn.addEventListener("click", startGame);
  gameoverMenuBtn.addEventListener("click", goToMenu);
  fullscreenBtn.addEventListener("click", toggleFullscreen);

  // Touch D-Pad Controls
  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dir = DIRECTIONS[btn.dataset.dir];
      if (dir) queueDirection(dir);
    });
  });

  resetGame();
  setOverlay("MENU");
  requestAnimationFrame(loop);
})();
