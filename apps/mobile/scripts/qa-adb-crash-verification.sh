#!/usr/bin/env bash
#
# qa-adb-crash-verification.sh
#
# QA operational tool: intentionally induce an Android Crashlytics event
# (RemoteServiceException$CrashedByAdbException via "adb shell am crash") on the
# QA package only, and record a deterministic evidence artifact.
#
# Safety model:
#   - Default is DRY RUN: no ADB mutation occurs.
#   - Actual crash requires explicit --execute.
#   - Only com.innotechlabssas.mrtraining.qa is allowed; the production
#     package com.innotechlabssas.mrtraining is refused before any ADB runs.
#   - Never disables Crashlytics collection, never deletes unsent reports,
#     never clears app data, never uninstalls, never touches credentials.
#   - Evidence destination is canonicalized and validated: symlinked evidence
#     directories are rejected, the artifact is created atomically with
#     no-clobber, and the device serial never influences the directory path
#     (only a sanitized filename component).
#   - Evidence directory is created 0700; artifact is created 0600.
#
set -euo pipefail

QA_PACKAGE="com.innotechlabssas.mrtraining.qa"
PRODUCTION_PACKAGE="com.innotechlabssas.mrtraining"
DEFAULT_EVIDENCE_DIR="${TMPDIR:-/tmp}/qa-adb-crash-evidence"

PACKAGE="$QA_PACKAGE"
SERIAL=""
EXECUTE=0
EVIDENCE_DIR="${QA_EVIDENCE_DIR:-$DEFAULT_EVIDENCE_DIR}"

usage() {
  cat <<EOF
Usage: $0 [options]

Induce an ADB-driven Crashlytics crash on the QA package for verification
and triage. DRY RUN by default; --execute is required to run adb.

SAFETY MODEL
  Default is DRY RUN: no mutating ADB action occurs; read-only
  device/package checks still run against attached devices.
  Actual ADB action requires explicit --execute.
  Only package "$QA_PACKAGE" is allowed. The production package
  "$PRODUCTION_PACKAGE" (and any other package) is refused before any ADB
  mutation, with an explicit refusal message.
  Never enables/disables Crashlytics collection, never calls
  deleteUnsentReports(), never clears app data, never uninstalls, never
  accesses credentials, never touches the production package, never hides
  command output that matters to the operator.
  Evidence destination is canonicalized and validated: symlinked evidence
  directories are rejected, the artifact is created atomically with
  no-clobber, and the device serial is sanitized before any filename use.
  Evidence directory is created with mode 0700; artifact with mode 0600.
  Writes a deterministic evidence artifact under EVIDENCE_DIR
  (default: ${DEFAULT_EVIDENCE_DIR}) and prints its path.

OPTIONS
  --package <pkg>        Package to crash. Must equal "$QA_PACKAGE".
  --serial <serial>      Target device serial. Without it, exactly one attached
                         device in state "device" is required.
  --execute              Opt-in to actually run "adb shell am crash".
  --evidence-dir <dir>   Evidence artifact directory (or QA_EVIDENCE_DIR env).
                         Default: ${DEFAULT_EVIDENCE_DIR}
  --help                 Show this help.

OPERATIONAL FOLLOW-UP
  After a real crash, restart the app once so Crashlytics can upload the
  pending report, then correlate the Firebase Crashlytics event with the
  artifact path printed here. The raw Crashlytics event remains; this script
  does not exclude or mute it. See docs/qa/CRASHLYTICS_ADB_CRASH.md.
EOF
  exit 0
}

die() {
  echo "error: $*" >&2
  exit 2
}

# ---- argument parsing ----
while [ "$#" -gt 0 ]; do
  case "$1" in
    --help|-h) usage ;;
    --package)
      shift; [ "$#" -gt 0 ] || die "--package requires a value"
      PACKAGE="$1"; shift ;;
    --serial)
      shift; [ "$#" -gt 0 ] || die "--serial requires a value"
      SERIAL="$1"; shift ;;
    --execute) EXECUTE=1; shift ;;
    --evidence-dir)
      shift; [ "$#" -gt 0 ] || die "--evidence-dir requires a value"
      EVIDENCE_DIR="$1"; shift ;;
    --*) die "unknown option: $1" ;;
    *) die "unexpected argument: $1" ;;
  esac
