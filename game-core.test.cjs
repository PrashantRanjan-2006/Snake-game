"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const SnakeGame = require("./game-core.js");

test("starts with the original three-segment snake and resets its score", () => {
  const game = new SnakeGame();
  game.start();
  assert.equal(game.state, "running");
  assert.equal(game.score, 0);
  assert.deepEqual(game.snake, [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }]);
});

test("rejects a direct reversal and moves one grid cell per step", () => {
  const game = new SnakeGame();
  game.start();
  assert.equal(game.setDirection("LEFT"), false);
  assert.equal(game.setDirection("UP"), true);
  assert.equal(game.step(), "move");
  assert.deepEqual(game.snake[0], { x: 5, y: 4 });
});

test("eating increases score and length and raises the level at 50 points", () => {
  const game = new SnakeGame({ random: () => 0.5 });
  game.start();
  for (let food = 0; food < 5; food += 1) {
    game.food = { x: game.snake[0].x + 1, y: game.snake[0].y };
    assert.equal(game.step(), "eat");
  }
  assert.equal(game.score, 50);
  assert.equal(game.level, 2);
  assert.equal(game.speed, 10);
  assert.equal(game.snake.length, 8);
});

test("ends the run on a wall collision and does not advance while paused", () => {
  const game = new SnakeGame();
  game.start();
  game.snake = [{ x: 59, y: 5 }, { x: 58, y: 5 }, { x: 57, y: 5 }];
  assert.equal(game.step(), "gameover");
  assert.equal(game.state, "gameover");
  game.togglePause();
  assert.equal(game.step(), "idle");
});

test("allows the vacating tail cell but rejects a collision with the body", () => {
  const game = new SnakeGame();
  game.start();
  game.snake = [{ x: 2, y: 2 }, { x: 2, y: 3 }, { x: 1, y: 3 }, { x: 1, y: 2 }];
  game.direction = "LEFT";
  game.nextDirection = "LEFT";
  game.food = { x: 10, y: 10 };
  assert.equal(game.step(), "move");
  assert.deepEqual(game.snake[0], { x: 1, y: 2 });
  assert.equal(game.state, "running");

  game.snake = [{ x: 2, y: 2 }, { x: 2, y: 3 }, { x: 1, y: 3 }, { x: 1, y: 2 }];
  game.direction = "LEFT";
  game.nextDirection = "LEFT";
  game.food = { x: 1, y: 2 };
  assert.equal(game.step(), "gameover");
});
