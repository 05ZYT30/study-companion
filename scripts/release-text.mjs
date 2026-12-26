import ts from 'typescript';
import { brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import { transform } from 'esbuild';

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
	const encoded = brotliCompressSync(json).toString('base64');
	if (
		brotliDecompressSync(Buffer.from(encoded, 'base64')).toString() !== json
	)
		throw new Error('Release text failed round-trip check');
	let output =
		'const ' +
		symbol +
		'=JSON.parse(require("node:zlib").brotliDecompressSync(Buffer.from("' +
		encoded +
		'","base64")).toString());\n';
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
	return result.code;
}
