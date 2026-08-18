/* Word Weave - 零构建直装版（与 src/*.ts 逻辑一致；改 TS 后请用 npm run build 重新生成本文件） */
"use strict";

const obsidian = require("obsidian");
const { Plugin, Modal, Notice, Setting, PluginSettingTab, normalizePath, loadPdfJs } = obsidian;

/* ═══════════════ types.ts · 默认设置 ═══════════════ */

const DEFAULT_SETTINGS = {
	apiKey: "",
	baseUrl: "https://api.deepseek.com/v1",
	model: "deepseek-chat",
	mockMode: false,
	noteFolder: "WordWeave",
};

/* ═══════════════ mockGenerator.ts · 假数据 ═══════════════ */

/** mock 只分三档，真实难度控制由 LLM prompt 里的雅思分数描述负责 */
function tierOf(band) {
	return band <= 5 ? "low" : band <= 7 ? "mid" : "high";
}

const OPENERS = {
	low: ["Last Sunday,", "This morning,", "Yesterday,"],
	mid: ["When I look back on my college years,", "In today's fast-paced society,"],
	high: ["Against the backdrop of rapid globalisation,", "What began as a modest experiment eventually revealed that"],
};

const CONNECTORS = {
	low: ["and", "but", "so", "because"],
	mid: ["however", "as a result", "in addition", "although"],
	high: ["consequently", "moreover", "nevertheless", "in contrast"],
};

const VERB_FRAMES = [
	(w) => `people began to ${w} the old system`,
	(w) => `she tried to ${w} every detail before dawn`,
	(w) => `the team had to ${w} the results twice`,
	(w) => `nobody expected him to ${w} so quickly`,
];

const NOUN_FRAMES = [
	(w) => `the ${w} caught everyone's attention`,
	(w) => `a single ${w} changed the whole plan`,
	(w) => `without a proper ${w}, nothing could move forward`,
	(w) => `the importance of ${w} became impossible to ignore`,
];

const CLOSERS = [
	"Looking back, the lesson was simple: small words, used well, carry real weight.",
	"In the end, what mattered was not talent but steady, daily practice.",
	"And that, more than anything, is why the story is worth retelling.",
];

function pick(arr, i) {
	return arr[i % arr.length];
}

/** 模拟词形变化：约 1/3 概率变形，用于演示 form 映射与高亮 */
function maybeInflect(word, seed) {
	const r = seed % 3;
	if (r === 1) return word + "s";
	if (r === 2 && word.length > 3) {
		return word.endsWith("e") ? word.slice(0, -1) + "ing" : word + "ed";
	}
	return word;
}

function frameFor(word, form, i) {
	const frames = i % 2 === 0 ? NOUN_FRAMES : VERB_FRAMES;
	return pick(frames, i)(form);
}

/** mock 译文/释义占位文本：跟随用户选择的翻译语言 */
const MOCK_TEXT = {
	zh: { translate: (ws) => `（mock 译文）本段包含目标词：${ws}。`, meaning: "（mock 释义）" },
	en: { translate: (ws) => `(mock translation) Target words in this paragraph: ${ws}.`, meaning: "(mock meaning)" },
	ja: { translate: (ws) => `（mock 訳）この段落の対象単語：${ws}。`, meaning: "（mock 意味）" },
};

function mockGenerate(opts) {
	const { words, difficulty, targetLength } = opts;
	const usage = [];
	const sentences = [];

	const tier = tierOf(difficulty);
	sentences.push(`${pick(OPENERS[tier], words.length)} a quiet idea started to grow.`);

	for (let i = 0; i < words.length; i += 2) {
		const group = words.slice(i, i + 2);
		const parts = group.map((w, j) => {
			const form = maybeInflect(w, i + j);
			usage.push({ word: w, form });
			return frameFor(w, form, i + j);
		});
		const conn = pick(CONNECTORS[tier], i);
		sentences.push(
			parts.length === 2
				? `At first, ${parts[0]}, ${conn} ${parts[1]}.`
				: `At first, ${parts[0]}.`
		);
	}

	sentences.push(pick(CLOSERS, targetLength));

	const mid = Math.ceil(sentences.length / 2);
	const article =
		targetLength >= 300 && sentences.length > 6
			? sentences.slice(0, mid).join(" ") + "\n\n" + sentences.slice(mid).join(" ")
			: sentences.join(" ");

	// 选译文时演示全链路：伪译文 + 伪短语表（语言跟随用户选择）
	if (opts.translation && opts.translation !== "none") {
		const mock = MOCK_TEXT[opts.translation];
		const translations = article
			.split(/\n\n+/)
			.map((p) => mock.translate(words.filter((w) => p.toLowerCase().includes(w)).join(", ") || "-"));
		const phrases = words.slice(0, 5).map((w) => ({
			phrase: `${w} the old system`,
			meaning: mock.meaning,
		}));
		return { article, usage, model: "mock", translations, phrases };
	}

	return { article, usage, model: "mock" };
}

/* ═══════════════ generator.ts · LLM 调用与校验 ═══════════════ */

