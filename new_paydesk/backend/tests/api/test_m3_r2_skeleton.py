"""Executable M3-R2 acceptance suite; all original 44 scenarios are collected.

Scenario implementations are separated by service ownership for review. Each
uses real HTTP, SQLite state and (where relevant) Pillow-generated image bytes.
No skips or placeholder assertions remain.
"""
from m3_handoff_scenarios import *  # noqa: F403
from m3_proof_scenarios import *  # noqa: F403
from m3_business_scenarios import *  # noqa: F403
from m3_chat_scenarios import *  # noqa: F403
