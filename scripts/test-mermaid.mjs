// Mermaid 渲染回归测试：启动本地静态服务，用 Chromium 验证图表 SVG、错误状态和主题切换重绘。
import assert from "node:assert/strict";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { reportTestFailureOnNonZeroExit, reportTestSuccess } from "./test-reporter.mjs";

reportTestFailureOnNonZeroExit("Mermaid 渲染测试");

const root = resolve(".");
const siteRoot = resolve("site");
const assetsRoot = resolve("assets");
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};

function resolveStaticFile(pathname) {
  const normalized = decodeURIComponent(pathname);
  const relativePath = normalized.endsWith("/") ? `${normalized}index.html` : normalized;
  const base = relativePath.startsWith("/assets/") ? assetsRoot : siteRoot;
  const filePath = resolve(base, `.${relativePath.replace(/^\/assets/, "")}`);
  return filePath.startsWith(base) ? filePath : "";
}

const server = createServer((request, response) => {
  const url = new URL(request.url || "/", "http://127.0.0.1");
  const filePath = resolveStaticFile(url.pathname);
  if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not Found");
    return;
  }
  response.writeHead(200, {
    "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream"
  });
  createReadStream(filePath).pipe(response);
});

await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
const { port } = server.address();
const postsRoot = join(siteRoot, "posts");
const mermaidPages = readdirSync(postsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((slug) => {
    const htmlPath = join(postsRoot, slug, "index.html");
    return existsSync(htmlPath) && readFileSync(htmlPath, "utf8").includes('class="mermaid-figure"');
  });
assert.ok(mermaidPages.length > 0, "应至少有一篇含 Mermaid 的文章");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const consoleErrors = [];
page.on("console", (message) => {
  // 资源 404 由 validate:output 和人工验收负责；这里只关心 Mermaid 运行时或脚本异常。
  if (message.type() === "error" && !message.text().includes("Failed to load resource")) {
    consoleErrors.push(message.text());
  }
});
page.on("pageerror", (error) => consoleErrors.push(String(error)));

try {
  let totalDiagrams = 0;
  for (const slug of mermaidPages) {
    await page.goto(`http://127.0.0.1:${port}/posts/${slug}/`, { waitUntil: "load" });
    await page.waitForFunction(
      () => {
        const nodes = Array.from(document.querySelectorAll(".mermaid"));
        return (
          nodes.length > 0 &&
          nodes.every(
            (node) => node.getAttribute("data-mermaid-ready") === "true" && node.querySelector("svg")
          )
        );
      },
      undefined,
      { timeout: 30000 }
    );

    const stats = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll(".mermaid"));
      return {
        total: nodes.length,
        rendered: nodes.filter((node) => node.querySelector("svg")).length,
        processed: nodes.filter((node) => node.getAttribute("data-processed") === "true").length,
        syntaxErrors: nodes.filter((node) => node.textContent.includes("Syntax error in text")).length
      };
    });

    assert.equal(stats.rendered, stats.total, `${slug} 的 Mermaid 图表未全部渲染`);
    assert.equal(stats.processed, stats.total, `${slug} 的 Mermaid 图表未全部标记 processed`);
    assert.equal(stats.syntaxErrors, 0, `${slug} 存在 Mermaid 语法错误`);
    totalDiagrams += stats.total;
  }

  const themePageSlug = mermaidPages.includes("permission-model") ? "permission-model" : mermaidPages[0];
  await page.goto(`http://127.0.0.1:${port}/posts/${themePageSlug}/`, { waitUntil: "load" });
  await page.waitForFunction(
    () => document.querySelectorAll('.mermaid[data-mermaid-ready="true"] svg').length > 0,
    undefined,
    { timeout: 30000 }
  );

  const zoomTriggerState = await page.evaluate(() => {
    const trigger = document.querySelector(".mermaid");
    return {
      role: trigger?.getAttribute("role"),
      ariaLabel: trigger?.getAttribute("aria-label"),
      ariaHasPopup: trigger?.getAttribute("aria-haspopup"),
      title: trigger?.getAttribute("title")
    };
  });
  assert.equal(zoomTriggerState.role, "button", "Mermaid 图表应具备按钮语义");
  assert.equal(zoomTriggerState.ariaLabel, "放大查看 Mermaid 图表", "Mermaid 图表应提供放大说明");
  assert.equal(zoomTriggerState.ariaHasPopup, "dialog", "Mermaid 图表应声明打开对话框");
  assert.equal(zoomTriggerState.title, "点击放大查看", "Mermaid 图表应提供鼠标悬停提示");

  await page.locator(".mermaid").first().click();
  await page.waitForSelector(".mermaid-lightbox[open]");
  const zoomPreviewState = await page.evaluate(() => {
    const trigger = document.querySelector(".mermaid");
    const sourceSvg = trigger?.querySelector("svg");
    const dialog = document.querySelector(".mermaid-lightbox");
    const previewSvg = dialog?.querySelector("svg");
    const sourceWidth =
      sourceSvg?.viewBox?.baseVal?.width || sourceSvg?.getBoundingClientRect().width || 0;
    return {
      sourceWidth,
      previewWidth: previewSvg?.getBoundingClientRect().width || 0,
      previewCount: dialog?.querySelectorAll("svg").length || 0,
      zoomPercentage: dialog?.querySelector(".mermaid-lightbox-scale")?.textContent.trim() || "",
      toolbarRole: dialog?.querySelector(".mermaid-lightbox-toolbar")?.getAttribute("role"),
      zoomOutLabel: dialog?.querySelector("[data-mermaid-zoom-out]")?.getAttribute("aria-label"),
      zoomInLabel: dialog?.querySelector("[data-mermaid-zoom-in]")?.getAttribute("aria-label"),
      closeButtonFocused: document.activeElement?.classList.contains("mermaid-lightbox-close"),
      scrollLocked: document.documentElement.classList.contains("mermaid-lightbox-open")
    };
  });
  assert.ok(zoomPreviewState.sourceWidth > 0, "源图表应有可测量的宽度");
  assert.equal(zoomPreviewState.previewCount, 1, "放大层应只展示一张图表");
  assert.ok(
    zoomPreviewState.previewWidth >= zoomPreviewState.sourceWidth * 1.25 - 1,
    "放大层中的图表应至少放大到 1.25 倍"
  );
  assert.match(zoomPreviewState.zoomPercentage, /^\d+%$/, "放大层应显示当前缩放比例");
  assert.equal(zoomPreviewState.toolbarRole, "group", "缩放工具栏应具备分组语义");
  assert.equal(zoomPreviewState.zoomOutLabel, "缩小图表", "缩小按钮应提供无障碍名称");
  assert.equal(zoomPreviewState.zoomInLabel, "放大图表", "放大按钮应提供无障碍名称");
  assert.equal(zoomPreviewState.closeButtonFocused, true, "打开放大层后应聚焦关闭按钮");
  assert.equal(zoomPreviewState.scrollLocked, true, "打开放大层后应锁定背景滚动");

  await page.locator("[data-mermaid-zoom-in]").click();
  await page.waitForFunction(
    (previousWidth) =>
      (document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0) >
      previousWidth,
    zoomPreviewState.previewWidth
  );
  const zoomedInState = await page.evaluate(() => ({
    previewWidth:
      document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0,
    zoomPercentage:
      document.querySelector(".mermaid-lightbox-scale")?.textContent.trim() || ""
  }));
  assert.ok(
    Number.parseInt(zoomedInState.zoomPercentage, 10) >
      Number.parseInt(zoomPreviewState.zoomPercentage, 10),
    "点击放大按钮后缩放比例应增加"
  );

  await page.locator("[data-mermaid-zoom-out]").click();
  await page.waitForFunction(
    (previousWidth) =>
      Math.abs(
        (document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0) -
          previousWidth
      ) < 1,
    zoomPreviewState.previewWidth
  );

  await page.locator("[data-mermaid-zoom-in]").click();
  await page.waitForFunction(
    (previousWidth) =>
      (document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0) >
      previousWidth,
    zoomPreviewState.previewWidth
  );
  await page.locator("[data-mermaid-zoom-reset]").click();
  await page.waitForFunction(
    (previousWidth) =>
      Math.abs(
        (document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0) -
          previousWidth
      ) < 1,
    zoomPreviewState.previewWidth
  );

  await page.keyboard.press("Shift+Equal");
  await page.waitForFunction(
    (previousWidth) =>
      (document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0) >
      previousWidth,
    zoomPreviewState.previewWidth
  );
  await page.keyboard.press("0");
  await page.waitForFunction(
    (previousWidth) =>
      Math.abs(
        (document.querySelector(".mermaid-lightbox-stage svg")?.getBoundingClientRect().width || 0) -
          previousWidth
      ) < 1,
    zoomPreviewState.previewWidth
  );

  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      !document.querySelector(".mermaid-lightbox")?.open &&
      !document.documentElement.classList.contains("mermaid-lightbox-open")
  );
  const escapeState = await page.evaluate(() => ({
    focusRestored: document.activeElement === document.querySelector(".mermaid"),
    scrollRestored: !document.documentElement.classList.contains("mermaid-lightbox-open")
  }));
  assert.equal(escapeState.focusRestored, true, "关闭放大层后应把焦点还给原图表");
  assert.equal(escapeState.scrollRestored, true, "关闭放大层后应恢复背景滚动");

  await page.locator(".mermaid").first().focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector(".mermaid-lightbox[open]");
  await page.locator(".mermaid-lightbox-close").click();
  await page.waitForFunction(
    () =>
      !document.querySelector(".mermaid-lightbox")?.open &&
      !document.documentElement.classList.contains("mermaid-lightbox-open")
  );

  const beforeTheme = await page.evaluate(() => document.querySelector(".mermaid svg")?.outerHTML || "");
  const targetTheme = await page.evaluate(() => {
    const config = JSON.parse(document.getElementById("theme-config")?.textContent || "[]");
    const current = document.documentElement.dataset.theme;
    const currentScheme = config.find((item) => item.id === current)?.scheme;
    return (config.find((item) => item.scheme !== currentScheme) || config[0])?.id;
  });
  assert.ok(targetTheme, "应能从主题配置中找到相反 scheme 的主题");
  await page.evaluate((theme) => {
    document.documentElement.dataset.theme = theme;
  }, targetTheme);
  await page.waitForFunction(
    (previous) => {
      const svg = document.querySelector('.mermaid[data-mermaid-ready="true"] svg');
      return svg && svg.outerHTML !== previous;
    },
    beforeTheme,
    { timeout: 30000 }
  );

  const afterTheme = await page.evaluate(() => document.querySelector(".mermaid svg")?.outerHTML || "");
  assert.notEqual(afterTheme, beforeTheme, "主题切换后 Mermaid 图表应重新渲染");

  // 窄屏保留图表自然宽度，允许横向滚动，避免整张图被压缩到文字过小。
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/posts/${themePageSlug}/`, { waitUntil: "load" });
  await page.waitForFunction(
    () => document.querySelectorAll('.mermaid[data-mermaid-ready="true"] svg').length > 0,
    undefined,
    { timeout: 30000 }
  );
  const mobileLayout = await page.evaluate(() => {
    return Array.from(document.querySelectorAll(".mermaid")).map((pre) => ({
      scrollWidth: pre.scrollWidth,
      clientWidth: pre.clientWidth
    }));
  });
  assert.ok(
    mobileLayout.some((item) => item.scrollWidth > item.clientWidth),
    "窄屏图表应保留自然宽度并允许横向滚动"
  );

  assert.equal(consoleErrors.length, 0, `页面出现控制台错误：${consoleErrors.join(" | ")}`);

  // 普通页面不应下载 Mermaid 运行时，确认按需加载没有退化成全站加载。
  const homeContext = await browser.newContext();
  const homePage = await homeContext.newPage();
  const homeMermaidRequests = [];
  homePage.on("request", (request) => {
    if (request.url().includes("/assets/vendor/mermaid/")) homeMermaidRequests.push(request.url());
  });
  await homePage.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
  await homePage.waitForTimeout(500);
  assert.equal(homeMermaidRequests.length, 0, "无图表页面不应加载 Mermaid 运行时");
  await homeContext.close();

  reportTestSuccess(
    `Mermaid 渲染测试通过：${mermaidPages.length} 篇文章共 ${totalDiagrams} 个图表，放大预览、内部缩放、键盘关闭和主题切换重绘正常。`
  );
} finally {
  await browser.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
