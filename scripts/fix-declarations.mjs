/**
 * tsc 只产出一套 ESM 声明, 相对导入没有扩展名:
 * - ESM 消费方在 node16/nodenext + skipLibCheck:false 下会报 TS2834, 所以给 specifier 补 .js
 * - CJS 消费方需要 .d.cts 声明链, 所以每个 .d.ts 生成一份 .d.cts, specifier 指向 .cjs
 * 注意: 有的 specifier 指向目录(如 ./core/schema -> core/schema/index.d.ts), 必须补成 /index.js。
 * 必须在 tsc 生成声明之后、npm pack 之前运行。
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const DIST_DIR = "dist";
/** 匹配 `from "./x"` 与 `import("./x")` 里的相对 specifier */
const RELATIVE_SPECIFIER = /((?:from|import)\s*\(?\s*)(["'])(\.[^"']*)\2/g;
const HAS_EXTENSION = /\.(?:js|mjs|cjs|json)$/;

function collectDeclarationFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectDeclarationFiles(fullPath));
    } else if (entry.name.endsWith(".d.ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

/** 把无扩展名的相对 specifier 解析到真实声明文件, 返回补好扩展名的写法 */
function resolveSpecifiers(fromFile, specifier) {
  if (HAS_EXTENSION.test(specifier)) {
    return null;
  }
  const base = resolve(dirname(fromFile), specifier);
  if (existsSync(`${base}.d.ts`)) {
    return { esm: `${specifier}.js`, cjs: `${specifier}.cjs` };
  }
  if (existsSync(join(base, "index.d.ts"))) {
    return { esm: `${specifier}/index.js`, cjs: `${specifier}/index.cjs` };
  }
  throw new Error(`${fromFile} 引用的 ${specifier} 无法解析到 .d.ts 或 index.d.ts`);
}

function rewriteSpecifiers(fromFile, content, format) {
  return content.replace(RELATIVE_SPECIFIER, (match, prefix, quote, specifier) => {
    // 幂等: 重复运行时, 已带 .js 的写法在生成 .d.cts 时要换回 .cjs, 反之亦然
    if (format === "cjs" && specifier.endsWith(".js")) {
      return `${prefix}${quote}${specifier.slice(0, -3)}.cjs${quote}`;
    }
    if (format === "esm" && specifier.endsWith(".cjs")) {
      return `${prefix}${quote}${specifier.slice(0, -4)}.js${quote}`;
    }

    const resolved = resolveSpecifiers(fromFile, specifier);
    if (!resolved) {
      return match;
    }
    return `${prefix}${quote}${format === "cjs" ? resolved.cjs : resolved.esm}${quote}`;
  });
}

const declarationFiles = collectDeclarationFiles(DIST_DIR);
for (const file of declarationFiles) {
  const source = readFileSync(file, "utf8");
  writeFileSync(file, rewriteSpecifiers(file, source, "esm"));
  writeFileSync(file.replace(/\.d\.ts$/, ".d.cts"), rewriteSpecifiers(file, source, "cjs"));
}

console.log(`声明文件已处理: ${declarationFiles.length} 个 .d.ts + ${declarationFiles.length} 个 .d.cts`);
