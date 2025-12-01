# CLAUDE.md - AI Assistant Guide for Unicorn Donut Dash

## Project Overview

**Unicorn Donut Dash** is a fast-paced 2D browser platformer game built with vanilla JavaScript and HTML5 Canvas. Players dodge enemies, collect donut power-ups, and reach a unicorn to complete each level. The game features procedural level generation, a Neon PostgreSQL leaderboard, and full PWA support for mobile play.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Vanilla JavaScript (ES Modules), HTML5 Canvas 2D |
| Audio | Web Audio API (synthesized SFX via oscillators) |
| Backend | Vercel Edge Functions (serverless) |
| Database | PostgreSQL (Neon) via `@neondatabase/serverless` |
| Deployment | Vercel (static files + edge API) |
| PWA | Service Worker, Web Manifest |

**Key Constraints:**
- No build step - runs directly from source
- No frameworks (React, Vue, etc.) - pure vanilla JS
- No TypeScript - plain JavaScript only
- No bundler (Webpack, Vite, etc.)

## Project Structure

```
/
├── index.html              # Main entry point (Canvas + UI overlays)
├── manifest.json           # PWA manifest for mobile installation
├── sw.js                   # Service Worker (offline caching)
├── package.json            # Minimal deps (only @neondatabase/serverless)
├── vercel.json             # Vercel deployment config
├── src/                    # Frontend game code (ES modules)
│   ├── main.js             # Bootstrap, frame loop, canvas scaling, PWA setup
│   ├── game.js             # Game state machine, system orchestration
│   ├── input.js            # Keyboard + gamepad + touch input handling
│   ├── player.js           # Player movement, jumping, hearts, power-ups
│   ├── enemy.js            # Enemy AI, aimed shots, boss variants
│   ├── projectile.js       # Enemy bullet physics
│   ├── player_bullet.js    # Player bullets with damage scaling
│   ├── level.js            # Procedural level generation
│   ├── platform.js         # Static platform collision boxes
│   ├── collectible.js      # Donut power-ups (speed/life/damage)
│   ├── hud.js              # HUD rendering (hearts, score, status)
│   ├── ui.js               # Modals, leaderboard overlay, settings
│   ├── audio.js            # Web Audio SFX synthesis
│   ├── virtual-joystick.js # Touch joystick for mobile
│   └── api_client.js       # Fetch client for API calls
├── api/                    # Vercel Edge Functions
│   ├── _db.js              # Neon database utilities
│   ├── register.js         # POST /api/register
│   ├── submit-run.js       # POST /api/submit-run
│   └── leaderboard.js      # GET /api/leaderboard
├── db/
│   └── schema.sql          # PostgreSQL schema (users, runs tables)
└── docs/                   # Documentation & planning
    ├── refined_idea.md     # Game design document
    ├── MOBILE_PWA_IMPLEMENTATION.md
    ├── working-improvements/README.md  # Future backlog
    └── assets/             # Screenshots
```

## Development Workflow

### Local Development

```bash
# Install dependencies (only Neon client)
npm install

# Run with Vercel dev server (enables API routes)
npm run dev
# Opens at http://localhost:3000

# Or open index.html directly (game-only, no API/leaderboard)
open index.html
```

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | Neon PostgreSQL connection string | For leaderboard |

For local dev with API: `echo 'DATABASE_URL=postgresql://...' > .env.local`

### Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start Vercel dev server with API support |
| `npm run build` | No-op (static files, no build step) |

## Architecture

### Game State Machine

```
menu → running → won/lost/paused
         ↑______________|
```

- **menu**: Difficulty selection (Easy: 5 hearts, Hard: 3 hearts)
- **running**: Active gameplay with frame loop
- **won**: Level cleared, proceed to next
- **lost**: Game over, submit to leaderboard
- **paused**: Gameplay suspended

### Entity System

All game entities follow update/draw pattern:
```javascript
class Entity {
  update(dt, game) { /* physics, state changes */ }
  draw(ctx) { /* canvas rendering */ }
}
```

Core entities: `Player`, `Enemy`, `Projectile`, `PlayerBullet`, `Donut`, `Platform`, `Unicorn`

### Physics Constants (src/player.js)

- Gravity: 1000 px/s²
- Terminal velocity: 600 px/s
- Coyote time: 0.08s (grace jump window)
- Jump buffer: 0.1s
- Double jump: enabled

### Level Generation (src/level.js)

- 4-5 platforms per level, procedurally placed
- Difficulty affects platform width, spacing, enemy count
- Boss every 3rd level (larger, more HP, triple-shot)
- Deterministic power-up distribution

### Input Handling (src/input.js)

Supports simultaneous input sources:
- **Keyboard**: Arrow keys (move), Space (jump), F (shoot), Esc (pause)
- **Touch**: Virtual joystick + action buttons
- **Gamepad**: D-pad + buttons with 0.3 dead-zone

