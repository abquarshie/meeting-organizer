# -*- coding: utf-8 -*-
"""Who can take a part, rotation order and automatic suggestions."""
from datetime import datetime, timedelta
import re

from constants import (APPOINTED_ROLES, CO_ROLES, ELDER_ROLES, GROUP_TAGS, HARDER_STUDENT_ROLES, MIDWEEK, PRAYER, ROLES,
                       ROTATING_STUDENT_ROLES, SISTER_ROLES)
from db import (
    co_visit,
    get_suspended,
    get_unavailable,
    last_assignment_dates,
    last_assist_dates,
    last_student_roles,
    never_pairs,
    last_role_dates,
    last_student_part_dates,
    month_bounds,
    month_limits,
    roles_in_month,
    nearby_assignments,
    next_role_dates,
    next_student_part_dates,
    part_counts,
    recent_pairs,
    same_family,
    same_role_gap_days,
    save_schedule,
)
from parts import apply_co_week, build_midweek_slots
from utils import (
    apply_aux,
    as_date,
    nfc,
    recency,
    relative_week,
    slot_label,
    weeks_apart,
)
from i18n import app_locale, role_label, t as _t


# =============================================================================
# ASSIGNMENT PICKER HELPERS
# =============================================================================
def eligible_ids(role, students, away=frozenset(), suspended=frozenset()):
    """Who may take this part: active, available, and qualified for the role.

    There used to be a "show everyone" switch that set all three aside at once.
    If somebody genuinely qualifies, that belongs in their privileges, not in a
    checkbox that defeats the rules on the day.
    """
    active = students[(students["active"] == 1) & ~students["id"].isin(suspended)]
    active = active[~active["id"].isin(away)]
    if role not in ROLES:
        return active["id"].tolist()
    if role in ELDER_ROLES:                # every elder, no privilege to tick
        return active.loc[(active["gender"] == "Brother") & active["elder"].astype(bool), "id"].tolist()
    # astype(bool): with nobody added yet, apply() gives an empty object Series, which pandas would read as a list
    # of column names rather than a filter
    mask = active["privilege_list"].apply(lambda p: role in p).astype(bool)
    if role not in SISTER_ROLES:
        mask &= active["gender"] == "Brother"
    if role in APPOINTED_ROLES:            # elders and ministerial servants only
        mask &= active["appointed"].astype(bool)
    return active.loc[mask, "id"].tolist()


def ordered_options(ids, last_dates, keep=None):
    """Least recently used first, with the current pick always included."""
    ids = list(dict.fromkeys(ids))
    if keep is not None and keep not in ids:
        ids.append(keep)
    ids.sort(key=lambda i: last_dates.get(i) or "")
    return [None] + ids


def person_label_factory(students, last_dates, away=frozenset(), role_dates=None,
                        suspended=frozenset(), details=None,
                        meeting_date=None, role=None, upcoming=None, locale=None):
    """Labels for the people dropdowns.

    Each reads "🟢 Kofi Mensah — 3 weeks ago, Bible Reading": a colour for how
    long they have waited, then what they last did. The colour leads because
    the list is ordered by it, so the eye only has to go as far as the first
    green.


    `details` and `upcoming` ({person: (date, role or part, assisted)}) are each person's latest assignment before
    this meeting and next one after it; the next one is named when it falls this week or next. The words are in the
    app language (`locale`, read from settings when not given).

    A label must not change while the page is being filled in. Streamlit
    remembers a dropdown's choice by its label text; if the label changes
    between reruns it can no longer find the person and returns the old text
    instead. So nothing here depends on what is picked on this page (who else
    is chosen, which student an assistant is for) — only on the saved history
    and the person's own record. Clashes on the page are shown beside the
    part instead.
    """
    names = dict(zip(students["id"], students["name"]))
    inactive = set(students[students["active"] != 1]["id"])
    tags = dict(zip(students["id"], students["group_list"]))
    details = details or {}
    upcoming = upcoming or {}
    loc = locale or app_locale()

    def label(pid):
        if pid is None:
            return _t("common.unassigned", loc)
        flags = ""
        if pid in inactive:
            flags += " · " + _t("rot.flag_inactive", loc)
        if pid in away:
            flags += " · " + _t("rot.flag_away", loc)
        if pid in suspended:
            flags += " · " + _t("rot.flag_suspended", loc)
        for g in tags.get(pid, []):
            flags += " · " + _t(f"rot.tag_{GROUP_TAGS[g]}", loc)
        nxt = upcoming.get(pid)
        if nxt and meeting_date and weeks_apart(meeting_date, nxt[0]) <= 1:
            when = as_date(nxt[0])
            span = (_t("sched.later_this_week", loc) if weeks_apart(meeting_date, when) == 0
                    else relative_week(when, meeting_date, loc))
            flags += f" · {_what(nxt[1], nxt[2], True, loc)} {span} ({when.day} {when:%b})"
        role_last = (role_dates or {}).get(pid)
        marker, wording = recency(role_last or last_dates.get(pid), meeting_date, loc)
        if role_last:
            what = _t("sched.same_part", loc, when=wording)
        else:
            entry = details.get(pid)
            what = f"{wording}, {_what(entry[1], entry[2], False, loc)}" if entry and entry[1] else wording
        return f"{marker} {names.get(pid, '?')} — {what}{flags}"

    return label


