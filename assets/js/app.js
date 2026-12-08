const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.4/full/";
const STORAGE_KEY = "pysnake_data_v1";

const SNAKE_THEMES = {
  emerald: { head: "#34d399", body: "#10b981", glow: "rgba(16, 185, 129, 0.55)" },
  cyan: { head: "#67e8f9", body: "#06b6d4", glow: "rgba(6, 182, 212, 0.55)" },
  amber: { head: "#fcd34d", body: "#f59e0b", glow: "rgba(245, 158, 11, 0.55)" },
  violet: { head: "#c4b5fd", body: "#8b5cf6", glow: "rgba(139, 92, 246, 0.55)" },
};

const BOARD_THEMES = {
  obsidian: { bg: "#070d1a", grid: "rgba(148, 163, 184, 0.07)" },
  midnight: { bg: "#03050a", grid: "rgba(255, 255, 255, 0.05)" },
  cyber: { bg: "#08121e", grid: "rgba(16, 185, 129, 0.11)" },
};

const MODE_LABELS = {
  classic: "Classic",
  endless: "Endless",
  survival: "Survival",
  time_attack: "Time Attack",
};

const DIFFICULTY_LABELS = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
  expert: "Expert",
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  _ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _playTone(freq, duration, type = "sine", volume = 0.12, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this._playTone(520, 0.05, "triangle", 0.06);
  }

  playEat() {
    this._playTone(540, 0.08, "sine", 0.11, 0);
    this._playTone(760, 0.1, "sine", 0.11, 0.05);
  }

  playPowerUp() {
    this._playTone(620, 0.09, "triangle", 0.12, 0);
    this._playTone(880, 0.11, "triangle", 0.12, 0.06);
    this._playTone(1140, 0.14, "sine", 0.12, 0.12);
  }

  playLevelUp() {
    this._playTone(440, 0.09, "triangle", 0.1, 0);
    this._playTone(554, 0.09, "triangle", 0.1, 0.07);
    this._playTone(659, 0.14, "triangle", 0.12, 0.14);
  }

  playGameOver() {
    this._playTone(340, 0.14, "sawtooth", 0.09, 0);
    this._playTone(250, 0.16, "sawtooth", 0.09, 0.12);
    this._playTone(170, 0.28, "sawtooth", 0.08, 0.26);
  }

  playHighScore() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._playTone(n, 0.14, "triangle", 0.12, idx * 0.08);
    });
  }
}

class SnakeApp {
  constructor() {
    this.pyodide = null;
    this.sound = new SoundEngine();
    this.rafId = null;
    this.lastFrameTime = 0;
    this.touchStart = null;
    this.lastStatus = "idle";
    this.highScoreCelebratedThisRun = false;

    this.storage = this._loadStorage();
    this.sound.setEnabled(this.storage.settings.soundEnabled);

    this._cacheElements();
    this._syncSettingsUI();
    this._bindEvents();
    this._initPyodide();
  }

  _defaultStorage() {
    return {
      highScores: {},
      gamesPlayed: 0,
      settings: {
        mode: "classic",
        difficulty: "medium",
        snakeColor: "emerald",
        boardTheme: "obsidian",
        powerUpsEnabled: true,
        soundEnabled: true,
        showGrid: true,
      },
    };
  }