done

# ---- package allowlist (before any adb) ----
if [ "$PACKAGE" != "$QA_PACKAGE" ]; then
  die "refusing to crash package '$PACKAGE': only '$QA_PACKAGE' is allowed (production package '$PRODUCTION_PACKAGE' is never targeted)"
fi

# ---- resolve adb from trusted canonical locations only ----
# adb is NEVER selected from PATH, ANDROID_HOME, ANDROID_SDK_ROOT, HOME,
# USER, a new env override, or a new CLI bypass flag. The current account is
# derived from the OS (id -u / id -un), never from $USER, so a caller cannot
# forge an account whose home contains an owned fake adb. Candidates are
# derived from the platform account home (macOS dscl by numeric uid; Linux
# getent passwd by numeric uid) plus fixed system SDK locations. Each
# candidate is canonicalized and validated before execution: regular
# executable file, owner is the real current uid or root (0), not
# group-writable, not other-writable, and untrusted symlink/path
# substitutions are rejected. Fake binaries in temp dirs or attacker-selected
# SDK roots never execute. If platform-home derivation fails, fail safely
# instead of falling back to $HOME.
resolve_adb() {
  local uid uname home cand owner writable

  # Real current account from the OS, never the forgeable $USER variable.
  uid="$(id -u 2>/dev/null || true)"
  uname="$(id -un 2>/dev/null || true)"
  [ -n "$uid" ] || return 1

  # Derive the platform account home from the OS account database by numeric
  # uid (or username), never trusting HOME or USER.
  home=""
  if command -v dscl >/dev/null 2>&1; then
    home="$(dscl -q /Local/Default -read /Users/"$uname" NFSHomeDirectory 2>/dev/null \
      | awk '{$1=""; sub(/^ /, ""); print}')"
  elif command -v getent >/dev/null 2>&1; then
    home="$(getent passwd "$uid" 2>/dev/null | cut -d: -f6)"
  fi
  [ -n "$home" ] && [ -d "$home" ] || return 1

  # Trusted candidate list (only fixed standard SDK locations; no PATH,
  # ANDROID_HOME, ANDROID_SDK_ROOT, HOME, USER, or bypass flag inputs).
  local candidates=()
  candidates+=("$home/Library/Android/sdk/platform-tools/adb")
  candidates+=("$home/Android/sdk/platform-tools/adb")
  candidates+=("/usr/local/share/android-sdk/platform-tools/adb")
  candidates+=("/opt/android-sdk/platform-tools/adb")
  candidates+=("/usr/lib/android-sdk/platform-tools/adb")

  for cand in "${candidates[@]}"; do
    [ -n "$cand" ] || continue

    # Canonicalize: reject dangling/symlink-substituted paths.
    if command -v realpath >/dev/null 2>&1; then
      cand="$(realpath -- "$cand" 2>/dev/null || true)"
    else
      cand="$(cd -- "$(dirname -- "$cand")" 2>/dev/null && pwd -P)/$(basename -- "$cand")" || true
    fi
    [ -n "$cand" ] || continue

    # Regular file, executable, not a symlink target substitution we can't
    # trust (realpath already resolved symlinks to a real on-disk path).
    [ -f "$cand" ] || continue
    [ -x "$cand" ] || continue

    # Ownership: owner must be real current uid or root (0), numerically.
    owner="$(stat -f '%Su' -- "$cand" 2>/dev/null || stat -c '%U' -- "$cand" 2>/dev/null || true)"
    owner_uid="$(id -u "$owner" 2>/dev/null || true)"
    [ "$owner_uid" = "$uid" ] || [ "$owner_uid" = "0" ] || continue

    # Not group-writable, not other-writable.
    writable="$(stat -f '%Lp' -- "$cand" 2>/dev/null || stat -c '%a' -- "$cand" 2>/dev/null || true)"
    case "$writable" in
      ??[2367]) continue ;;   # group-writable
      ?[2367]*) continue ;;   # other-writable
    esac

    printf '%s\n' "$cand"
    return 0
  done

  return 1
}

