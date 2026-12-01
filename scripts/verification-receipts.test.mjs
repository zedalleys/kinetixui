import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { partitionFiles, fileHash, validateBoundReceipt, sourceFor, loadReceipts } from './verification-receipts.mjs';
import { levelFrom } from './evidence-levels.mjs';
const manifest = { platformDefinitions: { React: { dir: 'packages/ui', distribution: { coordinate: '@kinetixui/ui' } } }, components: { table: { platforms: ['React'] }, button: { platforms: ['React'] } } };
function fixture() { const root = mkdtempSync(join(tmpdir(), 'v1-receipt-')); const put = (p, s) => { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), s); }; put('packages/ui/src/index.ts', 'export function Table() {}\nexport function Button() {}\n'); put('fixtures/table.mjs', '// synthetic receipt-validation fixture, never product evidence\n'); put('receipts/pass.log', 'build completed\nsemantics and interaction observed\n'); execFileSync('git', ['init', '-q'], { cwd: root }); execFileSync('git', ['add', '.'], { cwd: root }); execFileSync('git', ['-c', 'user.name=V1 Test', '-c', 'user.email=v1-test@example.invalid', 'commit', '-qm', 'synthetic fixture'], { cwd: root }); const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); const r = { schemaVersion: 1, id: 'table-local-build', artifact: 'component:table', platform: 'React', fixture: 'fixtures/table.mjs', result: 'PASS', skipped: 0, executed: 2, assertions: ['compiled', 'export resolved'], execution: { origin: 'local', environment: 'node-build', command: ['node', 'fixtures/table.mjs'] }, source: { commit, roots: ['packages/ui', 'fixtures/table.mjs'], files: partitionFiles(root, ['packages/ui', 'fixtures/table.mjs']) }, outputs: [{ path: 'receipts/pass.log', sha256: fileHash(root, 'receipts/pass.log') }], citation: 'receipts/pass.log:1-2', observations: ['build'], limitations: ['Synthetic validator fixture only'] }; return { root, r, put, done: () => rmSync(root, { recursive: true, force: true }) }; }
const index = { artifact: 'component:table', platform: 'React' };
test('valid source-bound local build remains build only; static test declarations are not receipts', () => { const f = fixture(); try {
    assert.deepEqual(validateBoundReceipt(f.root, index, f.r, manifest), []);
    assert.equal(levelFrom({ implemented: true, build: true }), 'build');
    assert.equal(levelFrom({ implemented: true, build: false, interaction: ['chromium'], accessibility: ['chromium'] }), 'source');
    assert.equal(sourceFor(f.root, manifest, 'table', 'React').exported, true);
}
finally {
    f.done();
} });
const controls = [
    ['other-component', r => r.artifact = 'component:button', /another component/],
    ['other-platform', r => r.platform = 'Angular', /another platform/],
    ['unknown-reference', r => r.artifact = 'component:missing', /another component/],
    ['runtime-from-compilation', r => r.observations.push('interaction', 'accessibility'), /unsupported evidence dimension/],
    ['local-build-is-not-hosted', r => r.execution.origin = 'hosted-ci', /hosted CI receipt/],
    ['publication-is-not-build', r => r.observations.push('published'), /unsupported evidence dimension/],
    ['invalid-environment', r => r.execution.environment = 'imaginary-browser', /invalid runtime environment/],
    ['missing-semantics', r => { r.execution.environment = 'chromium'; r.observations = ['interaction', 'accessibility']; r.observed = ['rendering']; }, /semantic evidence/],
    ['citation-out-of-bounds', r => r.citation = 'receipts/pass.log:1-99', /citation bounds/],
    ['output-modified', r => r.outputs[0].sha256 = 'bad', /digest/],
    ['skipped', r => r.skipped = 1, /not success/],
    ['missing-fixture', r => r.fixture = 'fixtures/missing.mjs', /missing executed fixture/],
    ['fabricated-assertion-count', r => r.executed = 1, /not success/],
    ['stale-source', r => r.source.files['packages/ui/src/index.ts'] = 'bad', /stale evidence receipt/],
    ['wrong-source-commit', r => r.source.commit = '0'.repeat(40), /invalid evidence|partition mismatch/],
];
for (const [id, mutate, expected] of controls)
    test(id, () => { const f = fixture(); try {
        assert.deepEqual(validateBoundReceipt(f.root, index, f.r, manifest), []);
        mutate(f.r);
        assert.match(validateBoundReceipt(f.root, index, f.r, manifest).join('\n'), expected);
    }
    finally {
        f.done();
    } });
test('source-only port has no build or distribution; missing actual export rejects availability', () => { const f = fixture(); try {
    f.put('packages/ui/src/index.ts', 'export function TableBody() {}\n');
    assert.equal(sourceFor(f.root, manifest, 'table', 'React').implemented, false);
    assert.equal(levelFrom({ implemented: true, build: false }), 'source');
}
finally {
    f.done();
} });
test('actual runtime and headless dimensions remain distinct', () => { const f = fixture(); try {
    const r = { ...f.r, execution: { ...f.r.execution, environment: 'chromium' }, observations: ['interaction', 'accessibility'], observed: ['rendering', 'semantics'] };
    assert.deepEqual(validateBoundReceipt(f.root, index, r, manifest), []);
    assert.equal(levelFrom({ implemented: true, build: true, interaction: ['chromium'], accessibility: ['chromium'] }), 'runtime');
    assert.equal(levelFrom({ implemented: true, build: true, interaction: ['jsdom'], accessibility: ['jsdom'] }), 'headless');
    assert.equal(levelFrom({ implemented: true, build: true, interaction: ['chromium'], accessibility: [] }), 'build');
}
finally {
    f.done();
} });
test('duplicate receipt identities fail canonical input loading', () => { const f = fixture(); try {
    f.put('receipts/table.json', JSON.stringify(f.r));
    f.put('verification.receipts.json', JSON.stringify({ schemaVersion: 1, receipts: [{ ...index, file: 'receipts/table.json' }, { ...index, file: 'receipts/table.json' }] }));
    assert.match(loadReceipts(f.root, manifest).errors.join('\n'), /duplicate receipt identity/);
}
finally {
    f.done();
} });
