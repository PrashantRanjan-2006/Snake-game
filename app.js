"use strict";

const canvas = document.querySelector("#game-board");
const context = canvas.getContext("2d");
const stage = document.querySelector("#game-stage");
const overlay = document.querySelector("#overlay");
const menuPanel = document.querySelector("#menu-panel");
const pausePanel = document.querySelector("#pause-panel");
const gameOverPanel = document.querySelector("#game-over-panel");
const scoreLabel = document.querySelector("#score");
const levelLabel = document.querySelector("#level");
const highScoreLabel = document.querySelector("#high-score");
const finalScoreLabel = document.querySelector("#final-score");
const pauseButton = document.querySelector("#pause-button");
const fullscreenButton = document.querySelector("#fullscreen-button");
const notice = document.querySelector("#notice");
const game = new SnakeGame();
const cellSize = 20;
const highScoreKey = "neon-snake-high-score";
const keyDirections = {
  ArrowUp: "UP",
  w: "UP",
  W: "UP",
  ArrowDown: "DOWN",
  s: "DOWN",
  S: "DOWN",
  ArrowLeft: "LEFT",
  a: "LEFT",
  A: "LEFT",
  ArrowRight: "RIGHT",
  d: "RIGHT",
  D: "RIGHT",
};

let highScore = loadHighScore();
let lastFrame = 0;
let accumulator = 0;
let swipeStart = null;

highScoreLabel.textContent = String(highScore);

function loadHighScore() {
  try {
    const stored = Number(window.localStorage.getItem(highScoreKey));
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  } catch (error) {
    console.warn("Could not read the saved high score.", error);
    return 0;
  }
}

function saveHighScore() {
  try {
    window.localStorage.setItem(highScoreKey, String(highScore));
  } catch (error) {
    console.warn("Could not save the high score in this browser.", error);
    notice.textContent = "Your score is saved for this session, but browser storage is unavailable.";
  }
}

function updateBestScore() {
  if (game.score <= highScore) return;
  highScore = game.score;
  highScoreLabel.textContent = String(highScore);
  saveHighScore();
}

function setOverlay(panel) {
  overlay.hidden = panel === null;
  for (const candidate of [menuPanel, pausePanel, gameOverPanel]) {
    candidate.hidden = candidate !== panel;
  }
}

function syncInterface() {
  scoreLabel.textContent = String(game.score);
  levelLabel.textContent = String(game.level).padStart(2, "0");
  pauseButton.disabled = game.state !== "running" && game.state !== "paused";
  pauseButton.setAttribute("aria-label", game.state === "paused" ? "Resume game" : "Pause game");
  pauseButton.title = game.state === "paused" ? "Resume (P)" : "Pause (P)";

  if (game.state === "menu") setOverlay(menuPanel);
  else if (game.state === "paused") setOverlay(pausePanel);
  else if (game.state === "gameover" || game.state === "won") {
    finalScoreLabel.textContent = String(game.score);
    gameOverPanel.querySelector(".eyebrow").lastChild.textContent =
      game.state === "won" ? " BOARD CLEARED" : " RUN COMPLETE";
    gameOverPanel.querySelector("h2").textContent = game.state === "won" ? "YOU WIN!" : "GAME OVER";
    setOverlay(gameOverPanel);
  } else setOverlay(null);
}

function startGame() {
  game.start();
  accumulator = 0;
  notice.textContent = "";
  syncInterface();
}

function togglePause() {
  game.togglePause();
  accumulator = 0;
  syncInterface();
}

function drawBackground() {
  context.fillStyle = "#0a101b";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(120, 151, 171, 0.075)";
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 0; x <= canvas.width; x += cellSize) {
    context.moveTo(x + 0.5, 0);
    context.lineTo(x + 0.5, canvas.height);
  }
  for (let y = 0; y <= canvas.height; y += cellSize) {
    context.moveTo(0, y + 0.5);
    context.lineTo(canvas.width, y + 0.5);
  }
  context.stroke();
}

