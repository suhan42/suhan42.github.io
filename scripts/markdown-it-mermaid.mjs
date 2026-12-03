// 将 mermaid 代码块渲染为客户端图表容器，避免 Shiki 把图形源码当普通代码高亮。
// 其他语言的 fence 继续走 markdown-it 默认规则，保留现有 Shiki 高亮行为。
export default function markdownItMermaid(md) {
  const defaultFence = md.renderer.rules.fence;

  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const language = (token.info || "").trim().split(/\s+/)[0].toLowerCase();

    if (language !== "mermaid") {
      return defaultFence
        ? defaultFence(tokens, idx, options, env, self)
        : self.renderToken(tokens, idx, options);
    }

    // 归一化缩进和行尾空白，避免生成的 HTML 触发 git diff --check；Mermaid 语法本身不依赖这些空白。
    const source = token.content
      .replace(/^[ \t]+/gm, (indent) => indent.replace(/\t/g, "    "))
      .replace(/[ \t]+$/gm, "")
      .replace(/\n$/, "");
    // data-processed="skip" 让 Mermaid 的 startOnLoad 自动渲染跳过，统一交给 assets/js/mermaid.js 初始化。
    return `<div class="mermaid-figure"><pre class="mermaid" data-processed="skip" tabindex="0">${md.utils.escapeHtml(source)}</pre></div>\n`;
  };
}
