const {chromium}=require('playwright-core'),assert=require('assert'),cp=require('child_process')
;(async()=>{
const srv=cp.spawn('python3',['-c',"import http.server,os;os.chdir('dist/client');http.server.ThreadingHTTPServer.request_queue_size=256;http.server.ThreadingHTTPServer(('127.0.0.1',8913),http.server.SimpleHTTPRequestHandler).serve_forever()"],{stdio:'ignore'})
let b
try{
b=await chromium.launch({executablePath:process.env.CHROME_PATH})
for(const width of [1250,393]){
const p=await b.newPage({viewport:{width,height:850},deviceScaleFactor:2,acceptDownloads:true,locale:'ko-KR',serviceWorkers:'block'})
p.setDefaultTimeout(3500)
p.on('pageerror',e=>{throw e})
p.on('dialog',d=>{console.log(d.message().slice(0,100));d.accept()})
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,130))})
await p.goto('http://127.0.0.1:8913/');await p.waitForTimeout(850)
assert(await p.locator('#mobileAppearance').isVisible());
const appearance=await p.locator('html').getAttribute('data-appearance');
await p.locator('#mobileAppearance').click();
assert.notEqual(await p.locator('html').getAttribute('data-appearance'),appearance);
await p.locator('#mobileAppearance').click();
const click=x=>p.locator(x).first().click(),nb=()=>p.evaluate(()=>ReaderTabs.notebook.doc)
const tool=name=>p.locator('.nbEditor .nbTools').getByRole('button',{name,exact:true}).first();
const color=async tone=>{
 if(width<500)await tool('색상').click();
 await click('.nbPalette [data-tone='+tone+']')
};
console.log(width,await p.evaluate(()=>[document.body.dataset.uiLayout,typeof Notebooks,document.querySelector('main').inert,document.querySelector('#appVersion').innerText]))
if(width<500){await click('#mobileTab-notes');console.log(await p.locator('#mobilePanel-notes button:visible').evaluateAll(xs=>xs.map(x=>[x.id,x.offsetLeft,x.offsetTop,x.offsetWidth])));await click('.nbMobile');await click('.nbDialog button:has-text("새 메모")')}
else await click('#nbMenu button')
async function keyboard(field){
 const node=p.locator(field).first();await node.click()
 for(const height of [495,850]){
  await p.setViewportSize({width,height});await p.waitForTimeout(120)
  assert(await node.evaluate(n=>document.activeElement===n&&getSelection().rangeCount>0))
 }
}
await keyboard('.nbDialog input')
await p.fill('.nbDialog input','test');await click('.nbDialog button.quick-primary')
await p.waitForSelector('.nbSave svg')
assert.equal(await p.locator('.nbBar strong').textContent(),'test(임시 저장됨)')
assert.equal(await p.locator('.nbSave').innerText(),'저장')
await p.evaluate(()=>{
 const n=ReaderTabs.notebook;n.doc.title='아주 긴 제목'.repeat(12);n.refresh()
 window.testFile=new Blob();window.showSaveFilePicker=async()=>({getFile:async()=>window.testFile,createWritable:async()=>({write:async b=>{window.testFile=b},close:async()=>{}})})
})
assert(await p.evaluate(()=>{
 const r=x=>document.querySelector(x).getBoundingClientRect()
 return r('.nbSuffix').right<=r('.nbSave').left&&r('.nbBar strong span').width>0
}))
await p.evaluate(()=>{const n=ReaderTabs.notebook;n.doc.title='test';n.refresh()})
await click('.nbSave')
await p.waitForFunction(()=>document.querySelector('.nbBar strong').textContent==='test')
assert.equal(await p.evaluate(async()=>(await NoteFiles.list()).length),0)
await keyboard('.nbParagraph');await p.fill('.nbParagraph','한국어 테스트');await p.evaluate(()=>ReaderTabs.notebook.flush())
assert.equal(await p.locator('.nbBar strong').textContent(),'test(임시 저장됨)')
assert.equal(await p.evaluate(async()=>(await NoteFiles.list()).length),1)
await p.evaluate(()=>{const node=document.querySelector('.nbParagraph').firstChild;getSelection().setBaseAndExtent(node,0,node,3)})
await color('red')
assert.equal(await p.locator('.nbParagraph .nbRun').innerText(),'한국어')
await color('base')
await p.locator('.nbParagraph').evaluate(n=>{n.focus();getSelection().collapse(n,n.childNodes.length)})
await p.keyboard.press('Enter');await p.keyboard.type('second')
await tool('펜').click()
await color('red');await p.locator('.nbDesk').evaluate(e=>e.scrollTop=0);let box=await p.locator('.nbPaper').boundingBox();console.log(box)
await p.mouse.move(box.x+60,box.y+80);await p.mouse.down();await p.mouse.move(box.x+130,box.y+90,{steps:6});await p.mouse.up()
await tool('본문').click()
const inkY=()=>p.evaluate(()=>{const c=document.querySelector('.nbInk');return Math.floor(c.getContext('2d').getImageData(0,0,c.width,c.height).data.findIndex(x=>x)/(c.width*4))})
const y0=await inkY()
assert(y0>0)
assert(await p.locator('.nbInk').evaluate(c=>c.width>=Math.floor(c.getBoundingClientRect().width*devicePixelRatio)&&c.height>=Math.floor(c.getBoundingClientRect().height*devicePixelRatio)));
await p.evaluate(()=>{sheetColors=['red'];hidden=true;sheetMode='all';paint()})
assert.equal(await inkY(),-1)
assert.equal(await p.locator('.nbRun').first().evaluate(n=>getComputedStyle(n).color),'rgba(0, 0, 0, 0)')
await p.evaluate(()=>{hidden=false;paint()})
assert.equal(await inkY(),y0)
await p.locator('.nbParagraph').first().focus();await p.keyboard.press('End');await p.keyboard.press('Enter')
console.log('ink movement',await inkY()-y0);assert((await inkY())>y0)
await p.keyboard.press('Backspace');assert.equal(await inkY(),y0)
if(width<500)await tool('그리기 설정').click();
await p.locator('.nbTools select').first().selectOption({index:1});
if(width<500)await tool('그리기 설정').click();
await p.locator('.nbParagraph').first().focus();await p.keyboard.press('End');await p.keyboard.press('Enter')
assert.equal(await inkY(),y0);await p.keyboard.press('Backspace')
await p.locator('.nbDesk').evaluate(e=>e.scrollTop=0)
await tool('텍스트 상자').click()
await click('.nbPlacementBar button:has-text("맨 위로")');
await p.waitForTimeout(220);
assert.equal((await nb()).pages[0].boxes[0].y,0)
await p.fill('.nbBox [contenteditable]','BOX')
await p.locator('.nbBox input[type=color]').fill('#d4edfa')
assert.equal((await nb()).pages[0].boxes[0].background,'#d4edfa')
const textBounds=await p.locator('.nbTextBox').boundingBox();
const resizeHandle=await p.locator('.nbTextResize').boundingBox();
const deleteHandle=await p.locator('.nbTextDelete').boundingBox();
assert(resizeHandle.y>=textBounds.y+textBounds.height-1);
for(const selector of ['.nbTextMove','.nbTextActions input[type=color]']){
 const control=await p.locator(selector).boundingBox();
 assert(control.x>=textBounds.x+textBounds.width-1);
}
assert(deleteHandle.x>=textBounds.x+textBounds.width-1);
await p.mouse.move(resizeHandle.x+8,resizeHandle.y+8);
await p.mouse.down();await p.mouse.move(resizeHandle.x+35,resizeHandle.y+35,{steps:4});await p.mouse.up();
const resized=(await nb()).pages[0].boxes[0];
assert(resized.width>200&&resized.height>36&&resized.y===0)
await p.locator('.nbTextMove').press('ArrowRight');
assert.equal((await nb()).pages[0].boxes[0].x,5)
await color('green')
await p.locator('.nbBox [contenteditable]').press('ControlOrMeta+a')
await p.keyboard.type('GREEN')
assert.equal(await p.locator('.nbBox .nbRun').innerText(),'GREEN')
await tool('형광펜').click()
if(width>500)assert.equal(await p.locator('.nbPalette button:visible').count(),3)
await color('blue')
await p.locator('.nbDesk').evaluate(e=>e.scrollTop=0)
box=await p.locator('.nbPaper').boundingBox()
await p.mouse.move(box.x+60,box.y+32);await p.mouse.down();await p.mouse.move(box.x+100,box.y+32,{steps:6});await p.mouse.up()
const alpha=()=>p.evaluate(()=>{const c=document.querySelector('.nbInk'),r=c.getBoundingClientRect();return c.getContext('2d').getImageData(Math.round(80*c.width/r.width),Math.round(32*c.height/r.height),1,1).data[3]})
assert((await alpha())>0&&(await alpha())<150)
await p.evaluate(()=>{sheetColors=['blue'];hidden=true;sheetMode='highlight';paint()})
assert.equal(await alpha(),255)
await p.evaluate(()=>{sheetColors=['red'];paint()})
assert((await alpha())<150)
await p.evaluate(()=>{sheetColors=['green'];sheetMode='all';paint()})
assert.equal(await p.locator('.nbBox .nbRun').evaluate(n=>getComputedStyle(n).color),'rgba(0, 0, 0, 0)')
// Live erasing applies to both the visible ink and the hidden-marker mask.
await p.evaluate(()=>{sheetColors=['blue'];hidden=true;sheetMode='highlight';paint()});
await tool('지우개').click();
box=await p.locator('.nbPaper').boundingBox();
await p.mouse.move(box.x+72,box.y+32);await p.mouse.down();
await p.mouse.move(box.x+84,box.y+32,{steps:4});
await p.waitForTimeout(60);
assert.equal(await alpha(),0);
await p.mouse.up();
assert.equal(await alpha(),0);
await tool('실행 취소').click();assert.equal(await alpha(),255);
await tool('다시 실행').click();assert.equal(await alpha(),0);
await tool('실행 취소').click();assert.equal(await alpha(),255);
await p.evaluate(()=>{hidden=false;paint()})
await tool('본문').click()
await click('.nbFoot button:has-text("페이지")')
await p.fill('.nbParagraph','page2');await p.evaluate(()=>ReaderTabs.notebook.flush())
await p.evaluate(()=>ReaderTabs.notebook.step(-1))
await click('.nbImageButton')
const chooser=p.waitForEvent('filechooser')
await click('.nbDialog button:has-text("기기에서 이미지 열기")')
const pixels=await p.evaluate(()=>{
 const c=document.createElement('canvas');c.width=80;c.height=60;
 const ctx=c.getContext('2d');ctx.fillStyle='#245aaa';ctx.fillRect(0,0,80,60);
 return c.toDataURL().split(',')[1]
})
await (await chooser).setFiles({name:'sample.png',mimeType:'image/png',buffer:Buffer.from(pixels,'base64')})
await p.waitForSelector('.nbImagePreview img')
assert.equal((await nb()).pages[0].boxes.filter(b=>b.image).length,0)
await click('.nbPlacementBar button:has-text("맨 위로")');
await p.waitForTimeout(220);
const preview=await p.locator('.nbImagePreview').boundingBox();
await p.mouse.move(preview.x+5,preview.y+5);
await p.mouse.down();await p.mouse.move(preview.x+60,preview.y+5,{steps:5});await p.mouse.up();
await click('.nbPlacementBar button:has-text("배치")')
await p.waitForSelector('.nbImageBox img')
const attachment=(await nb()).pages[0].boxes.find(b=>b.image)
assert(attachment?.image.startsWith('data:image/'));assert.equal(attachment.y,0);assert(attachment.x>0)
await p.evaluate(()=>ReaderTabs.notebook.step(1))
const d=await nb();console.log(d.pages.map(x=>[x.blocks.map(b=>b.text),x.ink.length,x.boxes.length]))
assert.equal(d.pages[0].ink.length,2)
assert.equal(d.pages[0].ink[0].subpixels.length,d.pages[0].ink[0].points.length)
assert(/[^A]/.test(d.pages[0].ink[0].subpixels))
assert(await p.evaluate(async()=>{const d=ReaderTabs.notebook.doc,f=await NoteFiles.pack(d),x=await NoteFiles.unpack(f);return JSON.stringify(d.pages[0].ink[0].points)===JSON.stringify(x.pages[0].ink[0].points)&&x.pages[0].boxes[0].text==='GREEN'&&x.pages[0].boxes[0].colors==='22222'&&x.pages[0].ink[1].tone==='blue'&&x.pages[0].ink[0].subpixels===d.pages[0].ink[0].subpixels}))
assert(await p.evaluate(async()=>{
 const d=NoteFiles.create('safe','grid','A4',false),a=await NoteFiles.write(d,null,new Set())
 const b=await NoteFiles.write({...d,title:'new'},a,new Set())
 let blocked=false;try{await NoteFiles.write(d,a,new Set())}catch{blocked=true}
 const latest=await NoteFiles.load(d.id);await NoteFiles.remove(b);return blocked&&latest.title==='new'
}))
assert(await p.evaluate(async()=>{
 const s=ReaderTabs.notebook,original=window.showSaveFilePicker
 const kept=async()=>!!(await NoteFiles.get(s.doc.id))
 window.showSaveFilePicker=async()=>{throw new DOMException('cancel','AbortError')}
 if(await s.save(true)||!await kept())return false
 const alertFn=window.alert;window.alert=()=>{}
 window.showSaveFilePicker=async()=>({getFile:async()=>new Blob(),createWritable:async()=>({write:async()=>{},close:async()=>{}})})
 if(await s.save(true)||!await kept())return false
 window.alert=alertFn
 window.showSaveFilePicker=async()=>{
  let blob=new Blob()
  return {getFile:async()=>blob,createWritable:async()=>({write:async b=>{blob=b},close:async()=>{s.doc.title='newer';s.change()}})}
 }
 if(await s.save(true)||!await kept())return false
 const preserved=await NoteFiles.load(s.doc.id)
 window.showSaveFilePicker=original
 s.doc.title='test';s.change();await s.flush()
 const legacy=structuredClone(s.doc)
 for(const page of legacy.pages){
  for(const item of [...page.blocks,...page.boxes])delete item.colors
  for(const stroke of page.ink)delete stroke.tone
 }
 const restored=await NoteFiles.unpack(await NoteFiles.pack(legacy))
 return restored.pages[0].blocks[0].text==='한국어 테스트'&&preserved.title==='newer'&&preserved.rev!==preserved.saved
}))
if(width>500)console.log(await p.evaluate(async()=>{
 const start=performance.now()
 for(let i=0;i<100;i++){
 const d=NoteFiles.create('bench'+i,'grid','A4',false)
 d.pages=Array.from({length:10},()=>{const pg=NoteFiles.page();pg.blocks[0].text='테스트'.repeat(160);return pg})
 const a=await NoteFiles.write(d,null,new Set());if((await NoteFiles.load(d.id)).pages.length!==10)throw Error('bad load')
 await NoteFiles.remove(a)
 }
 return ['1000 pages',performance.now()-start]
}))
const boxBefore=d.pages[0].boxes[0];await p.reload();await p.waitForTimeout(750);await p.evaluate(()=>Notebooks.library());await click('.nbDialog button:has-text("test")')
await p.waitForSelector(".nbEditor")
assert.equal((await nb()).index,1);assert.equal((await nb()).pages.length,2);await click('.nbFoot button');await p.waitForTimeout(350);assert(await p.locator('.nbEditor').isVisible())
assert.deepEqual((await nb()).pages[0].boxes[0],boxBefore);const cv=await p.evaluate(()=>{let c=document.querySelector('.nbPaper canvas');return c.width&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)});assert(cv)
await click('.bookTabList button:has-text("×")');await click('.nbDialog button:has-text("그냥 닫기")')
await p.evaluate(()=>openDemoBookTab());await p.waitForTimeout(450);await p.evaluate(()=>Notebooks.library());await click('.nbDialog button:has-text("test")')
await p.waitForSelector(".nbEditor")
await p.evaluate(()=>document.querySelectorAll('.splitActions button')[1].click());await p.waitForTimeout(200);await click('.bookTabList button');await p.waitForTimeout(400)
assert.equal(await p.locator('.nbPeer .nbPaper').count(),1);await p.evaluate(()=>{sheetColors=['red'];hidden=true;sheetMode='all';paint()})
assert.equal(await p.locator('.nbPeer .nbRun').first().evaluate(n=>getComputedStyle(n).color),'rgba(0, 0, 0, 0)')
await p.evaluate(()=>{document.documentElement.dataset.appearance='dark';hidden=false;paint()})
assert.equal(await p.locator('.nbPeer .nbRun').first().evaluate(n=>getComputedStyle(n).color),'rgb(255, 136, 129)')
await click('.bookTabList button:has-text("test")')
await p.waitForSelector('.nbEditor')
assert(await p.evaluate(async()=>{
 const dir=await navigator.storage.getDirectory(),h=await dir.getFileHandle('qa.akanote',{create:true})
 window.showSaveFilePicker=async()=>h
 const n=ReaderTabs.notebook
 n.step(1);if(!await n.save(true))return false
 const doc=await NoteFiles.unpack(await h.getFile())
 n.step(1);await n.flush()
 return doc.pages[0].blocks[0].colors.startsWith('111')&&!(await NoteFiles.get(doc.id))
}))
await click('.bookTabList button:has-text("test") + button')
await p.evaluate(()=>Notebooks.library())
assert(await p.getByText('임시 저장된 메모장이 없습니다.').isVisible())
await p.evaluate(async()=>{
 const dir=await navigator.storage.getDirectory(),file=await (await dir.getFileHandle('qa.akanote')).getFile()
 const input=document.querySelector('.nbDialog input[type=file]'),data=new DataTransfer()
 data.items.add(file);input.files=data.files;await input.onchange()
})
await p.waitForSelector('.nbEditor')
assert.equal(await p.evaluate(async()=>(await NoteFiles.list()).length),0)
assert.equal((await nb()).index,1)
await p.evaluate(()=>ReaderTabs.notebook.step(-1))
assert.deepEqual((await nb()).pages[0].boxes[0],boxBefore)
assert.deepEqual((await nb()).pages[0].boxes.find(b=>b.image),attachment)
assert.deepEqual(await p.locator('.nbImageBox img').evaluate(async img=>{
 await img.decode()
 const c=document.createElement('canvas');c.width=c.height=1;
 const ctx=c.getContext('2d');ctx.drawImage(img,0,0,1,1);
 return [img.naturalWidth,img.naturalHeight,ctx.getImageData(0,0,1,1).data[3]]
}),[80,60,255])
assert.deepEqual((await nb()).pages[0].ink.map(s=>s.points),d.pages[0].ink.map(s=>s.points))
if(width<500)await tool('그리기 설정').click();
const inkHelp=p.locator('.nbBindingHelp');
if(width>500)await inkHelp.hover();
else await inkHelp.tap().catch(()=>inkHelp.click());
assert(await inkHelp.locator('..').locator('.help-tooltip').isVisible());
await p.keyboard.press('Escape');
assert(!(await inkHelp.locator('..').locator('.help-tooltip').isVisible()));
if(width<500&&await p.locator('.nbCompactPanel:popover-open').count())await tool('그리기 설정').click();
const extractionVisible=await p.evaluate(()=>{
 const menu=document.getElementById('textSelectionMenu'),old=menu.hidden;
 menu.hidden=false;
 const shown=getComputedStyle(menu).display!=='none';
 menu.hidden=old;return shown
});
assert.equal(extractionVisible,width>500);
await p.evaluate(()=>SettingsUI.open('menu'));
assert.equal(await p.locator('#menuPreference-selection').isVisible(),width>500);
assert.equal(await p.locator('#defaultMenuWidth').isVisible(),width>500);
assert.equal(await p.locator('#defaultMenuHeight').isVisible(),false);
await p.evaluate(()=>document.getElementById('settingsDialog').close());
await tool('펜').click();
const press=async (pointerType,button,buttons,down='pointerdown')=>{
 await p.evaluate(({pointerType,button,buttons,down})=>{
  for(const type of [down,'pointerup'])document.dispatchEvent(new PointerEvent(type,{pointerType,button,buttons:type===down?buttons:0,bubbles:true}));
 },{pointerType,button,buttons,down});
 await p.waitForTimeout(85)
};
const erase=tool('지우개');
await press('pen',0,1);await press('pen',0,1);
assert.equal(await erase.getAttribute('aria-pressed'),'false');
await press('pen',2,0);
assert.equal(await erase.getAttribute('aria-pressed'),'false');
await press('pen',2,0);
assert.equal(await erase.getAttribute('aria-pressed'),'true');
await press('pen',2,0,'pointermove');await press('pen',2,0,'pointermove');
assert.equal(await erase.getAttribute('aria-pressed'),'false');
const rawPen=async (type,pointerType='pen',button=2,buttons=0)=>{
 await p.evaluate(args=>document.dispatchEvent(new PointerEvent(args.type,{...args,bubbles:true})),{type,pointerType,button,buttons});
 await p.waitForTimeout(85)
};
await rawPen('auxclick','mouse');await rawPen('auxclick','touch');
assert.equal(await erase.getAttribute('aria-pressed'),'false');
await rawPen('pointerrawupdate','pen',2,2);
await rawPen('pointerrawupdate','pen',-1,2);
assert.equal(await erase.getAttribute('aria-pressed'),'false');
await rawPen('pointerup');
await rawPen('pointerup');
assert.equal(await erase.getAttribute('aria-pressed'),'true');
await p.waitForTimeout(110);
await rawPen('auxclick');await rawPen('auxclick');
assert.equal(await erase.getAttribute('aria-pressed'),'false');
await p.waitForTimeout(800);
await rawPen('contextmenu');assert.equal(await erase.getAttribute('aria-pressed'),'false');
await rawPen('contextmenu');assert.equal(await erase.getAttribute('aria-pressed'),'true');
for(let i=0;i<2;i++){
 await rawPen('pointermove','pen',2,3);
 await rawPen('pointermove','pen',2,1)
}
assert.equal(await erase.getAttribute('aria-pressed'),'false');
assert((await p.locator('#penInputReport').textContent()).includes('2/3'));
await p.evaluate(()=>document.getElementById('penInputReset').click());
assert.equal(await p.locator('#penBarrelCount').textContent(),'0');
const boxPositions=selector=>p.locator(selector).evaluate(paper=>
 [...paper.querySelectorAll('.nbBox')].map(box=>{
  const content=box.querySelector('[contenteditable],img');
  const page=paper.getBoundingClientRect(),rect=content.getBoundingClientRect();
  const scale=page.width/paper.offsetWidth;
  return [Math.round((rect.left-page.left)/scale),Math.round((rect.top-page.top)/scale)]
 }))
