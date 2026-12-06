import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@pairspace/ui";
import logoSquare from "../assets/logo.png";
import santaHat from "../assets/santa-hat.svg";
import { SantaHatLogo } from "./SantaHatLogo";

/**
 * The launch scene: the square mark with a Santa hat dropping onto it.
 * No wordmark or copy is shown; the logo is the whole screen.
 */
export function AppIntro({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(false);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setLeaving(true);
    window.setTimeout(onDone, 460);
  }, [onDone]);

  useEffect(() => {
    const timer = window.setTimeout(finish, 3800);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [finish]);

  return (
    <div className="intro" data-leaving={leaving ? "true" : undefined} data-smoke="intro">
      <div className="intro__stage">
        <SantaHatLogo
          src={logoSquare}
          hat={santaHat}
          alt="PairSpace"
          logoSize={0.42}
          logoX={0.5}
          logoBase={0.72}
          hatWidth={0.46}
          hatAnchor={[0.5, 0.985]}
          hatRotate={4}
          snow={1.15}
          wind={10}
          speed={1}
          delay={0.15}
          ground
          glint
          actionLabel="Toss the Santa hat"
        />
      </div>
      <button type="button" className="intro__skip" data-smoke="intro-skip" onClick={finish}>
        <Icon name="x" size={12} />
        Skip
      </button>
    </div>
  );
}

export default AppIntro;
