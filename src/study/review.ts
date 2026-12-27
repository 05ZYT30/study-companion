import { runtime } from './desktop-runtime';

export function evidenceId(
	session: { id: unknown; createdAt: unknown },
	messageId: unknown,
) {
	return runtime.crypto.createHash('sha256')
		.update(JSON.stringify([session.id, session.createdAt, messageId]))
		.digest('hex')
		.slice(0, 24);
}

export function annotateQuestion(draft: string, id: string) {
	if (!/^[0-9a-f]{24}$/.test(id)) throw new Error('无效的复习记录标识。');
	return draft.replace('\n---\n\n#', '\nstudy_turn: ' + id + '\n---\n\n#');
}

function parts(text: string) {
	const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
	if (!match || !/^ {2}- Learning\/Question\r?$/m.test(match[1])) return null;
	const field = (name: string) => {
		const values = [
			...match[1].matchAll(
				new RegExp('^' + name + ': ([^\\r\\n]+)', 'gm'),
			),
		];
		return values.length === 1 ? values[0][1].trim() : '';
	};
	const status = field('status');
	if (!['pending', 'understood'].includes(status) || !field('verification'))
		return null;
	return {
		header: match[1],
		body: match[2],
		status,
		selfTest: field('self_test'),
		turn: field('study_turn'),
	};
}

export function reviewContext(text: string) {
	const entry = parts(text);
	if (!entry) throw new Error('无法确认问题页格式，请检查标签和学习状态。');
	const title = entry.body.match(/^# (.+)$/m)?.[1]?.trim();
	const latest = entry.body.split(/^## 复习记录 · .*$/m).at(-1) || '';
	const source = latest.match(/^来源：(.+) · 提问 /m)?.[1]?.trim();
	const next = latest
		.split(/^#{2,3} 下一步\s*$/m)
		.at(1)
		?.split(/^#{2,3} /m)[0]
		.trim()
		.slice(0, 1200);
	const concept = latest.match(
		/相关知识见 \[\[([^|\]\n]+)(?:\|[^\]\n]*)?\]\]/,
	)?.[1];
	return {
		title,
		source,
		next,
		concept,
		status: entry.status,
		turn: entry.turn,
		excerpt: [title, latest.trim().slice(0, 3000)]
			.filter(Boolean)
			.join('\n\n'),
	};
}

export function updateQuestion(before: string, draft: string) {
	const old = parts(before);
	const incoming = parts(draft);
	if (!old || !incoming || !/^[a-f0-9]{24}$/.test(incoming.turn))
		throw new Error('只可更新带学习状态的问题笔记，请改选其他目标。');
	const marker = ' · ' + incoming.turn;
	if (
		old.turn === incoming.turn &&
		old.status === incoming.status &&
		(!incoming.selfTest || incoming.selfTest === old.selfTest)
	)
		return before;
	if (old.turn !== incoming.turn && old.body.includes(marker)) return before;
	const eol = before.includes('\r\n') ? '\r\n' : '\n';
	let header = old.header
		.replace(/^status: [^\r\n]+/m, 'status: ' + incoming.status)
		.replace(
			/^verification: [^\r\n]+/m,
			'verification: ' +
				(incoming.status === 'pending'
					? 'unverified'
					: 'self-reported'),
		);
	const field = 'study_turn: ' + incoming.turn;
	header = old.turn
		? header.replace(/^study_turn: [^\r\n]+/m, field)
		: header + eol + field;
	if (incoming.selfTest) {
		const test = 'self_test: ' + incoming.selfTest;
		header = old.selfTest
			? header.replace(/^self_test: [^\r\n]+/m, test)
			: header + eol + test;
	}
	const previous =
		old.turn && !old.body.includes(' · ' + old.turn)
			? eol + eol + '上次记录 · ' + old.turn
			: '';
	const entry = incoming.body
		.trim()
		.replace(/^# [^\r\n]+\r?\n/, '')
		.trim()
		.replace(/^## /gm, '### ')
		.replace(/\r?\n/g, eol);
	return (
		'---' +
		eol +
		header +
		eol +
		'---' +
		eol +
		old.body +
		previous +
		eol +
		eol +
		'## 复习记录 · ' +
		new Date().toISOString() +
		marker +
		eol +
		eol +
		entry +
		eol
	);
}

export function addSelfTest(draft: string, answer: string, result: string) {
	if (!result && !answer.trim()) return draft;
	if (!['通过', '未通过', '待核对'].includes(result) || !answer.trim())
		throw new Error('请同时填写自测作答和自评结果。');
	if (answer.length > 2000 || /[<>[\]`]/.test(answer))
		throw new Error('自测作答请使用 2000 字以内的纯文本。');
	const quoted = answer
		.trim()
		.split(/\r?\n/)
		.map((line) => '> ' + line)
		.join('\n');
	return (
		draft.replace('\n---\n\n#', '\nself_test: ' + result + '\n---\n\n#') +
		'\n\n## 自测记录\n\n' +
		quoted +
		'\n\n自评：' +
		result +
		'（未经独立核验）'
	);
}
