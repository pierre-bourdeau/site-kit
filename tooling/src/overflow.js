// No horizontal scroll at any common width, designed or not (320 → 1440).
export const OVERFLOW_WIDTHS = [320, 375, 390, 430, 768, 1024, 1440];

/** Returns French failure messages; empty when no page overflows. */
export async function runOverflow({ base, paths = ["/"], widths = OVERFLOW_WIDTHS, chromium }) {
  const failures = [];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const path of paths) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(new URL(path, base).href, { waitUntil: "networkidle" });
        const { scroll, inner } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          inner: innerWidth,
        }));
        if (scroll > inner) failures.push(`${path} @${width} : débordement horizontal de ${scroll - inner}px.`);
      }
    }
  } finally {
    await browser.close();
  }
  return failures;
}
