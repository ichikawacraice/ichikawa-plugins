---
name: technical-seo
description: Technical SEO for e-commerce and sites in Next.js, FastStore and Wake — crawling and indexing (robots, sitemap, canonical, redirect, noindex), product/category/filter URLs, structured data (Product, Offer, BreadcrumbList), title and meta description, hreflang, Core Web Vitals and the mistakes that knock out indexing. Use when creating a product or category page, touching a route, redirect, sitemap, metadata or JSON-LD, or when investigating a drop in organic traffic. To audit a site or a diff, use the stack:seo agent.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Technical SEO

Fix what blocks before optimizing the copy. Every recommendation points to a concrete page or file; read the real page before giving an opinion. The `stack:seo` agent audits on top of this skill.

## Crawling and indexing

- **robots.txt** allows what matters and blocks only what shouldn't be crawled (internal search, cart, checkout, session parameters). Blocking in robots does **not** remove a page from search; for that, `noindex` (and the page must be crawlable for the `noindex` to be read).
- No important page with `noindex` inherited from a layout or an environment: **check that the staging `noindex` didn't make it to production** (a classic deploy mistake).
- Important pages a few clicks from the home page; pagination and categories linked with a real `<a href>`, not only through a JS click.
- Redirect: permanent 301, at most one or two hops, no chain or loop. Discontinued product: 301 to the replacement or the category; 404/410 when there is no equivalent. Avoid "soft 404" (empty page with status 200).
- **Canonical** self-referencing and consistent; one preferred URL (with/without trailing slash, `https`, `www` or not). Variants from filter/sort/utm point the canonical to the clean version.
- **Sitemap** with only canonical, indexable URLs with status 200; generated from the catalog, with a truthful `lastmod`. Split by type when the catalog is large. Declared in robots.
- Multiple languages/regions: reciprocal `hreflang` with a consistent canonical; without that, leave it out.

## E-commerce URLs

- Product: `/product-name-slug/p` (FastStore/VTEX) or the platform's pattern — stable, readable, no session ID. Changing a slug requires a 301 from the old one.
- **Filters and facets** generate thousands of nearly identical URLs: index only the combinations with real search demand (e.g. brand + category); the rest get a canonical to the category, `noindex, follow`, or are kept out of crawling by parameter.
- SKU variants (color, size) are usually one page with a single canonical, not one per SKU.
- Category pages need their own content (title, short useful text, links), not just a product grid.

## Metadata (title, description, h1)

- A unique `title` per page, ~50–60 characters, main topic at the start, brand at the end: `Men's running shoes Brand X | Store`.
- `meta description` ~120–160 characters, honest, with the benefit (price, shipping, stock, differentiator). It doesn't affect ranking directly; it affects clicks.
- One `h1` per page, matching the search intent; `h2/h3` follow the content's hierarchy, not the visual one.
- Title/description managed per product and category; **a template with the same string on every page** is the number one mistake (`Duplicate title`). In Next.js, `generateMetadata` per route; confirm the API for the version in `stack:current-docs`.
- Images with a descriptive `alt`; declared dimensions (this also avoids CLS).

## Structured data (JSON-LD)

| Page | Type |
|---|---|
| Home | `Organization` (and `WebSite` with search, if there is one) |
| Product | `Product` + `Offer` (price, currency, availability), `AggregateRating` only with real reviews |
| Any inner page | `BreadcrumbList` |
| Article/blog | `Article` / `BlogPosting` |
| Real questions and answers on the page | `FAQPage` |

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Sneaker X",
  "image": ["https://store.example/img/sneaker-x.jpg"],
  "sku": "TX-42",
  "offers": {
    "@type": "Offer",
    "price": "299.90",
    "priceCurrency": "BRL",
    "availability": "https://schema.org/InStock",
    "url": "https://store.example/sneaker-x/p"
  }
}
```

- **The structured data must match what is visible on the page** (price, stock, rating). Schema without matching content violates the guidelines. Generate it from the same data that renders the screen.
- Validate with Google's Rich Results Test and the Search Console enhancements report.

## Rendering

What matters for indexing has to be in the HTML the server delivers (SSR/SSG/ISR), not only after JavaScript: title, `h1`, text, links, price, JSON-LD. In Next/FastStore, prefer SSG/ISR for product and category; test with `curl` on the URL and see whether the content comes in the HTML.

## Performance that counts

LCP < 2.5 s, INP < 200 ms, CLS < 0.1 (to measure and tackle: `stack:performance`). In e-commerce, the LCP is usually the main product image: no `loading="lazy"` on it, with priority/`preload`, the right size, a modern format.

## Anti-patterns

| Mistake | Fix |
|---|---|
| Same title on every product | Title generated per product/category |
| Staging `noindex` in production | Environment variable that only turns on outside production; check at deploy |
| Filters indexable without limit | Canonical/noindex on combinations without demand |
| Sitemap with a redirected or 404 URL | Generate only from canonical URLs with 200 |
| Price schema different from the visible price | Same data source for both |
| Redirect chain | Point straight to the final destination |
| Content only after JS | SSR/SSG |
| "Improved" copy without looking at the page | Read the real page before recommending |

Finding format: `[HIGH] Duplicate title on product pages — src/app/product/[slug]/page.tsx — the title falls back to the default string — generate it from name + category.`

Out of scope for this skill: keyword research, content strategy and link building.

Source: adapted from affaan-m/ECC (MIT) — `seo`, only the technical part.
