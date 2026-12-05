import { useEffect, useRef, useState } from "react";
import { cn } from "@pairspace/ui";

export type KineticTestimonial = {
  name: string;
  handle: string;
  review: string;
  avatar?: string | null;
  initials?: string;
  hue?: string;
};

const CARD_FOOTPRINT = 210;

function splitColumns(items: KineticTestimonial[], columns: number): KineticTestimonial[][] {
  return Array.from({ length: columns }, (_, column) =>
    items.filter((_, index) => index % columns === column)
  );
}

/**
 * Vertical kinetic testimonial marquee.
 *
 * Matches the 21st.dev layout: 5 columns on desktop, 3 on tablet and 2 on
 * mobile. Each column loops a duplicated stack upward (odd columns downward)
 * and pauses on hover. Cards repeat only as far as needed to fill the viewport,
 * and the duplicate stack is aria-hidden so each testimonial is read once.
 */
export function KineticTestimonials({
  testimonials,
  speed = 1,
  className,
}: {
  testimonials: KineticTestimonial[];
  speed?: number;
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
      const columns = width >= 1000 ? 5 : width >= 680 ? 3 : 2;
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
  }, [testimonials.length]);

  const groups = splitColumns(testimonials, layout.columns);
  const safeSpeed = Math.max(0.2, speed);

  const repeatsFor = (group: KineticTestimonial[]) =>
    Math.max(
      1,
      Math.ceil(layout.height / CARD_FOOTPRINT / Math.max(1, group.length))
    );

  return (
    <div
      ref={container}
      className={cn("kinetic-testimonials", className)}
      aria-label="Project testimonials"
    >
      {groups.map((group, column) => (
        <div
          key={column}
          className={cn("kt-col", column % 2 === 1 && "kt-col--down")}
        >
          <div
            className="kt-track"
            style={{ animationDuration: `${(28 + column * 3) / safeSpeed}s` }}
          >
            {[false, true].map((duplicate) => (
              <div
                key={duplicate ? "loop" : "start"}
                className="kt-group"
                aria-hidden={duplicate || undefined}
              >
                {Array.from({ length: repeatsFor(group) }).map((_, repeat) =>
                  group.map((item) => (
                    <article
                      key={`${repeat}-${item.name}-${item.handle}`}
                      className="kt-card"
                    >
                      <p className="kt-card__review">{item.review}</p>
                      <div className="kt-card__person">
                        {item.avatar ? (
                          <img
                            className="kt-card__avatar kt-card__avatar--image"
                            src={item.avatar}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span
                            className="kt-card__avatar"
                            style={{ background: item.hue ?? "var(--surface-strong)" }}
                            aria-hidden="true"
                          >
                            {item.initials ?? item.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="kt-card__meta">
                          <span className="kt-card__name">{item.name}</span>
                          <span className="kt-card__handle">{item.handle}</span>
                        </span>
                      </div>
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

export default KineticTestimonials;
