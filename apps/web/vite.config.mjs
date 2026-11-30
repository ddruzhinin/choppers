import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

function mergedPullRequests() {
  try {
    return execFileSync('git', ['log', '--first-parent', '--format=%s', 'HEAD'], {
      cwd: repo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
  } catch {
    return '';
  }
}

const preview = [process.env.GAME_PR_NUMBER, process.env.AWS_PULL_REQUEST_ID]
  .find(value => /^\d+$/.test(value ?? ''));
const merged = mergedPullRequests().match(/(?:^Merge pull request #| \(#)(\d+)(?:\b)/m)?.[1];
const pr = preview ?? merged;

export default defineConfig({
  define: { __GAME_VERSION__: JSON.stringify(`v${version} · ${pr ? `PR #${pr}` : 'PR unavailable'}`) },
  server: { fs: { allow: [repo] } }
});
