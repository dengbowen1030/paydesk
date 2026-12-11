"""R4 regressions for shift-change audit IPs and pending reservations."""
from fastapi.testclient import TestClient
import pytest

from m2_helpers import M2World


@pytest.mark.parametrize('kind,action', [
    ('withdraw', None),
    ('transfer', 'accept'),
    ('swap', 'accept'),
    ('transfer', 'cancel'),
    ('transfer', 'reject'),
    ('transfer', 'invalid'),
])
def test_shift_change_and_linked_schedule_audits_keep_request_ip(client, kind, action):
    with TestClient(client.app, client=('127.0.0.1', 1234)) as browser:
        world = M2World(browser, employees=3)
        source = world.schedule(shops=['A', 'B'])
        target = world.schedule(actor='e1', shops=['C'], slot='afternoon' if kind == 'swap' else 'morning')
        baseline = world.sql('SELECT MAX(id) AS id FROM audit_logs')[0]['id']
        browser.headers['X-Real-IP'] = '198.51.100.17'
        from app.services.public_weeks import week_range
        world.sql("INSERT OR IGNORE INTO schedule_public_weeks VALUES(?,?,?)",(week_range(world.date)[0],1,"m0"))
        created = world.change(source, kind=kind, target=target)
        assert created.status_code == 201, created.text
        creation_audits = world.sql('SELECT action,ip FROM audit_logs WHERE id>? ORDER BY id', (baseline,))
        expected = ['schedule.cancel', 'shift_change.create'] if kind == 'withdraw' else ['shift_change.create']
        assert [row['action'] for row in creation_audits] == expected
        assert {row['ip'] for row in creation_audits} == {'198.51.100.17'}

        if action is None:
            return
        baseline = world.sql('SELECT MAX(id) AS id FROM audit_logs')[0]['id']
        if action == 'invalid':
            world.sql('UPDATE schedules SET version=version+1 WHERE id=?', (source['id'],))
        browser.headers['X-Real-IP'] = '198.51.100.29'
        route_action = 'accept' if action == 'invalid' else action
        actor = 'e0' if action == 'cancel' else 'e1'
        result = world.call(actor, 'POST', f"/shift-changes/{created.json()['request']['id']}/{route_action}",
                            {'version': 1, 'reason': '处理申请'})
        assert result.status_code == 200, result.text
        response_audits = world.sql('SELECT action,ip FROM audit_logs WHERE id>? ORDER BY id', (baseline,))
        expected = ['shift_change.' + action]
        if action == 'accept':
            expected += (['schedule.cancel', 'schedule.update'] if kind == 'transfer'
                         else ['schedule.cancel', 'schedule.cancel', 'schedule.create', 'schedule.create'])
        assert sorted(row['action'] for row in response_audits) == sorted(expected)
        assert {row['ip'] for row in response_audits} == {'198.51.100.29'}


@pytest.mark.parametrize('action,status', [
    ('cancel', 'cancelled'), ('reject', 'rejected'), ('accept', 'completed'), ('invalid', 'invalid'),
])
def test_pending_source_and_target_are_hidden_until_request_resolves(client, action, status):
    world = M2World(client, employees=3)
    source = world.schedule(actor='e0', shops=['A'])
    target = world.schedule(actor='e1', shops=['C'])
    source_spare = world.schedule(actor='e0', shops=['B'], slot='afternoon')
    target_spare = world.schedule(actor='e1', shops=['B'], slot='evening')
    from app.services.public_weeks import week_range
    world.sql("INSERT OR IGNORE INTO schedule_public_weeks VALUES(?,?,?)",(week_range(world.date)[0],1,"m0"))
    created = world.change(source, kind='swap', target=target)
    assert created.status_code == 201, created.text

    for actor, colleague, own_spare, colleague_spare in [
        ('e0', 'e1', source_spare, target_spare), ('e1', 'e0', target_spare, source_spare),
    ]:
        overview = world.call(actor, 'GET', '/shift-changes')
        choices = world.call(actor, 'GET', f'/shift-changes/colleagues/{colleague}/shifts')
        assert overview.status_code == choices.status_code == 200
        assert [row['id'] for row in overview.json()['myEligibleShifts']] == [own_spare['id']]
        assert [row['id'] for row in choices.json()['items']] == [colleague_spare['id']]

    if action == 'invalid':
        world.sql('UPDATE schedules SET version=version+1 WHERE id=?', (source['id'],))
    actor = 'e0' if action == 'cancel' else 'e1'
    route_action = 'accept' if action == 'invalid' else action
    result = world.call(actor, 'POST', f"/shift-changes/{created.json()['request']['id']}/{route_action}",
                        {'version': 1, 'reason': '处理申请'})
    assert result.status_code == 200, result.text
    assert result.json()['request']['status'] == status
    overview = world.call('e0', 'GET', '/shift-changes')
    choices = world.call('e0', 'GET', '/shift-changes/colleagues/e1/shifts')
    assert {row['id'] for row in overview.json()['myEligibleShifts']} == {source['id'], source_spare['id']}
    assert {row['id'] for row in choices.json()['items']} == {target['id'], target_spare['id']}
