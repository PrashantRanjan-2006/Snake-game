"""Unit tests for the pure-Python Snake game engine."""

import json
import random
import sys
import unittest
from pathlib import Path

PYTHON_DIR = Path(__file__).resolve().parent.parent / "assets" / "python"
sys.path.insert(0, str(PYTHON_DIR))

from snake import (  # noqa: E402
    DIFFICULTY_CONFIG,
    TIME_ATTACK_DURATION,
    SnakeGame,
    create_game,
)


class TestSnakeGame(unittest.TestCase):
    """Comprehensive test suite for SnakeGame."""

    def make_game(self, **kwargs) -> SnakeGame:
        kwargs.setdefault("rng", random.Random(42))
        return SnakeGame(**kwargs)

    def test_initialization(self) -> None:
        game = create_game(mode="classic", difficulty="medium")
        self.assertEqual(game.status, "idle")
        self.assertEqual(len(game.snake), 3)
        self.assertEqual(game.direction, "RIGHT")
        self.assertEqual(game.score, 0)
        self.assertEqual(game.level, 1)
        self.assertIsNotNone(game.food)
        self.assertNotIn(game.food, game.snake)

    def test_snake_movement(self) -> None:
        game = self.make_game()
        game.start()
        initial_head = game.snake[0]
        game.food = (0, 0)  # Keep food away from path
        game.step()
        self.assertEqual(game.snake[0], (initial_head[0] + 1, initial_head[1]))
        self.assertEqual(len(game.snake), 3)

    def test_direction_reversal_prevention(self) -> None:
        game = self.make_game()
        game.start()
        # Moving RIGHT, cannot reverse to LEFT
        self.assertFalse(game.set_direction("LEFT"))
        # Can turn UP, then LEFT in queue (two-step turn)
        self.assertTrue(game.set_direction("UP"))
        self.assertTrue(game.set_direction("LEFT"))
        # Cannot reverse from queued LEFT to RIGHT
        self.assertFalse(game.set_direction("RIGHT"))

        game.food = (0, 0)
        game.step()
        self.assertEqual(game.direction, "UP")
        game.step()
        self.assertEqual(game.direction, "LEFT")

    def test_food_generation_unoccupied_only(self) -> None:
        game = self.make_game(cols=5, rows=5)
        game.snake = [
            (x, y)
            for x in range(5)
            for y in range(5)
            if not (x == 4 and y == 4)
        ]
        spawned = game._spawn_food()
        self.assertEqual(spawned, (4, 4))

    def test_snake_growth_and_score_calculation(self) -> None:
        game = self.make_game(difficulty="hard")
        game.start()
        hx, hy = game.snake[0]
        game.food = (hx + 1, hy)
        events = game.step()
        self.assertIn("eat", events)
        self.assertEqual(len(game.snake), 4)
        self.assertEqual(game.food_consumed, 1)
        self.assertGreater(game.score, 0)
        self.assertEqual(game.score, int(round(10 * DIFFICULTY_CONFIG["hard"]["score_multiplier"])))

    def test_wall_collision(self) -> None:
        game = self.make_game(cols=10, rows=10, mode="classic")
        game.start()
        game.snake = [(9, 5), (8, 5), (7, 5)]
        game.direction = "RIGHT"
        game.food = (0, 0)
        events = game.step()
        self.assertIn("game_over", events)
        self.assertEqual(game.status, "game_over")
        self.assertEqual(game.game_over_reason, "Hit the wall")

    def test_self_collision(self) -> None:
        game = self.make_game(cols=10, rows=10)
        game.start()
        # Shape where turning DOWN hits own body
        game.snake = [(5, 5), (4, 5), (4, 6), (5, 6), (6, 6)]
        game.direction = "RIGHT"
        game.set_direction("DOWN")
        game.food = (0, 0)
        events = game.step()
        self.assertIn("game_over", events)
        self.assertEqual(game.status, "game_over")
        self.assertEqual(game.game_over_reason, "Collided with yourself")

    def test_moving_into_vacating_tail_is_valid(self) -> None:
        game = self.make_game(cols=10, rows=10)
        game.start()
        # 2x2 loop: head at (5,5) moving DOWN into tail (5,6) while not eating
        game.snake = [(5, 5), (6, 5), (6, 6), (5, 6)]
        game.direction = "DOWN"
        game.food = (0, 0)
        events = game.step()
        self.assertNotIn("game_over", events)
        self.assertEqual(game.status, "playing")
        self.assertEqual(game.snake[0], (5, 6))

    def test_endless_mode_wrapping(self) -> None:
        game = self.make_game(cols=10, rows=10, mode="endless")
        game.start()
        game.snake = [(9, 5), (8, 5), (7, 5)]
        game.direction = "RIGHT"
        game.food = (2, 2)
        events = game.step()
        self.assertEqual(events, [])
        self.assertEqual(game.status, "playing")
        self.assertEqual(game.snake[0], (0, 5))

    def test_difficulty_speeds_and_progression(self) -> None:
        intervals = {
            diff: self.make_game(difficulty=diff).get_step_interval()
            for diff in ("easy", "medium", "hard", "expert")
        }
        self.assertGreater(intervals["easy"], intervals["medium"])
        self.assertGreater(intervals["medium"], intervals["hard"])
        self.assertGreater(intervals["hard"], intervals["expert"])

        game = self.make_game(difficulty="medium")
        initial_interval = game.get_step_interval()
        game.food_consumed = 5
        self.assertLess(game.get_step_interval(), initial_interval)

    def test_power_ups_golden_slow_double(self) -> None:
        from snake import PowerUpItem

        game = self.make_game(difficulty="easy")
        game.start()
        game.food = (0, 0)

        # Golden food
        hx, hy = game.snake[0]
        game.power_up = PowerUpItem("golden_food", (hx + 1, hy), 8.0, 8.0)
        events = game.step()
        self.assertIn("power_up", events)
        self.assertEqual(game.score, 50)

        # Slow motion
        hx, hy = game.snake[0]
        base_interval = game.get_step_interval()
        game.power_up = PowerUpItem("slow_motion", (hx + 1, hy), 8.0, 8.0)
        game.step()
        self.assertGreater(game.active_effects["slow_motion"], 0.0)
        self.assertGreater(game.get_step_interval(), base_interval)

        # Double points
        hx, hy = game.snake[0]
        game.power_up = PowerUpItem("double_points", (hx + 1, hy), 8.0, 8.0)
        game.step()
        self.assertGreater(game.active_effects["double_points"], 0.0)
        hx, hy = game.snake[0]
        prev_score = game.score
        game.food = (hx + 1, hy)
        game.step()
        self.assertEqual(game.score - prev_score, 20)

    def test_time_attack_mode(self) -> None:
        game = self.make_game(mode="time_attack")
        self.assertEqual(game.time_remaining, TIME_ATTACK_DURATION)
        game.start()
        game.food = (0, 0)
        # Steer safely in a small loop so snake survives all 60 seconds
        turns = ["DOWN", "LEFT", "UP", "RIGHT"]
        turn_idx = 0
        for i in range(305):
            if game.status != "playing":
                break
            if i % 2 == 0:
                game.set_direction(turns[turn_idx % 4])
                turn_idx += 1
            game.update(0.2)
        self.assertEqual(game.status, "game_over")
        self.assertEqual(game.game_over_reason, "Time's up!")

    def test_survival_mode_obstacles(self) -> None:
        game = self.make_game(mode="survival")
        self.assertEqual(len(game.obstacles), 4)
        for obs in game.obstacles:
            self.assertNotIn(obs, game.snake)
            self.assertNotEqual(obs, game.food)

    def test_victory_condition(self) -> None:
        game = self.make_game(cols=5, rows=5)
        game.start()
        # Fill 24 of 25 cells, leave (4, 4) for food
        cells = [(x, y) for x in range(5) for y in range(5) if not (x == 4 and y == 4)]
        # Put head at (3, 4) moving RIGHT into (4, 4)
        cells.remove((3, 4))
        game.snake = [(3, 4)] + cells
        game.direction = "RIGHT"
        game.food = (4, 4)
        events = game.step()
        self.assertIn("victory", events)
        self.assertEqual(game.status, "victory")
        self.assertEqual(len(game.snake), 25)

    def test_pause_resume_and_restart(self) -> None:
        game = self.make_game()
        game.start()
        self.assertEqual(game.status, "playing")
        game.toggle_pause()
        self.assertEqual(game.status, "paused")
        self.assertEqual(game.update(0.2), [])
        game.toggle_pause()
        self.assertEqual(game.status, "playing")

        game.score = 120
        game.restart()
        self.assertEqual(game.status, "playing")
        self.assertEqual(game.score, 0)
        self.assertEqual(len(game.snake), 3)

    def test_state_json_serializable(self) -> None:
        game = self.make_game()
        payload = json.loads(game.get_state_json())
        self.assertIn("snake", payload)
        self.assertIn("score", payload)
        self.assertIn("status", payload)


if __name__ == "__main__":
    unittest.main()
