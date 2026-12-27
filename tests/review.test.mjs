import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url, {
	alias: { obsidian: fileURLToPath(new URL('./desktop-platform.mjs', import.meta.url)) },
});
await (await jiti.import('../src/study/desktop-runtime.ts')).desktop();
const {
	evidenceId,
	annotateQuestion,
	reviewContext,
	updateQuestion,
	addSelfTest,
} = await jiti.import('../src/study/review.ts');
const { renderDraft } = await jiti.import('../src/study/extraction/draft.ts');
const { planChanges } = await jiti.import('../src/study/writing/changes.ts');
const gap = {
	question: '为什么',
	concept: 'Variance',
	evidence: [1],
	reason: '卡点',
	solution: '步骤',
	remaining: '上次进度',
};
function make(n, status = 'pending') {
	const id = evidenceId({ id: 1, createdAt: 100 }, n);
	return annotateQuestion(
		renderDraft(
			{ ...gap, remaining: '进度' + n },
			status,
			'原文.md',
			'[[10 基础/Variance|Variance]]',
		).question,
		id,
	);
}
test('a repeated turn is idempotent, including after a later review', () => {
	const first = make(1);
	const later = make(2, 'understood');
	const result = updateQuestion(first, later);
	assert.equal(updateQuestion(result, later), result);
	assert.equal(updateQuestion(result, first), result);
	assert.equal(reviewContext(result).next, '进度2');
	assert.equal(reviewContext(result).source, '原文.md');
	assert.equal(reviewContext(result).concept, '10 基础/Variance');
	assert.equal(reviewContext(result).status, 'understood');
	assert.ok(result.includes('进度1'));
});
test('preserve hand edits, unrelated YAML fields and line endings', () => {
	const original = (
		make(1).replace('status:', 'owner: reader\nstatus:') + '\n自己补充'
	).replaceAll('\n', '\r\n');
	const next = updateQuestion(original, make(3));
	assert.ok(next.includes('owner: reader\r\nstatus: pending'));
	assert.ok(next.includes('自己补充'));
	assert.equal(next.replaceAll('\r\n', '').includes('\n'), false);
	assert.throws(() => updateQuestion('# ordinary note', make(3)), /问题笔记/);
});
test('self-assessment requires a written answer and never sets independent verification', () => {
	assert.throws(() => addSelfTest(make(1), '', '通过'));
	assert.throws(() => addSelfTest(make(1), '答案', ''));
	const answer = addSelfTest(make(2, 'understood'), '方差为 1', '通过');
	const saved = updateQuestion(make(1), answer);
	assert.match(saved, /self_test: 通过/);
	assert.match(saved, /verification: self-reported/);
	assert.match(saved, /未经独立核验/);
	assert.equal(reviewContext(saved).next, '进度2');
});
test('an existing question can be updated independently of a read-only knowledge dependency', async () => {
	const files = new Map([
		['问.md', make(1)],
		['知识.md', '原内容'],
	]);
	const choices = [
		{
			question: { kind: 'reuse', path: '问.md' },
			concept: { kind: 'reuse', path: '知识.md' },
			questionText: make(2),
			conceptText: '新知识',
		},
	];
	const [concept, question] = await planChanges(choices, '问.md', async (p) =>
		files.get(p),
	);
	assert.equal(concept.before, concept.after);
	assert.equal(reviewContext(question.after).next, '进度2');
});
