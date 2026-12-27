import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundleText } from '../scripts/release-text.mjs';
import { runInNewContext } from 'node:vm';

test('release pool round-trips translations, special characters and quoted API fields', async () => {
	const translations = Object.fromEntries(
		Array.from({ length: 130 }, (_, i) => ['Long text ' + i, '中文 ' + i]),
	);
	const code =
		'const data=' +
		JSON.stringify(translations) +
		';' +
		'function lookup(x){switch(x){case "return-string":return "😀\\n你好";default:return data[x]}}' +
		'module.exports={"stable-field":[lookup("Long text 77"),lookup("return-string"),data]};';
	const output = await bundleText(code);
	const mod = { exports: {} };
	runInNewContext(output, {
		module: mod,
		atob, TextDecoder,
	});
	assert.deepEqual(JSON.parse(JSON.stringify(mod.exports)), {
		'stable-field': ['中文 77', '😀\n你好', translations],
	});
});

test('only allow explicitly internal names, never host or study persistence fields', () => {
	const internal = JSON.parse(
		readFileSync('scripts/internal-names.json', 'utf8'),
	);
	const declarations = readFileSync(
		'node_modules/obsidian/obsidian.d.ts',
		'utf8',
	);
	const reserved = new Set(declarations.match(/\w+/g));
	const contracts = readFileSync('src/conversation-domain.ts', 'utf8');
	const keys = new Set(contracts.match(/\w+/g));
	for (const name of internal) {
		assert.match(name, /^[a-zA-Z][a-zA-Z0-9]+$/);
		assert.ok(!reserved.has(name) && !keys.has(name), name);
	}
});

test('pooled property keys preserve optional chaining, method receivers and public keys', async () => {
	const code = 'const item={longPublicProperty:9,readCurrentValue(){return this.longPublicProperty}};' +
		'module.exports=[item?.readCurrentValue(),null?.readCurrentValue(),item.longPublicProperty++,item.longPublicProperty,item.readCurrentValue(),item.readCurrentValue(),item.readCurrentValue(),item];';
	const mod = {exports:{}};
	runInNewContext(await bundleText(code), {module: mod, atob, TextDecoder});
	assert.deepEqual(JSON.parse(JSON.stringify(mod.exports)), [9,null,9,10,10,10,10,{longPublicProperty:10}]);
});
