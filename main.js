/* Beyond Words - generated bundle, do not edit */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => WordWeavePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian4 = require("obsidian");

// src/types.ts
var DEFAULT_SETTINGS = {
  apiKey: "",
  baseUrl: "https://api.deepseek.com/v1",
  model: "deepseek-chat",
  mockMode: false,
  noteFolder: "BeyondWords"
};

// src/modal.ts
var import_obsidian3 = require("obsidian");

// src/generator.ts
var import_obsidian = require("obsidian");

// src/mockGenerator.ts
function tierOf(band) {
  return band <= 5 ? "low" : band <= 7 ? "mid" : "high";
}
var OPENERS = {
  low: ["Last Sunday,", "This morning,", "Yesterday,"],
  mid: ["When I look back on my college years,", "In today's fast-paced society,"],
  high: ["Against the backdrop of rapid globalisation,", "What began as a modest experiment eventually revealed that"]
};
var CONNECTORS = {
  low: ["and", "but", "so", "because"],
  mid: ["however", "as a result", "in addition", "although"],
  high: ["consequently", "moreover", "nevertheless", "in contrast"]
};
var VERB_FRAMES = [
  (w) => `people began to ${w} the old system`,
  (w) => `she tried to ${w} every detail before dawn`,
  (w) => `the team had to ${w} the results twice`,
  (w) => `nobody expected him to ${w} so quickly`
];
var NOUN_FRAMES = [
  (w) => `the ${w} caught everyone's attention`,
  (w) => `a single ${w} changed the whole plan`,
  (w) => `without a proper ${w}, nothing could move forward`,
  (w) => `the importance of ${w} became impossible to ignore`
];
var CLOSERS = [
  "Looking back, the lesson was simple: small words, used well, carry real weight.",
  "In the end, what mattered was not talent but steady, daily practice.",
  "And that, more than anything, is why the story is worth retelling."
];
function pick(arr, i) {
  return arr[i % arr.length];
}
var MOCK_TEXT = {
  zh: { translate: (ws) => `\uFF08mock \u8BD1\u6587\uFF09\u672C\u6BB5\u5305\u542B\u76EE\u6807\u8BCD\uFF1A${ws}\u3002`, meaning: "\uFF08mock \u91CA\u4E49\uFF09" },
  en: { translate: (ws) => `(mock translation) Target words in this paragraph: ${ws}.`, meaning: "(mock meaning)" },
  ja: { translate: (ws) => `\uFF08mock \u8A33\uFF09\u3053\u306E\u6BB5\u843D\u306E\u5BFE\u8C61\u5358\u8A9E\uFF1A${ws}\u3002`, meaning: "\uFF08mock \u610F\u5473\uFF09" }
};
function maybeInflect(word, seed) {
  const r = seed % 3;
  if (r === 1)
    return word + "s";
  if (r === 2 && word.length > 3) {
    return word.endsWith("e") ? word.slice(0, -1) + "ing" : word + "ed";
  }
  return word;
}
function frameFor(word, form, i) {
  const frames = i % 2 === 0 ? NOUN_FRAMES : VERB_FRAMES;
  return pick(frames, i)(form.replace(/s$/, "") === word.slice(0, -1) ? form : form);
}
function mockGenerate(opts) {
  const { words, difficulty, targetLength } = opts;
  const usage = [];
  const sentences = [];
  const tier = tierOf(difficulty);
  sentences.push(`${pick(OPENERS[tier], words.length)} a quiet idea started to grow.`);
  for (let i = 0; i < words.length; i += 2) {
    const group = words.slice(i, i + 2);
    const parts = group.map((w, j) => {
      const form = maybeInflect(w, i + j);
      usage.push({ word: w, form });
      return frameFor(w, form, i + j);
    });
    const conn = pick(CONNECTORS[tier], i);
    sentences.push(
      parts.length === 2 ? `At first, ${parts[0]}, ${conn} ${parts[1]}.` : `At first, ${parts[0]}.`
    );
  }
  sentences.push(pick(CLOSERS, targetLength));
  const mid = Math.ceil(sentences.length / 2);
  const article = targetLength >= 300 && sentences.length > 6 ? sentences.slice(0, mid).join(" ") + "\n\n" + sentences.slice(mid).join(" ") : sentences.join(" ");
  if (opts.translation !== "none") {
    const mock = MOCK_TEXT[opts.translation];
    const translations = article.split(/\n\n+/).map((p) => mock.translate(words.filter((w) => p.toLowerCase().includes(w)).join(", ") || "-"));
    const phrases = words.slice(0, 5).map((w) => ({
      phrase: `${w} the old system`,
      meaning: mock.meaning
    }));
    return { article, usage, model: "mock", translations, phrases };
  }
  return { article, usage, model: "mock" };
}

