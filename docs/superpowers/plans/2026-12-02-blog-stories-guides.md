# Blog ("Stories & Guides") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Server-rendered `/blog` and `/blog/{slug}` with JSON-LD, a Stories section on brand pages, sitemap/robots entries, and an admin "Stories" tab to write and publish articles against the deployed `/articles` + `/admin/articles` API.

**Architecture:** One API module (`lib/api/modules/articleApi.ts`) and pure helpers (`lib/articles.ts`, `lib/articleJsonLd.ts`) carry all logic and tests. Public pages are server components with ISR (`revalidate = 300`); a single `ArticleBody` Markdown renderer (react-markdown, raw HTML off) serves the public page and the admin preview. The admin UI is a new tab inside the existing tabbed admin dashboard.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4, Vitest + Testing Library (jsdom), react-markdown + remark-gfm.

**Spec:** `docs/superpowers/specs/2026-11-29-brand-stories-blog-design.md` (Parts B and C, plus "Implementation-prompt deltas"). The implementation prompt's API facts win over Part A where they differ.

## Global Constraints

- Public API timestamps are zone-less UTC: append `Z` before `<time datetime>`, JSON-LD and sitemap `lastModified`.
- Routes fixed: `/blog`, `/blog/{slug}` (flat), Stories on `/marken/{brand}` from `GET /articles?brandSlug={slug}&size=3`.
- Public content server-rendered; no client-only fetching for article content. `export const revalidate = 300`.
- Markdown: raw HTML disabled (no `rehype-raw`); external links `rel="noopener"`, never `nofollow`, with a ↗ indicator.
- FAQ answers always in the DOM (`<details>`).
- Canonical base `https://enunas.com` via `process.env.NEXT_PUBLIC_SITE_URL ?? 'https://enunas.com'` (same as `app/sitemap.ts`).
- PUT is a full replace: every save sends every field, including the current `coverStorageKey`. The cover is only cleared by "Titelbild entfernen".
- Upload presign body uses `kind: 'COVER' | 'IMAGE'` (not `purpose`). Types jpeg/png/webp, max 10 MB (`validateImageFile(file, 10)`).
- Inline image Markdown is inserted only after `/media/confirm` succeeds.
- Custom slug: `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤160 chars, not `sitemap`. Read-only once `firstPublishedAt` is set.
- Copy German. Tokens/fonts per CLAUDE.md: Cormorant Garamond for h1/h2/lead/pull quote, League Spartan for body and labels. `ease-out-expo`, transform/opacity only, `prefers-reduced-motion` respected. `cn()` for class merging.
- Tests first (red, then green) per CLAUDE.md; `pnpm run test:run <file>`. `pnpm run build` passes after every TS task.

## Review Focus

1. **Save after cover upload drops the cover:** any save path (Speichern, Veröffentlichen which saves first, autosave on leave) that builds the body from stale state. Test: `toArticleInput` always contains `coverStorageKey` (null only when explicitly removed) — Task 2.
2. **Backend down at build/request time:** `/blog`, sitemap and brand Stories must degrade (empty state / no entries / hidden), never a 500. Tests in Tasks 1 and 7.
3. **Malicious Markdown/JSON-LD text:** `<script>` in body renders as text; `</script>` in a title cannot close the JSON-LD tag. Tests in Tasks 3 and 4.
4. **Out-of-range page param** (`/blog?page=abc`, `?page=0`, `?page=999`): parse to a valid page; beyond the last page shows the empty grid with pagination, not an error. Test in Task 2 (`parsePageParam`).
5. **Unknown slug vs. API outage:** 404 from API → `notFound()`; any other error must not be cached as a 404 (throw so ISR keeps the last good page). Test in Task 1 (`getBySlug` returns null only on 404).

---

### Task 1: Types and API module

**Files:**
- Create: `types/article.ts`, `lib/api/modules/articleApi.ts`, `lib/api/modules/articleApi.test.ts`
- Modify: `lib/api/index.ts` (export `articleApi` and types)

**Interfaces:**
- Produces (types/article.ts):
  - `ArticleBrandRef { name: string; slug: string }`
  - `ArticleBrand extends ArticleBrandRef { logoUrl: string|null; websiteUrl: string|null; instagramHandle: string|null; tiktokHandle: string|null }`
  - `ArticleFaq { question: string; answer: string }`
  - `ArticleCard { slug; title; summary; coverUrl: string|null; coverAlt: string|null; publishedAt: string; updatedAt: string; brands: ArticleBrandRef[] }`
  - `Article extends Omit<ArticleCard,'brands'> { bodyMarkdown; metaTitle: string|null; metaDescription: string|null; authorName; faqs: ArticleFaq[]; brands: ArticleBrand[]; productIds: (number|string)[] }`
  - `ArticlePage { content: ArticleCard[]; totalPages: number; totalElements: number; number: number; size: number }`
  - `AdminArticle { id: number; slug; title; summary; bodyMarkdown; coverStorageKey: string|null; coverUrl: string|null; coverAlt: string|null; metaTitle: string|null; metaDescription: string|null; authorName; status: 'DRAFT'|'PUBLISHED'; firstPublishedAt: string|null; publishedAt: string|null; updatedAt; createdAt; faqs: ArticleFaq[]; brandIds: number[]; productIds: number[] }`
  - `ArticleInput { slug?: string; title; summary; bodyMarkdown; coverStorageKey: string|null; coverAlt: string|null; metaTitle: string|null; metaDescription: string|null; authorName; faqs: ArticleFaq[]; brandIds: number[]; productIds: number[] }`
  - `ArticleSitemapEntry { slug: string; updatedAt: string }`
  - `UploadUrlResponse { key; uploadUrl; expiresAt; requiredHeaders: Record<string,string> }`
- Produces (`articleApi`):
  - `list(params: {page?: number; size?: number; brandSlug?: string}): Promise<ArticlePage>` — `auth:false`, `next:{revalidate:300}`; on any error returns `EMPTY_PAGE` (`{content:[],totalPages:0,totalElements:0,number:0,size}`)
  - `getBySlug(slug): Promise<Article|null>` — null only on 404, rethrows otherwise
  - `sitemap(): Promise<ArticleSitemapEntry[]>` — `[]` on error
  - `admin.list(): Promise<AdminArticle[]>`, `admin.get(id)`, `admin.create(input: ArticleInput)`, `admin.update(id, input)`, `admin.remove(id)` (parse `'text'`, 204), `admin.publish(id)`, `admin.unpublish(id)`, `admin.uploadUrl(id, {kind, contentType, contentLength})`, `admin.confirm(id, key): Promise<{key; url}>`

- [ ] **Step 1: Write failing tests** (mock `global.fetch`, set `NEXT_PUBLIC_API_URL`):
  - `list` builds `/articles?page=1&size=12&brandSlug=nike-x` (omits `brandSlug` when absent) with no `Authorization` header.
  - `list` returns `{content: [], totalPages: 0, ...}` when fetch rejects and when status is 500.
  - `getBySlug` returns null on 404; rejects with `FetchError` (status 500) on 500.
  - `sitemap` returns `[]` on 500.
  - `admin.uploadUrl(7, {kind:'IMAGE', contentType:'image/png', contentLength: 123})` POSTs to `/admin/articles/7/media/upload-url` with body exactly `{"kind":"IMAGE","contentType":"image/png","contentLength":123}`.
  - `admin.confirm(7,'articles/7/images/a.png')` POSTs `{"key":"articles/7/images/a.png"}` to `/admin/articles/7/media/confirm`.
- [ ] **Step 2:** `pnpm run test:run lib/api/modules/articleApi.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement on top of `fetcher` (pass `next` through `RequestInit` options). Export from `lib/api/index.ts`.
- [ ] **Step 4:** Re-run → PASS.
- [ ] **Step 5:** Commit `feat(blog): article API module and types`.

