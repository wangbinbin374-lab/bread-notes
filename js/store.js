// 数据层：配方/记录/价格存 localStorage，照片存 IndexedDB
(function(){
const KEY='breadnotes.v1';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const C=window.BreadCalc;const {isFlour,waterRatio,norm}=C;
function defaults(){
  return {recipes:[],bakes:[],stories:[],prices:(window.DEFAULT_PRICES||[]).map(([name,price,size,unit])=>({id:uid(),name,price,size,unit:unit||'g'})),settings:{theme:'#c8873a',mode:'auto'}};
}
const safeId=v=>{const s=String(v==null?'':v).replace(/[^\w-]/g,'');return s||uid()};
// 清洗数据：旧数据保持兼容（缺 unit = 克），非法值归零，id 只允许安全字符
function sanitize(d){d=d&&typeof d==='object'?d:{};const out=Object.assign(defaults(),d);
  out.recipes=(Array.isArray(out.recipes)?out.recipes:[]).filter(r=>r&&typeof r==='object').map(r=>Object.assign({},r,{id:safeId(r.id),cover:String(r.cover||'').replace(/[^\w-]/g,''),scanPhoto:String(r.scanPhoto||'').replace(/[^\w-]/g,''),name:String(r.name||'未命名配方'),
    ingredients:(Array.isArray(r.ingredients)?r.ingredients:[]).filter(i=>i&&typeof i==='object').map(i=>Object.assign({},i,{name:String(i.name||''),grams:Math.max(0,+i.grams||0),isFlour:!!i.isFlour}))}));
  out.bakes=(Array.isArray(out.bakes)?out.bakes:[]).filter(b=>b&&typeof b==='object').map(b=>Object.assign({},b,{id:safeId(b.id),recipeId:b.recipeId==null?b.recipeId:String(b.recipeId).replace(/[^\w-]/g,''),cost:Number.isFinite(+b.cost)?Math.max(0,+b.cost):0,photos:(Array.isArray(b.photos)?b.photos:[]).map(x=>String(x).replace(/[^\w-]/g,'')).filter(Boolean)}));
  out.prices=(Array.isArray(out.prices)?out.prices:[]).filter(p=>p&&typeof p==='object').map(p=>Object.assign({},p,{id:safeId(p.id),name:String(p.name||''),price:Math.max(0,+p.price||0),size:Math.max(0,+p.size||0),unit:['g','kg','ml','L','pc'].includes(p.unit)?p.unit:'g'}));
  out.settings=Object.assign({theme:'#c8873a',mode:'auto'},out.settings);if(!/^#[0-9a-f]{6}$/i.test(out.settings.theme))out.settings.theme='#c8873a';if(!['auto','light','dark'].includes(out.settings.mode))out.settings.mode='auto';
  const photoId=value=>String(value||'').replace(/[^\w-]/g,'');
  out.stories=(Array.isArray(out.stories)?out.stories:[]).filter(s=>s&&typeof s==='object').map(s=>({
    id:safeId(s.id), title:String(s.title||'未命名记录').slice(0,40),
    date:/^\d{4}-\d{2}-\d{2}$/.test(s.date)?s.date:'',
    cover:photoId(s.cover), ingredients:String(s.ingredients||'').slice(0,240),
    servings:String(s.servings||'').slice(0,24), duration:String(s.duration||'').slice(0,24),
    seasoning:String(s.seasoning||'').slice(0,240), tips:String(s.tips||'').slice(0,240),
    fit:s.fit==='contain'?'contain':'cover', revision:Math.max(0,Number(s.revision)||0),
    steps:(Array.isArray(s.steps)?s.steps:[]).filter(step=>step&&photoId(step.photo))
      .map(step=>({photo:photoId(step.photo), note:String(step.note||'').slice(0,200)}))
  })).filter(s=>s.steps.length);
  return out}
let S;
try{S=sanitize(JSON.parse(localStorage.getItem(KEY))||defaults())}catch(e){S=defaults()}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));return true}catch(e){window.dispatchEvent(new CustomEvent('bn-save-error',{detail:e}));return false}};

