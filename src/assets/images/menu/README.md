# Din Tai Fung menu assets

Collected on November 15, 2026 from the public [Chinese US menu](https://dtf.com/zh-us/menu) and its [English version](https://dtf.com/en-us/menu).

85 unique dish/drink photographs were downloaded successfully using ordinary public CDN URLs. No images failed or were skipped. Repeated appearances in “Most Popular” use the same dish asset rather than a duplicate. Decorative artwork, logos, and hero media are outside this dish-image collection.

All images are original 2500 × 2500 PNGs, with descriptive filenames taken from the site's official dish URL slugs. Total original image size: 281,788,041 bytes (approximately 269 MiB). These originals are reference assets; create optimized derivatives when integrating them into the mobile UI.

## Data and provenance

- `src/data/menu.js` exports `categories`, `menuItems`, and grouped `menu` (also the default export). Static image imports let Vite resolve local assets correctly.
- `src/data/menu-assets.json` records every local path, original image URL, displayed image URL, dish page, download status, byte size, and dimensions.
- `name` and `description` use official English text; `nameZh` and `descriptionZh` preserve the text on the requested Chinese page, including entries that the site itself displays in English.
- Categories and ordering follow the source menu, rather than merging them into the six categories proposed for a future UI.
- `price` and `currency` are `null` because the source menu does not publish prices. Missing values must not be displayed as zero or inferred.

| Official category | Dishes |
| --- | ---: |
| Appetizers | 8 |
| Xiao Long Bao | 3 |
| Dumplings & Buns | 10 |
| Wontons | 8 |
| Greens | 6 |
| Specialties | 3 |
| Noodles | 6 |
| Noodle Soups | 4 |
| From the Wok | 10 |
| A La Carte | 2 |
| Signature Cocktails | 5 |
| Desserts | 10 |
| Beverages | 10 |

Images and menu text belong to their respective rights holders. Source attribution records provenance; it does not establish a license for redistribution.
