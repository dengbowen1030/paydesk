"""Desktop launcher: reuse the local portal or start it without a console window."""
from pathlib import Path
import ctypes
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent
URL = 'http://127.0.0.1:8780/portal/#history'


def ready():
    try:
        # Local service checks must not be routed through a configured proxy.
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open('http://127.0.0.1:8780/api/status', timeout=1) as response:
            return json.load(response).get('environment') == 'local-test'
    except (OSError, ValueError, urllib.error.URLError):
        return False


def main():
    if not ready():
        logs = ROOT / '.local'
        logs.mkdir(exist_ok=True)
        with (logs / 'desktop-service.log').open('ab') as output:
            subprocess.Popen([sys.executable, str(ROOT / 'server.py')], cwd=ROOT,
                             stdout=output, stderr=output,
                             creationflags=subprocess.CREATE_NO_WINDOW)
        for _ in range(60):
            if ready():
                break
            time.sleep(.2)
        else:
            raise RuntimeError('本地服务未能启动。请检查8780端口是否被占用。\n日志：' + str(logs / 'desktop-service.log'))
    os.startfile(URL)


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        ctypes.windll.user32.MessageBoxW(None, str(error), '工资管理系统启动失败', 0x10)
