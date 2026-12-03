#!/usr/bin/env bash
set -euo pipefail

mode=${1:-hooks}
if [[ $# -gt 1 || ( $mode != hooks && $mode != --scanner-only ) ]]; then
  printf '%s\n' 'Usage: bash scripts/install-publication-guard.sh [--scanner-only]' >&2
  exit 2
fi

cd "$(git rev-parse --show-toplevel)"
if [[ $mode == hooks ]]; then
  existing_hooks=$(git config --get core.hooksPath || true)
  if [[ -n $existing_hooks && $existing_hooks != .githooks ]]; then
    printf '%s\n' 'An existing core.hooksPath is configured. Integrate the publication hooks there before continuing.' >&2
    exit 1
  fi
  for hook in pre-commit pre-push; do
    if [[ -e $(git rev-parse --git-path "hooks/$hook") ]]; then
      printf '%s\n' 'An existing Git hook is installed. Integrate the publication checks with it before continuing.' >&2
      exit 1
    fi
  done
fi

version=8.30.1
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) platform=darwin_arm64; digest=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  Darwin-x86_64) platform=darwin_x64; digest=dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
  Linux-aarch64|Linux-arm64) platform=linux_arm64; digest=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  Linux-x86_64) platform=linux_x64; digest=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  *) printf '%s\n' 'The publication scanner has no pinned build for this platform.' >&2; exit 1 ;;
esac

tools_dir="$(git rev-parse --path-format=absolute --git-common-dir)/clinic-tools"
scanner="$tools_dir/gitleaks"
mkdir -p "$tools_dir"
if [[ ! -x $scanner || $("$scanner" version) != "$version" ]]; then
  download_dir=$(mktemp -d "$tools_dir/install.XXXXXXXX")
  trap 'rm -f "$download_dir/archive.tar.gz" "$download_dir/gitleaks"; rmdir "$download_dir"' EXIT
  archive="gitleaks_${version}_${platform}.tar.gz"
  curl -fsSL --retry 2 "https://github.com/gitleaks/gitleaks/releases/download/v${version}/${archive}" -o "$download_dir/archive.tar.gz"
  printf '%s  %s\n' "$digest" "$download_dir/archive.tar.gz" | shasum -a 256 -c -
  tar -xzf "$download_dir/archive.tar.gz" -C "$download_dir" gitleaks
  mv "$download_dir/gitleaks" "$scanner"
fi

if [[ $mode == hooks ]]; then
  git config --local core.hooksPath .githooks
  printf '%s\n' 'Publication checks installed for local commits and pushes.'
fi