/** 雅思听力分数 → 语言难度描述。目标：该分数能听懂 ~90%，少量拉伸项（可理解输入 i+1） */
const IELTS_HINTS = {
	"4.0": "IELTS band 4.0 listener: very short simple sentences; only the most common everyday words; concrete familiar topics (family, food, daily routines); avoid subordinate clauses.",
	"4.5": "IELTS band 4.5 listener: simple sentences linked by and/but/so/because; everyday vocabulary plus a few basic school/work words.",
	"5.0": "IELTS band 5.0 listener: compound sentences; common everyday and campus/workplace vocabulary; straightforward chronological narration.",
	"5.5": "IELTS band 5.5 listener: some subordinate clauses (when, because, although); common phrasal verbs; mostly concrete topics with simple opinions.",
	"6.0": "IELTS band 6.0 listener: longer sentences with subordinate clauses; common academic vocabulary; some abstract ideas; clear paragraph structure.",
	"6.5": "IELTS band 6.5 listener: varied sentence length; semi-academic register; linking devices (however, furthermore); occasional less-common words with context clues.",
	"7.0": "IELTS band 7.0 listener: complex sentences; academic register; occasional idiomatic expressions; argumentation supported by examples.",
	"7.5": "IELTS band 7.5 listener: dense complex syntax; precise collocations; abstract discussion; natural idiomatic usage.",
	"8.0": "IELTS band 8.0 listener: near-native fluency; wide precise vocabulary; implied meaning and nuance; varied rhetorical structure.",
	"8.5": "IELTS band 8.5 listener: native-like prose; subtle tone shifts; less-common collocations; sophisticated cohesion.",
	"9.0": "IELTS band 9.0 listener: fully native-level language; rich idioms and nuance; complex argumentation; no simplification.",
};

function ieltsHint(band) {
	const key = Number(band).toFixed(1);
	return `Target audience: a listener at IELTS band ${key}. They should understand about 90% comfortably, with a few stretch items just above their level (comprehensible input i+1). ${IELTS_HINTS[key] ?? IELTS_HINTS["6.0"]}`;
}

const STYLE_HINTS = {
	narrative: "a short narrative story with characters and a clear arc",
	expository: "an expository essay explaining a phenomenon or arguing a point",
	journal: "a personal journal/diary entry, first person, reflective tone",
};

/** 译文语言 → prompt 里的语言名。en 是面向学习者的简易英语释义 */
const TRANSLATION_NAMES = {
	zh: "Simplified Chinese",
	en: "simple learner-friendly English",
	ja: "Japanese",
};

