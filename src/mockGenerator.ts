import { ArticleResult, Difficulty, GenerationOptions, Phrase, WordUsage } from "./types";

/**
 * 假数据生成器：不调用任何 API，用模板把目标词编进文章。
 * 用于无 API key 时验证「输入 → 生成 → 校验 → 高亮 → 成文」全链路。
 *
 * 故意对约 1/3 的词做词形变化（-s / -ed / -ing），
 * 以模拟真实 LLM 的词形漂移，测试高亮与校验逻辑。
 */

/** mock 只分三档，真实难度控制由 LLM prompt 里的雅思分数描述负责 */
type Tier = "low" | "mid" | "high";

function tierOf(band: Difficulty): Tier {
	return band <= 5 ? "low" : band <= 7 ? "mid" : "high";
}

const OPENERS: Record<Tier, string[]> = {
	low: ["Last Sunday,", "This morning,", "Yesterday,"],
	mid: ["When I look back on my college years,", "In today's fast-paced society,"],
	high: ["Against the backdrop of rapid globalisation,", "What began as a modest experiment eventually revealed that"],
};

const CONNECTORS: Record<Tier, string[]> = {
	low: ["and", "but", "so", "because"],
	mid: ["however", "as a result", "in addition", "although"],
	high: ["consequently", "moreover", "nevertheless", "in contrast"],
};

const VERB_FRAMES = [
	(w: string) => `people began to ${w} the old system`,
	(w: string) => `she tried to ${w} every detail before dawn`,
	(w: string) => `the team had to ${w} the results twice`,
	(w: string) => `nobody expected him to ${w} so quickly`,
];

const NOUN_FRAMES = [
	(w: string) => `the ${w} caught everyone's attention`,
	(w: string) => `a single ${w} changed the whole plan`,
	(w: string) => `without a proper ${w}, nothing could move forward`,
	(w: string) => `the importance of ${w} became impossible to ignore`,
];

const CLOSERS = [
	"Looking back, the lesson was simple: small words, used well, carry real weight.",
	"In the end, what mattered was not talent but steady, daily practice.",
	"And that, more than anything, is why the story is worth retelling.",
];

function pick<T>(arr: T[], i: number): T {
	return arr[i % arr.length];
}

/** mock 译文/释义占位文本：跟随用户选择的翻译语言 */
const MOCK_TEXT: Record<string, { translate: (ws: string) => string; meaning: string }> = {
	zh: { translate: (ws) => `（mock 译文）本段包含目标词：${ws}。`, meaning: "（mock 释义）" },
	en: { translate: (ws) => `(mock translation) Target words in this paragraph: ${ws}.`, meaning: "(mock meaning)" },
	ja: { translate: (ws) => `（mock 訳）この段落の対象単語：${ws}。`, meaning: "（mock 意味）" },
};

/** 模拟词形变化：约 1/3 概率变形，用于演示 form 映射 */
function maybeInflect(word: string, seed: number): string {
	const r = seed % 3;
	if (r === 1) return word + "s";
	if (r === 2 && word.length > 3) {
		return word.endsWith("e") ? word.slice(0, -1) + "ing" : word + "ed";
	}
	return word;
}

function frameFor(word: string, form: string, i: number): string {
	const frames = i % 2 === 0 ? NOUN_FRAMES : VERB_FRAMES;
	return pick(frames, i)(form.replace(/s$/, "") === word.slice(0, -1) ? form : form);
}

export function mockGenerate(opts: GenerationOptions): ArticleResult {
	const { words, difficulty, targetLength } = opts;
	const usage: WordUsage[] = [];
	const sentences: string[] = [];

	const tier = tierOf(difficulty);
	sentences.push(`${pick(OPENERS[tier], words.length)} a quiet idea started to grow.`);

	// 每句编入 2 个目标词，用连接词串起来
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

	// 按目标长度切成 2~3 段
	const mid = Math.ceil(sentences.length / 2);
	const article =
		targetLength >= 300 && sentences.length > 6
			? sentences.slice(0, mid).join(" ") + "\n\n" + sentences.slice(mid).join(" ")
			: sentences.join(" ");

	// 选译文时演示全链路：伪译文 + 伪短语表（语言跟随用户选择）
	if (opts.translation !== "none") {
		const mock = MOCK_TEXT[opts.translation];
		const translations = article
			.split(/\n\n+/)
			.map((p) => mock.translate(words.filter((w) => p.toLowerCase().includes(w)).join(", ") || "-"));
		const phrases: Phrase[] = words.slice(0, 5).map((w) => ({
			phrase: `${w} the old system`,
			meaning: mock.meaning,
		}));
		return { article, usage, model: "mock", translations, phrases };
	}

	return { article, usage, model: "mock" };
}