const beforePrint=await boxPositions('.nbEditor .nbPaper')
await p.evaluate(()=>{window.print=()=>{}})
await click('.nbBar button:has-text("⋯")')
await click('.nbDialog button:has-text("인쇄 / PDF")')
await p.emulateMedia({media:'print'})
assert.deepEqual(await boxPositions('.nbPrint .nbPaper:first-child'),beforePrint)
assert.equal(await p.locator('.nbPrint :is(.nbGrip,.nbImageResize,.nbTextResize,.nbTextActions)').count(),0)
assert.equal(await p.locator('.nbPrint .nbBox').first().evaluate(n=>n.style.backgroundColor),'rgb(212, 237, 250)')
const printable=await p.pdf({printBackground:true,preferCSSPageSize:true});
assert.equal(printable.subarray(0,5).toString(),'%PDF-');
await p.emulateMedia({media:'screen'})
await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
await tool('텍스트 상자').click()
const placement=await p.locator('.nbPlacement').boundingBox();
const deskRect=await p.locator('.nbDesk').boundingBox();
const startY=Math.max(placement.y,deskRect.y)+50;
await p.mouse.move(placement.x+20,startY);await p.mouse.down();
await p.mouse.move(placement.x+120,startY+45,{steps:5});await p.mouse.up();
const drawn=(await nb()).pages[0].boxes.at(-1);
assert(!drawn.image&&drawn.x>0&&drawn.width>60);
// Replay a legacy file without book-pen metadata or subpixels through the same packed format.
assert(await p.evaluate(async()=>{
 const old=NoteFiles.create('legacy','ruled','A4',false);
 old.pages[0].ink.push({anchor:old.pages[0].blocks[0].id,y:0,color:'#202020',w:3,points:[[1,32768,1024],[30,32782,1100]]});
 const loaded=await NoteFiles.unpack(await NoteFiles.pack(old));
 const s=loaded.pages[0].ink[0];
 return s.bookPen===undefined&&s.subpixels===undefined&&JSON.stringify(s.points)===JSON.stringify(old.pages[0].ink[0].points)
}));
if(width===393){
 const bar=p.locator('.nbEditor>.nbTools').first();
 await bar.evaluate(el=>{el.style.width='1050px'});
 await p.waitForFunction(()=>document.querySelector('.nbEditor>.nbTools:not(.nbFoot)').classList.contains('nbTight')===false);
 assert(await bar.locator('.nbCompactPanel').first().isVisible());
 assert.equal((await bar.locator('.nbToolIcon').first().boundingBox()).width,44);
 await bar.evaluate(el=>el.style.removeProperty('width'));
 await p.waitForSelector('.nbTools.nbTight')
}
const toolbarFits=await p.locator('.nbEditor>.nbTools').first().evaluate(node=>node.scrollWidth<=node.clientWidth+1);
assert(toolbarFits);
await tool('펜').click();
await p.evaluate(()=>{
 const n=ReaderTabs.notebook,pg=n.doc.pages[n.doc.index],s=pg.ink.find(s=>s.bookPen);
 window.cacheCheck={ink:[...pg.ink],method:NoteDrawing.variablePath,painted:0};
 pg.ink.push(...Array.from({length:300},()=>structuredClone(s)));
 n.paintSheet();
 NoteDrawing.variablePath=(...args)=>{cacheCheck.painted++;return cacheCheck.method(...args)}
});
box=await p.locator('.nbPaper').boundingBox();
const visibleTop=await p.locator('.nbDesk').evaluate(node=>node.getBoundingClientRect().top);
const lineY=Math.max(visibleTop+50,box.y+65);
await p.mouse.move(box.x+60,lineY);await p.mouse.down();
await p.mouse.move(box.x+110,lineY+12,{steps:5});await p.waitForTimeout(45);
const painted=await p.evaluate(()=>cacheCheck.painted);
assert(painted>0&&painted<20,'in-progress ink repainted historical strokes: '+painted);
await p.mouse.up();
await p.evaluate(()=>{
 const n=ReaderTabs.notebook;NoteDrawing.variablePath=cacheCheck.method;
 n.doc.pages[n.doc.index].ink=cacheCheck.ink;n.paintSheet()
});
await p.evaluate(async()=>{const n=ReaderTabs.notebook;n.doc.title='resumed';n.change();await n.flush()})
assert.equal(await p.evaluate(async()=>(await NoteFiles.list()).length),1)
await p.close()
}
}finally{srv.kill();await b?.close()}
})()
