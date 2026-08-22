import { App, Modal, Notice, Setting, SliderComponent, TFile, loadPdfJs, normalizePath } from "obsidian";
import { ArticleStyle, Difficulty, GenerationOptions, TranslationLang } from "./types";
import { generateArticle } from "./generator";
import { buildNote, noteTitleFor } from "./renderer";
import { PROVIDER_PRESETS } from "./settings";
import type WordWeavePlugin from "./main";

const MAX_WORDS_PER_RUN = 40;

/** 词性/杂项缩写黑名单：PDF 词表每行常是 "abandon v. 放弃…"，只取行首词并排除这些标记 */
const PDF_POS_TAGS = new Set([
	"n", "v", "vt", "vi", "adj", "adv", "ad", "prep", "conj", "pron", "num",
	"art", "aux", "int", "abbr", "pl", "sb", "sth", "us", "uk", "etc", "eg",
	"ie", "phr", "pp", "pt", "c", "u", "a", "an", "the",
]);

/** 从 PDF 提取的纯文本中抽取词表：取每行首个合法英文单词 */
export function parsePdfVocab(raw: string): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const line of raw.split(/\r?\n/)) {
		const clean = line.trim().replace(/^(\d+[.、):]?|[-•·*])\s*/, "");
		const m = clean.match(/^([A-Za-z][A-Za-z-]{1,25})(?![A-Za-z])/);
		if (!m) continue;
		const w = m[1].toLowerCase();
		if (PDF_POS_TAGS.has(w) || seen.has(w)) continue;
		seen.add(w);
		out.push(w);
	}
	return out;
}

/** PDF.js 最小类型声明：loadPdfJs() 返回 Obsidian 内置的 pdfjs-dist，官方未导出类型 */
interface PdfTextItem {
	str: string;
	hasEOL?: boolean;
}

interface PdfPage {
	getTextContent(): Promise<{ items: PdfTextItem[] }>;
}

interface PdfDocument {
	numPages: number;
	getPage(n: number): Promise<PdfPage>;
	destroy(): Promise<void>;
}

interface PdfJs {
	getDocument(opts: { data: ArrayBuffer }): { promise: Promise<PdfDocument> };
}

export class WordWeaveModal extends Modal {
	private plugin: WordWeavePlugin;

	// 表单状态
	private sourceMode: "paste" | "file" | "pdf" = "paste";
	private pastedText = "";
	private selectedFile = "";
	/** PDF 提取缓存：避免每次刷新计数都重解析整个 PDF */
	private pdfCache: { path: string; mtime: number; words: string[] } | null = null;
	private wordCount = 15;
	private difficulty: Difficulty = 5.5;
	private targetLength = 300;
	private style: ArticleStyle = "narrative";
	private translation: TranslationLang = "zh";
	private includePlain = true;
	private busy = false;

	private countTextEl: HTMLElement | undefined;
	private lengthSlider: SliderComponent | undefined;
	private lengthHintEl: HTMLElement | undefined;
	private statusEl: HTMLElement | undefined;
	private errorEl: HTMLElement | undefined;
	private submitBtn: HTMLButtonElement | undefined;

