import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

// This test intentionally runs against a local app copy with mocked remote APIs.
const root = process.cwd();
const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const relative = pathname === "/" ? "index.html" : pathname.slice(1);
    const file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
});
await new Promise((resolveListen) => server.listen(4173, "127.0.0.1", resolveListen));

const browser = await chromium.launch({
  headless: true,
  args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"]
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
const consoleErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));
page.on("console", message => {
  if (message.type() === "error") consoleErrors.push(message.text());
});

try {
  await page.route("https://telegram.org/js/telegram-web-app.js", route => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.route("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const payload = path === "/movies"
      ? { movies: [
          { id: 1, title: "Smoke Test Movie", command: "/smoke_test", category: "Marvel", country_ids: [1], planet_slug: "marvel", globe_position: { x: -0.48, y: 0.73, z: 0.48 } },
          { id: 2, title: "Cosmic Test", command: "/cosmic_test", category: "Marvel", country_ids: [1], planet_slug: "marvel", globe_position: { x: -0.35, y: 0.82, z: 0.45 } },
          { id: 3, title: "Battleworld Test", command: "/battleworld_test", category: "Marvel", country_ids: [1], planet_slug: "marvel", globe_position: { x: -0.60, y: 0.72, z: 0.34 } }
        ] }
      : path === "/planets"
        ? { planets: [{ id: 1, name: "Marvel", slug: "marvel", continent_id: 1, planet_type: "country", sort_order: 1, movie_ids: [1, 2, 3] }] }
        : path === "/continents"
          ? { continents: ["Disney", "Skydance", "Universal", "Sony", "Amazon", "Netflix", "Anime", "Other"].map((name, index) => ({ id: index + 1, name, slug: name.toLowerCase(), sort_order: index })) }
          : { error: "Unexpected test endpoint" };
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "*" }, body: JSON.stringify(payload) });
  });

  await page.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#loginButton");
  if (!(await page.locator("#loginButton").isVisible())) throw new Error("Desktop Telegram login button should be visible outside Telegram.");
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#stage canvas");
    return !!canvas && canvas.width > 0 && canvas.height > 0;
  }, null, { timeout: 30000 });

  const graphics = await page.locator("#stage canvas").evaluate(canvas => {
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return {
      width: canvas.width,
      height: canvas.height,
      context: gl ? gl.getParameter(gl.VERSION) : null,
      drawingBuffer: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null
    };
  });
  if (!graphics.context || !graphics.drawingBuffer?.[0] || !graphics.drawingBuffer?.[1]) {
    throw new Error("WebGL renderer did not initialize a drawing buffer.");
  }

  await page.locator("#menuButton").click();
  if (!(await page.locator("body").evaluate(el => el.classList.contains("menu-open")))) {
    throw new Error("Menu did not open.");
  }
  await page.keyboard.press("Escape");
  if (await page.locator("body").evaluate(el => el.classList.contains("menu-open"))) {
    throw new Error("Menu did not close with Escape.");
  }
  await page.screenshot({ path: "cosmic-desktop.png", fullPage: true });

  // Static invariants for the cosmic distance-based LOD wiring.
  const appSource = await readFile(resolve(root, "app.js"), "utf8");
  const specsMatch = appSource.match(/const galaxySpecs=\[([\s\S]*?)\n  \];/);
  if (!specsMatch) throw new Error("Cosmic galaxy specifications were not found.");
  const galaxyCount = (specsMatch[1].match(/\[-?\d+\s*,\s*-?\d+\s*,\s*-?\d+/g) || []).length;
  if (galaxyCount !== 14) throw new Error(`Expected 14 distant galaxies, found ${galaxyCount}.`);
  for (const invariant of [
    "galaxyLods.push({center:new THREE.Vector3(cx,cy,cz),radius,galaxyDisc,starDetail,nebula,core})",
    "const showFineDetail=distance<item.radius*8",
    "item.galaxyDisc.visible=!showFineDetail",
    "item.starDetail.visible=showFineDetail",
    "item.nebula.visible=showFineDetail",
    "item.core.visible=showFineDetail",
    "updateCosmicLod(camera.position)"
  ]) {
    if (!appSource.includes(invariant)) throw new Error(`Missing cosmic LOD invariant: ${invariant}`);
  }

  // Browser requestAnimationFrame timing diagnostic; this is not physical-device GPU FPS.
  const frameMetrics = await page.evaluate(async () => {
    const intervals = [];
    let previous = 0;
    await new Promise(resolveSample => {
      const start = performance.now();
      function sample(now) {
        if (previous) intervals.push(now - previous);
        previous = now;
        if (now - start < 3000) requestAnimationFrame(sample);
        else resolveSample();
      }
      requestAnimationFrame(sample);
    });
    const sorted = [...intervals].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    const slowFrames = intervals.filter(ms => ms > 33.3).length;
    return {
      samples: intervals.length,
      medianFrameMs: Number(median.toFixed(2)),
      medianFps: median ? Number((1000 / median).toFixed(1)) : 0,
      slowFrameShare: Number((slowFrames / Math.max(intervals.length, 1) * 100).toFixed(1))
    };
  });

  // Emulated mobile startup check; this is not a physical-device benchmark.
  const mobilePage = await browser.newPage({ viewport: { width: 393, height: 873 }, deviceScaleFactor: 2.625 });
  const mobileErrors = [];
  const mobileDataSeen = new Set();
  let resolveMobileData;
  const mobileDataReady = new Promise(resolve => { resolveMobileData = resolve; });
  mobilePage.on("pageerror", error => mobileErrors.push(error.message));
  mobilePage.on("console", message => {
    if (message.type() === "error") mobileErrors.push(message.text());
  });
  await mobilePage.route("https://telegram.org/js/telegram-web-app.js", route => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await mobilePage.route("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const isMobileDataRequest = ["/movies", "/planets", "/continents"].includes(path);
    const payload = path === "/movies"
      ? { movies: [
          { id: 1, title: "Smoke Test Movie", command: "/smoke_test", category: "Marvel", country_ids: [1], planet_slug: "marvel", globe_position: { x: -0.48, y: 0.73, z: 0.48 } },
          { id: 2, title: "Cosmic Test", command: "/cosmic_test", category: "Marvel", country_ids: [1], planet_slug: "marvel", globe_position: { x: -0.35, y: 0.82, z: 0.45 } },
          { id: 3, title: "Battleworld Test", command: "/battleworld_test", category: "Marvel", country_ids: [1], planet_slug: "marvel", globe_position: { x: -0.60, y: 0.72, z: 0.34 } }
        ] }
      : path === "/planets"
        ? { planets: [{ id: 1, name: "Marvel", slug: "marvel", continent_id: 1, planet_type: "country", sort_order: 1, movie_ids: [1, 2, 3] }] }
        : path === "/continents"
          ? { continents: ["Disney", "Skydance", "Universal", "Sony", "Amazon", "Netflix", "Anime", "Other"].map((name, index) => ({ id: index + 1, name, slug: name.toLowerCase(), sort_order: index })) }
          : { error: "Unexpected test endpoint" };
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "*" }, body: JSON.stringify(payload) });
    if (isMobileDataRequest) {
      mobileDataSeen.add(path);
      if (mobileDataSeen.size === 3) resolveMobileData();
    }
  });
  await mobilePage.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
  await mobilePage.waitForFunction(() => {
    const canvas = document.querySelector("#stage canvas");
    return !!canvas && canvas.width > 0 && canvas.height > 0;
  }, null, { timeout: 30000 });
  await mobileDataReady;
  await mobilePage.waitForTimeout(500);
  const mobileGraphics = await mobilePage.locator("#stage canvas").evaluate(canvas => ({
    width: canvas.width,
    height: canvas.height,
    cssWidth: Math.round(canvas.getBoundingClientRect().width),
    cssHeight: Math.round(canvas.getBoundingClientRect().height)
  }));
  if (mobileErrors.length || !mobileGraphics.width || !mobileGraphics.height) {
    throw new Error(JSON.stringify({ mobileErrors, mobileGraphics }, null, 2));
  }
  console.log("PASS: emulated mobile startup and canvas sizing.");
  console.log("MOBILE EMULATION (not physical device)", JSON.stringify(mobileGraphics));
  await mobilePage.screenshot({ path: "cosmic-mobile.png", fullPage: true });
  await mobilePage.close();

  if (pageErrors.length || consoleErrors.length) {
    throw new Error(JSON.stringify({ pageErrors, consoleErrors }, null, 2));
  }
  console.log("PASS: page boot, WebGL drawing buffer, and menu open/close.");
  console.log(JSON.stringify(graphics));
  console.log("FRAME METRICS (browser RAF, not device GPU FPS)", JSON.stringify(frameMetrics));
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
