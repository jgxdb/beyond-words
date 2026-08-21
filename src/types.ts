/** 雅思听力分数 4.0 ~ 9.0（0.5 一档）：生成该分数能听懂、略难一点的文章 */
export type Difficulty = number;
export type ArticleStyle = "narrative" | "expository" | "journal";
/** 段落译文语言：none=不生成译文与短语表 */
export type TranslationLang = "none" | "zh" | "en" | "ja";

export interface GenerationOptions {
	words: string[];
	difficulty: Difficulty;
	targetLength: number; // 目标文章词数
	style: ArticleStyle;
	translation: TranslationLang;
	includePlain: boolean; // 笔记末尾附一份无标记纯原文（供复制到阅读/听力软件）
}

/** 文中有学习价值的短语/搭配（由 LLM 从文章中提取） */
export interface Phrase {
	phrase: string;   // 文中出现的原短语
	meaning: string;  // 释义（语言跟随 translation 选项）
}

/** LLM（或 mock）返回的结构化结果 */
export interface WordUsage {
	word: string;      // 原始背诵词
	form: string;      // 文中实际使用的词形（如 running / experiments）
}

export interface ArticleResult {
	article: string;   // 纯文本文章（不含任何标注符号）
	usage: WordUsage[];
	model: string;     // 生成来源（mock 或模型名）
	translations?: string[]; // 每段译文，与 article 按 \n\n 分段一一对应
	phrases?: Phrase[];
}

export interface WordWeaveSettings {
	apiKey: string;
	baseUrl: string;   // OpenAI 兼容端点
	model: string;
	mockMode: boolean; // 即使配置了 key 也强制使用假数据
	noteFolder: string;
}

export const DEFAULT_SETTINGS: WordWeaveSettings = {
	apiKey: "",
	baseUrl: "https://api.deepseek.com/v1",
	model: "deepseek-chat",
	mockMode: false,
	noteFolder: "BeyondWords",
};
