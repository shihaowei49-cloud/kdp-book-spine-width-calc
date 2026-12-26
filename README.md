# Book spine and cover calculator

Calculate the spine, full wrap, outer bleed or turn-in, hinges, and barcode reserve for left-to-right KDP and IngramSpark covers. The MIT-licensed ESM module has zero dependencies. [Interactive GitHub Pages demo](https://shihaowei49-cloud.github.io/kdp-book-spine-width-calc/)

## Quick start

```js
import { calculateCover } from './src/index.js';

const cover = calculateCover({
  publisher: 'kdp',
  binding: 'paperback',
  stock: 'cream',
  pages: 264,
  trimWidth: '6',
  trimHeight: '9',
});

console.log(cover.spineWidth.thousandthInches); // 660
console.log(cover.fullWidth.inches, cover.fullHeight.inches); // 12.91, 9.25
console.log(cover.spinePanel.x.inches, cover.frontPanel.x.inches); // 6.125, 6.785
```

## Stock and geometry

Use the final positive, even interior page count. `PAPER_STOCKS` exposes these KDP paperback factors as exact decimal strings. [KDP paperback cover guide](https://kdp.amazon.com/en_US/help/topic/G201953020)

| Stock key | Paper | Inches per page |
| --- | --- | ---: |
| `white` | White, black ink | 0.002252 |
| `cream` | Cream, black ink | 0.002500 |
| `groundwood` | Groundwood, black ink | 0.002350 |
| `standardColor` | Standard color | 0.002252 |
| `premiumColor` | Premium color | 0.002347 |

| Input | Contract |
| --- | --- |
| `publisher`, `binding`, `stock` | Defaults are `kdp`, `paperback`, and `white`. The other publisher is `ingramspark` and the other binding is `hardcover`. |
| `unit` | Defaults to `in` (up to 8 decimals). Also accepts `mm` (up to 3 decimals), `um` (whole micrometers), and `mil` (whole thousandths of an inch). Explicit lengths share this unit. Prefer decimal strings for fractional inputs. |
| `caliperPerPage`, `templateSpineWidth` | Supply a per-page caliper or the final spine width. IngramSpark requires one of these. A final spine bypasses the caliper and hardcover spine allowance. |
| `outerBleed` | Optional paperback bleed on each outer edge. Defaults to 0.125 in. |
| `hardcover` | Supply the template's `wrap` per edge, `hinge` per side, `panelExtraWidth`, `panelExtraHeight`, and `spineAllowance`. Panel extras are the total added dimensions for each board. The spine allowance is added once to the page block. |
| `barcode` | A back-panel reserve with `width`, `height`, `insetRight`, and `insetBottom`, or `false` to suppress it. The KDP default is 2 by 1.2 in with a 0.25 in right inset. The bottom inset is 0.25 in for paperback and 0.760 in for hardcover. For IngramSpark, supply the dimensions from your template. |

Paperback width is twice the trim width plus the spine and two bleed allowances. Hardcover width adds the two board widths, spine, two hinges, and two turn-ins. Heights use the trim or board height plus two outer allowances. Template values control hardcover and IngramSpark production geometry. A KDP paperback factor can estimate the hardcover page block when a final template spine is unavailable. Compare the calculated geometry with the template for your edition. [KDP cover calculator and templates](https://kdp.amazon.com/cover-calculator)

```js
import { calculateCover } from './src/index.js';

// Example case geometry. Substitute the measurements from your own template.
const cover = calculateCover({
  publisher: 'ingramspark',
  binding: 'hardcover',
  pages: 240,
  stock: 'white',
  trimWidth: '6',
  trimHeight: '9',
  templateSpineWidth: '0.75',
  hardcover: {
    wrap: '0.5', hinge: '0.375', panelExtraWidth: '0.125',
    panelExtraHeight: '0.25', spineAllowance: '0',
  },
  barcode: { width: '1.75', height: '1', insetRight: '0.25', insetBottom: '0.25' },
});
console.log(cover.fullWidth.inches, cover.fullHeight.inches); // 14.75, 10.25
```

## Returned measurements

Each length contains exact integer `picometers`, nearest whole `micrometers`, nearest `thousandthInches`, and `inches` rounded to eight decimal places. Rounding is half-up and happens after multiplication and geometry. A picometer grid preserves both 1 micrometer and 0.001 inch exactly, along with the published fractional per-page factors.

`backPanel`, `frontPanel`, `spinePanel`, `backHinge`, `frontHinge`, and `barcodeSafeZone` use top-left page coordinates with x increasing rightward and y increasing downward. Optional rectangles and the inapplicable member of `bleed` and `wrap` are `null`. `outerAllowance` always contains the applicable value. `spineSource` identifies the calculation basis. Invalid or out-of-range dimensions throw.

## Develop and demo

Run `node --test` on Node.js 20+. Serve the `docs` directory over HTTP or point a GitHub Pages branch deployment at `/docs`. After editing the library, run `cp src/index.js docs/lib.js` to refresh the standalone browser copy.

- [SpineRetrofit](https://spineretrofit.rowanapps.com/?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_2)
- [KDP paperback cover spine calculator](https://spineretrofit.rowanapps.com/kdp-paperback-cover-spine-calculator?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_2)
- [LineSheetPack](https://linesheet.rowanapps.com/?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_2)
