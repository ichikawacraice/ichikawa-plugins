# Structured data (JSON-LD)

| Page | Type |
|---|---|
| Home | `Organization` (and `WebSite` with search, if there is one) |
| Product (PDP) | `Product` + `Offer`; `AggregateRating` only with real, visible reviews |
| Any inner page | `BreadcrumbList` |
| Article/blog | `Article` / `BlogPosting` |
| Page with a real visible FAQ | `FAQPage` |

## Product

Fields: `name`, `image`, `description`, `sku`, `brand`, `offers` (`Offer` with `price`, `priceCurrency`, `availability`, `url`, and `priceValidUntil` when there is a promotion).

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Sneaker X",
  "image": ["https://store.example/img/sneaker-x.jpg"],
  "description": "Running shoe with cushioning...",
  "sku": "TX-42",
  "brand": { "@type": "Brand", "name": "Brand X" },
  "offers": {
    "@type": "Offer",
    "price": "299.90",
    "priceCurrency": "BRL",
    "availability": "https://schema.org/InStock",
    "url": "https://store.example/sneaker-x/p"
  }
}
```

## Rules

- **The structured data matches what is visible** (price, stock, rating). Schema without matching content violates Google's guidelines.
- Generate the JSON-LD from the same data that renders the screen, never from a parallel source.
- The JSON-LD has to be in the server HTML (check with `curl`).
- Validate in Google's Rich Results Test and follow the Search Console enhancements report.
