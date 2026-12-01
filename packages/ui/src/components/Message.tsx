import type { ReactNode } from "react";
import { cn } from "../utils";

export type MessageProps = {
  author?: string;
  time?: string;
  avatar?: ReactNode;
  ai?: boolean;
  system?: boolean;
  children: ReactNode;
};

export function Message({ author, time, avatar, ai = false, system = false, children }: MessageProps) {
  if (system) {
    return (
      <div className="msg msg--system">
        <div className="msg__text">{children}</div>
      </div>
    );
  }

  return (
    <div className={cn("msg", ai && "msg--ai")}>
      {avatar ? <div className="msg__avatar">{avatar}</div> : null}
      <div className="msg__body">
        <div className="msg__meta">
          <span className="msg__author">{author ?? "Unknown"}</span>
          {time ? <span className="msg__time">{time}</span> : null}
        </div>
        <div className="msg__text">{children}</div>
      </div>
    </div>
  );
}
