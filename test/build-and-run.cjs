// 构建并运行测试：用 esbuild 把 test/run.test.ts 打包（obsidian 别名到 mock），再执行
const esbuild = require("esbuild");
const path = require("path");

(async () => {
	const isLive = process.argv.includes("--live");
	const entry = isLive ? "live-llm.test.ts" : "run.test.ts";
	const out = path.join(__dirname, "out.test.cjs");
	await esbuild.build({
		entryPoints: [path.join(__dirname, entry)],
		bundle: true,
		format: "cjs",
		platform: "node",
		target: "es2018",
		alias: { obsidian: path.join(__dirname, "obsidian-mock.js") },
		external: ["fs"],
		outfile: out,
		logLevel: "warning",
	});
	if (isLive) process.argv = [process.argv[0], out, process.argv[process.argv.indexOf("--live") + 1]];
	require(out);
})();
