import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url, {
	alias: { obsidian: fileURLToPath(new URL('./desktop-platform.mjs', import.meta.url)) },
});
await (await jiti.import('../src/study/desktop-runtime.ts')).desktop();
const { planChanges, verifyVersions } = await jiti.import(
	'../src/study/writing/changes.ts',
);
const { captureAnchor } = await jiti.import('../src/study/anchor.ts');
const source = '20 AI/Attention.md';
const text = '考虑点积的方差。';
const choice = {
	question: { kind: 'create', path: '20 AI/为什么.md' },
	concept: { kind: 'reuse', path: '10 基础/Variance.md' },
	questionText: '问题',
	conceptText: '草稿',
};
function fixture() {
	const files = new Map([
		[source, text],
		[choice.concept.path, '已有定义'],
	]);
	return { files, read: async (path) => files.get(path) ?? null };
}
function link(content) {
	const start = content.indexOf('方差');
	return {
		index: 0,
		anchor: captureAnchor(source, content, start, start + 2),
	};
}
test('planning is read-only and preserves existing knowledge and the original sentence', async () => {
	const { files, read } = fixture();
	const initial = new Map(files);
	const changes = await planChanges([choice], source, read, link(text));
	assert.equal(changes[0].after, '已有定义');
	assert.equal(changes[1].before, null);
	assert.equal(changes[2].after, '考虑点积的[[10 基础/Variance|方差]]。');
	assert.deepEqual(files, initial);
	assert.equal((await planChanges([choice], source, read)).length, 2);
});
test('detect concurrent creation, deletion and edits on every dependency', async () => {
	for (const path of [source, choice.concept.path, choice.question.path]) {
		const { files, read } = fixture();
		const plan = await planChanges([choice], source, read, link(text));
		await verifyVersions(plan, read);
		if (path === choice.concept.path) files.delete(path);
		else files.set(path, 'changed');
		await assert.rejects(verifyVersions(plan, read), /发生变化/);
	}
});
test('reuse shared concepts once but reject duplicate questions and conflicting drafts', async () => {
	const { read } = fixture();
	const another = {
		...choice,
		question: { kind: 'create', path: '20 AI/其他.md' },
	};
	assert.equal(
		(await planChanges([choice, another], source, read)).length,
		3,
	);
	await assert.rejects(planChanges([choice, choice], source, read), /冲突/);
	const concept = { kind: 'create', path: '20 AI/New.md' };
	await assert.rejects(
		planChanges(
			[
				{ ...choice, concept },
				{ ...another, concept, conceptText: '不同' },
			],
			source,
			read,
		),
		/冲突/,
	);
});
test('reject unsafe paths, stale plans, source collisions and protected Markdown', async () => {
	const { files, read } = fixture();
	for (const path of [
		'../x.md',
		'x/../a.md',
		'AGENTS.md',
		'.private/x.md',
		'aux.md',
		source,
		choice.concept.path,
	]) {
		await assert.rejects(
			planChanges(
				[{ ...choice, question: { kind: 'create', path } }],
				source,
				read,
			),
		);
	}
	for (const value of [
		'$方差$',
		'[[方差]]',
		'```js\n方差\n```',
		'---\nkey: 方差\n---',
		'<!--\n方差\n-->',
		'公式\n$$\n方差\n$$',
	]) {
		files.set(source, value);
		await assert.rejects(planChanges([choice], source, read, link(value)));
	}
	files.set(source, text + text);
	await assert.rejects(
		planChanges([choice], source, read, link(text)),
		/歧义/,
	);
});

