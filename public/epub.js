var L_epub_js=globalThis.I18n||{t:(s,v)=>v?s.replace(/\{(\w+)\}/g,(m,k)=>v[k]??m):s,error:s=>s,locale:undefined};
/* EPUB contents stay local. Scripts, forms and external requests are disabled. */
class LocalEpub {
 constructor(zip,chapters,types,scanIndex=null){this.scanIndex=scanIndex;this.zip=zip;this.chapters=chapters;this.types=types;this.urls=new Map();this.resources=[];this.text=[];this.images=[];this.frame=document.createElement('iframe');this.frame.className='epub-frame';this.frame.title=L_epub_js.t("EPUB 학습 본문");this.frame.setAttribute('sandbox','allow-same-origin');this.frame.hidden=true;$('pages').append(this.frame)}
 static path(base,ref){try{const u=new URL(ref,'https://epub.invalid/'+base);if(u.origin!=='https://epub.invalid')return null;return decodeURIComponent(u.pathname.slice(1))}catch{return null}}
 static async load(file){const zip=await JSZip.loadAsync(await file.arrayBuffer());const read=async p=>{const f=zip.file(p);if(!f)throw Error(L_epub_js.t("EPUB 파일 구성요소가 없습니다: ")+p);return f.async('string')};const parse=s=>{const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))throw Error(L_epub_js.t("EPUB 문서 형식이 올바르지 않습니다."));return d};const container=parse(await read('META-INF/container.xml'));const root=container.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');if(!root)throw Error(L_epub_js.t("EPUB 목차를 찾을 수 없습니다."));if(zip.file('META-INF/encryption.xml')){const enc=parse(await read('META-INF/encryption.xml'));const algs=[...enc.getElementsByTagNameNS('*','EncryptionMethod')].map(x=>x.getAttribute('Algorithm'));if(algs.some(a=>!['http://www.idpf.org/2008/embedding','http://ns.adobe.com/pdf/enc#RC'].includes(a)))throw Error(L_epub_js.t("DRM으로 보호된 EPUB은 열 수 없습니다. DRM 없는 EPUB을 사용해 주세요."))}
 const opf=parse(await read(root)),items=new Map(),types={};for(const i of opf.getElementsByTagNameNS('*','item')){const p=this.path(root,i.getAttribute('href'));items.set(i.getAttribute('id'),p);types[p]=i.getAttribute('media-type')}
 const chapters=[...opf.getElementsByTagNameNS('*','itemref')].map(i=>items.get(i.getAttribute('idref'))).filter(p=>p&&/xhtml|html/.test(types[p]));if(!chapters.length)throw Error(L_epub_js.t("읽을 수 있는 EPUB 본문이 없습니다."));const book=await this.paginate(zip,chapters,types);
 const spine=opf.getElementsByTagNameNS('*','spine')[0];
 book.pageDirection=spine?.getAttribute('page-progression-direction')==='rtl'?'rtl':'ltr';
 return book}
 // Inspect only markup, never decode scans while constructing the page index.
 static async paginate(zip,spine,types){
  const chapters=[],scans=[],starts=[];
  const enoughImages=Object.values(types).filter(t=>/^image\/(jpeg|png|webp)$/i.test(t)).length>=4;
  for(const path of spine){
   starts.push(chapters.length+1);
   const entry=zip.file(path);
   let refs=null;
   if(enoughImages&&entry&&entry._data?.uncompressedSize<=8*1024*1024){
    const source=await entry.async('string');
    if((source.match(/<img\b/gi)||[]).length>=4){
     // An inert template prevents external loads while checking the structure.
     const template=document.createElement('template');
     template.innerHTML=source;
     const body=template.content;
     for(const node of body.querySelectorAll('title,style,meta,link'))node.remove();
     const images=[...body.querySelectorAll('img')];
     if(images.length>=4&&!body.textContent.trim()&&
        !body.querySelector('svg,video,audio,object,canvas,iframe,script,table,picture')&&
        images.every(im=>{
         const ref=im.getAttribute('src'),p=ref&&this.path(path,ref);
         return p&&/^image\/(jpeg|png|webp)$/i.test(types[p])&&zip.file(p)&&
          (im.parentElement===null||im.parentElement.querySelectorAll('img').length===1);
        }))refs=images.map(im=>im.getAttribute('src'));
    }
   }
   if(refs){for(const ref of refs){chapters.push(path);scans.push(ref)}}
   else{chapters.push(path);scans.push(null)}
  }
  return new LocalEpub(zip,chapters,types,chapters.length===spine.length?null:{scans,starts});
 }
 scanAt(n){return this.scanIndex?.scans[n-1]}
 releaseResources(){
  for(const url of this.resources)URL.revokeObjectURL(url);
  this.resources.length=0;this.urls.clear();
 }

 async resource(path){if(!path)return '';if(this.urls.has(path))return this.urls.get(path);const f=this.zip.file(path);if(!f)return '';const url=URL.createObjectURL(new Blob([await f.async('uint8array')],{type:this.types[path]||'application/octet-stream'}));this.urls.set(path,url);this.resources.push(url);return url}
 async css(css,base){css=css.replace(/@import\s+[^;]+;/gi,'');const matches=[...css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)];for(const m of matches){const ref=m[2];if(ref.startsWith('#')||ref.startsWith('blob:'))continue;const url=await this.resource(LocalEpub.path(base,ref));css=css.replace(m[0],`url("${url}")`)}return css}
 async show(n){
 const path=this.chapters[n-1],scan=this.scanAt(n);
 if(this.scanIndex)this.releaseResources();
 const source=scan?'<html><head><style>body{margin:0!important}img{display:block;width:100%;height:auto}</style></head><body><img></body></html>':await this.zip.file(path).async('string');
 const doc=new DOMParser().parseFromString(source,'text/html');
 for(const e of doc.querySelectorAll('script,iframe,object,embed,form,input,button,base,meta,video,audio'))e.remove();for(const e of doc.querySelectorAll('*')){for(const a of [...e.attributes])if(/^on/i.test(a.name)||['srcset','formaction','action','ping'].includes(a.name))e.removeAttribute(a.name);if(e.hasAttribute('style'))e.setAttribute('style',await this.css(e.getAttribute('style'),path));}
 for(const e of [...doc.querySelectorAll('link')]){if(e.rel==='stylesheet'){const p=LocalEpub.path(path,e.getAttribute('href'));const f=p&&this.zip.file(p);if(f){const style=doc.createElement('style');style.textContent=await this.css(await f.async('string'),p);e.replaceWith(style)}else e.remove()}else e.remove()}
 for(const e of doc.querySelectorAll('style'))e.textContent=await this.css(e.textContent,path);
 for(const e of doc.querySelectorAll('img,image')){const attr=e.tagName.toLowerCase()==='img'?'src':e.hasAttribute('href')?'href':'xlink:href';e.setAttribute(attr,await this.resource(LocalEpub.path(path,scan||e.getAttribute(attr)||'')))}
 for(const e of doc.querySelectorAll('a')){e.removeAttribute('href');e.removeAttribute('target')}
 const security=doc.createElement('meta');security.httpEquiv='Content-Security-Policy';security.content="default-src 'none'; img-src blob: data:; style-src 'unsafe-inline'; font-src blob: data:; script-src 'none'; connect-src 'none'; form-action 'none'";doc.head.prepend(security);const style=doc.createElement('style');style.textContent='html{background:#fffdf8}body{margin:28px;color:#30352e;font-size:20px;line-height:1.9;overflow-wrap:break-word}img,svg{max-width:100%;height:auto}*{-webkit-text-size-adjust:100%}';doc.head.append(style);
 this.text=[];this.images=[];await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(L_epub_js.t("EPUB 본문 표시 시간이 초과되었습니다."))),15000);this.frame.onload=()=>{clearTimeout(timer);resolve()};this.frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML});if(!this.background){this.frame.hidden=false;canvas.hidden=true;}const d=this.frame.contentDocument,w=this.frame.contentWindow;
 for(const e of d.querySelectorAll('body,body *')){const c=w.getComputedStyle(e);this.text.push({e,color:c.color,fill:c.fill,stroke:c.stroke,dec:c.textDecorationColor,style:e.getAttribute('style')})}
 await Promise.all([...d.querySelectorAll('img,image')].map(async element=>{const svg=element.localName==='image';const attr=svg?(element.hasAttribute('href')?'href':'xlink:href'):'src';const src=element.getAttribute(attr);if(!src)return;const im=new Image();im.src=src;await new Promise(r=>{if(im.complete)r();else im.onload=im.onerror=r});if(!im.naturalWidth)return;try{const c=document.createElement('canvas'),s=Math.min(1,2400/Math.max(im.naturalWidth,im.naturalHeight));c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,c.width,c.height);const raw=x.getImageData(0,0,c.width,c.height);this.images.push({element,attr,c,x,raw,src})}catch{}}));this.paint(sheetOriginalActive(),sessionSensitivities);this.size(zoom)}
 red(color,level){return SheetColors.css(color,sheetColors,level)}
 paint(hide,level){for(const t of this.text){if(t.style===null)t.e.removeAttribute('style');else t.e.setAttribute('style',t.style);if(hide){if(this.red(t.color,level)){t.e.style.setProperty('color','transparent','important');t.e.style.setProperty('-webkit-text-fill-color','transparent','important');t.e.style.setProperty('text-shadow','none','important')}for(const [prop,c]of [['fill',t.fill],['stroke',t.stroke],['text-decoration-color',t.dec]])if(this.red(c,level))t.e.style.setProperty(prop,'transparent','important')}}for(const t of this.images){if(hide){t.x.putImageData(mask(new ImageData(new Uint8ClampedArray(t.raw.data),t.raw.width,t.raw.height),level),0,0);t.element.setAttribute(t.attr,t.c.toDataURL())}else t.element.setAttribute(t.attr,t.src)}globalThis.ImageReadability?.applyBook(this)}
 size(z){this.frame.style.width=Math.round(Math.max(120,$('viewport').clientWidth/(viewCount===2&&page<total?2:1))*z)+'px';this.frame.style.height=$('viewport').clientHeight+'px'}
 destroy(){this.frame.remove();this.releaseResources();if(!this.background)canvas.hidden=false}
}
