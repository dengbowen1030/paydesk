"""Local desktop launcher. The sibling start.cmd / start.sh create our venv."""
import argparse
from contextlib import closing, contextmanager, nullcontext
import hashlib
import importlib.util
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import webbrowser


ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local" / "launcher"
DATA = LOCAL / "data"
WEB = LOCAL / "web"
FRONTEND = ROOT / "frontend"
HOST = "127.0.0.1"


def configure_environment():
    # Set these before importing app.main, which reads settings at import time.
    for key in list(os.environ):
        name = key.upper()
        if name.startswith(("PAYDESK_", "BACKUP_", "UVICORN_", "VITE_")) or name in {
            "NODE_ENV", "PIP_TARGET", "PIP_PREFIX", "PIP_USER", "NPM_CONFIG_PRODUCTION",
        }:
            del os.environ[key]
    os.environ.update(PAYDESK_ENV="dev", PAYDESK_DATA_DIR=str(DATA),
                      PAYDESK_DB_PATH=str(DATA / "paydesk.sqlite3"), VITE_BASE_PATH="/")


@contextmanager
def single_instance():
    # The app coordinates database writes, backup jobs and notifications in one process.
    with (LOCAL / "launcher.lock").open("a+b") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            raise RuntimeError("此目录的 PayDesk 已在运行或准备中。请先在原窗口按 Ctrl+C 停止。") from error
        yield


@contextmanager
def local_socket(port):
    with socket.socket() as sock:
        if os.name == "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        else:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((HOST, port))
            sock.listen()
        except OSError as error:
            raise RuntimeError(f"本机端口 {port} 不可用。请关闭占用它的程序，或使用 --port 指定其他端口。") from error
        yield sock


def fingerprint(files, version):
    digest = hashlib.sha256(version.encode())
    for path in sorted(files):
        digest.update(path.relative_to(ROOT).as_posix().encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def unchanged(marker, digest):
    return marker.is_file() and marker.read_text(encoding="ascii") == digest


def prepare_python():
    requirements = ROOT / "backend" / "requirements.txt"
    stamp = LOCAL / "venv" / "requirements.sha256"
    digest = fingerprint([requirements], sys.version)
    modules = ("fastapi", "uvicorn", "pydantic", "python_multipart", "PIL")
    if unchanged(stamp, digest) and all(importlib.util.find_spec(name) for name in modules):
        return
    print("正在安装 Python 依赖…", flush=True)
    subprocess.run([sys.executable, "-I", "-m", "pip", "install", "--disable-pip-version-check",
                    "-r", str(requirements)], check=True)
    stamp.write_text(digest, encoding="ascii")


def prepare_frontend():
    node = shutil.which("node")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not node or not npm:
        raise RuntimeError("请先安装包含 npm 的 Node.js 22 或 24 LTS。")
    version = subprocess.check_output([node, "--version"], text=True).strip()
    if int(version.lstrip("v").split(".")[0]) < 22:
        raise RuntimeError(f"当前 Node.js 为 {version}，请安装 Node.js 22 或 24 LTS。")
    WEB.mkdir(parents=True, exist_ok=True)
    manifests = [FRONTEND / name for name in ("package.json", "package-lock.json", ".npmrc")]
    packages = fingerprint(manifests, version)
    installed = WEB / "dependencies.sha256"
    built = WEB / "build.sha256"
    if not unchanged(installed, packages) or not (WEB / "node_modules/vite/package.json").is_file():
        print("正在安装前端依赖…", flush=True)
        for path in manifests:
            shutil.copyfile(path, WEB / path.name)
        installed.unlink(missing_ok=True)
        built.unlink(missing_ok=True)
        subprocess.run([npm, "ci", "--include=dev", "--no-audit", "--no-fund"], cwd=WEB, check=True)
        installed.write_text(packages, encoding="ascii")

    # Keep npm ci, Vite's output and all temporary files out of the developer's workspace.
    inputs = [FRONTEND / "index.html", *FRONTEND.glob("*.config.*"), *FRONTEND.glob("tsconfig*.json")]
    for name in ("src", "public"):
        inputs.extend(path for path in (FRONTEND / name).rglob("*") if path.is_file())
    digest = fingerprint(inputs, packages)
    if unchanged(built, digest) and (WEB / "dist/index.html").is_file():
        return
    print("正在构建 PayDesk 页面…", flush=True)
    built.unlink(missing_ok=True)
    # npm and TypeScript resolve dependencies from the parent web/node_modules.
    with tempfile.TemporaryDirectory(dir=WEB, prefix="build-") as stage:
        for path in [FRONTEND / "package.json", *inputs]:
            target = Path(stage) / path.relative_to(FRONTEND)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        subprocess.run([npm, "run", "build", "--", "--outDir", "../dist", "--emptyOutDir"],
                       cwd=stage, check=True)
    built.write_text(digest, encoding="ascii")


def ensure_manager(application):
    from app.core.db import connect_db
    from app.core.migrate import migrate
    from app.services.backup_service import initialize

    initialize(application)  # Respect any active database selected by a local restore.
    db = application.state.settings.db_path
    with closing(connect_db(db)) as conn:
        migrate(conn)
        if conn.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0]:
            return
    print("首次使用，请在此窗口创建店长。姓名 2～20 字，密码输入时不显示。", flush=True)
    status = subprocess.run([sys.executable, "-I", "-X", "utf8", str(ROOT / "scripts/create_first_manager.py"),
                             "--db", str(db)]).returncode
    if status:
        raise RuntimeError("首位店长尚未创建，请在交互式终端重新启动。")


