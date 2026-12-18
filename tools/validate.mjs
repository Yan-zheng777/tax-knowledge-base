#!/usr/bin/env node
/* 涉税犯罪侦查知识库 · 本地自检脚本（零依赖）
 * 用法：node tools/validate.mjs */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const errors = [];
const warnings = [];
const fail = (m) => errors.push(m);

const indexFile = path.join(ROOT, "index.html");
const html = fs.readFileSync(indexFile, "utf8");

/* 1. 抽取并编译全部内联脚本（只编译、不执行） */
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
if (!scripts.length) fail("index.html 中未找到任何 <script>");
scripts.forEach((code, i) => {
  try {
    new vm.Script(code, { filename: `index.html#script${i + 1}` });
  } catch (e) {
    fail(`第 ${i + 1} 个内联脚本语法错误：${e.message}`);
  }
});
console.log(`内联脚本：${scripts.length} 个，语法检查完成`);

/* 2. 执行数据脚本，核验知识条目 */
const appIndex = scripts.findIndex((code) => /function\s+openDrawer/.test(code));
const dataScripts = scripts.slice(0, appIndex >= 0 ? appIndex : scripts.length);
const sandbox = { window: {}, console };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
for (const code of dataScripts) {
  try {
    new vm.Script(code).runInContext(sandbox, { timeout: 5000 });
  } catch (e) {
    fail(`数据脚本执行失败：${e.message}`);
  }
}
const kb = sandbox.window.KB || [];
const meta = sandbox.window.KB_META || {};
const table = sandbox.window.KB_TABLE || {};
if (!kb.length) fail("KB 条目为空");
if (meta.version !== "v3.0") warnings.push(`KB_META.version = ${meta.version}（期望 v3.0）`);

const ids = new Set();
const required = ["id", "crime", "title", "summary", "body", "tags", "cat", "source"];
for (const e of kb) {
  if (!e || typeof e !== "object") { fail("存在非对象条目"); continue; }
  if (ids.has(e.id)) fail(`重复条目编号：${e.id}`);
  ids.add(e.id);
  for (const k of required) {
    if (e[k] === undefined || e[k] === null) fail(`${e.id} 缺少字段 ${k}`);
  }
  if (!Array.isArray(e.tags) || !e.tags.length) fail(`${e.id} tags 为空或非数组`);
  const src = e.source || {};
  if (!src.name) fail(`${e.id} 来源名称为空`);
  if (src.url && !/^https?:\/\//.test(src.url)) fail(`${e.id} 来源链接协议异常：${src.url}`);
  if (e.id && e.cat && !["法条原文", "司法解释", "典型案例", "新型手段", "取证指引", "行刑边界"].includes(e.cat)) {
    fail(`${e.id} 分类不在预期集合：${e.cat}`);
  }
}
const tableRows = Array.isArray(table.rows) ? table.rows.length : (Array.isArray(table) ? table.length : 0);
console.log(`知识条目：${kb.length} 条（唯一编号 ${ids.size}）；速查表：${tableRows} 行；版本：${meta.version || "?"} / ${meta.built || "?"}`);

/* 3. 资源与清单 */
for (const f of ["index.html", "404.html", "manifest.webmanifest", "sw.js", "og.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"]) {
  if (!fs.existsSync(path.join(ROOT, f))) fail(`缺少文件：${f}`);
}
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  if (!manifest.name || !manifest.start_url || !manifest.icons || !manifest.icons.length) fail("manifest.webmanifest 关键字段缺失");
  for (const ic of manifest.icons || []) {
    if (!fs.existsSync(path.join(ROOT, ic.src))) fail(`manifest 引用的图标不存在：${ic.src}`);
  }
} catch (e) {
  fail(`manifest.webmanifest 解析失败：${e.message}`);
}
try {
  new vm.Script(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), { filename: "sw.js" });
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const m = sw.match(/var\s+CACHE\s*=\s*"([^"]+)"/);
  if (!m) fail("sw.js 未定义 CACHE 版本");
  const assetBlock = sw.match(/var\s+ASSETS\s*=\s*\[([\s\S]*?)\];/);
  if (assetBlock) {
    const assets = [...assetBlock[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    for (const a of assets) {
      if (a === "./") continue;
      const p = path.join(ROOT, a.replace(/^\.\//, ""));
      if (!fs.existsSync(p)) fail(`sw.js 预缓存资源不存在：${a}`);
    }
  }
  console.log(`Service Worker：${m ? m[1] : "?"}`);
} catch (e) {
  fail(`sw.js 语法错误：${e.message}`);
}

/* 4. 404 页面与响应头 */
const page404 = fs.readFileSync(path.join(ROOT, "404.html"), "utf8");
if (/href="\/"/.test(page404)) fail("404.html 仍包含绝对链接 href=\"/\"");
const headers = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
if (!/manifest-src/.test(headers)) warnings.push("_headers CSP 未声明 manifest-src");

/* 5. 结果 */
if (warnings.length) {
  console.log("提示：");
  warnings.forEach((w) => console.log("  - " + w));
}
if (errors.length) {
  console.error("校验失败：");
  errors.forEach((e) => console.error("  - " + e));
  process.exit(1);
}
console.log("全部校验通过 ✓");
