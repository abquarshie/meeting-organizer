# -*- coding: utf-8 -*-
"""The default part list for the midweek meeting."""
from constants import ASSISTANT_ROLES, CO_TALK, CO_TALK_MINUTES, STUDENT_ROLES
from utils import make_slot


# =============================================================================
# DEFAULT PART LISTS
# =============================================================================
def default_midweek_parts():
    """The numbered parts only (what a brochure would supply)."""
    return [
        make_slot("Treasures Talk", "Treasures Talk", "Treasures", 1, 10),
        make_slot("Spiritual Gems", "Spiritual Gems", "Treasures", 2, 10),
        make_slot("Bible Reading", "Bible Reading", "Treasures", 3, 4),
        make_slot("Initial Presentation", "Initial Presentation", "Ministry", 4, 3),
        make_slot("Making Disciples", "Making Disciples", "Ministry", 5, 4),
        make_slot("Explaining Your Beliefs", "Explaining Beliefs", "Ministry", 6, 5),
        make_slot("Living Part", "Living Part", "Living", 7, 15),
        make_slot("Congregation Bible Study", "Bible Study Conductor", "Living", 8, 30),
    ]


def build_midweek_slots(parts):
    """Wrap the numbered parts with the fixed roles every week needs."""
    slots = [
        make_slot("Chairman", "Chairman", "Opening"),
        make_slot("Opening Prayer", "Prayer", "Opening"),
    ]
    reader_added = False
    for part in parts:
        # the flags follow the role, so a part stored before its role changed
        # (Mɛni O Ma De? was once a student part) doesn't keep an assistant
        slot = dict(part)
        if slot.get("role"):
            slot["student_part"] = slot["role"] in STUDENT_ROLES
            slot["needs_assistant"] = slot["role"] in ASSISTANT_ROLES
        slots.append(slot)
        if part["role"] == "Bible Study Conductor":
            slots.append(make_slot("Congregation Bible Study Reader", "Reader", "Living"))
            reader_added = True
    if not reader_added:
        slots.append(make_slot("Congregation Bible Study Reader", "Reader", "Living"))
    slots.append(make_slot("Closing Prayer", "Prayer", "Closing"))
    return slots


def apply_co_week(slots, co):
    """The circuit overseer's week: his talk takes the place of the
    Congregation Bible Study and its reader (the auxiliary classroom is left
    to apply_aux). A list that already has his talk keeps it, so a title
    changed for the week stays. co is db.co_visit's record."""
    drop = ("Bible Study Conductor", "Reader")
    if any(s["role"] == CO_TALK for s in slots):
        return [s for s in slots if s["role"] not in drop]
    title = co.get("first") or "Circuit Overseer's Talk"
    out, placed = [], False
    for s in slots:
        if s["role"] == "Bible Study Conductor" and not placed:
            out.append(make_slot(title, CO_TALK, s["section"], s.get("part_no"), CO_TALK_MINUTES))
            placed = True
        elif s["role"] not in drop:
            out.append(s)
    if not placed:          # no study in the list: his talk ends the Living section
        at = max((i for i, s in enumerate(out) if s["section"] == "Living"), default=len(out) - 1) + 1
        numbers = [s["part_no"] for s in out if s.get("part_no")]
        out.insert(at, make_slot(title, CO_TALK, "Living",
                                 (max(numbers) + 1) if numbers else None, CO_TALK_MINUTES))
    return out