def mount_frontend(application):
    from starlette.middleware.trustedhost import TrustedHostMiddleware
    from starlette.staticfiles import StaticFiles
    from starlette.exceptions import HTTPException

    class Pages(StaticFiles):
        async def get_response(self, path, scope):
            route = scope["path"].strip("/")
            if route == "api" or route.startswith("api/") or any(part.startswith(".") for part in route.split("/")):
                raise HTTPException(404)
            if not Path(route).suffix:
                response = await super().get_response("index.html", scope)
                response.headers["Cache-Control"] = "no-store"
                return response
            return await super().get_response(path, scope)

    application.add_middleware(TrustedHostMiddleware, allowed_hosts=[HOST, "localhost"])
    application.mount("/", Pages(directory=WEB / "dist"))


def serve(sock, open_browser):
    sys.path.insert(0, str(ROOT / "backend"))
    import uvicorn
    from app.main import app

    ensure_manager(app)
    mount_frontend(app)
    port = sock.getsockname()[1]
    url = f"http://{HOST}:{port}/login"

    class LocalServer(uvicorn.Server):
        async def startup(self, sockets=None):
            await super().startup(sockets=sockets)
            if self.started:
                print(f"PayDesk 已启动  {url}\n请保留此窗口。按 Ctrl+C 停止服务。", flush=True)
                if open_browser:
                    threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()

    config = uvicorn.Config(app, host=HOST, port=port, workers=1, proxy_headers=False)
    LocalServer(config).run(sockets=[sock])


def main():
    parser = argparse.ArgumentParser(description="用 start.cmd 或 sh start.sh 启动本机 PayDesk")
    parser.add_argument("--port", type=int, default=8765, help="本地端口，默认 8765")
    parser.add_argument("--no-browser", action="store_true", help="不自动打开浏览器")
    parser.add_argument("--prepare-only", action="store_true", help="只安装依赖和构建页面，不初始化数据库")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("端口须在 1～65535 之间")
    if sys.version_info < (3, 12) or Path(sys.prefix).resolve() != (LOCAL / "venv").resolve():
        raise RuntimeError("请安装 Python 3.12，然后使用 start.cmd 或 sh start.sh 启动。")
    configure_environment()
    with single_instance(), (nullcontext() if args.prepare_only else local_socket(args.port)) as sock:
        prepare_python()
        prepare_frontend()
        if args.prepare_only:
            print("PayDesk 本地环境已准备好。")
        else:
            serve(sock, not args.no_browser)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("PayDesk 已停止。")
    except subprocess.CalledProcessError as error:
        sys.exit(f"依赖安装或前端构建失败（{error.returncode}）。请检查上方提示和网络后重新启动。")
    except (OSError, RuntimeError) as error:
        sys.exit(f"启动失败：{error}")
