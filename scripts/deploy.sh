#!/bin/sh
# Deploy path for aeiouvcode.github.io/edge-ai. Checks first, push second, verify served bytes third.
# The order is the point: a check that runs after the push is a report, not a gate.
set -e
node scripts/check-surface.mjs
git push origin main
node scripts/deploy-smoke.mjs
