# Crashlytics ADB-induced crash — QA runbook

T-043 · Operational hardening for `RemoteServiceException$CrashedByAdbException`
on the QA package `com.innotechlabssas.mrtraining.qa`.

## Purpose

Provide a safe, maintainable QA tool/runbook for intentionally inducing and
triage the Android Crashlytics event `RemoteServiceException$CrashedByAdbException`
(triggered by `adb shell am crash`), without suppressing genuine crashes and
without changing mobile app behavior.

No app source, `app.config.js`, Firebase config, native project, secrets, or
production console is touched by this runbook.

---

## Root cause

`RemoteServiceException$CrashedByAdbException` is the AOSP exception that
`ActivityThread` throws in the target app process when an operator runs
`adb shell am crash <package>`. It is an **intentional, operator-induced process
death**, not a natural app crash and not proof of state-restoration failure.

Crashlytics receives the raw event and there is **no SDK-supported filter** to
discard it before upload:

- `@react-native-firebase/crashlytics` 27.2.0 exposes
  `checkForUnsentReports`, `deleteUnsentReports`, `sendUnsentReports`,
  `setCrashlyticsCollectionEnabled` — but the app calls none of them and the SDK
  exposes no `beforeSend` callback or per-exception filter.
- `deleteUnsentReports()` deletes **all** pending reports (not selective) and
  `setCrashlyticsCollectionEnabled()` is sticky SDK state (persists across
  restarts), so toggling it around QA crashes risks silencing genuine crashes.

## Current repo state

- **Production:** Crashlytics disabled. `crashlyticsEnabled` is `true` only when
  the Android QA package and the QA iOS bundle identifier coincide
  (`apps/mobile/app.config.js`). Production bucket is unaffected.
- **QA:** Crashlytics enabled; intentional QA crashes land in the same QA bucket
  as genuine QA crashes.
- QA/production separation is already satisfied; there is no production bucket
  bug.

## Supported SDK limits (do not use for selective exclusion)

| SDK capability | Behavior | Recommendation |
|---|---|---|
| `beforeSend` callback | Not supported by the SDK | Do not implement; unsupported |
| `deleteUnsentReports()` | Deletes **all** pending reports | Do not use selectively |
| `setCrashlyticsCollectionEnabled()` | Sticky SDK state | Do not toggle around QA crashes |

Official Firebase Crashlytics docs (reference only — verification status noted):
- Crashlytics overview: https://firebase.google.com/docs/crashlytics
- Customize crash reports / collection control:
  https://firebase.google.com/docs/crashlytics/customize-crash-reports

Console triage/mute and BigQuery/Cloud Logging export filtering are **not
verified in this repo** (requires Firebase Console access / external export
setup). Omit any console capability not verified. These capabilities are
officially supported by Firebase Crashlytics **when export is configured**;
this repo does not prove whether export is enabled. Official references:
- BigQuery export: https://firebase.google.com/docs/crashlytics/bigquery-export
- Cloud Logging export: https://firebase.google.com/docs/crashlytics/export-data-to-cloud

Strongest isolation: a dedicated Firebase app/project for crash-verification
automation, but this requires external Firebase/admin setup and is out of scope
for this stage.

---

## Safe procedure (using the script)

Script: `apps/mobile/scripts/qa-adb-crash-verification.sh` (default dry run).

1. **Dry run** — validate everything with no mutating ADB action (read-only
   device/package checks still run against attached devices):
   ```bash
   apps/mobile/scripts/qa-adb-crash-verification.sh --help
   apps/mobile/scripts/qa-adb-crash-verification.sh
   ```
   Confirms package allowlist, adb resolution, device selection, and package
   installation. Prints the evidence artifact path; no crash occurs.

2. **Explicit execute** — run the real crash only after all safety checks pass:
   ```bash
   apps/mobile/scripts/qa-adb-crash-verification.sh --execute \
       --serial <emulator-or-device-serial>
   ```
   Runs exactly:
   `adb -s <serial> shell am crash com.innotechlabssas.mrtraining.qa`

