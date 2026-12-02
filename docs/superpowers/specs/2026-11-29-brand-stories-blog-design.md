# Brand Stories & Guides (Blog): Combined Design

Status: draft for approval · backend design 2026-11-29, frontend handoff merged 2026-12-02

Part A is the backend design (Spring repo). Part B is the frontend design handoff. Part C maps
both onto this Next.js repo and records where the handoff differs from what the frontend
already does.

---

## Intent

Get Enunas cited by AI search (ChatGPT, Perplexity, Google AI Overviews) and ranked in Google
when people ask about streetwear. That needs crawlable, answer-shaped, well-linked content on
our own domain. Two kinds of articles, one model:

- **Brand stories**: depth on one brand (origin, philosophy, how they make things).
- **Guides**: general streetwear questions ("best independent streetwear brands from Germany",
  "how should an oversized hoodie fit"), mentioning several brands or none.

Only admins write. Brands and customers never author content.

## Goals

- Admin can create, edit, publish and unpublish articles. Articles have a Markdown body, a cover
  image, inline images and an FAQ section.
- An article links to 0..n brands and 0..n products. Brand pages can list "their" articles.
- Public API serves everything the frontend needs for server-rendered pages with `Article`,
  `FAQPage` and `BreadcrumbList` JSON-LD: summary, dates, author, FAQ pairs, linked brands with
  their external links (website, Instagram, TikTok).
- A sitemap feed of every published article with its last-modified time.
- Article images live in their own S3 bucket.

Design goals for the frontend:

1. **Readable first.** Long-form editorial reading, not a shop grid. The text column is the star.
2. **Answer-shaped.** The summary and FAQ are visible, scannable blocks, because AI engines quote them.
3. **Quietly commercial.** Stories link to brands and products without turning into ads.

## Non-goals (v1)

- Block/visual editor, product cards embedded mid-text (Markdown links cover it).
- Categories/tags, comments, likes, share buttons, newsletter sign-up, search, related-article
  algorithms, table of contents (can come later from the `h2`s).
- Brand-authored articles or a brand approval workflow.
- Scheduled publishing, revision history, multiple languages.
- Rendering HTML or JSON-LD in the backend. The backend serves data; the frontend renders.

## Anti-goals

- Public URLs that break. A published article's URL must never change (lost ranking, dead
  links in AI answers).
- Raw HTML from the body reaching the page (XSS). Admin-only authoring doesn't make this OK.
- Leaking drafts, inactive brands or non-public products through the public API.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | One `Article` entity in our DB, Markdown body, FAQ child table, link tables to brands/products | Admin writes Markdown (no WYSIWYG). Smallest build; reuses slug, admin-controller, S3 presign and Flyway patterns. |
| B | JSON content blocks (text/image/quote/product/FAQ) | Richer layouts, ~2× work on both sides. A can grow into it later. |
| C | Headless CMS (Sanity/Strapi/Contentful) | Best editor, but another service and login, content outside our DB, awkward brand/product linking. Against MVP focus. |

---

# Part A: Backend (Spring repo)

## Public route (decided: flat)

**`/blog/{slug}`**, not `/blog/{brand}/{article-title}`.

A guide has no brand or several, so there's no single brand segment for the path. A
brand-nested URL would also change whenever the brand link or brand slug changes. Brand context
still reaches crawlers through the breadcrumb (`Blog › Brand › Article`), the JSON-LD
`about`/`mentions`, and links both ways.

Slug: generated from the title with `SlugUtil`, editable while DRAFT, **locked once first
published** (stays locked through unpublish/republish). Unique across all articles.

## Data model (migration V45)

