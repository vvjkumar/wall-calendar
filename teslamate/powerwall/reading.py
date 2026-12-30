"""Turns what pypowerwall says into what Homeboard keeps. Watts follow Tesla: the battery is positive when
it is giving power, the grid is positive when power is coming in."""
import math

NAMES = {'batteryW': 'battery', 'solarW': 'solar', 'homeW': 'load', 'gridW': 'site'}


def _number(v):
    return isinstance(v, (int, float)) and math.isfinite(v)


def reading(level, power):
    """None when there is no battery level: then there is nothing worth sending."""
    if not _number(level):
        return None
    out = {'battery': min(100, max(0, level))}
    for ours, theirs in NAMES.items():
        value = (power or {}).get(theirs)
        if _number(value):
            out[ours] = value
    return out
