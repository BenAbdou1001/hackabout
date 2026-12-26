import { connection } from "next/server";
import { getCountries } from "@/lib/api";
import { Globe } from "../Globe";
import { Logo } from "../Logo";

const SPOTS = [
  { code: "DE", side: "left", on: "all" },
  { code: "ES", side: "right", on: "all" },
  { code: "DZ", side: "right", on: "all" },
] as const;

/** Pages with a short form: the form on the left, the globe on the right. */
export async function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  await connection();
  // The form works without the numbers of the globe.
  const countries = await getCountries().catch(() => []);
  return (
    <main id="content" className="flex min-h-svh bg-white">
      <div className="flex min-w-0 flex-1 flex-col px-5 py-7 md:px-12">
        <Logo className="self-start" />
        <div className="mx-auto my-auto w-full max-w-[400px] py-12">
          <h1 className="mb-5 font-display text-[42px] leading-[44px] tracking-[-0.03em] md:text-page">
            {title}
          </h1>
          {children}
        </div>
        <p className="font-medium text-soft">Powered by The Base</p>
      </div>
      <div className="relative hidden w-1/2 overflow-hidden bg-pale lg:block">
        <Globe
          countries={countries}
          spots={[...SPOTS]}
          className="absolute shadow-[0_-10px_70px_rgb(36_87_245/0.16)] top-[130px] left-[60px] w-[1360px]"
        />
      </div>
    </main>
  );
}
