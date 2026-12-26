# Study Companion

English · [简体中文](README.md)

Select a passage in Obsidian, ask follow-up questions and turn the discussion into linked notes you can revisit.

**Obsidian desktop 1.11.4+** · [Releases](https://github.com/05ZYT30/study-companion/releases) · [Build and contribute](CONTRIBUTING.en.md) · [Apache 2.0](LICENSE)

| While reading | What you can do |
| --- | --- |
| A sentence is unclear | Select text in editing or reading mode and start a conversation |
| You remember related material | Select a folder and let the model decide when to consult other Markdown notes |
| You understand | Review the explanation, links and proposed edits before saving |
| You need more time | Save a pending question and return for a self-test |

## Install

1. Download an installable ZIP such as `study-companion-0.1.0.zip` from [Releases](https://github.com/05ZYT30/study-companion/releases). GitHub's Source code archives require a build. If there is no release yet, [build locally](CONTRIBUTING.en.md).
2. Extract into `.obsidian/plugins/` in a test vault. Check for an extra nested folder.

```text
.obsidian/plugins/study-companion/
├── main.js
├── manifest.json
└── styles.css
```

3. Restart Obsidian, allow community plugins under Settings → Community plugins and enable Study Companion. To update, disable it first, replace the three files above and keep your configuration.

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

### 4. Return to a pending question

Run 继续学习待理解的问题 from the command palette. Select a question and resume the discussion. If the conversation has expired, the latest question record provides context.

Try answering “What is the population variance of equally likely values 1 and 3?” Write your answer before self-assessing. The mean is 2 and the variance is 1. Reviews can be appended to the question page. Self-assessment remains distinct from independent verification.

## Demo 2 · Context-aware retrieval

1. Enable Allow folder-scoped retrieval. Enter `10 Basics` under Allowed knowledge folders. Use one vault-relative path per line. Leaving the list blank defaults to the source note's folder.
2. Create `10 Basics/Export guide.md` containing “Our test project exports embeddings as JSONL. Each line holds a vector and its passage ID.”
3. Start a conversation from a different note. Select `10 Basics` in the composer instead of the current-document-only option. Send these messages separately.

> What format does our project use for embedding exports?
>
> Can you look again and show me the original wording?

Check the cited passage for JSONL in Export guide. Retrieval searches other Markdown notes in one authorized folder, excluding the source file. The selected passage is already available for discussion. There is no vault-wide vector index.

The model can call the retrieval tool when needed. For follow-ups, the plugin also uses the previous question, a reply excerpt and the selection to resolve the topic and decide whether to fetch evidence in advance. If the context is sufficient it can answer directly. Try adding a filename or keyword if it misses a passage. Conversation search only covers chat history.

**Privacy** — Once you authorize a folder, relevant passages may be sent to the provider even without an explicit search request. Select the current-document-only option or disable folder retrieval before asking if other notes should stay out of scope.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| 401 or insufficient credit | Active configuration, key ownership and API balance |
| 404 or unknown model | Base URL, protocol and current provider model ID |
| Chat works but editing is unavailable | Select uniquely identifiable plain text. Complex Markdown and formulas may be discussion-only |
| No save destinations | Root rules file, exact heading, backticks and existing folder names |
| Version conflict or write lock | Check for concurrent changes and regenerate the preview. Avoid forcing locks open |

## Data and license

- Questions, follow-ups and drafting may send the selection, surrounding context, conversation or retrieved excerpts to the configured model. Web search can also send queries to a search service. Redact sensitive material first.
- Local conversations have capacity and retention limits. Inspect previews before saving. Targeted backups of modified files are stored under `.note-backups/` in the vault. Keep independent backups of important material.
- Adapted from [AI Reading Companion](https://github.com/antsally9-dev/ai-reading-companion). See [source provenance](UPSTREAM.md) and [license](LICENSE).
