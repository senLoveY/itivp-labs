#!/usr/bin/env bash
set -euo pipefail

revision="$(git rev-parse --verify "${1:-HEAD}^{commit}")"
key="${2:?Pass the path to the SSH key}"
known_hosts="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/known_hosts"
git archive --format=tar.gz "$revision" |
  ssh -T -i "$key" -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15 \
    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$known_hosts" \
    courseworkdeploy@51.250.45.65 \
    "umask 077; mkdir -p ~/microblog/releases; flock ~/microblog/deploy.lock bash -ec 'dir=~/microblog/releases/$revision; mkdir -p \"\$dir\"; tar -xzf - -C \"\$dir\"; bash \"\$dir/deploy/apply.sh\"'"
