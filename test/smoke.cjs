// 冒烟测试：把 main.js（发布产物）在 mock obsidian 下 require 一遍，验证能加载、导出插件类
const Module = require("module");
const path = require("path");

const mockPath = path.join(__dirname, "obsidian-mock.js");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
	if (request === "obsidian") return mockPath;
	return origResolve.call(this, request, ...args);
};

const PluginClass = require(path.join(__dirname, "..", "main.js"));
const cls = PluginClass.default ?? PluginClass;
if (typeof cls !== "function") {
	console.error("FAIL: main.js 没有导出插件类");
	process.exit(1);
}
const inst = Object.create(cls.prototype);
for (const m of ["onload", "loadSettings", "saveSettings"]) {
	if (typeof inst[m] !== "function") {
		console.error(`FAIL: 缺少方法 ${m}`);
		process.exit(1);
	}
}
console.log("SMOKE_OK: main.js 可加载，插件类与生命周期方法齐全");
