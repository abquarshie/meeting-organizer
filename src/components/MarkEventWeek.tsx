"use client";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CO_VISIT, EVENT_KINDS } from "@/lib/constants";
import { today } from "@/lib/dates";
import { eventLabel } from "@/lib/labels";
import { py, pyGet } from "./py";
import { useAct } from "./useAct";

type Preview = { label: string; saved: { date: string; type: string; text: string }[] };
/** The week label in each language: { assembly: { en, ada }, convention: { en, ada } }, from the page. */
export type EventWords = Record<string, { en: string; ada: string }>;

/** Mark a week as a circuit assembly or convention week (any day in the week will do), or the Memorial's date.
 * Meetings that would go are listed, and cleared only once that is ticked (each can be brought back with Undo). */
export function MarkEventWeek({ defaultDay, words, locale }: { defaultDay?: string; words: EventWords; locale: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [busy, act] = useAct();
  const [day, setDay] = useState(defaultDay ?? today());
  const [kind, setKind] = useState<string>("assembly");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sure, setSure] = useState(false);
  const [co, setCo] = useState({ name: "", first: "" });

  useEffect(() => {
    let live = true;
    setSure(false);
    void pyGet<Preview>("week_preview", { day }).then((r) => { if (live && r.ok) setPreview(r); });
    return () => { live = false; };
  }, [day]);

  const memorial = kind === "memorial";
  const visit = kind === CO_VISIT;
  const weekendMemorial = memorial && [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
  // a weekday Memorial takes that week's midweek meeting; a weekend one changes nothing here
  // the circuit overseer's visit clears nothing: the meeting goes on
  const saved = weekendMemorial || visit ? [] : preview?.saved ?? [];
  const words_ = { week: preview?.label ?? "", label: "", label_other: "", language: t(locale === "ada" ? "lang.english" : "lang.dangme") };
  const here = visit ? "" : locale === "ada" ? words[kind].ada : words[kind].en;
  const other = visit ? "" : locale === "ada" ? words[kind].en : words[kind].ada;
  return (
    <div className="grid gap-3">
      <div className="row2">
        <label className="field"><span>{t(memorial ? "event.memorial_day" : "event.any_day")}</span>
          <input className="input" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </label>
        <div className="field"><span>{t("event.kind")}</span>
          <div className="seg w-fit" role="group">
            {EVENT_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{eventLabel(t, k)}</button>)}
            <button type="button" aria-pressed={visit} onClick={() => setKind(CO_VISIT)}>{t("event.co_button")}</button>
          </div>
        </div>
      </div>
      {visit ? (
        <>
          <div className="text-sm">{t("event.co_help")}</div>
          <div className="row2">
            <label className="field"><span>{t("event.co_name")}</span>
              <input className="input" placeholder={t("event.co_name_hint")} value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} /></label>
            <label className="field"><span>{t("event.co_talk")}</span>
              <input className="input" value={co.first} onChange={(e) => setCo({ ...co, first: e.target.value })} /></label>
          </div>
          {preview?.saved.length ? <div className="caption mt-0">{t("event.co_saved", { meetings: preview.saved.map((m) => m.text).join(", ") })}</div> : null}
        </>
      ) : null}
      {preview && !visit ? <div className="text-sm">{weekendMemorial ? t("event.memorial_weekend")
        : t(memorial ? "event.memorial_weekday" : "event.preview", { ...words_, label: here, label_other: other })}</div> : null}
      {saved.length ? (
        <>
          <div className="note warn">{t(memorial ? "event.already_saved_memorial" : "event.already_saved",
            { meetings: saved.map((m) => m.text).join(", ") })}</div>
          <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
            {t("event.clear_them")}</label>
        </>
      ) : null}
      <button type="button" className="btn primary w-fit" disabled={busy || (saved.length > 0 && !sure) || (visit && !co.name.trim())}
        onClick={() => act(() => py("mark_event", { day, kind, co }), () => { router.refresh(); if (visit) setCo({ name: "", first: "" }); })}>
        {memorial ? t("event.mark_memorial") : visit ? t("event.mark_co") : t("event.mark", { kind: eventLabel(t, kind) })}
      </button>
    </div>
  );
}
