import { useEffect, useRef, useState } from "react";
import { cn } from "@pairspace/ui";

export type KineticCard = {
  label: string;
  title: string;
  detail: string;
};

const CARD_FOOTPRINT = 132;

function splitColumns(items: KineticCard[], columns: number): KineticCard[][] {
  return Array.from({ length: columns }, (_, column) =>
    items.filter((_, index) => index % columns === column)
  );
}

/**
 * A kinetic vertical marquee for the Home overview.
 *
 * Cards are distributed across responsive columns. Each column repeats its
 * stack until it is taller than the viewport, then duplicates that stack for a
 * seamless loop (odd columns travel downward). Hover pauses the motion; the
 * duplicate stack is aria-hidden so screen readers only hear each card once.
 */
export function KineticMarquee({
  items,
  className,
}: {
  items: KineticCard[];
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ columns: 3, height: 640 });

  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      const byWidth = width >= 1180 ? 5 : width >= 900 ? 4 : width >= 620 ? 3 : 2;
      const byCount = Math.max(2, Math.floor(items.length / 6));
      const columns = Math.min(byWidth, byCount, 5);
      setLayout((current) =>
        current.columns === columns && current.height === height
          ? current
          : { columns, height }
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [items.length]);

  const groups = splitColumns(items, layout.columns);

  const repeatsFor = (group: KineticCard[]) =>
    Math.max(1, Math.ceil(layout.height / CARD_FOOTPRINT / Math.max(1, group.length)));

  return (
    <div ref={container} className={cn("kinetic", className)} aria-label="Project highlights">
      {groups.map((group, column) => (
        <div
          key={column}
          className={cn("kinetic__col", column % 2 === 1 && "kinetic__col--down")}
        >
          <div
            className="kinetic__track"
            style={{ animationDuration: `${26 + column * 3}s` }}
          >
            {[false, true].map((duplicate) => (
              <div
                key={duplicate ? "loop" : "start"}
                className="kinetic__group"
                aria-hidden={duplicate || undefined}
              >
                {Array.from({ length: repeatsFor(group) }).map((_, repeat) =>
                  group.map((card) => (
                    <article
                      key={`${repeat}-${card.label}-${card.title}`}
                      className="kinetic-card"
                    >
                      <span className="kinetic-card__label">{card.label}</span>
                      <span className="kinetic-card__title">{card.title}</span>
                      <span className="kinetic-card__detail">{card.detail}</span>
                    </article>
                  ))
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default KineticMarquee;