	constructor(app: App, plugin: WordWeavePlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.addClass("ww-modal");
		contentEl.createEl("h2", { text: "不止单词", cls: "ww-title" });
		contentEl.createEl("p", {
			text: "把要背的单词编成一篇文章，在语境里学会用法。",
			cls: "ww-subtitle",
		});

		// ── API 配置（状态栏 + 折叠面板）─────────────
		this.renderApiSection(contentEl);

		// ── 单词来源 ─────────────────────────────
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
						this.sourceMode = v as "paste" | "file" | "pdf";
						this.renderSourceSection(sourceContainer, txtFiles, pdfFiles);
						this.updateCountLabel();
					})
			);

		const sourceContainer = contentEl.createDiv("ww-source");
		this.renderSourceSection(sourceContainer, txtFiles, pdfFiles);

		// ── 数量 ─────────────────────────────
		const countSetting = new Setting(contentEl)
			.setName("背诵数量")
			.setDesc(`取词表前 N 个词（单次最多 ${MAX_WORDS_PER_RUN} 个）`)
			.addSlider((s) =>
				s
					.setLimits(5, MAX_WORDS_PER_RUN, 1)
					.setValue(this.wordCount)
					.onChange((v) => {
						this.wordCount = v;
						this.updateCountLabel();
					})
			);
		this.countTextEl = countSetting.descEl.createSpan(" ww-count-hint");

		// ── 难度 / 长度 / 文体 ─────────────────────────────
		const bandOptions: Record<string, string> = {};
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
					.onChange((v) => (this.style = v as ArticleStyle))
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
					.onChange((v) => (this.translation = v as TranslationLang))
			);

		new Setting(contentEl)
			.setName("附无标记原文")
			.setDesc("笔记末尾再附一份无 ==高亮== 标记的纯英文原文，方便复制到阅读/听力软件")
			.addToggle((t) =>
				t.setValue(this.includePlain).onChange((v) => (this.includePlain = v))
			);

		// ── 状态与提交 ─────────────────────────────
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

	private renderSourceSection(container: HTMLElement, txtFiles: string[], pdfFiles: string[]) {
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
				for (const p of files) d.addOption(p, p);
				d.setValue(this.selectedFile || files[0]);
				this.selectedFile = d.getValue();
				d.onChange((v) => {
					this.selectedFile = v;
					this.updateCountLabel();
				});
			});
	}

	/** PDF 词表提取：每页 getTextContent 拼成文本，取每行首个英文词（跳过词性缩写），去重 */
	private async readPdfWords(f: TFile): Promise<string[]> {
		if (this.pdfCache && this.pdfCache.path === f.path && this.pdfCache.mtime === f.stat.mtime) {
			return this.pdfCache.words;
		}
		const pdfjs = (await loadPdfJs()) as PdfJs;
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
			void doc.destroy();
		}
	}

	private parseWords(raw: string): string[] {
		const seen = new Set<string>();
		return raw
			.split(/\r?\n/)
			.map((l) => l.trim().toLowerCase())
			.filter((l) => /^[a-z][a-z -]*[a-z]$/.test(l))
			.filter((w) => (seen.has(w) ? false : (seen.add(w), true)));
	}

	private async getWords(): Promise<string[]> {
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

	private updateCountLabel() {
		const el = this.countTextEl;
		if (!el) return;
		// 异步更新总数（文件模式需读库）
		void this.getWords().then((words) => {
			const total = words.length;
			const n = Math.min(this.wordCount, Math.max(total, 5));
			el.setText(
				total > 0 ? `（已导入 ${total} 词，将使用 ${n} 词）` : "（等待输入单词…）"
			);
		});
		this.updateLengthConstraints();
	}

	/** 数量↔长度软约束：每个目标词约 10 词上下文，保证文章正常即可，下限 100、上限 800 */
	private minLength(): number {
		return Math.min(800, Math.max(100, Math.ceil((this.wordCount * 10) / 10) * 10));
	}

	private updateLengthHint() {
		if (!this.lengthHintEl) return;
		const per = Math.round(this.targetLength / Math.max(this.wordCount, 1));
		this.lengthHintEl.setText(`（${this.targetLength} 词 · 每词约 ${per} 词上下文）`);
	}

	private updateLengthConstraints() {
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
	private async ensureFolder(folder: string): Promise<string> {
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
	private async createNoteFile(content: string): Promise<TFile> {
		const folder = await this.ensureFolder(this.plugin.settings.noteFolder);
		const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
		const base = `${folder}/${noteTitleFor(this.translation)}-${stamp}`;
		let path = normalizePath(`${base}.md`);
		for (let i = 2; this.app.vault.getAbstractFileByPath(path); i++) {
			path = normalizePath(`${base}-${i}.md`);
		}
		return this.app.vault.create(path, content);
	}

	private setBusy(busy: boolean, status = "") {
		this.busy = busy;
		if (!this.submitBtn || !this.statusEl) return;
		this.submitBtn.disabled = busy;
		this.submitBtn.setText(busy ? "生成中…" : "生成文章");
		this.submitBtn.toggleClass("ww-loading", busy);
		this.statusEl.setText(status);
	}

	private showError(msg: string) {
		if (!this.errorEl) return;
		this.errorEl.setText(msg);
		this.errorEl.show();
	}

	private async onSubmit() {
		if (this.busy) return;
		this.errorEl?.hide();

		const words = (await this.getWords()).slice(0, this.wordCount);
		if (words.length < 5) {
			this.showError("有效单词不足 5 个。请检查格式：每行一个英文单词。");
			return;
		}

		const opts: GenerationOptions = {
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
				this.statusEl?.setText(s)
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
	private renderApiSection(container: HTMLElement) {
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
				PROVIDER_PRESETS.forEach((p, i) => {
					d.addOption(String(i), p.name);
				});
				d.addOption("custom", "自定义");
				const idx = PROVIDER_PRESETS.findIndex(
					(p) => p.baseUrl === s.baseUrl && p.model === s.model
				);
				d.setValue(idx >= 0 ? String(idx) : "custom");
				d.onChange((v) => {
					if (v === "custom") return;
					const p = PROVIDER_PRESETS[Number(v)];
					s.baseUrl = p.baseUrl;
					s.model = p.model;
					void this.plugin.saveSettings().then(updateStatus);
				});
			});

		new Setting(panel)
			.setName("API Key")
			.setDesc("即输即存，仅保存在本库插件 data.json；需与上方服务商对应")
			.addText((t) => {
				t.inputEl.type = "password";
				t.setPlaceholder("sk-…")
					.setValue(s.apiKey)
					.onChange((v) => {
						s.apiKey = v.trim();
						void this.plugin.saveSettings().then(updateStatus);
					});
			});
	}
}