ADB_BIN="$(resolve_adb)" || die "adb not found in trusted SDK locations. Install Android SDK platform-tools at:
  ~/Library/Android/sdk/platform-tools/adb   (macOS default)
or
  ~/Android/sdk/platform-tools/adb            (Linux/Windows default)
Do not use PATH, ANDROID_HOME, ANDROID_SDK_ROOT, or HOME overrides."

# ---- git context ----
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel 2>/dev/null || printf '')"
GIT_BRANCH="unknown"
GIT_COMMIT="unknown"
if [ -n "$REPO_ROOT" ]; then
  GIT_BRANCH="$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || printf 'unknown')"
  GIT_COMMIT="$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || printf 'unknown')"
fi

TIMESTAMP_UTC="$(date -u +%Y%m%dT%H%M%SZ)"

# ---- canonicalize a path to its absolute symlink-resolved form ----
# realpath preferred (GNU coreutils); portable pwd -P fallback otherwise.
# When the target does not exist yet, canonicalize its parent and append the
# basename so callers can pre-create the destination safely.
canonicalize_path() {
  local target="$1" parent base resolved
  if [ -e "$target" ]; then
    if command -v realpath >/dev/null 2>&1; then
      realpath -- "$target" 2>/dev/null || return 1
    else
      (cd -- "$target" 2>/dev/null && pwd -P) || return 1
    fi
    return 0
  fi
  parent="$(dirname -- "$target")"
  base="$(basename -- "$target")"
  if [ -d "$parent" ]; then
    if command -v realpath >/dev/null 2>&1; then
      resolved="$(realpath -- "$parent" 2>/dev/null)" || return 1
    else
      resolved="$(cd -- "$parent" 2>/dev/null && pwd -P)" || return 1
    fi
  else
    resolved="$(canonicalize_path "$parent")" || return 1
  fi
  printf '%s/%s\n' "$resolved" "$base"
}

# ---- validate evidence directory destination ----
# Private umask so artifacts are never briefly world-readable.
umask 077
# Reject symlinked evidence directories (arbitrary-location write). Canonicalize
# and create with private permissions (0700). Intermediate system symlinks such
# as /tmp -> /private/tmp are not the evidence dir itself and are allowed.
if [ -L "$EVIDENCE_DIR" ]; then
  die "refusing to write evidence to symlinked directory: $EVIDENCE_DIR"
fi
CANON_EVIDENCE_DIR="$(canonicalize_path "$EVIDENCE_DIR")" || die "cannot canonicalize evidence dir: $EVIDENCE_DIR"
mkdir -p -m 0700 -- "$CANON_EVIDENCE_DIR" 2>/dev/null || mkdir -p -- "$CANON_EVIDENCE_DIR"
chmod 0700 -- "$CANON_EVIDENCE_DIR" 2>/dev/null || true
if [ -L "$CANON_EVIDENCE_DIR" ] || [ ! -d "$CANON_EVIDENCE_DIR" ]; then
  die "evidence destination is not a real directory: $CANON_EVIDENCE_DIR"
fi
EVIDENCE_DIR="$CANON_EVIDENCE_DIR"

# ---- device selection ----
SELECTED_SERIAL=""
device_count=0
if [ -n "$SERIAL" ]; then
  state="$("$ADB_BIN" -s "$SERIAL" get-state 2>/dev/null || printf 'unknown')"
  if [ "$state" != "device" ]; then
    die "device '$SERIAL' is not in state 'device' (reported state: $state)"
  fi
  SELECTED_SERIAL="$SERIAL"
  device_count=1
