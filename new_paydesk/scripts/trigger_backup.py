"""Trigger the API process's consistent snapshot; never open/copy a live DB.

Run with backend/.venv/Scripts/python.exe scripts/trigger_backup.py. The token
is read only from BACKUP_INTERNAL_TOKEN, never printed or placed on argv.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser(description="通过本机服务内部端点触发一致性备份")
    parser.add_argument("--url", default="http://127.0.0.1:8000/api/v1/internal/backups")
    parser.add_argument("--request-id", default=None, help="重试同一次任务时复用该编号")
    parser.add_argument("--wait-seconds", type=float, default=600, help="等待作业及异地同步完成的总上限，默认600秒")
    parser.add_argument("--poll-seconds", type=float, default=2, help="状态查询间隔，默认2秒，最大30秒")
    args = parser.parse_args()
    if not 0 < args.wait_seconds <= 3600 or not 0 < args.poll_seconds <= 30:
        parser.error("等待上限须大于0且不超过3600秒，轮询间隔须大于0且不超过30秒")
    parsed = urllib.parse.urlsplit(args.url)
    if parsed.scheme != "http" or parsed.hostname not in {"127.0.0.1", "::1"} or parsed.username or parsed.password or parsed.query or parsed.fragment:
        parser.error("只允许本机回环 HTTP 内部地址，不在 URL 中携带令牌")
    token = os.environ.get("BACKUP_INTERNAL_TOKEN")
    if not token:
        parser.error("请配置 BACKUP_INTERNAL_TOKEN 环境变量")
    key = args.request_id or uuid.uuid4().hex
    request = urllib.request.Request(args.url, data=b"", method="POST", headers={"X-Backup-Token": token, "X-Request-Id": key})
    # No proxy: a scheduler must reach the local process directly.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    deadline = time.monotonic() + args.wait_seconds
    last_job = None
    try:
        while time.monotonic() < deadline:
            # The same internal intent returns the persisted job's CURRENT
            # state, without creating another snapshot on each poll.
            with opener.open(request, timeout=min(30, max(0.001, deadline - time.monotonic()))) as response:
                result = json.load(response)
            job = result["job"]
            last_job = job
            status = job["status"]
            remote = job["offsiteStatus"]
            if status == "failed" or remote == "failed":
                print(json.dumps({"requestId": key, "job": job}, ensure_ascii=False))
                print("备份或异地同步失败；请检查管理台和日志。重试编号：" + key, file=sys.stderr)
                return 1
            if status == "succeeded" and remote in {"succeeded", "not_configured"}:
                # not_configured remains explicit; successful local backup is
                # allowed while the operator has no remote target configured.
                print(json.dumps({"requestId": key, "job": job}, ensure_ascii=False))
                return 0
            if status not in {"queued", "running", "succeeded"} or remote not in {"not_configured", "not_synced", "running", "succeeded"}:
                raise ValueError("unexpected job state")
            remaining = deadline - time.monotonic()
            if remaining > 0:
                time.sleep(min(args.poll_seconds, remaining))
        print(json.dumps({"requestId": key, "job": last_job}, ensure_ascii=False))
        print("等待备份完成超时，任务可能仍在运行；重试同一编号可继续查询：" + key, file=sys.stderr)
        return 1
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError, TypeError):
        print("内部备份触发或查询失败；检查服务、令牌与日志。重试编号：" + key, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
