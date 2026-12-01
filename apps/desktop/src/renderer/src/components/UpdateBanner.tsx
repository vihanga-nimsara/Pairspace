import { useMemo, useState } from "react";
import { Button, Icon } from "@pairspace/ui";
import { useUpdates } from "../lib/use-updates";

/**
 * In-app alert for a published update. Shows the version, lets the user read
 * the GitHub release notes, and restarts once the download is ready.
 */
export function UpdateBanner() {
  const updates = useUpdates();
  const [dismissed, setDismissed] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const visible = useMemo(
    () =>
      updates.status === "available" ||
      updates.status === "downloading" ||
      updates.status === "downloaded",
    [updates.status],
  );

  if (dismissed || !visible) return null;

  const downloaded = updates.status === "downloaded";
  const version = updates.version ?? "";

  return (
    <div className="update-toast" data-smoke="update-toast" role="status" aria-live="polite">
      <span className="update-toast__icon">
        <Icon name="refresh" size={14} />
      </span>
      <div className="update-toast__body">
        <div className="update-toast__title">
          {downloaded ? `PairSpace ${version} is ready` : `Update ${version} is downloading`}
        </div>
        <div className="update-toast__text">
          {downloaded
            ? "Restart to finish installing. Your work is saved."
            : "You can keep working — the update installs in the background."}
        </div>
        {updates.notes ? (
          <>
            <button
              type="button"
              className="update-toast__toggle"
              onClick={() => setShowNotes((value) => !value)}
            >
              {showNotes ? "Hide what’s new" : "What’s new"}
            </button>
            {showNotes ? <pre className="update-toast__notes">{updates.notes}</pre> : null}
          </>
        ) : null}
      </div>
      <div className="update-toast__actions">
        {downloaded ? (
          <Button size="sm" onClick={() => void updates.install()}>
            Restart
          </Button>
        ) : null}
        <button
          type="button"
          className="update-toast__dismiss"
          aria-label="Dismiss update alert"
          onClick={() => setDismissed(true)}
        >
          <Icon name="x" size={12} />
        </button>
      </div>
    </div>
  );
}
