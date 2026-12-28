async (page) => {
  const errs = [];
  const failedAssets = [];
  page.on("pageerror", e => errs.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !m.text().includes("/services")) errs.push(m.text()); });
  page.on("response", r => {
    const u = r.url();
    if (u.startsWith("http://127.0.0.1:4179") && r.status() >= 400 && !u.endsWith("/services")) {
      failedAssets.push({ url: u, status: r.status() });
    }
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("http://127.0.0.1:4179/nitrox-web/", { waitUntil: "networkidle" });
  await page.waitForTimeout(450);

  const homeCheck = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll("img"));
    const loadedImgs = imgs.filter(img => img.complete && img.naturalWidth > 0).length;
    return {
      pathname: window.location.pathname,
      bg: getComputedStyle(document.body).backgroundColor,
      h1: document.querySelector("h1")?.textContent || "",
      totalImgs: imgs.length,
      loadedImgs,
    };
  });

  await page.screenshot({ path: ".playwright-cli/gh-pages-subpath-r2.png" });

  // Direct hit on deep route /nitrox-web/services triggers GitHub Pages 404.html -> index.html SPA restore!
  await page.goto("http://127.0.0.1:4179/nitrox-web/services", { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const deepRouteCheck = await page.evaluate(() => ({
    pathname: window.location.pathname,
    h1: document.querySelector("h1")?.textContent || "",
    hasServicesHeading: (document.body.innerText || "").includes("EXPERTISE THAT"),
  }));
  await page.screenshot({ path: ".playwright-cli/gh-pages-services-r2.png" });

  return JSON.stringify({ homeCheck, deepRouteCheck, failedAssets, errs });
}
