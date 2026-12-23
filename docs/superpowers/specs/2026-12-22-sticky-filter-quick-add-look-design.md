# Sticky filter bar in the quick-add look

Status: decided with the user on 2026-12-22, built the same day.

**Changed after seeing it (2026-12-22):** phones went back to the previous white full-width strip, because the floating bar did not feel clean there. Everything below about the phone bar no longer applies; the new look is for 768px and wider.

## What the user asked for
The sticky filter on Bekleidung should look more like the quick-add size bar on the product cards.

## Decisions (from the user's answers)
- Phones: a **floating slim bar** just above the bottom edge with a small gap on each side, no longer a full-width bar attached to the edge.
- Damen / Herren: the **red and blue lines stay** (`GENDER_ACCENT`), inside the slim bar.
- **All listing pages** that use the bar: `/bekleidung`, `CatalogueContent`, `FeedPageContent`. It is one shared component, so there is one design.

## Look (source: the open panel in `CardQuickAdd.tsx`)
- Height 32px. Background `rgba(245,245,240,0.8)`, `backdrop-blur-xl`, shadow `0 2px 10px rgba(10,10,10,0.14)`. Square corners.
- Two hairlines in `bg-enunas-purple/30`, full width, 3px from the top and bottom edge.
- No outer border and no dividers between entries; spacing separates them.
- Entries: League Spartan, black, purple on hover with a `white/50` background, 200ms `ease-out-quart`.
- Labels stay uppercase at their current size (10px desktop; 9px gender labels on phones become 10px if they fit at 360px).
- Active filter count: the small purple circle stays, next to "Filter" and inside the 32px height.
- Damen / Herren line: 2px, directly above the lower hairline without touching it. Animate with `scaleX` on phones too (today phones animate `width`, which the project rules forbid).

## Layout
- Desktop: centred, `bottom: 28px`, entries unchanged: Damen, Herren, Catalogue, Filter, Sortieren.
- Phones: `left/right: 12px`, `bottom: calc(12px + env(safe-area-inset-bottom))`, entries unchanged: Damen, Herren, Filter, Sortieren.
- Phone tap areas are at least 44px high although the bar is 32px: they extend invisibly 6px above and below the bar.
- The bar must not clip (`overflow: visible`): the Catalogue and Sortieren menus open upwards out of it.

## Behaviour (unchanged)
- Appears once the filter row has scrolled away and hides when the footer comes into view. Slides with `transform` and `opacity` only.
- On phones the hidden bar must be fully off screen, including its bottom gap, and keeps `visibility: hidden` after the slide-out.
- Add: no slide under `prefers-reduced-motion`, and a visible purple focus outline on each entry.

## Code
- Change `app/(root)/bekleidung/components/BlurFilterBar.tsx`; the two dropdowns only get an optional `triggerClassName`.
- Remove `useBottomBarGlass` from this component: it fills the strip under a bar attached to the bottom edge, which a floating bar does not have. The hook stays; the cart, sidebar and product page use it.
- `SortDropdown` and `CatalogueDropdown` are also used in the filter row at the top and in the account's orders. Do not change their look there. If their triggers need the taller tap area or hover background, add it from the bar or behind an optional prop.

## Checks
- Test first, for behaviour only: tapping Damen, Filter and a sort in the bar still calls its handler, on phone and desktop. No tests for styling.
- `pnpm run build`.
- In the browser at 360, 390, 768 and 1440px: bar over light and dark photos, text readable; both menus open fully on screen; active filter count; Damen and Herren selected; bar gone at the footer.

## Out of scope
The filter row at the top of the page, the filter sidebar, the menus' own design, and the product page's sticky add-to-cart bar.
