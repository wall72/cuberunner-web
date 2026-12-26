const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

test('speed ramps with distance and caps per mode', () => {
    assert.equal(L.speedAt('normal', 0), 10);
    assert.equal(L.speedAt('hard', 0), 14);
    assert.ok(L.speedAt('normal', 500) > L.speedAt('normal', 100));
    assert.equal(L.speedAt('normal', 100000), 25);
    assert.equal(L.speedAt('hard', 100000), 31);
    assert.ok(L.speedAt('hard', 300) > L.speedAt('normal', 300));
});

test('new run starts ready, clear runway, obstacles generated ahead', () => {
    const s = L.newRun('normal', L.mulberry32(1));
    assert.equal(s.phase, 'ready');
    assert.equal(s.distance, 0);
    assert.equal(s.x, 0);
    assert.ok(s.obstacles.length > 0);
    assert.ok(s.obstacles.every(o => o.dist >= L.FIRST_ROW_DISTANCE));
    assert.equal(L.step(s, 1 / 60), 'ignored', 'ready run does not move');
    assert.equal(s.distance, 0);
    assert.throws(() => L.newRun('easy'), /unknown mode/);
});

test('steering changes lane, clamps at the edges, first steer starts', () => {
    const s = L.newRun('normal', L.mulberry32(2));
    L.steer(s, -1);
    assert.equal(s.phase, 'running');
    assert.equal(s.targetLane, -1);
    L.steer(s, -1);
    assert.equal(s.targetLane, -1, 'clamped');
    L.steer(s, 1); L.steer(s, 1);
    assert.equal(s.targetLane, 1);
    // Cube glides to the lane centre at the lateral speed.
    for (let i = 0; i < 60; i++) L.step(s, 1 / 60);
    assert.ok(Math.abs(s.x - L.laneX(1)) < 1e-9);
    assert.ok(s.distance > 9 && s.distance < 12, `about 10 m in 1 s, got ${s.distance}`);
});

test('drag steering is continuous, clamped, and snaps to a lane on release', () => {
    const s = L.newRun('normal', L.mulberry32(3));
    L.setDragX(s, 99);
    assert.equal(s.phase, 'running');
    assert.equal(s.dragX, L.LANE_WIDTH, 'clamped to outer lane centre');
    L.setDragX(s, 1.4);
    for (let i = 0; i < 60; i++) L.step(s, 1 / 60);
    assert.ok(Math.abs(s.x - 1.4) < 1e-9);
    L.setDragX(s, null);
    assert.equal(s.dragX, null);
    assert.equal(s.targetLane, 1, 'snaps to nearest lane');
});

test('collision is an AABB check; edge contact and adjacent lanes are safe', () => {
    const s = L.newRun('normal', L.mulberry32(4));
    const obstacle = { id: 999, dist: 50, lane: 0, x: 0, width: L.OBSTACLE_WIDTH, depth: L.OBSTACLE_DEPTH, kind: 'block' };
    s.distance = 50; s.x = 0;
    assert.ok(L.collides(s, obstacle));
    s.x = L.laneX(1);
    assert.ok(!L.collides(s, obstacle), 'adjacent lane centre clears');
    s.x = (L.CUBE_SIZE + L.OBSTACLE_WIDTH) / 2 + 0.001;
    assert.ok(!L.collides(s, obstacle), 'exact edge contact is not a hit');
    s.x = 0; s.distance = 50 + (L.CUBE_SIZE + L.OBSTACLE_DEPTH) / 2 + 0.001;
    assert.ok(!L.collides(s, obstacle));
    s.distance = 50.5;
    assert.ok(L.collides(s, obstacle));
});

test('step crashes into an obstacle in the way and stops the run', () => {
    const s = L.newRun('normal', L.mulberry32(5));
    s.obstacles = [{ id: 7, dist: 20, lane: 0, x: 0, width: L.OBSTACLE_WIDTH, depth: L.OBSTACLE_DEPTH, kind: 'block' }];
    s.rows = [{ dist: 20, gapLane: 1, blocked: [0] }];
    s.nextRowDistance = 10000;
    L.startRun(s);
    let event = 'moved';
    for (let i = 0; i < 600 && event === 'moved'; i++) event = L.step(s, 1 / 60);
    assert.equal(event, 'crashed');
    assert.equal(s.phase, 'crashed');
    assert.equal(s.crashObstacleId, 7);
    assert.ok(s.distance > 19 && s.distance < 20, `crash at the obstacle face, got ${s.distance}`);
    assert.equal(L.step(s, 1 / 60), 'ignored', 'crashed run does not move');
    assert.ok(L.isRecordable(s));
});

