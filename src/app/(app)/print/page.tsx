import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SendPrint, type SP } from "./view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("print"))("title") };
}

export default function PrintPage({ searchParams }: { searchParams: Promise<SP> }) {
  return <SendPrint searchParams={searchParams} mode="print" />;
}
