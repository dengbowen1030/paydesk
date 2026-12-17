"""Preconfigure the first manager-editable bot for a database before service start."""
import argparse
from getpass import getpass
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.core.config import Settings
from app.core.errors import AppError
from app.services.wecom import DeliveryError, send_message
from app.services.wecom_keys import provision_primary, read_webhook


def main():
    parser = argparse.ArgumentParser(description="预设退款及每日汇总机器人，下一次启动服务时导入")
    parser.add_argument("--test-once", action="store_true", help="保存后立即向指定群发送一条无业务数据的连通性测试")
    args = parser.parse_args()
    try:
        settings = Settings.from_env()
    except ValueError:
        print("环境配置无效")
        return 2
    if settings.wecom_webhook_url:
        print("已使用环境机器人，请先核实当前运行配置")
        return 2
    print(f"目标数据库 {settings.db_path}", flush=True)
    if not sys.stdin.isatty():
        print("请在交互终端输入，勿将密钥写入命令行")
        return 2
    try:
        reference = provision_primary(settings, getpass("Webhook (hidden): ").strip())
    except AppError as error:
        print(error.message)
        return 2
    except (OSError, EOFError):
        print("未完成凭据保存，请核对服务账号及目录权限")
        return 2
    print("凭据已保存，首次配置将在服务下次启动时生效。", flush=True)
    if args.test_once:
        try:
            send_message(read_webhook(settings, reference), {
                "msgtype": "text", "text": {"content": "PayDesk 企业微信机器人连通性测试。本条不含业务数据，无需回复。"},
            })
        except DeliveryError as error:
            print(error)
            return 1
        print("企业微信接口已确认接收 1 条测试消息。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
