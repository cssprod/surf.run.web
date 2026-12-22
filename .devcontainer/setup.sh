#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
branch=recovery/december-09-baseline
origin=$(git remote get-url origin)
case "${origin,,}" in
  https://github.com/cssprod/surf.run.web|https://github.com/cssprod/surf.run.web.git|git@github.com:cssprod/surf.run.web.git) ;;
  *) echo "Expected the cssprod/surf.run.web GitHub origin" >&2; exit 1 ;;
esac
if [[ "$(git branch --show-current)" != "$branch" ]]; then
  echo "Expected $branch. No branches were changed." >&2
  exit 1
fi
git status --short --branch
git rev-parse HEAD
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Local changes detected. Setup stopped before installing dependencies." >&2
  exit 1
fi
node --version
npm ci --no-audit --no-fund
