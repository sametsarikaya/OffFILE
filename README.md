# OffFile

[![AGPLv3 License](https://img.shields.io/badge/license-AGPLv3-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.13.1-lightgrey.svg)](package.json)
[![Site](https://img.shields.io/badge/site-offfile.sametsarikaya.com-red.svg)](https://offfile.sametsarikaya.com)

46 file tools that run entirely in your browser. No uploads, no accounts, no server.

**[offfile.sametsarikaya.com](https://offfile.sametsarikaya.com)** - no install required.

---

![Main page light](screenshots/main_page_light.png)
![Main page dark](screenshots/main_page_dark.png)
![Tool page](screenshots/tool_page_light.png)

---

## Why

Most online file tools send your files to a server. They have to - that's where the processing happens. OffFile does everything locally using Web Workers and browser APIs, so your files never leave your device. The tools keep working without internet. The converters download once, on first use.

## Tools

**PDF (13)** - Merge, Split, Extract Pages, Remove Pages, Rotate, Watermark, Add Page Numbers, Compress, Metadata, Reorder Pages, Add Blank Page, Resize Pages, Unlock

**Image (14)** - Convert, Compress, Resize, Rotate, Flip, Watermark, Filters, Grayscale, Add Background, Merge/Stack, Strip Metadata, Color Palette, Crop, Collage

**Convert (19)** - PDF to Image, PDF to Text, Image to PDF, Image to Base64, SVG to PNG/JPG, Create Archive, Extract Archive, QR Code Generator, File Hash, Text to PDF, Favicon Generator, Audio, Video, Document, Font, 3D / CAD, Data, Subtitles, Map Data

The Universal page takes any file and offers every format it can become.

## Stack

- TypeScript + Vite
- pdf-lib and pdfjs-dist for PDF
- Canvas API for image processing
- Web Workers for off-main-thread processing
- FFmpeg, ImageMagick and other engines compiled to WebAssembly for the converters
- Zod for option validation at the worker boundary

No frameworks. No backend.

## Running locally

```sh
npm install
npm run dev
```

Build:

```sh
npm run build
```

## Development

```sh
npm run verify        # typecheck + lint + unit tests
npm run typecheck     # tsc --noEmit
npm run lint          # ESLint
npm run format        # Prettier (write)
npm test              # Vitest unit tests
npm run test:coverage # Vitest with coverage
npm run e2e           # Playwright end-to-end tests
```

E2E tests build the app and run it against a preview server, so the first run
takes longer. Playwright needs its browser once: `npx playwright install chromium`.

## Addresses

Every tool has its own page at `/<tool-id>`. The build writes one HTML file per tool, `sitemap.xml`,
`routes.txt` and the `.htaccess` rules from the tool registry (`build/staticPages.ts`).
Set `BASE_PATH` to build for a subfolder.

## Privacy

All processing runs in the browser. No data is sent anywhere. No analytics, no cookies, no accounts.

## License

GNU Affero General Public License v3.0 (AGPLv3) - see [LICENSE](LICENSE).

Third-party software: [notices](public/third-party-notices.txt) and the [build scripts](public/engine-build-scripts.txt) of the FFmpeg and ImageMagick engines.