// src/generator.ts
var IELTS_HINTS = {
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
  "9.0": "IELTS band 9.0 listener: fully native-level language; rich idioms and nuance; complex argumentation; no simplification."
};
function ieltsHint(band) {
  var _a;
  const key = band.toFixed(1);
  return `Target audience: a listener at IELTS band ${key}. They should understand about 90% comfortably, with a few stretch items just above their level (comprehensible input i+1). ${(_a = IELTS_HINTS[key]) != null ? _a : IELTS_HINTS["6.0"]}`;
}
var STYLE_HINTS = {
  narrative: "a short narrative story with characters and a clear arc",
  expository: "an expository essay explaining a phenomenon or arguing a point",
  journal: "a personal journal/diary entry, first person, reflective tone"
};
var TRANSLATION_NAMES = {
  zh: "Simplified Chinese",
  en: "simple learner-friendly English",
  ja: "Japanese"
};
var SYSTEM_PROMPT = "You are a professional writer of graded readers for adult English learners, following the principles of comprehensible input (Krashen's i+1). You always respond with valid JSON only.";
function lowBandPressure(band) {
  return band <= 5.5 ? "\nCRITICAL: Writing simply is harder than writing complexly. After drafting, re-check EVERY sentence: if it has more than one clause, split it." : "";
}
var FEW_SHOT = `Example of a good target-word sentence (target word: "postpone"):
"Because of the heavy rain, they decided to postpone the match until Friday."
The context (heavy rain, until Friday) lets the reader INFER what "postpone" means without a dictionary.`;
function buildPrompt(opts, missingWords = []) {
  const wordList = (missingWords.length > 0 ? missingWords : opts.words).join(", ");
  const must = missingWords.length > 0 ? `Your previous draft MISSED these words: ${wordList}. Rewrite so that EVERY one of them appears naturally, following all rules below.` : `Target words (ALL must appear): ${wordList}`;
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
function translationRules(lang) {
  if (lang === "none")
    return "";
  const name = TRANSLATION_NAMES[lang];
  return `8. TRANSLATION: translate EVERY paragraph into ${name}. Paragraphs are separated by \\n\\n; the "translations" array must contain exactly one string per paragraph, in the same order.
9. PHRASES: pick 5 to 10 useful, high-frequency phrases or collocations that actually appear in your article (multi-word expressions, NOT single target words, NOT one-off proper nouns). Give each a concise meaning in ${name}.`;
}
function translationShape(lang) {
  if (lang === "none")
    return "";
  return `
  "translations": ["translation of paragraph 1", "translation of paragraph 2", "..."],
  "phrases": [{"phrase": "exact phrase as it appears in the article", "meaning": "concise meaning"}],`;
}
function translationTail(lang) {
  if (lang === "none")
    return "";
  return ` The "translations" array length must equal the number of paragraphs in "article". The "phrases" array must contain 5 to 10 entries.`;
}
function findMissingWords(article, words) {
  return words.filter((w) => {
    const stem = w.toLowerCase().replace(/[^a-z-]/g, "");
    if (stem.length < 2)
      return true;
    const alts = stem.endsWith("e") && stem.length > 3 ? `(?:${escapeRegExp(stem)}|${escapeRegExp(stem.slice(0, -1))})` : escapeRegExp(stem);
    const re = new RegExp(`\\b${alts}[a-z]*\\b`, "i");
    return !re.test(article);
  });
}
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function extractJson(text) {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence)
    t = fence[1].trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1)
    throw new Error("LLM \u8FD4\u56DE\u4E2D\u672A\u627E\u5230 JSON");
  const parsed = JSON.parse(t.slice(start, end + 1));
  if (!parsed || typeof parsed !== "object")
    throw new Error("LLM \u8FD4\u56DE\u4E0D\u662F JSON \u5BF9\u8C61");
  const obj = parsed;
  if (typeof obj.article !== "string")
    throw new Error("LLM \u8FD4\u56DE\u7F3A\u5C11 article \u5B57\u6BB5");
  const usage = Array.isArray(obj.usage) ? obj.usage.filter((u) => !!u && typeof u.word === "string").map((u) => {
    var _a;
    return { word: u.word, form: String((_a = u.form) != null ? _a : u.word) };
  }) : [];
  const translations = Array.isArray(obj.translations) ? obj.translations.filter((x) => typeof x === "string") : [];
  const phrases = Array.isArray(obj.phrases) ? obj.phrases.filter((p) => !!p && typeof p.phrase === "string").map((p) => {
    var _a;
    return { phrase: p.phrase, meaning: String((_a = p.meaning) != null ? _a : "") };
  }) : [];
  return { article: obj.article.trim(), usage, translations, phrases };
}
var LLM_TIMEOUT_MS = 12e4;
async function callLLM(settings, prompt) {
  var _a, _b, _c, _d, _e;
  const res = await Promise.race([
    (0, import_obsidian.requestUrl)({
      url: `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.apiKey}`
      },
      body: JSON.stringify({
        model: settings.model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt }
        ],
        // 不传 temperature：部分模型（如 Kimi K2.7）锁死 temperature=1，传了会报 400
        response_format: { type: "json_object" }
      }),
      throw: false
    }),
    new Promise(
      (_, reject) => window.setTimeout(
        () => reject(new Error(`LLM \u8BF7\u6C42\u8D85\u65F6\uFF08${LLM_TIMEOUT_MS / 1e3}s \u65E0\u54CD\u5E94\uFF09\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u8FDE\u63A5\u6216\u66F4\u6362\u670D\u52A1\u5546\u7AEF\u70B9`)),
        LLM_TIMEOUT_MS
      )
    )
  ]);
  if (res.status !== 200) {
    const detail = (_b = (_a = res.text) == null ? void 0 : _a.slice(0, 300)) != null ? _b : "";
    throw new Error(`API \u8BF7\u6C42\u5931\u8D25 (HTTP ${res.status}): ${detail}`);
  }
  const data = res.json;
  const content = (_e = (_d = (_c = data == null ? void 0 : data.choices) == null ? void 0 : _c[0]) == null ? void 0 : _d.message) == null ? void 0 : _e.content;
  if (typeof content !== "string" || !content)
    throw new Error("API \u8FD4\u56DE\u683C\u5F0F\u5F02\u5E38\uFF1A\u7F3A\u5C11 choices[0].message.content");
  return content;
}
var MAX_ATTEMPTS = 3;
async function generateArticle(opts, settings, onStatus) {
  if (settings.mockMode || !settings.apiKey.trim()) {
    onStatus == null ? void 0 : onStatus("\u4F7F\u7528 Mock \u751F\u6210\uFF08\u672A\u914D\u7F6E API\uFF09\u2026");
    await new Promise((r) => window.setTimeout(r, 600));
    return mockGenerate(opts);
  }
  let missing = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    onStatus == null ? void 0 : onStatus(attempt === 1 ? "\u6B63\u5728\u751F\u6210\u6587\u7AE0\u2026" : `\u7F3A\u5C11 ${missing.length} \u4E2A\u8BCD\uFF0C\u7B2C ${attempt} \u6B21\u91CD\u8BD5\u2026`);
    const raw = await callLLM(settings, buildPrompt(opts, missing));
    const { article, usage, translations, phrases } = extractJson(raw);
    missing = findMissingWords(article, opts.words);
    if (missing.length === 0) {
      const usageMap = new Map(usage.map((u) => [u.word.toLowerCase(), u.form]));
      const fullUsage = opts.words.map((w) => {
        var _a;
        return {
          word: w,
          form: (_a = usageMap.get(w.toLowerCase())) != null ? _a : w
        };
      });
      return { article, usage: fullUsage, model: settings.model, translations, phrases };
    }
  }
  throw new Error(
    `\u91CD\u8BD5 ${MAX_ATTEMPTS} \u6B21\u540E\u4ECD\u6709 ${missing.length} \u4E2A\u8BCD\u672A\u8986\u76D6\uFF1A${missing.join(", ")}\u3002
\u53EF\u51CF\u5C11\u5355\u8BCD\u6570\u91CF\u6216\u964D\u4F4E\u96BE\u5EA6\u540E\u91CD\u8BD5\u3002`
  );
}

