// Eleventy 构建配置：输入目录 src/，输出目录 site/。
// 仅注册构建规则和目录结构，不承载业务内容；配置按 ES Module 执行。
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { bundledLanguages, createHighlighter } from "shiki";
import { transformerRenderLineNumber } from "@shikijs/transformers";
import { firstImage } from "./scripts/first-image.mjs";
import { addHotlinkReferrerPolicy } from "./scripts/remote-image-policy.mjs";
import {
  buildPostAssetPlans,
  getPostSubcategory,
  rewritePostImageReferences
} from "./scripts/post-assets.mjs";
import markPlugin from "./scripts/markdown-it-mark.mjs";
import markdownItKatex from "./scripts/markdown-it-katex.mjs";
import markdownItSubSup from "./scripts/markdown-it-subsup.mjs";
import markdownItGithubAlerts from "./scripts/markdown-it-github-alerts.mjs";
import markdownItMermaid from "./scripts/markdown-it-mermaid.mjs";

const customPages = JSON.parse(readFileSync(new URL("./src/_data/custom-pages.json", import.meta.url), "utf8"));
const categoryLabels = JSON.parse(readFileSync(new URL("./src/_data/category-labels.json", import.meta.url), "utf8"));
const POST_GLOBS = ["./src/content/posts/**/*.md", "./src/content/posts/**/*.html"];
// 构建开始时先规划所有文章图片；源文件保持不变，图片通过透传复制输出。
const postAssetPlan = buildPostAssetPlans();

function getPublishedPosts(collectionApi) {
  return POST_GLOBS
    .flatMap((glob) => collectionApi.getFilteredByGlob(glob))
    .filter((post) => post.data.status === "published")
    .sort((a, b) => new Date(b.data.date) - new Date(a.data.date));
}

// 子分类 URL 使用目录 slug，展示名由 category-labels.json 覆盖；没有配置时回退到 slug。
function getSubcategoryLabel(parent, subcategory) {
  return categoryLabels[parent]?.[subcategory] || subcategory;
}

// 分类树只从已发布文章的 category 和合法分类目录派生，目录名支持中文。
function buildCategoryTree(posts) {
  const tree = new Map();
  for (const post of posts) {
    const parent = post.data.category;
    if (!parent) continue;
    if (!tree.has(parent)) tree.set(parent, { slug: parent, label: parent, subcategories: new Map(), postCount: 0 });
    const node = tree.get(parent);
    node.postCount += 1;
    const subcategory = getPostSubcategory(post.inputPath, post.data);
    if (subcategory) {
      const child =
        node.subcategories.get(subcategory) || {
          slug: subcategory,
          label: getSubcategoryLabel(parent, subcategory),
          postCount: 0
        };
      child.postCount += 1;
      node.subcategories.set(subcategory, child);
    }
  }

  return Array.from(tree.values())
    .sort((a, b) => a.slug.localeCompare(b.slug))
    .map((node) => ({
      ...node,
      subcategories: Array.from(node.subcategories.values()).sort((a, b) => a.slug.localeCompare(b.slug))
    }));
}

function buildCategoryPages(posts) {
  return buildCategoryTree(posts).flatMap((node) => [
    { kind: "parent", parent: node.slug, slug: node.slug, label: node.label, url: `/categories/${node.slug}/`, postCount: node.postCount },
    ...node.subcategories.map((child) => ({
      kind: "subcategory",
      parent: node.slug,
      parentLabel: node.label,
      slug: child.slug,
      label: child.label,
      url: `/categories/${node.slug}/${child.slug}/`,
      postCount: child.postCount
    }))
  ]);
}

// 用三份站点 CSS 的内容哈希生成缓存版本，样式一改 URL 就变化，不需要手工维护版本号。
const cssVersion = createHash("sha256")
  .update(readFileSync(new URL("./assets/css/themes.css", import.meta.url)))
  .update(readFileSync(new URL("./assets/css/main.css", import.meta.url)))
  .update(readFileSync(new URL("./assets/css/markdown.css", import.meta.url)))
  .digest("hex")
  .slice(0, 10);

