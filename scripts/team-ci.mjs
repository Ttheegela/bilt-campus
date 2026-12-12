// Team CI: tests every branch that changed, rebuilds the `integration` branch from main plus
// every passing teammate branch, logs to the tracking issue, and sends a trace to Langfuse.
//   node scripts/team-ci.mjs test     (read-only job: runs teammates' code, writes ci-results.json)
//   node scripts/team-ci.mjs report   (write job: pushes integration, updates the issue, sends trace)
// DRY_RUN=1 skips every GitHub write and the Langfuse call.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

const MODE = process.argv[2];
const DRY = process.env.DRY_RUN === '1';
const LABEL = 'team-ci-log';
const RESULTS = 'ci-results.json';
const RUN_URL = process.env.GITHUB_RUN_ID
  ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
  : 'local run';

const sh = (cmd, cwd) =>
  execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 300_000, maxBuffer: 20e6 }).trim();
const tail = (s, n = 30) => String(s ?? '').trim().split('\n').slice(-n).join('\n');

function findIssue() {
  if (DRY) return null;
  const list = JSON.parse(sh(`gh issue list --label ${LABEL} --state open --json number,body --limit 1`));
  return list[0] ?? null;
}

function readState(issue) {
  const m = issue?.body?.match(/<!-- team-ci-state (.*?) -->/);
  return m ? JSON.parse(m[1]) : {};
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

// Runs the checks for one checked-out tree. Returns { ok, summary, log }.
function check(dir) {
  const done = [];
  try {
    const files = walk(dir);
    for (const f of files.filter((f) => f.includes('/data/') && f.endsWith('.json'))) {
      try { JSON.parse(readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${f.slice(dir.length + 1)} is not valid JSON: ${e.message}`); }
    }
    done.push('data JSON valid');
    const pkgPath = join(dir, 'package.json');
    const pkg = existsSync(pkgPath) ? JSON.parse(readFileSync(pkgPath, 'utf8')) : null;
    if (pkg?.scripts?.test) {
      sh(existsSync(join(dir, 'package-lock.json')) ? 'npm ci' : 'npm install', dir);
      done.push(tail(sh('npm test 2>&1', dir), 12));
    } else {
      const tests = files.filter((f) => /\.test\.(m?js|ts)$/.test(f));
      if (tests.length) done.push(tail(sh(`node --test ${tests.map((t) => JSON.stringify(t)).join(' ')} 2>&1`, dir), 12));
      else done.push('no tests yet');
    }
    const short = (s) => s.split('\n').filter((l) => /^(#|ℹ) (pass|fail) /.test(l)).join(', ') || s.split('\n').pop();
    return { ok: true, summary: done.map(short).join('; '), log: done.join('\n') };
  } catch (e) {
    return { ok: false, summary: tail(e.message, 1), log: tail(`${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message}`) };
  }
}

function inWorktree(ref, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'team-ci-'));
  sh(`git worktree add --detach ${dir} ${ref}`);
  try { return fn(dir); } finally { sh(`git worktree remove --force ${dir}`); }
}

// Merges the exact tested commits of passing teammate branches into `dir`. Returns { merged, conflicts }.
function mergeInto(dir, branches, shaOf) {
  const merged = [], conflicts = [];
  for (const b of branches) {
    try { sh(`git merge --no-edit --no-ff -m "Merge ${b} (${shaOf(b).slice(0, 7)})" ${shaOf(b)}`, dir); merged.push(b); }
    catch { sh('git merge --abort', dir); conflicts.push(b); }
  }
  return { merged, conflicts };
}

function testMode() {
  const started = Date.now();
  // In Actions, checkout (fetch-depth: 0) already fetched every branch; the test job has no git credentials.
  if (!process.env.GITHUB_ACTIONS) sh(`git fetch --prune origin '+refs/heads/*:refs/remotes/origin/*'`);
  const state = readState(findIssue());
  const names = sh(`git for-each-ref refs/remotes/origin --format='%(refname:strip=3)'`)
    .split('\n').filter((b) => b && b !== 'HEAD' && b !== 'integration');
  const branches = {};
  for (const b of names) {
    const [sha, author, subject] = sh(`git log -1 --format=%H%x09%an%x09%s origin/${b}`).split('\t');
    const changed = state[b]?.sha !== sha;
    const t0 = Date.now();
    const r = changed ? inWorktree(`origin/${b}`, check) : { ok: state[b].ok, summary: 'unchanged', log: '' };
    branches[b] = { sha, short: sha.slice(0, 7), author, subject, changed, ...r, ms: Date.now() - t0 };
    console.log(`${b} ${sha.slice(0, 7)} ${changed ? (r.ok ? 'PASS' : 'FAIL') : 'unchanged'} ${r.summary}`);
  }
  const anyChanged = Object.values(branches).some((b) => b.changed);
  let integration = null;
  if (anyChanged) {
    const passing = names.filter((b) => b !== 'main' && branches[b].ok);
    integration = inWorktree(branches.main.sha, (dir) => {
      const m = mergeInto(dir, passing, (b) => branches[b].sha);
      return { base: branches.main.short, ...m, ...check(dir) };
    });
    console.log(`integration: merged [${integration.merged}] conflicts [${integration.conflicts}] ${integration.ok ? 'PASS' : 'FAIL'}`);
  }
  writeFileSync(RESULTS, JSON.stringify({ runUrl: RUN_URL, started, finished: Date.now(), anyChanged, branches, integration }, null, 2));
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `changed=${anyChanged}\n`, { flag: 'a' });
}

function issueBody(res, state) {
  const rows = Object.entries(res.branches).map(([b, r]) =>
    `| \`${b}\` | \`${r.short}\` ${r.subject.replace(/\|/g, '/')} | ${r.author} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.summary.replace(/\|/g, '/')} |`);
  const i = res.integration;
  return [
    'Automatic log for the team. Every 10 minutes GitHub Actions tests each branch that changed, then rebuilds the `integration` branch from `main` plus every teammate branch whose tests pass. `main` and teammates\' branches are never changed by this job.',
    '',
    `Last update: ${new Date(res.finished).toISOString()} ([run](${res.runUrl}))`,
    '',
    '| Branch | Latest commit | Author | Tests | Detail |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    i ? `**integration**: main \`${i.base}\` + ${i.merged.map((b) => `\`${b}\``).join(', ') || 'nothing'}${i.conflicts.length ? `; merge conflicts, left out: ${i.conflicts.map((b) => `\`${b}\``).join(', ')}` : ''}. Tests ${i.ok ? 'PASS' : 'FAIL'}.` : '',
    '',
    `<!-- team-ci-state ${JSON.stringify(state)} -->`,
  ].join('\n');
}

async function sendTrace(res) {
  const { LANGFUSE_PUBLIC_KEY: pk, LANGFUSE_SECRET_KEY: sk } = process.env;
  const host = process.env.LANGFUSE_HOST || 'https://cloud.langfuse.com';
  if (!pk || !sk || DRY) return console.log('Langfuse: keys not set or dry run, skipping trace');
  const hex = (n) => randomBytes(n).toString('hex');
  const ns = (ms) => String(BigInt(ms) * 1_000_000n);
  const attrs = (o) => Object.entries(o).map(([key, v]) => ({ key, value: { stringValue: String(v) } }));
  const traceId = hex(16), rootId = hex(8);
  const changed = Object.entries(res.branches).filter(([, r]) => r.changed);
  const spans = [
    { traceId, spanId: rootId, name: 'team-ci run', kind: 1, startTimeUnixNano: ns(res.started), endTimeUnixNano: ns(res.finished),
      attributes: attrs({ 'run.url': res.runUrl, 'branches.changed': changed.map(([b]) => b).join(','), 'integration.ok': res.integration?.ok ?? 'n/a' }),
      status: { code: changed.every(([, r]) => r.ok) && res.integration?.ok !== false ? 1 : 2 } },
    ...changed.map(([b, r]) => ({
      traceId, spanId: hex(8), parentSpanId: rootId, name: `test ${b}`, kind: 1,
      startTimeUnixNano: ns(res.started), endTimeUnixNano: ns(res.started + r.ms),
      attributes: attrs({ branch: b, sha: r.sha, author: r.author, result: r.ok ? 'pass' : 'fail', detail: r.summary }),
      status: { code: r.ok ? 1 : 2 },
    })),
  ];
  try {
    const resp = await fetch(`${host}/api/public/otel/v1/traces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(`${pk}:${sk}`).toString('base64') },
      body: JSON.stringify({ resourceSpans: [{ resource: { attributes: attrs({ 'service.name': 'bilt-campus-team-ci' }) }, scopeSpans: [{ scope: { name: 'team-ci' }, spans }] }] }),
    });
    console.log(`Langfuse: HTTP ${resp.status}`);
  } catch (e) {
    console.log(`Langfuse: trace not sent (${e.message})`); // never fail CI over tracing
  }
}

async function reportMode() {
  const res = JSON.parse(readFileSync(RESULTS, 'utf8'));
  const issue = findIssue();
  const state = readState(issue);
  for (const [b, r] of Object.entries(res.branches)) state[b] = { sha: r.sha, ok: r.ok };
  for (const b of Object.keys(state)) if (!res.branches[b]) delete state[b];

  const i = res.integration;
  if (i?.ok && !DRY) {
    // Re-create the same merge (no teammate code runs in this job) and publish it.
    inWorktree(res.branches.main.sha, (dir) => {
      mergeInto(dir, i.merged, (b) => res.branches[b].sha);
      sh('git push --force origin HEAD:refs/heads/integration', dir);
    });
  }

  const lines = Object.entries(res.branches).filter(([, r]) => r.changed).map(([b, r]) =>
    `**${r.ok ? 'PASS' : 'FAIL'}** \`${b}\` at \`${r.short}\` by ${r.author}: ${r.subject}\n${r.summary}` +
    (r.ok ? '' : `\n<details><summary>Log</summary>\n\n\`\`\`\n${r.log}\n\`\`\`\n</details>`));
  if (i) lines.push(`integration: ${i.ok ? (DRY ? 'would publish' : 'published') : 'not published, tests FAIL'} (main + ${i.merged.join(', ') || 'nothing'}${i.conflicts.length ? `; conflicts: ${i.conflicts.join(', ')}` : ''})`);
  const comment = `${lines.join('\n\n')}\n\n[Run](${res.runUrl})`;
  const body = issueBody(res, state);

  if (DRY) { console.log(`--- issue body ---\n${body}\n--- comment ---\n${comment}`); }
  else {
    const write = (f, s) => (writeFileSync(f, s), f);
    if (issue) sh(`gh issue edit ${issue.number} --body-file ${write('body.md', body)}`);
    else sh(`gh issue create --title "Team CI log" --label ${LABEL} --body-file ${write('body.md', body)}`);
    const num = issue?.number ?? findIssue().number;
    sh(`gh issue comment ${num} --body-file ${write('comment.md', comment)}`);
  }
  await sendTrace(res);
}

if (MODE === 'test') testMode();
else if (MODE === 'report') await reportMode();
else { console.error('usage: node scripts/team-ci.mjs test|report'); process.exit(2); }
