"use strict";

class SnakeGame {
  constructor({ columns = 60, rows = 40, random = Math.random } = {}) {
    this.columns = columns;
    this.rows = rows;
    this.random = random;
    this.state = "menu";
    this.score = 0;
    this.level = 1;
    this.speed = 8;
    this.snake = [];
    this.direction = "RIGHT";
    this.nextDirection = "RIGHT";
    this.food = null;
    this.start();
    this.state = "menu";
  }

  start() {
    this.snake = [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
    ];
    this.direction = "RIGHT";
    this.nextDirection = "RIGHT";
    this.score = 0;
    this.level = 1;
    this.speed = 8;
    this.food = this.spawnFood();
    this.state = "running";
  }

  setDirection(direction) {
    const vectors = SnakeGame.directions;
    if (!vectors[direction] || this.state !== "running") return false;
    const current = vectors[this.nextDirection];
    const requested = vectors[direction];
    if (current.x + requested.x === 0 && current.y + requested.y === 0) return false;
    this.nextDirection = direction;
    return true;
  }

  togglePause() {
    if (this.state === "running") this.state = "paused";
    else if (this.state === "paused") this.state = "running";
    return this.state;
  }

  toMenu() {
    this.state = "menu";
  }

  step() {
    if (this.state !== "running") return "idle";

    this.direction = this.nextDirection;
    const vector = SnakeGame.directions[this.direction];
    const head = this.snake[0];
    const nextHead = { x: head.x + vector.x, y: head.y + vector.y };
    const eating = nextHead.x === this.food.x && nextHead.y === this.food.y;
    const bodyToCheck = eating ? this.snake : this.snake.slice(0, -1);

    if (
      nextHead.x < 0 ||
      nextHead.x >= this.columns ||
      nextHead.y < 0 ||
      nextHead.y >= this.rows ||
      bodyToCheck.some(
        (segment) => segment.x === nextHead.x && segment.y === nextHead.y,
      )
    ) {
      this.state = "gameover";
      return "gameover";
    }

    this.snake.unshift(nextHead);
    if (eating) {
      this.score += 10;
      this.level = 1 + Math.floor(this.score / 50);
      this.speed = Math.min(8 + (this.level - 1) * 2, 22);
      this.food = this.spawnFood();
      if (!this.food) this.state = "won";
      return "eat";
    }

    this.snake.pop();
    return "move";
  }

  spawnFood() {
    const occupied = new Set(this.snake.map(({ x, y }) => `${x},${y}`));
    const available = [];
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x < this.columns; x += 1) {
        if (!occupied.has(`${x},${y}`)) available.push({ x, y });
      }
    }
    if (available.length === 0) return null;
    return available[Math.floor(this.random() * available.length)];
  }
}

SnakeGame.directions = Object.freeze({
  UP: Object.freeze({ x: 0, y: -1 }),
  DOWN: Object.freeze({ x: 0, y: 1 }),
  LEFT: Object.freeze({ x: -1, y: 0 }),
  RIGHT: Object.freeze({ x: 1, y: 0 }),
});

if (typeof module !== "undefined" && module.exports) {
  module.exports = SnakeGame;
} else {
  globalThis.SnakeGame = SnakeGame;
}
