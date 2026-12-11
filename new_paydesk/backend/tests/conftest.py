"""Keep test-generated files inside this backend, isolated across processes."""
from pathlib import Path
import tempfile
from uuid import uuid4

import pytest


DEFAULT_CACHE_ROOT = Path(__file__).resolve().parents[1] / ".pytest_cache"


@pytest.hookimpl(tryfirst=True)
def pytest_configure(config):
    if config.option.basetemp is not None:
        return
    cache = DEFAULT_CACHE_ROOT
    probe = cache / f"probe-{uuid4().hex}"
    try:
        cache.mkdir(parents=True, exist_ok=True)
        probe.mkdir()
        (probe / "writable").write_bytes(b"paydesk")
        (probe / "writable").unlink()
        probe.rmdir()
    except OSError:
        # Foreign Windows ACLs can allow listing but deny creation or cleanup.
        run_id = uuid4().hex
        config.option.basetemp = str(Path(tempfile.gettempdir()) / f"paydesk-pytest-{run_id}")
        if config.pluginmanager.hasplugin("cacheprovider"):
            fallback_cache = Path(tempfile.gettempdir()) / f"paydesk-pytest-cache-{run_id}"
            config._inicache["cache_dir"] = str(fallback_cache)
            if hasattr(config, "cache"):
                config.cache._cachedir = fallback_cache
    else:
        config.option.basetemp = str(cache / f"tmp-{uuid4().hex}")
    finally:
        # A write probe may create its directory before discovering a file ACL.
        try:
            (probe / "writable").unlink(missing_ok=True)
            probe.rmdir()
        except OSError:
            pass
