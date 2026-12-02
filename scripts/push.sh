#!/usr/bin/env bash
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

key_path="${SSH_KEY_PATH:-$HOME/.ssh/ssh_github}"
remote="${1:-origin}"
branch="${2:-$(git branch --show-current)}"

if [[ -z "$branch" ]]; then
  echo "No current branch. Pass a branch name as the second argument." >&2
  exit 2
fi
if [[ ! -r "$key_path" ]]; then
  echo "SSH key is missing or unreadable: $key_path" >&2
  echo "Set SSH_KEY_PATH to the key GitHub recognizes." >&2
  exit 2
fi

eval "$(ssh-agent -s)" >/dev/null
cleanup() {
  ssh-agent -k >/dev/null 2>&1 || true
}
trap cleanup EXIT

ssh-add "$key_path"
ssh -T git@github.com || status=$?
if [[ "${status:-0}" -ne 1 ]]; then
  echo "GitHub SSH authentication failed (expected ssh -T exit code 1 on success)." >&2
  exit "${status:-1}"
fi

git push "$remote" "$branch"
