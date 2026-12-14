import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SendPrint, type SP } from "../print/view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("send"))("title") };
}

export default function SendPage({ searchParams }: { searchParams: Promise<SP> }) {
  return <SendPrint searchParams={searchParams} mode="send" />;
}
