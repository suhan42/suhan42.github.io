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
  let lightbox = null;
  let lightboxCanvas = null;
  let lightboxStage = null;
  let lightboxCloseButton = null;
  let lightboxTrigger = null;
  let lightboxSvg = null;
  let lightboxSize = null;
  let lightboxScaleOutput = null;
  let lightboxZoomOutButton = null;
  let lightboxZoomInButton = null;
  let lightboxResetButton = null;
  let lightboxScale = 1;
  let lightboxFitScale = 1;

  const LIGHTBOX_MIN_SCALE = 0.5;
  const LIGHTBOX_MAX_SCALE = 4;
  const LIGHTBOX_SCALE_STEP = 0.25;

  // 先保存原始源码；Mermaid 渲染会覆盖节点内容，主题切换时需要恢复后再重绘。
  for (const node of nodes) {
    node.dataset.mermaidSource = node.textContent;
  }

  const getSvgSize = (svg) => {
    const viewBox = svg.viewBox?.baseVal;
    if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
      return { width: viewBox.width, height: viewBox.height };
    }
    const bounds = svg.getBoundingClientRect();
    return {
      width: bounds.width || 800,
      height: bounds.height || 600
    };
  };

  const getLightboxFitScale = () => {
    const canvasStyles = getComputedStyle(lightboxCanvas);
    const horizontalPadding =
      Number.parseFloat(canvasStyles.paddingLeft) + Number.parseFloat(canvasStyles.paddingRight);
    const verticalPadding =
      Number.parseFloat(canvasStyles.paddingTop) + Number.parseFloat(canvasStyles.paddingBottom);
    const availableWidth = Math.max(0, lightboxCanvas.clientWidth - horizontalPadding);
    const availableHeight = Math.max(0, lightboxCanvas.clientHeight - verticalPadding);
    const fitScale = Math.min(
      availableWidth / lightboxSize.width,
      availableHeight / lightboxSize.height
    );
    // 放大层至少提升到 1.25 倍，避免超宽图表进入预览后仍保持原字号；最多放大到 2 倍，防止小图被无限拉伸。
    return Math.min(2, Math.max(1.25, fitScale));
  };

  const applyLightboxScale = (nextScale, { preserveView = false } = {}) => {
    if (!lightbox?.open || !lightboxSvg || !lightboxSize) return;
    const previousScrollWidth = Math.max(lightboxCanvas.scrollWidth, 1);
    const previousScrollHeight = Math.max(lightboxCanvas.scrollHeight, 1);
    const centerX =
      (lightboxCanvas.scrollLeft + lightboxCanvas.clientWidth / 2) / previousScrollWidth;
    const centerY =
      (lightboxCanvas.scrollTop + lightboxCanvas.clientHeight / 2) / previousScrollHeight;

    lightboxScale = Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, nextScale));
    const scale = lightboxScale;
    lightboxSvg.setAttribute("width", String(Math.round(lightboxSize.width * scale)));
    lightboxSvg.setAttribute("height", String(Math.round(lightboxSize.height * scale)));
    lightboxSvg.style.maxWidth = "none";
    lightboxScaleOutput.textContent = `${Math.round(scale * 100)}%`;

    if (preserveView) {
      // 缩放时保持当前视野中心，避免大图在每次加号或减号后跳回左上角。
      lightboxCanvas.scrollLeft = Math.max(
        0,
        centerX * lightboxCanvas.scrollWidth - lightboxCanvas.clientWidth / 2
      );
      lightboxCanvas.scrollTop = Math.max(
        0,
        centerY * lightboxCanvas.scrollHeight - lightboxCanvas.clientHeight / 2
      );
    } else {
      lightboxCanvas.scrollTop = 0;
      lightboxCanvas.scrollLeft = 0;
    }
  };

  const fitLightboxDiagram = ({ preserveView = false } = {}) => {
    if (!lightbox?.open || !lightboxSvg || !lightboxSize) return;
    const previousFitScale = lightboxFitScale;
    lightboxFitScale = getLightboxFitScale();
    const keepManualScale =
      preserveView && Math.abs(lightboxScale - previousFitScale) > 0.001;
    applyLightboxScale(keepManualScale ? lightboxScale : lightboxFitScale, { preserveView });
  };

  const changeLightboxScale = (delta) => {
    applyLightboxScale(lightboxScale + delta, { preserveView: true });
  };

  const resetLightboxScale = () => {
    applyLightboxScale(lightboxFitScale);
  };

  const ensureLightbox = () => {
    if (lightbox) return lightbox;

    lightbox = document.createElement("dialog");
    lightbox.className = "mermaid-lightbox";
    lightbox.setAttribute("aria-labelledby", "mermaid-lightbox-title");
    lightbox.innerHTML = `
      <div class="mermaid-lightbox-header">
        <p class="mermaid-lightbox-title" id="mermaid-lightbox-title">Mermaid 图表预览 <span class="mermaid-lightbox-hint">可缩放与滚动</span></p>
        <button class="mermaid-lightbox-close" type="button" aria-label="关闭图表预览">
          <span class="bi bi-x-lg" aria-hidden="true"></span>
        </button>
      </div>
      <div class="mermaid-lightbox-canvas">
        <div class="mermaid-lightbox-stage"></div>
      </div>
      <div class="mermaid-lightbox-toolbar" role="group" aria-label="图表缩放">
        <button class="mermaid-lightbox-zoom" type="button" data-mermaid-zoom-out aria-label="缩小图表" title="缩小图表">
          <span class="bi bi-dash-lg" aria-hidden="true"></span>
        </button>
        <output class="mermaid-lightbox-scale" aria-label="当前缩放比例" aria-live="polite">100%</output>
        <button class="mermaid-lightbox-zoom" type="button" data-mermaid-zoom-in aria-label="放大图表" title="放大图表">
          <span class="bi bi-plus-lg" aria-hidden="true"></span>
        </button>
        <button class="mermaid-lightbox-fit" type="button" data-mermaid-zoom-reset title="适应窗口">适应</button>
      </div>
    `;
    document.body.append(lightbox);

    lightboxCanvas = lightbox.querySelector(".mermaid-lightbox-canvas");
    lightboxStage = lightbox.querySelector(".mermaid-lightbox-stage");
    lightboxCloseButton = lightbox.querySelector(".mermaid-lightbox-close");
    lightboxScaleOutput = lightbox.querySelector(".mermaid-lightbox-scale");
    lightboxZoomOutButton = lightbox.querySelector("[data-mermaid-zoom-out]");
    lightboxZoomInButton = lightbox.querySelector("[data-mermaid-zoom-in]");
    lightboxResetButton = lightbox.querySelector("[data-mermaid-zoom-reset]");

    lightboxCloseButton.addEventListener("click", () => lightbox.close());
    lightboxZoomOutButton.addEventListener("click", () => changeLightboxScale(-LIGHTBOX_SCALE_STEP));
    lightboxZoomInButton.addEventListener("click", () => changeLightboxScale(LIGHTBOX_SCALE_STEP));
    lightboxResetButton.addEventListener("click", resetLightboxScale);
    lightbox.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        changeLightboxScale(LIGHTBOX_SCALE_STEP);
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        changeLightboxScale(-LIGHTBOX_SCALE_STEP);
      } else if (event.key === "0") {
        event.preventDefault();
        resetLightboxScale();
      }
    });
    lightboxCanvas.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        // 触控板双指捏合通常以 Ctrl+wheel 上报，限定 modifier 避免劫持普通滚轮翻页。
        event.preventDefault();
        changeLightboxScale(event.deltaY < 0 ? 0.1 : -0.1);
      },
      { passive: false }
    );
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) lightbox.close();
    });
    lightbox.addEventListener("close", () => {
      document.documentElement.classList.remove("mermaid-lightbox-open");
      lightboxStage.replaceChildren();
      lightboxSvg = null;
      lightboxSize = null;
      lightboxScale = 1;
      lightboxFitScale = 1;
      const trigger = lightboxTrigger;
      lightboxTrigger = null;
      if (trigger && document.contains(trigger)) trigger.focus();
    });
    window.addEventListener("resize", () => fitLightboxDiagram({ preserveView: true }));
    return lightbox;
  };

  const openLightbox = (node) => {
    if (node.getAttribute("data-mermaid-ready") !== "true") return;
    const sourceSvg = node.querySelector("svg");
    if (!sourceSvg) return;

    const dialog = ensureLightbox();
    if (dialog.open) return;
    lightboxTrigger = node;
    lightboxSize = getSvgSize(sourceSvg);
    lightboxSvg = sourceSvg.cloneNode(true);
    lightboxStage.replaceChildren(lightboxSvg);
    document.documentElement.classList.add("mermaid-lightbox-open");
    dialog.showModal();
    fitLightboxDiagram();
    lightboxCloseButton.focus();
  };

  // 图表渲染成功后再暴露按钮语义，避免运行时失败时仍向键盘和读屏用户承诺可放大。
  for (const node of nodes) {
    node.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      openLightbox(node);
    });
    node.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openLightbox(node);
    });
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
      if (lightbox?.open) lightbox.close();
      configure();
      for (const node of nodes) {
        node.removeAttribute("data-processed");
        node.removeAttribute("data-mermaid-ready");
        node.removeAttribute("role");
        node.removeAttribute("aria-haspopup");
        node.removeAttribute("aria-label");
        node.removeAttribute("title");
        node.textContent = node.dataset.mermaidSource;
      }
      await mermaid.run({ nodes, suppressErrors: true });
      for (const node of nodes) {
        node.setAttribute("data-mermaid-ready", "true");
        if (!node.querySelector("svg")) continue;
        node.setAttribute("role", "button");
        node.setAttribute("aria-haspopup", "dialog");
        node.setAttribute("aria-label", "放大查看 Mermaid 图表");
        node.setAttribute("title", "点击放大查看");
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
