#!/usr/bin/env bash
# Opens one issue when a check fails (GitHub mails the repository owner), and closes it when the check passes again.
# No new mail while it stays broken. Env: RESULT=fail|ok, WHAT=the check's name, GH_TOKEN.
set -euo pipefail
title="⚠️ טיפ-אוף: ${WHAT} נכשלה"
run="${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}"
open=$(gh issue list --state open --limit 50 --json number,title -q ".[] | select(.title == \"${title}\") | .number" | head -1)
if [ "${RESULT}" = "fail" ]; then
  if [ -z "${open}" ]; then
    gh issue create --title "${title}" --body "${WHAT} נכשלה.

מה נכשל, עם צילומי מסך: ${run}
(בדוח, תחת Artifacts)

הבעיה תיסגר לבד כשהבדיקה תעבור שוב."
  fi
elif [ -n "${open}" ]; then
  gh issue close "${open}" --comment "עובד שוב: ${run}"
fi
