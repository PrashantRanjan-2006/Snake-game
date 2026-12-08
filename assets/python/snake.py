"""
Pure Python 3 Snake Game Engine.

Designed to be completely independent of browser-specific APIs so it can run
both in Pyodide (browser) and standard CPython (unit tests).
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

Position = Tuple[int, int]

DIRECTIONS: Dict[str, Position] = {
    "UP": (0, -1),
    "DOWN": (0, 1),
    "LEFT": (-1, 0),
    "RIGHT": (1, 0),
}

OPPOSITE_DIRECTIONS: Dict[str, str] = {
    "UP": "DOWN",
    "DOWN": "UP",
    "LEFT": "RIGHT",
    "RIGHT": "LEFT",
}

DIFFICULTY_CONFIG: Dict[str, Dict[str, float]] = {
    "easy": {
        "base_interval": 0.165,
        "min_interval": 0.095,
        "speed_step": 0.002,
        "score_multiplier": 1.0,
    },
    "medium": {
        "base_interval": 0.130,
        "min_interval": 0.072,
        "speed_step": 0.0025,
        "score_multiplier": 1.25,
    },
    "hard": {
        "base_interval": 0.100,
        "min_interval": 0.055,
        "speed_step": 0.003,
        "score_multiplier": 1.5,
    },
    "expert": {
        "base_interval": 0.078,
        "min_interval": 0.042,
        "speed_step": 0.003,
        "score_multiplier": 2.0,
    },
}

VALID_MODES = ("classic", "endless", "survival", "time_attack")
POWER_UP_TYPES = ("golden_food", "slow_motion", "double_points")

POWER_UP_TTL: Dict[str, float] = {
    "golden_food": 8.0,
    "slow_motion": 9.0,
    "double_points": 9.0,
}

EFFECT_DURATION: Dict[str, float] = {
    "slow_motion": 7.0,
    "double_points": 8.0,
}

TIME_ATTACK_DURATION = 60.0
BASE_FOOD_POINTS = 10
GOLDEN_FOOD_POINTS = 50


@dataclass
class PowerUpItem:
    """Represents a temporary power-up spawned on the board."""

    kind: str
    pos: Position
    ttl: float
    max_ttl: float


@dataclass
class SnakeGame:
    """Core Snake game state machine and logic engine."""

    cols: int = 20
    rows: int = 20
    mode: str = "classic"
    difficulty: str = "medium"
    power_ups_enabled: bool = True
    rng: random.Random = field(default_factory=random.Random)

    status: str = field(init=False, default="idle")
    snake: List[Position] = field(init=False, default_factory=list)
    prev_snake: List[Position] = field(init=False, default_factory=list)
    direction: str = field(init=False, default="RIGHT")
    direction_queue: List[str] = field(init=False, default_factory=list)
    food: Optional[Position] = field(init=False, default=None)
    obstacles: List[Position] = field(init=False, default_factory=list)
    power_up: Optional[PowerUpItem] = field(init=False, default=None)
    active_effects: Dict[str, float] = field(init=False, default_factory=dict)

    score: int = field(init=False, default=0)
    level: int = field(init=False, default=1)
    food_consumed: int = field(init=False, default=0)
    time_played: float = field(init=False, default=0.0)
    time_remaining: float = field(init=False, default=TIME_ATTACK_DURATION)
    accumulator: float = field(init=False, default=0.0)
    game_over_reason: Optional[str] = field(init=False, default=None)
    _pending_growth: int = field(init=False, default=0)
    _foods_since_powerup: int = field(init=False, default=0)

    def __post_init__(self) -> None:
        if self.mode not in VALID_MODES:
            raise ValueError(f"Invalid mode: {self.mode}")
        if self.difficulty not in DIFFICULTY_CONFIG:
            raise ValueError(f"Invalid difficulty: {self.difficulty}")
        if self.cols < 5 or self.rows < 5:
            raise ValueError("Board dimensions must be at least 5x5")
        self.reset()

    def configure(
        self,
        mode: Optional[str] = None,
        difficulty: Optional[str] = None,
        power_ups_enabled: Optional[bool] = None,
    ) -> None:
        """Update game configuration and reset if mode/difficulty changed."""
        changed = False
        if mode is not None:
            if mode not in VALID_MODES:
                raise ValueError(f"Invalid mode: {mode}")
            if mode != self.mode:
                self.mode = mode
                changed = True
        if difficulty is not None:
            if difficulty not in DIFFICULTY_CONFIG:
                raise ValueError(f"Invalid difficulty: {difficulty}")
            if difficulty != self.difficulty:
                self.difficulty = difficulty
                changed = True
        if power_ups_enabled is not None:
            self.power_ups_enabled = bool(power_ups_enabled)
            if not self.power_ups_enabled:
                self.power_up = None
                self.active_effects = {"slow_motion": 0.0, "double_points": 0.0}
        if changed:
            self.reset()

    def reset(self) -> None:
        """Reset board, snake, score, and timers to initial idle state."""
        cx = self.cols // 2
        cy = self.rows // 2
        self.snake = [(cx, cy), (cx - 1, cy), (cx - 2, cy)]
        self.prev_snake = list(self.snake)
        self.direction = "RIGHT"
        self.direction_queue = []
        self.obstacles = []
        self.power_up = None
        self.active_effects = {"slow_motion": 0.0, "double_points": 0.0}

        self.score = 0
        self.level = 1
        self.food_consumed = 0
        self.time_played = 0.0
        self.time_remaining = (
            TIME_ATTACK_DURATION if self.mode == "time_attack" else 0.0
        )
        self.accumulator = 0.0
        self.game_over_reason = None
        self._pending_growth = 0
        self._foods_since_powerup = 0
        self.status = "idle"

        if self.mode == "survival":
            self._spawn_initial_obstacles()
        self.food = self._spawn_food()

    def start(self) -> None:
        """Start or restart the game immediately into playing state."""
        if self.status in ("game_over", "victory"):
            self.reset()
        self.status = "playing"

    def restart(self) -> None:
        """Reset and immediately begin playing."""
        self.reset()
        self.status = "playing"

    def pause(self) -> None:
        """Pause active gameplay."""
        if self.status == "playing":
            self.status = "paused"

    def resume(self) -> None:
        """Resume paused gameplay."""
        if self.status == "paused":
            self.status = "playing"

    def toggle_pause(self) -> None:
        """Toggle between playing and paused states."""
        if self.status == "playing":
            self.pause()
        elif self.status == "paused":
            self.resume()

    def set_direction(self, new_direction: str) -> bool:
        """Queue a valid non-reversing direction change."""
        if new_direction not in DIRECTIONS:
            return False
        if self.status not in ("playing", "idle"):
            return False

        last_dir = (
            self.direction_queue[-1] if self.direction_queue else self.direction
        )
        if new_direction == last_dir or OPPOSITE_DIRECTIONS[last_dir] == new_direction:
            return False

        if len(self.direction_queue) < 2:
            self.direction_queue.append(new_direction)
            return True
        return False

    def get_step_interval(self) -> float:
        """Calculate current seconds per logical grid step."""
        cfg = DIFFICULTY_CONFIG[self.difficulty]
        interval = max(
            cfg["min_interval"],
            cfg["base_interval"] - (self.food_consumed * cfg["speed_step"]),
        )
        if self.mode == "survival":
            # Survival mode ramps speed slightly faster over time
            interval = max(cfg["min_interval"] * 0.9, interval - (self.level - 1) * 0.004)
        if self.active_effects.get("slow_motion", 0.0) > 0.0:
            interval *= 1.6
        return interval

    def update(self, dt_seconds: float) -> List[str]:
        """Advance timers and execute logical steps based on elapsed seconds."""
        if self.status != "playing" or dt_seconds <= 0:
            return []

        # Clamp large frame spikes (e.g., tab switch)
        dt = min(dt_seconds, 0.25)
        events: List[str] = []

        self.time_played += dt
        if self.mode == "time_attack":
            self.time_remaining = max(0.0, self.time_remaining - dt)
            if self.time_remaining <= 0.0:
                self.status = "game_over"
                self.game_over_reason = "Time's up!"
                events.append("game_over")
                return events

        # Update active effect timers
        for effect_name in list(self.active_effects.keys()):
            if self.active_effects[effect_name] > 0.0:
                self.active_effects[effect_name] = max(
                    0.0, self.active_effects[effect_name] - dt
                )

        # Update board power-up TTL
        if self.power_up is not None:
            self.power_up.ttl -= dt
            if self.power_up.ttl <= 0.0:
                self.power_up = None

        self.accumulator += dt
        step_interval = self.get_step_interval()
        while self.accumulator >= step_interval and self.status == "playing":
            self.accumulator -= step_interval
            step_events = self.step()
            events.extend(step_events)
            step_interval = self.get_step_interval()

        return events

    def step(self) -> List[str]:
        """Execute a single discrete grid step."""
        if self.status != "playing":
            return []

        events: List[str] = []
        self.prev_snake = list(self.snake)

        if self.direction_queue:
            self.direction = self.direction_queue.pop(0)

        dx, dy = DIRECTIONS[self.direction]
        head_x, head_y = self.snake[0]
        next_x = head_x + dx
        next_y = head_y + dy

        if self.mode == "endless":
            next_x %= self.cols
            next_y %= self.rows
        else:
            if not (0 <= next_x < self.cols and 0 <= next_y < self.rows):
                self.status = "game_over"
                self.game_over_reason = "Hit the wall"
                events.append("game_over")
                return events

        next_head = (next_x, next_y)

        if next_head in self.obstacles:
            self.status = "game_over"
            self.game_over_reason = "Hit an obstacle"
            events.append("game_over")
            return events

        will_eat_food = self.food is not None and next_head == self.food
        will_grow = will_eat_food or self._pending_growth > 0

        body_to_check = self.snake if will_grow else self.snake[:-1]
        if next_head in body_to_check:
            self.status = "game_over"
            self.game_over_reason = "Collided with yourself"
            events.append("game_over")
            return events

        self.snake.insert(0, next_head)
        if will_eat_food:
            self._pending_growth += 1

        if self._pending_growth > 0:
            self._pending_growth -= 1
        else:
            self.snake.pop()

        if will_eat_food:
            events.append("eat")
            self.food_consumed += 1
            self._foods_since_powerup += 1
            self.score += self._calculate_points(BASE_FOOD_POINTS)

            new_level = 1 + (self.food_consumed // 5)
            if new_level > self.level:
                self.level = new_level
                events.append("level_up")

            if self.mode == "survival" and self.food_consumed % 3 == 0:
                self._spawn_obstacle()

            if self.power_ups_enabled and self.power_up is None:
                if self._foods_since_powerup >= 4 or (
                    self._foods_since_powerup >= 2 and self.rng.random() < 0.35
                ):
                    self._spawn_power_up()
                    self._foods_since_powerup = 0

            self.food = self._spawn_food()
            if self.food is None:
                self.status = "victory"
                self.game_over_reason = "Board cleared!"
                events.append("victory")
                return events

        if self.power_up is not None and next_head == self.power_up.pos:
            events.append("power_up")
            self._apply_power_up(self.power_up.kind)
            self.power_up = None

        return events

    def _calculate_points(self, base_points: int) -> int:
        multiplier = DIFFICULTY_CONFIG[self.difficulty]["score_multiplier"]
        level_bonus = 1.0 + (self.level - 1) * 0.1
        double_bonus = 2.0 if self.active_effects.get("double_points", 0.0) > 0.0 else 1.0
        return int(round(base_points * multiplier * level_bonus * double_bonus))

    def _apply_power_up(self, kind: str) -> None:
        if kind == "golden_food":
            self.score += self._calculate_points(GOLDEN_FOOD_POINTS)
        elif kind == "slow_motion":
            self.active_effects["slow_motion"] = EFFECT_DURATION["slow_motion"]
        elif kind == "double_points":
            self.active_effects["double_points"] = EFFECT_DURATION["double_points"]

    def _occupied_cells(self) -> set[Position]:
        occupied = set(self.snake) | set(self.obstacles)
        if self.food is not None:
            occupied.add(self.food)
        if self.power_up is not None:
            occupied.add(self.power_up.pos)
        return occupied

    def _available_cells(self) -> List[Position]:
        occupied = self._occupied_cells()
        return [
            (x, y)
            for x in range(self.cols)
            for y in range(self.rows)
            if (x, y) not in occupied
        ]

    def _spawn_food(self) -> Optional[Position]:
        available = self._available_cells()
        if not available:
            return None
        return self.rng.choice(available)

    def _spawn_power_up(self) -> None:
        available = self._available_cells()
        if not available:
            return
        kind = self.rng.choice(POWER_UP_TYPES)
        pos = self.rng.choice(available)
        ttl = POWER_UP_TTL[kind]
        self.power_up = PowerUpItem(kind=kind, pos=pos, ttl=ttl, max_ttl=ttl)

    def _spawn_initial_obstacles(self) -> None:
        for _ in range(4):
            self._spawn_obstacle()

    def _spawn_obstacle(self) -> None:
        head_x, head_y = self.snake[0]
        dx, dy = DIRECTIONS[self.direction]
        # Avoid spawning directly in front of the snake's head or too close
        protected = {
            (head_x + dx * step, head_y + dy * step) for step in range(1, 4)
        }
        candidates = [
            pos
            for pos in self._available_cells()
            if pos not in protected
            and (abs(pos[0] - head_x) + abs(pos[1] - head_y)) >= 3
        ]
        if candidates and len(self.obstacles) < (self.cols * self.rows) // 5:
            self.obstacles.append(self.rng.choice(candidates))

    def get_state(self) -> Dict[str, object]:
        """Return a serializable dictionary representing the full game state."""
        step_interval = self.get_step_interval()
        interp = min(1.0, self.accumulator / step_interval) if step_interval > 0 else 0.0
        return {
            "status": self.status,
            "mode": self.mode,
            "difficulty": self.difficulty,
            "power_ups_enabled": self.power_ups_enabled,
            "cols": self.cols,
            "rows": self.rows,
            "snake": [list(p) for p in self.snake],
            "prev_snake": [list(p) for p in self.prev_snake],
            "direction": self.direction,
            "food": list(self.food) if self.food is not None else None,
            "obstacles": [list(p) for p in self.obstacles],
            "power_up": (
                {
                    "type": self.power_up.kind,
                    "pos": list(self.power_up.pos),
                    "ttl": round(self.power_up.ttl, 2),
                    "max_ttl": self.power_up.max_ttl,
                }
                if self.power_up is not None
                else None
            ),
            "active_effects": {
                k: round(v, 2) for k, v in self.active_effects.items()
            },
            "score": self.score,
            "level": self.level,
            "food_consumed": self.food_consumed,
            "snake_length": len(self.snake),
            "time_played": round(self.time_played, 2),
            "time_remaining": round(self.time_remaining, 2),
            "interpolation": round(interp, 4),
            "game_over_reason": self.game_over_reason,
        }

    def get_state_json(self) -> str:
        """Return the game state serialized as JSON for Pyodide-to-JS transfer."""
        return json.dumps(self.get_state())


def create_game(
    mode: str = "classic",
    difficulty: str = "medium",
    power_ups_enabled: bool = True,
) -> SnakeGame:
    """Factory function used by browser bootstrap and tests."""
    return SnakeGame(
        mode=mode,
        difficulty=difficulty,
        power_ups_enabled=power_ups_enabled,
    )
