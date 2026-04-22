import type { ReactNode } from "react";

type LegalDocumentProps = {
  title: string;
  lastUpdated: string;
  intro?: ReactNode;
  children: ReactNode;
};

export function LegalDocument({
  title,
  lastUpdated,
  intro,
  children,
}: LegalDocumentProps) {
  return (
    <article
      className="mx-auto w-full max-w-[780px] rounded-2xl border border-outline-variant/10 bg-surface-container-low/60 px-6 py-10 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.5)] md:px-12 md:py-16"
      style={{ userSelect: "text" }}
    >
      <header className="mb-10 border-b border-outline-variant/15 pb-6 md:mb-12 md:pb-8">
        <p className="font-label text-[11px] font-semibold tracking-[0.2em] text-primary/60 uppercase">
          LingoFlow AI
        </p>
        <h1 className="font-headline mt-3 text-2xl font-bold tracking-tight text-primary md:text-3xl">
          {title}
        </h1>
        <p className="font-body mt-3 text-xs text-on-surface-variant/70 md:text-sm">
          Son Güncelleme: {lastUpdated}
        </p>
      </header>

      {intro ? (
        <div className="font-body mb-10 space-y-4 text-[15px] leading-7 text-on-surface-variant md:mb-12">
          {intro}
        </div>
      ) : null}

      <div className="font-body space-y-10 text-[15px] leading-7 text-on-surface-variant md:space-y-12">
        {children}
      </div>
    </article>
  );
}

type SectionProps = {
  id?: string;
  number?: string | number;
  title: string;
  children: ReactNode;
};

export function Section({ id, number, title, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <h2 className="font-headline flex items-baseline gap-2 text-lg font-bold tracking-tight text-primary md:text-xl">
        {number !== undefined ? (
          <span className="text-primary/40">{number}.</span>
        ) : null}
        <span>{title}</span>
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

type SubSectionProps = {
  title: string;
  children: ReactNode;
};

export function SubSection({ title, children }: SubSectionProps) {
  return (
    <div className="space-y-2">
      <h3 className="font-headline text-[15px] font-semibold tracking-tight text-primary/90 md:text-base">
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <p className="leading-7">{children}</p>;
}

type ListProps = {
  items: ReactNode[];
  ordered?: boolean;
};

export function List({ items, ordered = false }: ListProps) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag
      className={
        ordered
          ? "ml-5 list-outside list-decimal space-y-2 marker:text-primary/50"
          : "ml-5 list-outside list-disc space-y-2 marker:text-primary/40"
      }
    >
      {items.map((item, i) => (
        <li key={i} className="pl-1 leading-7">
          {item}
        </li>
      ))}
    </Tag>
  );
}

type DefinitionProps = {
  term: string;
  children: ReactNode;
};

export function Definition({ term, children }: DefinitionProps) {
  return (
    <p className="leading-7">
      <span className="font-semibold text-primary/90">{term}:</span>{" "}
      <span>{children}</span>
    </p>
  );
}

export function Callout({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-outline-variant/15 bg-surface-container/60 px-5 py-4 text-[14px] leading-7 text-on-surface-variant/90">
      {children}
    </div>
  );
}
