#!/usr/bin/env bash
# ZEL-WEB-CI-INSTALL-DEPS: installs the browser's system packages (`playwright install-deps chromium`) for one
# workspace package and survives a runner whose apt sources come up without the Ubuntu archive.
#
# Usage: bash scripts/ci/pw-install-deps.sh <pnpm filter>, e.g. @ductura/app
#
# Some hosted runners ran `apt-get update` against the Microsoft source only: no Ubuntu archive line was fetched,
# so every font package was "Unable to locate" and the job failed before its first test. On a failure this script
# prints what apt sees, adds the public Ubuntu archive as an extra source, waits and tries again, three tries in
# all. Nothing is skipped: if the last try fails, the step fails with apt's own error.
set -uo pipefail

filter="${1:?usage: pw-install-deps.sh <pnpm filter>}"
tries="${PW_DEPS_TRIES:-3}"
wait_s="${PW_DEPS_WAIT:-15}"
# PW_DEPS_SOURCES_DIR and PW_DEPS_OS_RELEASE exist only so test/unit/ci-install-deps.test.js can run the script.

add_ubuntu_archive() {
  local file="${PW_DEPS_SOURCES_DIR:-/etc/apt/sources.list.d}/zz-ductura-ubuntu-archive.sources"
  [ -f "$file" ] && return 0
  # shellcheck disable=SC1091
  . "${PW_DEPS_OS_RELEASE:-/etc/os-release}"
  local suite="${VERSION_CODENAME:?no VERSION_CODENAME in /etc/os-release}"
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
    sudo tee "$file" > /dev/null
  echo "pw-install-deps: added the Ubuntu archive as an extra apt source ($uri, $suite)"
}

for try in $(seq 1 "$tries"); do
  if pnpm --filter "$filter" exec playwright install-deps chromium; then
    [ "$try" -gt 1 ] && echo "pw-install-deps: installed on try $try of $tries"
    exit 0
  fi
  echo "::warning title=Browser system dependencies::try $try of $tries failed"
  echo "pw-install-deps: apt sources on this runner:"
  apt-get indextargets --format '$(SITE) $(RELEASE)' 2>/dev/null | sort -u || true
  [ "$try" -eq "$tries" ] && break
  add_ubuntu_archive
  sleep $((wait_s * try))
done
echo "::error title=Browser system dependencies::failed after $tries tries"
exit 1
