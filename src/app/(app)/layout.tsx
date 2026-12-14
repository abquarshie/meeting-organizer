import { getTranslations } from "next-intl/server";
import { signOutAction } from "@/actions/session";
import { ClientWords } from "@/components/ClientWords";
import { Icon } from "@/components/icons";
import { AppLanguagePick, LanguagePick } from "@/components/LanguagePick";
import { SideNav, TabBar, Toolbar, type NavItem } from "@/components/Nav";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { WhatsNew } from "@/components/WhatsNew";
import { requireSignIn } from "@/lib/auth";
import { LANGUAGES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { getAppLocale } from "@/lib/locale";

export const dynamic = "force-dynamic"; // always the latest schedules

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireSignIn();
  // the frame must render even when the database is down, so the page's own error screen shows inside it
  const [settings, locale, t] = await Promise.all([
    prisma.settings.findMany({ where: { key: { in: ["slip_language", "owner_name"] } } })
      .catch((e) => { console.error(e); return []; }),
    getAppLocale(), getTranslations(),
  ]);
  const get = (k: string) => settings.find((s) => s.key === k)?.value ?? "";
  const language = (LANGUAGES as readonly string[]).includes(get("slip_language")) ? get("slip_language") : LANGUAGES[0];
  const owner = get("owner_name");
  const initials = owner.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "✓";
  const items: NavItem[] = [
    { label: t("nav.schedule_group"), icon: "calendar", pages: [
      { href: "/month", label: t("nav.month_short") }, { href: "/schedule", label: t("nav.schedule") },
      { href: "/workbook", label: t("nav.workbook") }] },
    { label: t("nav.participants_short"), icon: "people", pages: [
      { href: "/participants", label: t("nav.participants_short") }, { href: "/reports", label: t("nav.reports") }] },
    { label: t("nav.print"), icon: "print", pages: [{ href: "/print", label: t("nav.print") }] },
    { label: t("nav.send"), icon: "send", pages: [{ href: "/send", label: t("nav.send") }] },
    { label: t("nav.admin"), icon: "settings", pages: [{ href: "/admin", label: t("nav.admin") }] },
  ];
  return (
    <div className="frame">
      <aside className="sidebar">
        <a className="sidebar-home" href="/">
          <img src="/icon.svg" alt="" className="size-8 rounded-[8px] shadow-soft" />
          <span className="leading-tight">{t("app.name")}<span className="block text-xs font-normal text-muted">{t("nav.home")}</span></span>
        </a>
        <SideNav items={items} label={t("nav.main")} />
        <div className="mt-auto grid gap-3 pt-4">
          <AppLanguagePick value={locale} />
          <LanguagePick value={language} />
          <div className="flex items-center gap-2.5 px-1">
            <span className="avatar">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{owner || t("app.name")}</span>
              <span className="block text-xs text-muted">{t("nav.signed_in")}</span>
            </span>
            <form action={signOutAction}>
              <button className="btn ghost small text-muted!" type="submit" title={t("nav.sign_out")} aria-label={t("nav.sign_out")}><Icon name="logout" /></button>
            </form>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <Toolbar items={items} home={t("nav.home")}>
          <ThemeSwitch />
          <span className="avatar size-7! text-[11px] md:hidden">{initials}</span>
          <form action={signOutAction} className="md:hidden">
            <button className="btn ghost small text-muted!" type="submit" aria-label={t("nav.sign_out")}><Icon name="logout" /></button>
          </form>
        </Toolbar>
        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 md:px-8 md:pt-7 md:pb-16">{children}</main>
      </div>
      <TabBar items={items} label={t("nav.main")} />
      <WhatsNew />
      <ClientWords />
    </div>
  );
}