test('a huge frame step cannot tunnel through an obstacle', () => {
    const s = L.newRun('hard', L.mulberry32(6));
    s.distance = 5000; // at the speed cap
    s.obstacles = [{ id: 8, dist: 5010, lane: 0, x: 0, width: L.OBSTACLE_WIDTH, depth: L.OBSTACLE_DEPTH, kind: 'pillar' }];
    s.rows = [{ dist: 5010, gapLane: -1, blocked: [0] }];
    s.nextRowDistance = 20000;
    L.startRun(s);
    assert.equal(L.step(s, 2), 'crashed', '2 s frame still collides');
});

test('pause freezes distance and elapsed time', () => {
    const s = L.newRun('normal', L.mulberry32(7));
    L.startRun(s);
    L.step(s, 0.5);
    const { distance, elapsed } = s;
    L.pauseRun(s);
    assert.equal(L.step(s, 1), 'ignored');
    assert.equal(s.distance, distance);
    assert.equal(s.elapsed, elapsed);
    L.startRun(s);
    assert.equal(L.step(s, 0.1), 'moved');
});

test('generation invariant: every row has a free gap lane, gap moves <= 1 lane, rows spaced', () => {
    for (const mode of ['normal', 'hard']) {
        const spec = L.MODES[mode];
        const s = L.newRun(mode, L.mulberry32(99));
        L.startRun(s);
        const seen = new Map();
        while (s.distance < 20000) {
            for (const row of s.rows) seen.set(row.dist, row);
            const row = L.nextRow(s);
            if (row) {
                while (s.targetLane < row.gapLane) L.steer(s, 1);
                while (s.targetLane > row.gapLane) L.steer(s, -1);
            }
            L.step(s, 1 / 30);
        }
        const rows = [...seen.values()].sort((a, b) => a.dist - b.dist);
        assert.ok(rows.length > 1000, `${mode}: audited ${rows.length} rows`);
        let prev = null;
        let twoBlocked = 0;
        for (const row of rows) {
            assert.ok(row.blocked.length >= 1 && row.blocked.length <= 2, 'never a full wall');
            assert.ok(!row.blocked.includes(row.gapLane), 'gap lane is free');
            assert.equal(new Set(row.blocked).size, row.blocked.length, 'no duplicate lanes');
            if (row.blocked.length === 2) twoBlocked++;
            if (prev) {
                assert.ok(Math.abs(row.gapLane - prev.gapLane) <= 1, 'gap moves at most one lane');
                assert.ok(row.dist - prev.dist >= spec.gapMin - 1e-9, 'minimum row spacing');
            }
            prev = row;
        }
        const share = twoBlocked / rows.length;
        assert.ok(share > spec.twoStart && share < 0.85,
            `${mode}: two-blocked share ${share.toFixed(3)} ramps up`);
        assert.equal(s.phase, 'running', 'gap-following autopilot survived the audit');
    }
});

// --- Fairness simulation ---------------------------------------------------
// Perfect autopilot: heads for the next row's gap lane immediately. If any
// generated sequence were impossible, this bot would crash.
// Human-ish autopilot: same plan, but each row's reaction delay is sampled
// (mean 0.30 s — a player sees rows coming and anticipates; the bot's clock
// only starts when the previous row is passed) and 3% of rows it first
// steers for a blocked lane and has to correct.
function perfectRun(mode, seed, cap) {
    const s = L.newRun(mode, L.mulberry32(seed));
    L.startRun(s);
    while (s.phase === 'running' && s.distance < cap) {
        const row = L.nextRow(s);
        if (row) {
            while (s.targetLane < row.gapLane) L.steer(s, 1);
            while (s.targetLane > row.gapLane) L.steer(s, -1);
        }
        L.step(s, 1 / 60);
    }
    return s;
}

