import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@pairspace/ui";
import logoSquare from "../assets/logo.png";
import { GlassIconReveal } from "./GlassReveal";

const REVEAL_MS = 3400;
const FALLBACK_MS = 8000;

/**
 * The launch scene: the square mark held in a glass tile, bent into colour at
 * the rim, then released. The timer starts when the reveal is ready, so slow
 * GPUs still see the whole sequence. No wordmark or copy is shown.
 */
export function AppIntro({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearTimer();
    setLeaving(true);
    window.setTimeout(onDone, 460);
  }, [clearTimer, onDone]);

  const start = useCallback(
    (delay: number) => {
      clearTimer();
      timerRef.current = window.setTimeout(finish, delay);
    },
    [clearTimer, finish],
  );

  useEffect(() => {
    start(FALLBACK_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimer();
      window.removeEventListener("keydown", onKey);
    };
  }, [clearTimer, finish, start]);

  return (
    <div className="intro" data-leaving={leaving ? "true" : undefined} data-smoke="intro">
      <GlassIconReveal
        logo={logoSquare}
        label="PairSpace"
        look="dark"
        background="#050507"
        plateColor="#050507"
        originalColors
        iconPlate={false}
        keepPlate={false}
        loop={false}
        tileSize={360}
        logoScale={0.62}
        finalScale={0.86}
        speed={1}
        hold={0.6}
        tuning={{ present: 1.4, glide: 1.6, dispersion: 0.9 }}
        className="intro__stage"
        style={{ position: "absolute", inset: 0 }}
        onReady={() => start(REVEAL_MS)}
      />
      <button type="button" className="intro__skip" data-smoke="intro-skip" onClick={finish}>
        <Icon name="x" size={12} />
        Skip
      </button>
    </div>
  );
}

export default AppIntro;
