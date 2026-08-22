import { Plugin } from "obsidian";
import { DEFAULT_SETTINGS, WordWeaveSettings } from "./types";
import { WordWeaveModal } from "./modal";
import { WordWeaveSettingTab } from "./settings";

export default class WordWeavePlugin extends Plugin {
	settings: WordWeaveSettings;

	async onload() {
		await this.loadSettings();

		this.addRibbonIcon("book-open-text", "不止单词：生成单词文章", () => {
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
		const data = (await this.loadData()) as Partial<WordWeaveSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
