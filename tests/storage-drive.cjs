const assert=require('node:assert/strict'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto');
(async()=>{const {createEngine}=await import('../server/sync-engine.mjs'),{createSyncService}=await import('../server/sync-service.mjs'),S=createEngine(),db=new DatabaseSync(':memory:');for(const f of ['0000_drive_credentials','0001_sync_v2'])db.exec(fs.readFileSync('drizzle/'+f+'.sql','utf8'));const DB={prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)||null},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}}},async all(){return {results:db.prepare(sql).all(...args)}}}}}}};
let clock=Date.now(),serial=0,calls=0,failDelete=false,failWrite=false;const originalNow=Date.now;Date.now=()=>clock;const files=new Map(),digest=async s=>crypto.createHash('sha256').update(s).digest('hex');class Failure extends Error{constructor(status,message){super(message);this.status=status}}const body=async r=>r.text(),object=async r=>r.json(),json=(v,status=200)=>Response.json(v,{status});const google=async(env,row,url,opt={})=>{calls++;const u=new URL(url),id=u.pathname.split('/').at(-1);if(opt.method==='DELETE'){if(failDelete){failDelete=false;throw Error('delete interrupted')}files.delete(id);return new Response(null,{status:204})}if(u.pathname.includes('/upload/')){if(failWrite)throw Error('network fail');const boundary=opt.headers['Content-Type'].split('boundary=')[1],parts=opt.body.split('--'+boundary),metadata=JSON.parse(parts[1].split('\r\n\r\n')[1].trim()),text=parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/,'');let file;if(opt.method==='PATCH'){file=files.get(id);assert(file,'update must not create missing file')}else{file={id:'f'+(++serial)};files.set(file.id,file)}Object.assign(file,{text,appProperties:metadata.appProperties,size:Buffer.byteLength(text),modifiedTime:new Date(clock).toISOString()});return Response.json({id:file.id})}if(u.searchParams.get('alt')==='media'){assert(files.has(id),'read existing file');return new Response(files.get(id).text)}return Response.json({files:[...files.values()].map(({text,...file})=>file)})};
const service=createSyncService({S,google,digest,json,Failure,body,object}),env={DB,GOOGLE_CLIENT_ID:'test'},row={subject:'same-account'},run=(path,data={})=>service(new Request('https://beta.example/'+path,{method:'POST',body:JSON.stringify(data)}),env,row,path),data=async(path,input)=> (await run(path,input)).json();
try{
 await data('manifest',{force:true});clock+=300001;
 const value={id:'n',book:'file-v1:sample',text:'메모',extra:Array.from({length:600},()=>crypto.randomBytes(6000).toString('hex'))};
 const op={id:'test1',group:'notes',entity:'n',time:1,parents:[],value};
 const text=await S.encode([op]);
 const batch={device:'device-a',batch:'b1',seq:1,text,hash:await digest(text)};
 const accepted=await data('push',batch);assert(accepted.accepted);
 assert.equal(await service.readText(env,row,accepted.file.id),text);
 clock+=86400001;await data('maintain');
 const m=(await data('manifest')).manifest,main=m.snapshot;
 assert(main.parts.length>0);
 const decoded=await S.decode(await service.readText(env,row,main.id));
 assert.deepEqual(decoded,[op]);
 const child=files.get(main.parts[0]),old=child.text;
 child.text='corrupt';await assert.rejects(service.readText(env,row,main.id));child.text=old;
 console.log('Verified Drive checkpoint parts:',main.parts.length+1);
}finally{Date.now=originalNow}
})().catch(e=>{console.error(e.message.slice(0,150),e.stack.slice(-380));process.exitCode=1})
