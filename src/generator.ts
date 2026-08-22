import { requestUrl } from "obsidian";
import { ArticleResult, GenerationOptions, Phrase, TranslationLang, WordUsage, WordWeaveSettings } from "./types";
import { mockGenerate } from "./mockGenerator";

/** 调 LLM 生成文章：prompt 构建 → JSON 结构化输出 → 本地校验 → 缺词重试 */

/** 雅思听力分数 → 语言难度描述。目标：该分数能听懂 ~90%，少量拉伸项（可理解输入 i+1） */
const IELTS_HINTS: Record<string, string> = {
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

function ieltsHint(band: number): string {
	const key = band.toFixed(1);
	return `Target audience: a listener at IELTS band ${key}. They should understand about 90% comfortably, with a few stretch items just above their level (comprehensible input i+1). ${IELTS_HINTS[key] ?? IELTS_HINTS["6.0"]}`;
}

const STYLE_HINTS: Record<string, string> = {
	narrative: "a short narrative story with characters and a clear arc",
	expository: "an expository essay explaining a phenomenon or arguing a point",
	journal: "a personal journal/diary entry, first person, reflective tone",
};

/** 译文语言 → prompt 里的语言名。en 是面向学习者的简易英语释义 */
const TRANSLATION_NAMES: Record<Exclude<TranslationLang, "none">, string> = {
	zh: "Simplified Chinese",
	en: "simple learner-friendly English",
	ja: "Japanese",
};

const SYSTEM_PROMPT =
	"You are a professional writer of graded readers for adult English learners, " +
	"following the principles of comprehensible input (Krashen's i+1). " +
	"You always respond with valid JSON only.";

/** 低分档加压：研究表明 LLM 在低难度控制上最容易失败（容易写难） */
function lowBandPressure(band: number): string {
	return band <= 5.5
		? "\nCRITICAL: Writing simply is harder than writing complexly. After drafting, re-check EVERY sentence: if it has more than one clause, split it."
		: "";
}

/** few-shot 微示例：示例比纯规则更能稳定等级控制 */
const FEW_SHOT =
	`Example of a good target-word sentence (target word: "postpone"):\n` +
	`"Because of the heavy rain, they decided to postpone the match until Friday."\n` +
	`The context (heavy rain, until Friday) lets the reader INFER what "postpone" means without a dictionary.`;

export function buildPrompt(opts: GenerationOptions, missingWords: string[] = []): string {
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
function translationRules(lang: TranslationLang): string {
	if (lang === "none") return "";
	const name = TRANSLATION_NAMES[lang];
	return (
		`8. TRANSLATION: translate EVERY paragraph into ${name}. Paragraphs are separated by \\n\\n; the "translations" array must contain exactly one string per paragraph, in the same order.\n` +
		`9. PHRASES: pick 5 to 10 useful, high-frequency phrases or collocations that actually appear in your article (multi-word expressions, NOT single target words, NOT one-off proper nouns). Give each a concise meaning in ${name}.`
	);
}

function translationShape(lang: TranslationLang): string {
	if (lang === "none") return "";
	return (
		`\n  "translations": ["translation of paragraph 1", "translation of paragraph 2", "..."],` +
		`\n  "phrases": [{"phrase": "exact phrase as it appears in the article", "meaning": "concise meaning"}],`
	);
}

function translationTail(lang: TranslationLang): string {
	if (lang === "none") return "";
	return ` The "translations" array length must equal the number of paragraphs in "article". The "phrases" array must contain 5 to 10 entries.`;
}

/** 词边界 + 词干容错匹配：word 或其变形（前缀一致）出现即视为已用 */
export function findMissingWords(article: string, words: string[]): string[] {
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

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 从 LLM 返回文本中稳健提取 JSON（容忍代码围栏和前后杂质） */
function extractJson(text: string): {
	article: string;
	usage: WordUsage[];
	translations: string[];
	phrases: Phrase[];
} {
	let t = text.trim();
	const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
	if (fence) t = fence[1].trim();
	const start = t.indexOf("{");
	const end = t.lastIndexOf("}");
	if (start === -1 || end === -1) throw new Error("LLM 返回中未找到 JSON");
	const parsed: unknown = JSON.parse(t.slice(start, end + 1));
	if (!parsed || typeof parsed !== "object") throw new Error("LLM 返回不是 JSON 对象");
	const obj = parsed as Record<string, unknown>;
	if (typeof obj.article !== "string") throw new Error("LLM 返回缺少 article 字段");
	const usage: WordUsage[] = Array.isArray(obj.usage)
		? obj.usage
				.filter((u: unknown): u is WordUsage => !!u && typeof (u as WordUsage).word === "string")
				.map((u) => ({ word: u.word, form: String(u.form ?? u.word) }))
		: [];
	const translations: string[] = Array.isArray(obj.translations)
		? obj.translations.filter((x: unknown): x is string => typeof x === "string")
		: [];
	const phrases: Phrase[] = Array.isArray(obj.phrases)
		? obj.phrases
				.filter((p: unknown): p is Phrase => !!p && typeof (p as Phrase).phrase === "string")
				.map((p) => ({ phrase: p.phrase, meaning: String(p.meaning ?? "") }))
		: [];
	return { article: obj.article.trim(), usage, translations, phrases };
}

const LLM_TIMEOUT_MS = 120_000;

async function callLLM(settings: WordWeaveSettings, prompt: string): Promise<string> {
	const res = await Promise.race([
		requestUrl({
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
		}),
		new Promise<never>((_, reject) =>
			window.setTimeout(
				() => reject(new Error(`LLM 请求超时（${LLM_TIMEOUT_MS / 1000}s 无响应），请检查网络连接或更换服务商端点`)),
				LLM_TIMEOUT_MS
			)
		),
	]);

	if (res.status !== 200) {
		const detail = res.text?.slice(0, 300) ?? "";
		throw new Error(`API 请求失败 (HTTP ${res.status}): ${detail}`);
	}
	const data = res.json as { choices?: { message?: { content?: unknown } }[] } | undefined;
	const content = data?.choices?.[0]?.message?.content;
	if (typeof content !== "string" || !content) throw new Error("API 返回格式异常：缺少 choices[0].message.content");
	return content;
}

const MAX_ATTEMPTS = 3;

export async function generateArticle(
	opts: GenerationOptions,
	settings: WordWeaveSettings,
	onStatus?: (msg: string) => void
): Promise<ArticleResult> {
	// 无 key 或强制 mock → 假数据链路
	if (settings.mockMode || !settings.apiKey.trim()) {
		onStatus?.("使用 Mock 生成（未配置 API）…");
		await new Promise((r) => window.setTimeout(r, 600)); // 模拟网络延迟，观察加载态
		return mockGenerate(opts);
	}

	let missing: string[] = [];
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		onStatus?.(attempt === 1 ? "正在生成文章…" : `缺少 ${missing.length} 个词，第 ${attempt} 次重试…`);
		const raw = await callLLM(settings, buildPrompt(opts, missing));
		const { article, usage, translations, phrases } = extractJson(raw);

		missing = findMissingWords(article, opts.words);
		if (missing.length === 0) {
			// 用返回的 form 补全 usage；LLM 漏报的词用原词兜底
			const usageMap = new Map(usage.map((u) => [u.word.toLowerCase(), u.form]));
			const fullUsage: WordUsage[] = opts.words.map((w) => ({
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
