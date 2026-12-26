const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.CUBERUNNER_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(async () => {
    expect(test.info().errors).toEqual([]);
});

async function gotoReady(page) {
    await page.goto('/');
    await expect(page.locator('#board canvas')).toBeVisible();
    await page.waitForFunction(() => window.cubeRunnerGame && window.cubeRunnerGame.state);
}

test('deals a ready run: 3D canvas renders, stats shown, v1 shell cache', async ({ page }) => {
    await gotoReady(page);
    await expect(page.locator('#distanceCount')).toHaveText('0m');
    await expect(page.locator('#bestCount')).toHaveText('0m');
    await expect(page.locator('#timeCount')).toHaveText('0:00');
    await expect(page.locator('.steer-btn')).toHaveCount(2);
    await expect(page.locator('#notice')).toContainText('Dodge the obstacles');
    // The WebGL canvas actually drew something (screenshot is not a blank panel).
    await page.waitForTimeout(600);
    const shot = await page.locator('#board').screenshot();
    expect(shot.length).toBeGreaterThan(8000);
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'cuberunner-v1'");
    expect(sw).toContain('three.min.js');
    expect(sw).toContain('apple-touch-icon.png');
});

test('start button runs, arrow keys and steer buttons change lanes, space pauses', async ({ page }) => {
    await gotoReady(page);
    await page.locator('#startBtn').click();
    await page.waitForFunction(() => window.cubeRunnerGame.state.distance > 3);
    await expect(page.locator('#distanceCount')).not.toHaveText('0m');

    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => page.evaluate(() => window.cubeRunnerGame.state.targetLane)).toBe(-1);
    await page.locator('.steer-btn[data-dir="right"]').dispatchEvent('pointerdown');
    await expect.poll(() => page.evaluate(() => window.cubeRunnerGame.state.targetLane)).toBe(0);
    await page.keyboard.press('d');
    await expect.poll(() => page.evaluate(() => window.cubeRunnerGame.state.targetLane)).toBe(1);

    await page.keyboard.press(' ');
    await expect.poll(() => page.evaluate(() => window.cubeRunnerGame.state.phase)).toBe('paused');
    const frozen = await page.evaluate(() => window.cubeRunnerGame.state.distance);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.cubeRunnerGame.state.distance)).toBe(frozen);
    await expect(page.locator('#startBtn')).toHaveText('Resume');
});

test('first steer starts a ready run', async ({ page }) => {
    await gotoReady(page);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.cubeRunnerGame.state.phase === 'running'
        && window.cubeRunnerGame.state.distance > 1);
    expect(await page.evaluate(() => window.cubeRunnerGame.state.targetLane)).toBe(1);
});

test('hard mode starts faster than normal', async ({ page }) => {
    await gotoReady(page);
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await page.locator('#startBtn').click();
    await page.waitForFunction(() => window.cubeRunnerGame.state.distance > 2);
    const speed = await page.evaluate(() =>
        CubeRunnerLogic.speedAt(window.cubeRunnerGame.state.mode, window.cubeRunnerGame.state.distance));
    expect(speed).toBeGreaterThan(13.5);
    await expect(page.locator('#speedCount')).toHaveText(/5\d/); // ~50 km/h
});

test('crash shows the result screen and the record saves locally', async ({ page }) => {
    await gotoReady(page);
    await page.locator('#startBtn').click();
    await page.waitForFunction(() => window.cubeRunnerGame.state.distance > 12);
    // Put an obstacle dead ahead in the cube's lane: a guaranteed crash.
    await page.evaluate(() => {
        const s = window.cubeRunnerGame.state;
        s.obstacles = [{ id: 999, dist: s.distance + 6, lane: s.targetLane, x: s.targetLane * CubeRunnerLogic.LANE_WIDTH, width: CubeRunnerLogic.OBSTACLE_WIDTH, depth: CubeRunnerLogic.OBSTACLE_DEPTH, kind: 'block' }];
        s.rows = [{ dist: s.distance + 6, gapLane: 0, blocked: [s.targetLane] }];
        s.nextRowDistance = s.distance + 10000;
    });
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('#resultTitle')).toContainText('Crashed at');
    await expect(page.locator('#nameForm')).toBeVisible();

    await page.locator('#playerName').fill('민수');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('#leaderboardEntries')).toContainText('민수');
    await expect(page.locator('#leaderboardEntries')).toContainText('m ·');
    const stored = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('cuberunner-leaderboard')));
    expect(stored[0].name).toBe('민수');
    expect(stored[0].distance).toBeGreaterThanOrEqual(10);
    expect(stored[0].mode).toBe('normal');
});

test('records screen, language toggle and how-to-play dialog', async ({ page }) => {
    await gotoReady(page);
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await expect(page.locator('#resultTitle')).toHaveText('In Progress');
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();

    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#newGameBtn2')).toHaveText('새 게임');
    await expect(page.locator('#startBtn')).toHaveText('시작');

    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await expect(page.locator('#howToPlayDialog')).toContainText('방향 전환');
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});
