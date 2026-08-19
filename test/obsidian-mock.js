// 测试替身：模拟 obsidian 模块的最小 API 面
// requestUrl 默认用真实 fetch（node>=18），测试里可用 __setRequestUrl 换成桩
if (typeof globalThis.window === "undefined") globalThis.window = globalThis;

class Modal {
	constructor(app) { this.app = app; }
	open() {}
	close() {}
}
class Notice {
	constructor(msg) { Notice.log.push(String(msg)); }
}
Notice.log = [];
class Setting {
	constructor(el) { this.descEl = el || { createSpan: () => ({ setText() {} }) }; }
	setName() { return this; }
	setDesc() { return this; }
	setClass() { return this; }
	setHeading() { return this; }
	addDropdown() { return this; }
	addSlider() { return this; }
	addButton() { return this; }
	addText() { return this; }
	addToggle() { return this; }
}
class Plugin {}
class PluginSettingTab { constructor(app, plugin) { this.plugin = plugin; } }
class SliderComponent {}
class TFile {}

function normalizePath(p) { return String(p).replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/\/$/, ""); }

async function defaultRequestUrl(req) {
	const res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body });
	const text = await res.text();
	let json = null;
	try { json = JSON.parse(text); } catch { /* ignore */ }
	return { status: res.status, text, json };
}

async function requestUrl(req) {
	const impl = module.exports.__requestUrlImpl || defaultRequestUrl;
	return impl(req);
}

async function loadPdfJs() { throw new Error("pdfjs not available in unit tests"); }

module.exports = {
	Modal, Notice, Setting, Plugin, PluginSettingTab, SliderComponent, TFile,
	normalizePath, requestUrl, loadPdfJs,
	__requestUrlImpl: null,
	__setRequestUrl(fn) { module.exports.__requestUrlImpl = fn; },
};
