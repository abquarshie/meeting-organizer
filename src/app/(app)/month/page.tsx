import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/icons";
import { Note, PageHead, Pill } from "@/components/ui";
import { MAIN_HALL, MIDWEEK } from "@/lib/constants";
import {
  eventFor, fillCounts, getEvents, getMeetingList, getMetas, getRows, getSettings, getWorkbook, key, meetingRows,
  savedMeetings, setting, workbookStatus,
} from "@/lib/data";
import { dateWords } from "@/lib/dateWords";
import { addDays, fmtDate, lastDayOfMonth, monthLabel, today, weekLabel, weekStart } from "@/lib/dates";
import { eventWeekLabel, hallLabel } from "@/lib/labels";
import { CreateWeeks } from "./CreateWeeks";
import { MonthPick } from "./MonthPick";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("month"))("title") };
}

type Who = { part: string; name: string | null; assistant: string | null; needsAssistant: boolean };
type Line = { date: string; open: number | null; aux: boolean; heading: string; href?: string; parts: Who[] };

export default async function MonthPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const [{ m }, saved, metas, settings, workbook, events, t] = await Promise.all([
    searchParams, getMeetingList(), getMetas(), getSettings(), getWorkbook(), getEvents(), getTranslations(),
  ]);
  const W = dateWords(t);
  const thisMonth = today().slice(0, 7);
  const months = new Set([thisMonth, ...saved.map((x) => x.date.slice(0, 7)),
    ...workbook.weeks.filter((w) => w.start).map((w) => w.start!.slice(0, 7))]);
  const list = [...months].sort().reverse();
  const month = m && months.has(m) ? m : thisMonth;
  // the month plus a week either side, for workbook weeks that start in the month before
  const rows = await getRows({ from: addDays(`${month}-01`, -7), to: addDays(lastDayOfMonth(month), 7) });

  const lines: Line[] = [];
  for (const mt of savedMeetings(rows).filter((x) => x.date.startsWith(month))) {
    const r = meetingRows(rows, mt.date, mt.type);
    const meta = metas.get(key(mt.date, mt.type));
    const c = fillCounts(r);
    lines.push({
      date: mt.date, open: c.needed - c.filled,
      aux: r.some((x) => x.hall !== MAIN_HALL), heading: meta?.heading ?? "",
      href: `/schedule?${new URLSearchParams({ date: mt.date, type: mt.type })}`,
      parts: [...r].sort((a, b) => a.sort_order - b.sort_order).map((x) => ({
        part: (x.part_name || x.role || "").replace(/\s*\(\d+\s*min\.?\)/i, "") + (x.hall === MAIN_HALL ? "" : ` · ${hallLabel(t, x.hall)}`),
        name: x.person, assistant: x.assistant, needsAssistant: x.needs_assistant === 1,
      })),
    });
  }
  const toCreate: { date: string; label: string }[] = [];
  for (const w of workbookStatus(workbook.weeks, rows, settings, events)) {
    if (!w.meeting.startsWith(month) || w.status === "saved") continue;
    if (w.status === "no meeting") {
      lines.push({ date: w.meeting, open: null, aux: false, heading: `${w.label} · ${eventWeekLabel(t, eventFor(events, w.meeting))}`, parts: [] });
      continue;
    }
    toCreate.push({ date: w.meeting, label: w.label });
    lines.push({ date: w.meeting, open: null, aux: false, heading: t("month.not_created", { date: w.label }),
      href: `/schedule?${new URLSearchParams({ date: w.meeting, type: MIDWEEK })}`, parts: [] });
  }
  // assemblies and conventions that line up with no workbook week
  const shown = new Set(lines.map((l) => l.date));
  for (const e of events) {
    if (e.start > lastDayOfMonth(month) || e.end < `${month}-01` || shown.has(e.start)) continue;
    const label = eventWeekLabel(t, e.kind);
    lines.push({ date: e.start, open: null, aux: false,
      heading: e.start === e.end ? label : t("month.until", { label, date: fmtDate(e.end, W) }), parts: [] });
  }
  lines.sort((a, b) => a.date.localeCompare(b.date));
  const totalOpen = lines.reduce((n, l) => n + (l.open ?? 0), 0);
  const weeks = new Map<string, Line[]>();
  for (const l of lines) {
    const w = weekStart(l.date);
    weeks.set(w, [...(weeks.get(w) ?? []), l]);
  }

  return (
    <>
      <PageHead title={t("month.title")} sub={t("month.sub")}>
        <div className="btns">
          <MonthPick months={list.map((x) => ({ value: x, label: monthLabel(x, W) }))} value={month} label={t("month.pick")} />
          <Link className="btn" href={`/print?month=${month}`}><Icon name="print" /> {t("month.print")}</Link>
        </div>
      </PageHead>
      <div className="stack">
        <div className="flex flex-wrap gap-2">
          <Pill>{t("month.pill_meetings", { count: lines.filter((l) => l.open !== null).length })}</Pill>
          <Pill tone={totalOpen ? "warn" : "ok"}>{totalOpen ? t("month.pill_open", { count: totalOpen }) : t("month.pill_all_filled")}</Pill>
          {toCreate.length ? <Pill tone="warn">{t("month.pill_not_created", { count: toCreate.length })}</Pill> : null}
        </div>
        {lines.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {[...weeks].map(([w, ls]) => (
              <section key={w} className="card week-card" aria-label={weekLabel(w, W)}>
                <h2 className="section-title mb-0">{weekLabel(w, W)}</h2>
                {ls.map((l, i) => (
                  <div key={i} className="week-meeting">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{l.href ? <Link href={l.href}>{fmtDate(l.date, W)}</Link> : fmtDate(l.date, W)}</span>
                      {l.open === null ? null : <Pill tone={l.open ? "warn" : "ok"}>{l.open ? t("home.open_count", { count: l.open }) : t("common.filled")}</Pill>}
                      {l.aux ? <Pill>{t("month.aux_col")}</Pill> : null}
                    </div>
                    {l.heading ? <div className="text-sm text-muted">{l.heading}</div> : null}
                    {l.parts.length ? (
                      <ul className="who-list">
                        {l.parts.map((x, k) => (
                          <li key={k}>
                            <span className="part">{x.part}</span>
                            <span className="who">
                              {x.name ?? <span className="font-normal text-warn">{t("month.open")}</span>}
                              {x.needsAssistant ? <span className="font-normal text-muted"> + {x.assistant ?? <span className="text-warn">{t("month.assistant_needed")}</span>}</span> : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </section>
            ))}
          </div>
        ) : <Note>{t("month.nothing")}</Note>}

        {toCreate.length ? (
          <div className="card grid gap-3">
            <h2 className="section-title mb-0">{t("month.weeks_without")}</h2>
            <CreateWeeks weeks={toCreate} auxDefault={setting(settings, "use_aux", "1") === "1"} />
            <div className="caption mt-0">{t.rich("month.is_event_hint", { link: (c) => <Link href="/admin">{c}</Link> })}</div>
          </div>
        ) : null}

      </div>
    </>
  );
}
