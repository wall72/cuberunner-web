// Cube Runner logic: pure functions shared by the browser game and the node tests.
// Endless runner: a cube auto-runs forward on a 3-lane track; steer left/right
// (swipe, touch drag, arrow keys / A-D, on-screen buttons) to dodge obstacles.
// Score is distance in whole metres. Speed grows with distance up to a cap.
// Records rank by distance descending, then seconds ascending (the same
// distance reached sooner), then newest, per mode. A run must reach
// MIN_RECORD_DISTANCE metres to be recordable.
//
// Fair generation, by construction: obstacles arrive in rows. Every row
// leaves at least one lane completely free (the row's gap lane), the gap lane
// moves at most one lane from the previous row, and rows are never closer
// than the mode's minimum row gap. One lane change takes LANE_CHANGE_SECONDS
// (0.16 s); even at the hard speed cap (31 m/s) the minimum row gap (10 m)
// allows 0.32 s between rows, so following the gap lane is always physically
// possible — there are no impossible walls. Density (two blocked lanes) and
// speed ramp up with distance, but the invariant never changes. The
// simulation in tests/logic.test.js drives a perfect autopilot that simply
// follows the gap lane and a human-ish autopilot with sampled reaction
// delays; the perfect one never crashes, which is the fairness proof.
//
// The renderer follows this state; it never decides collisions. step()
// subdivides internally so a frame can never tunnel through an obstacle.
(function (root, factory) {
    const api = factory();
    root.CubeRunnerLogic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
    const LANES = [-1, 0, 1];
    const LANE_WIDTH = 2.2; // metres between lane centres; track is 3 lanes wide
    const TRACK_WIDTH = LANE_WIDTH * 3 + 0.8; // 7.4 m including shoulders
    const CUBE_SIZE = 0.9;
    const OBSTACLE_WIDTH = 1.5;
    const OBSTACLE_DEPTH = 0.9;
    const LANE_CHANGE_SECONDS = 0.16;
    const LATERAL_SPEED = LANE_WIDTH / LANE_CHANGE_SECONDS; // 13.75 m/s
    const FIRST_ROW_DISTANCE = 42; // clear runway at the start of every run
    const GENERATE_AHEAD = 150; // keep obstacles generated this far ahead
    const MIN_RECORD_DISTANCE = 10;
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20; // per mode
    const MAX_DISTANCE = 1000000;
    const MAX_SECONDS = 86400;

    // speed(distance) = min(maxSpeed, startSpeed + distance * speedRate)
    // rowGap shrinks from gapStart..gapStart+gapSpread towards
    // gapMin..gapMin+gapSpread as distance grows; twoBlocked (probability a
    // row blocks both non-gap lanes) ramps from twoStart to twoEnd.
    const MODES = {
        normal: {
            startSpeed: 10, maxSpeed: 25, speedRate: 0.012,
            gapStart: 16, gapMin: 12, gapSpread: 5,
            twoStart: 0.25, twoEnd: 0.65, rampDistance: 800
        },
        hard: {
            startSpeed: 14, maxSpeed: 31, speedRate: 0.016,
            gapStart: 13, gapMin: 10, gapSpread: 3.5,
            twoStart: 0.45, twoEnd: 0.75, rampDistance: 600
        }
    };
    const OBSTACLE_KINDS = ['block', 'barrier', 'pillar'];

    function mulberry32(seed) {
        let a = seed | 0;
        return function () {
            a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    function speedAt(mode, distance) {
        const spec = MODES[mode];
        return Math.min(spec.maxSpeed, spec.startSpeed + Math.max(0, distance) * spec.speedRate);
    }

    // 0 at the start, 1 once the mode's ramp distance is reached.
    function rampAt(mode, distance) {
        return Math.min(1, Math.max(0, distance) / MODES[mode].rampDistance);
    }

    function laneX(lane) {
        return lane * LANE_WIDTH;
    }

    function nearestLane(x) {
        return Math.max(-1, Math.min(1, Math.round(x / LANE_WIDTH)));
    }

    // Generates the next obstacle row after state.lastRow. Mutates the row
    // bookkeeping on state (lastRow, nextRowDistance, nextObstacleId) and
    // returns the row's obstacles. Invariant: gapLane is free, differs from
    // the previous gap lane by at most one, and the row sits at least the
    // mode's minimum gap after the previous row.
    function generateRow(state) {
        const spec = MODES[state.mode];
        const rng = state.rng;
        const dist = state.nextRowDistance;
        const ramp = rampAt(state.mode, dist);
        const prevGap = state.lastRow ? state.lastRow.gapLane : 0;
        const gapOptions = LANES.filter(lane => Math.abs(lane - prevGap) <= 1);
        const gapLane = gapOptions[Math.floor(rng() * gapOptions.length)];
        const others = LANES.filter(lane => lane !== gapLane);
        const twoProb = spec.twoStart + (spec.twoEnd - spec.twoStart) * ramp;
        const blocked = rng() < twoProb
            ? others
            : [others[Math.floor(rng() * others.length)]];
        const obstacles = blocked.map(lane => ({
            id: state.nextObstacleId++,
            dist,
            lane,
            x: laneX(lane),
            width: OBSTACLE_WIDTH,
            depth: OBSTACLE_DEPTH,
            kind: OBSTACLE_KINDS[Math.floor(rng() * OBSTACLE_KINDS.length)]
        }));
        const row = { dist, gapLane, blocked: blocked.slice() };
        // Internal guard: a broken invariant must fail loudly, never ship a wall.
        if (blocked.includes(gapLane) || blocked.length > 2
            || Math.abs(gapLane - prevGap) > 1
            || (state.lastRow && dist - state.lastRow.dist < spec.gapMin - 1e-9)) {
            throw new Error('obstacle generation invariant violated');
        }
        state.rows.push(row);
        state.lastRow = row;
        const gapBase = spec.gapStart + (spec.gapMin - spec.gapStart) * ramp;
        state.nextRowDistance = dist + gapBase + rng() * spec.gapSpread;
        return obstacles;
    }

    function generateAhead(state) {
        while (state.nextRowDistance < state.distance + GENERATE_AHEAD) {
            state.obstacles.push(...generateRow(state));
        }
        // Drop obstacles and rows well behind the cube.
        const cutoff = state.distance - 20;
        while (state.obstacles.length && state.obstacles[0].dist < cutoff) state.obstacles.shift();
        while (state.rows.length && state.rows[0].dist < cutoff) state.rows.shift();
    }

    function newRun(mode, rng = Math.random) {
        if (!MODES[mode]) throw new Error(`unknown mode: ${mode}`);
        const state = {
            mode,
            rng,
            phase: 'ready', // 'ready' | 'running' | 'paused' | 'crashed'
            distance: 0,
            elapsed: 0, // seconds of running time (pauses excluded)
            x: 0,
            targetLane: 0,
            dragX: null, // continuous steering target while dragging, else null
            obstacles: [],
            rows: [],
            lastRow: null,
            nextRowDistance: FIRST_ROW_DISTANCE,
            nextObstacleId: 1,
            crashObstacleId: null
        };
        generateAhead(state);
        return state;
    }

    function startRun(state) {
        if (state.phase === 'ready' || state.phase === 'paused') state.phase = 'running';
        return state;
    }

    function pauseRun(state) {
        if (state.phase === 'running') state.phase = 'paused';
        return state;
    }

    // Edge-triggered lane change. Also starts a ready run (first steer = go).
    function steer(state, dir) {
        if (state.phase === 'ready') startRun(state);
        if (state.phase !== 'running') return state;
        state.dragX = null;
        state.targetLane = Math.max(-1, Math.min(1, state.targetLane + (dir < 0 ? -1 : 1)));
        return state;
    }

    // Continuous steering while dragging: target x in metres, clamped to the
    // outer lane centres. Passing null ends the drag and snaps to the
    // nearest lane.
    function setDragX(state, x) {
        if (x === null || x === undefined) {
            if (state.dragX !== null) state.targetLane = nearestLane(state.dragX);
            state.dragX = null;
            return state;
        }
        if (state.phase === 'ready') startRun(state);
        if (state.phase !== 'running') return state;
        state.dragX = Math.max(-LANE_WIDTH, Math.min(LANE_WIDTH, x));
        return state;
    }

    function targetX(state) {
        return state.dragX !== null ? state.dragX : laneX(state.targetLane);
    }

    // Axis-aligned collision between the cube (centre state.x / state.distance)
    // and one obstacle. Touching edges exactly does not count as a hit.
    function collides(state, obstacle) {
        return Math.abs(state.distance - obstacle.dist) < (CUBE_SIZE + obstacle.depth) / 2
            && Math.abs(state.x - obstacle.x) < (CUBE_SIZE + obstacle.width) / 2;
    }

    // Advances the run by dt seconds. Returns an event: 'moved', 'crashed',
    // or 'ignored' (not running). Substeps keep each increment under 0.25 m
    // so the cube cannot tunnel through an obstacle at any frame rate.
    function step(state, dt) {
        if (state.phase !== 'running' || !(dt > 0)) return 'ignored';
        const speed = speedAt(state.mode, state.distance);
        const steps = Math.max(1, Math.ceil((speed * dt) / 0.25));
        const sub = dt / steps;
        for (let i = 0; i < steps; i++) {
            const v = speedAt(state.mode, state.distance);
            state.distance += v * sub;
            state.elapsed += sub;
            const tx = targetX(state);
            const dx = tx - state.x;
            const maxMove = LATERAL_SPEED * sub;
            state.x += Math.max(-maxMove, Math.min(maxMove, dx));
            for (const obstacle of state.obstacles) {
                if (obstacle.dist < state.distance - 2) continue;
                if (obstacle.dist > state.distance + 2) break;
                if (collides(state, obstacle)) {
                    state.phase = 'crashed';
                    state.crashObstacleId = obstacle.id;
                    return 'crashed';
                }
            }
        }
        generateAhead(state);
        return 'moved';
    }

    function scoreDistance(state) {
        return Math.floor(state.distance);
    }

    function scoreSeconds(state) {
        return Math.round(state.elapsed);
    }

    function isRecordable(state) {
        return state.phase === 'crashed' && scoreDistance(state) >= MIN_RECORD_DISTANCE;
    }

    // The next row the cube has not passed yet (for autopilots and tests).
    function nextRow(state) {
        return state.rows.find(row => row.dist > state.distance - (CUBE_SIZE + OBSTACLE_DEPTH) / 2) || null;
    }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }

    function isValidEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.distance)
            && entry.distance >= MIN_RECORD_DISTANCE && entry.distance <= MAX_DISTANCE
            && Number.isInteger(entry.seconds) && entry.seconds >= 0 && entry.seconds <= MAX_SECONDS
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }

    // Farthest first, then fastest (same distance sooner), then newest.
    function compareEntries(a, b) {
        return (b.distance - a.distance) || (a.seconds - b.seconds) || (b.timestamp - a.timestamp);
    }

    function normalizeEntries(entries) {
        const clean = (Array.isArray(entries) ? entries : []).filter(isValidEntry)
            .map(entry => ({
                name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME,
                mode: entry.mode, distance: entry.distance, seconds: entry.seconds,
                date: typeof entry.date === 'string' ? entry.date : new Date(entry.timestamp).toISOString(),
                timestamp: entry.timestamp
            })).sort(compareEntries);
        const result = [];
        for (const mode of Object.keys(MODES)) {
            result.push(...clean.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return result;
    }

    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(entry => entry.mode === mode);
    }

    function addLeaderboardEntry(entries, entry) {
        return normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
    }

    function bestDistance(entries, mode) {
        const top = entriesForMode(entries, mode)[0];
        return top ? top.distance : 0;
    }

    return {
        MODES, LANES, LANE_WIDTH, TRACK_WIDTH, CUBE_SIZE,
        OBSTACLE_WIDTH, OBSTACLE_DEPTH, OBSTACLE_KINDS,
        LANE_CHANGE_SECONDS, LATERAL_SPEED, FIRST_ROW_DISTANCE,
        MIN_RECORD_DISTANCE, DEFAULT_PLAYER_NAME, NAME_MAX,
        LEADERBOARD_LIMIT, MAX_DISTANCE, MAX_SECONDS,
        mulberry32, speedAt, rampAt, laneX, nearestLane,
        newRun, startRun, pauseRun, steer, setDragX, targetX,
        collides, step, scoreDistance, scoreSeconds, isRecordable,
        nextRow, sanitizePlayerName, isValidEntry, compareEntries,
        normalizeEntries, entriesForMode, addLeaderboardEntry, bestDistance
    };
});