def _what(what, assisted, after, locale):
    """"Bible Reading", or "assisted, Bible Reading" / "assisting, Bible Reading", in the app language."""
    name = role_label(what, locale)
    if not assisted:
        return name
    return _t("rot.assisting" if after else "rot.assisted", locale, what=name)


def recover_person(value, candidates, students):
    """The person a dropdown meant, when Streamlit hands back label text.

    Streamlit returns a dropdown's old label instead of the person when that
    label is no longer in the list (see person_label_factory). The labels are
    kept stable so this should not happen; if it does, the name is read back
    out of the label — "🟠 Kofi Mensah — 2 weeks ago, Chairman · away" —
    and matched among the candidates. None when it can't be told for sure.
    """
    if value is None or not isinstance(value, str):
        return value
    text = re.sub(r"^[^\w]+", "", nfc(value))          # the colour marker
    text = text.split(" — ")[0].split(" · ")[0].strip()
    names = dict(zip(students["id"], students["name"]))
    found = [p for p in candidates
             if p is not None and nfc(str(names.get(p, ""))) == text]
    return found[0] if len(found) == 1 else None


def assistant_pool(students, student_id, away):
    """Same category or same family (a parent can assist their child)."""
    active = students[(students["active"] == 1) & ~students["id"].isin(away)]
    pool = [p for p in active["id"].tolist() if p != student_id]
    if student_id is None:
        return pool
    cats = dict(zip(students["id"], students["gender"]))
    fam = dict(zip(students["id"], students["family"]))
    return [p for p in pool
            if cats.get(p) == cats.get(student_id) or same_family(fam, p, student_id)]


def held_recently(role_dates, pid, meeting_date, gap=None):
    """True if this person had this same part within the last `gap` days.

    `gap` defaults to the congregation's rest period (Admin → Settings),
    resolved here rather than at import time so a change to the setting
    takes effect immediately.
    """
    if gap is None:
        gap = same_role_gap_days()
    last = role_dates.get(pid)
    if not last:
        return False
    try:
        then = datetime.strptime(str(last), "%Y-%m-%d").date()
        when = datetime.strptime(str(meeting_date), "%Y-%m-%d").date()
    except ValueError:
        return False
    return 0 <= (when - then).days <= gap


def held_close(before, after, pid, meeting_date, gap=None):
    """True if this person has the part within the rest period on either
    side of this meeting: last week, or already next week. Filling Week 3
    after Week 4 is saved must respect Week 4 as much as Week 2."""
    if held_recently(before, pid, meeting_date, gap):
        return True
    if gap is None:
        gap = same_role_gap_days()
    nxt = as_date(after.get(pid)) if after.get(pid) else None
    when = as_date(meeting_date)
    return bool(nxt and when and 0 < (nxt - when).days <= gap)




FAIRNESS_DAYS = 61    # "fewest parts lately" looks back about two months
_MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]


