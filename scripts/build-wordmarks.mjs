// Inline trusted glyph paths so the very first paint needs no network or font.
import {readFile,writeFile} from 'node:fs/promises';
const read = path => readFile(path,'utf8');
const code = await read('scripts/wordmark.js');
const rows = [...code.matchAll(/\['((?:ja|en)\/[^']+\.svg)', '[^']+', \d+, \d+\]/g)];
if (rows.length !== 24) throw Error('Expected 24 wordmarks');
let inline = code;
for(const [row,file] of rows){
  const svg=await read('public/wordmarks/'+file);
  const d=svg.match(/ d='([MLQCZ0-9. -]+)'/)?.[1];
  if(!d) throw Error('Invalid wordmark: '+file);
  inline=inline.replace(row,row.slice(0,-1)+', '+JSON.stringify(d)+']');
}
const html=await read('public/index.html');
const result=html.replace(/<script id="initialWordmark">[\s\S]*?<\/script>/,()=>'<script id="initialWordmark">\n'+inline+'</script>');
if(!result.includes(inline)) throw Error('Missing wordmark slot');
if(result!==html) await writeFile('public/index.html',result);
