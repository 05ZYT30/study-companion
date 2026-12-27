# Study Companion

English · [简体中文](README.md)

**Contents**
[Screenshots](#screens) · [Devices](#devices) · [Install](#guide-install) · [Models and keys](#guide-model) · [Web search](#guide-web) · [Provider recipes](#guide-providers) · [Study and save](#guide-study) · [Note retrieval](#guide-notes) · [Troubleshooting](#guide-faq) · [Privacy](#guide-privacy)

Select a passage in Obsidian, ask follow-up questions and turn the discussion into linked notes you can revisit.

**Obsidian 1.11.4+** · [Download 0.2.0](https://github.com/05ZYT30/study-companion/releases/download/0.2.0/study-companion-0.2.0.zip) · [Build and contribute](CONTRIBUTING.en.md) · [Apache 2.0](LICENSE)

<a id="screens"></a>

## Ask about a passage

Select **variance** and ask why group B has a larger variance when both groups have the same mean. Compare each step in the sidebar with the table in your note.

![Variance calculations in the Obsidian sidebar](assets/screenshots/desktop.png)

*Captured in a local Obsidian test vault with sample notes and a simulated model response.*

| While reading | What you can do |
| --- | --- |
| A sentence is unclear | Select text in editing or reading mode and start a conversation |
| You remember related material | Select a folder and let the model decide when to consult other Markdown notes |
| You understand | Review the explanation, links and proposed edits before saving |
| You need more time | Save a pending question and return for a self-test |

<a id="devices"></a>

## Desktop and mobile

| Device | How to use it |
| --- | --- |
| Windows | New configurations start in the right sidebar. Popping out a conversation remembers the window preference. Change the conversation location in settings to return to the sidebar. Existing preferences are preserved. |
| iPhone | Select a passage in reading view and tap the AI action. Swipe the header up to expand or down to restore, then down again to hide. Short windows use the available height. |
| iPad | Drag the title bar to move the panel and the bottom corner to resize it. Tap the note to hide the panel. Scrolling keeps the answer visible. |

Use the conversation ribbon icon to resume and the history button to switch sessions. Mark your understanding, preview the draft, edit the Markdown if needed and confirm. The draft uses your curated excerpt if available or the latest response on the selected branch. Each save creates a Markdown file in `Study drafts/`. Retry failed writes without closing the dialog.

Mobile drafts leave the source untouched. Your existing sync tool handles file transfers. A local save does not confirm delivery to another device. On desktop, select the passage again to work from a mobile draft. New desktop selections check the entire note before linking. If the text changes or a legacy chat lacks a revision, select the passage again.

<p align="center">
  <img src="assets/screenshots/phone.png" width="24%" alt="Phone drawer simulation">
  <img src="assets/screenshots/tablet.png" width="70%" alt="Tablet panel simulation">
</p>

**Mobile preview.** These layouts were tested with simulated touch input in desktop Obsidian. Native keyboards, selection menus and safe areas still need testing on iPhone and iPad. Try a test vault first.

<a id="guide-install"></a>

## Install

1. [Download 0.2.0](https://github.com/05ZYT30/study-companion/releases/download/0.2.0/study-companion-0.2.0.zip) or select the plugin ZIP from [Releases](https://github.com/05ZYT30/study-companion/releases). GitHub source archives require a build.
2. Extract into `.obsidian/plugins/` in a test vault. Check for an extra nested folder.

```text
.obsidian/plugins/study-companion/
├── main.js
├── manifest.json
└── styles.css
```

3. Restart Obsidian, allow community plugins under Settings → Community plugins and enable Study Companion. To update, disable it first, replace the three files above and keep your existing `data.json` and settings.

<a id="guide-model"></a>

## Connect DeepSeek

Create an [API key](https://platform.deepseek.com/api_keys) and check that your account has credit. Calls may incur charges. Keep the key out of notes and issue reports.

Go to Settings → Study Companion → Model. Choose Add configuration and make it active. Select the provider before editing Advanced model connection settings because changing providers can reset defaults.

| Setting | Example |
| --- | --- |
| Provider | Custom OpenAI-compatible endpoint |
| API protocol | Chat Completions |
| API base URL | `https://api.deepseek.com` |
| Model | `deepseek-flash` |
| API key | Select or create a key in Obsidian SecretStorage |

Click Test connection. The plugin appends `/chat/completions` to the base URL. You can keep web search off. Folder retrieval operates independently. Check [DeepSeek's API guide](https://api-docs.deepseek.com/) for current identifiers.

<a id="guide-web"></a>

## Configure web search

Start with DeepSeek for answers and Tavily for search results. Test the model first, then configure search separately.

1. Create a search key at [Tavily](https://app.tavily.com/). In Study Companion settings, add a search configuration under Search configurations. Select REST search API and Tavily.
2. Keep the preset endpoint https://api.tavily.com/search and select a separate Tavily key in Obsidian SecretStorage. Never send the model key to an independent search service.
3. Under Independent search policy, choose Use one configuration and select your new configuration. Set the model's web route to independent search. Enable web search and check the composer toggle.
4. Choose Model decides (function calling). For models without tool support, select Search every question first. This can increase usage and send ordinary questions to the search provider.
5. Ask “Search the web for the latest official Obsidian desktop changelog. Give the version, date and source link.” Check the search activity and open the cited page. A successful model connection alone does not verify search.

<a id="guide-providers"></a>

### Provider recipes

These recipes reflect the plugin adapters. Choose a model ID available to your account and check plan and tool support.

| Model configuration | Route | Setup |
| --- | --- | --- |
| DeepSeek direct | Independent | Custom Chat Completions plus a separate Tavily, Brave, Exa or Serper key |
| OpenAI | Independent or hosted when supported | Choose the OpenAI preset. For hosted search use Responses API and a model supporting web_search. Otherwise configure an independent service |
| Kimi Coding | Independent | Match the Kimi Coding preset and plan search adapter with the corresponding Coding credentials |
| GLM Coding Plan | Independent | Choose the GLM Coding Plan preset and matching adapter with a plan key for WebSearch Prime |
| Volcengine Ark | Hosted | Choose the Ark preset, Responses API, web_search and a compatible model or endpoint |
| Other OpenAI-compatible services | Independent | Enter the compatible base URL and model ID, then select a search configuration |

**Self-hosting and backups** — Enable JSON for SearXNG and enter its /search URL. For remote MCP, use Streamable HTTP and match the tool name and query argument. Fail over in priority order retries timeouts, rate limits, quota issues and server errors. Fix authentication failures directly. Backup providers may receive the query.

**Notes only** — Disable web search and select a folder as shown below. For web only, select the current-document-only option to exclude other notes. Even with both off, the model receives the question and relevant context.

<a id="guide-study"></a>

## Demo 1 · Turn one sentence into two notes

These examples use synthetic material. Model wording and titles will vary. Some study controls and the placement rules currently use Chinese labels.

### 1. Prepare a test vault

Skip this step for chat alone. To create new question and concept pages, create a top-level folder named `10 Basics` and a vault-root file named `我的笔记要求.md`. Copy the heading exactly. If the file exists, add only the missing list entry to that section.

```markdown
## 10. 文件夹放置

- `10 Basics`: Mathematics and statistics
```

This version recognizes existing top-level folders listed in backticks under that heading. A folder name must begin with 10, 20, 30, 40, 50, 60 or 70 followed by a space. Retrieval scope and save destination are separate settings.

### 2. Ask and follow up

Use 打开学习对话 in the ribbon or command palette to open chat without a selection. Pop out the current chat from the sidebar header. Follow verified note links to the source or use 复制 Markdown to copy the answer with its math delimiters.

Create `Reading.md` with “I need to understand variance.” Select “variance” and click the reading-mode AI action or use the command palette in editing mode.

> **You** What is variance? Why can't we just average the deviations?
>
> **Example answer** If 0 and 2 are equally likely, the mean is 1. The deviations −1 and 1 cancel, even though the values differ.
>
> **You** Walk me through the squares.
>
> **Example answer** Both squared deviations equal 1. Population variance is (1 + 1) / 2 = 1.

### 3. Review and save

1. Choose 我理解了 (understood) or 暂未理解 (still learning). Closing the panel leaves the question open.
2. Check the selection and conversation branch before sending them for drafting. Confirm the status of each question and skip unwanted items.
3. Review matches by title and alias. Reusing a concept page links to it by default. Optionally append principles, examples or a self-test. Otherwise choose `10 Basics` for a new page.
4. The original text stays unchanged by default. Select a link target and optionally include a short explanation. Choose 预览文件变更 (preview changes), inspect each file and select 重新核对文件版本 (recheck versions).
5. Choose 确认保存… → 仅保存 (confirm → save only). A local Git commit is optional for Git-managed vaults. Closing the preview discards the draft. Recreate it from the original message.

For a concept named Variance, the proposed edit might look like this.

```diff
- I need to understand variance.
+ I need to understand [[10 Basics/Variance|variance]].
```

| File | Example contents |
| --- | --- |
| `10 Basics/What is variance.md` | Question, explanation, status and review history |
| `10 Basics/Variance.md` | Definition, worked calculation and self-test |

The plugin renders math in the review dialog. Inspect the raw payload or switch between rendered file changes and Markdown. For formula errors, locate the draft line, edit it under 修正草稿内容与公式 and preview again. The footer shows progress. Hover over it for timings.

![Review the proposed knowledge and question notes](assets/screenshots/review.png)

### 4. Return to a pending question

Run 继续学习待理解的问题 from the command palette. Select a question and resume the discussion. If the conversation has expired, the latest question record provides context.

Try answering “What is the population variance of equally likely values 1 and 3?” Write your answer before self-assessing. The mean is 2 and the variance is 1. Reviews can be appended to the question page. Self-assessment remains distinct from independent verification.

<a id="guide-notes"></a>

## Demo 2 · Context-aware retrieval

**Note search depth** in Study Companion settings sets a ceiling per answer. Choose Quick (2 calls), Auto (default, 12) or Deep research (20). The model can finish early. Custom search limit overrides the preset with 1–24 calls. Clear it to reset. Repeated queries reuse results. Tool rounds and shared result characters are also bounded, with smaller character budgets on mobile.

Try asking “Find separate TALENT references for reloading the encoder and using run_baseline_v2.py. Cite each note.” Search reads Markdown notes in the allowed folder, not Python source files. At the limit, select **Continue search**, add the missing keywords and send the follow-up. Each answer starts a fresh allowance. Additional model requests may cost more.

Optionally enter the Model context window in tokens (at least 4096). The plugin remembers it by model name and adjusts the character budget after estimating input and reserving output space. Leave it blank for device defaults.

1. Enable Allow folder-scoped retrieval. Enter `10 Basics` under Allowed knowledge folders. Use one vault-relative path per line. Leaving the list blank defaults to the source note's folder.
2. Create `10 Basics/Export guide.md` containing “Our test project exports embeddings as JSONL. Each line holds a vector and its passage ID.”
3. Start a conversation from a different note. Select `10 Basics` in the composer instead of the current-document-only option. Send these messages separately.

> What format does our project use for embedding exports?
>
> Can you look again and show me the original wording?

Check the cited passage for JSONL in Export guide. Retrieval searches other Markdown notes in one authorized folder, excluding the source file. The selected passage is already available for discussion. There is no vault-wide vector index.

The model can call the retrieval tool when needed. For follow-ups, the plugin also uses the previous question, a reply excerpt and the selection to resolve the topic and decide whether to fetch evidence in advance. If the context is sufficient it can answer directly. Try adding a filename or keyword if it misses a passage. Conversation search only covers chat history.

**Privacy** — Once you authorize a folder, relevant passages may be sent to the provider even without an explicit search request. Select the current-document-only option or disable folder retrieval before asking if other notes should stay out of scope.

<a id="guide-faq"></a>

## Troubleshooting

| Symptom | Check |
| --- | --- |
| 401 or insufficient credit | Active configuration, key ownership and API balance |
| 404 or unknown model | Base URL, protocol and current provider model ID |
| Chat works but editing is unavailable | Select uniquely identifiable plain text. Complex Markdown and formulas may be discussion-only |
| No save destinations | Root rules file, exact heading, backticks and existing folder names |
| Version conflict or write lock | Check for concurrent changes and regenerate the preview. Avoid forcing locks open |

<a id="guide-privacy"></a>

## Data and license

**Origin and contributors** — Study Companion is a derivative of [AI Reading Companion 1.2.1](https://github.com/antsally9-dev/ai-reading-companion/tree/11f96de27736ff3458015a65e589abd9260bb665), licensed under [Apache 2.0](LICENSE). Original author [antsally9-dev](https://github.com/antsally9-dev) is credited as an upstream contributor for the reading conversation, model integrations, folder retrieval and excerpt drafts.

[05ZYT30](https://github.com/05ZYT30) independently maintains this fork. It adds learning outcomes, question and concept pages, reviewed links in the source text, backups and follow-up review. It also changes retrieval decisions and the sidebar. See [source provenance](UPSTREAM.md).

- The plugin is free. In-app AI chat and drafting require a working model endpoint. DeepSeek, OpenAI, Kimi Coding, GLM Coding Plan, Volcengine Ark or your custom endpoint may require an account, payment or an API key. Model credits are not included.
- Model requests can include selections, surrounding text, selected images, conversation history, confirmed preferences and retrieved passages. With folder retrieval enabled, excerpts may be sent without an explicit search prompt. Choose the current-document-only option to exclude other notes.
- Optional web search sends queries to your model provider or configured search service (Tavily, Brave, Exa, Serper, plan adapters, SearXNG or remote MCP). Fallback providers may receive queries. Page fetching contacts the result websites. Provider charges and retention policies apply.
- Version 0.1.1 removes client telemetry. Upgrading clears the old Langfuse host and keys from plugin settings while retaining model and search configurations. Back up those credentials first if needed.
- In a vault with a Git repository at its root, the plugin invokes system Git to check target files before saving. Staging and committing require the local commit option. Git can read user and system configuration outside the vault and execute configured hooks. The plugin does not push.
- Local conversations have capacity and retention limits. Inspect previews before saving. Targeted backups of modified files are stored under `.note-backups/` in the vault. Keep independent backups of important material.
