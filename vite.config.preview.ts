import react from "@vitejs/plugin-react";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  root: "./preview",
  base: "/antd-import-export/",
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      // 引用 dist 而不是 src: 示例页验证的就是发布出去的形态
      "antd-import-export": resolve(__dirname, "./dist/index.mjs"),
    },
  },
  build: {
    // 默认输出到仓库 dist-preview; 部署时用 PREVIEW_OUT_DIR 覆盖
    outDir: process.env.PREVIEW_OUT_DIR ?? resolve(__dirname, "dist-preview"),
    // outDir 在 root 之外, 不显式开启时 vite 不会清理, 历史产物会一直堆积
    emptyOutDir: true,
  },
});
