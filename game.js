const {
    MODES, LANE_WIDTH, TRACK_WIDTH, CUBE_SIZE, newRun, startRun, pauseRun,
    steer, setDragX, step, speedAt, scoreDistance, scoreSeconds, isRecordable,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry, bestDistance
} = CubeRunnerLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'cuberunner-';

const I18N = {
    en: {
        distance: 'Distance', best: 'Best', speed: 'km/h', time: 'Time',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        newGame: 'New Game', start: 'Start', pause: 'Pause', resume: 'Resume',
        records: 'Records', leaderboard: 'Leaderboard',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'Cube Runner track',
        steerLabel: 'Steer', steerLeft: 'Steer left', steerRight: 'Steer right',
        ready: 'Dodge the obstacles! Tap Start, swipe, or press ← →.',
        paused: 'Paused.',
        crashed: metres => `Crashed at ${metres} m!`,
        tooShort: metres => `Crashed at ${metres} m — reach 10 m to save a record.`,
        inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewGame: 'Abandon this run and start a new one?',
        confirmMode: 'Switching mode abandons this run. Continue?',
        status: metres => `${metres} metres.`,
        recordLine: (metres, seconds) => `${metres} m · ${formatTime(seconds)}`,
        htpSteerTitle: 'Steer —',
        htpSteer: 'The cube runs forward by itself and keeps speeding up. Swipe or drag on the track, tap the ◀ ▶ buttons, or use the arrow keys / A-D to change lanes and dodge the obstacles. Space starts and pauses.',
        htpCrashTitle: 'Crash —',
        htpCrash: 'Hitting an obstacle ends the run. Your score is the distance in metres; reach at least 10 m to save a record. Every row of obstacles leaves a free lane, and the free lane moves at most one lane per row, so there is always a way through.',
        htpRecordTitle: 'Records —',
        htpRecord: 'Records rank by farthest distance, then fastest time (the same distance reached sooner).',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: starts at 10 m/s, up to 25 m/s. Hard: starts at 14 m/s, up to 31 m/s, with denser obstacles.',
        htpAssistTitle: 'Note —',
        htpAssist: 'Keys: ←/→ or A/D steer, Space start/pause, N new game. A run is not saved mid-way; refreshing starts a new run.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.',
        webglFail: 'WebGL is not available in this browser, so the 3D track cannot be drawn.'
    },
    ko: {
        distance: '거리', best: '최고', speed: 'km/h', time: '시간',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        newGame: '새 게임', start: '시작', pause: '일시정지', resume: '계속',
        records: '기록 보기', leaderboard: '리더보드',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '큐브 러너 트랙',
        steerLabel: '방향 전환', steerLeft: '왼쪽으로', steerRight: '오른쪽으로',
        ready: '장애물을 피하세요! 시작 버튼, 스와이프, ← → 키로 출발합니다.',
        paused: '일시정지 중입니다.',
        crashed: metres => `${metres}m에서 충돌!`,
        tooShort: metres => `${metres}m에서 충돌 — 기록을 저장하려면 10m 이상 달려야 합니다.`,
        inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewGame: '이 런을 버리고 새 런을 시작할까요?',
        confirmMode: '모드를 바꾸면 이 런이 사라집니다. 계속할까요?',
        status: metres => `${metres}미터.`,
        recordLine: (metres, seconds) => `${metres}m · ${formatTime(seconds)}`,
        htpSteerTitle: '방향 전환 —',
        htpSteer: '큐브는 저절로 앞으로 달리며 점점 빨라집니다. 트랙을 스와이프·드래그하거나 ◀ ▶ 버튼, 방향키/A-D로 차선을 바꿔 장애물을 피하세요. 스페이스는 시작/일시정지입니다.',
        htpCrashTitle: '충돌 —',
        htpCrash: '장애물에 부딪히면 런이 끝납니다. 점수는 거리(m)이며, 10m 이상 달려야 기록을 저장할 수 있습니다. 모든 장애물 줄에는 빈 차선이 하나 있고, 빈 차선은 줄마다 최대 한 칸만 이동하므로 항상 빠져나갈 길이 있습니다.',
        htpRecordTitle: '기록 —',
        htpRecord: '기록은 거리 먼 순, 그다음 시간 빠른 순(같은 거리를 더 빨리)입니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 10m/s에서 시작해 최대 25m/s. 어려움: 14m/s에서 시작해 최대 31m/s, 장애물이 더 빽빽합니다.',
        htpAssistTitle: '참고 —',
        htpAssist: '키: ←/→ 또는 A/D 방향 전환, 스페이스 시작/일시정지, N 새 게임. 런 중간 저장은 없어 새로고침하면 새 런이 시작됩니다.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.',
        webglFail: '이 브라우저에서는 WebGL을 쓸 수 없어 3D 트랙을 그릴 수 없습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function formatTime(totalSeconds) {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, distance, seconds }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, distance, seconds })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, distance, seconds) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, distance, seconds,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
    getBest(mode) {
        return bestDistance(this.remoteEntries || this.entries, mode);
    }
}

// --- three.js track -------------------------------------------------------
// World: the cube sits near z=0 and the world scrolls towards the camera.
// An obstacle at logic distance d renders at z = -(d - state.distance).
// logic.js is the source of truth for position and collisions; this class
// only draws the state it is handed.
const SEGMENT_LENGTH = 6;
const SEGMENT_COUNT = 30; // 180 m of track, recycled
const OBSTACLE_STYLE = {
    block: { color: 0xe53935, edge: 0xb71c1c, height: 1.2 },
    barrier: { color: 0x8e24aa, edge: 0x4a148c, height: 0.75 },
    pillar: { color: 0x00897b, edge: 0x004d40, height: 2.2 }
};

class Track3D {
    constructor(container, onWebglFail) {
        this.container = container;
        this.crashElapsed = null;
        try {
            this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch (error) {
            console.warn('WebGL unavailable.', error);
            onWebglFail();
            this.renderer = null;
            return;
        }
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(this.renderer.domElement);

        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(0xdcefff, 48, 125);
        this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 260);
        const hemi = new THREE.HemisphereLight(0xffffff, 0xbbdefb, 1.15);
        this.scene.add(hemi);
        const sun = new THREE.DirectionalLight(0xffffff, 2.0);
        sun.position.set(7, 14, 6);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.left = -11;
        sun.shadow.camera.right = 11;
        sun.shadow.camera.top = 14;
        sun.shadow.camera.bottom = -14;
        this.scene.add(sun);

        // Grass either side of the track.
        const grass = new THREE.Mesh(
            new THREE.PlaneGeometry(90, 240),
            new THREE.MeshStandardMaterial({ color: 0xa5d6a7, roughness: 1 })
        );
        grass.rotation.x = -Math.PI / 2;
        grass.position.set(0, -0.34, -80);
        grass.receiveShadow = true;
        this.scene.add(grass);

        // Recycled track segments with alternating shades and lane dashes.
        this.segments = [];
        const segGeo = new THREE.BoxGeometry(TRACK_WIDTH, 0.3, SEGMENT_LENGTH);
        const segMats = [0xf7fbff, 0xd6ecfd].map(color =>
            new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
        const dashGeo = new THREE.BoxGeometry(0.13, 0.04, 2.4);
        const dashMat = new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.8 });
        for (let i = 0; i < SEGMENT_COUNT; i++) {
            const segment = new THREE.Mesh(segGeo, segMats[i % 2]);
            segment.receiveShadow = true;
            for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
                const dash = new THREE.Mesh(dashGeo, dashMat);
                dash.position.set(x, 0.17, 0);
                segment.add(dash);
            }
            this.scene.add(segment);
            this.segments.push(segment);
        }
        this.segMats = segMats;

        // Blue rails along both edges.
        const railMat = new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.6 });
        for (const side of [-1, 1]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 240), railMat);
            rail.position.set(side * (TRACK_WIDTH / 2 + 0.16), 0.12, -80);
            this.scene.add(rail);
        }

        // Roadside cones/trees, recycled like the segments.
        this.decor = [];
        const decorColors = [0x43a047, 0xfb8c00, 0x1e88e5, 0xe53935];
        for (let i = 0; i < 28; i++) {
            const side = i % 2 ? 1 : -1;
            const cone = new THREE.Mesh(
                new THREE.ConeGeometry(0.85, 2.4, 8),
                new THREE.MeshStandardMaterial({ color: decorColors[i % decorColors.length], roughness: 0.85 })
            );
            cone.castShadow = true;
            cone.userData = { side, offset: Math.floor(i / 2) * 13 + (i % 2) * 6.5 };
            this.scene.add(cone);
            this.decor.push(cone);
        }

        // Obstacle pool: unit boxes scaled to the logic footprint, height by kind.
        this.obstaclePool = [];
        const obstacleGeo = new THREE.BoxGeometry(1, 1, 1);
        this.obstacleMats = {};
        for (const [kind, style] of Object.entries(OBSTACLE_STYLE)) {
            this.obstacleMats[kind] = new THREE.MeshStandardMaterial({ color: style.color, roughness: 0.65 });
        }
        for (let i = 0; i < 36; i++) {
            const mesh = new THREE.Mesh(obstacleGeo, this.obstacleMats.block);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const edges = new THREE.LineSegments(
                new THREE.EdgesGeometry(obstacleGeo),
                new THREE.LineBasicMaterial({ color: 0x37474f })
            );
            mesh.add(edges);
            mesh.visible = false;
            this.scene.add(mesh);
            this.obstaclePool.push(mesh);
        }

        // The runner cube (same orange as the Bloxorz block).
        const side = new THREE.MeshStandardMaterial({ color: 0xf57c00, roughness: 0.55 });
        const top = new THREE.MeshStandardMaterial({ color: 0xffb74d, roughness: 0.45 });
        const bottom = new THREE.MeshStandardMaterial({ color: 0xbf360c, roughness: 0.7 });
        this.cube = new THREE.Mesh(
            new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE),
            [side, side, top, bottom, side, side]
        );
        this.cube.castShadow = true;
        this.cube.rotation.order = 'YXZ';
        const cubeEdges = new THREE.LineSegments(
            new THREE.EdgesGeometry(this.cube.geometry),
            new THREE.LineBasicMaterial({ color: 0xbf360c })
        );
        this.cube.add(cubeEdges);
        this.scene.add(this.cube);

        this.resize();
        if (window.ResizeObserver) {
            new ResizeObserver(() => this.resize()).observe(container);
        }
    }

    get available() { return Boolean(this.renderer); }

    resize() {
        if (!this.renderer) return;
        const width = this.container.clientWidth || 300;
        const height = this.container.clientHeight || 300;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    // Draws one frame from the logic state. crashElapsed is seconds since the
    // crash (null while alive) and only drives the tip-over animation.
    sync(state, crashElapsed) {
        if (!this.available) return;
        const distance = state.distance;
        const total = SEGMENT_LENGTH * SEGMENT_COUNT;
        this.segments.forEach((segment, i) => {
            const rel = ((i * SEGMENT_LENGTH - distance) % total + total) % total;
            segment.position.set(0, -0.15, 12 - rel - SEGMENT_LENGTH / 2);
            const worldDist = distance + (12 - segment.position.z);
            segment.material = this.segMats[Math.floor(worldDist / SEGMENT_LENGTH) % 2];
        });
        for (const cone of this.decor) {
            const rel = ((cone.userData.offset - distance) % 182 + 182) % 182;
            cone.position.set(cone.userData.side * 6.4, 0.86, 10 - rel);
        }

        let poolIndex = 0;
        for (const obstacle of state.obstacles) {
            const ahead = obstacle.dist - distance;
            if (ahead < -6) continue;
            if (ahead > 115 || poolIndex >= this.obstaclePool.length) break;
            const mesh = this.obstaclePool[poolIndex++];
            const style = OBSTACLE_STYLE[obstacle.kind];
            mesh.material = this.obstacleMats[obstacle.kind];
            mesh.scale.set(obstacle.width, style.height, obstacle.depth);
            mesh.position.set(obstacle.x, style.height / 2, -ahead);
            mesh.visible = true;
        }
        for (; poolIndex < this.obstaclePool.length; poolIndex++) {
            this.obstaclePool[poolIndex].visible = false;
        }

        // Rolling cube: rotation follows distance, centre height follows the
        // square cross-section so corners never sink into the track.
        const roll = -distance / (CUBE_SIZE / 2);
        const half = CUBE_SIZE / 2;
        let cubeY = half * (Math.abs(Math.cos(roll)) + Math.abs(Math.sin(roll)));
        let tip = 0;
        if (crashElapsed !== null) {
            const p = Math.min(1, crashElapsed / 0.55);
            tip = -1.15 * (1 - Math.pow(1 - p, 2));
            cubeY += Math.sin(p * Math.PI) * 0.55;
        }
        const lean = Math.max(-0.4, Math.min(0.4, (state.x - (state.dragX !== null ? state.dragX : state.targetLane * LANE_WIDTH)) * 0.22));
        this.cube.position.set(state.x, cubeY, 0);
        this.cube.rotation.set(roll + tip, lean * 0.7, lean);

        const portrait = this.camera.aspect < 0.85;
        const shake = crashElapsed !== null && crashElapsed < 0.35
            ? Math.sin(crashElapsed * 70) * 0.09 * (1 - crashElapsed / 0.35) : 0;
        this.camera.position.set(
            state.x * 0.45 + shake,
            portrait ? 7.4 : 6.4,
            portrait ? 9.0 : 8.6
        );
        this.camera.lookAt(state.x * 0.55, 0.4, -13);
        this.renderer.render(this.scene, this.camera);
    }
}

class CubeRunnerGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.state = null;
        this.submitted = true;
        this.generation = 0;
        this.crashAt = null;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.CUBERUNNER_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.initElements();
        this.track3d = new Track3D(this.boardElement, () => {
            this.noticeElement.textContent = t('webglFail');
        });
        this.initLanguage();
        const savedMode = readStorage('mode');
        this.deal(savedMode === 'hard' ? 'hard' : DEFAULT_MODE);
        this.loadRemoteLeaderboard();
        this.lastFrame = performance.now();
        const frame = now => {
            requestAnimationFrame(frame);
            this.tick(now);
        };
        requestAnimationFrame(frame);
    }

    get phase() { return this.state ? this.state.phase : 'ready'; }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.distanceElement = $('distanceCount');
        this.bestElement = $('bestCount');
        this.speedElement = $('speedCount');
        this.timeElement = $('timeCount');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalDistance = $('finalDistance');
        this.finalTime = $('finalTime');
        this.finalBest = $('finalBest');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.startBtn = $('startBtn');

        $('newGameBtn2').addEventListener('click', () => this.confirmNewGame());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.startBtn.addEventListener('click', () => this.toggleStartPause());
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        document.querySelectorAll('.steer-btn').forEach(button => {
            button.addEventListener('pointerdown', event => {
                event.preventDefault();
                this.steer(button.dataset.dir === 'left' ? -1 : 1);
            });
        });

        // Drag on the track steers continuously; a quick flick is a lane
        // change; a plain tap starts/resumes.
        let drag = null;
        this.boardElement.addEventListener('pointerdown', event => {
            drag = {
                startX: event.clientX, startY: event.clientY,
                cubeX: this.state ? this.state.x : 0,
                startedAt: performance.now(), moved: false
            };
            this.boardElement.setPointerCapture(event.pointerId);
        });
        this.boardElement.addEventListener('pointermove', event => {
            if (!drag) return;
            const dx = event.clientX - drag.startX;
            if (Math.abs(dx) > 6) drag.moved = true;
            if (drag.moved && this.phase === 'running') {
                const metresPerPixel = 10 / Math.max(1, this.boardElement.clientWidth);
                setDragX(this.state, drag.cubeX + dx * metresPerPixel);
            }
        });
        const endDrag = event => {
            if (!drag) return;
            const dx = event.clientX - drag.startX;
            const quick = performance.now() - drag.startedAt < 260;
            const wasMoved = drag.moved;
            drag = null;
            if (quick && Math.abs(dx) > 44) {
                this.steer(dx > 0 ? 1 : -1); // flick: one lane
            } else if (wasMoved) {
                setDragX(this.state, null); // release: snap to nearest lane
            } else if (this.phase === 'ready' || this.phase === 'paused') {
                this.toggleStartPause();
            }
        };
        this.boardElement.addEventListener('pointerup', endDrag);
        this.boardElement.addEventListener('pointercancel', () => {
            drag = null;
            if (this.state) setDragX(this.state, null);
        });
        this.boardElement.addEventListener('contextmenu', event => event.preventDefault());

        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            const key = event.key;
            if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
                event.preventDefault();
                this.steer(-1);
            } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
                event.preventDefault();
                this.steer(1);
            } else if (key === ' ' || key === 'ArrowUp' || key === 'w' || key === 'W'
                || key === 'p' || key === 'P' || key === 'Escape') {
                event.preventDefault();
                this.toggleStartPause();
            } else if (key === 'n' || key === 'N') this.confirmNewGame();
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.phase === 'running') {
                pauseRun(this.state);
                this.noticeElement.textContent = t('paused');
                this.render();
            }
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) {
                if (this.phase === 'running') {
                    pauseRun(this.state);
                    this.render();
                }
                this.howToPlayDialog.showModal();
            }
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (this.state && this.phase === 'ready') this.noticeElement.textContent = t('ready');
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        this.mode = mode;
        writeStorage('mode', mode);
        this.generation++;
        this.submitted = true;
        this.crashAt = null;
        this.state = newRun(mode);
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready');
        this.render();
        this.loadRemoteLeaderboard();
    }

    tick(now) {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
        this.lastFrame = now;
        if (!this.state || this.gameScreen.classList.contains('hidden')) return;
        if (this.phase === 'running' && !document.hidden) {
            const event = step(this.state, dt);
            if (event === 'crashed') this.onCrash();
        }
        const crashElapsed = this.crashAt === null ? null : (now - this.crashAt) / 1000;
        this.track3d.sync(this.state, crashElapsed);
        this.render();
    }

    steer(dir) {
        if (!this.state || this.phase === 'crashed' || this.phase === 'paused') return;
        steer(this.state, dir); // also starts a ready run
        if (this.phase === 'running') this.noticeElement.textContent = '';
        this.render();
    }

    toggleStartPause() {
        if (!this.state || this.phase === 'crashed') return;
        if (this.phase === 'running') {
            pauseRun(this.state);
            this.noticeElement.textContent = t('paused');
        } else {
            startRun(this.state);
            this.noticeElement.textContent = '';
        }
        this.render();
    }

    onCrash() {
        this.crashAt = performance.now();
        const metres = scoreDistance(this.state);
        this.submitted = !isRecordable(this.state);
        this.noticeElement.textContent = isRecordable(this.state)
            ? t('crashed', metres) : t('tooShort', metres);
        this.render();
        const gen = this.generation;
        delay(1100).then(() => { if (gen === this.generation) this.showResult(); });
    }

    isInProgress() {
        return this.state && (this.phase === 'running' || this.phase === 'paused')
            && this.state.distance > 0;
    }
    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) return;
        this.deal(this.mode);
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); this.render(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
        this.render();
    }

    showResult() {
        if (this.phase === 'running') pauseRun(this.state);
        const crashed = this.phase === 'crashed';
        const metres = this.state ? scoreDistance(this.state) : 0;
        this.resultTitle.textContent = crashed ? t('crashed', metres) : t('inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalDistance.textContent = `${metres}m`;
        this.finalTime.textContent = formatTime(this.state ? scoreSeconds(this.state) : 0);
        this.finalBest.textContent = `${this.leaderboard.getBest(this.mode)}m`;
        this.renderLeaderboard();

        const awaitingName = crashed && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', crashed);
        if (awaitingName) this.playerNameInput.focus();
        else (crashed ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
        this.render();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.phase !== 'crashed' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            distance: scoreDistance(this.state), seconds: scoreSeconds(this.state)
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.distance, result.seconds);
        this.nameForm.classList.add('hidden');
        this.finalBest.textContent = `${this.leaderboard.getBest(this.mode)}m`;
        this.newGameBtn.focus();
        this.renderLeaderboard();
        this.render();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) {
            this.renderLeaderboard();
            this.render();
        }
    }

    renderLeaderboard() {
        if (!this.leaderboardEntries) return;
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', entry.distance, entry.seconds);
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
        this.track3d.resize();
        if (this.state) this.track3d.sync(this.state, null);
    }

    render() {
        if (!this.state) return; // language init renders before the first deal
        const metres = scoreDistance(this.state);
        this.distanceElement.textContent = `${metres}m`;
        this.bestElement.textContent = `${Math.max(this.leaderboard.getBest(this.mode), metres)}m`;
        this.speedElement.textContent = this.phase === 'ready'
            ? '0' : `${Math.round(speedAt(this.mode, this.state.distance) * 3.6)}`;
        this.timeElement.textContent = formatTime(scoreSeconds(this.state));
        this.startBtn.textContent = this.phase === 'running' ? t('pause')
            : this.phase === 'paused' ? t('resume') : t('start');
        this.startBtn.disabled = this.phase === 'crashed';
        this.statusElement.textContent = t('status', metres);
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new CubeRunnerGame();
        window.cubeRunnerGame = game; // exposed for e2e tests and debugging
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
