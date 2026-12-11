"""Offline backup and restore. Stop the portal service before using this tool."""
import argparse
import hashlib
import json
import shutil
import sqlite3
import tempfile
import zipfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


def check_database(path):
    with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)) as db:
        if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise ValueError('数据库完整性检查失败')
        if db.execute('PRAGMA foreign_key_check').fetchone():
            raise ValueError('数据库关联检查失败')
        tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {'users', 'shops', 'schedules', 'wages'} <= tables:
            raise ValueError('不是本工具的门户数据库')
        return {t: db.execute('SELECT count(*) FROM "' + t.replace('"', '""') + '"').fetchone()[0]
                for t in sorted(tables) if not t.startswith('sqlite_')}


def digest(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def create_backup(db_path, output):
    db_path, output = Path(db_path).resolve(), Path(output).resolve()
    if not db_path.is_file():
        raise ValueError('数据库不存在')
    proof_root = db_path.parent / 'proof-files'
    if output.is_relative_to(proof_root):
        raise ValueError('备份文件不能放在图片目录内')
    check_database(db_path)
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        root = Path(temporary)
        snapshot = root / 'database.sqlite3'
        with closing(sqlite3.connect(db_path.as_uri() + '?mode=ro', uri=True)) as source:
            with closing(sqlite3.connect(snapshot)) as target:
                source.backup(target)
                # Restored sessions must never reuse a logged-in browser session.
                target.execute('DELETE FROM sessions')
                target.commit()
        counts = check_database(snapshot)
        files = {'database.sqlite3': snapshot}
        if proof_root.exists():
            for path in sorted(proof_root.rglob('*')):
                if path.is_symlink():
                    raise ValueError('图片目录不能包含符号链接')
                if path.is_file():
                    name = 'proof-files/' + path.relative_to(proof_root).as_posix()
                    staged = root / name
                    staged.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(path, staged)
                    files[name] = staged
        manifest = {'version': 1, 'created_at': datetime.now(timezone.utc).isoformat(),
                    'tables': counts, 'files': {name: {'size': p.stat().st_size, 'sha256': digest(p)}
                                               for name, p in files.items()}}
        # Exclusive creation prevents replacing an earlier backup.
        with output.open('xb') as stream:
            try:
                with zipfile.ZipFile(stream, 'w', zipfile.ZIP_DEFLATED) as archive:
                    for name, path in files.items():
                        archive.write(path, name)
                    archive.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2))
            except BaseException:
                stream.close()
                output.unlink()
                raise
    return manifest


def restore_backup(archive_path, destination):
    destination = Path(destination).resolve()
    if destination.exists():
        raise ValueError('恢复目录必须是不存在的新目录')
    # Stage on the destination volume; publish only after every check passes.
    with tempfile.TemporaryDirectory(dir=destination.parent) as temporary:
        root = Path(temporary)
        with zipfile.ZipFile(archive_path) as archive:
            names = archive.namelist()
            if len(names) != len(set(names)):
                raise ValueError('备份包含重复文件')
            manifest = json.loads(archive.read('manifest.json'))
            if manifest.get('version') != 1 or not isinstance(manifest.get('files'), dict):
                raise ValueError('不支持的备份格式')
            files = manifest['files']
            if set(names) != set(files) | {'manifest.json'} or 'database.sqlite3' not in files:
                raise ValueError('备份文件清单不一致')
            for name, meta in files.items():
                parts = PurePosixPath(name).parts
                if ('\\' in name or ':' in name or '..' in parts or name.startswith('/')
                        or PurePosixPath(name).as_posix() != name
                        or not (name == 'database.sqlite3' or name.startswith('proof-files/'))):
                    raise ValueError('备份包含非法路径')
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(name) as source, path.open('xb') as target:
                    shutil.copyfileobj(source, target)
                if path.stat().st_size != meta['size'] or digest(path) != meta['sha256']:
                    raise ValueError('备份文件校验失败：' + name)
        counts = check_database(root / 'database.sqlite3')
        if counts != manifest.get('tables'):
            raise ValueError('数据库记录数量与备份清单不一致')
        (root / 'database.sqlite3').rename(root / 'development.sqlite3')
        (root / 'proof-files').mkdir(exist_ok=True)
        root.rename(destination)
    return manifest


def main():
    parser = argparse.ArgumentParser(description='门户离线备份恢复；操作前请先停止服务')
    commands = parser.add_subparsers(dest='command', required=True)
    backup = commands.add_parser('create')
    backup.add_argument('--db', type=Path, default=Path(__file__).parent / '.local/development.sqlite3')
    backup.add_argument('--output', type=Path, required=True)
    restore = commands.add_parser('restore')
    restore.add_argument('--archive', type=Path, required=True)
    restore.add_argument('--destination', type=Path, required=True)
    args = parser.parse_args()
    try:
        result = (create_backup(args.db, args.output) if args.command == 'create'
                  else restore_backup(args.archive, args.destination))
    except (ValueError, OSError, sqlite3.Error, zipfile.BadZipFile, KeyError, TypeError) as error:
        parser.exit(1, f'操作失败：{error}\n')
    print('操作完成，已校验数据库与文件。表记录数：')
    print(json.dumps(result['tables'], ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