```
articles
  id                 BIGSERIAL PK
  slug               VARCHAR(160) NOT NULL UNIQUE
  title              VARCHAR(200) NOT NULL
  summary            VARCHAR(500) NOT NULL   -- 1–2 sentence direct answer; meta-description fallback
  body_markdown      TEXT NOT NULL
  cover_storage_key  VARCHAR(512)            -- articles/{id}/cover/...
  cover_alt          VARCHAR(300)
  meta_title         VARCHAR(70)             -- optional; fallback title
  meta_description   VARCHAR(160)            -- optional; fallback summary
  author_name        VARCHAR(120) NOT NULL DEFAULT 'Enunas Redaktion'
  status             VARCHAR(20)  NOT NULL   -- DRAFT | PUBLISHED
  first_published_at TIMESTAMP               -- set once, never cleared; also the slug lock
  published_at       TIMESTAMP               -- current publish time, shown as datePublished
  updated_at         TIMESTAMP NOT NULL      -- dateModified; bumped on every content edit
  created_at         TIMESTAMP NOT NULL

article_faqs                                 -- PK(article_id, position)
  article_id  BIGINT NOT NULL REFERENCES articles(id) ON DELETE CASCADE
  position    INT NOT NULL
  question    VARCHAR(300) NOT NULL
  answer      TEXT NOT NULL                  -- plain text, short

article_brands    (article_id, position, brand_partner_id)  PK(article_id, position), UNIQUE(article_id, brand_partner_id)
article_products  (article_id, position, product_id)        PK(article_id, position), UNIQUE(article_id, product_id)
  -- both FK ON DELETE CASCADE, plus an index on the non-leading FK column
```

Timestamps are UTC.

## Images: new bucket

- New `MediaPurpose.Scope.ARTICLE("articles/")`, bucket from `S3_BUCKET_ARTICLES`
  (`enunas.media.buckets.article`). Fail-fast at startup like the other two buckets. Public-read
  bucket policy plus the same 24h pending-tag lifecycle rule. Document in
  `docs/aws-media-setup.md`; add the env var to `backend/CLAUDE.md`, `deploy.yml`, `.env` template.
- Purposes: `ARTICLE_COVER` (`articles/%d/cover/`, 10 MB) and `ARTICLE_IMAGE`
  (`articles/%d/images/`, 10 MB), jpeg/png/webp. `MediaPurposeTest` covers the scope-root invariant.
- Uploads need the article id, so the admin creates the draft before uploading.
- **Inline images must be confirmed.** Flow: presign → browser PUT → confirm endpoint
  (`verifyUploaded`, clears the pending tag) → returns the public URL, inserted as `![alt](url)`.
  The cover is confirmed by saving `coverStorageKey` on the article (same as brand hero).
- Deleting an article deletes its cover. Inline images are left in place (orphan cost accepted).

## API

### Public (GET, `permitAll`, add `/articles/**` to `MicroCacheFilter.PATHS`)

- `GET /articles?brandSlug=&page=&size=`: published articles, newest `published_at` first, as
  cards: slug, title, summary, coverUrl, coverAlt, publishedAt, updatedAt, brands (name, slug).
- `GET /articles/{slug}`: card fields + bodyMarkdown, metaTitle, metaDescription, authorName,
  faqs[{question, answer}], brands[{name, slug, logoUrl, websiteUrl, instagramHandle,
  tiktokHandle}], productIds (ordered, storefront-visible only). 404 if not published.
- `GET /articles/sitemap`: `[{slug, updatedAt}]` for all published articles.

Visibility on public reads: linked brands only if `ACTIVE`; an article whose brands are all
inactive is still served, with no brands. Linked products only if publicly visible by the same
rule the product endpoints use.

### Admin (`/admin/articles`, ROLE_ADMIN)

- `GET /admin/articles`: all incl. drafts (id, slug, title, status, updatedAt).
- `GET /admin/articles/{id}`: everything, incl. brandIds and productIds.
- `POST /admin/articles`: creates a DRAFT from `{title, …}`; slug auto-generated unless given.
- `PUT /admin/articles/{id}`: replaces the whole article incl. faqs, brandIds, productIds
  (ordered). 409 on slug change after first publish or slug taken. 400 on unknown brand/product
  ids. Bumps `updated_at`.
- `POST /admin/articles/{id}/publish`: requires non-blank title, summary, body. Sets
  `published_at`, and `first_published_at` if null.
- `POST /admin/articles/{id}/unpublish`: back to DRAFT; public endpoint then 404s.
- `DELETE /admin/articles/{id}`
- `POST /admin/articles/{id}/media/upload-url` `{purpose: COVER|IMAGE, contentType, contentLength}`
- `POST /admin/articles/{id}/media/confirm` `{key}` → `{key, url}` (IMAGE only)

### Implementation-prompt deltas (backend is deployed; these win over the above)

- Timestamps are zone-less UTC strings: append `Z` for `<time>`, JSON-LD and sitemap.
- `GET /articles` is a Spring `Page`, default size 12, capped at 50. Unknown/inactive `brandSlug`
  → empty page.
