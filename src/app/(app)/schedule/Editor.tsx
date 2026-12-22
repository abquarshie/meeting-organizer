"use client";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { PersonPicker } from "@/components/PersonPicker";
import { py } from "@/components/py";
import { Confirm } from "@/components/Sheet";
import { Bar, Note } from "@/components/ui";
import { useAct } from "@/components/useAct";
import { CO_ROLES, CATEGORIES, MIDWEEK, SECTION_COLORS } from "@/lib/constants";
import { dateWords } from "@/lib/dateWords";
import { addDays, fmtDate, today, weekStart } from "@/lib/dates";
import { categoryLabel, sectionLabel } from "@/lib/labels";

type Slot = {
  hall: string; part_no: number | null; title: string; role: string; section: string;
  minutes: number | null; student_part: boolean; needs_assistant: boolean;
};
type Pick = { sid: number | null; aid: number | null; name?: string };
type Issue = { level: "error" | "warning"; slots: number[]; text: string };
type Meta = Record<"heading" | "book" | "opening_song" | "middle_song" | "closing_song" | "aux_group", string>;
type PersonInfo = { name: string; gender: string; family: string | null; active: boolean };
type EditorData = {
  weekLabel: string; relative: string; event: string | null; eventKind?: string | null; eventOther?: string;
  co?: { name: string; first: string } | null;
  saved: boolean; slots: Slot[]; slotLabels: string[]; picks: Pick[]; meta: Meta; aux: boolean;
  workbook: null | {
    weeks: { label: string; dates: string }[]; matched: string | null; differs: boolean; use: boolean;
    week: string | null; savedCount: number; workbookCount: number;
    parts: { "No.": number | null; Title: string; Min: number | string; Section: string }[]; gaps: number[]; text: string;
  };
  people: Record<string, PersonInfo>;
  options: { ids: number[]; labels: Record<string, string>; eligible: number[]; mixed: boolean }[];
  assistantOrder: number[]; assistantLabels: Record<string, string>; unavailable: string[];
  snapshot: { note: string; reason: string } | null; issues: Issue[];
  activeCount: number; slotTitles: string[]; custom: boolean[];
};
type Choices = { aux?: boolean; useWorkbook?: boolean; week?: string | null };

// the parts list as the page sends it back: without the auxiliary-classroom copies, which the server adds again
const baseSlots = (slots: Slot[]) => slots.filter((s) => s.hall === "main_hall" && s.role !== "Aux Classroom Counselor");
// a Living part's time can be changed for the week (the Bible Study's too); the reader has no time of its own
const timed = (s: Slot) => s.section === "Living" && s.part_no !== null && s.hall === "main_hall";

const slotKey = (s: Slot) => `${s.hall}|${s.role}|${s.part_no ?? s.title.toLowerCase()}`;

function sameFamily(people: Record<string, PersonInfo>, a: number | null, b: number | null) {
  if (a === null || b === null) return false;
  const fa = people[a]?.family;
  return Boolean(fa) && fa === people[b]?.family;
}

const OTHER = "other";

