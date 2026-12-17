# Audit checklist (PDP, PLP and storefront)

## Critical (blocks indexing or revenue)

- `noindex`, `robots.txt` or `X-Robots-Tag` blocking PLP/PDP that should rank (including a `noindex` inherited from a layout or from staging).
- The main content only appears after JavaScript; render on the server (SSR/SSG/ISR). In Next/FastStore, prefer SSG/ISR for product and category.
- Canonical missing, pointing at another page by mistake, in a loop, or at a URL with a filter/sort parameter.
- A redirect chain of more than 2 hops, or a loop.
- An unavailable product returning an empty 200 (soft 404).
- A broken internal link on the main path (category → product).

## Important

- **Metadata:** `title` and `meta description` missing, duplicated or identical across variations.
  - `title` ~50–60 characters, topic at the start, brand at the end: `Men's running shoes Brand X | Store`.
  - `meta description` ~120–160 characters, honest, with the benefit (price, shipping, stock). It doesn't change position, it changes clicks.
  - One `h1` per page, matching the search intent; `h2/h3` follow the content, without skipping a level.
- **PDP:** complete `Product` JSON-LD (see [structured-data.md](structured-data.md)); price equal to the displayed one.
- **`BreadcrumbList`** on PDP and PLP, equal to the visible trail.
- **PLP:** pagination with its own URL and canonical to itself; filters that generate infinite combinations kept out of the index; a crawlable page link (`<a href>`, not only a JS button); unique category text (title, short useful text, links), not just a grid.
- **Sitemap:** only canonical, 200 and indexable URLs; generated from the catalog; truthful `lastmod`; split by type or above 50 thousand URLs; declared in `robots.txt`.
- **robots.txt:** allows what matters and blocks only internal search, cart, checkout and session parameters.
- **Product URL:** stable, readable, no session ID (`/product-name/p` on FastStore/VTEX, or the platform's pattern). Changed the slug? 301 from the old one.
- **Core Web Vitals of PDP/PLP:** the LCP image with dimensions and priority; no layout shift on price, stock or badges loaded later; third-party JS off the critical path.
- **Images:** descriptive `alt`, declared dimensions.
- **Open Graph / Twitter card** with the product image.
- **`hreflang`** reciprocal and consistent with the canonical, if there is more than one language or country; otherwise, leave it out.
- Important pages a few clicks from the home page.

## Minor

- Generic anchor text ("click here").
- Orphan page (no internal link).
- Keyword cannibalization between categories.
- Thin content on a brand page.

## Anti-patterns and fix

| Mistake | Fix |
|---|---|
| Same title on every product | Title generated per product/category |
| Staging `noindex` in production | Environment variable that only turns on outside production; check at deploy |
| Filters indexable without limit | Canonical/`noindex` on combinations without demand |
| Sitemap with a redirected or 404 URL | Generate only from canonical URLs with 200 |
| Schema price different from the visible one | Same data source for both |
| Redirect chain | Point straight to the final destination |
| Content only after JS | SSR/SSG/ISR |
| "Improved" copy without looking at the page | Read the real page before recommending |
