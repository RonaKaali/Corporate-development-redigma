#!/usr/bin/env bash
# scripts/db-url-guard.test.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARD_SCRIPT="${SCRIPT_DIR}/db-url-guard.sh"

assert_allow() {
    local url="$1"
    local status=0
    "$GUARD_SCRIPT" "$url" >/dev/null 2>&1 || status=$?
    if [[ $status -ne 0 ]]; then
        echo "FAIL: Expected allow (0) for '$url', got exit status $status" >&2
        exit 1
    fi
}

assert_refuse() {
    local url="$1"
    local expected_host="$2"
    local status=0
    local err_output
    err_output=$("$GUARD_SCRIPT" "$url" 2>&1 >/dev/null) || status=$?
    if [[ $status -ne 2 ]]; then
        echo "FAIL: Expected refuse (2) for '$url', got exit status $status" >&2
        exit 1
    fi
    if [[ "$err_output" != *"refusing: DATABASE_URL host is not local (${expected_host})"* ]]; then
        echo "FAIL: Expected error message to contain 'refusing: DATABASE_URL host is not local (${expected_host})', got '${err_output}'" >&2
        exit 1
    fi
}

# --- Test Cases ---

# 1. URI: localhost with user/pass and port
assert_allow "postgresql://user:secret@localhost:5432/mydb"

# 2. URI: 127.0.0.1
assert_allow "postgres://127.0.0.1:5432/mydb"

# 3. URI: [::1] IPv6
assert_allow "postgresql://[::1]:5432/mydb"

# 4. URI: empty host (unix socket default)
assert_allow "postgresql:///mydb"

# 5. URI: empty authority host with userinfo
assert_allow "postgresql://user:pass@/mydb"

# 6. URI: query param host with absolute unix socket path
assert_allow "postgresql:///mydb?host=/var/run/postgresql"

# 7. URI: query param host with percent-encoded unix socket path
assert_allow "postgresql:///mydb?host=%2Ftmp"

# 8. URI: query host=localhost does not hide a remote authority host (every host is checked)
assert_refuse "postgresql://remote.example.com/mydb?host=localhost" "remote.example.com"

# 9. KV conninfo: host=localhost
assert_allow "host=localhost dbname=mydb"

# 10. KV conninfo: missing host (local socket default)
assert_allow "dbname=mydb user=postgres"

# 11. KV conninfo: unix socket path
assert_allow "host=/var/run/postgresql dbname=mydb"

# 12. KV conninfo: hostaddr=127.0.0.1
assert_allow "hostaddr=127.0.0.1 dbname=mydb"

# 13. URI: remote hostname (supabase)
assert_refuse "postgresql://user:pass@db.xxx.supabase.co:5432/postgres" "db.xxx.supabase.co"

# 14. URI: remote pooler hostname
assert_refuse "postgresql://aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" "aws-0-ap-southeast-1.pooler.supabase.com"

# 15. URI: remote IP address
assert_refuse "postgresql://10.0.0.5:5432/mydb" "10.0.0.5"

# 16. URI: comma-separated hosts with one non-local
assert_refuse "postgresql://localhost,10.0.0.5:5432/mydb" "10.0.0.5"

# 17. KV conninfo: remote IP address
assert_refuse "host=10.0.0.5 dbname=mydb" "10.0.0.5"

# 18. KV conninfo: remote domain name
assert_refuse "host=db.example.com dbname=mydb" "db.example.com"

# 19. URI: remote host in query param behind a local authority
assert_refuse "postgresql://localhost/mydb?sslmode=require&host=db.abc.supabase.co" "db.abc.supabase.co"

# 20. Password must never be echoed
err=$("$GUARD_SCRIPT" "postgresql://postgres:S3cretPass@db.abc.supabase.co:5432/postgres" 2>&1 >/dev/null || true)
if [[ "$err" == *S3cretPass* ]]; then
    echo "FAIL: guard printed the password" >&2
    exit 1
fi

# 21. test-bdpm.sh refuses a remote DATABASE_URL before running psql at all
FAKE_BIN="$(mktemp -d)"
MARKER="$FAKE_BIN/psql-called"
printf '#!/usr/bin/env bash\ntouch "%s"\nexit 0\n' "$MARKER" > "$FAKE_BIN/psql"
chmod +x "$FAKE_BIN/psql"
status=0
out=$(PATH="$FAKE_BIN:$PATH" DATABASE_URL="postgresql://postgres:pw@db.abc.supabase.co:5432/postgres" bash "$SCRIPT_DIR/test-bdpm.sh" 2>&1) || status=$?
if [[ $status -ne 2 ]] || [[ "$out" != *"refusing: DATABASE_URL host is not local"* ]] || [[ -e "$MARKER" ]]; then
    echo "FAIL: test-bdpm.sh did not refuse a remote DATABASE_URL before psql (status=$status)" >&2
    rm -rf "$FAKE_BIN"
    exit 1
fi
rm -rf "$FAKE_BIN"

# Test sourcing mechanism
source "$GUARD_SCRIPT"
require_local_db_url "postgresql://user:pass@localhost:5432/mydb"

echo "db-url-guard tests passed"
