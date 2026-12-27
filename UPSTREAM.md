# Source provenance

English · [简体中文](UPSTREAM.zh-CN.md)

This repository is a modified source snapshot of [AI Reading Companion](https://github.com/antsally9-dev/ai-reading-companion/tree/11f96de27736ff3458015a65e589abd9260bb665) by antsally9-dev, version 1.2.1, commit 11f96de27736ff3458015a65e589abd9260bb665, under the [Apache License 2.0](LICENSE). The original license is retained. The snapshot contains no upstream Git history.

Study Companion modifies the plugin identity, settings, user interface, context-aware folder retrieval and tool routing, build and test infrastructure. It adds selection anchors, learning outcomes, reviewed Markdown changes, backups, optional local Git commits and follow-up review. The development build isolates desktop storage, adds touch panels and mobile Markdown drafts, and decodes DEFLATE-compressed static text with [fflate](https://github.com/101arrowz/fflate) (MIT, license included in main.js).

The reading sidebar uses compact answer actions and message-specific learning controls. The review dialog separates conversation excerpts, draft pages and file changes.

Version 0.1.1 removes the upstream Langfuse client, its settings and trace hooks from model and tool calls.

The development build adds ribbon and pop-out controls, context-sensitive editing prompts, clickable citations, math formatting, Markdown copying, rendered previews and timed save feedback.

Study Companion adds per-answer note search presets, context-aware evidence limits, retrieval progress and editable follow-ups.
