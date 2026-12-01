import { useEffect, useState } from "react";
import {
  cn,
  Icon,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@pairspace/ui";

export type TitleBarActions = {
  onHome: () => void;
  onNewProject: () => void;
  onSearch: () => void;
  onNotifications: () => void;
  onSettings: () => void;
  onSignOut: () => void;
  unread: number;
};

export function TitleBar({
  platform,
  title,
  sidebar,
  actions,
  scale,
  onScale,
}: {
  platform: string;
  title: string;
  sidebar?: { collapsed: boolean; onToggle: () => void };
  actions?: TitleBarActions;
  scale: number;
  onScale: (delta: number) => void;
}) {
  const [maximized, setMaximized] = useState(false);
  const isMac = platform === "darwin";
  const percent = Math.round(scale * 100);

  useEffect(() => {
    const bridge = window.pairspace?.window;
    if (!bridge) return;
    let alive = true;
    void bridge
      .isMaximized()
      .then((value) => {
        if (alive) setMaximized(value);
      })
      .catch(() => undefined);
    const off = bridge.onMaximizedChange((value) => setMaximized(value));
    return () => {
      alive = false;
      off();
    };
  }, []);

  return (
    <header className={cn("titlebar", isMac && "titlebar--mac")}>
      <div className="titlebar__left">
        {sidebar && actions ? (
          <>
            <Menu>
              <MenuTrigger asChild>
                <button
                  type="button"
                  className="titlebar__icon"
                  aria-label="Application menu"
                  data-smoke="app-menu"
                >
                  <Icon name="menu" size={16} />
                </button>
              </MenuTrigger>
              <MenuContent align="start" sideOffset={6}>
                <MenuItem onSelect={actions.onHome}>
                  <Icon name="home" size={14} /> Home
                </MenuItem>
                <MenuItem onSelect={actions.onNewProject}>
                  <Icon name="plus" size={14} /> New project
                </MenuItem>
                <MenuItem onSelect={actions.onSearch}>
                  <Icon name="search" size={14} /> Search projects
                </MenuItem>
                <MenuItem onSelect={actions.onNotifications}>
                  <Icon name="bell" size={14} /> Notifications
                  {actions.unread ? <span className="menu__count">{actions.unread}</span> : null}
                </MenuItem>
                <MenuSeparator />
                <MenuItem onSelect={actions.onSettings}>
                  <Icon name="settings" size={14} /> Settings
                </MenuItem>
                <MenuItem onSelect={actions.onSignOut}>
                  <Icon name="leave" size={14} /> Sign out
                </MenuItem>
              </MenuContent>
            </Menu>

            <button
              type="button"
              className="titlebar__icon"
              aria-label={sidebar.collapsed ? "Expand sidebar" : "Collapse sidebar"}
              data-smoke="titlebar-toggle"
              onClick={sidebar.onToggle}
            >
              <Icon name="sidebar" size={16} />
            </button>
          </>
        ) : null}

        <span className="titlebar__brand">PairSpace</span>
        <span className="titlebar__sep">/</span>
        <span className="titlebar__title t-truncate">{title}</span>
      </div>

      <div className="titlebar__drag" aria-hidden="true" />

      <div className="titlebar__right">
        <div className="zoom" data-smoke="zoom-controls">
          <button
            type="button"
            className="zoom__button"
            aria-label="Zoom out"
            disabled={scale <= 0.75}
            onClick={() => onScale(-0.1)}
          >
            <Icon name="minus" size={11} />
          </button>
          <button
            type="button"
            className="zoom__value"
            title="Reset to 100%"
            onClick={() => onScale(0)}
          >
            {percent}%
          </button>
          <button
            type="button"
            className="zoom__button"
            aria-label="Zoom in"
            disabled={scale >= 1.5}
            onClick={() => onScale(0.1)}
          >
            <Icon name="plus" size={11} />
          </button>
        </div>

        {!isMac ? (
          <div className="window-controls">
            <button
              type="button"
              className="window-controls__button"
              aria-label="Minimize"
              onClick={() => window.pairspace?.window?.minimize()}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2 5h6" stroke="currentColor" strokeWidth="1" />
              </svg>
            </button>
            <button
              type="button"
              className="window-controls__button"
              aria-label={maximized ? "Restore" : "Maximize"}
              onClick={() => window.pairspace?.window?.toggleMaximize()}
            >
              {maximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <rect x="2.5" y="3.5" width="5" height="4.5" fill="none" stroke="currentColor" />
                  <path d="M3.5 2.5h4.5v4" fill="none" stroke="currentColor" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <rect x="2.5" y="2.5" width="5" height="5" fill="none" stroke="currentColor" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="window-controls__button window-controls__close"
              aria-label="Close"
              onClick={() => window.pairspace?.window?.close()}
            >
              <Icon name="x" size={12} />
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