function escapeRegExp(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SYSTEM_PROMPT =
	"You are a professional writer of graded readers for adult English learners, " +
	"following the principles of comprehensible input (Krashen's i+1). " +
	"You always respond with valid JSON only.";

/** 低分档加压：研究表明 LLM 在低难度控制上最容易失败（容易写难） */
function lowBandPressure(band) {
	return band <= 5.5
		? "\nCRITICAL: Writing simply is harder than writing complexly. After drafting, re-check EVERY sentence: if it has more than one clause, split it."
		: "";
}

/** few-shot 微示例：示例比纯规则更能稳定等级控制 */
const FEW_SHOT =
	`Example of a good target-word sentence (target word: "postpone"):\n` +
	`"Because of the heavy rain, they decided to postpone the match until Friday."\n` +
	`The context (heavy rain, until Friday) lets the reader INFER what "postpone" means without a dictionary.`;

function buildPrompt(opts, missingWords = []) {
	const wordList = (missingWords.length > 0 ? missingWords : opts.words).join(", ");
	const must = missingWords.length > 0
		? `Your previous draft MISSED these words: ${wordList}. Rewrite so that EVERY one of them appears naturally, following all rules below.`
		: `Target words (ALL must appear): ${wordList}`;

	return `Write ${STYLE_HINTS[opts.style]} in English for an adult learner.

# Audience level
${ieltsHint(opts.difficulty)}

# ${must}

# Rules (in priority order)
1. COVERAGE: every target word appears at least once; inflections (plural, -ed, -ing) are allowed if the meaning stays recognizable.
2. DENSITY: at most 2 target words per sentence. Spread them across the whole article; never cram them into a list.
3. INFERABLE CONTEXT: the sentence around each target word must contain a clue to its meaning (an explanation, an example, or a cause/effect relation), so the reader learns usage from context. VARY the clue types across words; do NOT use the same pattern (e.g. comma + appositive gloss) for more than a few target words.
4. LEVEL LOCK: all NON-target vocabulary and grammar must stay at or below the audience level above. Only the target words themselves may exceed it; use simple, high-frequency words for everything else.
5. CONTENT: the topic must suit an adult reader. Simple language does not mean childish ideas.
6. LENGTH: about ${opts.targetLength} words (${opts.targetLength - 40} to ${opts.targetLength + 60}).
7. FORMAT: plain prose, no title, no bold/italic marks, no annotations on target words.
${lowBandPressure(opts.difficulty)}
${translationRules(opts.translation)}

# Technique reference
${FEW_SHOT}

# Process (do silently, then output)
1. Plan a position and context clue for each target word. 2. Write the article. 3. Verify every target word appears; fix any gap before output.

Respond with ONLY a JSON object in this exact shape:
{
  "article": "the full article text, paragraphs separated by \\n\\n",${translationShape(opts.translation)}
  "usage": [{"word": "original target word", "form": "exact inflected form as it appears in the article"}]
}
The "usage" array must contain exactly one entry per target word.${translationTail(opts.translation)}`;
}

/** 选译文时追加的规则：逐段翻译 + 提取文中值得学的高频短语 */
function translationRules(lang) {
	if (!lang || lang === "none") return "";
	const name = TRANSLATION_NAMES[lang];
	return (
		`8. TRANSLATION: translate EVERY paragraph into ${name}. Paragraphs are separated by \\n\\n; the "translations" array must contain exactly one string per paragraph, in the same order.\n` +
		`9. PHRASES: pick 5 to 10 useful, high-frequency phrases or collocations that actually appear in your article (multi-word expressions, NOT single target words, NOT one-off proper nouns). Give each a concise meaning in ${name}.`
	);
}

function translationShape(lang) {
	if (!lang || lang === "none") return "";
	return (
		`\n  "translations": ["translation of paragraph 1", "translation of paragraph 2", "..."],` +
		`\n  "phrases": [{"phrase": "exact phrase as it appears in the article", "meaning": "concise meaning"}],`
	);
}

function translationTail(lang) {
	if (!lang || lang === "none") return "";
	return ` The "translations" array length must equal the number of paragraphs in "article". The "phrases" array must contain 5 to 10 entries.`;
}

/** 词边界 + 词干容错匹配 */
function findMissingWords(article, words) {
	return words.filter((w) => {
		const stem = w.toLowerCase().replace(/[^a-z-]/g, "");
		if (stem.length < 2) return true;
		// 允许尾部变形：run→running；e 结尾词去 e 变形：acknowledge→acknowledging
		const alts = stem.endsWith("e") && stem.length > 3
			? `(?:${escapeRegExp(stem)}|${escapeRegExp(stem.slice(0, -1))})`
			: escapeRegExp(stem);
		const re = new RegExp(`\\b${alts}[a-z]*\\b`, "i");
		return !re.test(article);
	});
}

/** 从 LLM 返回文本中稳健提取 JSON（容忍代码围栏与杂质） */
function extractJson(text) {
	let t = text.trim();
	const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
	if (fence) t = fence[1].trim();
	const start = t.indexOf("{");
	const end = t.lastIndexOf("}");
	if (start === -1 || end === -1) throw new Error("LLM 返回中未找到 JSON");
	const parsed = JSON.parse(t.slice(start, end + 1));
	if (typeof parsed.article !== "string") throw new Error("LLM 返回缺少 article 字段");
	const usage = Array.isArray(parsed.usage)
		? parsed.usage
				.filter((u) => u && typeof u.word === "string")
				.map((u) => ({ word: u.word, form: String(u.form ?? u.word) }))
		: [];
	const translations = Array.isArray(parsed.translations)
		? parsed.translations.filter((x) => typeof x === "string")
		: [];
	const phrases = Array.isArray(parsed.phrases)
		? parsed.phrases
				.filter((p) => p && typeof p.phrase === "string")
				.map((p) => ({ phrase: p.phrase, meaning: String(p.meaning ?? "") }))
		: [];
	return { article: parsed.article.trim(), usage, translations, phrases };
}

const LLM_TIMEOUT_MS = 120000;

async function callLLM(settings, prompt) {
	const res = await Promise.race([
		obsidian.requestUrl({
			url: `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`,
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${settings.apiKey}`,
			},
			body: JSON.stringify({
				model: settings.model,
				messages: [
				{ role: "system", content: SYSTEM_PROMPT },
				{ role: "user", content: prompt },
			],
			// 不传 temperature：部分模型（如 Kimi K2.7）锁死 temperature=1，传了会报 400
					response_format: { type: "json_object" },
				}),
				throw: false,
			}
		),
		new Promise((_, reject) =>
			window.setTimeout(
				() => reject(new Error(`LLM 请求超时（${LLM_TIMEOUT_MS / 1000}s 无响应），请检查网络连接或更换服务商端点`)),
				LLM_TIMEOUT_MS
			)
		),
	]);

	if (res.status !== 200) {
		const detail = (res.text || "").slice(0, 300);
		throw new Error(`API 请求失败 (HTTP ${res.status}): ${detail}`);
	}
	const content = res.json?.choices?.[0]?.message?.content;
	if (!content) throw new Error("API 返回格式异常：缺少 choices[0].message.content");
	return content;
}

const MAX_ATTEMPTS = 3;

async function generateArticle(opts, settings, onStatus) {
	if (settings.mockMode || !settings.apiKey.trim()) {
		onStatus?.("使用 Mock 生成（未配置 API）…");
		await new Promise((r) => window.setTimeout(r, 600));
		return mockGenerate(opts);
	}

	let missing = [];
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		onStatus?.(attempt === 1 ? "正在生成文章…" : `缺少 ${missing.length} 个词，第 ${attempt} 次重试…`);
		const raw = await callLLM(settings, buildPrompt(opts, missing));
		const { article, usage, translations, phrases } = extractJson(raw);

		missing = findMissingWords(article, opts.words);
		if (missing.length === 0) {
			const usageMap = new Map(usage.map((u) => [u.word.toLowerCase(), u.form]));
			const fullUsage = opts.words.map((w) => ({
				word: w,
				form: usageMap.get(w.toLowerCase()) ?? w,
			}));
			return { article, usage: fullUsage, model: settings.model, translations, phrases };
		}
	}
	throw new Error(
		`重试 ${MAX_ATTEMPTS} 次后仍有 ${missing.length} 个词未覆盖：${missing.join(", ")}。\n可减少单词数量或降低难度后重试。`
	);
}

/* ═══════════════ renderer.ts · 高亮与笔记组装 ═══════════════ */

/** 把目标词（含词形变化）用 Obsidian 原生 ==高亮== 标出 */
function highlightWords(article, result) {
	let out = article;
	const entries = [...result.usage].sort((a, b) => b.form.length - a.form.length);
	const done = new Set();

	for (const { word, form } of entries) {
		const key = word.toLowerCase();
		if (done.has(key)) continue;
		done.add(key);

		const exactRe = new RegExp(`\\b(${escapeRegExp(form)})\\b`, "gi");
		if (exactRe.test(out)) {
			out = out.replace(exactRe, "==$1==");
			continue;
		}
		const stem = word.toLowerCase().replace(/[^a-z-]/g, "");
		const stemRe = new RegExp(`\\b(${escapeRegExp(stem)}[a-z]*)\\b`, "gi");
		out = out.replace(stemRe, (m) => (m.startsWith("==") ? m : `==${m}==`));
	}
	return out;
}

/* ── 笔记多语言标签：整页只出现英文 + 用户选择的翻译语言 ── */

const NOTE_LABELS = {
	zh: {
		noteTitle: "单词文章",
		infoTitle: "生成参数",
		infoLine: (band, len, n) =>
			`难度：雅思 ${band.toFixed(1)} ｜ 目标长度：${len} 词 ｜ 目标词：${n} 个`,
		sourceLabel: "生成来源：",
		phrasesHeading: "短语积累",
		phraseCol: "短语",
		meaningCol: "释义",
		vocabHeading: "词汇表",
		wordCol: "单词",
		formCol: "文中词形",
		coveredCol: "已覆盖",
		plainHeading: "无标记原文（复制用）",
	},
	en: {
		noteTitle: "Word Article",
		infoTitle: "Generation",
		infoLine: (band, len, n) =>
			`Level: IELTS ${band.toFixed(1)} | Target length: ${len} words | Target words: ${n}`,
		sourceLabel: "Source:",
		phrasesHeading: "Phrase Bank",
		phraseCol: "Phrase",
		meaningCol: "Meaning",
		vocabHeading: "Vocabulary",
		wordCol: "Word",
		formCol: "Form in text",
		coveredCol: "Covered",
		plainHeading: "Plain Text (for copying)",
	},
	ja: {
		noteTitle: "単語の文章",
		infoTitle: "生成パラメータ",
		infoLine: (band, len, n) =>
			`難易度：IELTS ${band.toFixed(1)} ｜ 目標長：${len}語 ｜ 対象単語：${n}語`,
		sourceLabel: "生成元：",
		phrasesHeading: "フレーズ集",
		phraseCol: "フレーズ",
		meaningCol: "意味",
		vocabHeading: "語彙表",
		wordCol: "単語",
		formCol: "文中の形",
		coveredCol: "出現",
		plainHeading: "マークなし原文（コピー用）",
	},
};

/** 笔记语言：选「不翻译」时整页全英文（含标签），保证全文只出现英文+所选语言 */
function noteLang(t) {
	return t === "none" || !t ? "en" : t;
}

/** 笔记文件名前缀，与笔记内标签同语言 */
function noteTitleFor(t) {
	return NOTE_LABELS[noteLang(t)].noteTitle;
}

function buildNote(opts, result) {
	const highlighted = highlightWords(result.article, result);
	const date = new Date().toISOString().slice(0, 10);
	const wordList = opts.words.map((w) => `"${w}"`).join(", ");
	const L = NOTE_LABELS[noteLang(opts.translation)];

	// 每段英文下方紧跟该段译文（引用块弱化显示，不干扰阅读原文）
	const paragraphs = highlighted.split(/\n\n+/);
	const body = paragraphs
		.map((p, i) => {
			const t = result.translations?.[i]?.trim();
			return t ? `${p}\n\n> 🌐 ${t}` : p;
		})
		.join("\n\n");

	const tableRows = result.usage
		.map((u) => {
			const covered = new RegExp(
				`\\b${escapeRegExp(u.form)}\\b|==${escapeRegExp(u.form)}==`,
				"i"
			).test(highlighted);
			return `| ${u.word} | ${u.form} | ${covered ? "✅" : "⚠️"} |`;
		})
		.join("\n");

	// 文末短语积累表：LLM 从文中提取的高频短语/搭配
	const phraseRows = (result.phrases ?? [])
		.map((p) => `| ${p.phrase.replace(/\|/g, "\\|")} | ${p.meaning.replace(/\|/g, "\\|")} |`)
		.join("\n");
	const phraseSection = phraseRows
		? `\n## ${L.phrasesHeading}\n\n| ${L.phraseCol} | ${L.meaningCol} |\n|---|---|\n${phraseRows}\n\n---\n`
		: "";

	// 可选：末尾附无标记纯原文（不含 ==高亮== 与译文，供复制到阅读/听力软件）
	const plainSection = opts.includePlain
		? `\n---\n\n## ${L.plainHeading}\n\n${result.article}\n`
		: "";

	return `---
created: ${date}
source: word-weave
model: ${result.model}
difficulty: ${opts.difficulty}
style: ${opts.style}
translation: ${opts.translation}
target_length: ${opts.targetLength}
word_count: ${opts.words.length}
words: [${wordList}]
---

# ${L.noteTitle} · ${date}

> [!info] ${L.infoTitle}
> - ${L.infoLine(opts.difficulty, opts.targetLength, opts.words.length)}
> - ${L.sourceLabel} \`${result.model}\`

${body}

---
${phraseSection}
## ${L.vocabHeading}

| ${L.wordCol} | ${L.formCol} | ${L.coveredCol} |
|---|---|---|
${tableRows}
${plainSection}`;
}

/* ═══════════════ modal.ts · 输入弹窗 ═══════════════ */

const MAX_WORDS_PER_RUN = 40;

/** 词性/杂项缩写黑名单：PDF 词表每行常是 "abandon v. 放弃…"，只取行首词并排除这些标记 */
const PDF_POS_TAGS = new Set([
	"n", "v", "vt", "vi", "adj", "adv", "ad", "prep", "conj", "pron", "num",
	"art", "aux", "int", "abbr", "pl", "sb", "sth", "us", "uk", "etc", "eg",
	"ie", "phr", "pp", "pt", "c", "u", "a", "an", "the",
]);

/** 从 PDF 提取的纯文本中抽取词表：取每行首个合法英文单词 */
function parsePdfVocab(raw) {
	const seen = new Set();
	const out = [];
	for (const line of raw.split(/\r?\n/)) {
		const clean = line.trim().replace(/^(\d+[\.、\):]?|[-•·*])\s*/, "");
		const m = clean.match(/^([A-Za-z][A-Za-z-]{1,25})(?![A-Za-z])/);
		if (!m) continue;
		const w = m[1].toLowerCase();
		if (PDF_POS_TAGS.has(w) || seen.has(w)) continue;
		seen.add(w);
		out.push(w);
	}
	return out;
}

class WordWeaveModal extends Modal {
	constructor(app, plugin) {
		super(app);
		this.plugin = plugin;
		this.sourceMode = "paste";
		this.pastedText = "";
		this.selectedFile = "";
		this.pdfCache = null;
		this.wordCount = 15;
		this.difficulty = 5.5;
		this.targetLength = 300;
		this.style = "narrative";
		this.translation = "zh";
		this.includePlain = true;
		this.busy = false;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.addClass("ww-modal");
		contentEl.createEl("h2", { text: "织词成文", cls: "ww-title" });
		contentEl.createEl("p", {
			text: "把要背的单词编成一篇文章，在语境里学会用法。",
			cls: "ww-subtitle",
		});

		// ── API 配置（状态栏 + 折叠面板）─────────────
		this.renderApiSection(contentEl);

		const allFiles = this.app.vault.getFiles();
		const txtFiles = allFiles.filter((f) => f.extension === "txt").map((f) => f.path);
		const pdfFiles = allFiles.filter((f) => f.extension === "pdf").map((f) => f.path);

		new Setting(contentEl)
			.setName("单词来源")
			.setDesc("粘贴单词，或选择库中的 txt / PDF 词表（PDF 自动提取每行首个英文单词）")
			.addDropdown((d) =>
				d
					.addOption("paste", "直接粘贴")
					.addOption("file", "库内 txt 文件")
					.addOption("pdf", "库内 PDF 文件")
					.setValue(this.sourceMode)
					.onChange((v) => {
						this.sourceMode = v;
						this.renderSourceSection(this.sourceContainer, txtFiles, pdfFiles);
						this.updateCountLabel();
					})
			);

		this.sourceContainer = contentEl.createDiv("ww-source");
		this.renderSourceSection(this.sourceContainer, txtFiles, pdfFiles);

		const countSetting = new Setting(contentEl)
			.setName("背诵数量")
			.setDesc(`取词表前 N 个词（单次最多 ${MAX_WORDS_PER_RUN} 个）`)
			.addSlider((s) =>
				s
					.setLimits(5, MAX_WORDS_PER_RUN, 1)
					.setValue(this.wordCount)
					.setDynamicTooltip()
					.onChange((v) => {
						this.wordCount = v;
						this.updateCountLabel();
					})
			);
		this.countTextEl = countSetting.descEl.createSpan(" ww-count-hint");

		const bandOptions = {};
		for (let b = 4.0; b <= 9.0; b += 0.5) {
			bandOptions[b.toFixed(1)] = `雅思 ${b.toFixed(1)}${b === 5.5 ? "（推荐）" : ""}`;
		}
		new Setting(contentEl)
			.setName("生成难度（雅思听力）")
			.setDesc("生成该分数能听懂、略难一点的文章（可理解输入 i+1）")
			.addDropdown((d) =>
				d
					.addOptions(bandOptions)
					.setValue(this.difficulty.toFixed(1))
					.onChange((v) => (this.difficulty = Number(v)))
			);

		const lengthSetting = new Setting(contentEl)
			.setName("文章长度")
			.setDesc("拖动调整目标英文词数（10 词一档），下限随背诵数量自动提高")
			.addSlider((s) => {
				this.lengthSlider = s;
				s.setLimits(this.minLength(), 800, 10)
					.setValue(this.targetLength)
					.setDynamicTooltip()
					.onChange((v) => {
						this.targetLength = v;
						this.updateLengthHint();
					});
			});
		this.lengthHintEl = lengthSetting.descEl.createSpan(" ww-count-hint");

		new Setting(contentEl)
			.setName("文体")
			.setDesc("记叙文最适合记用法，说明文更接近考试阅读")
			.addDropdown((d) =>
				d
					.addOptions({
						narrative: "记叙文 · 小故事",
						expository: "说明文 · 议论文",
						journal: "日记 · 第一人称",
					})
					.setValue(this.style)
					.onChange((v) => (this.style = v))
			);

		new Setting(contentEl)
			.setName("翻译语言")
			.setDesc("在每段英文下方给出整段译文，并在笔记末尾提取文中有学习价值的短语")
			.addDropdown((d) =>
				d
					.addOptions({
						zh: "中文（推荐）",
						en: "English · 简易释义",
						ja: "日本語",
						none: "不翻译",
					})
					.setValue(this.translation)
					.onChange((v) => (this.translation = v))
			);

		new Setting(contentEl)
			.setName("附无标记原文")
			.setDesc("笔记末尾再附一份无 ==高亮== 标记的纯英文原文，方便复制到阅读/听力软件")
			.addToggle((t) =>
				t.setValue(this.includePlain).onChange((v) => (this.includePlain = v))
			);

		this.errorEl = contentEl.createDiv("ww-error");
		this.errorEl.hide();
		this.statusEl = contentEl.createDiv("ww-status");

		const btnRow = contentEl.createDiv("ww-actions");
		this.submitBtn = btnRow.createEl("button", {
			text: "生成文章",
			cls: "mod-cta ww-submit",
		});
		this.submitBtn.addEventListener("click", () => void this.onSubmit());

		this.updateCountLabel();
		this.updateLengthConstraints();
	}

	renderSourceSection(container, txtFiles, pdfFiles) {
		container.empty();
		if (this.sourceMode === "paste") {
			const ta = container.createEl("textarea", {
				cls: "ww-textarea",
				attr: { rows: "7", placeholder: "abandon\nability\nparadigm\n…（每行一个单词）" },
			});
			ta.value = this.pastedText;
			ta.addEventListener("input", () => {
				this.pastedText = ta.value;
				this.updateCountLabel();
			});
			return;
		}

		const files = this.sourceMode === "pdf" ? pdfFiles : txtFiles;
		if (files.length === 0) {
			container.createEl("p", {
				cls: "ww-empty",
				text:
					this.sourceMode === "pdf"
						? "库里还没有 PDF 文件。把词表 PDF 复制进库后重开此窗口。"
						: "库里还没有 txt 文件。把词表（如 programmer_vocab_800.txt）复制到库根目录后重开此窗口。",
			});
			return;
		}
		new Setting(container)
			.setName("词表文件")
			.addDropdown((d) => {
				files.forEach((p) => d.addOption(p, p));
				d.setValue(this.selectedFile || files[0]);
				this.selectedFile = d.getValue();
				d.onChange((v) => {
					this.selectedFile = v;
					this.updateCountLabel();
				});
			});
	}

	/** PDF 词表提取：每页 getTextContent 拼成文本，取每行首个英文词（跳过词性缩写），去重 */
	async readPdfWords(f) {
		if (this.pdfCache && this.pdfCache.path === f.path && this.pdfCache.mtime === f.stat.mtime) {
			return this.pdfCache.words;
		}
		const pdfjs = await loadPdfJs();
		const buf = await this.app.vault.readBinary(f);
		const doc = await pdfjs.getDocument({ data: buf }).promise;
		try {
			let raw = "";
			for (let i = 1; i <= doc.numPages; i++) {
				const page = await doc.getPage(i);
				const tc = await page.getTextContent();
				raw += tc.items
					.map((it) => it.str + (it.hasEOL ? "\n" : " "))
					.join("") + "\n";
			}
			const words = parsePdfVocab(raw);
			this.pdfCache = { path: f.path, mtime: f.stat.mtime, words };
			return words;
		} finally {
			doc.destroy();
		}
	}

	parseWords(raw) {
		const seen = new Set();
		return raw
			.split(/\r?\n/)
			.map((l) => l.trim().toLowerCase())
			.filter((l) => /^[a-z][a-z -]*[a-z]$/.test(l))
			.filter((w) => (seen.has(w) ? false : (seen.add(w), true)));
	}

	async getWords() {
		if (this.sourceMode === "file" || this.sourceMode === "pdf") {
			if (!this.selectedFile) return [];
			const f = this.app.vault.getFileByPath(this.selectedFile);
			if (!f) return [];
			if (this.sourceMode === "pdf") {
				try {
					return await this.readPdfWords(f);
				} catch (e) {
					console.error("Word Weave: PDF 解析失败", e);
					new Notice("PDF 解析失败：" + (e instanceof Error ? e.message : String(e)));
					return [];
				}
			}
			return this.parseWords(await this.app.vault.cachedRead(f));
		}
		return this.parseWords(this.pastedText);
	}

	updateCountLabel() {
		if (!this.countTextEl) return;
		void this.getWords().then((words) => {
			const total = words.length;
			const n = Math.min(this.wordCount, Math.max(total, 5));
			this.countTextEl.setText(
				total > 0 ? `（已导入 ${total} 词，将使用 ${n} 词）` : "（等待输入单词…）"
			);
		});
		this.updateLengthConstraints();
	}

	/** 数量↔长度软约束：每个目标词约 10 词上下文，保证文章正常即可，下限 100、上限 800 */
	minLength() {
		return Math.min(800, Math.max(100, Math.ceil((this.wordCount * 10) / 10) * 10));
	}

	updateLengthHint() {
		if (!this.lengthHintEl) return;
		const per = Math.round(this.targetLength / Math.max(this.wordCount, 1));
		this.lengthHintEl.setText(`（${this.targetLength} 词 · 每词约 ${per} 词上下文）`);
	}

	updateLengthConstraints() {
		if (!this.lengthSlider) return;
		const min = this.minLength();
		this.lengthSlider.setLimits(min, 800, 10);
		if (this.targetLength < min) {
			this.targetLength = min;
			this.lengthSlider.setValue(min);
		}
		this.updateLengthHint();
	}

	/** 逐级创建目录（支持 a/b/c），返回规范化路径 */
	async ensureFolder(folder) {
		const norm = normalizePath(folder);
		let cur = "";
		for (const part of norm.split("/").filter(Boolean)) {
			cur = cur ? `${cur}/${part}` : part;
			if (!this.app.vault.getAbstractFileByPath(cur)) {
				await this.app.vault.createFolder(cur);
			}
		}
		return norm;
	}

	/** 生成不重名的笔记文件：时间戳精确到秒，仍冲突时追加 -2、-3… */
	async createNoteFile(content) {
		const folder = await this.ensureFolder(this.plugin.settings.noteFolder);
		const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
		const base = `${folder}/${noteTitleFor(this.translation)}-${stamp}`;
		let path = normalizePath(`${base}.md`);
		for (let i = 2; this.app.vault.getAbstractFileByPath(path); i++) {
			path = normalizePath(`${base}-${i}.md`);
		}
		return this.app.vault.create(path, content);
	}

	setBusy(busy, status = "") {
		this.busy = busy;
		this.submitBtn.disabled = busy;
		this.submitBtn.setText(busy ? "生成中…" : "生成文章");
		this.submitBtn.toggleClass("ww-loading", busy);
		this.statusEl.setText(status);
	}

	showError(msg) {
		this.errorEl.setText(msg);
		this.errorEl.show();
	}

	async onSubmit() {
		if (this.busy) return;
		this.errorEl.hide();

		const words = (await this.getWords()).slice(0, this.wordCount);
		if (words.length < 5) {
			this.showError("有效单词不足 5 个。请检查格式：每行一个英文单词。");
			return;
		}

		const opts = {
			words,
			difficulty: this.difficulty,
			targetLength: this.targetLength,
			style: this.style,
			translation: this.translation,
			includePlain: this.includePlain,
		};

		this.setBusy(true, "准备生成…");
		try {
			const result = await generateArticle(opts, this.plugin.settings, (s) =>
				this.statusEl.setText(s)
			);
			const noteContent = buildNote(opts, result);
			const file = await this.createNoteFile(noteContent);

			new Notice(`已生成：${file.basename}（${words.length} 词，${result.model}）`);
			this.close();
			await this.app.workspace.getLeaf("tab").openFile(file);
		} catch (e) {
			this.showError(e instanceof Error ? e.message : String(e));
		} finally {
			this.setBusy(false);
		}
	}

	onClose() {
		this.contentEl.empty();
	}

	/** API 状态栏：绿点=已配置 / 黄点=Mock；「配置」按钮展开服务商+Key 面板 */
	renderApiSection(container) {
		const s = this.plugin.settings;
		const box = container.createDiv("ww-api");

		const row = box.createDiv("ww-api-row");
		const dot = row.createSpan("ww-api-dot");
		const statusSpan = row.createSpan("ww-api-status");
		const toggleBtn = row.createEl("button", { text: "配置 API", cls: "ww-api-toggle" });

		const updateStatus = () => {
			const ok = !s.mockMode && s.apiKey.trim().length > 0;
			dot.toggleClass("ww-api-ok", ok);
			dot.toggleClass("ww-api-mock", !ok);
			const host = s.baseUrl.replace(/^https?:\/\//, "").split("/")[0];
			statusSpan.setText(ok ? `${s.model} · ${host}` : "未配置 API，当前使用 Mock 假数据");
		};
		updateStatus();

		const panel = box.createDiv("ww-api-panel");
		panel.hide();
		let panelOpen = false;
		toggleBtn.addEventListener("click", () => {
			panelOpen = !panelOpen;
			if (panelOpen) panel.show(); else panel.hide();
			toggleBtn.setText(panelOpen ? "收起" : "配置 API");
		});

		new Setting(panel)
			.setName("服务商")
			.setDesc("选择预设自动填充接口地址和模型；自定义请在设置页修改")
			.addDropdown((d) => {
				PROVIDER_PRESETS.forEach((p, i) => d.addOption(String(i), p.name));
				d.addOption("custom", "自定义");
				const idx = PROVIDER_PRESETS.findIndex(
					(p) => p.baseUrl === s.baseUrl && p.model === s.model
				);
				d.setValue(idx >= 0 ? String(idx) : "custom");
				d.onChange(async (v) => {
					if (v === "custom") return;
					const p = PROVIDER_PRESETS[Number(v)];
					s.baseUrl = p.baseUrl;
					s.model = p.model;
					await this.plugin.saveSettings();
					updateStatus();
				});
			});

		new Setting(panel)
			.setName("API Key")
			.setDesc("即输即存，仅保存在本库插件 data.json；需与上方服务商对应")
			.addText((t) => {
				t.inputEl.type = "password";
				t.setPlaceholder("sk-…")
					.setValue(s.apiKey)
					.onChange(async (v) => {
						s.apiKey = v.trim();
						await this.plugin.saveSettings();
						updateStatus();
					});
			});
	}
}

/* ═══════════════ settings.ts · 设置页 ═══════════════ */

/* 服务商预设：一键填充 baseUrl + model（API key 仍需填对应服务商的） */
const PROVIDER_PRESETS = [
	{ name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", note: "便宜稳定，支持 JSON 输出" },
	{ name: "Kimi（高速）", baseUrl: "https://api.kimi.com/coding/v1", model: "kimi-for-coding-highspeed", note: "实测约 45s 出文；勿选 kimi-for-coding（极慢易超时）" },
	{ name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", note: "官方端点，需可直连网络" },
];

class WordWeaveSettingTab extends PluginSettingTab {
	constructor(app, plugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display() {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl).setName("LLM API（OpenAI 兼容）").setHeading();
		containerEl.createEl("p", {
			cls: "ww-settings-hint",
			text: "未配置 API key 时自动使用内置 Mock 生成器，可先体验完整流程。推荐 DeepSeek：便宜且支持 JSON 输出。",
		});

		const presetSetting = new Setting(containerEl)
			.setName("服务商预设")
			.setDesc("一键填充 Base URL 和模型名；API Key 仍需填写对应服务商的 key。");
		for (const p of PROVIDER_PRESETS) {
			presetSetting.addButton((b) =>
				b.setButtonText(p.name).onClick(async () => {
					this.plugin.settings.baseUrl = p.baseUrl;
					this.plugin.settings.model = p.model;
					await this.plugin.saveSettings();
					this.display(); // 刷新输入框显示
				})
			);
		}
		containerEl.createEl("p", {
			cls: "ww-settings-hint",
			text: "预设说明：" + PROVIDER_PRESETS.map((p) => `${p.name} — ${p.note}`).join("；"),
		});

		new Setting(containerEl)
			.setName("API Key")
			.setDesc("仅保存在本库 .obsidian/plugins/word-weave/data.json")
			.addText((t) => {
				t.inputEl.type = "password";
				t.setPlaceholder("sk-…")
					.setValue(this.plugin.settings.apiKey)
					.onChange(async (v) => {
						this.plugin.settings.apiKey = v.trim();
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName("Base URL")
			.setDesc("OpenAI 兼容端点，不含 /chat/completions")
			.addText((t) =>
				t
					.setPlaceholder("https://api.deepseek.com/v1")
					.setValue(this.plugin.settings.baseUrl)
					.onChange(async (v) => {
						this.plugin.settings.baseUrl = v.trim() || "https://api.deepseek.com/v1";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("模型")
			.setDesc("如 deepseek-chat / kimi-for-coding-highspeed / gpt-4o-mini")
			.addText((t) =>
				t
					.setPlaceholder("deepseek-chat")
					.setValue(this.plugin.settings.model)
					.onChange(async (v) => {
						this.plugin.settings.model = v.trim() || "deepseek-chat";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("强制 Mock 模式")
			.setDesc("开启后即使已配置 API 也使用假数据，用于调试 UI")
			.addToggle((t) =>
				t.setValue(this.plugin.settings.mockMode).onChange(async (v) => {
					this.plugin.settings.mockMode = v;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl).setName("输出").setHeading();
		new Setting(containerEl)
			.setName("笔记保存目录")
			.addText((t) =>
				t
					.setPlaceholder("WordWeave")
					.setValue(this.plugin.settings.noteFolder)
					.onChange(async (v) => {
						this.plugin.settings.noteFolder = v.trim() || "WordWeave";
						await this.plugin.saveSettings();
					})
			);
	}
}

/* ═══════════════ main.ts · 入口 ═══════════════ */

module.exports = class WordWeavePlugin extends Plugin {
	async onload() {
		await this.loadSettings();

		this.addRibbonIcon("book-open-text", "织词成文：生成单词文章", () => {
			new WordWeaveModal(this.app, this).open();
		});

		this.addCommand({
			id: "open-generator",
			name: "生成单词文章",
			callback: () => new WordWeaveModal(this.app, this).open(),
		});

		this.addSettingTab(new WordWeaveSettingTab(this.app, this));
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
};
