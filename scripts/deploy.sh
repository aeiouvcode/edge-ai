#!/bin/sh
# Deploy path for aeiouvcode.github.io/edge-ai. Checks first, push second, verify served bytes third.
# The order is the point: a check that runs after the push is a report, not a gate.
set -e
# The bar, as five gates, printed before anything is pushed. A gate that cannot be evaluated for this
# change is declared NOT APPLICABLE with its reason; a gate that is missing, unrun or marked failed
# stops the push. This runs first so a stale ledger stops the deploy before it creates a commit.
node scripts/gate-ledger.mjs
# A stale shell has hidden a change three times, so the version bump is mechanical: if any file the
# shell caches changed since the last push, bump edge-shell-vN here rather than remembering to.
SHELL_FILES="index.html chat-worker.js 404.html favicon.svg artifact-note.js capability-tests.js"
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
# The secret scan. Separate from check-surface because they answer different questions: the surface
# checks ask whether the page's own rules are intact, this asks whether a credential got into a file.
node scripts/check-secrets.mjs
# The fresh-origin gate: a 200 and a grep of the served HTML both pass on a page that throws before it
# renders, and twice a diagnostics edit has gone live that way. So nothing is pushed until the
# document has actually run in a browser that cannot be holding an older copy. Exit 3 means this
# machine has no browser to test with, which refuses by default rather than passing silently.
set +e
node scripts/fresh-origin-gate.mjs; gate=$?
set -e
if [ "$gate" -eq 3 ] && [ "${EDGE_SKIP_FRESH_ORIGIN:-0}" = "1" ]; then
  echo "deploy: fresh-origin gate UNAVAILABLE on this machine; skipping because EDGE_SKIP_FRESH_ORIGIN=1"
elif [ "$gate" -ne 0 ]; then
  echo "deploy: REFUSING TO PUSH - the fresh-origin gate did not pass (exit $gate)"
  exit 1
fi
git push origin main
node scripts/deploy-smoke.mjs
