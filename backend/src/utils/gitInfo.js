const { execSync } = require('child_process');

let cachedCommit = null;

/**
 * Resolves the Git commit hash from deployment environment variables or local Git HEAD.
 * Never returns a fabricated hash.
 */
function getCommitHash() {
  if (cachedCommit) return cachedCommit;

  const envCommit =
    process.env.RENDER_GIT_COMMIT ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GIT_COMMIT ||
    process.env.COMMIT_SHA;

  if (envCommit && envCommit.trim()) {
    cachedCommit = envCommit.trim().slice(0, 7);
    return cachedCommit;
  }

  try {
    const sha = execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    })
      .toString()
      .trim();
    if (sha) {
      cachedCommit = sha;
      return cachedCommit;
    }
  } catch {
    // Not inside a git working tree or git CLI unavailable
  }

  return 'uncommitted';
}

module.exports = { getCommitHash };
