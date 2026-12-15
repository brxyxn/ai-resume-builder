#!/bin/sh
set -eu
out=public/vendor
mkdir -p "$out"
cd node_modules
out="../$out"
cp pdfjs-dist/build/pdf.min.mjs pdfjs-dist/build/pdf.worker.min.mjs \
   mammoth/mammoth.browser.min.js tesseract.js/dist/tesseract.min.js tesseract.js/dist/worker.min.js \
   tesseract.js-core/tesseract-core-lstm.wasm.js "$out/"
gzip -dc @tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz > "$out/eng.traineddata"
for package in pdfjs-dist mammoth tesseract.js tesseract.js-core; do
  cp "$package"/LICENSE* "$out/$package-LICENSE.txt"
done
