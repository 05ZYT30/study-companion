import assert from 'node:assert/strict';
import test from 'node:test';
import { createJiti } from 'jiti';
const { branchEvidence, parseGaps, renderDraft, studyIntent } =
	await createJiti(import.meta.url).import(
		'../src/study/extraction/draft.ts',
	);

const turns = [
	{ id: 1, role: 'user', content: '方差是什么' },
	{ id: 2, role: 'assistant', content: '定义', parentQuestionMessageId: 1 },
	{ id: 3, role: 'user', content: '例子', parentAssistantMessageId: 2 },
	{ id: 4, role: 'user', content: '无关分支', parentAssistantMessageId: 2 },
];
const gap = {
	question: '什么是方差',
	evidence: [1, 3],
	concept: 'Variance',
	reason: '含义',
	solution: '偏差平方的均值',
	remaining: '练习',
	prerequisites: '期望',
	definition: '定义',
	principle: '推导',
	example: '例题',
	quiz: '测试',
};
test('only explicit endings are local actions', () => {
	assert.equal(studyIntent('我现在还不理解，你先帮我记成笔记。'), 'pending');
	assert.equal(studyIntent('我懂了！'), 'understood');
	for (const text of [
		'我懂了吗？',
		'我懂了，但是为什么？',
		'讲个例子',
		'还不懂',
	])
		assert.equal(studyIntent(text), null);
});
test('branch isolation and user-only evidence', () => {
	const selected = branchEvidence(turns, 3);
	assert.deepEqual(
		selected.map((m) => m.id),
		[1, 2, 3],
	);
	assert.throws(() => branchEvidence(turns, 5));
	for (const evidence of [[4], [2], [], ['1']]) {
		assert.throws(() =>
			parseGaps(
				JSON.stringify({ gaps: [{ ...gap, evidence }] }),
				selected,
			),
		);
	}
});
test('two Markdown drafts, no inherited mastery for multiple gaps', () => {
	const [valid] = parseGaps(JSON.stringify({ gaps: [gap] }), turns);
	const draft = renderDraft(valid, null, '来源');
	assert.match(draft.question, /待逐项确认/);
	assert.ok(draft.question.includes('[[Variance]]'));
	assert.match(draft.knowledge, /迁移自测/);
	assert.match(renderDraft(valid, 'pending', '来源').question, /暂未理解/);
	assert.throws(() => parseGaps('{"gaps":[{}]}', turns));
	assert.throws(() => parseGaps('not JSON', turns));
});

test('offline generation and cancellation leave the selected branch intact for retry', async () => {
	const { ModelTransport } = await createJiti(import.meta.url).import(
		'../src/model-transport.ts',
	);
	const messages = branchEvidence(turns, 3);
	const original = structuredClone(messages);
	const args = {
		protocol: 'chat_completions',
		model: 'fixture',
		baseUrl: 'https://example.invalid',
		headers: {},
		messages,
	};
	const offline = new ModelTransport({
		httpClient: {
			request: async () => {
				throw new Error('offline');
			},
		},
	});
	await assert.rejects(offline.send(args), /offline/);
	const waiting = new ModelTransport({
		httpClient: { request: () => new Promise(() => {}) },
	});
	const controller = new AbortController();
	const pending = waiting.send({ ...args, signal: controller.signal });
	controller.abort();
	await assert.rejects(pending, /cancelled/);
	assert.deepEqual(messages, original);
});
test('separate gaps retain their evidence under mixed understanding', () => {
	const records = parseGaps(
		JSON.stringify({
			gaps: [
				{ ...gap, evidence: [1] },
				{ ...gap, question: '怎样计算', evidence: [3] },
			],
		}),
		turns,
	);
	const notes = records.map(
		(g, i) =>
			renderDraft(g, i ? 'pending' : 'understood', '原文.md').question,
	);
	assert.match(notes[0], /status: understood/);
	assert.match(notes[0], /提问 1/);
	assert.match(notes[1], /status: pending/);
	assert.match(notes[1], /提问 3/);
});

const { formatMath } = await createJiti(import.meta.url).import('../src/study/math.ts');
test('Obsidian formulas preserve code, vote order and existing aligned math', () => {
	const original = '~~~latex\n% 距离\nd_1=2.6\\qquad\nd_2=0.6\\qquad\nd_3=0.4\n\n% 排序\nd_3 < d_2 < d_1\n~~~';
	const result = formatMath(original);
	assert.equal(result.split('&=').length, 4);
	assert.ok(result.includes('排序\n\n$$\nd_3 < d_2 < d_1\n$$'));
	assert.equal(formatMath(result), result);
	assert.equal(formatMath('\\(\\alpha_i\\)'), '$\\alpha_i$');
	const code = '~~~python\nprint("$$x$$")\n~~~';
	assert.equal(formatMath(code), code);
});
