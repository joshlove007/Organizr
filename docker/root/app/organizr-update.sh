#!/bin/bash
# In-place update for Organizr images built from this repository. Organizr runs this from
# Settings > Updates > Update Now (as the abc user): organizr-update.sh <owner/repo> <branch>
set -u
# php-fpm runs this as abc with HOME pointing at /root
[[ -w "${HOME:-/nonexistent}" ]] || export HOME=/tmp XDG_CONFIG_HOME=/tmp
REPO="${1:-${ORGANIZR_REPO:-joshlove007/Organizr}}"
BRANCH="${2:-v2-master}"
DEST=/config/www/organizr
if ! [[ "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ && "$BRANCH" =~ ^[A-Za-z0-9_./-]+$ ]]; then
  echo "Invalid repository or branch"
  exit 1
fi
git_dest() { git -c safe.directory='*' -C "$DEST" "$@"; }
echo "Updating Organizr from $REPO ($BRANCH)"
rm -f "$DEST/.git/index.lock"
if ! timeout 120 git -c safe.directory='*' -C "$DEST" fetch -q --no-tags "https://github.com/$REPO" "+$BRANCH:refs/organizr/remote"; then
  echo "Could not download $REPO $BRANCH from GitHub"
  exit 1
fi
if git_dest merge-base --is-ancestor refs/organizr/remote HEAD; then
  echo "Already up to date"
else
  # Untracked files (data/, custom plugins/themes, user images) are left alone.
  git_dest reset -q --hard refs/organizr/remote || exit 1
fi
git_dest rev-parse HEAD >"$DEST/Github.txt"
echo "Organizr is at $(cat "$DEST/Github.txt")"