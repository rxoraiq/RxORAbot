#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

# Run after installing and authenticating the Cloudflare CLI.
cf auth login
cf r2 buckets create --name rxora-private-prescriptions
cf r2 buckets list

# This only creates/verifies the private bucket. It does NOT connect it to RxORA.
