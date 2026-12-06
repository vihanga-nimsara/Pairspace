# ReUI component review

PairSpace uses ReUI's component **APIs and behaviour**, ported into the local
design system (`packages/ui` + `design/tokens.css`). It is not a shadcn install,
so a component is adopted by matching ReUI's exported names, variants and
interaction contract, then styling with PairSpace tokens.

`AGENTS.md` carries the ReUI build rules; `.opencode/skills/reui` and
`.agents/skills/reui` carry the full skill. The MCP is configured under
`mcp.servers.reui` in `opencode.json`.

## Adopted

| ReUI item | PairSpace home | Notes |
| --- | --- | --- |
| `alert` | `packages/ui/src/components/Alert.tsx` | `default`, `destructive`, `info`, `success`, `warning`, `invert`; inline Gmail/GitHub/blog/settings states |
| `badge` | `packages/ui/src/components/Badge.tsx` | Added `info`, `success`, `info-light`, `success-light`, `warning-light`, `error-light` |
| `frame` | `packages/ui/src/components/Frame.tsx` | `Frame`, `FramePanel`, `FrameHeader`, `FrameTitle`, `FrameDescription`, `FrameFooter`; used for the Gmail refresh card in Settings |
| `icon-tile` | `packages/ui/src/components/IconTile.tsx` | `outline`, `elevated`, `soft`, `solid`, `frame`; Gmail and GitHub empty states |
| `input-otp` / OTP | `packages/ui/src/components/OTPInput.tsx` | Six-slot email code, paste, auto-advance, backspace, arrows |
| `time-picker` | `packages/ui/src/components/TimePicker.tsx` | `HH:mm` trigger, hour/minute columns, Now/Clear/OK; used in the meeting calendar |
| `color-picker` | `packages/ui/src/components/ColorPicker.tsx` | Trigger swatch, palette and hex field; New project avatar |
| `file-upload` | `packages/ui/src/components/FileDrop.tsx` | Drag/drop or browse strip in Files; owns its file input |
| `timeline` | `packages/ui/src/components/Timeline.tsx` | Recent activity rail in the contribution tracker |
| `alert-dialog` | `packages/ui/src/components/AlertDialog.tsx` | `ConfirmDialog`; blog delete/discard, sign-out |
| `sonner` | `apps/desktop/src/renderer/src/components/Toaster.tsx` | Invite/code copy, blog save/publish, GitHub import, profile save, Gmail secret |
| shadcn primitives | `packages/ui` | Button, Input, Select, Switch, Tooltip, Dialog, Badge, Skeleton, Meter/Progress already matched the ReUI tokens |
| `c-sidebar-1` | `apps/desktop/src/renderer/src/App.tsx` | Workspace switcher, grouped Workspace/Projects nav, project covers, row action menus, footer account menu |

## Already covered by the existing kit

These ReUI/shadcn primitives are present with the same role; they do not need a
second implementation: `button`, `input`, `textarea`, `select`, `switch`,
`tooltip`, `dialog`, `badge`, `skeleton`, `progress`, `avatar`, `dropdown-menu`.

## Next fits (recommended, not yet adopted)

| ReUI item | Where it would land | Why it fits |
| --- | --- | --- |
| `event-calendar` | Meetings month view | Full month/week/day navigation already exists; ReUI would add drag/drop and resources |
| `gantt` | Timeline panel | Milestone/task bars, zoom and progress; current `ProjectTimeline` is a custom Gantt-lite |
| `kanban` | Board | ReUI's drag/reorder board; the current board already persists columns and tasks |
| `data-grid` | Contribution report | Sortable, sticky, exportable rows instead of a printable table |
| `file-upload` | Files | Dropzone, progress and multiple file queue; current upload is a hidden file input |
| `color-picker` | New project avatar | Replaces the fixed swatch row with a full picker |
| `filters` | Board / Files | A real filter tree instead of one search box |
| `timeline` | Project activity | Read-only event rail for milestones and GitHub events |
| `stepper` | New project | Optional 3-step flow (details → deadline → review) |
| `code-block` | Blog studio | Shiki-highlighted code blocks in posts |

## Not a fit for this app

`cascader`, `emoji-picker`, `phone-input`, `rating`, `signature-pad`,
`scrollspy`, `tree`, `number-field`, `sortable`, `icon-stack`, `file-type` — no
matching surface or data in PairSpace today; adding them would be decoration.

## Motion and states

- ReUI components own their own motion; PairSpace never retimes them.
- The intro glass reveal is the one entrance animation on launch.
- Toasts slide from Sonner; OTP focus and frame hover use short colour/border
  transitions only.
- Every data region keeps empty, loading and error/retry states (GitHub, Gmail,
  blog, files, contributions, settings).