def suggest_assignments(slots, students, away, meeting_date, skip=None, reasons=None, locale=None):
    """Fill each slot with the fairest eligible person, and say why.

    Slots are filled most-constrained first: taken in page order, an early slot
    with many candidates can take the only person qualified for a later one and
    leave that part empty. skip holds slots that already have someone, whose
    people are reserved so a suggestion cannot double-book them.

    Who is left after the hard rules (qualified, active, not away, not already
    in this meeting) is narrowed by soft ones, dropped from the last when
    nobody would be left, since filling beats leaving a part empty:
      1. not at their limit of parts this month, prayers left out: elders
         and ministerial servants 4, everyone else 1 (Settings; a limit on
         someone's People page wins);
      2. not the same part twice in a month;
      3. not the same part within the rest period, either side (the field-
         ministry parts count as one for this);
      4. no other part in the week before or after, whatever the part;
      5. a new student is not given one of the harder student parts;
      6. a student (children apart) does not get the same kind of field-
         ministry part as their last one.
    Of those, whoever has had the fewest parts in about two months goes first
    (every part and every assist counts the same; prayers don't count), then
    whoever has waited longest for this part, then longest for any part.
    Assistants follow the same rules, and two people set on the People page
    not to be paired are not put together.

    Prayers sit outside the one-part-a-week rules: a prayer never keeps a
    brother from another part, in this meeting or nearby weeks, and another
    part never keeps him from a prayer. Prayers are filled last and go to a
    brother with no other part in this meeting when there is one; the
    opening and closing prayers always go to two different brothers. They
    don't count toward the monthly limit; among prayers, whoever has prayed
    least lately goes first.

    reasons, if given, is filled with {slot: "why this person"}, in the app
    language (`locale`, read from settings when not given).
    """
    used = set()        # people with a part (not a prayer) in this meeting
    prayed = set()      # people with a prayer in this meeting
    last_any = last_assignment_dates(meeting_date)
    student_before = last_student_part_dates(meeting_date)
    student_after = next_student_part_dates(meeting_date)
    when = as_date(meeting_date)
    since = when - timedelta(days=FAIRNESS_DAYS) if when else None
    counts = part_counts(since, when, meeting_date, prayers=False) if when else {}
    every = part_counts(since, when, meeting_date) if when else {}
    prayers_had = {p: n - counts.get(p, 0) for p, n in every.items()}
    last_kind = last_student_roles(meeting_date)
    apart = never_pairs()
    # a prayer elsewhere doesn't count as another part that week
    near = {p for p, items in nearby_assignments(meeting_date).items()
            if any(what != PRAYER for _, what in items)}
    limits = month_limits(students)
    this_month = part_counts(*month_bounds(when), meeting_date, prayers=False) if when else {}
    month_roles = roles_in_month(meeting_date) if when else {}
    assisted = last_assist_dates(meeting_date)
    pairs = recent_pairs(meeting_date)
    picks = {}
    why = reasons if reasons is not None else {}
    loc = (locale or app_locale()) if reasons is not None else "en"
    month_name = _t(f"mname.{_MONTH_KEYS[when.month - 1]}", loc) if when else ""

    def over_limit(p):
        # parts already given in this meeting count too
        return p in limits and this_month.get(p, 0) + here.get(p, 0) >= limits[p]

    here = {}       # parts (not prayers) given out in this meeting so far

    def give(p, role):
        if role == PRAYER:
            prayed.add(p)
        else:
            used.add(p)
            here[p] = here.get(p, 0) + 1

    def narrow(ids, rested, role=None):
        """Apply the soft rules, loosening from the last; return (ids, dropped)."""
        if role == PRAYER:
            rules = [("rest", rested),
                     ("free", lambda p: p not in used)]
        else:
            rules = [("over_limit", lambda p: not over_limit(p)),
                     ("month", lambda p: role is None or role not in month_roles.get(p, ())),
                     ("rest", rested),
                     ("near", lambda p: p not in near),
                     ("easy", lambda p: role not in HARDER_STUDENT_ROLES or "New student" not in tags.get(p, [])),
                     ("rotate", lambda p: role not in ROTATING_STUDENT_ROLES or "Child" in tags.get(p, [])
                      or last_kind.get(p) != role)]
        for keep in range(len(rules), -1, -1):
            left = [p for p in ids if all(r(p) for _, r in rules[:keep])]
            if left:
                return left, [n for n, _ in rules[keep:]]
        return ids, [n for n, _ in rules]

    # whoever is already chosen stays chosen, and is reserved so a suggestion
    # cannot hand them a second part in the same meeting
    for i, pair in (skip or {}).items():
        if i >= len(slots):
            continue
        picks[i] = None
        for pid in (pair if isinstance(pair, (tuple, list)) else (pair,)):
            if pid is not None:
                give(pid, slots[i]["role"])
    # most constrained first; prayers after everything, so they can go to
    # whoever is still free
    order = sorted(
        (i for i in range(len(slots))
         if i not in (skip or {}) and slots[i]["role"] not in CO_ROLES),   # his own talk
        key=lambda i: (slots[i]["role"] == PRAYER, len(eligible_ids(slots[i]["role"], students, away))))

    fam = dict(zip(students["id"], students["family"]))
    tags = dict(zip(students["id"], students["group_list"]))
    for i in order:
        slot = slots[i]
        role_dates = last_role_dates(slot["role"], meeting_date)
        role_after = next_role_dates(slot["role"], meeting_date)
        taken = prayed if slot["role"] == PRAYER else used
        ids = [p for p in eligible_ids(slot["role"], students, away)
               if p not in taken]
        if not ids:
            picks[i] = (None, None)
            continue
        if slot["student_part"]:
            ids, dropped = narrow(ids, lambda p: not held_close(student_before, student_after, p, meeting_date),
                                  slot["role"])
        else:
            ids, dropped = narrow(ids, lambda p: not held_close(role_dates, role_after, p, meeting_date),
                                  slot["role"])
        if slot["role"] == PRAYER:
            ids.sort(key=lambda p: (prayers_had.get(p, 0), role_dates.get(p) or "", counts.get(p, 0)))
        else:
            ids.sort(key=lambda p: (counts.get(p, 0), role_dates.get(p) or "", last_any.get(p) or ""))
        sid = ids[0]
        give(sid, slot["role"])
        last = role_dates.get(sid)
        if slot["role"] == PRAYER:
            bits = [_t("why.prayers", loc, count=prayers_had.get(sid, 0))]
        else:
            bits = [_t("why.count", loc, count=counts.get(sid, 0))]
            if when:
                bits.append(_t("why.this_month", loc, count=this_month.get(sid, 0) + here.get(sid, 0) - 1,
                               month=month_name))
        bits.append(_t("why.last_role", loc, when=relative_week(as_date(last), meeting_date, loc))
                    if last else _t("why.never_role", loc))
        bits += [_t(f"why.{n}", loc) for n in ("free", "near", "rest", "over_limit", "month") if n in dropped]
        if "easy" in dropped and "New student" in tags.get(sid, []):
            bits.append(_t("why.easy", loc))
        if (slot["role"] in ROTATING_STUDENT_ROLES and "Child" not in tags.get(sid, [])
                and last_kind.get(sid)):
            bits.append(_t("why.same_kind", loc) if last_kind[sid] == slot["role"]
                        else _t("why.last_kind", loc, part=role_label(last_kind[sid], loc)))
        aid = None
        if slot["needs_assistant"]:
            young = bool({"Child", "New student"} & set(tags.get(sid, [])))
            pool = [p for p in assistant_pool(students, sid, away) if p not in used]
            pool = [p for p in pool if frozenset((p, sid)) not in apart] or pool
            if pool:
                pool, _ = narrow(pool, lambda p: True)
                # children and new students are paired with family first; then
                # a partner they haven't worked with lately, who assisted longest ago
                pool.sort(key=lambda p: (not (young and same_family(fam, p, sid)),
                                         pairs.get(frozenset((p, sid)), 0),
                                         counts.get(p, 0),
                                         assisted.get(p) or ""))
                aid = pool[0]
                give(aid, None)
                la = assisted.get(aid)
                bits.append(_t("why.assisted", loc, when=relative_week(as_date(la), meeting_date, loc))
                            if la else _t("why.never_assisted", loc))
        picks[i] = (sid, aid)
        why[i] = "; ".join(bits)
    return picks