3. **Restart the app once** — allows Crashlytics to upload the pending report.

4. **Correlate** — match the Firebase Crashlytics event to the evidence artifact
   (UTC timestamp, device serial, package, git branch/commit, exit status).

The raw Crashlytics event remains; this procedure does not exclude or mute it.

---

## Script behavior

- `#!/usr/bin/env bash`, `set -euo pipefail`.
- Default DRY RUN; `--execute` required for any mutating ADB action
  (read-only device/package checks still run in dry run).
- Package allowlist: only `com.innotechlabssas.mrtraining.qa`. Any other
  package (especially `com.innotechlabssas.mrtraining`) is refused **before**
  any ADB mutation with an explicit refusal.
- `adb` resolved only from trusted canonical SDK locations derived from the
  real current account (macOS `dscl` / Linux `getent passwd` queried by
  numeric `id -u`, never from the forgeable `$USER` or `$HOME` variables)
  plus fixed system SDK locations. Each candidate is canonicalized and
  validated before execution: regular executable file, owner is the real
  current uid or root (0), not group-writable, not other-writable, and
  untrusted symlink/path substitutions are rejected. `adb` is NEVER selected
  from `PATH`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `HOME`, or `USER`, and no
  bypass flag or env override exists. If platform-home derivation fails, the
  script fails safely instead of falling back to `$HOME`. Fake binaries in
  temp dirs or attacker-selected SDK roots never execute.
- `--serial` optional; without it exactly one attached device in state
  `device` is required (zero or multiple fails clearly).
- Target package verified installed before crashing.
- Evidence artifact: plain `key=value`, deterministic, uniquely-named filename
  under `${TMPDIR%/}/qa-adb-crash-evidence` (or `QA_EVIDENCE_DIR` /
  `--evidence-dir`), path printed to stdout. The evidence destination is
  canonicalized and validated: symlinked evidence directories are rejected;
  the device serial is sanitized before any filename use and never influences
  the directory path. Creation is atomic with no-clobber (repeated/concurrent
  runs never overwrite an existing artifact). The evidence directory is
  created with mode `0700`; the artifact with mode `0600`.
- Never enables/disables Crashlytics, never deletes unsent reports, never
  clears data, never uninstalls, never touches credentials or production package.
- If artifact write fails after a crash, prints a clear warning and preserves
  the real exit status.

---

## React Native state persistence context

Local persistence in this app is **MMKV**, the **React Query persister**, and
`SessionStateManager` — not Jetpack. Reject generic guidance about
`SavedStateHandle` / `onSaveInstanceState`; they are inapplicable to React
Native, and `CrashedByAdbException` is intentional QA process death, not a
state-restoration defect.

---

## Metric / report treatment

- The raw Crashlytics event remains; nothing in this script or runbook removes,
  mutes, or filters it.
- Console triage/mute: capability not verified in this repo; do not claim it.
- BigQuery / Cloud Logging export filtering: not configured in this repo;
  requires external Firebase/admin setup; do not claim it.
- Dedicated Firebase app/project for verification automation: strongest
  isolation, out of scope, requires external setup.

---

## Safety checklist

- [ ] Package is `com.innotechlabssas.mrtraining.qa` (production package refused).
- [ ] `--execute` explicitly passed for real crashes; dry run otherwise.
- [ ] Exactly one target device selected (`--serial` if multiple).
- [ ] Target package installed on the selected device.
- [ ] Evidence artifact written and path recorded.
- [ ] App restarted once after crash to allow upload.
- [ ] Firebase event correlated with artifact before triage.
- [ ] Crashlytics collection left enabled; no unsent reports deleted.

## Recovery / failure behavior

- Script exits non-zero on any safety-check failure; no ADB mutation occurs.
- If the crash command fails, the real adb exit status is preserved and
  reported; do not treat as success.
- If evidence artifact write fails after a crash, a clear warning is printed
  and the real exit status is preserved (no false success).
- A crashed QA app must be restarted manually; Crashlytics uploads the pending
  report on the next start.
