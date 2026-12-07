# Snake Game

A modern Snake Game built with **Python** and **Pygame**.

## Features

- Smooth snake movement and growth
- Score and persistent high-score tracking
- Collision-based game over (wall and self)
- Pause menu and game over screen
- Fullscreen toggle support

## Requirements

- Python 3.7+
- `pygame` 2.x

## Project Structure

```text
Snake-game/
├── README.md
└── phthon games/
    └── snake_game/
        ├── main.py
        ├── test.py
        ├── highscore.txt
        ├── setup.sh
        ├── setup.bat
        └── docs/
```

> Note: The repository folder is currently named `phthon games`, so commands in this README use that exact path.

## Play in a Browser

The repository includes a browser version that can be deployed as a static site:

1. Import this GitHub repository in [Vercel](https://vercel.com/new).
2. Keep the project root as the **Root Directory** and leave the build command and output directory blank; Vercel serves `index.html` directly.
3. Deploy. The game supports keyboard, touch buttons, and swipe controls; personal bests are saved in the browser.

The original Python/Pygame desktop game remains available below.

## Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/PrashantRanjan-2006/Snake-game.git
   cd Snake-game
   ```

2. (Optional) Create and activate a virtual environment:

   ```bash
   python -m venv .venv
   # Windows
   .venv\Scripts\activate
   # macOS/Linux
   source .venv/bin/activate
   ```

3. Install dependencies:

   ```bash
   pip install pygame
   ```

## Run the Game

```bash
cd "phthon games/snake_game"
python main.py
```

## Controls

- **Arrow Keys / WASD**: Move snake
- **P**: Pause/Resume
- **ESC**: Back to menu
- **F11**: Toggle fullscreen
- **Close Window**: Quit

## Verify Installation

```bash
cd "phthon games/snake_game"
python test.py
```

## Contributing

Contributions are welcome.

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Open a pull request

## License

This project is currently provided as-is.
