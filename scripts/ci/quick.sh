#!/usr/bin/env bash
# Local feedback only. Never publish a status or a reusable green marker.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
base=$(git merge-base HEAD origin/main)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git diff --check "$base" --
pnpm cuvari
git diff --no-renames --name-only --diff-filter=AM -z "$base" -- > "$tmp/files"
git ls-files -o --exclude-standard -z >> "$tmp/files"
helpers=()
app=()
while IFS= read -r -d '' file; do
  case "$file" in
    test/unit/*.test.js) helpers+=("$file");;
    packages/app/src/*.ts|packages/app/src/*.tsx) app+=("./${file#packages/app/}");;
  esac
done < "$tmp/files"
if (( ${#helpers[@]} )); then node --test "${helpers[@]}"; fi
if (( ${#app[@]} )); then
  (cd packages/app && pnpm exec vitest related --run --bail=1 --passWithNoTests "${app[@]}")
fi
if [[ ${1:-} == --browser ]]; then
  node scripts/ci/ci-impact.mjs "$base" > "$tmp/specs"
  pnpm --filter @ductura/app run test:e2e --test-list="$tmp/specs" --max-failures=3
fi
echo "Local preview only: ${#helpers[@]} helper files and ${#app[@]} app inputs. Full CI is still required."
