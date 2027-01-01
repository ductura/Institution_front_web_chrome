#!/usr/bin/env bash
# ZEL-WEB-CI-INSTALL-DEPS, ZEL-WEB-CI-INSTALL-WITH-DEPS: runs a Playwright command that installs the browsers'
# system packages through apt, and survives a runner whose apt sources come up without the Ubuntu archive.
#
# Usage: bash scripts/ci/pw-install-deps.sh <pnpm filter | -> [playwright arguments]
#   bash scripts/ci/pw-install-deps.sh @ductura/app                                  # install-deps chromium
#   bash scripts/ci/pw-install-deps.sh @ductura/app install --with-deps chromium
#   bash scripts/ci/pw-install-deps.sh - install --with-deps chromium firefox webkit   # `-`: the root package
#
# Some hosted runners ran `apt-get update` against the Microsoft source only: no Ubuntu archive line was fetched,
# so every font package was "Unable to locate" and the job failed before its first test. On a failure this script
# prints what apt sees, adds the public Ubuntu archive as an extra source, waits and tries again, three tries in
# all. Nothing is skipped: if the last try fails, the step fails with apt's own error.
set -uo pipefail

filter="${1:?usage: pw-install-deps.sh <pnpm filter | -> [playwright arguments]}"
shift
if [ "$#" -eq 0 ]; then set -- install-deps chromium; fi
tries="${PW_DEPS_TRIES:-3}"
wait_s="${PW_DEPS_WAIT:-15}"
# PW_DEPS_SOURCES_DIR and PW_DEPS_OS_RELEASE exist only so test/unit/ci-install-deps.test.js can run the script.

playwright() {
  if [ "$filter" = - ]; then
    pnpm exec playwright "$@"
  else
    pnpm --filter "$filter" exec playwright "$@"
  fi
}

# Adds the archive once. Returns non-zero (and the caller goes on with the next try) when it cannot tell the release.
add_ubuntu_archive() {
  local file="${PW_DEPS_SOURCES_DIR:-/etc/apt/sources.list.d}/zz-ductura-ubuntu-archive.sources"
  [ -f "$file" ] && return 0
  local os_release="${PW_DEPS_OS_RELEASE:-/etc/os-release}" suite=""
  if [ -r "$os_release" ]; then
    suite="$(. "$os_release" 2>/dev/null && printf '%s' "${VERSION_CODENAME:-}")"
  fi
  if [ -z "$suite" ]; then
    echo "pw-install-deps: no VERSION_CODENAME in $os_release, the Ubuntu archive is not added"
    return 1
  fi
  local arch
  arch="$(dpkg --print-architecture)"
  local uri=http://archive.ubuntu.com/ubuntu security=http://security.ubuntu.com/ubuntu
  if [ "$arch" != amd64 ] && [ "$arch" != i386 ]; then
    uri=http://ports.ubuntu.com/ubuntu-ports
    security=$uri
  fi
  printf '%s\n' \
    "Types: deb" "URIs: $uri" "Suites: $suite $suite-updates $suite-backports" \
    "Components: main restricted universe multiverse" "Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg" "" \
    "Types: deb" "URIs: $security" "Suites: $suite-security" \
    "Components: main restricted universe multiverse" "Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg" |
    sudo tee "$file" > /dev/null || return 1
  echo "pw-install-deps: added the Ubuntu archive as an extra apt source ($uri, $suite)"
}

# Native system stack: a cache hit for browser binaries alone proves nothing.
# Use Playwright's own apt simulation. Missing packages or a failed probe
# fall through to the normal signed update and bounded retries.
if [[ "$filter" == - && "$*" == "install-deps chromium" ]] &&
    playwright install-deps --dry-run chromium; then
  echo "Playwright verified Chromium system dependencies"
  exit 0
fi

for try in $(seq 1 "$tries"); do
  if playwright "$@"; then
    [ "$try" -gt 1 ] && echo "pw-install-deps: installed on try $try of $tries"
    exit 0
  fi
  echo "::warning title=Browser system dependencies::try $try of $tries failed"
  echo "pw-install-deps: apt sources on this runner:"
  apt-get indextargets --format '$(SITE) $(RELEASE)' 2>/dev/null | sort -u || true
  [ "$try" -eq "$tries" ] && break
  add_ubuntu_archive || true
  sleep $((wait_s * try))
done
echo "::error title=Browser system dependencies::failed after $tries tries"
exit 1
