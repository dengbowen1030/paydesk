from m3_helpers import M3World


def test_m3_clock_and_shift_projection_have_one_beijing_instant(client, monkeypatch):
    world = M3World(client, monkeypatch)
    from app.services import m3_common
    from app.core.db import connect_db
    from contextlib import closing
    shift = world.schedule(shops=["A", "B"])
    world.at("2026-12-01T16:01:00+00:00")
    assert m3_common.today_beijing() == "2026-12-02"
    assert m3_common.now_iso() == "2026-12-02T00:01:00+08:00"
    assert m3_common.epoch_ms() == world.now * 1000
    with closing(connect_db(world.path)) as conn:
        brief = m3_common.shift_brief(conn, m3_common.get_shift(conn, shift["id"]), {"A"})
    assert brief == {"id": shift["id"], "date": world.date, "slot": "morning", "employeeId": "e0",
                     "employeeName": "e0", "shopIds": ["A"], "shopNames": ["店A"], "status": "active",
                     "startsAt": "2026-12-02T06:00:00+08:00", "endsAt": "2026-12-02T13:00:00+08:00"}
