const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', distance: 812, seconds: 52 };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', distance: 812, seconds: 52 });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard', distance: 10, seconds: 0 }));
    assert.ok(sandbox.validateSubmission_({ ...valid, distance: 1000000, seconds: 86400 }));
});

test('validateSubmission_ rejects bad modes, distances and seconds', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined },
        { distance: 0 }, { distance: 9 }, { distance: -1 }, { distance: 1000001 }, { distance: 12.5 }, { distance: '812' }, { distance: undefined },
        { seconds: -1 }, { seconds: 86401 }, { seconds: 1.5 }, { seconds: '52' }, { seconds: undefined }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by distance desc, seconds asc, newest first, per mode, keeps 20', () => {
    const row = (timestamp, name, mode, distance, seconds) => [timestamp, name, mode, distance, seconds];
    const rows = [row(1, 'a', 'normal', 500, 40), row(2, 'b', 'normal', 800, 90),
        row(3, 'c', 'normal', 800, 45), row(4, 'd', 'normal', 800, 45),
        row(5, 'h', 'hard', 300, 60), row(6, 'x', 'easy', 9999, 1),
        row(7, 'y', 'normal', 5, 10), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['d', 'c', 'b', 'a', 'h']);
    assert.equal(result[0].seconds, 45);
    assert.equal(result[0].distance, 800);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', 100 + i, 60));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'farthest first');
});
