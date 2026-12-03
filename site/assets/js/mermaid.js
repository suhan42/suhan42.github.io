// Mermaid 图表渲染：只在页面存在 .mermaid 时按需加载本地运行时，普通页面不下载图表库。
// 构建期把代码块标记为 .mermaid；这里负责主题初始化、批量渲染和主题切换后的重绘。
(function initMermaidDiagrams() {
  "use strict";

  const nodes = Array.from(document.querySelectorAll(".mermaid"));
  if (nodes.length === 0) return;

  const themeConfigElement = document.getElementById("theme-config");
  let themeConfig = [];
  try {
    themeConfig = themeConfigElement ? JSON.parse(themeConfigElement.textContent) : [];
  } catch (error) {
    themeConfig = [];
  }

  const getScheme = () => {
    const current = document.documentElement.dataset.theme;
    return themeConfig.find((item) => item.id === current)?.scheme || "dark";
  };

  let mermaid = null;
  let rendering = false;
  let rerenderPending = false;
  let currentScheme = getScheme();

  // 先保存原始源码；Mermaid 渲染会覆盖节点内容，主题切换时需要恢复后再重绘。
  for (const node of nodes) {
    node.dataset.mermaidSource = node.textContent;
  }

  const configure = () => {
    currentScheme = getScheme();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: currentScheme === "dark" ? "dark" : "default",
      fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans SC", sans-serif',
      flowchart: { useMaxWidth: false },
      sequence: { useMaxWidth: false },
      gantt: { useMaxWidth: false },
      class: { useMaxWidth: false },
      state: { useMaxWidth: false },
      er: { useMaxWidth: false },
      journey: { useMaxWidth: false },
      pie: { useMaxWidth: false },
      mindmap: { useMaxWidth: false },
      timeline: { useMaxWidth: false },
      quadrantChart: { useMaxWidth: false },
      gitGraph: { useMaxWidth: false },
      requirement: { useMaxWidth: false },
      xychart: { useMaxWidth: false }
    });
  };

  const render = async () => {
    if (rendering) {
      rerenderPending = true;
      return;
    }

    rendering = true;
    try {
      configure();
      for (const node of nodes) {
        node.removeAttribute("data-processed");
        node.removeAttribute("data-mermaid-ready");
        node.textContent = node.dataset.mermaidSource;
      }
      await mermaid.run({ nodes, suppressErrors: true });
      for (const node of nodes) {
        node.setAttribute("data-mermaid-ready", "true");
      }
    } catch (error) {
      console.error("Mermaid 图表渲染失败：", error);
    } finally {
      rendering = false;
      if (rerenderPending) {
        rerenderPending = false;
        render();
      }
    }
  };

  const load = async () => {
    try {
      const module = await import("/assets/vendor/mermaid/mermaid.esm.min.mjs");
      mermaid = module.default || module;
      // 先注册主题观察器再首次渲染，避免初始化期间切主题后不再重绘。
      new MutationObserver(() => {
        const nextScheme = getScheme();
        if (nextScheme === currentScheme) return;
        currentScheme = nextScheme;
        render();
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"]
      });
      await render();
    } catch (error) {
      console.error("Mermaid 运行时加载失败：", error);
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load, { once: true });
  } else {
    load();
  }
})();