// 构建期只创建一次高亮器，加载 Shiki 内置语言全集，后续文章新增语言不需要改配置。
const highlighter = await createHighlighter({
  themes: ["github-light", "github-dark"],
  langs: Object.keys(bundledLanguages)
});
const loadedLanguages = new Set(highlighter.getLoadedLanguages());
const warnedLanguages = new Set();

// 未知语言回退到 text，并只提示一次，避免单篇文章的标记错误中断整站构建。
function highlightCode(code, lang) {
  const requested = (lang || "text").toLowerCase();
  let language = requested;
  if (language !== "text" && !loadedLanguages.has(language)) {
    if (!warnedLanguages.has(language)) {
      console.warn(`[Shiki] 未加载语言 "${language}"，按 text 渲染。`);
      warnedLanguages.add(language);
    }
    language = "text";
  }

  return highlighter.codeToHtml(code.replace(/\n$/, ""), {
    lang: language,
    themes: {
      light: "github-light",
      dark: "github-dark"
    },
    transformers: [transformerRenderLineNumber()]
  });
}

// 把标题内的实体和标签转成纯文本，用于生成目录文案。
function headingText(value) {
  const entities = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
  const decoded = value.replace(/<[^>]*>/g, " ").replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const key = entity.toLowerCase();
    if (key.startsWith("#x")) {
      const codePoint = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    if (key.startsWith("#")) {
      const codePoint = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    return Object.prototype.hasOwnProperty.call(entities, key) ? entities[key] : match;
  });
  return decoded.replace(/\s+/g, " ").trim();
}

// 比较两个标题是否相同，忽略空白、全半角和大小写差异，用于避免目录里出现同名首项。
function sameHeadingText(left, right) {
  const normalize = (value) => String(value || "").normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  return normalize(left) === normalize(right);
}

// 生成适合作为 HTML id 的稳定 slug，保留中文并处理重复标题。
function headingSlug(text, usedIds) {
  const base = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "") || "section";
  let slug = base;
  let suffix = 2;
  while (usedIds.has(slug)) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

// 转义目录文案，标题本身可能包含尖括号或引号。
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// 把标题数组渲染为带层级缩进的目录列表。
function renderTableOfContents(headings) {
  const minLevel = Math.min(...headings.map((heading) => heading.level));
  const items = headings.map((heading) => {
    const depth = Math.min(heading.level - minLevel + 1, 6);
    return `<li class="toc-item toc-level-${depth}"><a href="#${encodeURIComponent(heading.id)}">${escapeHtml(heading.text)}</a></li>`;
  });
  return `<ol class="toc-list">\n${items.join("\n")}\n</ol>`;
}