### Task 2: Pure helpers

**Files:** Create `lib/articles.ts`, `lib/articles.test.ts`

**Interfaces (Produces):**
- `toUtcIso(ts: string): string` — appends `Z` unless the string already ends with `Z` or an offset.
- `formatArticleDate(ts: string): string` — `de-DE`, `{day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Berlin'}` → `"12. Dezember 2026"`.
- `showUpdated(publishedAt: string, updatedAt: string): boolean` — true iff updated − published > 24h.
- `brandLabel(brands: ArticleBrandRef[]): { shown: ArticleBrandRef[]; more: number }` — first 2, remainder count.
- `instagramUrl(handle) / tiktokUrl(handle): string|null` — strip leading `@`, blank → null; `https://www.instagram.com/{h}`, `https://www.tiktok.com/@{h}`.
- `isExternalHref(href: string, siteHost = 'enunas.com'): boolean` — absolute http(s) to another host (www. ignored) → true; relative, `#`, `mailto:` → false.
- `parsePageParam(raw: string|string[]|undefined): number` — 1-based in URL, returns 0-based index; invalid/<1 → 0.
- `paginationHref(page0: number): string` — 0 → `/blog`, n → `/blog?page={n+1}`.
- `slugError(slug: string): string|null` — German message or null per Global Constraints rules; blank → null (keep current).
- `publishBlockers(a: {title; summary; bodyMarkdown}): string[]` — `['Titel','Zusammenfassung','Text']` subset for blank (trimmed) fields.
- `insertAtCursor(text: string, start: number, end: number, snippet: string): { text: string; cursor: number }` — replaces selection, puts the snippet on its own line (adds `\n` before/after when the neighbour char isn't a newline), cursor after the snippet.
- `imageMarkdown(alt: string, url: string): string` — `![alt](url)`, `]` and `[` in alt stripped.
- `toArticleInput(a: AdminArticle | draft state): ArticleInput` — every field present; empty strings for optional text → null; `slug` omitted when locked (`firstPublishedAt` set) or blank.
- `saveErrorField(status: number, message?: string): 'slug'|'brandIds'|'productIds'|null` — 409 → `slug`; 400 whose message mentions brand → `brandIds`, product → `productIds`; else null.

- [ ] **Step 1: Write failing tests** with spec values: `formatArticleDate('2026-12-12T10:00:00')` = `'12. Dezember 2026'`; `showUpdated('2026-12-12T10:00:00','2026-12-13T09:59:59')` false, `…'2026-12-13T10:00:01'` true; `brandLabel` of 3 → 2 shown, `more: 1`; `slugError('Mein-Slug')`, `'-a'`, `'a-'`, `'a--b'`, `'sitemap'`, 161×`a` non-null, `'oversized-hoodie-fit'` null; `parsePageParam('abc')`/`'0'`/`undefined` → 0, `'3'` → 2; `publishBlockers({title:' ',summary:'x',bodyMarkdown:''})` = `['Titel','Text']`; `toArticleInput` of an article with a cover keeps `coverStorageKey`, and with `firstPublishedAt` set has no `slug` key; `insertAtCursor('ab',1,1,'![x](u)')` = `{text:'a\n![x](u)\nb', cursor: 9}`; `isExternalHref('https://www.enunas.com/x')` false, `'https://brand.de'` true, `'/marken/x'` false; `saveErrorField(409)` = `'slug'`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(blog): article helpers`.

### Task 3: JSON-LD builders

**Files:** Create `lib/articleJsonLd.ts`, `lib/articleJsonLd.test.ts`

**Interfaces:**
- Consumes: `Article`, `toUtcIso`, `instagramUrl`, `tiktokUrl`.
- Produces: `articleJsonLd(a: Article, siteUrl: string)`, `faqJsonLd(faqs): object|null` (null when empty), `breadcrumbJsonLd(a, siteUrl)`, `serializeJsonLd(obj): string` (`JSON.stringify` then `<` → `<`).

- [ ] **Step 1: Failing tests:** Article has `@type:'Article'`, `headline`=title, `description`=summary, `datePublished:'2026-12-12T10:00:00Z'`, `author:{'@type':'Person',name}`, `publisher` with `name:'Enunas'` and logo URL, `mainEntityOfPage` = `{siteUrl}/blog/{slug}`; one brand → `about` = `{'@type':'Brand', name, url:'{siteUrl}/marken/{slug}', sameAs:[website, instagram, tiktok]}` with nulls dropped; several brands → `mentions` array and no `about`; no cover → no `image` key. `faqJsonLd([])` null. Breadcrumb: 3 items (Home, Blog, title) with no/2 brands, 4 with exactly one brand. `serializeJsonLd({t:'</script>'})` contains no `</script>`.
- [ ] **Steps 2–4:** red → implement → green. Publisher logo: `${siteUrl}/` + an existing logo asset (check `public/assets` for the wordmark; use its path).
- [ ] **Step 5:** Commit `feat(blog): JSON-LD builders`.

### Task 4: Markdown renderer `ArticleBody`

**Files:** `pnpm add react-markdown remark-gfm`; create `components/blog/ArticleBody.tsx`, `components/blog/ArticleBody.test.tsx`; add `.article-prose` styles to `app/globals.css` (scoped block only).

**Interfaces:** Produces `ArticleBody({ markdown }: { markdown: string })` — usable from server and client components (no hooks).

- [ ] **Step 1: Failing tests (Testing Library):**
  - `'<script>alert(1)</script>\n\n<b>x</b>'` → no `script`/`b` element in the container.
  - `'# Top'` renders an `h2`, no `h1`.
  - `'[a](https://brand.de)'` → `a[rel="noopener"]`, `target="_blank"`, `rel` without `nofollow`, contains `↗` with `aria-hidden`.
  - `'[a](/marken/x)'` → no `target`, no ↗.
  - `'![Alt text](https://x/y.png)'` → `figure > img[loading="lazy"][alt="Alt text"]` + `figcaption` "Alt text".
  - `'| a |\n|---|\n| 1 |'` → table wrapped in an element with `overflow-x-auto`.
- [ ] **Steps 2–4:** red → implement with `components` overrides (`h1`→h2, `a`, `img` as plain `<img>` inside `figure` since URLs are arbitrary S3 hosts, `table` wrapper, `blockquote`) and `remarkPlugins={[remarkGfm]}` → green. Paragraph-wrapped images: render `p` as `div` when its only child is an image so `figure` isn't inside `<p>`.
- [ ] **Step 5:** Styles in `.article-prose`: max-width 680px, body 17px / 18px ≥768px, line-height 1.65, h2 Cormorant with generous top margin, blockquote left rule `--color-enunas-purple` + larger Cormorant text, links underlined in `enunas-purple`, images rounded. Commit `feat(blog): markdown renderer`.

### Task 5: Public building blocks

**Files:** Create in `components/blog/`: `ArticleCard.tsx`, `Breadcrumbs.tsx`, `ArticleFaq.tsx`, `ArticleBrands.tsx`, `ArticleProducts.tsx`, `ArticleDate.tsx`; test `components/blog/ArticleFaq.test.tsx`.

**Interfaces:**
- `ArticleCard({ article, variant: 'featured'|'grid'|'compact', priority?: boolean })` — stretched link (`after:absolute after:inset-0` on the title link), brand links `relative z-10`, summary `line-clamp-3`, `next/image` 16:9 with `sizes`, no-cover tile = off-white with brand logo name or "ENUNAS" wordmark text in Cormorant.
- `ArticleDate({ ts })` → `<time dateTime={toUtcIso(ts)}>{formatArticleDate(ts)}</time>`.
- `Breadcrumbs({ items: {name; href?}[] })` → `nav[aria-label="Brotkrumen"]`, last item `aria-current="page"`.
- `ArticleFaq({ faqs })` → hidden when empty; heading "Häufige Fragen"; each `<details>` with `<summary>` (focus-visible ring) and answer `<p>`. Add `@media print { .article-faq details > *:not(summary) { display:block } }` and open-state chevron rotate (transform, reduced-motion safe).
- `ArticleBrands({ brands })` → hidden when empty; heading "Über die Marke" / "Über die Marken"; logo or initials tile; links Website/Instagram/TikTok with ↗, `rel="noopener"`, empty ones hidden.
- `ArticleProducts({ productIds })` (async server component) → `Promise.allSettled(productIds.map(id => productApi.getById(String(id))))`, keep fulfilled in order, `apiProductToCardShape`, render the shop's `PopularProductCard` in `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6`; heading "Passend zur Geschichte"; returns null when none load.

- [ ] **Step 1: Failing test** for `ArticleFaq`: two FAQs render two `details` elements and both answer texts are in the DOM while closed; empty array renders nothing.
- [ ] **Steps 2–4:** red → implement all six → green.
- [ ] **Step 5:** Commit `feat(blog): article components`.

### Task 6: Routes `/blog` and `/blog/[slug]`

**Files:** Create `app/(root)/blog/page.tsx`, `app/(root)/blog/loading.tsx`, `app/(root)/blog/[slug]/page.tsx`, `app/(root)/blog/[slug]/not-found.tsx`.

- [ ] **Step 1: `/blog`** — `revalidate = 300`; `searchParams` (Promise) → `parsePageParam`; `articleApi.list({page, size: 12})`. Page 0: first card `featured` (priority), rest grid `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`; pages >0 uniform grid. h1 "Blog", intro "Geschichten hinter den Marken und Guides zu Streetwear." Numbered pagination with `<Link href={paginationHref(i)}>`, current `aria-current="page"`, prev/next. Empty: "Bald gibt es hier die ersten Geschichten." + link "Zum Shop" → `/bekleidung`. Metadata: title "Blog", description = intro, canonical `/blog` (page 0) or `/blog?page=n`. `loading.tsx` = 3 skeleton cards (opacity pulse only, off under reduced motion). Container `max-w-[1800px] mx-auto px-4 md:px-6 lg:px-12`.
- [ ] **Step 2: `/blog/[slug]`** — `revalidate = 300`, `generateStaticParams` returns `[]`; `article = await articleApi.getBySlug(slug)`; null → `notFound()`. `generateMetadata`: title `metaTitle || title`, description `metaDescription || summary`, `alternates.canonical`, `openGraph` (type `article`, publishedTime/modifiedTime with `Z`, images cover), `twitter` `summary_large_image`. Layout order per spec Part B §2: Breadcrumbs (Home › Blog › [single brand] › title), h1, lead summary, byline "Von {authorName} · <ArticleDate publishedAt/> [· Aktualisiert <ArticleDate updatedAt/>]", cover (`priority`, alt `coverAlt || title`, 16:9), `ArticleBody`, `ArticleFaq`, `ArticleBrands`, `ArticleProducts`, "Zurück zum Blog". Three `<script type="application/ld+json" dangerouslySetInnerHTML={{__html: serializeJsonLd(...)}} />` (FAQ only when non-null). `not-found.tsx`: "Diese Geschichte gibt es nicht (mehr)." + link `/blog`.
- [ ] **Step 3:** `pnpm run build` → passes, `/blog/[slug]` listed as ISR/dynamic.
- [ ] **Step 4:** Commit `feat(blog): blog index and article pages`.

### Task 7: Sitemap, robots, brand Stories

**Files:** Modify `app/sitemap.ts`, `app/robots.ts`, `app/(root)/marken/[brand]/page.tsx`; create `components/blog/BrandStories.tsx`, `lib/articleSitemap.ts`, `lib/articleSitemap.test.ts`, `app/robots.test.ts`.

**Interfaces:** `articleSitemapEntries(entries: ArticleSitemapEntry[], siteUrl: string): MetadataRoute.Sitemap` — `url: {siteUrl}/blog/{slug}`, `lastModified: new Date(toUtcIso(updatedAt))`, `changeFrequency:'weekly'`, `priority: 0.6`.

- [ ] **Step 1: Failing tests:** `articleSitemapEntries([{slug:'a',updatedAt:'2026-12-01T08:00:00'}],'https://enunas.com')` → url `https://enunas.com/blog/a`, `lastModified.toISOString()` `'2026-12-01T08:00:00.000Z'`. `robots()` rules contain `userAgent` entries `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended` with `allow: '/'`, and the `*` rule still disallows `/dashboard`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: add `'/blog'` to static routes, `...articleSitemapEntries(await articleApi.sitemap(), siteUrl)`; robots `rules` becomes an array (`*` rule unchanged + one rule per AI bot sharing the same disallow list). **Step 4:** Run → PASS.
- [ ] **Step 5: Brand Stories:** `BrandStories({ brandSlug })` async server component: `articleApi.list({brandSlug, size: 3})`; empty → null; heading "Geschichten von {brands[0].name matching slug}" , 3 `compact` cards `grid-cols-1 md:grid-cols-3`, section `py-24` in the standard container. `marken/[brand]/page.tsx` becomes `async`, reads `params` (Promise) and renders `<BrandStories brandSlug={brand} />` after the existing `Suspense`. `BrandPageContent` untouched.
- [ ] **Step 6:** `pnpm run build` → passes. Commit `feat(blog): sitemap, robots and brand stories`.

### Task 8: Admin — Stories tab and article list

**Files:** Modify `app/(dashboard)/dashboard/admin/page.tsx` (add tab id `'articles'`, label "Stories", icon `BookOpen`, title "Stories & Guides", subtitle "Artikel schreiben & veröffentlichen"; render `<Articles brands={brands} products={products} />`); create `app/(dashboard)/dashboard/admin/_components/Articles.tsx`, `ArticleList.tsx`.

- [ ] **Step 1:** `Articles` holds `openId: number|null` synced to `?article={id}` (`useSearchParams`/`router.replace`); renders `ArticleList` or `ArticleEditor` (Task 9).
- [ ] **Step 2:** `ArticleList`: `articleApi.admin.list()`, sorted by `updatedAt` desc; table with shared `TH/TD/TableRow`, title, status badge (`Entwurf` grey `#9B9B9B`, `Veröffentlicht` `#1A5A3C` — add `DRAFT`/`PUBLISHED` to `STATUS_DOT` in `shared.tsx`), `fmt(updatedAt)`; row click opens. Loading `Loader`, empty `EmptyState "Noch keine Artikel"` + button, error inline with "Erneut versuchen". "Neuer Artikel" → `admin.create({...emptyInput, title:'Neuer Artikel'})` then open its id.
- [ ] **Step 3:** `pnpm run build` → passes. Commit `feat(blog): admin stories list`.

### Task 9: Admin — article editor

**Files:** Create `_components/ArticleEditor.tsx`, `_components/ArticleImageInsert.tsx`, `_components/ArticleCoverField.tsx`, `_components/ArticleFaqEditor.tsx`, `_components/ArticleLinkPickers.tsx`.

**Interfaces:** Consumes `articleApi.admin.*`, `toArticleInput`, `slugError`, `publishBlockers`, `insertAtCursor`, `imageMarkdown`, `saveErrorField`, `ArticleBody`, `validateImageFile`, `uploadFileToS3` (sends all `requiredHeaders` except browser-managed — already its behaviour).

- [ ] **Step 1: Editor state** = `AdminArticle` loaded by `admin.get(id)`; `dirty` flag; `beforeunload` warning while dirty and a confirm on "Zurück zur Liste". Two columns `lg:grid-cols-[1fr_320px]`, stacked below.
- [ ] **Step 2: Main column:** Titel; Slug (editable + live `slugError`; read-only with "Die URL ist nach der Veröffentlichung fixiert." when `firstPublishedAt`); Zusammenfassung textarea with `n/500` counter (red at limit, `maxLength`); Markdown/Vorschau tabs (preview = `<ArticleBody>` inside `.article-prose`); helper text from the prompt ("Direkte Antwort zuerst. H2 als Fragen. Konkrete Fakten: Stadt, Gründungsjahr, Materialien, Preisspanne. FAQ-Antworten 1–3 Sätze."); `ArticleImageInsert`; `ArticleFaqEditor` (question/answer rows, ↑ ↓ ✕, "+ Frage hinzufügen").
- [ ] **Step 3: Side column:** status; "Als Entwurf speichern" (`admin.update(id, toArticleInput(state))`), "Veröffentlichen" (save, then `publish`; disabled with `title` tooltip `Fehlt: …` from `publishBlockers`; server message shown on failure), "Zurückziehen" (when PUBLISHED), "Löschen" via shared `ActionDialog` naming the article. `ArticleCoverField` (upload via `uploadUrl(kind:'COVER')` + `uploadFileToS3`, then set `coverStorageKey` and mark dirty; preview from local object URL until saved; "Titelbild entfernen" sets key null; Alt-Text field); SEO meta title (≤70) / description (≤160) with counters; Autor; `ArticleLinkPickers` (brands: searchable checkbox list of `brands` prop, selected order kept; products: search by name/brand over `products` prop with selected list reorderable ↑ ↓ ✕, using `moveCuratedId`/`removeCuratedId` from `lib/curation.ts`).
- [ ] **Step 4: Errors:** catch `FetchError`; `saveErrorField(status, serverMessage)` places the German message under that field, otherwise a toast (`sonner`, as the dashboard already uses — confirm with `grep -r "from 'sonner'"`; else an inline banner).
- [ ] **Step 5: Image insert:** alt text required → file → `validateImageFile(file, 10)` → `uploadUrl(kind:'IMAGE')` → `uploadFileToS3` (show "Lädt hoch…") → `confirm` → `insertAtCursor` with `imageMarkdown(alt, url)` at the textarea's saved selection. Any failure shows an inline error and inserts nothing.
- [ ] **Step 6:** `pnpm run build` and `pnpm run lint` pass. Commit `feat(blog): admin article editor`.

### Task 10: Live verification

- [ ] `pnpm run test:run` all green; `pnpm run build` green.
- [ ] Dev server + chrome-devtools MCP (per memory): `/blog` renders (empty state or cards), a published slug renders, `view-source` contains body text, FAQ answers and three JSON-LD blocks; an unpublished slug returns HTTP 404; `/sitemap.xml` lists `/blog` and the articles; `/robots.txt` lists the AI bots; `/marken/{brand}` shows/hides Stories.
- [ ] Mobile (375px) and desktop screenshots of index and article; Lighthouse SEO on `/blog/{slug}` ≥ 95.
- [ ] Admin flow driven through the UI by the user's admin session (never handle the admin password): create → upload cover → save → reload, cover still there → insert inline image → publish → public page shows it → unpublish → 404.