// src/renderer.ts
function escapeRegExp2(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function highlightWords(article, result) {
  let out = article;
  const entries = [...result.usage].sort((a, b) => b.form.length - a.form.length);
  const done = /* @__PURE__ */ new Set();
  for (const { word, form } of entries) {
    const key = word.toLowerCase();
    if (done.has(key))
      continue;
    done.add(key);
    const exactRe = new RegExp(`\\b(${escapeRegExp2(form)})\\b`, "gi");
    if (exactRe.test(out)) {
      out = out.replace(exactRe, "==$1==");
      continue;
    }
    const stem = word.toLowerCase().replace(/[^a-z-]/g, "");
    const stemRe = new RegExp(`\\b(${escapeRegExp2(stem)}[a-z]*)\\b`, "gi");
    out = out.replace(stemRe, (m) => m.startsWith("==") ? m : `==${m}==`);
  }
  return out;
}
var NOTE_LABELS = {
  zh: {
    noteTitle: "\u5355\u8BCD\u6587\u7AE0",
    infoTitle: "\u751F\u6210\u53C2\u6570",
    infoLine: (band, len, n) => `\u96BE\u5EA6\uFF1A\u96C5\u601D ${band.toFixed(1)} \uFF5C \u76EE\u6807\u957F\u5EA6\uFF1A${len} \u8BCD \uFF5C \u76EE\u6807\u8BCD\uFF1A${n} \u4E2A`,
    sourceLabel: "\u751F\u6210\u6765\u6E90\uFF1A",
    phrasesHeading: "\u77ED\u8BED\u79EF\u7D2F",
    phraseCol: "\u77ED\u8BED",
    meaningCol: "\u91CA\u4E49",
    vocabHeading: "\u8BCD\u6C47\u8868",
    wordCol: "\u5355\u8BCD",
    formCol: "\u6587\u4E2D\u8BCD\u5F62",
    coveredCol: "\u5DF2\u8986\u76D6",
    plainHeading: "\u65E0\u6807\u8BB0\u539F\u6587\uFF08\u590D\u5236\u7528\uFF09"
  },
  en: {
    noteTitle: "Word Article",
    infoTitle: "Generation",
    infoLine: (band, len, n) => `Level: IELTS ${band.toFixed(1)} | Target length: ${len} words | Target words: ${n}`,
    sourceLabel: "Source:",
    phrasesHeading: "Phrase Bank",
    phraseCol: "Phrase",
    meaningCol: "Meaning",
    vocabHeading: "Vocabulary",
    wordCol: "Word",
    formCol: "Form in text",
    coveredCol: "Covered",
    plainHeading: "Plain Text (for copying)"
  },
  ja: {
    noteTitle: "\u5358\u8A9E\u306E\u6587\u7AE0",
    infoTitle: "\u751F\u6210\u30D1\u30E9\u30E1\u30FC\u30BF",
    infoLine: (band, len, n) => `\u96E3\u6613\u5EA6\uFF1AIELTS ${band.toFixed(1)} \uFF5C \u76EE\u6A19\u9577\uFF1A${len}\u8A9E \uFF5C \u5BFE\u8C61\u5358\u8A9E\uFF1A${n}\u8A9E`,
    sourceLabel: "\u751F\u6210\u5143\uFF1A",
    phrasesHeading: "\u30D5\u30EC\u30FC\u30BA\u96C6",
    phraseCol: "\u30D5\u30EC\u30FC\u30BA",
    meaningCol: "\u610F\u5473",
    vocabHeading: "\u8A9E\u5F59\u8868",
    wordCol: "\u5358\u8A9E",
    formCol: "\u6587\u4E2D\u306E\u5F62",
    coveredCol: "\u51FA\u73FE",
    plainHeading: "\u30DE\u30FC\u30AF\u306A\u3057\u539F\u6587\uFF08\u30B3\u30D4\u30FC\u7528\uFF09"
  }
};
function noteLang(t) {
  return t === "none" ? "en" : t;
}
function noteTitleFor(t) {
  return NOTE_LABELS[noteLang(t)].noteTitle;
}
function buildNote(opts, result) {
  var _a;
  const highlighted = highlightWords(result.article, result);
  const date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const wordList = opts.words.map((w) => `"${w}"`).join(", ");
  const L = NOTE_LABELS[noteLang(opts.translation)];
  const paragraphs = highlighted.split(/\n\n+/);
  const body = paragraphs.map((p, i) => {
    var _a2, _b;
    const t = (_b = (_a2 = result.translations) == null ? void 0 : _a2[i]) == null ? void 0 : _b.trim();
    return t ? `${p}

> \u{1F310} ${t}` : p;
  }).join("\n\n");
  const tableRows = result.usage.map((u) => {
    const covered = new RegExp(
      `\\b${escapeRegExp2(u.form)}\\b|==${escapeRegExp2(u.form)}==`,
      "i"
    ).test(highlighted);
    return `| ${u.word} | ${u.form} | ${covered ? "\u2705" : "\u26A0\uFE0F"} |`;
  }).join("\n");
  const phraseRows = ((_a = result.phrases) != null ? _a : []).map((p) => `| ${p.phrase.replace(/\|/g, "\\|")} | ${p.meaning.replace(/\|/g, "\\|")} |`).join("\n");
  const phraseSection = phraseRows ? `
## ${L.phrasesHeading}

| ${L.phraseCol} | ${L.meaningCol} |
|---|---|
${phraseRows}

---
` : "";
  const plainSection = opts.includePlain ? `
---

## ${L.plainHeading}

${result.article}
` : "";
  return `---
created: ${date}
source: beyond-words
model: ${result.model}
difficulty: ${opts.difficulty}
style: ${opts.style}
translation: ${opts.translation}
target_length: ${opts.targetLength}
word_count: ${opts.words.length}
words: [${wordList}]
---

# ${L.noteTitle} \xB7 ${date}

> [!info] ${L.infoTitle}
> - ${L.infoLine(opts.difficulty, opts.targetLength, opts.words.length)}
> - ${L.sourceLabel} \`${result.model}\`

${body}

---
${phraseSection}
## ${L.vocabHeading}

| ${L.wordCol} | ${L.formCol} | ${L.coveredCol} |
|---|---|---|
${tableRows}
${plainSection}`;
}

// src/settings.ts
var import_obsidian2 = require("obsidian");
var PROVIDER_PRESETS = [
  {
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    note: "\u4FBF\u5B9C\u7A33\u5B9A\uFF0C\u652F\u6301 JSON \u8F93\u51FA"
  },
  {
    name: "Kimi\uFF08\u9AD8\u901F\uFF09",
    baseUrl: "https://api.kimi.com/coding/v1",
    model: "kimi-for-coding-highspeed",
    note: "\u5B9E\u6D4B\u7EA6 45s \u51FA\u6587\uFF1B\u52FF\u9009 kimi-for-coding\uFF08\u6781\u6162\u6613\u8D85\u65F6\uFF09"
  },
  {
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    note: "\u5B98\u65B9\u7AEF\u70B9\uFF0C\u9700\u53EF\u76F4\u8FDE\u7F51\u7EDC"
  }
];
var WordWeaveSettingTab = class extends import_obsidian2.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  /**
   * 声明式设置定义（Obsidian 1.13+）：让设置项出现在设置搜索结果中。
   * 实际渲染仍由 display() 负责（兼容 minAppVersion 1.5.7 的旧版客户端），
   * 两者共用同一份 get/set，数据完全一致。
   */
  getSettingDefinitions() {
    return [
      {
        name: "API Key",
        desc: "\u4EC5\u4FDD\u5B58\u5728\u5F53\u524D\u5E93\u63D2\u4EF6\u914D\u7F6E\u76EE\u5F55\u7684 data.json \u4E2D\uFF1B\u9700\u4E0E\u6240\u9009\u670D\u52A1\u5546\u5BF9\u5E94\u3002",
        control: { type: "text", key: "apiKey", placeholder: "sk-\u2026" }
      },
      {
        name: "Base URL",
        desc: "OpenAI \u517C\u5BB9\u7AEF\u70B9\uFF0C\u4E0D\u542B /chat/completions\u3002",
        control: {
          type: "text",
          key: "baseUrl",
          placeholder: "https://api.deepseek.com/v1"
        }
      },
      {
        name: "\u6A21\u578B",
        desc: "\u5982 deepseek-chat / kimi-for-coding-highspeed / gpt-4o-mini\u3002",
        control: { type: "text", key: "model", placeholder: "deepseek-chat" }
      },
      {
        name: "\u5F3A\u5236 Mock \u6A21\u5F0F",
        desc: "\u5F00\u542F\u540E\u5373\u4F7F\u5DF2\u914D\u7F6E API \u4E5F\u4F7F\u7528\u5047\u6570\u636E\uFF0C\u7528\u4E8E\u8C03\u8BD5 UI\u3002",
        control: { type: "toggle", key: "mockMode" }
      },
      {
        name: "\u7B14\u8BB0\u4FDD\u5B58\u76EE\u5F55",
        desc: "\u751F\u6210\u7684\u5355\u8BCD\u6587\u7AE0\u4FDD\u5B58\u5230\u8BE5\u76EE\u5F55\u4E0B\u3002",
        control: { type: "text", key: "noteFolder", placeholder: "BeyondWords" }
      }
    ];
  }
  getControlValue(key) {
    return this.plugin.settings[key];
  }
  async setControlValue(key, value) {
    this.plugin.settings[key] = value;
    await this.plugin.saveSettings();
  }
  /** 渲染设置页（旧版 Obsidian 的 UI 入口；1.13+ 的搜索索引走 getSettingDefinitions） */
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian2.Setting(containerEl).setName("LLM API\uFF08OpenAI \u517C\u5BB9\uFF09").setHeading();
    containerEl.createEl("p", {
      cls: "ww-settings-hint",
      text: "\u672A\u914D\u7F6E API key \u65F6\u81EA\u52A8\u4F7F\u7528\u5185\u7F6E Mock \u751F\u6210\u5668\uFF0C\u53EF\u5148\u4F53\u9A8C\u5B8C\u6574\u6D41\u7A0B\u3002\u63A8\u8350 DeepSeek\uFF1A\u4FBF\u5B9C\u4E14\u652F\u6301 JSON \u8F93\u51FA\u3002"
    });
    const presetSetting = new import_obsidian2.Setting(containerEl).setName("\u670D\u52A1\u5546\u9884\u8BBE").setDesc("\u4E00\u952E\u586B\u5145 Base URL \u548C\u6A21\u578B\u540D\uFF1BAPI Key \u4ECD\u9700\u586B\u5199\u5BF9\u5E94\u670D\u52A1\u5546\u7684 key\u3002");
    for (const p of PROVIDER_PRESETS) {
      presetSetting.addButton(
        (b) => b.setButtonText(p.name).onClick(() => {
          void this.applyPreset(p.baseUrl, p.model);
        })
      );
    }
    containerEl.createEl("p", {
      cls: "ww-settings-hint",
      text: "\u9884\u8BBE\u8BF4\u660E\uFF1A" + PROVIDER_PRESETS.map((p) => `${p.name} \u2014 ${p.note}`).join("\uFF1B")
    });
    new import_obsidian2.Setting(containerEl).setName("API Key").setDesc("\u4EC5\u4FDD\u5B58\u5728\u5F53\u524D\u5E93\u63D2\u4EF6\u914D\u7F6E\u76EE\u5F55\u7684 data.json \u4E2D").addText((t) => {
      t.inputEl.type = "password";
      t.setPlaceholder("sk-\u2026").setValue(this.plugin.settings.apiKey).onChange((v) => {
        this.plugin.settings.apiKey = v.trim();
        void this.plugin.saveSettings();
      });
    });
    new import_obsidian2.Setting(containerEl).setName("Base URL").setDesc("OpenAI \u517C\u5BB9\u7AEF\u70B9\uFF0C\u4E0D\u542B /chat/completions").addText(
      (t) => t.setPlaceholder("https://api.deepseek.com/v1").setValue(this.plugin.settings.baseUrl).onChange((v) => {
        this.plugin.settings.baseUrl = v.trim() || "https://api.deepseek.com/v1";
        void this.plugin.saveSettings();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("\u6A21\u578B").setDesc("\u5982 deepseek-chat / kimi-for-coding-highspeed / gpt-4o-mini").addText(
      (t) => t.setPlaceholder("deepseek-chat").setValue(this.plugin.settings.model).onChange((v) => {
        this.plugin.settings.model = v.trim() || "deepseek-chat";
        void this.plugin.saveSettings();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("\u5F3A\u5236 Mock \u6A21\u5F0F").setDesc("\u5F00\u542F\u540E\u5373\u4F7F\u5DF2\u914D\u7F6E API \u4E5F\u4F7F\u7528\u5047\u6570\u636E\uFF0C\u7528\u4E8E\u8C03\u8BD5 UI").addToggle(
      (t) => t.setValue(this.plugin.settings.mockMode).onChange((v) => {
        this.plugin.settings.mockMode = v;
        void this.plugin.saveSettings();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("\u8F93\u51FA").setHeading();
    new import_obsidian2.Setting(containerEl).setName("\u7B14\u8BB0\u4FDD\u5B58\u76EE\u5F55").addText(
      (t) => t.setPlaceholder("BeyondWords").setValue(this.plugin.settings.noteFolder).onChange((v) => {
        this.plugin.settings.noteFolder = v.trim() || "BeyondWords";
        void this.plugin.saveSettings();
      })
    );
  }
  async applyPreset(baseUrl, model) {
    this.plugin.settings.baseUrl = baseUrl;
    this.plugin.settings.model = model;
    await this.plugin.saveSettings();
    this.display();
  }
};

// src/modal.ts
var MAX_WORDS_PER_RUN = 40;
var PDF_POS_TAGS = /* @__PURE__ */ new Set([
  "n",
  "v",
  "vt",
  "vi",
  "adj",
  "adv",
  "ad",
  "prep",
  "conj",
  "pron",
  "num",
  "art",
  "aux",
  "int",
  "abbr",
  "pl",
  "sb",
  "sth",
  "us",
  "uk",
  "etc",
  "eg",
  "ie",
  "phr",
  "pp",
  "pt",
  "c",
  "u",
  "a",
  "an",
  "the"
]);
function parsePdfVocab(raw) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const clean = line.trim().replace(/^(\d+[.、):]?|[-•·*])\s*/, "");
    const m = clean.match(/^([A-Za-z][A-Za-z-]{1,25})(?![A-Za-z])/);
    if (!m)
      continue;
    const w = m[1].toLowerCase();
    if (PDF_POS_TAGS.has(w) || seen.has(w))
      continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}
var WordWeaveModal = class extends import_obsidian3.Modal {
  constructor(app, plugin) {
    super(app);
    // 表单状态
    this.sourceMode = "paste";
    this.pastedText = "";
    this.selectedFile = "";
    /** PDF 提取缓存：避免每次刷新计数都重解析整个 PDF */
    this.pdfCache = null;
    this.wordCount = 15;
    this.difficulty = 5.5;
    this.targetLength = 300;
    this.style = "narrative";
    this.translation = "zh";
    this.includePlain = true;
    this.busy = false;
    this.plugin = plugin;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("ww-modal");
    contentEl.createEl("h2", { text: "\u4E0D\u6B62\u5355\u8BCD", cls: "ww-title" });
    contentEl.createEl("p", {
      text: "\u628A\u8981\u80CC\u7684\u5355\u8BCD\u7F16\u6210\u4E00\u7BC7\u6587\u7AE0\uFF0C\u5728\u8BED\u5883\u91CC\u5B66\u4F1A\u7528\u6CD5\u3002",
      cls: "ww-subtitle"
    });
    this.renderApiSection(contentEl);
    const allFiles = this.app.vault.getFiles();
    const txtFiles = allFiles.filter((f) => f.extension === "txt").map((f) => f.path);
    const pdfFiles = allFiles.filter((f) => f.extension === "pdf").map((f) => f.path);
    new import_obsidian3.Setting(contentEl).setName("\u5355\u8BCD\u6765\u6E90").setDesc("\u7C98\u8D34\u5355\u8BCD\uFF0C\u6216\u9009\u62E9\u5E93\u4E2D\u7684 txt / PDF \u8BCD\u8868\uFF08PDF \u81EA\u52A8\u63D0\u53D6\u6BCF\u884C\u9996\u4E2A\u82F1\u6587\u5355\u8BCD\uFF09").addDropdown(
      (d) => d.addOption("paste", "\u76F4\u63A5\u7C98\u8D34").addOption("file", "\u5E93\u5185 txt \u6587\u4EF6").addOption("pdf", "\u5E93\u5185 PDF \u6587\u4EF6").setValue(this.sourceMode).onChange((v) => {
        this.sourceMode = v;
        this.renderSourceSection(sourceContainer, txtFiles, pdfFiles);
        this.updateCountLabel();
      })
    );
    const sourceContainer = contentEl.createDiv("ww-source");
    this.renderSourceSection(sourceContainer, txtFiles, pdfFiles);
    const countSetting = new import_obsidian3.Setting(contentEl).setName("\u80CC\u8BF5\u6570\u91CF").setDesc(`\u53D6\u8BCD\u8868\u524D N \u4E2A\u8BCD\uFF08\u5355\u6B21\u6700\u591A ${MAX_WORDS_PER_RUN} \u4E2A\uFF09`).addSlider(
      (s) => s.setLimits(5, MAX_WORDS_PER_RUN, 1).setValue(this.wordCount).onChange((v) => {
        this.wordCount = v;
        this.updateCountLabel();
      })
    );
    this.countTextEl = countSetting.descEl.createSpan(" ww-count-hint");
    const bandOptions = {};
    for (let b = 4; b <= 9; b += 0.5) {
      bandOptions[b.toFixed(1)] = `\u96C5\u601D ${b.toFixed(1)}${b === 5.5 ? "\uFF08\u63A8\u8350\uFF09" : ""}`;
    }
    new import_obsidian3.Setting(contentEl).setName("\u751F\u6210\u96BE\u5EA6\uFF08\u96C5\u601D\u542C\u529B\uFF09").setDesc("\u751F\u6210\u8BE5\u5206\u6570\u80FD\u542C\u61C2\u3001\u7565\u96BE\u4E00\u70B9\u7684\u6587\u7AE0\uFF08\u53EF\u7406\u89E3\u8F93\u5165 i+1\uFF09").addDropdown(
      (d) => d.addOptions(bandOptions).setValue(this.difficulty.toFixed(1)).onChange((v) => this.difficulty = Number(v))
    );
    const lengthSetting = new import_obsidian3.Setting(contentEl).setName("\u6587\u7AE0\u957F\u5EA6").setDesc("\u62D6\u52A8\u8C03\u6574\u76EE\u6807\u82F1\u6587\u8BCD\u6570\uFF0810 \u8BCD\u4E00\u6863\uFF09\uFF0C\u4E0B\u9650\u968F\u80CC\u8BF5\u6570\u91CF\u81EA\u52A8\u63D0\u9AD8").addSlider((s) => {
      this.lengthSlider = s;
      s.setLimits(this.minLength(), 800, 10).setValue(this.targetLength).onChange((v) => {
        this.targetLength = v;
        this.updateLengthHint();
      });
    });
    this.lengthHintEl = lengthSetting.descEl.createSpan(" ww-count-hint");
    new import_obsidian3.Setting(contentEl).setName("\u6587\u4F53").setDesc("\u8BB0\u53D9\u6587\u6700\u9002\u5408\u8BB0\u7528\u6CD5\uFF0C\u8BF4\u660E\u6587\u66F4\u63A5\u8FD1\u8003\u8BD5\u9605\u8BFB").addDropdown(
      (d) => d.addOptions({
        narrative: "\u8BB0\u53D9\u6587 \xB7 \u5C0F\u6545\u4E8B",
        expository: "\u8BF4\u660E\u6587 \xB7 \u8BAE\u8BBA\u6587",
        journal: "\u65E5\u8BB0 \xB7 \u7B2C\u4E00\u4EBA\u79F0"
      }).setValue(this.style).onChange((v) => this.style = v)
    );
    new import_obsidian3.Setting(contentEl).setName("\u7FFB\u8BD1\u8BED\u8A00").setDesc("\u5728\u6BCF\u6BB5\u82F1\u6587\u4E0B\u65B9\u7ED9\u51FA\u6574\u6BB5\u8BD1\u6587\uFF0C\u5E76\u5728\u7B14\u8BB0\u672B\u5C3E\u63D0\u53D6\u6587\u4E2D\u6709\u5B66\u4E60\u4EF7\u503C\u7684\u77ED\u8BED").addDropdown(
      (d) => d.addOptions({
        zh: "\u4E2D\u6587\uFF08\u63A8\u8350\uFF09",
        en: "English \xB7 \u7B80\u6613\u91CA\u4E49",
        ja: "\u65E5\u672C\u8A9E",
        none: "\u4E0D\u7FFB\u8BD1"
      }).setValue(this.translation).onChange((v) => this.translation = v)
    );
    new import_obsidian3.Setting(contentEl).setName("\u9644\u65E0\u6807\u8BB0\u539F\u6587").setDesc("\u7B14\u8BB0\u672B\u5C3E\u518D\u9644\u4E00\u4EFD\u65E0 ==\u9AD8\u4EAE== \u6807\u8BB0\u7684\u7EAF\u82F1\u6587\u539F\u6587\uFF0C\u65B9\u4FBF\u590D\u5236\u5230\u9605\u8BFB/\u542C\u529B\u8F6F\u4EF6").addToggle(
      (t) => t.setValue(this.includePlain).onChange((v) => this.includePlain = v)
    );
    this.errorEl = contentEl.createDiv("ww-error");
    this.errorEl.hide();
    this.statusEl = contentEl.createDiv("ww-status");
    const btnRow = contentEl.createDiv("ww-actions");
    this.submitBtn = btnRow.createEl("button", {
      text: "\u751F\u6210\u6587\u7AE0",
      cls: "mod-cta ww-submit"
    });
    this.submitBtn.addEventListener("click", () => void this.onSubmit());
    this.updateCountLabel();
    this.updateLengthConstraints();
  }
  renderSourceSection(container, txtFiles, pdfFiles) {
    container.empty();
    if (this.sourceMode === "paste") {
      const ta = container.createEl("textarea", {
        cls: "ww-textarea",
        attr: { rows: "7", placeholder: "abandon\nability\nparadigm\n\u2026\uFF08\u6BCF\u884C\u4E00\u4E2A\u5355\u8BCD\uFF09" }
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
        text: this.sourceMode === "pdf" ? "\u5E93\u91CC\u8FD8\u6CA1\u6709 PDF \u6587\u4EF6\u3002\u628A\u8BCD\u8868 PDF \u590D\u5236\u8FDB\u5E93\u540E\u91CD\u5F00\u6B64\u7A97\u53E3\u3002" : "\u5E93\u91CC\u8FD8\u6CA1\u6709 txt \u6587\u4EF6\u3002\u628A\u8BCD\u8868\uFF08\u5982 programmer_vocab_800.txt\uFF09\u590D\u5236\u5230\u5E93\u6839\u76EE\u5F55\u540E\u91CD\u5F00\u6B64\u7A97\u53E3\u3002"
      });
      return;
    }
    new import_obsidian3.Setting(container).setName("\u8BCD\u8868\u6587\u4EF6").addDropdown((d) => {
      for (const p of files)
        d.addOption(p, p);
      d.setValue(this.selectedFile || files[0]);
      this.selectedFile = d.getValue();
      d.onChange((v) => {
        this.selectedFile = v;
        this.updateCountLabel();
      });
    });
  }
  /** PDF 词表提取：每页 getTextContent 拼成文本，取每行首个英文词（跳过词性缩写），去重 */
  async readPdfWords(f) {
    if (this.pdfCache && this.pdfCache.path === f.path && this.pdfCache.mtime === f.stat.mtime) {
      return this.pdfCache.words;
    }
    const pdfjs = await (0, import_obsidian3.loadPdfJs)();
    const buf = await this.app.vault.readBinary(f);
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    try {
      let raw = "";
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        raw += tc.items.map((it) => it.str + (it.hasEOL ? "\n" : " ")).join("") + "\n";
      }
      const words = parsePdfVocab(raw);
      this.pdfCache = { path: f.path, mtime: f.stat.mtime, words };
      return words;
    } finally {
      void doc.destroy();
    }
  }
  parseWords(raw) {
    const seen = /* @__PURE__ */ new Set();
    return raw.split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z][a-z -]*[a-z]$/.test(l)).filter((w) => seen.has(w) ? false : (seen.add(w), true));
  }
  async getWords() {
    if (this.sourceMode === "file" || this.sourceMode === "pdf") {
      if (!this.selectedFile)
        return [];
      const f = this.app.vault.getFileByPath(this.selectedFile);
      if (!f)
        return [];
      if (this.sourceMode === "pdf") {
        try {
          return await this.readPdfWords(f);
        } catch (e) {
          console.error("Word Weave: PDF \u89E3\u6790\u5931\u8D25", e);
          new import_obsidian3.Notice("PDF \u89E3\u6790\u5931\u8D25\uFF1A" + (e instanceof Error ? e.message : String(e)));
          return [];
        }
      }
      return this.parseWords(await this.app.vault.cachedRead(f));
    }
    return this.parseWords(this.pastedText);
  }
  updateCountLabel() {
    const el = this.countTextEl;
    if (!el)
      return;
    void this.getWords().then((words) => {
      const total = words.length;
      const n = Math.min(this.wordCount, Math.max(total, 5));
      el.setText(
        total > 0 ? `\uFF08\u5DF2\u5BFC\u5165 ${total} \u8BCD\uFF0C\u5C06\u4F7F\u7528 ${n} \u8BCD\uFF09` : "\uFF08\u7B49\u5F85\u8F93\u5165\u5355\u8BCD\u2026\uFF09"
      );
    });
    this.updateLengthConstraints();
  }
  /** 数量↔长度软约束：每个目标词约 10 词上下文，保证文章正常即可，下限 100、上限 800 */
  minLength() {
    return Math.min(800, Math.max(100, Math.ceil(this.wordCount * 10 / 10) * 10));
  }
  updateLengthHint() {
    if (!this.lengthHintEl)
      return;
    const per = Math.round(this.targetLength / Math.max(this.wordCount, 1));
    this.lengthHintEl.setText(`\uFF08${this.targetLength} \u8BCD \xB7 \u6BCF\u8BCD\u7EA6 ${per} \u8BCD\u4E0A\u4E0B\u6587\uFF09`);
  }
  updateLengthConstraints() {
    if (!this.lengthSlider)
      return;
    const min = this.minLength();
    this.lengthSlider.setLimits(min, 800, 10);
    if (this.targetLength < min) {
      this.targetLength = min;
      this.lengthSlider.setValue(min);
    }
    this.updateLengthHint();
  }
  /** 逐级创建目录（支持 a/b/c），返回规范化路径 */
  async ensureFolder(folder) {
    const norm = (0, import_obsidian3.normalizePath)(folder);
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
  async createNoteFile(content) {
    const folder = await this.ensureFolder(this.plugin.settings.noteFolder);
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:T]/g, "-").slice(0, 19);
    const base = `${folder}/${noteTitleFor(this.translation)}-${stamp}`;
    let path = (0, import_obsidian3.normalizePath)(`${base}.md`);
    for (let i = 2; this.app.vault.getAbstractFileByPath(path); i++) {
      path = (0, import_obsidian3.normalizePath)(`${base}-${i}.md`);
    }
    return this.app.vault.create(path, content);
  }
  setBusy(busy, status = "") {
    this.busy = busy;
    if (!this.submitBtn || !this.statusEl)
      return;
    this.submitBtn.disabled = busy;
    this.submitBtn.setText(busy ? "\u751F\u6210\u4E2D\u2026" : "\u751F\u6210\u6587\u7AE0");
    this.submitBtn.toggleClass("ww-loading", busy);
    this.statusEl.setText(status);
  }
  showError(msg) {
    if (!this.errorEl)
      return;
    this.errorEl.setText(msg);
    this.errorEl.show();
  }
  async onSubmit() {
    var _a;
    if (this.busy)
      return;
    (_a = this.errorEl) == null ? void 0 : _a.hide();
    const words = (await this.getWords()).slice(0, this.wordCount);
    if (words.length < 5) {
      this.showError("\u6709\u6548\u5355\u8BCD\u4E0D\u8DB3 5 \u4E2A\u3002\u8BF7\u68C0\u67E5\u683C\u5F0F\uFF1A\u6BCF\u884C\u4E00\u4E2A\u82F1\u6587\u5355\u8BCD\u3002");
      return;
    }
    const opts = {
      words,
      difficulty: this.difficulty,
      targetLength: this.targetLength,
      style: this.style,
      translation: this.translation,
      includePlain: this.includePlain
    };
    this.setBusy(true, "\u51C6\u5907\u751F\u6210\u2026");
    try {
      const result = await generateArticle(
        opts,
        this.plugin.settings,
        (s) => {
          var _a2;
          return (_a2 = this.statusEl) == null ? void 0 : _a2.setText(s);
        }
      );
      const noteContent = buildNote(opts, result);
      const file = await this.createNoteFile(noteContent);
      new import_obsidian3.Notice(`\u5DF2\u751F\u6210\uFF1A${file.basename}\uFF08${words.length} \u8BCD\uFF0C${result.model}\uFF09`);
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
  renderApiSection(container) {
    const s = this.plugin.settings;
    const box = container.createDiv("ww-api");
    const row = box.createDiv("ww-api-row");
    const dot = row.createSpan("ww-api-dot");
    const statusSpan = row.createSpan("ww-api-status");
    const toggleBtn = row.createEl("button", { text: "\u914D\u7F6E API", cls: "ww-api-toggle" });
    const updateStatus = () => {
      const ok = !s.mockMode && s.apiKey.trim().length > 0;
      dot.toggleClass("ww-api-ok", ok);
      dot.toggleClass("ww-api-mock", !ok);
      const host = s.baseUrl.replace(/^https?:\/\//, "").split("/")[0];
      statusSpan.setText(ok ? `${s.model} \xB7 ${host}` : "\u672A\u914D\u7F6E API\uFF0C\u5F53\u524D\u4F7F\u7528 Mock \u5047\u6570\u636E");
    };
    updateStatus();
    const panel = box.createDiv("ww-api-panel");
    panel.hide();
    let panelOpen = false;
    toggleBtn.addEventListener("click", () => {
      panelOpen = !panelOpen;
      if (panelOpen)
        panel.show();
      else
        panel.hide();
      toggleBtn.setText(panelOpen ? "\u6536\u8D77" : "\u914D\u7F6E API");
    });
    new import_obsidian3.Setting(panel).setName("\u670D\u52A1\u5546").setDesc("\u9009\u62E9\u9884\u8BBE\u81EA\u52A8\u586B\u5145\u63A5\u53E3\u5730\u5740\u548C\u6A21\u578B\uFF1B\u81EA\u5B9A\u4E49\u8BF7\u5728\u8BBE\u7F6E\u9875\u4FEE\u6539").addDropdown((d) => {
      PROVIDER_PRESETS.forEach((p, i) => {
        d.addOption(String(i), p.name);
      });
      d.addOption("custom", "\u81EA\u5B9A\u4E49");
      const idx = PROVIDER_PRESETS.findIndex(
        (p) => p.baseUrl === s.baseUrl && p.model === s.model
      );
      d.setValue(idx >= 0 ? String(idx) : "custom");
      d.onChange((v) => {
        if (v === "custom")
          return;
        const p = PROVIDER_PRESETS[Number(v)];
        s.baseUrl = p.baseUrl;
        s.model = p.model;
        void this.plugin.saveSettings().then(updateStatus);
      });
    });
    new import_obsidian3.Setting(panel).setName("API Key").setDesc("\u5373\u8F93\u5373\u5B58\uFF0C\u4EC5\u4FDD\u5B58\u5728\u672C\u5E93\u63D2\u4EF6 data.json\uFF1B\u9700\u4E0E\u4E0A\u65B9\u670D\u52A1\u5546\u5BF9\u5E94").addText((t) => {
      t.inputEl.type = "password";
      t.setPlaceholder("sk-\u2026").setValue(s.apiKey).onChange((v) => {
        s.apiKey = v.trim();
        void this.plugin.saveSettings().then(updateStatus);
      });
    });
  }
};

// src/main.ts
var WordWeavePlugin = class extends import_obsidian4.Plugin {
  async onload() {
    await this.loadSettings();
    this.addRibbonIcon("book-open-text", "\u4E0D\u6B62\u5355\u8BCD\uFF1A\u751F\u6210\u5355\u8BCD\u6587\u7AE0", () => {
      new WordWeaveModal(this.app, this).open();
    });
    this.addCommand({
      id: "open-generator",
      name: "\u751F\u6210\u5355\u8BCD\u6587\u7AE0",
      callback: () => new WordWeaveModal(this.app, this).open()
    });
    this.addSettingTab(new WordWeaveSettingTab(this.app, this));
  }
  async loadSettings() {
    const data = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
