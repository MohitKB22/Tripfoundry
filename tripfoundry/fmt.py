"""Formatting helpers for Indian Rupee amounts."""

from __future__ import annotations


def inr(amount: float | int | None) -> str:
    """₹9,47,860 — full amount with Indian digit grouping."""
    try:
        value = int(round(float(amount or 0)))
    except (TypeError, ValueError):
        value = 0
    sign = "-" if value < 0 else ""
    digits = str(abs(value))
    if len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        digits = ",".join(groups + [tail])
    return f"{sign}₹{digits}"


def inr_short(amount: float | int | None) -> str:
    """₹9.5L, ₹44K, ₹1.2Cr — compact amount for headlines and charts."""
    try:
        value = float(amount or 0)
    except (TypeError, ValueError):
        value = 0.0
    sign = "-" if value < 0 else ""
    value = abs(value)
    if value >= 1e7:
        text = f"{value / 1e7:.1f}Cr"
    elif value >= 1e5:
        text = f"{value / 1e5:.1f}L"
    elif value >= 1e3:
        text = f"{value / 1e3:.0f}K"
    else:
        text = f"{value:.0f}"
    return f"{sign}₹{text.replace('.0', '')}"


def duration(minutes: int | float) -> str:
    minutes = int(minutes or 0)
    hours, mins = divmod(minutes, 60)
    return f"{hours}h {mins:02d}m" if hours else f"{mins}m"
