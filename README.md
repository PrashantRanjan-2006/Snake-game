# PySnake — Modern Python Snake Game

A modern, arcade-grade Snake Game powered by **Python 3** running directly in the browser via **Pyodide**, paired with an **HTML5 Canvas** renderer, **Web Audio API** sound synthesizer, and a responsive dark-mode UI.

**Live Demo:** [https://snake-game-seven-rho.vercel.app](https://snake-game-seven-rho.vercel.app)

---

## Features

- **Pure Python 3 Game Engine:** Core state machine, collision detection, difficulty curves, power-ups, and scoring implemented in Python (`assets/python/snake.py`) and executed in-browser with Pyodide (`v0.27.4`).
- **Four Game Modes:**
  - **Classic:** Traditional Snake gameplay with wall and self-collision.
  - **Endless:** Seamless edge wrap-around across all four borders.
  - **Survival:** Progressive speed scaling with dynamic obstacles.
  - **Time Attack:** 60-second sprint to achieve the highest possible score.
- **Four Difficulty Levels:** Easy, Medium, Hard, and Expert — each with distinct base speeds, acceleration rates, and score multipliers.
- **Power-Ups:**
  - **Golden Food:** Instant +50 bonus points (scaled by difficulty & multipliers).
  - **Slow Motion:** Temporarily reduces snake speed by 37% for 7 seconds.
  - **Double Points:** Doubles all points earned for 8 seconds.
- **Persistent High Scores & Stats:** Separate high scores per mode and difficulty saved in `localStorage`, plus live tracking of level, food consumed, snake length, time played, and games played.
- **Customization & Audio:** Selectable snake color themes, board themes, grid toggle, fullscreen mode, and synthesized Web Audio API sound effects with mute toggle.
- **Desktop & Mobile Controls:** Keyboard controls (`Arrow Keys` / `WASD`, `Space` / `Esc` to pause, `R` to restart), touch swipe gestures, and an on-screen mobile D-pad.

---

## Technology Stack

- **Python 3** — Core game engine (`assets/python/snake.py`)
- **Pyodide (v0.27.4)** — WebAssembly Python runtime in the browser
- **HTML5 & Canvas** — Semantic structure and smooth `requestAnimationFrame` interpolated rendering
- **CSS3** — Responsive dark glassmorphism UI
- **JavaScript (ES6+)** — Pyodide bridge, Web Audio synthesizer, `localStorage` persistence, and input handling
- **Vercel** — Static production hosting

---

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | `Arrow Keys` or `W` `A` `S` `D` | Swipe on board or D-Pad buttons |
| Pause / Resume | `Space` or `Esc` | Pause / Resume button |
| Restart | `R` | Restart / Play Again button |

---

## Project Structure

```text
Snake-game/
├── index.html
├── vercel.json
├── .gitignore
├── README.md
├── assets/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── app.js
│   ├── python/
│   │   └── snake.py
│   └── images/
│       └── favicon.svg
└── tests/
    └── test_snake.py
```

---

## Local Installation & Running

No Python package installation is required to play in the browser:

```bash
git clone https://github.com/PrashantRanjan-2006/Snake-game.git
cd Snake-game
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

---

## Running Unit Tests

The Python game engine is completely decoupled from browser APIs and tested with Python's standard `unittest` framework:

```bash
python -m unittest discover -s tests -v
```

---

## Deployment

Configured for zero-build static hosting on **Vercel** (`vercel.json`). Pushing to `main` automatically deploys to production at [https://snake-game-seven-rho.vercel.app](https://snake-game-seven-rho.vercel.app), or deploy manually with:

```bash
vercel deploy --prod
```

---

## Author

**Prashant Ranjan**

- GitHub: [https://github.com/PrashantRanjan-2006](https://github.com/PrashantRanjan-2006)
- Portfolio: [https://my-portfolio-weld-two-13.vercel.app/](https://my-portfolio-weld-two-13.vercel.app/)
