# @pairspace/ui

Primitives and app shell for the desktop client. No build step: the app consumes
TypeScript source directly, so changes are immediate in `electron-vite dev`.

## Contract

- **Styling is class-based.** Components only emit class names from
  `design/tokens.css`. The host app is responsible for importing
  `design/tailwind-theme.css` and `design/tokens.css` once, globally.
- **No layout opinions leak.** Primitives take `className` / `style` and pass
  them through.
- **No data fetching, no router, no Supabase.** This package is presentational.
- **Radix only for overlays** (menu, dialog, tooltip). Everything else is a
  plain semantic element.
- **Accessibility is a requirement, not a TODO.** Icon buttons require `label`,
  dialog titles are mandatory, meters expose `role="progressbar"`, and focus
  rings come from the token layer.

## Inventory

| Group | Exports |
|---|---|
| Shell | `AppShell`, `Sidebar`, `Main`, `TopBar`, `ScrollArea` |
| Actions | `Button`, `IconButton` |
| Content | `Card`, `CardArt`, `CardTitle`, `CardMeta`, `Cover`, `Message`, `CodeBlock`, `InlineCode` |
| Navigation | `Row`, `RowButton`, `RowTitle`, `RowSub`, `LibraryItem`, `Chip` |
| Status | `Badge`, `Avatar`, `Presence`, `Meter`, `Skeleton` |
| Forms | `Input`, `SearchField`, `InputBar` |
| Controls | `Switch` |
| Overlays | `Menu*`, `Dialog*` (sized, optional report print mode), `Tooltip`, `TooltipProvider` |
| Icons | `Icon`, `IconName` |

## Conventions

- `size` is `sm | md | lg` where a size exists; `md` is the default and is
  omitted from the class name.
- Variants map one-to-one to a `.btn--*` class, never to inline colour values.
- Anything that opens on click must be keyboard reachable; `RowButton` and
  `LibraryItem` render real `<button>` elements for this reason.

## Adding a primitive

1. Add the class recipe to `design/tokens.css` (or reuse one).
2. Add the component here with the same class.
3. Export it from `src/index.ts`.
4. Use it in the app; never restyle it from the app side.
