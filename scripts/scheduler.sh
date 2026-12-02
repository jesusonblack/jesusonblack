#!/usr/bin/env bash
# Arauto scheduler: keeps the posting slots alive without relying on GitHub's cron.
#
# Each run sleeps until the next slot, dispatches publish.yml (mode=scheduled) a few
# minutes before it and once more after it, then dispatches a fresh scheduler run before
# the job time limit. publish.yml is idempotent per slot, so extra dispatches are no-ops.
# Slot times and time zone come from arauto.config.json.
set -euo pipefail

REPO="${GITHUB_REPOSITORY:?}"
CONFIG="${CONFIG_FILE:-arauto.config.json}"
TZ_NAME="$(jq -r '.schedule.timezone' "$CONFIG")"
mapfile -t TIMES < <(jq -r '.schedule.times[]' "$CONFIG")

LEAD_SECONDS=$((10 * 60))      # publish run starts this early and waits for the exact minute
RETRY_SECONDS=$((15 * 60))     # second dispatch after the slot, in case the first one failed
BUDGET_SECONDS=$((345 * 60))   # stay under the 355-minute job timeout

started=$(date +%s)
deadline=$((started + BUDGET_SECONDS))

log() { echo "$(date -u +%FT%TZ) $*"; }

dispatch() { # dispatch <workflow file> [key=value ...]
  local wf="$1"; shift
  local args=(-X POST "repos/$REPO/actions/workflows/$wf/dispatches" -f ref=main)
  for kv in "$@"; do args+=(-f "inputs[${kv%%=*}]=${kv#*=}"); done
  for attempt in 1 2 3 4 5; do
    if gh api "${args[@]}" >/dev/null; then log "dispatched $wf $*"; return 0; fi
    log "dispatch $wf failed (attempt $attempt)"; sleep $((attempt * 20))
  done
  return 1
}

sleep_until() { local t="$1"; local now; now=$(date +%s); (( t > now )) && sleep $((t - now)); return 0; }

next_slot() { # prints epoch of the next slot strictly after $1
  local after="$1" best=""
  for day in "today" "tomorrow" "2 days"; do
    for t in "${TIMES[@]}"; do
      local e; e=$(TZ="$TZ_NAME" date -d "$(TZ="$TZ_NAME" date -d "$day" +%F) $t" +%s)
      if (( e > after )) && { [[ -z "$best" ]] || (( e < best )); }; then best=$e; fi
    done
  done
  echo "$best"
}

cursor=$(( $(date +%s) - RETRY_SECONDS + 60 ))
while :; do
  slot=$(next_slot "$cursor")
  fire=$((slot - LEAD_SECONDS))
  retry=$((slot + RETRY_SECONDS))
  if (( fire > deadline )); then
    # Not enough time left for this slot: wait out the budget and let the next run take it.
    log "next slot is after this run's budget; sleeping until hand-over"
    sleep_until "$deadline"
    break
  fi
  log "next slot $(TZ="$TZ_NAME" date -d "@$slot" '+%F %H:%M %Z')"
  sleep_until "$fire"
  dispatch publish.yml mode=scheduled || log "::warning::could not dispatch the slot run"
  # The next run re-picks this slot and sends the retry itself (slot runs are idempotent).
  if (( retry > deadline )); then break; fi
  sleep_until "$retry"
  dispatch publish.yml mode=scheduled || log "::warning::could not dispatch the retry run"
  cursor=$slot
done

log "handing over to a new scheduler run"
dispatch scheduler.yml
