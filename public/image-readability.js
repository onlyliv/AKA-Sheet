/* Display-only sharpening. Never alter raw pixels, book URLs, OCR or saved annotations. */
(function(root){
 const t=s=>root.I18n?.t(s)??s,NS='http://www.w3.org/2000/svg';
 let enabled=AppSettings.read().imageSharpen;
 // Only the outer document filters the rendered page. No pixel readback or EPUB mutation.
 // Pairwise channel differences are centered at .5. The V transfer gives
 // absolute differences, whose sum is twice the channel range.
 const neutralFilter=`<filter id="aka-book-neutral" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
  <feColorMatrix in="SourceGraphic" values=".5 -.5 0 0 .5  0 .5 -.5 0 .5  -.5 0 .5 0 .5  0 0 0 0 1"/>
  <feComponentTransfer>
   <feFuncR type="table" tableValues="1 0 1"/>
   <feFuncG type="table" tableValues="1 0 1"/>
   <feFuncB type="table" tableValues="1 0 1"/>
  </feComponentTransfer>
  <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -12 -12 -12 0 2" result="neutral"/>
  <feColorMatrix in="SourceGraphic" values="-.170 -.569 -.057 0 .910  -.166 -.559 -.055 0 .910  -.168 -.564 -.056 0 .910  0 0 0 1 0" result="reversed"/>
  <feComposite in="reversed" in2="neutral" operator="in" result="ink"/>
  <feComposite in="ink" in2="SourceGraphic" operator="over"/>
 </filter>`;
 function refreshInversion(){
  const control=document.getElementById('invertBook');
  const dark=document.documentElement.dataset.appearance==='dark';
  const selected=AppSettings.read().invertBook===true;
  control.disabled=!dark;
  control.checked=selected;
  const inverted=dark&&selected;
  const changed=root.ImageReadability?.inverted!==inverted;
  document.documentElement.classList.toggle('invert-book',inverted);
  if(root.ImageReadability){
   root.ImageReadability.inverted=inverted;
   if(changed){root.Notes?.refreshInk?.();root.DrawingMode?.render?.()}
  }
 }
 function changeInversion(event){
  try{
   const settings=AppSettings.read();
   settings.invertBook=event.target.checked;
   AppSettings.write(settings);
  }catch{SettingsUI.toast(t('책 색상 반전 설정을 저장하지 못했습니다.'))}
  refreshInversion();
 }
 function install(doc){if(doc.getElementById('aka-readability-defs'))return;
  const svg=doc.createElementNS(NS,'svg');svg.id='aka-readability-defs';svg.setAttribute('aria-hidden','true');svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none';
  svg.innerHTML='<defs><filter id="aka-reading-sharp" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feConvolveMatrix order="3" kernelMatrix="0 -0.12 0 -0.12 1.48 -0.12 0 -0.12 0" divisor="1" edgeMode="duplicate" preserveAlpha="true"/><feComponentTransfer><feFuncR type="linear" slope="1.04" intercept="-0.02"/><feFuncG type="linear" slope="1.04" intercept="-0.02"/><feFuncB type="linear" slope="1.04" intercept="-0.02"/></feComponentTransfer></filter>'+(doc===root.document?neutralFilter:'')+'</defs>';
  const style=doc.createElement('style');style.textContent='.aka-reading-sharpen{filter:url("#aka-reading-sharp") !important}';doc.head.append(style);doc.body.append(svg);
 }
 function applyBook(book){const doc=book?.frame?.contentDocument;if(!doc?.body)return;install(doc);for(const im of book.images||[])im.element.classList.toggle('aka-reading-sharpen',enabled)}
 function refresh(){refreshInversion();document.getElementById('page')?.classList.toggle('aka-reading-sharpen',enabled);for(const id of ['imageSharpenMenu','imageSharpenSetting']){const e=document.getElementById(id);if(e){if(e.type==='checkbox')e.checked=enabled;else e.setAttribute('aria-pressed',String(enabled))}}if(typeof epub!=='undefined'){applyBook(epub);applyBook(epubSecond)}}
 function set(value){try{const s=AppSettings.read();s.imageSharpen=!!value;AppSettings.write(s);enabled=!!value;refresh()}catch{SettingsUI.toast(t('화면 설정을 저장하지 못했습니다. 현재 화면에는 적용했습니다.'))}}
 install(document);document.getElementById('imageSharpenMenu').onclick=()=>set(!enabled);document.getElementById('imageSharpenSetting').onchange=e=>set(e.target.checked);
 document.getElementById('invertBook').onchange=changeInversion;
 root.ImageReadability={refreshInversion,refresh,applyBook,enabled:()=>enabled};refresh();
})(globalThis);
