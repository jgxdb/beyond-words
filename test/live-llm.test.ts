/* 真实 LLM 端到端评定：读库内 data.json 的 API 配置，跑一遍 generateArticle 全流程 */
import { generateArticle, findMissingWords } from "../src/generator";
import { buildNote } from "../src/renderer";
import * as fs from "fs";

async function main() {
	const dataPath = process.argv[2] ?? process.env.WW_DATA_JSON;
	if (!dataPath) { console.error("usage: live-llm <data.json path>"); process.exit(2); }
	const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
	const settings = {
		apiKey: data.apiKey ?? "",
		baseUrl: data.baseUrl ?? "https://api.deepseek.com/v1",
		model: data.model ?? "deepseek-chat",
		mockMode: false,
		noteFolder: "BeyondWords",
	};
	if (!settings.apiKey) { console.error("data.json 里没有 apiKey"); process.exit(2); }
	console.log(`端点: ${settings.baseUrl} | 模型: ${settings.model} | key: ${settings.apiKey.slice(0, 6)}…`);

	const words = ["resilient", "commute", "frugal", "deadline", "improvise", "landlord"];
	const opts = { words, difficulty: 5.5, targetLength: 150, style: "narrative" as const, translation: "zh" as const, includePlain: true };

	const t0 = Date.now();
	const result = await generateArticle(opts, settings, (s) => console.log(`  [状态] ${s}`));
	const secs = ((Date.now() - t0) / 1000).toFixed(1);

	const paras = result.article.split(/\n\n+/);
	const wordCount = result.article.split(/\s+/).length;
	const missing = findMissingWords(result.article, words);
	const transCount = (result.translations ?? []).length;

	console.log("\n═══ 评定指标 ═══");
	console.log(`耗时: ${secs}s`);
	console.log(`目标词覆盖: ${words.length - missing.length}/${words.length}${missing.length ? " 缺: " + missing.join(",") : ""}`);
	console.log(`文章长度: ${wordCount} 词（目标 150，容差 110~210）${wordCount >= 110 && wordCount <= 210 ? " ✓" : " ✗"}`);
	console.log(`段落数: ${paras.length} | 译文数: ${transCount} ${paras.length === transCount ? "✓" : "✗"}`);
	console.log(`短语数: ${(result.phrases ?? []).length}（要求 5~10）`);
	console.log(`usage 词形映射: ${result.usage.map((u) => `${u.word}→${u.form}`).join(", ")}`);

	const note = buildNote(opts, result);
	console.log(`笔记构建: ${note.length} 字符, 含译文块=${note.includes("> 🌐")}, 含短语表=${note.includes("短语积累")}`);

	console.log("\n═══ 文章前 500 字符 ═══");
	console.log(result.article.slice(0, 500));
	console.log("\n═══ 第一段译文 ═══");
	console.log(result.translations?.[0] ?? "(无)");
	console.log("\n═══ 短语表 ═══");
	(result.phrases ?? []).forEach((p) => console.log(`  - ${p.phrase}: ${p.meaning}`));
}

main().catch((e) => { console.error("LIVE 测试失败:", e instanceof Error ? e.message : e); process.exit(1); });