const { applyBatch } = await jiti.import('../src/study/writing/batch.ts');
function memoryStore(files, read) {
	const events = [];
	return {
		events,
		read,
		acquire: async () => {
			events.push('lock');
			return async () => {
				events.push('release');
			};
		},
		backup: async (changes) => {
			events.push('backup:' + changes.map((item) => item.path).join(','));
		},
		checkpoint: async (stage) => {
			events.push(stage);
		},
		replace: async (path, expected, next) => {
			if ((await read(path)) !== expected)
				throw new Error('concurrent edit');
			if (next === null) files.delete(path);
			else files.set(path, next);
		},
	};
}
test('commit, protect reused pages and reject stale replay without a second backup', async () => {
	const { files, read } = fixture();
	const store = memoryStore(files, read);
	const plan = await planChanges([choice], source, read, link(text));
	await applyBatch(plan, store);
	assert.equal(files.get(source), plan[2].after);
	assert.deepEqual(store.events, [
		'lock',
		'backup:20 AI/为什么.md,20 AI/Attention.md',
		'prepared',
		'written',
		'written',
		'complete',
		'release',
	]);
	await assert.rejects(applyBatch(plan, store), /发生变化/);
	assert.deepEqual(store.events.slice(-2), ['lock', 'release']);
});
test('on failure roll back only unchanged outputs, retaining concurrent edits', async () => {
	for (const edit of [false, true]) {
		const { files, read } = fixture();
		const store = memoryStore(files, read);
		const plan = await planChanges([choice], source, read, link(text));
		const replace = store.replace;
		store.replace = async (path, expected, next) => {
			if (path === source) {
				if (edit) files.set(choice.question.path, 'user edit');
				throw new Error('simulated failure');
			}
			await replace(path, expected, next);
		};
		await assert.rejects(
			applyBatch(plan, store),
			edit ? /未回滚/ : /simulated failure/,
		);
		assert.equal(
			files.get(choice.question.path),
			edit ? 'user edit' : undefined,
		);
		assert.equal(files.get(source), text);
		assert.deepEqual(store.events.slice(-2), [
			edit ? 'conflict' : 'rolled-back',
			'release',
		]);
	}
});
test('lock contention and backup failure do not trigger a write', async () => {
	const { files, read } = fixture();
	const store = memoryStore(files, read);
	const plan = await planChanges([choice], source, read, link(text));
	await assert.rejects(
		applyBatch(plan, {
			...store,
			acquire: async () => {
				throw new Error('busy');
			},
		}),
		/busy/,
	);
	assert.deepEqual(store.events, []);
	store.backup = async () => {
		throw new Error('backup failed');
	};
	await assert.rejects(applyBatch(plan, store), /backup failed/);
	assert.deepEqual(store.events, ['lock', 'release']);
	assert.equal(files.has(choice.question.path), false);
});

test('inline explanation is optional, bounded and cannot introduce executable syntax', async () => {
	const { read } = fixture();
	const plan = await planChanges([choice], source, read, {
		...link(text),
		explanation: '衡量偏离均值的程度',
	});
	assert.equal(
		plan.at(-1).after,
		'考虑点积的[[10 基础/Variance|方差]]（衡量偏离均值的程度）。',
	);
	for (const explanation of ['[[x]]', '<%x%>', 'a\nb', 'x'.repeat(101)]) {
		await assert.rejects(
			planChanges([choice], source, read, { ...link(text), explanation }),
			/纯文本/,
		);
	}
});

test('skip one gap without shifting the requested source link and reject a dangling selection', async () => {
	const { read } = fixture();
	const plan = await planChanges([null, choice], source, read, {
		...link(text),
		index: 1,
	});
	assert.ok(plan.at(-1).after.includes('[[10 基础/Variance|方差]]'));
	await assert.rejects(
		planChanges([null, choice], source, read, link(text)),
		/跳过/,
	);
	await assert.rejects(planChanges([null], source, read), /没有/);
});
test('only explicitly selected concept sections are appended, once', async () => {
	const { files, read } = fixture();
	const item = { ...choice, supplement: '## 完整例题\n\n举例' };
	const [change] = await planChanges([item], source, read);
	assert.equal(change.after, '已有定义\n\n## 完整例题\n\n举例\n');
	files.set(change.path, change.after);
	const [again] = await planChanges([item], source, read);
	assert.equal(again.before, again.after);
	await assert.rejects(
		planChanges([{ ...item, supplement: '全部重写' }], source, read),
		/指定/,
	);
});

test('strict review rejects a remote edit even when the local quote still matches', async () => {
	const { sourceVersion } = await jiti.import('../src/study/anchor.ts');
	const { files, read } = fixture();
	const initial = text + 'a'.repeat(100) + '\n';
	files.set(source, initial);
	const selection = link(initial);
	selection.anchor.revision = await sourceVersion(initial);
	await planChanges([choice], source, read, selection);
	files.set(source, initial + 'new paragraph');
	await assert.rejects(planChanges([choice], source, read, selection), /原文已变化/);
	assert.equal(files.get(source), initial + 'new paragraph');
});