function humanRun(mode, seed, cap) {
    const rng = L.mulberry32(seed * 7919 + 13);
    const s = L.newRun(mode, L.mulberry32(seed));
    L.startRun(s);
    let plannedRow = null, reactAt = 0, wrongUntil = -1;
    const sampleDelay = () => {
        const g = (rng() + rng() + rng() + rng() - 2) / 2;
        return Math.max(0.05, 0.30 + g * 0.55);
    };
    while (s.phase === 'running' && s.distance < cap) {
        const row = L.nextRow(s);
        if (row && row !== plannedRow) {
            plannedRow = row;
            reactAt = s.elapsed + sampleDelay();
            wrongUntil = rng() < 0.03 ? reactAt + 0.22 : -1;
        }
        if (row && s.elapsed >= reactAt) {
            const target = s.elapsed < wrongUntil ? row.blocked[0] : row.gapLane;
            while (s.targetLane < target) L.steer(s, 1);
            while (s.targetLane > target) L.steer(s, -1);
        }
        L.step(s, 1 / 60);
    }
    return s;
}

test('simulation: perfect autopilot never crashes (no impossible walls)', () => {
    for (const mode of ['normal', 'hard']) {
        for (let i = 0; i < 200; i++) {
            const s = perfectRun(mode, 20261226 + i, 3000);
            assert.equal(s.phase, 'running', `${mode} seed ${i} crashed at ${s.distance}`);
            assert.ok(s.distance >= 3000);
        }
    }
});

test('simulation: human-ish autopilot, 1000 runs per mode, sane distance spread', () => {
    const expected = {
        normal: { medianMin: 600, medianMax: 1200 },
        hard: { medianMin: 220, medianMax: 550 }
    };
    for (const mode of ['normal', 'hard']) {
        const distances = [];
        for (let i = 0; i < 1000; i++) {
            distances.push(Math.floor(humanRun(mode, 20261226 + i, 5000).distance));
        }
        distances.sort((a, b) => a - b);
        const median = distances[500];
        const max = distances[distances.length - 1];
        assert.ok(distances[0] >= L.MIN_RECORD_DISTANCE, `${mode}: even the worst run is recordable`);
        assert.ok(median >= expected[mode].medianMin && median <= expected[mode].medianMax,
            `${mode}: median ${median} m in band`);
        assert.ok(max > median * 1.3, `${mode}: max ${max} m shows headroom for skill`);
    }
});

test('leaderboard ranks by distance desc, seconds asc, newest; per mode top 20', () => {
    const entry = (name, mode, distance, seconds, timestamp) =>
        ({ name, mode, distance, seconds, timestamp });
    const entries = L.normalizeEntries([
        entry('a', 'normal', 500, 60, 1),
        entry('b', 'normal', 800, 90, 2),
        entry('c', 'normal', 800, 80, 3),
        entry('d', 'normal', 800, 80, 4),
        entry('h', 'hard', 300, 30, 5),
        entry('short', 'normal', 5, 3, 6), // below MIN_RECORD_DISTANCE
        entry('bad', 'easy', 999, 1, 7),
        null, 'junk'
    ]);
    assert.deepEqual(L.entriesForMode(entries, 'normal').map(e => e.name), ['d', 'c', 'b', 'a']);
    assert.deepEqual(L.entriesForMode(entries, 'hard').map(e => e.name), ['h']);
    assert.equal(L.bestDistance(entries, 'normal'), 800);
    assert.equal(L.bestDistance(entries, 'hard'), 300);
    assert.equal(L.bestDistance([], 'normal'), 0);

    const many = Array.from({ length: 30 }, (_, i) => entry(`p${i}`, 'normal', 100 + i, 60, i + 1));
    const top = L.entriesForMode(many, 'normal');
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'farthest first');
});

test('name sanitising matches the Apps Script rules', () => {
    assert.equal(L.sanitizePlayerName('  민수  '), '민수');
    assert.equal(L.sanitizePlayerName('a\u0001b'), 'a b');
    assert.equal(L.sanitizePlayerName('x'.repeat(40)).length, 12);
    assert.equal(L.sanitizePlayerName(42), '');
    const [entry] = L.normalizeEntries([{ name: '', mode: 'normal', distance: 100, seconds: 9, timestamp: 1 }]);
    assert.equal(entry.name, '익명');
});
