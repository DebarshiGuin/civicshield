import Link from "next/link";
import { PublicCase } from "@/components/public/public-case";
import { BrandMark } from "@/components/shared/brand-mark";

export const metadata = { title: "Public hazard" };

export default async function Page({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  return <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
    <Link href="/" className="flex items-center gap-2 font-semibold"><BrandMark className="size-7"/> CivicShield · Public map</Link>
    <section className="rounded-lg border border-border bg-surface p-5">
      <PublicCase key={id} id={id} standalone/>
    </section>
    <p className="text-sm text-muted-foreground">Academic pilot · No municipal affiliation</p>
  </main>;
}