// ---- IndexedDB photos ----
let dbp=null;
function db(){
  if(dbp) return dbp;
  dbp=new Promise((resolve,reject)=>{
    const request=indexedDB.open('breadnotes',2);
    request.onupgradeneeded=()=>{
      const database=request.result;
      if(!database.objectStoreNames.contains('photos')) database.createObjectStore('photos');
      const stories=database.createObjectStore('stories',{keyPath:'id'});
      database.createObjectStore('drafts',{keyPath:'id'});
      for(const story of S.stories) stories.put(story);
    };
    request.onsuccess=()=>{
      request.result.onversionchange=()=>{request.result.close();dbp=null};
      resolve(request.result);
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('请关闭旧版页面后重试'));
  });
  dbp.catch(()=>{dbp=null});
  return dbp;
}
async function transaction(names,mode,work){
  const database=await db();
  return new Promise((resolve,reject)=>{
    const transaction=database.transaction(names,mode);
    const stores=Object.fromEntries(names.map(name=>[name,transaction.objectStore(name)]));
    let result;
    transaction.oncomplete=()=>resolve(typeof result==='function'?result():result?.result);
    transaction.onabort=()=>reject(transaction.error||new Error('本地写入已取消'));
    try{result=work(stores,transaction)}catch(error){transaction.abort();reject(error)}
  });
}
const encodePhoto=async blob=>({bytes:await blob.arrayBuffer(),type:blob.type});
const storyPhotos=story=>[story.cover,...story.steps.map(step=>step.photo)].filter(Boolean);
const Stories={
  list:()=>transaction(['stories'],'readonly',({stories})=>stories.getAll()),
  get:id=>transaction(['stories'],'readonly',({stories})=>stories.get(id)),
  drafts:()=>transaction(['drafts'],'readonly',({drafts})=>drafts.getAll()),
  draft:id=>transaction(['drafts'],'readonly',({drafts})=>drafts.get(id)),
  putDraft:draft=>transaction(['drafts'],'readwrite',({drafts})=>drafts.put(draft)),
  discard:id=>transaction(['drafts'],'readwrite',({drafts})=>drafts.delete(id)),
  change:(record, assets, remove=false)=>transaction(['stories','drafts','photos'],'readwrite',({stories,drafts,photos},tx)=>{
    const request=stories.get(record.id);
    let conflict=false;
    request.onsuccess=()=>{
      const previous=request.result;
      if((previous?.revision??null)!==(record.revision??null)){
        conflict=true;
        return;
      }
      if(remove) stories.delete(record.id);
      else {
        for(const [id,asset] of assets) photos.put(asset,id);
        stories.put({...record,revision:(record.revision??0)+1,updated:Date.now()});
        drafts.delete(record.id);
      }
      if(previous){
        const retained=new Set(remove?[]:storyPhotos(record));
        const legacy=new Set([...S.recipes.flatMap(r=>[r.cover,r.scanPhoto]),...S.bakes.flatMap(b=>b.photos)]);
        const others=stories.getAll();
        others.onsuccess=()=>{
          for(const story of others.result) storyPhotos(story).forEach(id=>retained.add(id));
          for(const id of storyPhotos(previous)) if(!retained.has(id)&&!legacy.has(id)) photos.delete(id);
        };
      }
    };
    return ()=>!conflict;
  })
};
async function backupSnapshot(){
  return transaction(['photos','stories'],'readonly',({photos,stories})=>{
    const records=stories.getAll(), keys=photos.getAllKeys(), values=photos.getAll();
    return ()=>({stories:records.result,photos:Object.fromEntries(keys.result.map((id,i)=>[id,asPhoto(values.result[i])]))});
  });
}
async function restore(data, blobs){
  const next=sanitize(data);
  const required=[...next.stories.flatMap(storyPhotos),...next.recipes.flatMap(r=>[r.cover,r.scanPhoto]),...next.bakes.flatMap(b=>b.photos)].filter(Boolean);
  if(required.some(id=>!blobs.has(id))) throw new Error('备份缺少记录引用的照片');
  if(new Set(next.stories.map(story=>story.id)).size!==next.stories.length) throw new Error('备份包含重复记录');
  const assets=await Promise.all([...blobs].map(async ([id,blob])=>[id,await encodePhoto(blob)]));
  const old=localStorage.getItem(KEY);
  const records=next.stories;
  next.stories=[];
  await transaction(['photos','stories','drafts'],'readwrite',({photos,stories,drafts},tx)=>{
    // Wait for IndexedDB writes before replacing the legacy metadata.
    tx.addEventListener('abort',()=>{
      if(old===null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY,old);
    },{once:true});
    photos.clear();stories.clear();drafts.clear();
    for(const [id,asset] of assets) photos.put(asset,id);
    for(const story of records) stories.put(story);
    const ready=stories.count();
    ready.onsuccess=()=>{
      try{localStorage.setItem(KEY,JSON.stringify(next))}catch{tx.abort()}
    };
  });
  Object.assign(S,next);
  for(const id of Object.keys(urlCache)) releasePhoto(id);
}
async function tx(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('photos',mode);const st=t.objectStore('photos');const r=fn(st);t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(r?.error||t.error||new Error('照片存储失败'));t.onabort=()=>rej(t.error||new Error('abort'))})}
const asPhoto=value=>value?.bytes instanceof ArrayBuffer?new Blob([value.bytes],{type:value.type}):value;
async function putPhoto(id,blob){
  const value={bytes:await blob.arrayBuffer(),type:blob.type};
  await tx('readwrite',s=>s.put(value,id));
  return id;
}
const Photos={
  put:blob=>putPhoto('p_'+uid(),blob),
  putWithId:putPhoto,
  get:async id=>asPhoto(await tx('readonly',s=>s.get(id))),
  del:async id=>{await tx('readwrite',s=>s.delete(id));releasePhoto(id)},
  all:async()=>{const d=await db();return new Promise((res,rej)=>{const out={};const t=d.transaction('photos');const c=t.objectStore('photos').openCursor();c.onsuccess=()=>{const cur=c.result;if(cur){out[cur.key]=asPhoto(cur.value);cur.continue()}else res(out)};c.onerror=()=>rej(c.error)})},
  clear:()=>tx('readwrite',s=>s.clear())
};
const urlCache={};
function releasePhoto(id){if(urlCache[id]) URL.revokeObjectURL(urlCache[id]);delete urlCache[id]}
async function photoURL(id){if(!id)return'';if(urlCache[id])return urlCache[id];try{const b=await Photos.get(id);if(!b)return'';return urlCache[id]=URL.createObjectURL(b)}catch(e){return''}}
async function compress(file,max=1280,q=0.82){
  const url=URL.createObjectURL(file);
  const img=new Image(),canvas=document.createElement('canvas');
  try{
    await new Promise((resolve,reject)=>{
      img.onload=resolve;img.onerror=()=>reject(new Error('图片无法读取'));img.src=url;
    });
    const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',q));
  }finally{
    img.removeAttribute('src');URL.revokeObjectURL(url);
    canvas.width=canvas.height=1;
  }
}

// ---- prices & calc（纯函数见 calc.js）----
const findPrice=name=>C.findPrice(S.prices,name);
const perGram=name=>C.perGram(S.prices,name);
const calc=(recipe,scale=1)=>C.calc(recipe,scale,S.prices);
const parseIngredients=C.parseIngredients;
window.Store={S,save,uid,sanitize,safeId,Photos,Stories,encodePhoto,asPhoto,backupSnapshot,restore,releasePhoto,photoURL,compress,isFlour,waterRatio,findPrice,perGram,calc,parseIngredients,
  reset(){localStorage.removeItem(KEY)},
  replace(data){Object.keys(S).forEach(k=>delete S[k]);Object.assign(S,sanitize(data));save()}};
})();