/** dayOffset: the meeting's weekday (Settings → Meeting day), Monday = 0. */
export function Editor({ date, dayOffset }: { date: string; dayOffset: number }) {
  const type = MIDWEEK;
  const t = useTranslations();
  const locale = useLocale();
  const W = dateWords(t);
  const router = useRouter();
  const [busy, act] = useAct();
  const [data, setData] = useState<EditorData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picks, setPicks] = useState<Pick[]>([]);
  // why Suggest chose each person, shown under the slot while that person is still picked
  const [why, setWhy] = useState<Record<number, { sid: number | null; text: string }>>({});
  const [meta, setMeta] = useState<Meta | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [categories, setCategories] = useState<Record<number, string>>({});
  const [confirm, setConfirm] = useState<null | "undo" | "delete">(null);
  const [choices, setChoices] = useState<Choices>({});
  const touched = useRef(false); // picks changed since the last load: carry them over when the parts list changes
  const edited = useRef(false); // a part added or removed, or a time changed: keep this parts list across reloads
  const [adding, setAdding] = useState<null | { title: string; minutes: string }>(null);
  // the meeting's own weekday from this month to a year ahead, plus the open date if it is off that day. Earlier
  // weeks aren't scheduled any more (their parts still count toward fairness); one is still a step away with the
  // arrows or "Another day…".
  const [otherDay, setOtherDay] = useState(false);
  const meetingDates = useMemo(() => {
    const first = addDays(weekStart(date), dayOffset);
    const from = `${today().slice(0, 7)}-01`;
    const out: string[] = [];
    for (let w = -26; w <= 52; w++) {
      const d = addDays(first, w * 7);
      if (d >= from) out.push(d);
    }
    if (!out.includes(date)) out.push(date);
    return out.sort();
  }, [date, dayOffset]);

  const go = (d: string) => {
    router.replace(`/schedule?${new URLSearchParams({ date: d, type }).toString()}`);
  };

  const load = useCallback(async (next: Choices, carry?: { slots: Slot[]; picks: Pick[] }) => {
    const r = await py<EditorData>("editor", { date, type, ...next });
    if (!r.ok) { setError(r.error); return; }
    setError(null);
    let p = r.picks;
    if (carry) {
      const old = new Map(carry.slots.map((s, i) => [slotKey(s), carry.picks[i]]));
      p = r.slots.map((s, i) => old.get(slotKey(s)) ?? r.picks[i]);
    }
    setData(r);
    setWhy({});
    // an assembly, convention or Memorial week comes back with its label only
    setPicks(p ?? []);
    setMeta((m) => (carry && m ? { ...r.meta, ...m } : r.meta ?? ({} as Meta)));
    setIssues(r.issues ?? []);
  }, [date, type]);

  useEffect(() => { void load({}); }, [load]);

  const change = (next: Choices) => {
    const merged = { ...choices, ...next };
    setChoices(merged);
    // switching the workbook week (or to the workbook) starts again from its parts
    if ("useWorkbook" in next || "week" in next) edited.current = false;
    const keep = edited.current && data ? { slots: baseSlots(data.slots) } : {};
    void load({ ...merged, ...keep }, data && (touched.current || edited.current) ? { slots: data.slots, picks } : undefined);
  };

  // a new parts list (a part added or removed): the server works out who can take each part
  const reshape = (slots: Slot[], ps: Pick[]) => {
    edited.current = true;
    touched.current = true;
    void load({ ...choices, slots: baseSlots(slots) } as Choices, { slots, picks: ps });
  };

  const setMinutes = (i: number, value: string) => {
    const n = value === "" ? null : Math.max(0, Math.min(180, Math.round(Number(value))));
    if (n !== null && Number.isNaN(n)) return;
    edited.current = true;
    touched.current = true;
    setData((d) => (d ? { ...d, slots: d.slots.map((s, j) => (j === i ? { ...s, minutes: n } : s)) } : d));
  };

  // the circuit overseer's talk: its title is the slot's own
  const setTitle = (i: number, title: string) => {
    edited.current = true;
    touched.current = true;
    setData((d) => (d ? { ...d, slots: d.slots.map((s, j) => (j === i ? { ...s, title } : s)) } : d));
  };

  const addPart = () => {
    if (!data || !adding) return;
    const title = adding.title.trim();
    const minutes = adding.minutes.trim() ? Math.round(Number(adding.minutes)) : null;
    if (!title || (minutes !== null && (Number.isNaN(minutes) || minutes < 0))) return;
    const { slots } = data;
    // after the last Living part, before the Congregation Bible Study, numbered in its place
    let at = slots.findIndex((s) => s.role === "Bible Study Conductor" && s.hall === "main_hall");
    if (at < 0) at = slots.map((s) => s.section).lastIndexOf("Living") + 1 || slots.length;
    const no = Math.max(0, ...slots.slice(0, at).map((s) => s.part_no ?? 0)) + 1;
    const part: Slot = {
      hall: "main_hall", part_no: no, title, role: "Living Part", section: "Living",
      minutes, student_part: false, needs_assistant: false,
    };
    const next = [...slots.slice(0, at), part, ...slots.slice(at).map((s) => (s.part_no !== null ? { ...s, part_no: s.part_no + 1 } : s))];
    const nextPicks = [...picks.slice(0, at), { sid: null, aid: null }, ...picks.slice(at)];
    setAdding(null);
    reshape(next, nextPicks);
  };

  const removePart = (i: number) => {
    if (!data) return;
    const gone = data.slots[i];
    const next = data.slots.filter((_, j) => j !== i)
      .map((s, j) => (j >= i && s.part_no !== null && gone.part_no !== null ? { ...s, part_no: s.part_no - 1 } : s));
    reshape(next, picks.filter((_, j) => j !== i));
  };

  // the checks, re-run shortly after every change so a clash shows the moment it is made
  const checkSeq = useRef(0);
  useEffect(() => {
    if (!data || data.event || !touched.current) return;
    const seq = ++checkSeq.current;
    const timer = setTimeout(async () => {
      const r = await py<{ issues: Issue[] }>("check", { date, type, slots: data.slots, picks });
      if (r.ok && seq === checkSeq.current) setIssues(r.issues);
    }, 350);
    return () => clearTimeout(timer);
  }, [picks, data, date, type]);

  const setPick = (i: number, patch: Partial<Pick>) => {
    touched.current = true;
    setPicks((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  };

  const issuesAt = useMemo(() => {
    const m = new Map<number, Issue[]>();
    for (const x of issues) for (const i of x.slots) m.set(i, [...(m.get(i) ?? []), x]);
    return m;
  }, [issues]);

  // one way in: pick the week; a saved one opens for editing, otherwise it is a new one
  const header = (
    <div className="card mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="flex items-center gap-1.5">
        <button type="button" className="btn small" aria-label={t("sched.prev_week")} onClick={() => go(addDays(date, -7))}><Icon name="back" /></button>
        {otherDay ? (
          <input className="input w-auto!" type="date" aria-label={t("sched.meeting_date")} value={date}
            onChange={(e) => e.target.value && go(e.target.value)} />
        ) : (
          // only the meeting's own day of the week (Settings → Meeting day); a moved meeting uses "Another day…"
          <select className="input w-auto!" aria-label={t("sched.meeting_date")} value={date}
            onChange={(e) => (e.target.value === OTHER ? setOtherDay(true) : go(e.target.value))}>
            {meetingDates.map((d) => (
              <option key={d} value={d}>{W.shortDays[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]} {fmtDate(d, W)}</option>
            ))}
            <option value={OTHER}>{t("sched.another_day")}</option>
          </select>
        )}
        <button type="button" className="btn small" aria-label={t("sched.next_week")} onClick={() => go(addDays(date, 7))}><Icon name="chevron" /></button>
      </div>
      {data ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <b className="text-ink">{data.weekLabel}</b>{data.relative ? <span>{data.relative}</span> : null}
          {!data.event ? <span className={`pill ${data.saved ? "ok" : "neutral"}`}>{data.saved ? t("sched.badge_saved") : t("sched.badge_new")}</span> : null}
          {data.co ? <span className="pill warn">{t("sched.co_pill", { name: data.co.name })}</span> : null}
        </div>
      ) : null}
    </div>
  );

  if (error) return <>{header}<Note tone="error">{error}</Note></>;
  if (!data || !meta) return <>{header}<div className="empty">{t("common.loading")}</div></>;
  if (data.event) {
    return (
      <>
        {header}
        <div className="card">
          <h2 className="mt-0 text-lg font-bold">{data.event}</h2>
          {data.eventOther ? <div className="text-sm text-muted">{t("sched.in_other_language", { language: t(locale === "ada" ? "lang.english" : "lang.dangme") })} {data.eventOther}</div> : null}
          <p>{t(data.eventKind === "memorial" ? "sched.memorial_week" : "sched.event_week")}</p>
          <div className="caption">{t("sched.event_undo")}</div>
        </div>
      </>
    );
  }
  if (data.activeCount === 0) return <>{header}<Note tone="warn">{t("sched.no_people")}</Note></>;

  const { slots, people, options } = data;

  // progress: a part plus its assistant where one is needed (utils.fill_progress)
  let needed = 0, filled = 0;
  slots.forEach((s, i) => {
    const p = picks[i];
    needed += 1 + (s.needs_assistant ? 1 : 0);
    filled += (CO_ROLES.includes(s.role) ? (p.name?.trim() ? 1 : 0) : p.sid !== null ? 1 : 0)
      + (s.needs_assistant && p.aid !== null ? 1 : 0);
  });
  const errors = issues.filter((x) => x.level === "error");
  const warnings = issues.filter((x) => x.level === "warning");

  const suggest = () => act(async () => {
    const r = await py<{ picks: Record<string, [number | null, number | null]>; reasons?: Record<string, string> }>("suggest", { date, type, slots, picks });
    if (!r.ok) return r;
    touched.current = true;
    setWhy(Object.fromEntries(Object.entries(r.reasons ?? {}).map(([k, text]) => [Number(k), { sid: r.picks[k]?.[0] ?? null, text }])));
    setPicks((ps) => ps.map((p, i) => {
      const s = r.picks[String(i)];
      if (!s || p.sid !== null) return p;
      return { ...p, sid: s[0], aid: slots[i].needs_assistant ? s[1] : null };
    }));
    return { ok: true, message: t("sched.suggested") };
  });

  const save = () => act(async () => {
    const r = await py("save", { date, type, slots, picks, aux: data.aux, meta });
    if (r.ok) {
      touched.current = false;
      setChoices({});
      await load({});
      router.refresh();
    }
    return r;
  });

  const doConfirm = () => act(async () => {
    const r = await py(confirm === "undo" ? "undo" : "delete", { date, type });
    setConfirm(null);
    if (r.ok) {
      touched.current = false;
      setChoices({});
      await load({});
      router.refresh();
    }
    return r;
  });

  const renderSlot = (i: number) => {
    const s = slots[i], p = picks[i], opt = options[i];
    if (CO_ROLES.includes(s.role)) {
      // his own talk: his name and the talk's title, typed (Settings fills them in when the visit is marked)
      return (
        <div className="slot" key={i}>
          <div className="slot-title">{data.slotLabels[i]}{s.minutes ? ` (${s.minutes} min)` : ""}</div>
          <div className="grid gap-2 sm:grid-cols-[2fr_3fr]">
            <input className="input" placeholder={t("sched.co_name")} value={p.name ?? ""}
              onChange={(e) => setPick(i, { name: e.target.value })} aria-label={t("sched.co_name")} />
            <input className="input" placeholder={t("sched.co_title")} value={s.title}
              onChange={(e) => setTitle(i, e.target.value)} aria-label={t("sched.co_title")} />
          </div>
        </div>
      );
    }
    const label = timed(s) ? (
      <span className="flex flex-wrap items-center gap-2">
        <span>{s.part_no}. {data.slotTitles[i] || s.title}</span>
        <label className="inline-flex items-center gap-1 text-xs font-normal text-muted">
          <input className="input w-16! px-2! py-1! text-sm" type="number" min={0} max={180} inputMode="numeric"
            value={s.minutes ?? ""} onChange={(e) => setMinutes(i, e.target.value)}
            aria-label={t("sched.minutes_for", { part: data.slotTitles[i] || s.title })} />
          {t("sched.min")}
        </label>
        {data.custom[i] ? (
          <button type="button" className="btn ghost small text-muted!" onClick={() => removePart(i)} disabled={busy}
            title={t("sched.remove_part")} aria-label={t("sched.remove_named", { part: s.title })}><Icon name="trash" /></button>
        ) : null}
      </span>
    ) : data.slotLabels[i];
    const reason = why[i] && why[i].sid !== null && why[i].sid === p.sid
      ? <div className="slot-why">{t("sched.suggested_why", { why: why[i].text })}</div> : null;
    const notes = <>{reason}{(issuesAt.get(i) ?? []).map((x, k) => <div key={k} className={`slot-issue ${x.level}`}>⚠ {x.text}</div>)}</>;
    return (
      <div className="slot" key={i}>
        {s.needs_assistant ? (
          <div className="grid gap-x-3 sm:grid-cols-2">
            <div className="slot-title">{label}</div>
            <div className="slot-title max-sm:hidden">{t("sched.assistant")}</div>
          </div>
        ) : <div className="slot-title">{label}</div>}
        {personSelect(i, s, p, opt)}
        {notes}
      </div>
    );
  };

  function personSelect(i: number, s: Slot, p: Pick, opt: EditorData["options"][number]) {
    let ids = opt.ids;
    let category: string | null = null;
    if (opt.mixed) {
      category = categories[i] ?? (p.sid !== null ? people[p.sid]?.gender : null) ?? CATEGORIES[1];
      ids = ids.filter((id) => people[id]?.gender === category || id === p.sid);
    }
    const gone = p.sid !== null && !opt.eligible.includes(p.sid);
    const main = (
      <div className="grid gap-1.5">
        {opt.mixed ? (
          <div className="seg w-fit" role="group" aria-label={t("sched.category")}>
            {CATEGORIES.map((c) => (
              <button key={c} type="button" aria-pressed={category === c}
                onClick={() => setCategories((x) => ({ ...x, [i]: c }))}>{categoryLabel(t, c)}</button>
            ))}
          </div>
        ) : null}
        <PersonPicker ariaLabel={data!.slotLabels[i]} value={p.sid} ids={ids} none={t("common.unassigned")}
          search={t("sched.search")} empty={t("sched.no_match")}
          label={(id) => opt.labels[id] ?? people[id]?.name ?? ""} name={(id) => people[id]?.name ?? ""}
          onChange={(sid) => setPick(i, { sid })} />
        {gone ? <div className="msg hint">{t("sched.gone", { name: people[p.sid!]?.name ?? t("sched.this_person") })}</div> : null}
      </div>
    );
    if (!s.needs_assistant) return main;
    // the assistant: same category or family as the student (a parent can assist their child), family first
    let pool = data!.assistantOrder.filter((id) => id !== p.sid && (p.sid === null
      || people[id]?.gender === people[p.sid]?.gender || sameFamily(people, id, p.sid)));
    if (p.aid !== null && !pool.includes(p.aid)) pool = [...pool, p.aid];
    pool = [...pool].sort((a, b) => Number(!sameFamily(people, a, p.sid)) - Number(!sameFamily(people, b, p.sid)));
    return (
      <div className="grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
        {main}
        <div className="grid gap-1.5 self-end">
          <span className="slot-title sm:hidden">{t("sched.assistant")}</span>
          <PersonPicker ariaLabel={t("sched.assistant_for", { part: data!.slotLabels[i] })} value={p.aid} ids={pool}
            none={t("common.unassigned")} search={t("sched.search")} empty={t("sched.no_match")}
            label={(id) => data!.assistantLabels[id] ?? people[id]?.name ?? ""} name={(id) => people[id]?.name ?? ""}
            onChange={(aid) => setPick(i, { aid })} />
        </div>
      </div>
    );
  }

  // one block per workbook section; single parts sit two to a row
  const groups: { section: string; items: number[] }[] = [];
  slots.forEach((s, i) => {
    if (!groups.length || groups[groups.length - 1].section !== s.section) groups.push({ section: s.section, items: [] });
    groups[groups.length - 1].items.push(i);
  });
  const wide = (s: Slot) => s.needs_assistant;

  const wbk = data.workbook;
  return (
    <>
      {header}
      <div className="stack">
        <details className="card" open={!wbk || !wbk.matched || wbk.differs || !wbk.week || wbk.gaps.length > 0}>
          <summary>{t("sched.workbook_parts")}{wbk?.week ? ` · ${wbk.week}` : wbk ? "" : ` · ${t("sched.standard_short")}`}{wbk && !wbk.use ? ` · ${t("sched.not_used")}` : ""}</summary>
          <div className="grid gap-3">
            {wbk ? (
              <>
                {!wbk.matched ? <Note tone="warn">{t("sched.no_workbook_week", { date: fmtDate(date, W) })}</Note> : null}
                {wbk.differs ? <Note tone="warn">{t("sched.workbook_differs", { saved: wbk.savedCount, week: wbk.matched ?? "", count: wbk.workbookCount })}</Note> : null}
                <label className="check">
                  <input type="checkbox" checked={wbk.use} onChange={(e) => change({ useWorkbook: e.target.checked })} />
                  {t("sched.use_workbook")}
                </label>
                {edited.current || data.custom.some(Boolean) ? <div className="caption mt-0">{t("sched.workbook_resets")}</div> : null}
                {wbk.use ? (
                  <label className="field"><span>{t("sched.workbook_week")}</span>
                    <select className="input" value={wbk.week ?? ""} onChange={(e) => change({ week: e.target.value || null })}>
                      {!wbk.week ? <option value="">{t("sched.choose_week")}</option> : null}
                      {wbk.weeks.map((w) => <option key={w.label} value={w.label}>{w.label} · {w.dates}</option>)}
                    </select>
                  </label>
                ) : null}
                {wbk.week ? (
                  <details className="rounded-xl border border-line px-3 py-2" open={wbk.differs}>
                    <summary className="cursor-pointer text-sm font-semibold">{t("sched.cross_check", { week: wbk.week, count: wbk.parts.length })}</summary>
                    {wbk.gaps.length ? <Note tone="error">{t("sched.gaps", { numbers: wbk.gaps.join(", ") })}</Note> : null}
                    <div className="table-wrap mt-2">
                      <table className="table">
                        <thead><tr><th>{t("sched.col_no")}</th><th>{t("sched.col_title")}</th><th>{t("sched.col_min")}</th><th>{t("sched.col_section")}</th></tr></thead>
                        <tbody>{wbk.parts.map((r, k) => <tr key={k}><td>{r["No."]}</td><td>{r.Title}</td><td>{r.Min}</td><td>{sectionLabel(t, r.Section)}</td></tr>)}</tbody>
                      </table>
                    </div>
                    {wbk.text ? <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-subtle p-2 text-xs">{wbk.text}</pre> : null}
                  </details>
                ) : null}
              </>
            ) : <div className="caption mt-0">{t("sched.standard_list")}</div>}
          </div>
        </details>

        {data.unavailable.length ? (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-muted">{t("sched.unavailable", { count: data.unavailable.length })}</summary>
            <div className="mt-1">{data.unavailable.join(", ")}</div>
            <div className="caption">{t("sched.unavailable_hint")}</div>
          </details>
        ) : null}

        <details className="card">
          <summary>{data.aux ? t("sched.details_aux") : t("sched.details")}</summary>
          <div className={data.co ? "hidden" : "mb-3 grid gap-3"}>
            <label className="check">
              <input type="checkbox" checked={data.aux} onChange={(e) => change({ aux: e.target.checked })} />
              {t("sched.aux")}
            </label>
            {data.aux ? (
              <label className="field max-w-xs"><span>{t("sched.aux_group")}</span>
                <input className="input" placeholder={t("month.group_ph")} value={meta.aux_group} onChange={(e) => setMeta({ ...meta, aux_group: e.target.value })} />
              </label>
            ) : null}
          </div>
          <div className="caption mt-0 mb-3">{t("sched.details_hint")}</div>
          <div className="row2">
            {([["heading", "sched.heading"], ["book", "sched.bible_reading"], ["opening_song", "sched.opening_song"],
              ["middle_song", "sched.middle_song"], ["closing_song", "sched.closing_song"]] as const).map(([k, l]) => (
              <label key={k} className="field"><span>{t(l)}</span>
                <input className="input" value={meta[k]} onChange={(e) => setMeta({ ...meta, [k]: e.target.value })} />
              </label>
            ))}
          </div>
        </details>

        {groups.map((g, gi) => {
          const rows: number[][] = [];
          let pending: number[] | null = null;
          for (const i of g.items) {
            if (wide(slots[i])) { pending = null; rows.push([i]); continue; }
            if (pending) { pending.push(i); pending = null; } else { pending = [i]; rows.push(pending); }
          }
          return (
            <section key={gi}>
              <div className="section-head"><span className="swatch" style={{ background: SECTION_COLORS[g.section] ?? "#8A94A0" }} />{sectionLabel(t, g.section)}</div>
              <div className="card grid gap-4">
                {rows.map((r, k) => (
                  <div key={k} className={r.length > 1 ? "grid gap-4 sm:grid-cols-2" : "grid"}>{r.map(renderSlot)}</div>
                ))}
                {g.section === "Living" ? (adding ? (
                  <form className="grid gap-2 rounded-xl border border-line p-3" onSubmit={(e) => { e.preventDefault(); addPart(); }}>
                    <div className="text-sm font-semibold">{t("sched.extra_title")}</div>
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px]">
                      <input className="input" placeholder={t("sched.extra_title_ph")} value={adding.title} autoFocus
                        onChange={(e) => setAdding({ ...adding, title: e.target.value })} aria-label={t("sched.extra_name")} />
                      <input className="input" type="number" min={0} max={180} inputMode="numeric" placeholder={t("sched.extra_minutes")}
                        value={adding.minutes} onChange={(e) => setAdding({ ...adding, minutes: e.target.value })} aria-label={t("sched.extra_minutes")} />
                    </div>
                    <div className="caption mt-0">{t("sched.extra_hint")}</div>
                    <div className="btns">
                      <button type="submit" className="btn primary" disabled={busy || !adding.title.trim()}><Icon name="add" /> {t("sched.extra_add")}</button>
                      <button type="button" className="btn ghost" onClick={() => setAdding(null)}>{t("common.cancel")}</button>
                    </div>
                  </form>
                ) : (
                  <button type="button" className="btn w-fit" onClick={() => setAdding({ title: "", minutes: "" })} disabled={busy}>
                    <Icon name="add" /> {t("sched.add_part")}
                  </button>
                )) : null}
              </div>
            </section>
          );
        })}

        {/* problems show under their parts; only the few that belong to no part are listed here */}
        {issues.some((x) => !x.slots.length) ? (
          <div className="grid gap-2">
            {issues.filter((x) => !x.slots.length).map((x, k) => <Note key={k} tone={x.level === "error" ? "error" : "warn"}>{x.text}</Note>)}
          </div>
        ) : null}

        <div className="card savebar">
          <div className="min-w-48 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-x-2 text-sm font-semibold">
              <span>{needed - filled ? t("sched.progress", { filled, needed, open: needed - filled }) : t("sched.all_filled", { count: needed })}</span>
              {errors.length ? <span className="pill bad">{t("sched.to_fix", { count: errors.length })}</span> : null}
              {warnings.length ? <span className="pill warn">{t("sched.warnings", { count: warnings.length })}</span> : null}
            </div>
            <Bar pct={needed ? (100 * filled) / needed : 100} label={t("common.filled")} />
          </div>
          <div className="btns max-sm:w-full max-sm:flex-nowrap">
            {needed - filled ? (
              <button type="button" className="btn" onClick={suggest} disabled={busy} title={t("sched.suggest_hint")}>
                <Icon name="sparkle" /><span className="max-sm:sr-only">{t("sched.suggest")}</span>
              </button>
            ) : null}
            <button type="button" className="btn primary max-sm:flex-1" onClick={save} disabled={busy || errors.length > 0}><Icon name="save" /> {t("sched.save")}</button>
            {data.snapshot ? <button type="button" className="btn" onClick={() => setConfirm("undo")} disabled={busy}><Icon name="undo" /><span className="max-sm:sr-only">{t("common.undo")}</span></button> : null}
            {data.saved ? <button type="button" className="btn danger" onClick={() => setConfirm("delete")} disabled={busy}><Icon name="trash" /><span className="max-sm:sr-only">{t("common.delete")}</span></button> : null}
          </div>
        </div>
      </div>
      <Confirm open={confirm !== null} busy={busy} onCancel={() => setConfirm(null)} onConfirm={doConfirm}
        button={confirm === "undo" ? t("common.undo") : t("common.delete")}
        message={confirm === "undo"
          ? t("sched.undo_confirm", { what: data.snapshot?.note ?? "", meeting: t("mt.midweek_lower"), date: fmtDate(date, W) })
          : t("sched.delete_confirm", { meeting: t("mt.midweek_lower"), date: fmtDate(date, W) })} />
    </>
  );
}
