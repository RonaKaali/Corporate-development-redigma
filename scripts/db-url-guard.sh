#!/usr/bin/env bash
# scripts/db-url-guard.sh
# Refuse any DATABASE_URL that is not a local Postgres (localhost, 127.0.0.1, ::1, unix socket).
# scripts/test-bdpm.sh drops schema bdpm and truncates auth.users, so it must never reach a shared DB.
# Usage: scripts/db-url-guard.sh "$DATABASE_URL"   or   source it and call require_local_db_url.
# Prints only the host, never the full URL (it may hold a password).
set -euo pipefail

is_local_host() {
    local h="$1"

    # Strip outer brackets if present (e.g., [::1])
    if [[ "$h" =~ ^\[(.*)\]$ ]]; then
        h="${BASH_REMATCH[1]}"
    fi

    # Empty host defaults to unix socket (local)
    if [[ -z "$h" ]]; then
        return 0
    fi

    # Absolute path check (unix socket dir)
    if [[ "$h" == /* ]]; then
        return 0
    fi

    # Percent-encoded path check (%2F or %2f)
    local decoded
    decoded=$(echo "$h" | sed -e 's/%2[fF]/\//g')
    if [[ "$decoded" == /* ]]; then
        return 0
    fi

    # Lowercase check for localhost, 127.0.0.1, ::1
    local lower
    lower=$(echo "$h" | tr '[:upper:]' '[:lower:]')
    if [[ "$lower" == "localhost" || "$lower" == "127.0.0.1" || "$lower" == "::1" ]]; then
        return 0
    fi

    return 1
}

require_local_db_url() {
    local url="${1:-}"
    local -a hosts=()

    if [[ "$url" =~ ^[pP][oO][sS][tT][gG][rR][eE][sS]([qQ][lL])?:// ]]; then
        # URI format
        local rest="${url#*://}"
        local auth_and_path="${rest%%\?*}"
        local query_string=""
        if [[ "$rest" == *\?* ]]; then
            query_string="${rest#*\?}"
        fi

        if [[ -n "$query_string" ]]; then
            local q="${query_string//;/\&}"
            IFS='&' read -ra qparams <<< "$q"
            for param in "${qparams[@]}"; do
                if [[ "$param" =~ ^(host|hostaddr)=(.*)$ ]]; then
                    local val="${BASH_REMATCH[2]}"
                    IFS=',' read -ra val_hosts <<< "$val"
                    for v in "${val_hosts[@]}"; do
                        hosts+=("$v")
                    done
                fi
            done
        fi

        # Check the authority hosts too, even when a host= param is present.
        {
            local authority="${auth_and_path%%/*}"
            local hosts_part="$authority"
            if [[ "$authority" == *@* ]]; then
                hosts_part="${authority##*@}"
            fi

            IFS=',' read -ra raw_hosts <<< "$hosts_part"
            for raw_h in "${raw_hosts[@]}"; do
                local h="$raw_h"
                if [[ "$h" =~ ^\[([^]]+)\](:[0-9]+)?$ ]]; then
                    h="${BASH_REMATCH[1]}"
                elif [[ "$h" =~ ^(.*):[0-9]+$ ]]; then
                    h="${BASH_REMATCH[1]}"
                fi
                hosts+=("$h")
            done
        }
    else
        # Keyword/Value conninfo format
        local rem="$url"
        local found_kv_host=0
        local kv_re="^[[:space:]]*([a-zA-Z0-9_]+)=('([^']*)'|\"([^\"]*)\"|([^[:space:]]+))"

        while [[ -n "$rem" ]]; do
            if [[ "$rem" =~ $kv_re ]]; then
                local key="${BASH_REMATCH[1]}"
                local val=""
                if [[ -n "${BASH_REMATCH[3]}" ]]; then
                    val="${BASH_REMATCH[3]}"
                elif [[ -n "${BASH_REMATCH[4]}" ]]; then
                    val="${BASH_REMATCH[4]}"
                else
                    val="${BASH_REMATCH[5]}"
                fi

                if [[ "$key" == "host" || "$key" == "hostaddr" ]]; then
                    found_kv_host=1
                    IFS=',' read -ra val_hosts <<< "$val"
                    for v in "${val_hosts[@]}"; do
                        hosts+=("$v")
                    done
                fi
                rem="${rem#"${BASH_REMATCH[0]}"}"
            else
                rem="${rem#?}"
            fi
        done

        if [[ "$found_kv_host" -eq 0 ]]; then
            hosts+=("")
        fi
    fi

    for h in "${hosts[@]}"; do
        if ! is_local_host "$h"; then
            echo "refusing: DATABASE_URL host is not local (${h})" >&2
            return 2
        fi
    done

    return 0
}

if [[ "${BASH_SOURCE[0]:-}" == "${0:-}" ]]; then
    require_local_db_url "${1:-}"
fi