- Admin `GET /admin/articles` returns full objects. Fields: `id, slug, title, summary,
  bodyMarkdown, coverStorageKey, coverUrl, coverAlt, metaTitle, metaDescription, authorName,
  status, firstPublishedAt, publishedAt, updatedAt, createdAt, faqs, brandIds, productIds`.
  `POST` returns 201 with the article. `DELETE` → 204.
- **PUT is a full replace.** Omitting `coverStorageKey` removes the cover and deletes the image.
  The editor always sends it; "Titelbild entfernen" is the only way to clear it.
- Slug: blank/omitted = keep current. Custom slug lowercase letters, digits and hyphens, no
  leading/trailing hyphen, ≤160, `sitemap` reserved. Locked once `firstPublishedAt` is set.
- Errors: 400 validation / unknown brand or product / `null` list entry / publish without title +
  summary + body (message lists what's missing); 409 slug taken or locked; 404 unknown.
- Upload presign body is `{kind: "COVER"|"IMAGE", contentType, contentLength}` → `{key, uploadUrl,
  expiresAt, requiredHeaders}`. Send every required header or S3 answers 403.
- `robots.txt` allows `/blog` and the AI crawlers GPTBot, PerplexityBot, ClaudeBot, Google-Extended.
- Public pages revalidate (ISR) every few minutes.
- Acceptance: view-source of a published article has full text, FAQ and JSON-LD; draft/unpublished
  slug is a real 404; sitemap lists every published article; Lighthouse SEO ≥ 95 on `/blog/{slug}`.

### Left to the backend builder

Package layout (`article/` like `storefront/`), DTO names, pagination defaults, the "publicly
visible product" predicate (reuse the repository's), Markdown length limits, integration tests for
visibility rules, slug lock, publish validation and the confirm flow (mocked S3).

---

# Part B: Frontend design

Use the existing Enunas tokens, fonts, buttons and product card. No new visual language. UI copy
is German.

## 1. Blog index `/blog`

```
┌──────────────────────────────────────────────┐
│ Blog                                          │  h1
│ Geschichten hinter den Marken und Guides      │  intro, 1 line
│ zu Streetwear.                                │
├──────────────────────────────────────────────┤
│ ┌────────────────────────────┐                │
│ │ [cover 16:9, large]        │  Neueste       │  first article = featured
│ │ Brand · Brand              │                │
│ │ Title (h2)                 │                │
│ │ Summary (2–3 lines)        │                │
│ └────────────────────────────┘                │
│ ┌────────┐ ┌────────┐ ┌────────┐              │  rest: grid
│ │ cover  │ │ cover  │ │ cover  │              │  3 cols desktop
│ │ Title  │ │ Title  │ │ Title  │              │  2 tablet, 1 phone
│ │ summary│ │ summary│ │ summary│              │
│ │ Datum  │ │ Datum  │ │ Datum  │              │
│ └────────┘ └────────┘ └────────┘              │
│            « 1 2 3 »                          │  numbered pagination, real links
└──────────────────────────────────────────────┘
```

- **Card:** 16:9 cover (`object-cover`, lazy except the first row), brand names as small text links
  above the title (max 2, then "+N"), title, summary clamped to 3 lines, published date. Whole card
  is one stretched link to `/blog/{slug}`; brand links sit above it.
- **Pagination:** real `<a href="/blog?page=2">` links, no infinite scroll.
- **No cover:** neutral tile with the brand logo or the wordmark on `enunas-off-white`. Never a gap.
- **Empty:** "Bald gibt es hier die ersten Geschichten." + link to the shop. Still 200.

## 2. Article page `/blog/{slug}`

```
 Home › Blog › [Brand] › Title                    breadcrumb (visible, matches JSON-LD)

 Title (h1)
 Summary (1–2 sentences, larger text)            lead paragraph, visibly set apart
 Von Enunas Redaktion · 12. Dezember 2026 · Aktualisiert 3. Januar 2027

 ┌──────────────────────────────────────────┐
 │ cover image (full column width, 16:9)    │
 └──────────────────────────────────────────┘

 Body (Markdown), single column, ~70 characters wide

 ── Häufige Fragen ─────────────────────────
 ▸ Question 1 / Answer 1                        every answer in the DOM

 ── Über die Marke(n) ──────────────────────
 [logo] Brand name           Website ↗  Instagram ↗  TikTok ↗

 ── Passend zur Geschichte ─────────────────
 [product card] ×4                              existing card, 4 → 2 → 1 cols

 Zurück zum Blog
```

- **Reading column:** max ~680px. Body 18px desktop / 17px phone, line height ~1.65. Generous
  space above `h2`.
- **Summary:** lead paragraph, bigger and calmer than body. No box, no icon.
- **Markdown:** `h2`/`h3` only (body `#` is demoted, never a second `h1`), lists, blockquote as
  pull quote (accent rule on the left, larger text), inline images full column width with a
  caption from alt text, links underlined in the link colour, basic code style. Tables scroll
  horizontally on phones. **Raw HTML disabled.**
- **External links:** small ↗ indicator, `rel="noopener"`, followed (no `nofollow`).
- **FAQ:** native `<details>`/`<summary>` so every answer is in the HTML.
- **Brand block:** logo (initials tile if missing), name linking to `/marken/{slug}`, social links
  as text links. Empty fields hidden; whole block hidden with no visible brand.
- **Products block:** hidden when empty. Existing product card unchanged.
- **Dates:** `12. Dezember 2026` inside `<time datetime="…Z">`. "Aktualisiert" only if `updatedAt`
  is more than a day after `publishedAt`.
- **Not found / draft:** real 404 with a link back to `/blog`.

## 3. Brand page Stories section

On `/marken/{brand}`, below the header and products: **"Geschichten von {Marke}"**, up to 3
compact article cards. Hidden when empty or on error. "Alle Geschichten" link only if a
`/blog?brand=` filter view exists (not in v1, so omitted).

## 4. Admin

**List:** table with Title, Status badge (Entwurf grey, Veröffentlicht `enunas-success`), Last
updated, sorted by last updated; row click opens the editor; "Neuer Artikel" button. Skeleton
rows while loading; "Noch keine Artikel" + button when empty; inline retry on error.

**Editor:** two columns on desktop, stacked on small screens.

```
┌───────────────────────────────┬──────────────────────┐
│ Titel                         │ Status: Entwurf      │
│ Slug (locked once published)  │ [Als Entwurf speichern]
│ Zusammenfassung  (142/500)    │ [Veröffentlichen]    │
│ Markdown | Vorschau (tabs)    │ [Zurückziehen]       │
│ ┌───────────────────────────┐ │ ──────────────────── │
│ │ textarea / live preview   │ │ Titelbild            │
│ └───────────────────────────┘ │  [upload] + Alt-Text │
│ [Bild einfügen]               │ SEO                  │
│ FAQ                           │  Meta-Titel (≤70)    │
│  Frage / Antwort  ↑ ↓ ✕       │  Meta-Beschr. (≤160) │
│  [+ Frage hinzufügen]         │ Autor                │
│                               │ Marken (Mehrfach)    │
│                               │ Produkte (Auswahl)   │
└───────────────────────────────┴──────────────────────┘
```

- **Preview** uses the exact public renderer and typography.
- **Slug:** editable until first publish, then read-only with "Die URL ist nach der
  Veröffentlichung fixiert."
- **Counters** on summary, meta title, meta description; turn `enunas-error` at the limit.
- **Publish** disabled until title, summary and body are filled; tooltip says what's missing.
  Server message shown if publishing still fails.
- **Image insert:** file picker → required alt text → upload progress → confirm → insert
  `![Alt](url)` at the cursor. Never insert unless confirm succeeded (an unconfirmed image is
  deleted after 24h). Inline error on failure.
- **Unsaved changes:** warn before leaving. 409 (slug) and 400 (unknown brand/product) shown next
  to the field.
- **Delete:** confirmation dialog naming the article.

## States

| Screen | Loading | Empty | Error |
|---|---|---|---|
| Index | SSR (skeleton only via `loading.tsx`) | "Bald gibt es hier…" | retry message, 200 shell |
| Article | SSR, no spinner | n/a | real 404 with link to `/blog` |
| Brand stories | SSR / server fetch | section hidden | section hidden |
| Admin list | skeleton rows | "Noch keine Artikel" + button | inline retry |
| Admin editor | skeleton | n/a | field errors + toast |

## SEO and crawlability

- `/blog` and `/blog/{slug}` server-rendered (ISR); content in the initial HTML.
- Metadata: `title` = metaTitle ?? title, `description` = metaDescription ?? summary, canonical
  `/blog/{slug}`, Open Graph image = cover.
- JSON-LD: `Article` (headline, description=summary, image, datePublished, dateModified, author,
  publisher=Enunas, `about`/`mentions` = linked brands as `Brand` with `sameAs` website/Instagram/
  TikTok), `FAQPage` from faqs (omitted when empty), `BreadcrumbList` matching the visible one.
  JSON-LD is serialised with `<` escaped so article text can't break out of the script tag.
- `app/sitemap.ts` adds `/blog` and one entry per `/articles/sitemap` item (`lastModified` =
  `updatedAt`), guarded like the product entries.

## Responsive and accessibility

- Mobile first, 768px breakpoint, 16px gutter; reading column full width on phones.
- One `h1` per page. Breadcrumb as `<nav aria-label="Brotkrumen">`, current page `aria-current="page"`.
- Images always have alt text (`coverAlt`, fallback title). Cover space reserved via aspect ratio.
  First above-the-fold image `priority`, the rest lazy.
- WCAG AA contrast for body, links and ↗. Visible focus on cards, links, FAQ toggles.
  `prefers-reduced-motion` respected. Only `transform`/`opacity` animated, `ease-out-expo`.

## Open design questions: resolved

1. **Fonts:** the shop already pairs League Spartan (UI, headlines, labels) with Cormorant
   Garamond (subheads, product names). Articles use Cormorant Garamond for h1/h2, the summary lead
   and pull quotes; League Spartan for body text, meta line, breadcrumb and labels.
2. **Featured first article:** yes, on page 1 only. Pages 2+ are a uniform grid.
3. **Brand block position:** after the FAQ, as drawn.

---

# Part C: Mapping onto this repo

Where the handoff assumed something the frontend does differently:

| Handoff says | This repo | Decision |
|---|---|---|
| Admin at `/admin/articles`, `/admin/articles/{id}` | Admin is one client page `/dashboard/admin` with tabs (`app/(dashboard)/dashboard/admin/page.tsx`); there is an unused `content` tab marked Phase 2 | New **"Stories"** tab in the admin dashboard (`_components/Articles.tsx` list + editor view inside the tab, editor state in `?article={id}`). The backend API paths stay `/admin/articles`. |
| Brand page `/marken/{brandSlug}` | `/marken/[brand]`, rendered by the client component `BrandPageContent.tsx` | `page.tsx` fetches the brand's articles on the server and passes them down; the section renders below the listings. Keeps the stories in the initial HTML. |
| "existing disclosure/accordion" for FAQ | `components/ui/accordion.tsx` is Radix (unmounts closed content) | Native `<details>`/`<summary>` styled like the shop's accordion, so answers stay in the DOM. |
| Markdown rendering | No Markdown library installed | Add `react-markdown` (+ `remark-gfm` for tables). Raw HTML is off by default (no `rehype-raw`). One shared `ArticleBody` component for public page and admin preview. |
| Image uploads | `lib/api/upload.ts` already has `validateImageFile` + `uploadFileToS3` | Reuse them; new `lib/api/modules/articleApi.ts` for presign/confirm and the article endpoints. |
| Sitemap | `app/sitemap.ts` exists with a guarded product loop | Add `/blog` to static routes + guarded article entries. |
| Dark mode | `dark` variant exists in `globals.css` but the storefront doesn't use it | Not applied to the blog. |

### Pure logic to test first (Vitest, per CLAUDE.md)

- `formatArticleDate` / `showUpdated(publishedAt, updatedAt)` (more-than-a-day rule).
- `brandLabel(brands)` (max 2, then "+N").
- `buildArticleJsonLd`, `buildFaqJsonLd`, `buildBreadcrumbJsonLd` (fallbacks, empty FAQ omitted,
  `sameAs` from handles, `<` escaped).
- `isExternalHref` (↗ and `rel` decision).
- `publishBlockers(draft)` (what's missing for the publish tooltip).
- `insertAtCursor(text, selStart, selEnd, snippet)` for image insertion.
- `articleSaveErrorField(status, message)` mapping 409/400 to a field.

### Dependency on the backend

None of the `/articles` endpoints exist yet. The frontend can be built and type-checked against
this contract; pages degrade to the empty state while the API 404s. End-to-end verification needs
the backend deployed.
