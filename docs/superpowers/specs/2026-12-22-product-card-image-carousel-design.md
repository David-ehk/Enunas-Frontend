# Product card image carousel

Status: decided with the user on 2026-12-22, built the same day.

## What the user asked for
Like louisvuitton.com on large screens: hovering a product card shows `<` and `>` to step to the next photo.
On phones and tablets: swipe sideways on the card photo, and a small purple line at the bottom of the photo shows which photo is current.

## Decisions (from the user's answers)
- Photos: **all** photos of the product, same order as the product page.
- Colour cards: a card shows one colour, because a product in several colours is listed once per colour. Its photos are that colour's own photos plus the shared (untagged) ones, cover first. This is `colourwayGallery` in `lib/colourwayImage.ts`. Other colour cards of the same product do not leak into it.
- Medium (tablet) behaves like phone: swipe plus purple line. No arrows, no peek of the next photo.
- Large = `lg` (1024px) and a device that can hover: arrows on hover, no purple line.

## Data
- `ProductCardShape` / `PopularProductCard` get `images?: string[]`. `imgURL` stays the cover and is always `images[0]`.
- Built in `lib/api/productAdapter.ts` by one pure function, `cardImages(cover, gallery)`: cover first, no duplicates.
- Cards built from a single URL (mock data, recommendation rows, wishlist) keep one photo and show no controls.

## Behaviour
- One horizontal scroll-snap track, so a swipe is native scrolling and vertical page scroll is untouched. Tapping a photo still opens the product.
- Arrows scroll the track one photo; both always show and go round (`<` on the first photo opens the last, `>` on the last opens the first); clicking one never opens the product.
- Purple line: a hairline with a purple segment that moves with `transform` only (150ms-300ms, ease-out-quart). Reduced motion: no smooth scrolling.
- Cards with one photo render exactly as before.
- Loading: only the cover loads with the page. Once a card is hovered (large screens) or scrolls into view (screens without hover), the next photo loads; each further photo loads when the shopper reaches the one before it. Photos already loaded stay loaded.

## Out of scope
Recommendation rows and wishlist cards that only know one image URL; the product-page gallery.
