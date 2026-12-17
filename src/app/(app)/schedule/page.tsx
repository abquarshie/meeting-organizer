import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHead } from "@/components/ui";
import { addDays, isISODate, today, weekStart } from "@/lib/dates";
import { getSettings, meetingDayOffset } from "@/lib/data";
import { Editor } from "./Editor";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("sched"))("title") };
}

export default async function SchedulePage({ searchParams }: {
  searchParams: Promise<{ date?: string }>;
}) {
  const [sp, settings, t] = await Promise.all([searchParams, getSettings(), getTranslations("sched")]);
  // with no date given, this week's meeting (or next week's, once this week's has passed)
  let date = isISODate(sp.date) ? sp.date : addDays(weekStart(today()), meetingDayOffset(settings));
  if (!isISODate(sp.date) && date < today()) date = addDays(date, 7);
  return (
    <>
      <PageHead title={t("title")} sub={t("sub")} />
      <Editor key={date} date={date} dayOffset={meetingDayOffset(settings)} />
    </>
  );
}
