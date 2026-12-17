const CACHE='akai-beta-1.25.0';const ASSETS=['./wordmark.js?v=1.25.0',
 './wordmarks/en/01-Caveat.svg',
 './wordmarks/en/02-KalamLight.svg',
 './wordmarks/en/03-PatrickHand.svg',
 './wordmarks/en/04-IndieFlower.svg',
 './wordmarks/en/05-Sacramento.svg',
 './wordmarks/en/06-DancingScript.svg',
 './wordmarks/en/07-Satisfy.svg',
 './wordmarks/en/08-Yellowtail.svg',
 './wordmarks/en/09-Courgette.svg',
 './wordmarks/en/10-KaushanScript.svg',
 './wordmarks/en/11-Pacifico.svg',
 './wordmarks/en/12-PermanentMarker.svg',
 './wordmarks/ja/01-Yomogi.svg',
 './wordmarks/ja/02-ZenKurenaido.svg',
 './wordmarks/ja/03-HachiMaruPop.svg',
 './wordmarks/ja/04-YujiSyuku.svg',
 './wordmarks/ja/05-YujiMai.svg',
 './wordmarks/ja/06-YujiBoku.svg',
 './wordmarks/ja/07-KiwiMaruLight.svg',
 './wordmarks/ja/08-KaiseiTokumin.svg',
 './wordmarks/ja/09-ZenMaruGothicLight.svg',
 './wordmarks/ja/10-MochiyPopOne.svg',
 './wordmarks/ja/11-RocknRollOne.svg',
 './wordmarks/ja/12-RampartOne.svg',
'./page-text-core.js?v=1.25.0','./page-text.js?v=1.25.0','./licenses/Kiwi-Eigen-MPL-2.0.txt','./licenses/Kiwi-btree-APACHE.txt','./licenses/Kiwi-components.html','./licenses/Kiwi-cpuinfo-BSD.txt','./licenses/Kiwi-json-MIT.txt','./licenses/Kiwi-mimalloc-MIT.txt','./licenses/Kiwi-streamvbyte-APACHE.txt','./image-readability.js?v=1.25.0','./korean-spacing-core.js?v=1.25.0','./korean-spacing.js?v=1.25.0','./korean-spacing-worker.js?v=1.25.0','./licenses/Kiwi-LICENSE.txt','./licenses/Kiwi-NOTICE.txt','./first-sync.js?v=1.25.0','./vocabulary-book.js?v=1.25.0','./app-layout.js?v=1.25.0','./page-ink.js?v=1.25.0','./drawing-mode.js?v=1.25.0','./i18n.js?v=1.25.0','./locales/catalog.js?v=1.25.0','./drive-auth-store.js?v=1.25.0','./sync-policy.js?v=1.25.0','./sync-core.js?v=1.25.0','./sync-apply.js?v=1.25.0','./drive-config.js?v=1.25.0','./drive-client.js?v=1.25.0','./drive-sync.js?v=1.25.0','./user-data-core.js?v=1.25.0','./user-data.js?v=1.25.0','./vocabulary-store.js?v=1.25.0','./vocabulary.js?v=1.25.0','./dictionaries/catalog.json','./dictionary-catalog.js?v=1.25.0','./dictionary-store.js?v=1.25.0','./dictionary.js?v=1.25.0','./dictionaries/LICENSE.txt','./dictionaries/SOURCES.txt','./note-navigator.js?v=1.25.0','./note-drawing.js?v=1.25.0','./note-store.js?v=1.25.0','./notes.js?v=1.25.0','./highlight-ocr.js?v=1.25.0','./highlight-navigator.js?v=1.25.0','./recognition-auto.js?v=1.25.0','./paddle-models.js?v=1.25.0','./paddle-worker.js?v=1.25.0','./logo-pencil.png','./highlight-store.js?v=1.25.0','./highlights.js?v=1.25.0','./model-manager.js?v=1.25.0','./ocr-cache-worker.js','./recognition-settings.js?v=1.25.0','./text-geometry.js?v=1.25.0','./reader-selection.js?v=1.25.0','./image-book.js?v=1.25.0','./book-open.js?v=1.25.0','./settings-store.js?v=1.25.0','./settings-ui.js?v=1.25.0','./sheet-colors.js?v=1.25.0','./study-languages.js?v=1.25.0','./','./index.html','./style.css?v=1.25.0','./app.js?v=1.25.0','./releases.js?v=1.25.0','./beta-translation.js?v=1.25.0','./translation-worker.js?v=1.25.0','./translation-task.js?v=1.25.0','./translation-text.js?v=1.25.0','./model-storage.js?v=1.25.0','./menu-help.js?v=1.25.0','./vendor/ai/transformers.min.js','./vendor/ai/ort-wasm-simd-threaded.jsep.mjs','./vendor/ai/ort-wasm-simd-threaded.jsep.wasm','./vendor/ocr/tesseract-core-lstm.wasm.js','./vendor/ocr/tesseract-core-lstm.wasm','./vendor/ocr/tesseract-core-simd-lstm.wasm.js','./vendor/ocr/tesseract-core-simd-lstm.wasm','./vendor/ocr/tesseract.min.js','./vendor/ocr/worker.min.js','./gestures.js?v=1.25.0','./epub.js?v=1.25.0','./vendor/jszip.min.js','./vendor/pdf.min.js','./vendor/pdf.worker.min.js','./icon.svg','./icon-192.png','./icon-512.png','./manifest.json'];self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));self.skipWaiting()});self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('akai-beta-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));// OCR code is versioned by CACHE; Paddle model/runtime assets by their prepared cache.
const PADDLE_CACHE='akai-paddle-024';
const localPath=path=>new URL(path,self.location.href).pathname;
const preparedOcr=url=>url.pathname.startsWith(localPath('./vendor/paddle/'))||url.pathname.startsWith(localPath('./models/paddle/'));
const appOcr=url=>['./paddle-worker.js','./translation-worker.js','./recognition-auto.js','./ocr-cache-worker.js'].some(p=>url.pathname===localPath(p))||url.pathname.startsWith(localPath('./vendor/ocr/'));
async function network(request,fallback=true){try{const response=await fetch(request);if(response.ok){try{const copy=response.clone();await (await caches.open(CACHE)).put(request,copy)}catch{}}return response}catch(error){if(fallback){const cached=await caches.match(request);if(cached)return cached}throw error}}
async function ocrResponse(request,url){if(preparedOcr(url)){const ready=await (await caches.open(PADDLE_CACHE)).match(request);if(ready)return ready}const cacheUrl=new URL(request.url);cacheUrl.searchParams.delete('uiLang');const current=await (await caches.open(CACHE)).match(cacheUrl.href);if(current)return current;return network(request,false)}
self.addEventListener('fetch',event=>{const su=new URL(event.request.url);if(su.origin===self.location.origin&&(su.pathname.includes('/vendor/kiwi/')||su.pathname.includes('/models/kiwi-024/'))){event.respondWith(caches.open('akai-spacing-024').then(async c=>await c.match(event.request)||fetch(event.request)));return}const request=event.request,url=new URL(request.url);if(url.pathname.includes('/dictionaries/')&&url.pathname.endsWith('.gz'))return;if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;event.respondWith(preparedOcr(url)||appOcr(url)?ocrResponse(request,url):network(request))});
