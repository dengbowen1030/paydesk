"""Send one manual WeCom test using the backend's environment configuration.

Run with backend/.venv/Scripts/python.exe scripts/send_wecom_test.py. No URL or
key is accepted on argv or printed. This does not start the app, migrate/open a
database, or enqueue anything; only the configured webhook is contacted once.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.config import Settings
from app.services import wecom


def main() -> int:
    try:
        # Includes PAYDESK_ENV, PAYDESK_DATA_DIR and PAYDESK_DB_PATH, exactly as
        # the service does. Resolving these paths does not create/open a DB.
        settings = Settings.from_env()
    except Exception:
        # Validation errors can include environment values; never print them.
        print("配置无效，请检查 PayDesk 环境变量。", file=sys.stderr)
        return 2
    if not wecom.webhook_configured(settings):
        print("未配置 PAYDESK_WECOM_WEBHOOK_URL，未发送测试消息。", file=sys.stderr)
        return 2
    try:
        wecom.send_message(settings.wecom_webhook_url.get_secret_value().strip(), {
            "msgtype": "text",
            "text": {"content": "PayDesk 企业微信群机器人测试消息：通知通道验证。"},
        })
    except Exception:
        # No raw exception, response body, traceback or URL: any can echo key.
        print("测试消息发送失败，请检查机器人配置和网络连接。", file=sys.stderr)
        return 1
    print("企业微信已接收测试消息，请到群内确认收到。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
