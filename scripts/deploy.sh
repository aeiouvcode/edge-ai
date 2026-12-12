#!/bin/sh
# Deploy path for aeiouvcode.github.io/edge-ai. Checks first, push second, verify served bytes third.
# The order is the point: a check that runs after the push is a report, not a gate.
set -e
# A stale shell has hidden a change three times, so the version bump is mechanical: if any file the
# shell caches changed since the last push, bump edge-shell-vN here rather than remembering to.
SHELL_FILES="index.html chat-worker.js 404.html favicon.svg"
changed=$(git diff --name-only origin/main...HEAD -- $SHELL_FILES | wc -l)
if [ "$changed" -gt 0 ]; then
  node -e '
    const fs=require("fs"); const p="sw.js"; let s=fs.readFileSync(p,"utf8");
    const m=s.match(/edge-shell-v(\d+)/); if(!m){ console.error("no shell version"); process.exit(1); }
    const next=Number(m[1])+1;
    fs.writeFileSync(p, s.replace(/edge-shell-v\d+/, "edge-shell-v"+next));
    console.log("deploy: bumped shell cache to v"+next+" ("+process.argv[1]+" shell files changed)");
  ' "$changed"
  node scripts/check-surface.mjs
  git add sw.js && git -c user.name="Instinct" -c user.email="agent@instinct.local" commit -q -m "bump the shell cache for the files this push changes

deploy.sh does this mechanically: the shell version moved three times by hand after a stale cache hid a change, so it is computed from whether any cached file changed rather than remembered."
fi
node scripts/check-surface.mjs
git push origin main
node scripts/deploy-smoke.mjs
