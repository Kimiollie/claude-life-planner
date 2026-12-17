#!/usr/bin/env bash
# Blocks a commit if any staged file contains a term from .private-terms.
# .private-terms is never committed (see .gitignore). One term per line.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
terms_file="$root/.private-terms"

if [ ! -f "$terms_file" ]; then
  exit 0
fi

found=0
while IFS= read -r file; do
  [ -f "$root/$file" ] || continue
  while IFS= read -r term; do
    [ -z "$term" ] && continue
    case "$term" in \#*) continue ;; esac
    if grep -qiF -- "$term" "$root/$file"; then
      echo "Private term found in $file. Commit blocked."
      found=1
    fi
  done < "$terms_file"
done < <(git diff --cached --name-only --diff-filter=ACM)

exit "$found"
