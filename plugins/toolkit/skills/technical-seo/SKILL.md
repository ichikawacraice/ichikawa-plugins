---
name: technical-seo
description: Technical SEO for e-commerce in Next.js, VTEX FastStore and Wake — robots, sitemap, canonical, redirect, noindex, PDP/PLP and filter URLs, JSON-LD (Product, Offer, BreadcrumbList), title, meta description, hreflang and Core Web Vitals. Use when creating or changing a product or category page, a route, redirect, sitemap, metadata or JSON-LD, when auditing a storefront or a diff ("audita o SEO"), or when investigating a drop in organic traffic.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Technical SEO

Fix what blocks indexing before touching copy. Read the route's code and the real page before giving an opinion; every finding points to a concrete file or URL. No folklore and no manipulative practice: only what can be implemented and checked.

## How to audit

1. **See what the robot sees:** `curl -sL <url>` shows the HTML before JavaScript. Title, `h1`, text, links, price and JSON-LD have to be there (SSR/SSG/ISR).
2. **Headers and redirects:** `curl -sIL <url>` (status, `X-Robots-Tag`, the 301 chain).
3. **Find the source in the code:**
   - **Next (App Router):** the route's `generateMetadata`/`metadata`, `app/sitemap.ts`, `app/robots.ts`, JSON-LD in a `<script type="application/ld+json">` in the page component.
   - **FastStore:** the route's SEO component (`NextSeo`, `ProductJsonLd`, `BreadcrumbJsonLd`) and the PDP/PLP sections; point at the file and the exact prop.
   - **Wake:** the page template.
4. **Go through the checklist** by severity: [references/checklist.md](references/checklist.md).
5. **Validate:** Google's Rich Results Test and Search Console reports. Don't recommend switching platforms.

This skill measures; which modern pattern to write is the framework's own documentation.

## Rules that knock out a storefront most often

- **Staging `noindex` in production.** Turn it on only by an environment variable outside production and check it at deploy.
- Blocking in `robots.txt` does **not** remove a page from search; for that, `noindex` on a crawlable page.
- **Canonical** self-referencing, in a single form (`https`, trailing slash, `www`); filter, sort and `utm` point to the clean URL.
- **Filters and facets:** index only the combinations with real demand (e.g. brand + category); the rest with a canonical to the category, `noindex, follow`, or kept out of crawling by parameter.
- **SKU variant** (color, size) is one page with a single canonical, not one per SKU.
- **Discontinued product:** 301 to the replacement or the category; 404/410 without an equivalent; never an empty 200 (soft 404). Unavailable that comes back: 200 with a notice and alternatives.
- **PLP pagination:** its own URL per page, canonical to itself (not everything to page 1), a real `<a href>` link.
- **A unique title per page**, generated per product/category. A template with the same string on every page is the number one mistake.
- **JSON-LD matches what is visible** (price, stock, rating), generated from the same data source that renders the screen. Format and types: [references/structured-data.md](references/structured-data.md).
- **Core Web Vitals:** LCP < 2.5 s, INP < 200 ms, CLS < 0.1. In a store, the LCP is usually the product image: no `lazy`, with priority. To investigate slowness with measurement, use the `performance` skill.

## Finding format

```text
[Critical|Important|Minor] title
Where: file:line or URL
Problem: what is wrong and the effect on search
Fix: the exact change
```

End with what you checked and was right, and with what can only be validated with Search Console data (say it's missing).

Out of scope: keyword research, content strategy and link building.

Source: adapted from affaan-m/ECC (MIT) — `seo`, only the technical part.