def create_week(meeting_date, label, week, students, aux_on, group=""):
    """Build one midweek schedule from a workbook week and fill it in.

    The monthly job was: create, fill, save, repeat. This does one week end to
    end so a whole month can be laid down in one go and then reviewed, which is
    the part that actually needs a person.
    """
    co = co_visit(meeting_date)
    if co:                  # the circuit overseer's visit: no classroom, his talk in the study's place
        aux_on, group = False, ""
    slots = apply_aux(build_midweek_slots(week["parts"]), aux_on)
    if co:
        slots = apply_co_week(slots, co)
    away = get_unavailable(meeting_date) | get_suspended(students, meeting_date)
    picks = suggest_assignments(slots, students, away, meeting_date)
    songs = week.get("songs") or []
    meta = {
        "heading": label,
        "book": week.get("book", ""),
        "aux": aux_on,
        "aux_group": group,
        "opening_song": songs[0] if len(songs) > 0 else "",
        "middle_song": songs[1] if len(songs) > 1 else "",
        "closing_song": songs[2] if len(songs) > 2 else "",
    }
    for i, slot in enumerate(slots):
        if slot["role"] in CO_ROLES:
            picks[i], picks[i + 10000] = (None, None), co["name"]
    names = dict(zip(students["id"], students["name"]))
    save_schedule(meeting_date, MIDWEEK, slots, picks, meta, names)
    filled = sum(1 for i, v in picks.items() if (v[0] if i < 10000 else v))
    return filled, len(slots)


