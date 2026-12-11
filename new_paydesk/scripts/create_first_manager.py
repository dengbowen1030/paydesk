"""Create the first manager locally; passwords are prompted, never arguments."""
from pathlib import Path
import argparse
from getpass import getpass
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from pydantic import ValidationError
from app.api.v1.auth import initialize_manager
from app.core.config import Settings
from app.core.db import connect_db
from app.core.errors import AppError
from app.core.migrate import migrate
from app.schemas.auth import SetupManagerRequest


def main():
    parser=argparse.ArgumentParser(description='交互预建首位店长；仅空用户库可执行一次')
    parser.add_argument('--db',type=Path,help='目标数据库；默认读取 PAYDESK_DB_PATH')
    args=parser.parse_args()
    if not sys.stdin.isatty():
        print('请在交互终端运行；密码不接受命令行参数或管道输入。',file=sys.stderr)
        return 1
    settings=Settings.from_env()
    if args.db:
        settings=Settings(**{**settings.model_dump(),'db_path':args.db})
    settings.db_path.parent.mkdir(parents=True,exist_ok=True)
    conn=connect_db(settings.db_path)
    try:
        migrate(conn)
        if conn.execute('SELECT EXISTS(SELECT 1 FROM users)').fetchone()[0]:
            raise AppError('SETUP_ALREADY_DONE',409,'系统已经初始化')
        name=input('首位店长姓名: ')
        password=getpass('密码（8~128 字符）: ')
        confirm=getpass('再次输入密码: ')
        token=getpass('初始化令牌: ') if settings.env=='prod' else None
        body=SetupManagerRequest(name=name,password=password,passwordConfirm=confirm,setupToken=token)
        initialize_manager(conn,settings,body)
        print('首位店长已创建。请使用网页登录。')
    except ValidationError:
        print('姓名或密码格式不符合要求，或两次密码不一致。',file=sys.stderr)
        return 1
    except AppError as error:
        print(f'{error.code}: {error.message}',file=sys.stderr)
        return 1
    except (EOFError,KeyboardInterrupt):
        print('已取消。',file=sys.stderr)
        return 1
    finally:
        conn.close()
    return 0


if __name__=='__main__':
    raise SystemExit(main())
