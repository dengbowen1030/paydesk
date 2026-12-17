"""M1-M3 implementations and M4 contracts; /api/v1 is added exactly once."""
from fastapi import APIRouter

from . import audit, auth, business, chat, grab_plans, handoff, proofs, schedules, settings, shift_changes, shops, system, users
from . import adjustments, formulas, payroll, reviews, wages
from . import finance, legacy_import, backups, wecom

router = APIRouter()
for module in (system, auth, users, shops, settings, audit, schedules, grab_plans, shift_changes, handoff, proofs, business, chat,
               reviews, formulas, payroll, adjustments, wages, finance, legacy_import, backups, wecom):
    router.include_router(module.router)
