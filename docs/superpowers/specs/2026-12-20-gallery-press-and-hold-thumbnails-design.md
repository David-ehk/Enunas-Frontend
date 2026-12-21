# Press and hold the gallery squares to pick a photo (phones)

## Intent

On the product page, the small squares under the photo only show a position. On a phone,
holding them should show which picture each square stands for, so the customer can choose
one before the large photo changes.

## Behaviour (decided)

1. Below 768px, holding the squares turns them into a horizontal row of thumbnails, styled
   like the strip in the large-screen zoom view (`ZoomViewer` in `ImageGallery.tsx`).
2. While holding, sliding the finger moves the outline to the thumbnail under it.
3. The large photo does not change while holding.
4. On release, the row turns back into squares and the gallery shows the outlined picture.
5. A short tap works as today. From 768px up, nothing changes.

## Approaches

| Approach | Trade-off |
|---|---|
| **Thumbnail row replaces the squares (picked)** | Matches the large-screen strip and covers little of the photo. Thumbnails are small. |
| One large preview above the squares | Easier to see one picture, but not the others. |
| Row plus large preview | Most detail, covers most of the photo. |

## Builder's calls (proposed, change any)

- Hold starts after about 250ms; anything shorter is a tap.
- The squares are 6–10px, so the whole row, at least 44px tall, takes the touch. A tap picks
  the nearest square.
- Only the finger's horizontal position counts, so drifting up or down keeps the selection.
  Past either end, the first or last picture stays selected.
- If the system cancels the touch, the row closes and the photo stays as it was.
- While holding: no page scroll, no gallery swipe, no long-press menu.
- The jump on release is immediate, without scrolling through the pictures in between.
- Thumbnails are 44×60px and shrink when there are too many to fit the screen width.
- The video's thumbnail is its poster with a play mark (a plain tile with the mark if there
  is no poster). Picking it shows the video without starting it.
- The row fades in with `ease-out-expo` using only `opacity` and `transform`, sits above the
  down chevron, and does not animate under `prefers-reduced-motion`.

## Scope

- Change: `app/(root)/bekleidung/[brand]/[slug]/components/ImageGallery.tsx` and its test.
- Not changed: zoom viewer, desktop squares, colour selector.

## Part 2: colours shown as product photos

Reference (decided):
<https://www.manieredevoir.com/products/leon-boxy-cropped-t-shirt-white>

- Each colour box becomes a small photo of the product in that colour
  (`colourwayCoverImage`).
- Hover only outlines the photo. It changes neither the large photo nor the colour name.
  Only a click or tap switches colour. No preview and no press-and-hold.
- This replaces the colour-preview idea: each colour is visible without any chance of
  looking selected.

Builder's calls (proposed, change any):

- As on the reference, all colours sit in one sideways-scrolling row, about four visible on
  a phone, with arrows when there are more. This removes the "+N" button and its side panel.
- A colour without its own photo keeps its plain colour box.
- The chosen photo has a dark border. The name and product number row stays.

Files: `ColorSelector.tsx` and its caller `ProductDetails.tsx`, which passes the photo for
each colour.

Check when built: hover leaves the name and large photo unchanged; click or tap switches
both; a colour without a photo shows its box; arrows appear only when the row overflows.

## Check when built

- Test first: finger position to picture index (including both ends), tap versus hold,
  release, and cancel.
- `pnpm run build`.
- In Chrome at 390px on a product with several pictures, for example
  `/bekleidung/claude-testmarke-0109/e2e-0930-colour-hoodie?color=BLACK`, using touch events.
  A check on a real phone is still worthwhile for the long-press behaviour.