export default function (eleventyConfig) {
  // AGENTS.md 是目录内的协作说明，不是文章；构建时必须跳过，避免被当成正文发布。
  eleventyConfig.ignores.add("src/content/posts/AGENTS.md");

  // 部分图床会按 Referer 拒绝站外请求；只给已知防盗链图床补 no-referrer，其他远程图保持默认行为。
  eleventyConfig.addTransform("hotlink-image-referrer", (content, outputPath) => {
    if (!outputPath || !outputPath.endsWith(".html")) return content;
    return addHotlinkReferrerPolicy(content);
  });

  // 清理 Nunjucks 块标签两侧的缩进与换行，避免构建产物出现只有空格的尾随行。
  eleventyConfig.setNunjucksEnvironmentOptions({ trimBlocks: true, lstripBlocks: true });

  // 让 markdown-it 使用 Shiki 生成构建期 HTML，页面运行时不加载高亮库。
  eleventyConfig.amendLibrary("md", (md) => {
    md.use(markPlugin);
    md.use(markdownItKatex);
    md.use(markdownItSubSup);
    md.use(markdownItGithubAlerts);
    md.use(markdownItMermaid);
    md.options.highlight = highlightCode;
  });

  // 相对图片只在渲染内存中改写为 /assets/images/...，不修改作者保存的 Markdown 或 HTML。
  eleventyConfig.addPreprocessor("post-relative-images", ["md", "html"], function (data, content) {
    const plan = postAssetPlan.plans.get(resolve(this.inputPath));
    if (!plan || plan.replacements.size === 0) return content;
    return rewritePostImageReferences(content, plan.replacements);
  });

  // 把根目录 assets/ 原样复制到输出目录的 assets/ 下；src/static/ 的内容（.nojekyll）复制到输出根目录。
  // Windows 下递归复制默认并发过高时会在并发 mkdir 上随机抛 EPERM，限制为串行复制以保证构建稳定。
  const passthroughCopyOptions = { concurrency: 1 };
  eleventyConfig.addPassthroughCopy({ "assets": "assets", "src/static": "." }, passthroughCopyOptions);
  for (const copy of postAssetPlan.copies.values()) {
    eleventyConfig.addPassthroughCopy({
      [copy.sourcePath]: copy.destinationOutput
    }, passthroughCopyOptions);
  }

  // 日期显示过滤器：把 JS Date 或 ISO 字符串格式化为 YYYY-MM-DD，用于列表和文章页。
  eleventyConfig.addFilter("dateDisplay", (value) => {
    const date = new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  });

  // ISO 日期过滤器：给 <time datetime> 输出机器可读的 YYYY-MM-DD。
  eleventyConfig.addFilter("dateToIso", (value) => {
    return new Date(value).toISOString().slice(0, 10);
  });

  // 导航高亮过滤器：首页分页归入 Home，文章页按所属分类高亮，其余页面按栏目路径前缀匹配。
  eleventyConfig.addFilter("isNavActive", (itemUrl, currentUrl, category) => {
    if (itemUrl === "/") return currentUrl === "/" || currentUrl.startsWith("/page/");
    if (category && itemUrl === `/categories/${category}/`) return true;
    return currentUrl.startsWith(itemUrl);
  });

  // 文章所属子分类优先取自 front matter，目录名只作为旧文章兜底；文章链接优先指向父分类下的子分类页。
  eleventyConfig.addFilter("postSubcategory", (inputPath, data) => getPostSubcategory(inputPath, data));
  eleventyConfig.addFilter("postSubcategoryLabel", (inputPath, data, category) => {
    const subcategory = getPostSubcategory(inputPath, data);
    return subcategory ? getSubcategoryLabel(category, subcategory) : "";
  });
  eleventyConfig.addFilter("postCategoryUrl", (inputPath, data, category) => {
    const subcategory = getPostSubcategory(inputPath, data);
    return subcategory ? `/categories/${category}/${subcategory}/` : `/categories/${category}/`;
  });

  // front matter 的相对 cover 也要走同一套规划；正文首图已经由预处理器改写。
  eleventyConfig.addFilter("postCoverUrl", (cover, inputPath) => {
    const value = String(cover || "")
      .trim()
      .replace(/^(["'])([\s\S]*)\1$/, "$2");
    if (!value) return "";
    const plan = postAssetPlan.plans.get(resolve(inputPath || ""));
    return plan?.replacements.get(value) || value;
  });

  // 只保留 status 为 published 的文章，draft 不进入首页、归档和聚合页。
  eleventyConfig.addCollection("publishedPosts", (collectionApi) => {
    return getPublishedPosts(collectionApi);
  });

  // 从 published 文章集合派生分类列表，用于侧栏和页脚，不再硬编码。
  eleventyConfig.addCollection("categories", (collectionApi) => {
    const set = new Set();
    const posts = getPublishedPosts(collectionApi);
    for (const post of posts) {
      if (post.data.category) set.add(post.data.category);
    }
    return Array.from(set).sort();
  });

  // 分类页分页集合：父分类与目录派生的子分类都会生成页面，父分类页聚合全部下级文章。
  eleventyConfig.addCollection("categoryTree", (collectionApi) => {
    return buildCategoryTree(getPublishedPosts(collectionApi));
  });

  eleventyConfig.addCollection("categoryPages", (collectionApi) => {
    return buildCategoryPages(getPublishedPosts(collectionApi));
  });

  // 从 published 文章集合派生标签列表，用于侧栏。
  eleventyConfig.addCollection("allTags", (collectionApi) => {
    const set = new Set();
    const posts = getPublishedPosts(collectionApi);
    for (const post of posts) {
      if (Array.isArray(post.data.tags)) {
        for (const tag of post.data.tags) set.add(tag);
      }
    }
    return Array.from(set).sort();
  });

  // 按年份分组过滤器，用于归档页；输入已排序的 posts 数组，输出 [年份, 该年文章数组] 键值对数组。
  eleventyConfig.addFilter("groupByYear", (posts) => {
    const map = new Map();
    for (const post of posts) {
      const year = new Date(post.data.date).getFullYear();
      if (!map.has(year)) map.set(year, []);
      map.get(year).push(post);
    }
    return Array.from(map.entries());
  });

  // 从文章正文提取第一个段落作为列表摘要，避免要求每篇文章单独维护 front matter summary。
  // 优先匹配 Markdown 段落；文章型 HTML 直接取第一个 <p>，并把内联标签剥离成纯文本。
  eleventyConfig.addFilter("excerpt", (content, limit = 150) => {
    if (!content) return "";
    const withoutHeading = content.replace(/<!--[\s\S]*?-->/g, "").replace(/^#{1,6}\s.*$/m, "").trim();
    let match = withoutHeading.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    let text = match ? match[1] : withoutHeading.split(/\n\s*\n/)[0] || "";
    text = text.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();
    if (text.length <= limit) return text;
    return `${text.slice(0, limit).trimEnd()}…`;
  });

  // 从已渲染正文提取第一张真实图片作为首页卡片封面；代码块里的图片语法会被转义，不会误命中。
  eleventyConfig.addFilter("firstImage", firstImage);

  // 为文章正文标题补齐 id，并同步生成目录；页面标题始终由布局使用 front matter 的 title 渲染。
  // 正文 H1/H2 都只是内容标题，允许重复使用 H1，模板不强制降级，也不把它们提升为页面标题。
  eleventyConfig.addFilter("withToc", (content, pageTitle = "") => {
    if (!content) return { content: "", toc: "", hasToc: false, layoutTitleId: "post-title" };

    const headings = [];
    const usedIds = new Set();
    const html = String(content).replace(/<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/gi, (match, level, attrs, inner) => {
      const text = headingText(inner);
      if (!text) return match;

      const levelNumber = Number(level);
      const idMatch = attrs.match(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const existingId = idMatch ? idMatch[1] ?? idMatch[2] : "";
      const id = existingId || headingSlug(text, usedIds);
      const nextAttrs = existingId ? attrs : ` id="${escapeHtml(id)}"${attrs}`;
      usedIds.add(id);
      headings.push({ level: levelNumber, id, text });
      return `<h${levelNumber}${nextAttrs}>${inner}</h${levelNumber}>`;
    });

    // 页面标题默认作为目录首项，点击后回到文章顶部；正文第一项已经是同名 H1 时不重复插入。
    let layoutTitleId = "post-title";
    if (headings.length > 0) {
      let suffix = 2;
      while (usedIds.has(layoutTitleId)) {
        layoutTitleId = `post-title-${suffix}`;
        suffix += 1;
      }
      const duplicatedByBody = headings[0].level === 1 && sameHeadingText(headings[0].text, pageTitle);
      if (pageTitle && !duplicatedByBody) {
        headings.unshift({ level: 1, id: layoutTitleId, text: String(pageTitle) });
      }
    }

    return {
      content: html,
      toc: headings.length > 0 ? renderTableOfContents(headings) : "",
      hasToc: headings.length > 0,
      layoutTitleId
    };
  });

  // RSS 需要的 RFC 822 日期格式过滤器。
  eleventyConfig.addFilter("dateToRfc822", (value) => {
    return new Date(value).toUTCString();
  });

  // JSON 输出过滤器，用于搜索索引中的中文和特殊字符转义。
  eleventyConfig.addFilter("toJson", (value) => JSON.stringify(value));

  // 全局数据：特殊页受控元数据给首页 Works 区使用；当前年份给页脚版权行使用。
  eleventyConfig.addGlobalData("customPages", customPages);
  eleventyConfig.addGlobalData("currentYear", () => new Date().getFullYear());
  eleventyConfig.addGlobalData("cssVersion", cssVersion);

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "site"
    },
    templateFormats: ["md", "njk", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    passthroughFileCopy: true
  };
}