else
  while IFS=$'\t' read -r dev st; do
    [ -n "$dev" ] || continue
    if [ "$st" = "device" ]; then
      device_count=$((device_count + 1))
      SELECTED_SERIAL="$dev"
    fi
  done < <("$ADB_BIN" devices | awk 'NR>1 && NF>=2 {print $1 "\t" $2}')
  if [ "$device_count" -eq 0 ]; then
    die "no attached device in state 'device'; connect a device or pass --serial"
  fi
  if [ "$device_count" -gt 1 ]; then
    die "multiple devices in state 'device'; pass --serial to select one"
  fi
fi

# ---- verify package installed ----
installed="$("$ADB_BIN" -s "$SELECTED_SERIAL" shell pm path "$PACKAGE" 2>/dev/null || printf '')"
case "$installed" in
  package:*) ;;
  *) die "package '$PACKAGE' is not installed on device '$SELECTED_SERIAL'" ;;
esac

# ---- exact command ----
CMD=("$ADB_BIN" -s "$SELECTED_SERIAL" shell am crash "$PACKAGE")
CMD_STR="${CMD[*]}"

# ---- sanitize serial for filename use (never influences directory path) ----
SANITIZED_SERIAL="$(printf '%s' "${SELECTED_SERIAL:-unknown}" | tr -c 'A-Za-z0-9._-' '_')"
case "$SANITIZED_SERIAL" in
  ''|-*) SANITIZED_SERIAL="serial_${SANITIZED_SERIAL#-}" ;;
esac

# ---- execute (or dry run) ----
STATUS=0
if [ "$EXECUTE" -eq 1 ]; then
  set +e
  "${CMD[@]}"
  STATUS=$?
  set -e
else
  STATUS=0
fi

# ---- write evidence artifact (atomic, no-clobber, private perms) ----
ARTIFACT_WRITE_OK=0
ARTIFACT=""
ARTIFACT_BASE="qa-adb-crash-${TIMESTAMP_UTC}-${SANITIZED_SERIAL}-${GIT_COMMIT}"
i=0
while [ "$i" -lt 100 ]; do
  i=$((i + 1))
  # date +%N gives nanoseconds where supported; pid+counter already guarantee
  # uniqueness across concurrent runs, so %N is additive only.
  NANOS="$(date +%s%N 2>/dev/null || printf '%s' "$$")"
  ARTIFACT="${EVIDENCE_DIR}/${ARTIFACT_BASE}-${NANOS}-$$-${i}.evidence"
  if (set -C; {
      printf 'timestamp_utc=%s\n' "$TIMESTAMP_UTC"
      printf 'script=%s\n' "$(basename "${BASH_SOURCE[0]}")"
      printf 'package=%s\n' "$PACKAGE"
      printf 'serial=%s\n' "$SELECTED_SERIAL"
      printf 'git_branch=%s\n' "$GIT_BRANCH"
      printf 'git_commit=%s\n' "$GIT_COMMIT"
      printf 'dry_run=%s\n' "$([ "$EXECUTE" -eq 1 ] && printf 'no' || printf 'yes')"
      printf 'executed=%s\n' "$([ "$EXECUTE" -eq 1 ] && printf 'yes' || printf 'no')"
      printf 'command=%s\n' "$CMD_STR"
      printf 'exit_status=%s\n' "$STATUS"
    } > "$ARTIFACT") 2>/dev/null; then
    chmod 0600 -- "$ARTIFACT" 2>/dev/null || true
    ARTIFACT_WRITE_OK=1
    break
  fi
done

# ---- report ----
if [ "$ARTIFACT_WRITE_OK" -eq 0 ]; then
  echo "warning: failed to write evidence artifact under $EVIDENCE_DIR" >&2
else
  echo "evidence: $ARTIFACT"
fi
echo "package: $PACKAGE"
echo "serial: $SELECTED_SERIAL"
echo "dry_run: $([ "$EXECUTE" -eq 1 ] && printf 'no' || printf 'yes')"
echo "command: $CMD_STR"
echo "exit_status: $STATUS"

exit "$STATUS"
