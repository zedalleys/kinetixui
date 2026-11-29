/** Schema-v2 additive execution inputs. Static coverage is not a successful execution receipt.
 * No network or wall-clock reads. Receipts bind explicit subjects, observed dimensions, outputs and source partitions.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
const hash = b => createHash('sha256').update(b).digest('hex');
const pascal = s => s.split(/[-_]/).map(x => x[0]?.toUpperCase() + x.slice(1)).join('');
const clean = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
export function safeFile(root, path) { if (typeof path !== 'string' || path.includes('\\') || path.startsWith('/') || path.split('/').includes('..'))
    throw Error('invalid evidence path'); const p = resolve(root, path); if (relative(resolve(root), p).startsWith('..'))
    throw Error('invalid evidence path'); return p; }
export function fileHash(root, path) { return hash(readFileSync(safeFile(root, path))); }
export function partitionFiles(root, roots) { const out = {}; const visit = p => { const abs = safeFile(root, p); if (!existsSync(abs))
    throw Error('missing source partition ' + p); if (statSync(abs).isDirectory()) {
    for (const f of readdirSync(abs).sort())
        if (!['node_modules', 'dist', '.git', '.cache', '.vite', '__pycache__'].includes(f))
            visit(p + '/' + f);
}
else
    out[p] = fileHash(root, p); }; for (const p of roots)
    visit(p); return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b))); }
function exported(root, entry, names, seen = new Set()) {
    if (!existsSync(safeFile(root, entry)) || seen.has(entry))
        return null;
    seen.add(entry);
    const text = clean(readFileSync(safeFile(root, entry), 'utf8'));
    for (const name of names) {
        if (new RegExp('\\bexport\\s+(?:default\\s+)?(?:class|function|const)\\s+' + name + '\\b').test(text))
            return { paths: [entry], symbol: name };
        for (const m of text.matchAll(/export\s*\{([^}]+)\}\s*(?:from\s*["']([^"']+)["'])?/g)) {
            const item = m[1].split(',').map(s => s.trim()).find(s => !s.startsWith('type ') && (s.split(/\s+as\s+/).at(-1) === name));
            if (!item)
                continue;
            const original = item.split(/\s+as\s+/)[0];
            if (!m[2]) {
                if (new RegExp('\\b(?:class|function|const)\\s+' + original + '\\b').test(text))
                    return { paths: [entry], symbol: name };
                continue;
            }
            if (!m[2].startsWith('.'))
                continue;
            const base = relative(resolve(root), resolve(dirname(safeFile(root, entry)), m[2]));
            const file = [base, base + '.ts', base + '.tsx', base + '/index.ts'].find(p => existsSync(safeFile(root, p)) && statSync(safeFile(root, p)).isFile());
            if (!file)
                continue;
            const hit = exported(root, file, [original], new Set(seen));
            if (hit)
                return { paths: [entry, ...hit.paths], symbol: name };
        }
    }
    return null;
}
export function sourceFor(root, manifest, id, platform, trail = new Set()) {
    const c = manifest.components[id], def = manifest.platformDefinitions[platform];
    if (!c || !def || trail.has(id))
        return { implemented: false, exported: false, reason: 'invalid source reference' };
    trail.add(id);
    if (c.composition) {
        const p = sourceFor(root, manifest, c.composition, platform, trail);
        return { ...p, composition: c.composition };
    }
    const stems = [pascal(id), pascal(c.sourceNames?.[platform] ?? id)];
    if (platform === 'React' || platform === 'Angular') {
        const entry = platform === 'React' ? 'packages/ui/src/index.ts' : 'packages/ui-angular/src/public-api.ts';
        const names = stems.flatMap(n => platform === 'React' ? [n, 'Kinetix' + n] : ['Kx' + n, 'Kinetix' + n]);
        let hit = exported(root, entry, names);
        if (!hit && platform === 'React') {
            const module = 'packages/ui/src/components/' + id + '.tsx';
            const body = existsSync(safeFile(root, module)) ? clean(readFileSync(safeFile(root, module), 'utf8')) : '';
            const hasRoot = stems.some(n => new RegExp('\\b(?:class|function|const)\\s+' + n + '\\b').test(body));
            if (!hasRoot) {
                const index = clean(readFileSync(safeFile(root, entry), 'utf8'));
                for (const m of index.matchAll(/export\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g))
                    if (m[2] === './components/' + id) {
                        const members = m[1].split(',').map(s => s.trim()).filter(s => !s.startsWith('type ')).map(s => s.split(/\s+as\s+/).at(-1)).filter(s => /^[A-Z]/.test(s));
                        hit = exported(root, entry, members);
                        if (hit)
                            break;
                    }
            }
        }
        return hit ? { implemented: true, exported: true, ...hit, proof: 'local public export and implementation' } : { implemented: false, exported: false, paths: [entry], reason: 'missing implementation or required public export' };
    }
    const dirs = { SwiftUI: ['Sources/KinetixUI', '.swift'], Compose: ['ui/src/main/kotlin/com/kinetixui/ui', '.kt'], Flutter: ['lib/src', '.dart'] };
    const spec = dirs[platform];
    if (!spec)
        return { implemented: false, exported: false, reason: 'unknown source platform' };
    const dir = def.dir + '/' + spec[0], names = new Set([id, id.replaceAll('-', '_'), id.replaceAll('-', ''), ...stems, ...stems.map(n => 'Kinetix' + n)].map(s => (s + spec[1]).toLowerCase()));
    const file = existsSync(safeFile(root, dir)) ? readdirSync(safeFile(root, dir)).find(f => names.has(f.toLowerCase())) : null;
    if (!file)
        return { implemented: false, exported: false, reason: 'missing platform source' };
    const path = dir + '/' + file, text = clean(readFileSync(safeFile(root, path), 'utf8'));
    let visible = platform === 'SwiftUI' ? /\bpublic\s+(?:struct|class|enum|func)\b/.test(text) : platform === 'Compose' ? /\b(?:fun|class|object)\s+(?:<[^>]+>\s+)?Kinetix/.test(text) : /\bclass\s+Kinetix/.test(text);
    const paths = [path];
    if (platform === 'Flutter') {
        const index = ['lib/kinetix_ui.dart', 'lib/kinetixui.dart'].map(p => def.dir + '/' + p).find(p => existsSync(safeFile(root, p)));
        visible = visible && !!index && readFileSync(safeFile(root, index), 'utf8').includes("src/" + file);
        if (index)
            paths.push(index);
    }
    return { implemented: visible, exported: visible, paths, proof: platform === 'Flutter' ? 'public Dart type and library export' : 'public source declaration (not compile/runtime)', ...(visible ? {} : { reason: 'missing public platform declaration/export' }) };
}
export const OBSERVATIONS = ['build', 'interaction', 'accessibility', 'keyboard', 'automatedAccessibility', 'rtl', 'largeText', 'reducedMotion', 'visual', 'nativeRendered', 'screenReader', 'physicalDevice', 'independentReview', 'packed', 'published', 'website'];
const ENV = { chromium: { platforms: ['React', 'Angular'], kinds: ['interaction', 'accessibility', 'keyboard', 'automatedAccessibility', 'rtl', 'largeText', 'reducedMotion', 'visual'] }, jsdom: { platforms: ['React', 'Angular'], kinds: ['interaction', 'accessibility', 'keyboard', 'rtl', 'largeText'] }, 'ng-packagr': { platforms: ['Angular'], kinds: ['build', 'packed'] }, 'node-build': { platforms: ['React', 'Angular'], kinds: ['build', 'packed'] }, xctest: { platforms: ['SwiftUI'], kinds: ['build', 'interaction', 'accessibility'] }, robolectric: { platforms: ['Compose'], kinds: ['build', 'interaction', 'accessibility'] }, flutter_test: { platforms: ['Flutter'], kinds: ['build', 'interaction', 'accessibility'] }, 'ios-simulator-xcuitest': { platforms: ['SwiftUI'], kinds: ['nativeRendered', 'interaction', 'accessibility', 'rtl', 'largeText'] }, 'android-emulator-compose': { platforms: ['Compose'], kinds: ['nativeRendered', 'interaction', 'accessibility', 'rtl', 'largeText'] }, 'flutter-integration-emulator': { platforms: ['Flutter'], kinds: ['nativeRendered', 'interaction', 'accessibility', 'rtl', 'largeText'] }, 'npm-artifact': { platforms: ['React', 'Angular'], kinds: ['published'] } };
function citation(root, ref) { const m = typeof ref === 'string' && ref.match(/^(.+):(\d+)-(\d+)$/); if (!m)
    throw Error('invalid evidence citation'); const n = readFileSync(safeFile(root, m[1]), 'utf8').trimEnd().split('\n').length; if (+m[2] < 1 || +m[3] < +m[2] || +m[3] > n)
    throw Error('invalid evidence citation bounds'); }
function artifactFiles(bytes) { const data = gunzipSync(bytes), out = {}; for (let i = 0; i + 512 <= data.length;) {
    const h = data.subarray(i, i + 512), name = h.subarray(0, 100).toString().replace(/\0.*$/s, ''), size = parseInt(h.subarray(124, 136).toString().replace(/\0.*$/s, '').trim() || '0', 8);
    if (!name)
        break;
    if (!Number.isSafeInteger(size) || size < 0)
        throw Error('invalid package artifact');
    out[name] = data.subarray(i + 512, i + 512 + size);
    i += 512 + Math.ceil(size / 512) * 512;
} return out; }
export function validateBoundReceipt(root, index, r, manifest, blocks = {}) {
    const errors = [];
    const check = (v, msg) => { if (!v)
        errors.push(msg); };
    try {
        const [type, id, ...extra] = String(index.artifact).split(':');
        const entry = type === 'component' ? manifest.components[id] : type === 'block' ? blocks[id] : null;
        check(!!entry && !extra.length, 'invalid component or block reference');
        check(r.artifact === index.artifact, 'receipt belongs to another component');
        check(r.platform === index.platform, 'receipt belongs to another platform');
        check(type === 'component' ? !!entry?.platforms?.includes(r.platform) : !!entry?.sources?.[r.platform], 'unsupported artifact platform');
        check(r.schemaVersion === 1 && typeof r.id === 'string' && r.id.trim(), 'invalid receipt identity');
        check(r.result === 'PASS' && r.skipped === 0 && Number.isInteger(r.executed) && r.executed > 0 && r.executed >= (r.assertions?.length ?? Infinity), 'missing evidence is not success');
        check(Array.isArray(r.assertions) && r.assertions.length > 0 && new Set(r.assertions).size === r.assertions.length && r.assertions.every(s => typeof s === 'string' && s.trim()), 'missing executed assertions');
        check(typeof r.fixture === 'string' && r.fixture.trim() && existsSync(safeFile(root, r.fixture)), 'missing executed fixture');
        const env = ENV[r.execution?.environment];
        check(!!env && env.platforms.includes(r.platform), 'invalid runtime environment');
        check(['local', 'hosted-ci', 'registry'].includes(r.execution?.origin), 'invalid execution origin');
        check(Array.isArray(r.execution?.command) && r.execution.command.length > 0 && r.execution.command.every(x => typeof x === 'string' && x.trim()), 'missing execution method');
        if (r.execution?.origin === 'hosted-ci')
            check(/^https:\/\/github.com\/[^/]+\/[^/]+\/actions\/runs\/\d+/.test(r.execution.runURL ?? '') && r.execution.head === r.source?.commit, 'missing exact hosted CI receipt');
        check(Array.isArray(r.limitations) && r.limitations.every(x => typeof x === 'string'), 'missing receipt limitations');
        check(Array.isArray(r.observations) && r.observations.length > 0 && r.observations.every(k => OBSERVATIONS.includes(k) && env?.kinds.includes(k)), 'unsupported evidence dimension/environment');
        if (r.observations?.some(k => ['interaction', 'accessibility', 'nativeRendered'].includes(k)))
            check(r.observed?.includes('rendering') && r.observed?.includes('semantics'), 'missing rendering or semantic evidence');
        const def = manifest.platformDefinitions[r.platform];
        check(/^[a-f0-9]{40}$/.test(r.source?.commit ?? ''), 'invalid source identity');
        check(Array.isArray(r.source?.roots) && r.source.roots.includes(def?.dir), 'missing conservative package source partition');
        const current = partitionFiles(root, r.source?.roots ?? []);
        check(Object.hasOwn(current, r.fixture), 'fixture not bound to source identity');
        check(JSON.stringify(current) === JSON.stringify(r.source?.files), 'stale evidence receipt');
        // The actual claimed commit must contain the same package/source blobs. Full-tree equivalence is never inferred.
        const tree = execFileSync('git', ['ls-tree', '-r', r.source?.commit ?? 'invalid', '--', ...(r.source?.roots ?? [])], { cwd: root, encoding: 'utf8' });
        const blobs = new Map(tree.trim().split('\n').filter(Boolean).map(l => { const m = l.match(/^\d+ blob ([a-f0-9]+)\t(.+)$/); return m ? [m[2], m[1]] : []; }));
        for (const path of Object.keys(current)) {
            const b = readFileSync(safeFile(root, path));
            const oid = createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex');
            check(blobs.get(path) === oid, 'source commit partition mismatch: ' + path);
        }
        check(Array.isArray(r.outputs) && r.outputs.length > 0, 'missing output artifact');
        for (const o of r.outputs ?? [])
            check(fileHash(root, o.path) === o.sha256, 'invalid output artifact digest');
        citation(root, r.citation);
        check((r.outputs ?? []).some(o => r.citation.startsWith(o.path + ':')), 'citation is not a verified output');
        if (r.observations?.includes('published')) {
            check(r.execution.origin === 'registry', 'local artifact is not public distribution');
            const d = r.distribution;
            check(d?.coordinate === def?.distribution?.coordinate && typeof d.version === 'string', 'invalid distribution identity');
            const bytes = readFileSync(safeFile(root, d.artifact)), metadata = JSON.parse(readFileSync(safeFile(root, d.metadata), 'utf8'));
            check(metadata.name === d.coordinate && metadata.version === d.version && metadata.dist?.integrity === 'sha512-' + createHash('sha512').update(bytes).digest('base64'), 'invalid published artifact integrity');
            const a = artifactFiles(bytes), pkg = JSON.parse(a['package/package.json']?.toString() ?? 'null');
            check(pkg?.name === d.coordinate && pkg?.version === d.version, 'published package identity mismatch');
            const proof = sourceFor(root, manifest, id, r.platform);
            check(d.symbol === proof.symbol && d.declaration && a['package/' + d.declaration]?.toString().includes(d.symbol), 'component absent from distributed artifact');
            check(r.outputs.some(o => o.path === d.artifact) && r.outputs.some(o => o.path === d.metadata), 'distribution outputs not verified');
        }
    }
    catch (e) {
        errors.push('invalid evidence: ' + e.message);
    }
    return [...new Set(errors)];
}
export function loadReceipts(root, manifest, blocks = {}) {
    const p = safeFile(root, 'verification.receipts.json');
    if (!existsSync(p))
        return { receipts: [], errors: [] };
    const index = JSON.parse(readFileSync(p, 'utf8'));
    const receipts = [], errors = [], seen = new Set();
    if (index.schemaVersion !== 1 || !Array.isArray(index.receipts))
        return { receipts, errors: ['invalid canonical receipt index'] };
    for (const item of index.receipts) {
        try {
            const r = JSON.parse(readFileSync(safeFile(root, item.file), 'utf8'));
            const issues = validateBoundReceipt(root, item, r, manifest, blocks);
            if (seen.has(r.id))
                issues.push('duplicate receipt identity');
            seen.add(r.id);
            errors.push(...issues.map(e => item.file + ': ' + e));
            if (!issues.length)
                receipts.push({ ...r, receiptFile: item.file, applicability: 'source-partition-equivalent; not entire-candidate certification' });
        }
        catch (e) {
            errors.push(item.file + ': invalid receipt ' + e.message);
        }
    }
    return { receipts, errors };
}
