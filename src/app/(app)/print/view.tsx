import { getTranslations } from "next-intl/server";
import { Note, PageHead } from "@/components/ui";
import { MIDWEEK } from "@/lib/constants";
import { eventWeeks, getEvents, getRows, getSettings, key, meetingRows, savedMeetings, setting, slipLanguage, templateNames } from "@/lib/data";
import { calPath } from "@/lib/calLink";
import { reminderWords } from "@/lib/docWords";
import { reminderText, remindersFrom } from "@/lib/reminders";
import { dateWords } from "@/lib/dateWords";
import { addDays, fmtDate, longDate, monthLabel, relativeWeek, today, weekLabel, weekStart } from "@/lib/dates";
import { Printing, type ReminderCard as Card } from "./Printing";

export type SP = { meeting?: string; month?: string };

/** The Print page and the Send page: both start from a meeting or a month, then print it or send it out. */
export async function SendPrint({ searchParams, mode }: { searchParams: Promise<SP>; mode: "print" | "send" }) {
  const [sp, allRows, settings, templates, events, t] = await Promise.all([
    searchParams, getRows(), getSettings(), templateNames(), getEvents(), getTranslations(),
  ]);
  const title = mode === "print" ? t("print.title") : t("send.title");
  const W = dateWords(t);
  const rows = allRows.filter((r) => r.meeting_type === MIDWEEK);
  const meetings = savedMeetings(rows);
  if (!meetings.length) {
    return <><PageHead title={title} /><Note>{t("print.none_yet")}</Note></>;
  }
  const language = slipLanguage(settings);
  const months = [...new Set(meetings.map((m) => m.date.slice(0, 7)))].sort().reverse();
  const scope = sp.month ? "month" : "meeting";
  const now = today();
  const firstAhead = [...meetings].filter((m) => m.date >= now).sort((a, b) => a.date.localeCompare(b.date))[0] ?? meetings[0];
  const meeting = meetings.find((m) => key(m.date, m.type) === sp.meeting) ?? firstAhead;
  const month = scope === "month" && months.includes(sp.month!) ? sp.month! : meeting.date.slice(0, 7);
  const chosen = (scope === "month" ? meetings.filter((m) => m.date.startsWith(month)) : [meeting])
    .sort((a, b) => a.date.localeCompare(b.date));

  const chosenRows = chosen.flatMap((m) => meetingRows(rows, m.date, m.type));
  const slipCount = chosenRows.filter((r) => r.student_part === 1 && r.person).length;
  const slipAux = chosenRows.filter((r) => r.student_part === 1 && r.person && r.hall !== "main_hall").length;

  // weeks for the weekly card: every week with a meeting, and assembly/convention weeks
  const weeks = [...new Set([...meetings.map((m) => weekStart(m.date)), ...eventWeeks(events).keys()])].sort();
  const thisWeek = weekStart(now);
  const near = [W.thisWeek, W.lastWeek, W.nextWeek];
  const weekOptions = weeks.map((w) => {
    const rel = relativeWeek(w, thisWeek, W);
    return { value: w, label: weekLabel(w, W) + (near.includes(rel) ? ` · ${rel}` : "") };
  });
  const allMonths = months.map((m) => ({ value: m, label: monthLabel(m, W) }));
  // reminders for everyone with a part in the chosen meeting's week or month. The messages go to the participants,
  // so they are in the slip language; the cards here are in the app language
  const words = await reminderWords(language);
  const congregation = setting(settings, "congregation");
  const from = scope === "month" ? `${month}-01` : weekStart(meeting.date);
  const to = scope === "month" ? `${month}-31` : addDays(weekStart(meeting.date), 6);
  const cards: Card[] = remindersFrom(rows.filter((r) => r.meeting_date >= from && r.meeting_date <= to), words).map((r) => {
    const text = reminderText(r, congregation, words);
    return {
      id: r.id, name: r.name, text, cal: calPath(r.id),
      wa: `https://wa.me/?text=${encodeURIComponent(text)}`,
      lines: r.duties.map((d) => d.assisting
        ? t("rem.line_assisting", { date: longDate(d.date, W), name: d.with ?? "", part: d.part })
        : t("rem.line", { date: longDate(d.date, W), part: d.part })),
    };
  });
  const remindFor = scope === "month" ? monthLabel(month, W) : weekLabel(weekStart(meeting.date), W);

  return (
    <>
      <PageHead title={title} sub={mode === "print" ? t("print.sub") : t("send.sub")} />
      <Printing
        scope={scope} language={language}
        meetings={meetings.map((m) => ({ value: key(m.date, m.type), label: fmtDate(m.date, W) }))}
        meeting={key(meeting.date, meeting.type)} months={allMonths} month={month}
        chosen={chosen.map((m) => key(m.date, m.type))} chosenText={chosen.map((m) => fmtDate(m.date, W)).join(", ")}
        slipCount={slipCount} slipAux={slipAux} hasS89={templates.has(`s89_${language}`)} hasS140={templates.has(`s140_${language}`)}
        midweekMonths={months}
        weeks={weekOptions} defaultWeek={scope === "meeting" ? weekStart(meeting.date) : weeks.find((w) => w >= thisWeek) ?? weeks[weeks.length - 1]}
        mode={mode} cards={cards} remindFor={remindFor} midweekTime={setting(settings, "midweek_time")} />
    </>
  );
}
