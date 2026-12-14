import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/icons";
import { BACKUP_REMINDER_DAYS, LANGUAGES, MIDWEEK } from "@/lib/constants";
import {
  fillCounts, getEvents, getMetas, getPeople, getRows, getSettings, getWorkbook, key,
  meetingRows, savedMeetings, setting, templateNames, workbookStatus,
} from "@/lib/data";
import { dateWords } from "@/lib/dateWords";
import { addDays, dayAndMonth, daysAway, daysBetween, longDate, today } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { remindersFrom } from "@/lib/reminders";

const editHref = (date: string, type: string) =>
  `/schedule?${new URLSearchParams({ date, type }).toString()}`;
const createHref = (date: string) => `/schedule?${new URLSearchParams({ date, type: MIDWEEK }).toString()}`;

export default async function Home() {
  const t = await getTranslations();
  const W = dateWords(t);
  const now = today();
  // only this week onwards: everything below is about what is coming up
  const [people, rows, metas, settings, workbook, events, templates, anySaved] = await Promise.all([
    getPeople(), getRows({ from: addDays(now, -7) }), getMetas(), getSettings(), getWorkbook(), getEvents(),
    templateNames(), prisma.schedules.findFirst({ select: { id: true } }),
  ]);

  // what a new installation still needs before it can print
  const gaps: [string, string][] = [];
  if (!people.length) gaps.push([t("home.setup_people"), "/participants"]);
  if (!setting(settings, "congregation")) gaps.push([t("home.setup_congregation"), "/admin?tab=settings"]);
  if (!workbook.weeks.length) gaps.push([t("home.setup_workbook"), "/workbook"]);
  if (!LANGUAGES.some((l) => templates.has(`s89_${l}`))) gaps.push([t("home.setup_s89"), "/admin?tab=data"]);
  if (!LANGUAGES.some((l) => templates.has(`s140_${l}`))) gaps.push([t("home.setup_s140"), "/admin?tab=data"]);

  const upcoming = savedMeetings(rows).filter((m) => m.date >= now).sort((a, b) => a.date.localeCompare(b.date));
  const toCreate = workbookStatus(workbook.weeks, rows, settings, events)
    .filter((w) => w.status === "to create" && w.meeting >= now).sort((a, b) => a.meeting.localeCompare(b.meeting));
  const gap = toCreate[0];

  const lastExport = setting(settings, "last_export");
  const backupDays = lastExport ? daysBetween(lastExport, now) : null;

  const next = upcoming[0];
  // everything that wants a hand, newest worry first: a week not created, the backup, reminders, setup gaps
  const attention: { text: string; href: string; tone: "warn" | "bad" | "accent"; icon: "warning" | "calendar" | "shield" | "add" | "clock" }[] = [];
  if (next && gap) attention.push({ text: t("home.todo_week", { date: longDate(gap.meeting, W), week: gap.label }), href: createHref(gap.meeting), tone: "warn", icon: "calendar" });
  if (anySaved && (backupDays === null || backupDays >= BACKUP_REMINDER_DAYS)) {
    attention.push({ text: backupDays === null ? t("home.todo_no_backup") : t("home.todo_old_backup", { days: backupDays }), href: "/admin?tab=data", tone: "bad", icon: "shield" });
  }
  // the people with a part in the next seven days, for the WhatsApp reminders
  const remindRows = rows.filter((r) => r.meeting_date >= now && r.meeting_date <= addDays(now, 6));
  const toRemind = remindersFrom(remindRows, { themed: {}, aPart: "" }).length;
  if (toRemind) attention.push({ text: t("home.todo_remind", { count: toRemind, people: t(toRemind === 1 ? "home.person" : "home.people") }), href: "/send", tone: "accent", icon: "clock" });
  // the setup still to do, as one row rather than one per step
  if (gaps.length) {
    attention.push({ text: t("home.setup_left", { count: gaps.length, steps: gaps.map(([w]) => w).join(", ") }), href: gaps[0][1], tone: "accent", icon: "add" });
  }
  const iconTone = { warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", accent: "bg-brand-soft text-brand-ink" };

  return (
    <>
      <h1 className="sr-only">{t("nav.home")}</h1>
      <div className="stack">
        {!people.length ? (
          <div className="hero">
            <div className="text-sm text-white/70">{t("home.getting_started")}</div>
            <h2 className="mt-1 mb-2 text-2xl font-semibold tracking-tight">{t("home.no_people_title")}</h2>
            <p className="mt-0 mb-5 max-w-lg text-sm text-white/75">{t("home.no_people_body")}</p>
            <Link className="btn primary" href="/participants"><Icon name="add" /> {t("home.add_people")}</Link>
          </div>
        ) : next ? (() => {
          const mrows = meetingRows(rows, next.date, next.type);
          const meta = metas.get(key(next.date, next.type));
          const { filled, needed } = fillCounts(mrows);
          const open = needed - filled;
          const detail = meta?.heading;
          return (
            <div className="hero">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm text-white/75">{t("home.next_meeting")} · {daysAway(next.date, W)}</div>
                  <h2 className="mt-1 mb-0 text-2xl font-semibold tracking-tight">{longDate(next.date, W)}</h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-white/75">
                    <span className={`pill ${open ? "bg-white/15! text-white!" : "bg-emerald-400/20! text-emerald-100!"}`}>
                      <Icon name={open ? "clock" : "check"} />{open ? t(open === 1 ? "home.slots_open_one" : "home.slots_open_many", { count: open }) : t("home.all_filled")}
                    </span>
                    {detail ? <span className="truncate">{detail}</span> : null}
                  </div>
                </div>
                <div className="btns">
                  <Link className="btn primary" href={editHref(next.date, next.type)}><Icon name="edit" /> {open ? t("home.fill_open") : t("home.edit_schedule")}</Link>
                  <Link className="btn" href={`/print?meeting=${encodeURIComponent(key(next.date, next.type))}`}><Icon name="print" /> {t("home.print_slips")}</Link>
                </div>
              </div>
            </div>
          );
        })() : (
          <div className="hero">
            <div className="text-sm text-white/70">{gap ? t("home.next_workbook_week") : t("home.no_meetings")}</div>
            <h2 className="mt-1 mb-1 text-2xl font-semibold tracking-tight md:text-3xl">{gap ? longDate(gap.meeting, W) : t("home.first_schedule")}</h2>
            <p className="mt-0 mb-5 text-sm text-white/75">{gap ? t("home.week_no_schedule", { week: gap.label }) : t("home.upload_first")}</p>
            <div className="btns">
              <Link className="btn primary" href={gap ? createHref(gap.meeting) : "/schedule"}><Icon name="add" /> {gap ? t("home.create_week") : t("home.create_schedule")}</Link>
              {gap ? null : <Link className="btn" href="/workbook"><Icon name="upload" /> {t("home.upload_workbook")}</Link>}
            </div>
          </div>
        )}

        {attention.length || upcoming.length > 1 ? (
          <div className="card">
            <div className="card-head">
              <h2>{t("home.up_next")}</h2>
              <Link className="text-[13px] font-medium no-underline" href="/month">{t("home.whole_month")}</Link>
            </div>
            <div className="rows">
              {attention.map((a) => (
                <Link key={a.text} href={a.href} className="row-link">
                  <span className={`row-icon ${iconTone[a.tone]}`}><Icon name={a.icon} /></span>
                  <span className="min-w-0 text-sm">{a.text}</span>
                  <span className="chev"><Icon name="chevron" /></span>
                </Link>
              ))}
              {upcoming.slice(1, 5).map((m) => {
                const meta = metas.get(key(m.date, m.type));
                const c = fillCounts(meetingRows(rows, m.date, m.type));
                const open = c.needed - c.filled;
                const [day, mon] = dayAndMonth(m.date, W);
                return (
                  <Link key={key(m.date, m.type)} href={editHref(m.date, m.type)} className="row-link">
                    <span className="datebox"><span>{mon}</span><b>{day}</b></span>
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-sm font-semibold" title={meta?.heading || undefined}>{meta?.heading || longDate(m.date, W)}</span>
                    </span>
                    <span className={`pill flex-none ${open ? "warn" : "ok"}`}>{open ? t("home.open_count", { count: open }) : t("common.filled")}</span>
                    <span className="chev"><Icon name="chevron" /></span>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