def assignment_issues(slots, picks, students, meeting_date, meeting_type,
                      suspended=frozenset(), locale=None):
    """Everything worth flagging about one meeting's picks, as
    [{"level": "error" | "warning", "slots": [index, ...], "text": "..."}].

    The Schedule page calls this on every change (so a clash shows the moment
    it is made) and again on Save (so what blocks a save is exactly what was
    shown). It only compares the picks with one another, with other meetings'
    saved assignments, and with the people's records — never with this
    meeting's own saved copy, so saving again unchanged raises nothing new.
    The texts are in the app language (`locale`, read from settings when not given).
    """
    loc = locale or app_locale()
    names = dict(zip(students["id"], students["name"]))
    categories = dict(zip(students["id"], students["gender"]))
    families = dict(zip(students["id"], students["family"]))
    issues = []

    def add(level, where, text):
        issues.append({"level": level, "slots": sorted(where), "text": text})

    usage = {}
    apart = never_pairs()
    for i, val in picks.items():
        if i >= len(slots):
            continue
        sid, aid = val
        part = slot_label(slots[i], locale=loc)
        if sid is not None and sid == aid:
            add("error", [i], _t("check.student_and_assistant", loc, name=names.get(sid, "?"), part=part))
        for pid in (sid, aid):
            if pid is not None:
                usage.setdefault(pid, []).append(i)
        if (sid is not None and aid is not None
                and categories.get(sid) != categories.get(aid)
                and not same_family(families, sid, aid)):
            add("warning", [i], _t("check.mixed", loc, part=part))
        if sid is not None and aid is not None and frozenset((sid, aid)) in apart:
            add("warning", [i], _t("check.kept_apart", loc, part=part, name=names.get(sid, "?"),
                                   other=names.get(aid, "?")))

    for pid, where in usage.items():
        where = sorted(set(where))
        # a prayer alongside another part is fine; two prayers, or two
        # other parts, are not
        prayers = [i for i in where if slots[i]["role"] == PRAYER]
        parts = [i for i in where if slots[i]["role"] != PRAYER]
        if len(prayers) > 1:
            add("warning", prayers, _t("check.both_prayers", loc, name=names.get(pid, "?")))
        if len(parts) > 1:
            add("warning", parts, _t("check.many_parts", loc, name=names.get(pid, "?"), count=len(parts),
                                     parts=", ".join(slot_label(slots[i], locale=loc) for i in parts)))
        if pid in suspended:
            add("warning", where, _t("check.suspended", loc, name=names.get(pid, "?")))

    # the same part too close to this week, on either side
    gap = same_role_gap_days()
    for i, val in picks.items():
        if i >= len(slots) or val[0] is None:
            continue
        sid, role = val[0], slots[i]["role"]
        before = last_role_dates(role, meeting_date).get(sid)
        after = next_role_dates(role, meeting_date).get(sid)
        if held_recently({sid: before} if before else {}, sid, meeting_date, gap):
            when = as_date(before)
            add("warning", [i], _t("check.too_soon", loc, name=names.get(sid, "?"), part=role_label(role, loc),
                                   when=relative_week(when, meeting_date, loc),
                                   date=f"{when.day} {when:%b}"))
        if after and 0 < (as_date(after) - as_date(meeting_date)).days <= gap:
            when = as_date(after)
            add("warning", [i], _t("check.also_has", loc, name=names.get(sid, "?"), part=role_label(role, loc),
                                   when=relative_week(when, meeting_date, loc),
                                   date=f"{when.day} {when:%b}"))

    # anyone past the most parts a month set for them on the People page
    # anyone past their most parts a month (prayers left out), and anyone
    # with the same part twice in a month
    when = as_date(meeting_date)
    if when:
        limits = month_limits(students)
        month = part_counts(*month_bounds(when), meeting_date, prayers=False)
        month_roles = roles_in_month(meeting_date)
        month_name = _t(f"mname.{_MONTH_KEYS[when.month - 1]}", loc)
        for pid, where in usage.items():
            parts = sorted({i for i in where if slots[i]["role"] != PRAYER})
            total = month.get(pid, 0) + len(parts)
            if parts and pid in limits and total > limits[pid]:
                add("warning", parts, _t("check.over_limit", loc, name=names.get(pid, "?"), count=total,
                                         month=month_name, limit=limits[pid]))
        for i, val in picks.items():
            if i >= len(slots) or val[0] is None or slots[i]["role"] == PRAYER:
                continue
            if slots[i]["role"] in month_roles.get(val[0], ()):
                add("warning", [i], _t("check.same_month", loc, name=names.get(val[0], "?"),
                                       part=role_label(slots[i]["role"], loc), month=month_name))
    return issues

