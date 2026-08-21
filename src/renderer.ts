import { ArticleResult, GenerationOptions, TranslationLang } from "./types";

/**
 * 渲染层：在纯文本文章中高亮目标词（Obsidian 原生 ==高亮==），
 * 并生成完整笔记内容（frontmatter + 正文 + 词汇表）。
 */

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 把所有目标词（含词形变化）用 ==…== 高亮；优先使用 LLM 报告的 form */
export function highlightWords(article: string, result: ArticleResult): string {
	let out = article;
	// 长词优先，避免 "run" 先吃掉 "running" 的匹配位置
	const entries = [...result.usage].sort((a, b) => b.form.length - a.form.length);
	const done = new Set<string>();

	for (const { word, form } of entries) {
		const key = word.toLowerCase();
		if (done.has(key)) continue;
		done.add(key);

		// 先试 LLM 报告的精确词形，失败再退回词干正则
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

type NoteLang = "zh" | "en" | "ja";

interface NoteLabels {
	noteTitle: string;
	infoTitle: string;
	infoLine: (band: number, len: number, n: number) => string;
	sourceLabel: string;
	phrasesHeading: string;
	phraseCol: string;
	meaningCol: string;
	vocabHeading: string;
	wordCol: string;
	formCol: string;
	coveredCol: string;
	plainHeading: string;
}

const NOTE_LABELS: Record<NoteLang, NoteLabels> = {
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
export function noteLang(t: TranslationLang): NoteLang {
	return t === "none" ? "en" : t;
}

/** 笔记文件名前缀，与笔记内标签同语言 */
export function noteTitleFor(t: TranslationLang): string {
	return NOTE_LABELS[noteLang(t)].noteTitle;
}

export function buildNote(opts: GenerationOptions, result: ArticleResult): string {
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
source: beyond-words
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
