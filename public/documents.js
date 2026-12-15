const asset = (file) => new URL("./vendor/" + file, import.meta.url).href;

async function library(name, file) {
  if (!window[name])
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = asset(file);
      script.onload = resolve;
      script.onerror = () =>
        reject(Error("Document reader unavailable. Reload and try again."));
      document.head.append(script);
    });
  return window[name];
}

function lines(items) {
  const rows = [];
  let row = "",
    y,
    right;
  for (const item of items) {
    if (!item.str) continue;
    const [, , , , x, top] = item.transform;
    if (
      row &&
      (Math.abs(top - y) > Math.max(3, item.height * 0.4) || x < right - 8)
    ) {
      rows.push(row);
      row = "";
    }
    if (row && x - right > 1) row += x - right > 18 ? " | " : " ";
    row += item.str;
    y = top;
    right = x + item.width;
  }
  return [...rows, row].join("\n");
}

async function pdf(data, report, signal, force) {
  const reader = await import("./vendor/pdf.min.mjs");
  reader.GlobalWorkerOptions.workerSrc = asset("pdf.worker.min.mjs");
  const task = reader.getDocument({
    data,
    useWasm: false,
    maxImageSize: 24000000,
  });
  let worker;
  const pages = [];
  const stop = () => {
    worker?.terminate();
    task.destroy();
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > 20) throw Error("Use a PDF with at most 20 pages.");
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      const page = await doc.getPage(i);
      let text = force ? "" : lines((await page.getTextContent()).items);
      if (text.replace(/\s/g, "").length < 12) {
        report(
          "Reading scan " + i + " of " + doc.numPages + " with English OCR…",
        );
        const engine = await library("Tesseract", "tesseract.min.js");
        worker ??= await engine.createWorker("eng", 1, {
          workerPath: asset("worker.min.js"),
          workerBlobURL: false,
          corePath: asset("tesseract-core-lstm.wasm.js"),
          langPath: asset("").replace(/\/$/, ""),
          gzip: false,
          cacheMethod: "none",
          errorHandler: () => {},
        });
        signal.throwIfAborted();
        const bounds = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3, 3000 / Math.max(bounds.width, bounds.height)),
        });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        const result = await worker.recognize(canvas);
        text = result.data.text.trim() || text;
        canvas.width = 0;
      }
      pages.push(text);
      page.cleanup();
    }
    return { text: pages.join("\n"), ocr: !!worker };
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}

export async function extract(file, report, signal, force = false) {
  if (!file || !/\.(pdf|docx)$/i.test(file.name))
    throw Error("Choose a PDF or DOCX file.");
  if (file.size > 10 * 1024 * 1024) throw Error("Choose a file under 10 MB.");
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  if (/\.pdf$/i.test(file.name)) return pdf(data, report, signal, force);
  const mammoth = await library("mammoth", "mammoth.browser.min.js");
  const result = await mammoth.extractRawText(
    { arrayBuffer: data },
    { externalFileAccess: false },
  );
  return { text: result.value };
}