Input handlers skip when focus is on text inputs.

## API Reference

### POST /api/register
```json
// Request
{ "username": "player123" }

// Response
{ "id": "uuid", "username": "player123", "high_score": 0, ... }
```
Username: 2-16 alphanumeric chars + underscores. Upserts user.

### POST /api/submit-run
```json
// Request
{
  "username": "player123",
  "score": 1500,
  "levelReached": 5,
  "difficulty": "easy",
  "died": true
}
```
- `died=true`: Full run submission (updates totals, runs count, high score)
- `died=false`: Snapshot update (only updates HS/highest level)

### GET /api/leaderboard
```
?by=high_score|total_score
&limit=10 (1-50)
&period=all|daily|weekly
```

## Database Schema

```sql
-- Users table
users (
  id UUID PRIMARY KEY,
  username TEXT UNIQUE,
  total_score INT,
  high_score INT,
  highest_level INT,
  runs INT,
  created_at, updated_at, last_run_at TIMESTAMPTZ
)

-- Run history
runs (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  score INT,
  level_reached INT,
  difficulty TEXT CHECK ('easy'|'hard'),
  died BOOLEAN,
  created_at TIMESTAMPTZ
)
```

## Code Conventions

### JavaScript Style

- **ES Modules**: Use `import`/`export` syntax
- **No semicolons enforced**: Project uses semicolons
- **camelCase**: Variables and functions
- **PascalCase**: Classes (Player, Enemy, etc.)
- **UPPER_SNAKE_CASE**: Constants

### File Organization

- One class per file in `src/`
- API handlers in `api/` (one per endpoint)
- Shared DB utilities in `api/_db.js` (underscore prefix = not a route)

### Canvas Rendering

- All drawing via 2D context (`ctx`)
- Colors: Use hex strings (`#ff0000`) or rgba
- Coordinate system: Origin at top-left, Y increases downward
- Render scaling: Supports High/Balanced/Performance modes

### Audio (src/audio.js)

- Synthesized via Web Audio oscillators
- No audio files - all SFX generated programmatically
- 8 distinct sounds: jump, shoot, enemy-shoot, hit, pickup, win, lose, UI
- Volume controlled via master gain node

## Common Tasks

### Adding a New Power-up

1. Add type constant in `src/collectible.js`
2. Update `applyEffect()` method with new behavior
3. Add color/visual in `draw()` method
4. Update `src/level.js` to spawn new type

### Adding a New Enemy Type

1. Extend enemy logic in `src/enemy.js`
2. Add spawn conditions in `src/level.js`
3. Update collision handling in `src/game.js`

### Adding API Endpoint

1. Create `api/endpoint-name.js`
2. Export default async function with `(request)` parameter
3. Return `new Response(JSON.stringify(data), { headers })`
4. Use `sql` from `api/_db.js` for database queries

### Modifying UI

- Game overlays: `index.html` (HTML structure)
- Modal logic: `src/ui.js` (show/hide, event handlers)
- HUD elements: `src/hud.js` (canvas-drawn UI)

## Testing

**Currently no automated tests.** Manual testing workflow:

1. Test on desktop (Chrome/Firefox/Safari)
2. Test on mobile (iOS Safari, Android Chrome)
3. Test touch controls and gamepad
4. Verify leaderboard API with `curl` or browser DevTools

Planned: Smoke tests for input, state transitions, scoring (see `docs/working-improvements/README.md`)

## Service Worker Strategy (sw.js)

- **Cache version**: v3
- **HTML/API**: Network-first (avoid stale content)
- **Static assets**: Cache-first with network fallback
- **Offline**: Game playable, leaderboard requires network

## PWA Features

- Installable via "Add to Home Screen"
- Fullscreen standalone mode
- Wake Lock to prevent screen dimming
- Touch-responsive virtual controls
- Left-handed layout option
- Render resolution scaling for performance

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Username modal won't submit | Check 2-16 chars, alphanumeric + underscore only |
| Leaderboard not updating | APIs use `no-store`; check network tab for 200s |
| Touch controls missing | Only appear on touch-enabled devices |
| Audio not playing | Needs user interaction first (browser policy) |
| API errors (500) | Check `DATABASE_URL` is set in Vercel/env |

## Key Design Decisions

1. **No Build Step**: Simplicity over optimization - static files only
2. **Vanilla JS**: No framework dependency, full Canvas control
3. **Edge Functions**: Low latency API responses via Vercel Edge
4. **Synthesized Audio**: No audio files to load, instant playback
5. **Procedural Levels**: Infinite replayability without content creation
6. **PWA-First Mobile**: Touch controls, offline support, installable

## Future Roadmap

High priority items from backlog:
- Adaptive performance scaler (dynamic FPS targeting)
- Portrait layout + accessibility improvements
- Gamepad remapping UI
- Daily/weekly leaderboard UI (API ready)

See `docs/working-improvements/README.md` for full backlog.
