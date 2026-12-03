// Mermaid 渲染回归测试：启动本地静态服务，用 Chromium 验证图表 SVG、错误状态和主题切换重绘。
import assert from "node:assert/strict";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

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

  console.log(
    `Mermaid 渲染测试通过：${mermaidPages.length} 篇文章共 ${totalDiagrams} 个图表，主题切换重绘正常。`
  );
} finally {
  await browser.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
