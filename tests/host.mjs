import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout, clearTimeout } from 'node:timers';
import { setTimeout as delay } from 'node:timers/promises';
import http from 'node:http';
const report = (...data) => process.stdout.write(JSON.stringify(data) + '\n');
const requests = [];
const server = http.createServer(async (req, res) => {
	let raw = '';
	for await (const chunk of req) raw += chunk;
	const body = JSON.parse(raw);
	requests.push(body);
	if (body.messages.some(m=>m.role==='user' && m.content?.includes?.('TALENT-FIXTURE'))) {
		const index=body.messages.filter(m=>m.role==='tool').length;
		const query=['alphaentry','betaload','gammarun','deltaexport'][index];
		const canSearch=body.tools?.some(t=>t.function?.name==='RetrieveKnowledgeEvidence');
		const message = canSearch && query ? {
			role:'assistant',content:'',tool_calls:[{id:'note-'+index,type:'function',
				function:{name:'RetrieveKnowledgeEvidence',arguments:JSON.stringify({query})}}],
		} : {role:'assistant',content:'检索完成'};
		res.writeHead(200, {'Content-Type':'application/json'});
		res.end(JSON.stringify({choices:[{message,finish_reason:message.tool_calls?'tool_calls':'stop'}]}));
		return;
	}
	const prompt = body.messages?.[0]?.content || '';
	const content = JSON.stringify(body.messages).includes('KNN 排版测试') ? "参考点 $0,2,3$，查询点 $q=2.6$。\n\n```latex\n% 逐点距离\nd_1=|2.6-0|=2.6\\qquad\nd_2=|2.6-2|=0.6\\qquad\nd_3=|2.6-3|=0.4\n```\n\n排序\n\n$$d_3<d_2<d_1$$\n\n$k=1$：blue。\n\n$k=3$：red 两票，blue 一票，结果 red。" : prompt.includes('学习笔记编辑')
		? JSON.stringify({
				gaps: [
					{
						question: '方差的定义是什么',
						concept: 'Variance',
						evidence: [
							JSON.parse(body.messages.at(-1).content).turns[0]
								.id,
						],
						reason: '不理解定义',
						solution: '计算偏差平方的均值',
						remaining: '再试一题',
						prerequisites: '均值',
						definition: '偏差平方的期望',
						principle: '平方保证非负',
						example: '0 和 2 的总体方差为 1',
						quiz: '求 1 和 3 的总体方差',
						clarification: '偏差平方的期望',
					},
				],
			})
		: '### 方差\n\n**平方** $x$\n\n- 例子 [[Reading]]\n\n$$\nx^2\n$$\n\n`code`';
	res.writeHead(200, { 'Content-Type': 'application/json' });
	res.end(
		JSON.stringify({
			choices: [
				{
					message: { role: 'assistant', content },
					finish_reason: 'stop',
				},
			],
		}),
	);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const root = fs.mkdtempSync(path.join(tmpdir(), 'study-companion-host-'));
const vault = path.join(root, 'synthetic'),
	profile = path.join(root, 'profile'),
	conf = path.join(vault, '.obsidian'),
	plugin = path.join(conf, 'plugins', 'study-companion');
fs.mkdirSync(plugin, { recursive: true });
fs.mkdirSync(profile);
fs.mkdirSync(path.join(vault, '10 基础'));
const json = (dir, name, o) =>
	fs.writeFileSync(path.join(dir, name), JSON.stringify(o));
json(profile, 'obsidian.json', {
	vaults: { ab12345678901234: { path: vault, ts: Date.now(), open: true } },
	cli: false,
});
json(conf, 'community-plugins.json', ['study-companion']);
json(conf, 'app.json', { livePreview: true, defaultViewMode: 'preview' });
for (const f of ['main.js', 'styles.css', 'manifest.json'])
	fs.copyFileSync(path.join(process.env.STUDY_TEST_PLUGIN_DIR || '.', f), path.join(plugin, f));
const mobile = ['phone', 'tablet'].includes(process.env.STUDY_FORM);
const tablet = process.env.STUDY_FORM === 'tablet';
if (mobile) {
	// Substitute only platform flags in the isolated host. Reject all Node imports.
	const entry = path.join(plugin, 'main.js');
	fs.writeFileSync(entry, '((require, Buffer, process)=>{\n' + fs.readFileSync(entry, 'utf8') +
		'\n})(name=>{if(name!=="obsidian") throw Error("Unexpected mobile import: "+name);' +
		'const api=require(name);return {...api,Platform:{...api.Platform,isMobile:true,isMobileApp:true,isDesktop:false,isDesktopApp:false,isPhone:' +
		!tablet + ',isTablet:' + tablet + '}}});');
}
json(plugin, 'data.json', {
	aiConversationOpenMode: 'sidebar',
	langfuseEnabled: true,
	langfuseHost: 'http://127.0.0.1:' + server.address().port,
	langfusePublicKey: 'fixture',
	langfuseSecretKey: 'fixture',
	aiProvider: 'custom',
	aiModel: 'fixture',
	aiBaseUrl: 'http://127.0.0.1:' + server.address().port + '/v1',
	aiWebSearchEnabled: false,
});
fs.writeFileSync(
	path.join(vault, 'Reading.md'),
	'# 示例\n\n这里需要理解方差。\n',
);
fs.writeFileSync(
	path.join(vault, '我的笔记要求.md'),
	'## 10. 文件夹放置\n\n- `10 基础`：数学',
);
report(root);
const child = spawn(
	process.env.OBSIDIAN_EXE || 'Obsidian.exe',
	[
		'--user-data-dir=' + profile,
		'--remote-debugging-pipe',
		'--disable-background-networking',
		'--disable-renderer-backgrounding',
		'--disable-backgrounding-occluded-windows',
		'--disable-background-timer-throttling',
		'--disable-gpu',
	],
	{
		windowsHide: true,
		env: { ...process.env, APPDATA: root, LOCALAPPDATA: root },
		stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'],
	},
);
let id = 0,
	buf = '',
	pending = new Map();
child.stderr.on('data', () => {});
child.stdio[4].setEncoding('utf8').on('data', (d) => {
	buf += d;
	let i;
	while ((i = buf.indexOf('\0')) !== -1) {
		const m = JSON.parse(buf.slice(0, i));
		buf = buf.slice(i + 1);
		if (m.id && pending.has(m.id)) {
			pending.get(m.id)(m);
			pending.delete(m.id);
		}
	}
});
const send = (method, params = {}, sessionId) =>
	new Promise((resolve, reject) => {
		const n = ++id;
		const timer = setTimeout(
			() => reject(Error('timeout ' + method)),
			6500,
		);
		pending.set(n, (m) => {
			clearTimeout(timer);
			if (m.error) reject(Error(m.error.message));
			else resolve(m.result);
		});
		child.stdio[3].write(
			JSON.stringify({ id: n, method, params, sessionId }) + '\0',
		);
	});
try {
	await delay(4000);
	const { targetInfos } = await send('Target.getTargets');
	const target = targetInfos.find(
		(t) => t.type === 'page' && t.url.startsWith('app://obsidian.md/'),
	);
	if (!target)
		throw Error('No Obsidian window ' + targetInfos.map((t) => t.type));
	const { sessionId } = await send('Target.attachToTarget', {
		targetId: target.targetId,
		flatten: true,
	});
	const evaluate = async (expression) => {
		const { result, exceptionDetails } = await send(
			'Runtime.evaluate',
			{ expression, returnByValue: true, awaitPromise: true },
			sessionId,
		);
		if (exceptionDetails)
			throw Error(
				exceptionDetails.exception?.description ||
					exceptionDetails.text,
			);
		return result.value;
	};
	for(let i=0;i<60 && !await evaluate('window.app?.workspace?.layoutReady');i++) await delay(200);
	const isolated =
		(await evaluate('window.app?.vault?.adapter?.getBasePath()')) === vault;
	report('isolated', isolated);
	if (!isolated) throw Error('isolated vault unavailable');
	await evaluate(`[...document.querySelectorAll(".modal button")].find(b=>b.textContent==="Trust author and enable plugins")?.click()`);
	await delay(480);
	await evaluate('app.workspace.leftSplit.collapse()');
	report(
		await evaluate(
			"({plugin:!!app.plugins.plugins['study-companion'],ready:app.workspace.layoutReady})",
		),
	);
	report(
		await evaluate(
			`(async()=>{const id="study-companion";const found=!!app.plugins.manifests[id];await app.plugins.setEnable(true);let errors=[];const log=console.error;console.error=(...args)=>{errors.push(args.map(String).join(" ").slice(0,350));log(...args)};try{if(!app.plugins.plugins[id])await app.plugins.enablePlugin(id);return {found,loaded:!!app.plugins.plugins[id],errors};}finally{console.error=log}})()`,
		),
	);
	report(
		await evaluate(
			`(async()=>{let leaf=app.workspace.getLeaf(false);await leaf.openFile(app.vault.getFileByPath("Reading.md"));await leaf.setViewState({type:"markdown",state:{file:"Reading.md",mode:"preview"}});const settings=app.plugins.plugins["study-companion"].settings;return [leaf.view.getMode(),settings.aiBaseUrl, settings.aiConversationOpenMode]})()`,
		),
	);
	await delay(650);
	const migrated = JSON.parse(fs.readFileSync(path.join(plugin, 'data.json'), 'utf8'));
	assert.ok(!Object.keys(migrated).some(key => key.startsWith('langfuse')));
	assert.equal(migrated.aiModel, 'fixture');
	if (mobile) {
		const width = tablet ? 1024 : 390, height = tablet ? 768 : 844;
		const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width:w, height:h, deviceScaleFactor:1, mobile:false }, sessionId);
		await size(width, height);
		const ui = fn => evaluate('(' + fn.toString() + ')()');
		const shot = async label => {
			const result = await send('Page.captureScreenshot', {format:'png'}, sessionId);
			fs.writeFileSync('dist/' + process.env.STUDY_FORM + '-' + label + '.png', Buffer.from(result.data,'base64'));
		};
		await delay(350);
		const picked = await evaluate(`(async()=>{const p=[...document.querySelectorAll(".markdown-preview-view p")].find(x=>x.textContent.includes("这里需要"));if(!p)return "no p";const r=document.createRange(),text=p.firstChild;r.setStart(text,6);r.setEnd(text,8);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);await new Promise(resolve=>setTimeout(resolve,360));const btn=document.querySelector(".study-reading-action");btn?.click();return [sel.toString(),!!btn]})()`);
		report('selected',picked);
		assert.deepEqual(picked,['方差',true]);
		await delay(500);
		const rect = () => ui(()=>document.querySelector('.sc-panel')?.getBoundingClientRect().toJSON());
		report('panel',await rect(),await ui(()=>[document.querySelector('.notice')?.innerText,document.querySelector('.sc-panel')?.innerText.slice(0,160)]));
		assert.ok(await rect());
		assert.equal(await ui(()=>window.app.plugins.plugins['study-companion'].mobileChat.context.excerpt),'方差');
		const drag = async (sel,dx,dy) => {
			const {x,y}=await evaluate('document.querySelector("'+sel+'").getBoundingClientRect().toJSON()');
			report('hit',await evaluate('document.elementFromPoint('+(x+12)+','+(y+14)+')?.className'));
			await send('Emulation.setTouchEmulationEnabled',{enabled:true},sessionId);
			for(const [type,a,b] of [['touchStart',0,0],['touchMove',dx,dy],['touchEnd',dx,dy]]) {
				await send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+12+a,y:y+14+b}]},sessionId);
				await delay(80);
			}
			report('after',await rect());
		};
		await shot("start");const start=await rect();
		if(tablet){
			await drag('.sc-grip',-120,20);
			assert.ok((await rect()).x<start.x-100);
			await drag('.sc-corner',64,32);
			assert.ok((await rect()).width>start.width+50);
		}else{
			await drag('.sc-grip',0,-85);
			assert.equal((await rect()).height,height);
			await drag('.sc-grip',0,75);
			assert.equal((await rect()).height,start.height);
		}
		await ui(async()=>{const v=window.app.plugins.plugins['study-companion'].mobileChat;v.questionEl.value='什么是方差？';await v.submitQuestion()});
		await delay(400);
		await shot('answer');
		await ui(()=>{const input=document.querySelector('.sc-panel textarea.ai-agent-composer-input');input.value='保留我的输入';input.dispatchEvent(new Event('input'));getSelection().removeAllRanges()});
		if(tablet) {
			await ui(()=>document.querySelector('.markdown-preview-view p').dispatchEvent(new Event('scroll',{bubbles:true})));
			assert.ok(await ui(()=>!document.querySelector('.sc-panel').hidden));
			await ui(()=>document.querySelector('.markdown-preview-view p').click());
		}
		else await drag('.sc-grip',0,88);
		assert.ok(await ui(()=>document.querySelector('.sc-panel').hidden));
		await ui(()=>document.querySelector('.study-ribbon').click());
		await delay(250);
		assert.equal(await ui(()=>document.querySelector('.sc-panel:not([hidden]) .ai-agent-composer-input')?.value),'保留我的输入');
		await size(375,510);
		await delay(200);
		assert.ok((await rect()).right<=376 && (await rect()).bottom<=511);
		await shot('compact');
		await size(width,height);
		await delay(150);
		await ui(()=>[...document.querySelectorAll('.study-progress button')].find(b=>b.textContent==='暂未理解').click());
		await delay(250);
		await shot('draft');
		assert.ok(await ui(()=>document.querySelector('.sc-preview strong') && !!document.querySelector('.sc-preview .math-block')));
		await ui(()=>{document.querySelector('.sc-edit').click();document.querySelector('.sc-note').value+='\n手动补充';document.querySelector('.sc-edit').click()});
		await delay(160);
		assert.ok(await ui(()=>document.querySelector('.sc-preview').innerText.includes('手动补充')));
		const draft=await ui(()=>document.querySelector('.sc-note')?.value);
		report('draft',draft);
		assert.ok(draft?.includes('[[Reading]]') && draft.includes('什么是方差？') && draft.includes('**平方**'));
		assert.ok(await ui(async()=>{
			const vault=window.app.vault, create=vault.create;
			try {
				vault.create=async()=>{throw Error('fixture write failure')};
				document.querySelector('.sc-save').click();
				for(let i=0;i<40 && document.querySelector('.sc-save')?.disabled;i++) await new Promise(resolve=>setTimeout(resolve,50));
				return document.querySelector('.sc-save')?.textContent==='重试保存' && document.querySelector('.sc-note').value.includes('手动补充');
			} finally {vault.create=create}
		}));
		await ui(()=>{let b=document.querySelector('.sc-save');b.click();b.click()});
		await delay(500);
		const dir=path.join(vault,'Study drafts'),files=fs.readdirSync(dir);
		assert.equal(files.length,1);
		assert.equal(fs.readFileSync(path.join(dir,files[0]),'utf8').trim(),draft.trim());
		assert.equal(fs.readFileSync(path.join(vault,'Reading.md'),'utf8'),'# 示例\n\n这里需要理解方差。\n');
		await ui(()=>{
			const input=document.querySelector('.sc-panel .ai-agent-excerpt-editor');
			input.value='选定摘录';input.dispatchEvent(new Event('input'));
			document.querySelector('.sc-panel .ai-agent-excerpt-save').click();
		});
		await delay(220);
		const excerpt=await ui(()=>document.querySelector('.sc-note')?.value);
		assert.ok(excerpt?.includes('选定摘录') && !excerpt.includes('**平方**'));
		await ui(()=>document.querySelector('.sc-save').click());
		await delay(420);
		assert.equal(fs.readdirSync(dir).length,2);
		await evaluate('app.plugins.disablePlugin("study-companion")');
		assert.ok(await ui(()=>!document.querySelector('.sc-panel')));
		report('mobile simulation passed',process.env.STUDY_FORM);
	} else {

	await evaluate('document.querySelector(".study-ribbon").click()');
	await delay(450);
	await evaluate('document.querySelector(".study-ribbon").click()');
	await delay(250);
	assert.deepEqual(await evaluate('app.workspace.getLeavesOfType("study-companion-chat").map(l=>l.view.context.excerpt)'), ['']);
	report('ribbon verified');
	await evaluate('app.workspace.setActiveLeaf(app.workspace.getLeavesOfType(\'markdown\')[0],{focus:true})');
	await delay(250);
	report(
		await evaluate(
			`(()=>{const p=[...document.querySelectorAll(".markdown-preview-view p")].find(x=>x.textContent.includes("这里需要"));if(!p)return "no p";const r=document.createRange(),text=p.firstChild;r.setStart(text,6);r.setEnd(text,8);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);p.dispatchEvent(new MouseEvent("mouseup",{bubbles:true,clientX:300,clientY:300}));const btn=document.querySelector(".study-reading-action");btn?.click();return [sel.toString(),!!btn]})()`,
		),
	);
	await delay(600);
	report(
		await evaluate(
			`(()=>{const v=window.app.workspace.getLeavesOfType("study-companion-chat")[0]?.view; return [v?.context?.excerpt,v?.context?.studyAnchor?.start,document.querySelector(".study-outcomes")?.innerText]})()`,
		),
	);
	const ui = async (fn) => evaluate('(' + fn.toString() + ')()');
	report(
		await ui(async () => {
			const v = window.app.workspace.getLeavesOfType(
				'study-companion-chat',
			)[0].view;
			v.questionEl.value = '什么是方差？';
			await v.submitQuestion();
			return [
				v.messages.map((m) => m.content),
				document.querySelector('.notice')?.textContent,
			];
		}),
	);
	await ui(() =>
		[...document.querySelectorAll('.study-outcomes button')]
			.find((b) => b.textContent === '暂未理解')
			.click(),
	);
	await delay(300);
	assert.ok(await ui(() => ['h3','strong','li','a.internal-link','code','.math-inline','.math-block'].every(sel=>document.querySelector('.study-thread '+sel))));
	assert.ok(await ui(()=>document.querySelector('.study-intro pre').textContent.includes('**平方**')));
	assert.ok(await ui(() => {
		const area = document.querySelector('.study-dialog .modal-content');
		const wasDark = document.body.classList.contains('theme-dark');
		const visible = () => area.scrollWidth <= area.clientWidth+1 && !!area.querySelector('.math-block mjx-container');
		const first = visible();
		document.body.classList.toggle('theme-dark', !wasDark);
		document.body.classList.toggle('theme-light', wasDark);
		const second = visible();
		document.body.classList.toggle('theme-light', !wasDark);
		document.body.classList.toggle('theme-dark', wasDark);
		return first && second;
	}));
	report('rendered markdown and original data verified');
	assert.equal(await ui(() => document.querySelector('.study-intro mark')?.textContent), '方差');
	assert.equal(await ui(() => document.querySelectorAll('.study-thread > div').length), 2);
	report(
		await ui(() => {
			const btn = [...document.querySelectorAll('.modal button')].find(
				(b) => b.textContent === '发送并生成两类草稿',
			);
			btn?.click();
			return !!btn;
		}),
	);
	await delay(650);
	assert.equal(await ui(() => document.querySelectorAll(".study-gap details:not(.study-correct)").length), 2);
	report(
		await ui(() =>
			[...document.querySelectorAll('.modal select')].map((e) =>
				[...e.options].map((o) => o.textContent),
			),
		),
	);
	await ui(() => {
		const selects = [...document.querySelectorAll('.modal select')];
		for (const [i, s] of selects.entries()) {
			s.selectedIndex = [2, 1, 1, 0, 2][i];
			s.dispatchEvent(new Event('change', { bubbles: true }));
		}
	});
	const click = async (text) =>
		evaluate(
			'Array.from(document.querySelectorAll(".modal button")).find(b=>b.textContent===' +
				JSON.stringify(text) +
				').click()',
		);
    const changeFormula = value => evaluate(`(() => {
      const edit = document.querySelector('.study-correct textarea[aria-label="例题"]');
      edit.closest('details').open = true;
      edit.value = ${JSON.stringify(value)};
      edit.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    const save = async () => { await click('确认保存…'); await click('仅保存'); };
    await changeFormula('KNN 的 $k 未配对');
    await click('预览文件变更');
    await delay(350);
    await save();
    await delay(250);
    const statusText = () => evaluate('document.querySelector(".study-status").textContent');
    const failure = await statusText();
    report('formula error',failure);
    assert.match(failure,/Variance.md.*第 \d+ 行.*未配对/);
    assert.equal(fs.existsSync(path.join(vault,'10 基础/Variance.md')), false);
    assert.equal(fs.readFileSync(path.join(vault,'Reading.md'),'utf8'),'# 示例\n\n这里需要理解方差。\n');
    await changeFormula('KNN 的 $k$ 与 $k$。\n\n$$\n\\begin{aligned}\nd_1 &= 2.6\\\\\nd_2 &= 0.6\n\\end{aligned}\n$$');
    await click('预览文件变更');
    await delay(600);
    const previewState = await ui(async () => {
      const modal = document.querySelector('.study-dialog');
      const area = modal.querySelector('.modal-content');
      const bar = modal.querySelector('.modal-close-button');
      const head = modal.querySelector('.modal-title');
      const pos = () => [bar.getBoundingClientRect().top,head.getBoundingClientRect().top];
      area.scrollTop = 0;
      const start = pos();
      area.scrollTop = area.scrollHeight;
      const panel = modal.querySelector('.study-after');
      const toggle = panel.querySelector('button');
      toggle.click();
      const raw = panel.querySelector('pre');
      const source = !raw.hidden && raw.textContent.includes('d_1');
      toggle.click();
      return [start,pos(),area.scrollTop>0,source,raw.hidden,!!panel.querySelector('mjx-mtable'),!!modal.querySelector('.study-before'),!!modal.querySelector('.study-after a.internal-link')];
    });
    report('fixed and rendered',previewState);
    assert.deepEqual(previewState[0],previewState[1]);
    assert.ok(previewState.slice(2).every(Boolean));
    await ui(()=>{
      const vault = window.app.vault;
      const orig = vault.process;
      vault.process = async function(...args){
        vault.process = orig;
        await new Promise(r=>window.setTimeout(r,700));
        return orig.apply(this,args);
      };
    });
    await save();
    await delay(250);
    const pending = await ui(()=>{
      const status = document.querySelector('.study-status');
      const rect = status.getBoundingClientRect();
      return [status.getAttribute('aria-busy'),status.textContent,rect.height>0 && rect.bottom<=window.innerHeight,Array.from(document.querySelectorAll('.study-report button')).every(b=>b.disabled)];
    });
    report('slow write',pending);
    assert.equal(pending[0],'true');
    assert.ok(pending[1].includes('正在') && pending[2] && pending[3]);
    for(let i=0;i<80 && !(await statusText()).includes('已保存');i++)await delay(75);
    assert.match(await statusText(),/已保存/);
    report('timings',await evaluate('document.querySelector(".study-status").title'));
	report(
		await ui(() => [
			document
				.querySelector('.study-preview')
				?.closest('.modal')
				?.innerText.slice(-230),
			window.app.vault.getMarkdownFiles().map((f) => f.path),
		]),
	);
	const actual = fs.readFileSync(path.join(vault, 'Reading.md'), 'utf8');
	report(actual);
	const question = fs.readFileSync(
		path.join(vault, '10 基础/方差的定义是什么.md'),
		'utf8',
	);
	assert.match(question, /status: pending/);
	assert.ok(question.includes('[[10 基础/Variance|Variance]]'));
	assert.ok(
		fs
			.readFileSync(path.join(vault, '10 基础/Variance.md'), 'utf8')
			.includes('迁移自测'),
	);
	assert.equal(fs.existsSync(path.join(vault, '.codex-write.lock')), false);
	const backups = fs.readdirSync(path.join(vault, '.note-backups'));
	assert.equal(backups.length, 1);
	assert.equal(
		fs.readFileSync(
			path.join(vault, '.note-backups', backups[0], 'before/Reading.md'),
			'utf8',
		),
		'# 示例\n\n这里需要理解方差。\n',
	);
	assert.equal(
		await evaluate(
			'!!app.metadataCache.getFirstLinkpathDest("10 基础/Variance","Reading.md")',
		),
		true,
	);
	if (!actual.includes('[[10 基础/Variance|方差]]（偏差平方的期望）'))
		throw Error('write not verified');
	// Simulate a plugin restart, then finish the same problem in a new turn.
	await evaluate(`(async()=>{const plugin = app.plugins.plugins["study-companion"];
      for (const el of document.querySelectorAll(".modal .modal-close-button")) el.click();
      await app.plugins.disablePlugin(plugin.manifest.id);
      await app.plugins.enablePlugin("study-companion");
      app.plugins.plugins["study-companion"].openStudyReview();
    })()`);
	await delay(500);
	await click('继续学习');
	await delay(500);
	const resumed = await ui(async () => {
		const v = window.app.workspace.getLeavesOfType(
			'study-companion-chat',
		)[0].view;
		const prompt = v.questionEl.value;
		const history = v.messages.length;
		await v.submitQuestion();
		return [prompt, history, v.messages.length];
	});
	report('resumed', resumed);
	assert.match(resumed[0], /再试一题/);
	assert.ok(resumed[2] > resumed[1]);
	await ui(() =>
		[...document.querySelectorAll('.study-outcomes button')]
			.find((b) => b.textContent === '我理解了')
			.click(),
	);
	await delay(250);
	await click('发送并生成两类草稿');
	await delay(700);
	const defaults = await ui(() =>
		[...document.querySelectorAll('.modal select')].map(
			(s) => s.selectedOptions[0]?.textContent,
		),
	);
	report('review defaults', defaults);
	assert.match(defaults[1], /更新记录/);
	assert.match(defaults[2], /复用/);
	await ui(() => {
		const answer = document.querySelector(
			'.modal textarea[aria-label="自测作答"]',
		);
		answer.value = '均值为 2，方差为 1。';
		const result = document.querySelector(
			'.modal select[aria-label="自测结果"]',
		);
		result.selectedIndex = 1;
		result.dispatchEvent(new Event('change', { bubbles: true }));
	});
	await click('预览文件变更');
	await delay(400);
	await click('确认保存…');
	await click('仅保存');
	await delay(1000);
	const revised = fs.readFileSync(
		path.join(vault, '10 基础/方差的定义是什么.md'),
		'utf8',
	);
	assert.match(revised, /status: understood/);
	assert.match(revised, /self_test: 通过/);
	assert.match(revised, /均值为 2，方差为 1/);
	assert.equal(revised.split('## 复习记录').length, 2);
	assert.equal(fs.readdirSync(path.join(vault, '10 基础')).length, 2);
	assert.equal(
		fs.readFileSync(path.join(vault, 'Reading.md'), 'utf8'),
		actual,
	);
	report('review verified');
	await evaluate(`(async()=> {
      for (const el of document.querySelectorAll(".modal .modal-close-button")) el.click();
      const file=await app.vault.create("Selections.md","# 示例\\n\\n中文选区。\\n\\n方差和方差。\\n\\n**加粗** 与 $x$。\\n\\n[[Reading|已有链接]]。");
      const leaf=app.workspace.getLeaf("tab");
      await leaf.openFile(file);
      await leaf.setViewState({type:"markdown",state:{file:file.path,mode:"source"}});
    })()`);
	await delay(450);
	const editorSelections = await ui(() => {
		const a = window.app;
		const view = a.workspace
			.getLeavesOfType('markdown')
			.find((leaf) => leaf.view.file?.path === 'Selections.md').view;
		const ed = view.editor;
		return [
			[2, 0, 2, 4],
			[4, 3, 4, 5],
			[6, 0, 6, 6],
			[6, 9, 6, 12],
			[8, 0, 8, 16],
			[2, 0, 4, 2],
		].map(([l, c, r, d]) => {
			ed.setSelection({ line: l, ch: c }, { line: r, ch: d });
			const result = a.plugins.plugins[
				'study-companion'
			].getSelectionContext(ed, view);
			return result?.studyAnchor?.quote;
		});
	});
	report('editor selections', editorSelections);
	assert.deepEqual(editorSelections, [
		'中文选区',
		'方差',
		'**加粗**',
		'$x$',
		'[[Reading|已有链接]]',
		'中文选区。\n\n方差',
	]);
	await ui(async () => {
		const leaf = window.app.workspace
			.getLeavesOfType('markdown')
			.find((leaf) => leaf.view.file?.path === 'Selections.md');
		await window.app.workspace.revealLeaf(leaf);
		await leaf.setViewState({
			type: 'markdown',
			state: { file: 'Selections.md', mode: 'preview' },
		});
	});
	// Preview rendering is asynchronous, especially on first MathJax load.
	let rendered = [];
	for (let attempt = 0; attempt < 40; attempt++) {
		await delay(125);
		rendered = await ui(() => {
			const a = window.app;
			const view = a.workspace
				.getLeavesOfType('markdown')
				.find((leaf) => leaf.view.file?.path === 'Selections.md').view;
			const paragraphs = [
				...view.containerEl.querySelectorAll('.markdown-preview-view p'),
			];
			return paragraphs.map((p) => p.textContent);
		});
		if (rendered.some(p => p.includes('方差和方差')) &&
			rendered.some(p => p.includes('已有链接'))) break;
	}
	assert.ok(rendered.some((p) => p.includes('方差和方差')));
	const selected = await ui(async () => {
		const a = window.app;
		const view = a.workspace
			.getLeavesOfType('markdown')
			.find((leaf) => leaf.view.file?.path === 'Selections.md').view;
		const p = [
			...view.containerEl.querySelectorAll('.markdown-preview-view p'),
		];
		const find = (s) => p.find((x) => x.textContent.includes(s));
		const first = find('中文选区'),
			repeat = find('方差和方差'),
			strong = find('加粗').querySelector('strong'),
			link = find('已有链接').querySelector('a');
		const values = [];
        const mathBlock = find("加粗");
        const renderedMath = mathBlock.querySelector(".math, mjx-container");
        if (!renderedMath) throw new Error("Expected inline math");
		for (const [start, end, from, to] of [
			[repeat, repeat, 3, 5],
			[strong, strong, 0, 2],
			[link, link, 0, 4],
			[first, repeat, 0, 2],
            [strong, mathBlock, 0, 0],
		]) {
			const range = document.createRange();
			range.setStart(start.firstChild, from);
			if (end === mathBlock) range.setEndAfter(renderedMath);
            else range.setEnd(end.firstChild, to);
			const selection = getSelection();
			selection.removeAllRanges();
			selection.addRange(range);
			start.dispatchEvent(
				new MouseEvent('mouseup', {
					bubbles: true,
					button: 0,
					clientX: 300,
					clientY: 200,
				}),
			);
			document.querySelector('.study-reading-action')?.click();
			await new Promise((resolve) => window.setTimeout(resolve, 150));
			const chat = a.workspace.getLeavesOfType('study-companion-chat')[0]
				.view;
			values.push([
				chat.context.excerpt,
				chat.context.studyAnchor?.quote ?? null,
			]);
			a.workspace.setActiveLeaf(view.leaf, { focus: true });
		}
		return values;
	});
	report('reading selection matrix', selected);
	assert.deepEqual(selected.slice(0, 3), [
		['方差', '方差'],
		['加粗', null],
		['已有链接', null],
	]);
	assert.ok(
		selected[3][0].includes('中文选区') &&
			selected[3][0].includes('方差') &&
			!selected[3][1],
	);
	assert.ok(selected[4][0].includes('加粗 与 $x$') && !selected[4][1]);
    const start = requests.length;
    await ui(async () => {
      const p = window.app.plugins.plugins['study-companion'];
      const ctx = {excerpt:'$z_i$',sourceFile:'Reading.md',studyAnchor:{before:'KNN 参考点',after:'属于特征空间'}};
      const opts = {knowledgeScopePath:'10 基础'};
      p.settings.knowledgeScopePaths=['10 基础'];
      await p.askAi(ctx,'帮我补充这段文字中缺少的对这个符号的说明',[],false,false,opts);
      await p.askAi(ctx,'请在笔记里检索方差的定义',[],false,false,opts);
    });
    const [edit, lookup] = requests.slice(start);
    assert.match(JSON.stringify(edit.messages), /选区补写/);
    assert.match(JSON.stringify(edit.messages), /KNN 参考点/);
    assert.doesNotMatch(JSON.stringify(edit.tools || []), /RetrieveKnowledgeEvidence/);
    assert.match(JSON.stringify(lookup.tools || []), /RetrieveKnowledgeEvidence/);
    report('focused edit and explicit search verified');
    const studyRun = await ui(async () => {
      const app = window.app;
      const v = app.workspace.getLeavesOfType('study-companion-chat')[0].view;
      const p = app.plugins.plugins['study-companion'];
      const ctx = { sourceFile:'Reading.md',excerpt:'项目笔记' };
      p.settings.complexQuestionMode='off';
      for (const key of ['alphaentry','betaload','gammarun','deltaexport']) {
        await app.vault.create('10 基础/'+key+'.md', '# '+key+'\n\n'+key+' reference '+key+'-verified');
      }
      const opts = {knowledgeScopePath:'10 基础'};
      const progress=[];
      const auto = await p.askAi(ctx,'TALENT-FIXTURE 请查阅项目笔记',[],true,false,
        {...opts,emit:(_,d)=>{if(d?.limit) progress.push(d.used)}});
      p.settings.retrievalMode='deep';
      const deep = await p.askAi(ctx,'TALENT-FIXTURE 请查阅项目笔记',[],true,false,opts);
      p.settings.retrievalMode='quick';
      await v.startSession(ctx);
      v.knowledgeScopePath=opts.knowledgeScopePath;
      v.questionEl.value='TALENT-FIXTURE 请查阅项目笔记';
      await v.submitQuestion();
      const quick=v.messages.at(-1)?.runPlan?.retrieval;
      const button=v.containerEl.querySelector('.study-retrieval button');
      v.questionEl.value='未发送的问题';
      button?.click();
      const kept=v.questionEl.value==='未发送的问题';
      v.questionEl.value='';
      button?.click();
      const followup=v.questionEl.value;
      v.questionEl.value='';
      p.settings.retrievalMode='auto';
      p.settings.complexQuestionMode='auto';
      return {auto:auto.runPlan?.retrieval,deep:deep.runPlan?.retrieval,quick,progress,kept,followup};
    });
    report('note search',studyRun);
    assert.equal(studyRun.auto.used,4);
    assert.equal(studyRun.auto.max,12);
    assert.equal(studyRun.deep.max,20);
    assert.equal(studyRun.quick.used,2);
    assert.equal(studyRun.quick.limit,'calls');
    assert.ok(studyRun.progress.includes(4) && studyRun.kept && /继续检索|Continue searching/.test(studyRun.followup));
    const lookups=requests.filter(r=>r.messages.some(m=>m.role==='user' && m.content?.includes?.('TALENT-FIXTURE')));
    assert.ok(lookups.some(r=>r.messages.filter(m=>m.role==='tool').length===4 &&
      r.messages.some(m=>m.role==='tool' && m.content.includes('deltaexport-verified'))));
    const math = await ui(async () => {
      const a = window.app;
      const v = a.workspace.getLeavesOfType('study-companion-chat')[0].view;
      const content = await v.plugin.askAi({sourceFile:'Reading.md',excerpt:'KNN'},'KNN 排版测试',[],false,false,{});
      const m = {id:693,role:'assistant',content};
      v.appendMessage(m);
      const wait = ms=>new Promise(r=>window.setTimeout(r,ms));
      await wait(600);
      let copied = '';
      const cb = window.navigator.clipboard;
      const old = Object.getOwnPropertyDescriptor(cb,'writeText');
      Object.defineProperty(cb,'writeText',{configurable:true,value:async t=>{copied=t}});
      try {m.el.querySelector('.study-copy').click();} finally {if(old)Object.defineProperty(cb,'writeText',old);else delete cb.writeText;}
      const file = await a.vault.create('Calculation.md','');
      const leaf = a.workspace.getLeaf('tab');
      await leaf.setViewState({type:'markdown',state:{file:file.path,mode:'source'}});
      leaf.view.editor.replaceSelection(copied);
      await leaf.view.save();
      const same = (await a.vault.read(file)).trim()===content.trim();
      await leaf.setViewState({type:'markdown',state:{file:file.path,mode:'preview'}});
      await wait(850);
      const stats = el=>[el.querySelectorAll('.math-block').length,el.querySelectorAll('mjx-merror,.math-error').length,!!el.querySelector('mjx-mtable')];
      return [copied,same,stats(m.bodyEl),stats(leaf.view.containerEl.querySelector('.markdown-preview-view')),m.bodyEl.scrollWidth <= m.bodyEl.clientWidth+1];
    });
    report('KNN Markdown',math);
    assert.deepEqual(math.slice(1),[true,[2,0,true],[2,0,true],true]);
    assert.equal(math[0].split('&=').length,4);
    assert.ok(math[0].includes('blue') && math[0].includes('red') && !math[0].includes('qquad'));
    await ui(async()=> {
      const vault = window.app.vault;
      await vault.createFolder('Other');
      await vault.create('Other/Variance.md', '# Other\\n\\nContent ^part');
    });
    const tryLinks = async () => ui(async () => {
      const a = window.app;
      const v = a.workspace.getLeavesOfType('study-companion-chat')[0].view;
      const src = {path:'10 基础/Variance.md', title:'Variance', heading:'前置知识'};
      const m = {id: 700,role:'assistant',content:'[[Reading#示例|别名]] [[Missing-file]] [[Other/Variance#^part|same name]] [Web](https://example.com)',sources:[src],contextReceipt:{sections:[],localSources:[src]}};
      v.appendMessage(m);
      await new Promise(r=>window.setTimeout(r,400));
      const links = m.el.querySelectorAll('a.internal-link');
      const paths = [];
      const opened = [];
      const original = a.workspace.openLinkText;
      a.workspace.openLinkText = function(target,...args) {opened.push(target);return original.call(this,target,...args)};
      try { for(const idx of [0,2,3,4,1]){
        if(idx===4) links[idx].dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        else links[idx].click();
        await new Promise(r=>window.setTimeout(r,275));
        paths.push(a.workspace.getActiveFile()?.path);
      } } finally { a.workspace.openLinkText = original; }
      return [opened,paths[0],paths[1],paths[2],paths[3],!!a.vault.getFileByPath('Missing-file.md'),!!m.el.querySelector('a.external-link')];
    });
    const expected = [['Reading.md#示例','Other/Variance.md#^part','10 基础/Variance.md#前置知识','10 基础/Variance.md#前置知识'],'Reading.md','Other/Variance.md','10 基础/Variance.md','10 基础/Variance.md',false,true];
    assert.deepEqual(await tryLinks(), expected);
    const moved = await ui(async () => {
      const w = window.app.workspace;
      const leaf = w.getLeavesOfType('study-companion-chat')[0];
      const button = leaf.view.containerEl.querySelector('.study-pop');
      const before = leaf.view.context.excerpt;
      const prev = w.moveLeafToPopout;
      w.moveLeafToPopout = () => {throw Error('unavailable')};
      try { button.click(); } finally { w.moveLeafToPopout = prev; }
      const stayed = leaf.view.containerEl.ownerDocument === document;
      const count = leaf.view.sessions.length;
      button.click();
      await new Promise(r=>window.setTimeout(r,1000));
      document.querySelector('.study-ribbon').click();
      return [stayed,leaf.view.containerEl.ownerDocument !== document, before === leaf.view.context.excerpt, count === leaf.view.sessions.length, w.getLeavesOfType('study-companion-chat').length];
    });
    report('popout',moved);
    assert.equal(JSON.parse(fs.readFileSync(path.join(plugin,'data.json'),'utf8')).aiConversationOpenMode,'window');
    assert.deepEqual(await tryLinks(), expected);
    report('sidebar and popout links verified');
    assert.deepEqual(moved,[true,true,true,true,1]);
    await evaluate(`app.plugins.disablePlugin("study-companion")`);
    assert.equal(fs.readFileSync(path.join(vault,'10 基础/方差的定义是什么.md'),'utf8'),revised);
    assert.equal(fs.readFileSync(path.join(vault,'Reading.md'),'utf8'),actual);
    report('editor and reading verified');
	}
} finally {
	server.close();
	if (child.exitCode === null) child.kill();
}
