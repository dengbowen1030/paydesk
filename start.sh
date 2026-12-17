#!/bin/sh
set -eu
cd "$(dirname "$0")/new_paydesk"
exec sh ./start.sh "$@"
