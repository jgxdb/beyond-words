import { App, PluginSettingTab, Setting } from "obsidian";
import type WordWeavePlugin from "./main";

/** 服务商预设：一键填充 baseUrl + model（API key 仍需填对应服务商的） */
export const PROVIDER_PRESETS: { name: string; baseUrl: string; model: string; note: string }[] = [
	{
		name: "DeepSeek",
		baseUrl: "https://api.deepseek.com/v1",
		model: "deepseek-chat",
		note: "便宜稳定，支持 JSON 输出",
	},
	{
		name: "Kimi（高速）",
		baseUrl: "https://api.kimi.com/coding/v1",
		model: "kimi-for-coding-highspeed",
		note: "实测约 45s 出文；勿选 kimi-for-coding（极慢易超时）",
	},
	{
		name: "OpenAI",
		baseUrl: "https://api.openai.com/v1",
		model: "gpt-4o-mini",
		note: "官方端点，需可直连网络",
	},
];

export class WordWeaveSettingTab extends PluginSettingTab {
	private plugin: WordWeavePlugin;

	constructor(app: App, plugin: WordWeavePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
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
			.setDesc("仅保存在本库 .obsidian/plugins/beyond-words/data.json")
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
					.setPlaceholder("BeyondWords")
					.setValue(this.plugin.settings.noteFolder)
					.onChange(async (v) => {
						this.plugin.settings.noteFolder = v.trim() || "BeyondWords";
						await this.plugin.saveSettings();
					})
			);
	}
}
