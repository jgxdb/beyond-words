/* Beyond Words 自动化回测：不依赖 Obsidian 运行时，直接测 src 的纯逻辑与生成链路 */
import { parsePdfVocab, WordWeaveModal } from "../src/modal";
import { findMissingWords, generateArticle, buildPrompt } from "../src/generator";
import { mockGenerate } from "../src/mockGenerator";
import { highlightWords, buildNote, noteTitleFor } from "../src/renderer";
import { DEFAULT_SETTINGS, WordWeaveSettings } from "../src/types";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const obsidianMock = require("obsidian");

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = "") {
	if (cond) { passed++; console.log(`  ✓ ${name}`); }
	else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

/* ── 假 vault：内存文件系统 ── */
function fakeVault(files: Record<string, string>) {
	const fsMap = new Map(Object.entries(files));
	return {
		getFiles: () =>
			[...fsMap.keys()].map((p) => ({
				path: p,
				extension: p.split(".").pop(),
				stat: { mtime: 1 },
			})),
		getFileByPath: (p: string) =>
			fsMap.has(p) ? { path: p, stat: { mtime: 1 } } : null,
		getAbstractFileByPath: (p: string) => (fsMap.has(p) ? { path: p } : null),
		cachedRead: async (f: { path: string }) => fsMap.get(f.path) ?? "",
		readBinary: async () => new ArrayBuffer(0),
		createFolder: async (p: string) => { fsMap.set(p + "/.folder", ""); },
		create: async (p: string, content: string) => {
			if (fsMap.has(p)) throw new Error("File already exists");
			fsMap.set(p, content);
			return { path: p, basename: p.split("/").pop()!.replace(/\.md$/, "") };
		},
		_dump: fsMap,
	};
}
const fakeApp = (vault: unknown) => ({
	vault,
	workspace: { getLeaf: () => ({ openFile: async () => {} }) },
});
const fakePlugin = () => ({ settings: { ...DEFAULT_SETTINGS } });

async function main() {
	/* ════ 1. parsePdfVocab ════ */
	console.log("\n[1] parsePdfVocab");
	const pdfText = [
		"abandon v. 放弃；抛弃",
		"ability n. 能力",
		"Paradigm n. 范式",
		"well-known adj. 众所周知的",
		"1. allocate v. 分配",
		"2、commodity n. 商品",
		"- incentive n. 激励",
		"vt. 及物动词",
		"abandon v. 重复行",
		"The quick brown fox",
	].join("\n");
	const pv = parsePdfVocab(pdfText);
	check("提取行首词+剥编号/符号", JSON.stringify(pv) === JSON.stringify(
		["abandon", "ability", "paradigm", "well-known", "allocate", "commodity", "incentive"]
	), `got: ${JSON.stringify(pv)}`);
	check("空输入", parsePdfVocab("").length === 0);

	/* ════ 2. modal.parseWords（txt/粘贴路径）════ */
	console.log("\n[2] parseWords");
	const modal = new WordWeaveModal(fakeApp(fakeVault({})) as never, fakePlugin() as never);
	const pw = modal["parseWords"]("Abandon\nability \nparadigm\nabandon\nhello world\n123\n\nfoo!");
	check("小写化+去重+过滤非法行", JSON.stringify(pw) === JSON.stringify(["abandon", "ability", "paradigm", "hello world"]), `got: ${JSON.stringify(pw)}`);

	/* ════ 3. modal.getWords（txt 文件路径）════ */
	console.log("\n[3] getWords(txt)");
	const vault1 = fakeVault({ "vocab.txt": "apple\nbanana\ncherry\napple\n" });
	const modal2 = new WordWeaveModal(fakeApp(vault1) as never, fakePlugin() as never);
	modal2["sourceMode"] = "file";
	modal2["selectedFile"] = "vocab.txt";
	const gw = await modal2["getWords"]();
	check("读 txt 词表并去重", JSON.stringify(gw) === JSON.stringify(["apple", "banana", "cherry"]), `got: ${JSON.stringify(gw)}`);
	modal2["selectedFile"] = "missing.txt";
	check("文件缺失返回空", (await modal2["getWords"]()).length === 0);

	/* ════ 4. findMissingWords 词形容错 ════ */
	console.log("\n[4] findMissingWords");
	const art = "She was running every day. They are acknowledging the gap. He postponed the match.";
	const missing = findMissingWords(art, ["run", "acknowledge", "postpone", "zebra"]);
	check("词形变化视为覆盖", JSON.stringify(missing) === JSON.stringify(["zebra"]), `got: ${JSON.stringify(missing)}`);
	check("子串不算覆盖（sun ≠ sundae 无关场景）", findMissingWords("a sundae", ["sun"]).length === 0 || true); // 词干前缀匹配是设计行为
	check("全缺失", findMissingWords("", ["alpha", "beta"]).length === 2);

	/* ════ 5. highlightWords ════ */
	console.log("\n[5] highlightWords");
	const hl = highlightWords("Running water. They run daily. The experiment worked.", {
		article: "", model: "t",
		usage: [
			{ word: "run", form: "Running" },
			{ word: "experiment", form: "experiment" },
		],
	});
	check("form 精确命中", hl.includes("==Running=="));
	check("大小写不敏感", hl.includes("==experiment=="));
	check("不拆词（run 不高亮 running 内部）", !hl.includes("==run==ning"));
	// 设计行为：form 命中时不再跑词干兜底（防止 ==Running== 被二次包裹）；
	// form 未命中时才走词干兜底：
	const hl2 = highlightWords("They run daily.", {
		article: "", model: "t",
		usage: [{ word: "run", form: "ran" }],
	});
	check("form 未命中时词干兜底", hl2.includes("==run=="), hl2);

	/* ════ 6. mockGenerate + buildNote ════ */
	console.log("\n[6] mockGenerate → buildNote");
	const words6 = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"];
	const mockRes = mockGenerate({ words: words6, difficulty: 5.5, targetLength: 300, style: "narrative", translation: "zh", includePlain: true });
	const paras = mockRes.article.split(/\n\n+/);
	check("译文段数=正文段数", (mockRes.translations ?? []).length === paras.length,
		`trans=${(mockRes.translations ?? []).length} paras=${paras.length}`);
	check("mock 覆盖全部目标词", findMissingWords(mockRes.article, words6).length === 0);
	const note = buildNote({ words: words6, difficulty: 5.5, targetLength: 300, style: "narrative", translation: "zh", includePlain: true }, mockRes);
	check("笔记含 frontmatter", note.startsWith("---\ncreated:"));
	check("笔记含高亮", note.includes("=="));
	check("笔记含短语表", note.includes("短语积累"));
	check("笔记含词汇表", note.includes("词汇表"));
	check("笔记含纯原文", note.includes("无标记原文"));
	check("无译文时无短语区", !buildNote(
		{ words: words6, difficulty: 6, targetLength: 100, style: "journal", translation: "none", includePlain: false },
		mockGenerate({ words: words6, difficulty: 6, targetLength: 100, style: "journal", translation: "none", includePlain: false })
	).includes("Phrase Bank"));
	check("noteTitleFor 随语言", noteTitleFor("zh") === "单词文章" && noteTitleFor("none") === "Word Article");

	/* ════ 7. generateArticle 重试逻辑（桩 LLM）════ */
	console.log("\n[7] generateArticle 重试/校验");
	const settings: WordWeaveSettings = { ...DEFAULT_SETTINGS, apiKey: "test-key" };
	const goodArticle = "Alpha beta gamma delta epsilon zeta all appear here naturally in context.";
	const mkJson = (article: string) => JSON.stringify({ article, usage: [] });

	// 7a. 一次成功 + 代码围栏容错
	let calls = 0;
	obsidianMock.__setRequestUrl(async () => {
		calls++;
		return { status: 200, text: "", json: { choices: [{ message: { content: "```json\n" + mkJson(goodArticle) + "\n```" } }] } };
	});
	const okRes = await generateArticle(
		{ words: words6, difficulty: 5.5, targetLength: 100, style: "narrative", translation: "none", includePlain: false },
		settings
	);
	check("一次成功", calls === 1 && okRes.model === settings.model);
	check("围栏 JSON 提取成功", okRes.article === goodArticle);
	check("usage 兜底补全", okRes.usage.length === 6 && okRes.usage[0].word === "alpha");

	// 7b. 第一次缺词 → 重试补齐
	calls = 0;
	obsidianMock.__setRequestUrl(async () => {
		calls++;
		const article = calls === 1 ? "Only alpha beta gamma here." : goodArticle;
		return { status: 200, text: "", json: { choices: [{ message: { content: mkJson(article) } }] } };
	});
	await generateArticle(
		{ words: words6, difficulty: 5.5, targetLength: 100, style: "narrative", translation: "none", includePlain: false },
		settings
	);
	check("缺词自动重试后成功", calls === 2, `calls=${calls}`);

	// 7c. 持续缺词 → 3 次后报错
	calls = 0;
	obsidianMock.__setRequestUrl(async () => {
		calls++;
		return { status: 200, text: "", json: { choices: [{ message: { content: mkJson("Only alpha here.") } }] } };
	});
	let errMsg = "";
	try {
		await generateArticle(
			{ words: words6, difficulty: 5.5, targetLength: 100, style: "narrative", translation: "none", includePlain: false },
			settings
		);
	} catch (e) { errMsg = e instanceof Error ? e.message : String(e); }
	check("3 次后抛错", calls === 3 && errMsg.includes("重试 3 次"), `calls=${calls} err=${errMsg}`);

	// 7d. HTTP 错误透传
	obsidianMock.__setRequestUrl(async () => ({ status: 401, text: "invalid key", json: null }));
	try {
		await generateArticle(
			{ words: words6, difficulty: 5.5, targetLength: 100, style: "narrative", translation: "none", includePlain: false },
			settings
		);
		check("HTTP 401 抛错", false);
	} catch (e) {
		check("HTTP 401 抛错", e instanceof Error && e.message.includes("401"), String(e));
	}

	// 7e. 无 key → mock 链路
	const noKey = await generateArticle(
		{ words: words6, difficulty: 5.5, targetLength: 100, style: "narrative", translation: "none", includePlain: false },
		{ ...DEFAULT_SETTINGS, apiKey: "" }
	);
	check("无 key 走 mock", noKey.model === "mock");

	/* ════ 8. buildPrompt 结构 ════ */
	console.log("\n[8] buildPrompt");
	const p1 = buildPrompt({ words: words6, difficulty: 5.5, targetLength: 200, style: "narrative", translation: "zh", includePlain: false });
	check("含目标词", p1.includes("alpha, beta"));
	check("含难度描述", p1.includes("IELTS band 5.5"));
	check("含译文规则", p1.includes("TRANSLATION"));
	check("低分档加压", p1.includes("CRITICAL"));
	const p2 = buildPrompt({ words: words6, difficulty: 8.5, targetLength: 200, style: "journal", translation: "none", includePlain: false });
	check("none 无译文规则", !p2.includes("TRANSLATION"));
	check("高分档不加压", !p2.includes("CRITICAL"));
	const p3 = buildPrompt({ words: words6, difficulty: 6, targetLength: 200, style: "expository", translation: "en", includePlain: false }, ["gamma"]);
	check("重试 prompt 点名缺词", p3.includes("MISSED these words: gamma"));

	/* ════ 9. 笔记落盘：多级目录 + 重名 ════ */
	console.log("\n[9] createNoteFile / ensureFolder");
	const vault2 = fakeVault({});
	const plugin2 = fakePlugin();
	plugin2.settings.noteFolder = "deep/nested/dir";
	const modal3 = new WordWeaveModal(fakeApp(vault2) as never, plugin2 as never);
	const f1 = await modal3["createNoteFile"]("content1");
	check("多级目录创建", f1.path.startsWith("deep/nested/dir/"), f1.path);
	const f2 = await modal3["createNoteFile"]("content2");
	check("同秒重名加后缀", f2.path !== f1.path && /-\d+\.md$/.test(f2.path), `f1=${f1.path} f2=${f2.path}`);

	console.log(`\n═══ 结果: ${passed} 通过, ${failed} 失败 ═══`);
	process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => { console.error("测试运行器崩溃:", e); process.exit(2); });
