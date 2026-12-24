# Third-party notices

Folio's MIT license covers the project's original work. Keep the upstream notices with any copies of the corresponding assets. The paths below are relative to the deployed site root. The build places Folio's own license in `vendor/folio-LICENSE.txt`.

## Document readers and OCR

The build copies browser bundles from the packages pinned in `pnpm-lock.yaml`. Preserve embedded notices and the accompanying files in `vendor/`.

| Component | Purpose | License and notice |
| --- | --- | --- |
| [PDF.js](https://github.com/mozilla/pdf.js) | PDF text and page rendering | Apache-2.0, `vendor/pdfjs-dist-LICENSE.txt` |
| [Mammoth](https://github.com/mwilliamson/mammoth.js) | DOCX text | BSD-2-Clause, `vendor/mammoth-LICENSE.txt` |
| [Tesseract.js](https://github.com/naptha/tesseract.js) | OCR client and worker | Apache-2.0, `vendor/tesseract.js-LICENSE.txt`, `vendor/tesseract.min.js.LICENSE.txt` and `vendor/worker.min.js.LICENSE.txt` |
| [Tesseract.js Core](https://github.com/naptha/tesseract.js-core) | OCR engine | Apache-2.0, `vendor/tesseract.js-core-LICENSE.txt` |
| [Tesseract English data](https://github.com/naptha/tessdata/tree/gh-pages) | English OCR model | [Apache-2.0 data license](https://github.com/naptha/tessdata/blob/gh-pages/LICENSE), same terms as `vendor/tesseract.js-core-LICENSE.txt`. The npm wrapper `@tesseract.js-data/eng` declares MIT. Only the decompressed trained data ships. |

## Fonts and icons

- [Inter](https://rsms.me/inter/) and [Source Serif](https://github.com/adobe-fonts/source-serif) use the SIL Open Font License 1.1. See `assets/Inter-LICENSE.txt` and `assets/Serif-LICENSE.txt`.
- [Lucide](https://lucide.dev/) includes work from Feather. See `assets/Lucide-LICENSE.txt` for the ISC terms and credits.
- The GitHub mark comes from [Octicons](https://github.com/primer/octicons). See `assets/Octicons-LICENSE.txt` for its MIT license.

## Design references

Folio's interface draws on [getdesign.md's analysis of Ghost](https://getdesign.md/design-md/ghost), subject to the [getdesign.md license](https://getdesign.md/license). The résumé layouts reference [MIT Career Advising & Professional Development sample résumés](https://capd.mit.edu/resources/sample-resumes/). Neither the analysis nor the sample PDF is part of the distribution. These references imply no affiliation or endorsement.
