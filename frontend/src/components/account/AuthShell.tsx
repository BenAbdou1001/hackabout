import { Footer } from "../Footer";
import { Header } from "../Header";
import { Column } from "../ui";

/** Pages with a short form: the form on the left, a piece of the map on the right. */
export function AuthShell({
  title,
  code,
  children,
}: {
  title: string;
  /** Country lifted on the map. */
  code: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <Header onSea />
      <main id="content" className="relative bg-sea">
        <div
          aria-hidden
          className="absolute inset-y-0 right-0 hidden w-1/2 bg-cover bg-center lg:block lg:mask-[linear-gradient(to_right,transparent,black_35%)]"
          style={{ backgroundImage: `url(/map/window/${code}?size=large)` }}
        />
        <Column className="relative py-12 md:py-20">
          <div className="max-w-[440px]">
            <h1 className="mb-8 font-display text-[40px] leading-[1.02] font-bold tracking-[-0.02em] md:text-[56px]">
              {title}
            </h1>
            {children}
          </div>
        </Column>
      </main>
      <Footer />
    </>
  );
}
