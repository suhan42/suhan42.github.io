// 验证输出状态工具：为脚本结果提供统一的 ✅ / ❌ 前缀，便于在终端中快速区分通过与失败。

export function reportTestSuccess(message) {
  console.log(`✅ ${message}`);
}

// 供依赖断言抛错的测试注册；进程以非零状态退出时补一条 ❌，同时保留 Node 原始错误信息。
export function reportTestFailureOnNonZeroExit(label) {
  process.on("exit", (code) => {
    if (code !== 0) console.error(`❌ ${label}失败`);
  });
}