  _loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultStorage();
      const parsed = JSON.parse(raw);
      const defaults = this._defaultStorage();
      return {
        highScores: parsed.highScores || {},
        gamesPlayed: Number(parsed.gamesPlayed) || 0,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
    } catch {
      return this._defaultStorage();
    }
  }

  _saveStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.storage));
    } catch {
      // Ignore storage quota errors
    }
  }

  _scoreKey(mode = this.storage.settings.mode, difficulty = this.storage.settings.difficulty) {
    return `${mode}_${difficulty}`;
  }

  _getHighScore() {
    return this.storage.highScores[this._scoreKey()] || 0;
  }

  _updateHighScore(score) {
    const key = this._scoreKey();
    const prev = this.storage.highScores[key] || 0;
    if (score > prev) {
      this.storage.highScores[key] = score;
      this._saveStorage();
      return true;
    }
    return false;
  }

  _cacheElements() {
    this.el = {
      loadingOverlay: document.getElementById("loadingOverlay"),
      loadingMessage: document.getElementById("loadingMessage"),
      loadingBar: document.getElementById("loadingBar"),
      retryLoadBtn: document.getElementById("retryLoadBtn"),

      gameStage: document.getElementById("gameStage"),
      canvas: document.getElementById("gameCanvas"),
      ctx: document.getElementById("gameCanvas").getContext("2d"),

      scoreValue: document.getElementById("scoreValue"),
      highScoreValue: document.getElementById("highScoreValue"),
      levelValue: document.getElementById("levelValue"),
      timerLabel: document.getElementById("timerLabel"),
      timerValue: document.getElementById("timerValue"),
      activeEffectsBar: document.getElementById("activeEffectsBar"),

      statFood: document.getElementById("statFood"),
      statLength: document.getElementById("statLength"),
      statDifficulty: document.getElementById("statDifficulty"),
      statMode: document.getElementById("statMode"),
      statGamesPlayed: document.getElementById("statGamesPlayed"),

      menuOverlay: document.getElementById("menuOverlay"),
      pauseOverlay: document.getElementById("pauseOverlay"),
      gameOverOverlay: document.getElementById("gameOverOverlay"),

      quickModeSelect: document.getElementById("quickModeSelect"),
      quickDifficultySelect: document.getElementById("quickDifficultySelect"),
      overlayStartBtn: document.getElementById("overlayStartBtn"),
      overlayResumeBtn: document.getElementById("overlayResumeBtn"),
      overlayRestartFromPauseBtn: document.getElementById("overlayRestartFromPauseBtn"),
      overlayMenuFromPauseBtn: document.getElementById("overlayMenuFromPauseBtn"),

      newHighScoreBadge: document.getElementById("newHighScoreBadge"),
      gameOverTitle: document.getElementById("gameOverTitle"),
      gameOverReason: document.getElementById("gameOverReason"),
      finalScoreValue: document.getElementById("finalScoreValue"),
      finalHighScoreValue: document.getElementById("finalHighScoreValue"),
      finalFoodValue: document.getElementById("finalFoodValue"),
      finalTimeValue: document.getElementById("finalTimeValue"),
      playAgainBtn: document.getElementById("playAgainBtn"),
      mainMenuBtn: document.getElementById("mainMenuBtn"),

      startBtn: document.getElementById("startBtn"),
      pauseBtn: document.getElementById("pauseBtn"),
      resumeBtn: document.getElementById("resumeBtn"),
      restartBtn: document.getElementById("restartBtn"),
      fullscreenBtn: document.getElementById("fullscreenBtn"),

      howToPlayBtn: document.getElementById("howToPlayBtn"),
      settingsBtn: document.getElementById("settingsBtn"),
      soundToggleBtn: document.getElementById("soundToggleBtn"),
      soundOnIcon: document.getElementById("soundOnIcon"),
      soundOffIcon: document.getElementById("soundOffIcon"),

      howToPlayModal: document.getElementById("howToPlayModal"),
      settingsModal: document.getElementById("settingsModal"),

      settingDifficulty: document.getElementById("settingDifficulty"),
      settingMode: document.getElementById("settingMode"),
      settingSnakeColor: document.getElementById("settingSnakeColor"),
      settingBoardTheme: document.getElementById("settingBoardTheme"),
      settingPowerUps: document.getElementById("settingPowerUps"),
      settingSound: document.getElementById("settingSound"),
      settingGrid: document.getElementById("settingGrid"),
      saveSettingsBtn: document.getElementById("saveSettingsBtn"),
    };
  }

  _syncSettingsUI() {
    const s = this.storage.settings;
    this.el.quickModeSelect.value = s.mode;
    this.el.quickDifficultySelect.value = s.difficulty;
    this.el.settingMode.value = s.mode;
    this.el.settingDifficulty.value = s.difficulty;
    this.el.settingSnakeColor.value = s.snakeColor;
    this.el.settingBoardTheme.value = s.boardTheme;
    this.el.settingPowerUps.checked = s.powerUpsEnabled;
    this.el.settingSound.checked = s.soundEnabled;
    this.el.settingGrid.checked = s.showGrid;
    this._updateSoundIcon();
  }

  _updateSoundIcon() {
    const enabled = this.storage.settings.soundEnabled;
    this.el.soundOnIcon.classList.toggle("hidden", !enabled);
    this.el.soundOffIcon.classList.toggle("hidden", enabled);
    this.el.soundToggleBtn.setAttribute("aria-pressed", String(enabled));
    this.el.soundToggleBtn.title = enabled ? "Sound On" : "Sound Muted";
  }

  async _initPyodide() {
    this.el.retryLoadBtn.classList.add("hidden");
    this.el.loadingBar.style.width = "35%";
    this.el.loadingMessage.textContent = "Loading Pyodide runtime in your browser...";

    try {
      if (typeof window.loadPyodide !== "function") {
        throw new Error("Pyodide loader script failed to load.");
      }

      this.pyodide = await window.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      this.el.loadingBar.style.width = "75%";
      this.el.loadingMessage.textContent = "Bootstrapping Python Snake engine...";

      const response = await fetch("./assets/python/snake.py", { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`Failed to fetch snake.py (${response.status})`);
      }
      const pythonSource = await response.text();
      await this.pyodide.runPythonAsync(pythonSource);

      const s = this.storage.settings;
      await this.pyodide.runPythonAsync(`
game = create_game(
    mode=${JSON.stringify(s.mode)},
    difficulty=${JSON.stringify(s.difficulty)},
    power_ups_enabled=${s.powerUpsEnabled ? "True" : "False"}
)
`);

      this.el.loadingBar.style.width = "100%";
      this.el.loadingOverlay.classList.add("hidden");
      this._renderFromPython();
      this._startLoop();
    } catch (err) {
      this.el.loadingMessage.textContent = `Initialization error: ${err.message}`;
      this.el.retryLoadBtn.classList.remove("hidden");
    }
  }

  _bindEvents() {
    this.el.retryLoadBtn.addEventListener("click", () => this._initPyodide());

    // Start / Pause / Resume / Restart
    const startAction = () => {
      this.sound.playClick();
      this._startGame();
    };
    const restartAction = () => {
      this.sound.playClick();
      this._restartGame();
    };
    const pauseAction = () => {
      this.sound.playClick();
      this._callPython("game.pause()");
      this._renderFromPython();
    };
    const resumeAction = () => {
      this.sound.playClick();
      this._callPython("game.resume()");
      this._renderFromPython();
    };
    const mainMenuAction = () => {
      this.sound.playClick();
      this._callPython("game.reset()");
      this._renderFromPython();
    };

    this.el.overlayStartBtn.addEventListener("click", startAction);
    this.el.startBtn.addEventListener("click", startAction);
    this.el.playAgainBtn.addEventListener("click", restartAction);
    this.el.restartBtn.addEventListener("click", restartAction);
    this.el.overlayRestartFromPauseBtn.addEventListener("click", restartAction);
    this.el.pauseBtn.addEventListener("click", pauseAction);
    this.el.resumeBtn.addEventListener("click", resumeAction);
    this.el.overlayResumeBtn.addEventListener("click", resumeAction);
    this.el.mainMenuBtn.addEventListener("click", mainMenuAction);
    this.el.overlayMenuFromPauseBtn.addEventListener("click", mainMenuAction);

    // Quick selectors on start overlay
    this.el.quickModeSelect.addEventListener("change", (e) => {
      this.storage.settings.mode = e.target.value;
      this.el.settingMode.value = e.target.value;
      this._applyPythonConfig();
    });
    this.el.quickDifficultySelect.addEventListener("change", (e) => {
      this.storage.settings.difficulty = e.target.value;
      this.el.settingDifficulty.value = e.target.value;
      this._applyPythonConfig();
    });

    // Sound toggle
    this.el.soundToggleBtn.addEventListener("click", () => {
      const next = !this.storage.settings.soundEnabled;
      this.storage.settings.soundEnabled = next;
      this.el.settingSound.checked = next;
      this.sound.setEnabled(next);
      this._updateSoundIcon();
      this._saveStorage();
      if (next) this.sound.playClick();
    });

    // Fullscreen
    this.el.fullscreenBtn.addEventListener("click", () => {
      this.sound.playClick();
      if (!document.fullscreenElement) {
        this.el.gameStage.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    // Modals
    this.el.howToPlayBtn.addEventListener("click", () => {
      this.sound.playClick();
      this._openModal(this.el.howToPlayModal);
    });
    this.el.settingsBtn.addEventListener("click", () => {
      this.sound.playClick();
      this._openModal(this.el.settingsModal);
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.sound.playClick();
        const targetId = btn.getAttribute("data-close-modal");
        document.getElementById(targetId)?.classList.add("hidden");
      });
    });

    [this.el.howToPlayModal, this.el.settingsModal].forEach((modal) => {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.classList.add("hidden");
      });
    });

    this.el.saveSettingsBtn.addEventListener("click", () => {
      this.sound.playClick();
      this.storage.settings = {
        mode: this.el.settingMode.value,
        difficulty: this.el.settingDifficulty.value,
        snakeColor: this.el.settingSnakeColor.value,
        boardTheme: this.el.settingBoardTheme.value,
        powerUpsEnabled: this.el.settingPowerUps.checked,
        soundEnabled: this.el.settingSound.checked,
        showGrid: this.el.settingGrid.checked,
      };
      this.sound.setEnabled(this.storage.settings.soundEnabled);
      this._syncSettingsUI();
      this._applyPythonConfig();
      this.el.settingsModal.classList.add("hidden");
    });

    // Keyboard controls
    window.addEventListener("keydown", (e) => this._handleKeyDown(e));

    // Mobile D-pad
    document.querySelectorAll(".dpad-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dir = btn.getAttribute("data-dir");
        if (dir) this._sendDirection(dir);
      });
    });

    // Touch swipe on canvas
    this.el.canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length > 0) {
          this.touchStart = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
        }
      },
      { passive: true }
    );

    this.el.canvas.addEventListener(
      "touchmove",
      (e) => {
        if (!this.touchStart || e.touches.length === 0) return;
        const dx = e.touches[0].clientX - this.touchStart.x;
        const dy = e.touches[0].clientY - this.touchStart.y;
        const threshold = 24;
        if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

        if (Math.abs(dx) > Math.abs(dy)) {
          this._sendDirection(dx > 0 ? "RIGHT" : "LEFT");
        } else {
          this._sendDirection(dy > 0 ? "DOWN" : "UP");
        }
        this.touchStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      },
      { passive: true }
    );

    this.el.canvas.addEventListener("touchend", () => {
      this.touchStart = null;
    });
  }

  _openModal(modalEl) {
    if (this.lastStatus === "playing") {
      this._callPython("game.pause()");
      this._renderFromPython();
    }
    modalEl.classList.remove("hidden");
  }

  _handleKeyDown(e) {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === "INPUT" || activeTag === "SELECT" || activeTag === "TEXTAREA") {
      return;
    }

    const keyMap = {
      ArrowUp: "UP",
      KeyW: "UP",
      ArrowDown: "DOWN",
      KeyS: "DOWN",
      ArrowLeft: "LEFT",
      KeyA: "LEFT",
      ArrowRight: "RIGHT",
      KeyD: "RIGHT",
    };

    if (keyMap[e.code]) {
      e.preventDefault();
      if (this.lastStatus === "idle") {
        this._startGame();
      }
      this._sendDirection(keyMap[e.code]);
      return;
    }

    if (e.code === "Space") {
      e.preventDefault();
      if (this.lastStatus === "idle") {
        this._startGame();
      } else if (this.lastStatus === "playing" || this.lastStatus === "paused") {
        this._callPython("game.toggle_pause()");
        this._renderFromPython();
      }
      return;
    }

    if (e.code === "Escape") {
      if (!this.el.howToPlayModal.classList.contains("hidden")) {
        this.el.howToPlayModal.classList.add("hidden");
        return;
      }
      if (!this.el.settingsModal.classList.contains("hidden")) {
        this.el.settingsModal.classList.add("hidden");
        return;
      }
      if (this.lastStatus === "playing") {
        this._callPython("game.pause()");
        this._renderFromPython();
      }
      return;
    }

    if (e.code === "KeyR") {
      e.preventDefault();
      this._restartGame();
    }
  }

  _callPython(code) {
    if (!this.pyodide) return null;
    return this.pyodide.runPython(code);
  }

  _applyPythonConfig() {
    this._saveStorage();
    if (!this.pyodide) return;
    const s = this.storage.settings;
    this._callPython(`
game.configure(
    mode=${JSON.stringify(s.mode)},
    difficulty=${JSON.stringify(s.difficulty)},
    power_ups_enabled=${s.powerUpsEnabled ? "True" : "False"}
)
`);
    this._renderFromPython();
  }

  _startGame() {
    if (!this.pyodide) return;
    this.highScoreCelebratedThisRun = false;
    this.storage.gamesPlayed += 1;
    this._saveStorage();
    this._callPython("game.start()");
    this._renderFromPython();
  }

  _restartGame() {
    if (!this.pyodide) return;
    this.highScoreCelebratedThisRun = false;
    this.storage.gamesPlayed += 1;
    this._saveStorage();
    this._callPython("game.restart()");
    this._renderFromPython();
  }

  _sendDirection(dir) {
    if (!this.pyodide) return;
    this._callPython(`game.set_direction(${JSON.stringify(dir)})`);
  }

  _startLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.25);
      this.lastFrameTime = now;

      if (this.pyodide) {
        const eventsJson = this._callPython(
          `import json; json.dumps(game.update(${dt.toFixed(5)}))`
        );
        const events = JSON.parse(eventsJson);
        this._handleGameEvents(events);
        this._renderFromPython(now);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _handleGameEvents(events) {
    for (const ev of events) {
      if (ev === "eat") this.sound.playEat();
      else if (ev === "power_up") this.sound.playPowerUp();
      else if (ev === "level_up") this.sound.playLevelUp();
      else if (ev === "game_over") this.sound.playGameOver();
      else if (ev === "victory") this.sound.playHighScore();
    }
  }

  _renderFromPython(now = performance.now()) {
    const stateJson = this._callPython("game.get_state_json()");
    if (!stateJson) return;
    const state = JSON.parse(stateJson);

    this._updateHUD(state);
    this._drawBoard(state, now);
  }

  _formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  _updateHUD(state) {
    const isNewBest = this._updateHighScore(state.score);
    if (isNewBest && state.score > 0 && !this.highScoreCelebratedThisRun) {
      this.highScoreCelebratedThisRun = true;
      if (state.status === "playing") {
        this.sound.playHighScore();
      }
    }

    const highScore = this._getHighScore();
    this.el.scoreValue.textContent = state.score;
    this.el.highScoreValue.textContent = highScore;
    this.el.levelValue.textContent = state.level;

    if (state.mode === "time_attack") {
      this.el.timerLabel.textContent = "Time Left";
      this.el.timerValue.textContent = this._formatTime(Math.ceil(state.time_remaining));
    } else {
      this.el.timerLabel.textContent = "Time";
      this.el.timerValue.textContent = this._formatTime(state.time_played);
    }

    // Active effects
    const effects = [];
    if (state.active_effects.slow_motion > 0) {
      effects.push(
        `<span class="effect-pill effect-slow">Slow Motion ${state.active_effects.slow_motion.toFixed(1)}s</span>`
      );
    }
    if (state.active_effects.double_points > 0) {
      effects.push(
        `<span class="effect-pill effect-double">2x Points ${state.active_effects.double_points.toFixed(1)}s</span>`
      );
    }
    if (effects.length > 0) {
      this.el.activeEffectsBar.innerHTML = effects.join("");
      this.el.activeEffectsBar.classList.remove("hidden");
    } else {
      this.el.activeEffectsBar.classList.add("hidden");
    }

    // Stats strip
    this.el.statFood.textContent = state.food_consumed;
    this.el.statLength.textContent = state.snake_length;
    this.el.statDifficulty.textContent = DIFFICULTY_LABELS[state.difficulty] || state.difficulty;
    this.el.statMode.textContent = MODE_LABELS[state.mode] || state.mode;
    this.el.statGamesPlayed.textContent = this.storage.gamesPlayed;

    // Overlays & Action Buttons
    const status = state.status;
    this.lastStatus = status;

    this.el.menuOverlay.classList.toggle("hidden", status !== "idle");
    this.el.pauseOverlay.classList.toggle("hidden", status !== "paused");
    const isEnded = status === "game_over" || status === "victory";
    this.el.gameOverOverlay.classList.toggle("hidden", !isEnded);

    this.el.startBtn.classList.toggle("hidden", status !== "idle");
    this.el.pauseBtn.classList.toggle("hidden", status !== "playing");
    this.el.resumeBtn.classList.toggle("hidden", status !== "paused");

    if (isEnded) {
      this.el.gameOverTitle.textContent = status === "victory" ? "Victory!" : "Game Over";
      this.el.gameOverReason.textContent = state.game_over_reason || "Run complete";
      this.el.finalScoreValue.textContent = state.score;
      this.el.finalHighScoreValue.textContent = highScore;
      this.el.finalFoodValue.textContent = state.food_consumed;
      this.el.finalTimeValue.textContent = this._formatTime(state.time_played);
      this.el.newHighScoreBadge.classList.toggle(
        "hidden",
        !(this.highScoreCelebratedThisRun && state.score > 0)
      );
    }
  }

  _drawBoard(state, now) {
    const { ctx, canvas } = this.el;
    const width = canvas.width;
    const height = canvas.height;
    const cellW = width / state.cols;
    const cellH = height / state.rows;

    const boardTheme = BOARD_THEMES[this.storage.settings.boardTheme] || BOARD_THEMES.obsidian;
    const snakeTheme = SNAKE_THEMES[this.storage.settings.snakeColor] || SNAKE_THEMES.emerald;

    // Background
    ctx.fillStyle = boardTheme.bg;
    ctx.fillRect(0, 0, width, height);

    // Optional Grid
    if (this.storage.settings.showGrid) {
      ctx.strokeStyle = boardTheme.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < state.cols; x++) {
        const px = Math.round(x * cellW) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = 1; y < state.rows; y++) {
        const py = Math.round(y * cellH) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();
    }

    // Obstacles (Survival mode)
    for (const [ox, oy] of state.obstacles) {
      const px = ox * cellW + 3;
      const py = oy * cellH + 3;
      const w = cellW - 6;
      const h = cellH - 6;
      ctx.fillStyle = "#334155";
      this._roundRect(ctx, px, py, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Glowing Food
    if (state.food) {
      const [fx, fy] = state.food;
      const cx = (fx + 0.5) * cellW;
      const cy = (fy + 0.5) * cellH;
      const pulse = 0.88 + Math.sin(now * 0.007) * 0.12;
      const radius = Math.min(cellW, cellH) * 0.34 * pulse;

      ctx.save();
      ctx.shadowColor = "rgba(244, 63, 94, 0.85)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fda4af";
      ctx.beginPath();
      ctx.arc(cx - radius * 0.25, cy - radius * 0.25, radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Power-up item
    if (state.power_up) {
      const { type, pos, ttl, max_ttl } = state.power_up;
      const cx = (pos[0] + 0.5) * cellW;
      const cy = (pos[1] + 0.5) * cellH;
      const colorMap = {
        golden_food: "#fbbf24",
        slow_motion: "#22d3ee",
        double_points: "#a78bfa",
      };
      const color = colorMap[type] || "#fbbf24";
      const radius = Math.min(cellW, cellH) * 0.35;

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // TTL ring
      const ratio = Math.max(0, Math.min(1, ttl / max_ttl));
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
      ctx.restore();
    }

    // Smoothly interpolated Snake
    const t = state.status === "playing" ? state.interpolation : 1;
    const snake = state.snake;
    const prev = state.prev_snake;

    for (let i = snake.length - 1; i >= 0; i--) {
      const curr = snake[i];
      const p = prev[i] || curr;
      const dx = curr[0] - p[0];
      const dy = curr[1] - p[1];
      // Skip interpolation across wrap-around edges
      const isWrap = Math.abs(dx) > 1 || Math.abs(dy) > 1;
      const ix = isWrap ? curr[0] : p[0] + dx * t;
      const iy = isWrap ? curr[1] : p[1] + dy * t;

      const pad = i === 0 ? 2 : 3;
      const x = ix * cellW + pad;
      const y = iy * cellH + pad;
      const w = cellW - pad * 2;
      const h = cellH - pad * 2;

      ctx.save();
      if (i === 0) {
        ctx.shadowColor = snakeTheme.glow;
        ctx.shadowBlur = 14;
        ctx.fillStyle = snakeTheme.head;
      } else {
        const fade = Math.max(0.55, 1 - (i / Math.max(snake.length, 1)) * 0.4);
        ctx.globalAlpha = fade;
        ctx.fillStyle = snakeTheme.body;
      }

      this._roundRect(ctx, x, y, w, h, i === 0 ? 8 : 6);
      ctx.fill();

      // Eyes on head
      if (i === 0) {
        this._drawEyes(ctx, x, y, w, h, state.direction);
      }
      ctx.restore();
    }
  }

  _drawEyes(ctx, x, y, w, h, direction) {
    ctx.fillStyle = "#04110b";
    const eyeR = Math.max(2, w * 0.1);
    let e1 = [x + w * 0.7, y + h * 0.28];
    let e2 = [x + w * 0.7, y + h * 0.72];

    if (direction === "LEFT") {
      e1 = [x + w * 0.3, y + h * 0.28];
      e2 = [x + w * 0.3, y + h * 0.72];
    } else if (direction === "UP") {
      e1 = [x + w * 0.28, y + h * 0.3];
      e2 = [x + w * 0.72, y + h * 0.3];
    } else if (direction === "DOWN") {
      e1 = [x + w * 0.28, y + h * 0.7];
      e2 = [x + w * 0.72, y + h * 0.7];
    }

    ctx.beginPath();
    ctx.arc(e1[0], e1[1], eyeR, 0, Math.PI * 2);
    ctx.arc(e2[0], e2[1], eyeR, 0, Math.PI * 2);
    ctx.fill();
  }

  _roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new SnakeApp();
});
