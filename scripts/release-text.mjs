import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { build, transform } from 'esbuild';

// Deduplicate static UI text, model instructions and translations. Never pack
// executable code. The runtime only decodes a JSON array of strings and maps.
export async function bundleText(code) {
	const tree = ts.createSourceFile(
		'main.js',
		code,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.JS,
	);
	// Alias repeated property reads without changing public or persisted keys.
	const accesses = new Map();
	function count(node) {
		if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.name)) {
			const key = node.name.text;
			if (key.length >= 6) accesses.set(key, (accesses.get(key) || 0) + 1);
		}
		ts.forEachChild(node, count);
	}
	count(tree);
	const aliases = new Map();
	for (const [key, uses] of accesses) {
		if ((key.length - 3) * uses > key.length + 7) aliases.set(key, '__studyKey' + aliases.size);
	}
	const pool = [];
	const refs = new Map();
	const patches = [];
	const symbol = '__studyTextPool';
	if (code.includes(symbol)) throw new Error('Text pool name collision');
	function add(node, value, asKey = false) {
		let index = refs.get(value);
		if (index === undefined) {
			index = pool.length;
			pool.push(value);
			refs.set(value, index);
		}
		const ref = symbol + '[' + index + ']';
		patches.push([
			node.getStart(tree),
			node.end,
			asKey ? '[' + ref + ']' : ' ' + ref,
		]);
	}
	function visit(node) {
		if (ts.isPropertyAccessExpression(node) && aliases.has(node.name.text)) {
			visit(node.expression);
			const key = aliases.get(node.name.text);
			patches.push([node.expression.end, node.end, (node.questionDotToken ? '?.' : '') + '[' + key + ']']);
			return;
		}
		if (
			ts.isObjectLiteralExpression(node) &&
			node.properties.length > 100 &&
			node.properties.every(
				(prop) =>
					ts.isPropertyAssignment(prop) &&
					(ts.isStringLiteral(prop.name) ||
						ts.isIdentifier(prop.name)) &&
					ts.isStringLiteral(prop.initializer),
			)
		) {
			add(
				node,
				Object.fromEntries(
					node.properties.map((p) => [
						p.name.text,
						p.initializer.text,
					]),
				),
			);
			return;
		}
		if (ts.isStringLiteral(node) && node.text.length >= 6) {
			const parent = node.parent;
			if (
				ts.isExpressionStatement(parent) ||
				(ts.isCallExpression(parent) &&
					parent.expression.getText(tree) === 'require') ||
				node.text === '__proto__'
			)
				return;
			add(node, node.text, parent.name === node);
		}
		ts.forEachChild(node, visit);
	}
	visit(tree);
	const json = JSON.stringify(pool);
	const encoded = deflateRawSync(json, { level: 9 }).toString('base64');
	if (
		inflateRawSync(Buffer.from(encoded, 'base64')).toString() !== json
	)
		throw new Error('Release text failed round-trip check');
	// Bundle only the browser decoder. Mobile Obsidian has no Node built-ins.
	const decoder = await build({
		stdin: { contents: 'export { inflateSync } from "fflate/browser"', resolveDir: process.cwd() },
		bundle: true, write: false, format: 'iife', globalName: '__decoder', minify: true,
	});
	let output = decoder.outputFiles[0].text + 'const ' + symbol +
		'=JSON.parse(new TextDecoder().decode(__decoder.inflateSync(Uint8Array.from(atob("' +
		encoded + '"),c=>c.charCodeAt(0)))));\n';
	for (const [key, alias] of aliases) output += 'var ' + alias + '=' + JSON.stringify(key) + ';';
	let start = 0;
	for (const [from, to, replacement] of patches) {
		output += code.slice(start, from) + replacement;
		start = to;
	}
	output += code.slice(start);
	const result = await transform(output, {
		charset: 'utf8',
		minify: true,
		target: 'es2021',
		format: 'cjs',
	});
	const notice = await readFile(new URL('../node_modules/fflate/LICENSE', import.meta.url), 'utf8');
	return '/*! fflate\n' + notice + '\n*/\n' + result.code;
}
