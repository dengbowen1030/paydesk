#!/bin/sh
set -eu
cd "$(dirname "$0")"
env_dir=.local/launcher/venv
if ! "$env_dir/bin/python" -I -c 'import pip, sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then
    python=python3.12
    if ! command -v "$python" >/dev/null; then python=python3; fi
    echo "正在准备 PayDesk 本地 Python 环境…"
    "$python" -I -c 'import sys; sys.exit(sys.version_info < (3, 12))' &&
    "$python" -I -m venv "$env_dir" || {
        echo "请安装 Python 3.12 及 venv 模块。若环境已损坏，仅移除 .local/launcher/venv 后重试，保留 data 目录。" >&2
        exit 1
    }
fi
exec "$env_dir/bin/python" -I -X utf8 scripts/start_local.py "$@"
