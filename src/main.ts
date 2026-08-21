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
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