function drawFood(timestamp) {
  if (!game.food) return;
  const pulse = 1 + Math.sin(timestamp / 150) * 1.4;
  const centerX = game.food.x * cellSize + cellSize / 2;
  const centerY = game.food.y * cellSize + cellSize / 2;
  context.save();
  context.shadowColor = "#ffe66d";
  context.shadowBlur = 18;
  context.fillStyle = "#ffe66d";
  context.beginPath();
  context.arc(centerX, centerY, 6 + pulse, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawSnake() {
  game.snake.forEach((segment, index) => {
    const x = segment.x * cellSize + 2;
    const y = segment.y * cellSize + 2;
    const size = cellSize - 4;
    context.save();
    context.fillStyle = index === 0 ? "#70f6b2" : `hsl(151 76% ${Math.max(28, 62 - index * 0.48)}%)`;
    if (index === 0) {
      context.shadowColor = "#70f6b2";
      context.shadowBlur = 14;
    }
    context.beginPath();
    context.roundRect(x, y, size, size, index === 0 ? 6 : 5);
    context.fill();
    context.restore();
  });
  drawEyes();
}

function drawEyes() {
  const head = game.snake[0];
  if (!head) return;
  const centerX = head.x * cellSize + cellSize / 2;
  const centerY = head.y * cellSize + cellSize / 2;
  const vector = SnakeGame.directions[game.direction];
  const perpendicular = { x: -vector.y, y: vector.x };
  const forwardOffset = { x: vector.x * 4, y: vector.y * 4 };
  context.fillStyle = "#10251d";
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(
      centerX + forwardOffset.x + perpendicular.x * side * 4,
      centerY + forwardOffset.y + perpendicular.y * side * 4,
      1.7,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

function render(timestamp) {
  drawBackground();
  drawFood(timestamp);
  drawSnake();
}

function frame(timestamp) {
  const elapsed = Math.min((timestamp - lastFrame) / 1000 || 0, 0.1);
  lastFrame = timestamp;

  if (game.state === "running") {
    accumulator += elapsed;
    const stepDuration = 1 / game.speed;
    while (accumulator >= stepDuration && game.state === "running") {
      accumulator -= stepDuration;
      if (game.step() === "eat") {
        updateBestScore();
        syncInterface();
      } else if (game.state !== "running") syncInterface();
    }
  }

  render(timestamp);
  window.requestAnimationFrame(frame);
}

function setDirection(direction) {
  game.setDirection(direction);
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch (error) {
    console.error("Could not change fullscreen mode.", error);
    notice.textContent = "Fullscreen is not available in this browser.";
  }
}

document.querySelector("#start-button").addEventListener("click", startGame);
document.querySelector("#restart-button").addEventListener("click", startGame);
document.querySelector("#resume-button").addEventListener("click", togglePause);
document.querySelector("#menu-button").addEventListener("click", () => {
  game.toMenu();
  syncInterface();
});
document.querySelector("#game-over-menu-button").addEventListener("click", () => {
  game.toMenu();
  syncInterface();
});
pauseButton.addEventListener("click", togglePause);
fullscreenButton.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", () => {
  const isFullscreen = Boolean(document.fullscreenElement);
  fullscreenButton.setAttribute("aria-label", isFullscreen ? "Exit fullscreen" : "Enter fullscreen");
  fullscreenButton.title = isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)";
});
document.addEventListener("keydown", (event) => {
  const direction = keyDirections[event.key];
  if (direction) {
    event.preventDefault();
    setDirection(direction);
    return;
  }

  if (event.key === "p" || event.key === "P" || event.key === " ") {
    if (game.state === "running" || game.state === "paused") {
      event.preventDefault();
      togglePause();
    }
  } else if (event.key === "Escape" && game.state !== "menu") {
    game.toMenu();
    syncInterface();
  } else if ((event.key === "f" || event.key === "F" || event.key === "F11") && !event.repeat) {
    if (event.key === "F11") event.preventDefault();
    toggleFullscreen();
  } else if (event.key === "Enter" && game.state === "menu") startGame();
  else if (event.key === "Enter" && (game.state === "gameover" || game.state === "won")) startGame();
});

document.querySelectorAll("[data-direction]").forEach((button) => {
  button.addEventListener("click", () => setDirection(button.dataset.direction));
});

canvas.addEventListener("pointerdown", (event) => {
  swipeStart = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener("pointerup", (event) => {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
  setDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "RIGHT" : "LEFT") : (dy > 0 ? "DOWN" : "UP"));
});
canvas.addEventListener("pointercancel", () => {
  swipeStart = null;
});

syncInterface();
window.requestAnimationFrame(frame);
