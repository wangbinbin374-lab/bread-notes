const STORY_THEMES = {
  cream: {name:'法式食谱',colors:['#f8f1e5','#fffdf7','#35251d','#a5532c','#f1e1c8'],motif:'editorial',radius:4,serif:true},
  sage: {name:'田园食记',colors:['#eff2e5','#fffef7','#26382b','#567248','#dce7ce'],motif:'garden',radius:28},
  rose: {name:'甜心手账',colors:['#fff0f4','#fffafd','#432635','#b74473','#f8dce7'],motif:'scrapbook',radius:14},
  ink: {name:'黑金画报',colors:['#171a20','#23262e','#fff4e5','#dfb66f','#32343c'],motif:'luxury',radius:0,serif:true},
  citrus: {name:'复古餐厅',colors:['#fff3cf','#fffaf0','#3a2c1f','#ab3528','#fbd983'],motif:'diner',radius:8},
  blue: {name:'清透画报',colors:['#eaf3f9','#ffffff','#203248','#315f91','#d8e6f7'],motif:'modern',radius:30},
  paper: {name:'日式料理',colors:['#f7f5ef','#fffefa','#302c27','#a64436','#e9e4d9'],motif:'japanese',radius:0,serif:true},
  film: {name:'电影胶片',colors:['#292827','#f3ebd9','#332c25','#c88b48','#ded0b8'],motif:'film',radius:0}
};
const STORY_LAYOUTS = {auto:'跟随主题', grid:'九宫格', wide:'双栏图文', journal:'单栏日记'};
const STORY_COMPOSITIONS = {
  cream:{name:'中式食谱',hero:'side',steps:'list'},
  sage:{name:'森林手账',hero:'split',steps:'grid'},
  rose:{name:'水彩手账',hero:'split',steps:'notes'},
  ink:{name:'主厨杂志',hero:'side',steps:'list'},
  citrus:{name:'厨房实拍',hero:'full',steps:'overlay'},
  blue:{name:'图解料理',hero:'side',steps:'notes'},
  paper:{name:'食谱笔记',hero:'split',steps:'timeline'},
  film:{name:'写真食记',hero:'full',steps:'mosaic'}
};
for(const [key,composition] of Object.entries(STORY_COMPOSITIONS)){
  STORY_THEMES[key].name=composition.name;
}

function registerStories({route, view, setHeader, toast, esc, today}) {
  const {Stories, compress, photoURL, encodePhoto, asPhoto, uid} = Store;
  const base = '#/stories';
  const pageSize = 9;
  const fields = {title:'标题',date:'日期',ingredients:'食材与用量',seasoning:'调味',servings:'份量',duration:'耗时',tips:'小贴士'};
  const photoIds = record => [record.cover,...record.steps.map(step=>step.photo)].filter(Boolean);
  function screen(title, action, draw) {
    setHeader(title,false,action);
    const root=document.createElement('section');
    root.className='story-detail';
    view.append(root);
    draw(root).catch(error=>{
      if(root.isConnected) root.textContent=error.message||'读取记录失败，请重新打开';
    });
  }

  route(/^\/stories$/,()=>screen('步骤记录','<a class="btn" href="#/stories/new">＋ 新建</a>',async root=>{
    const [records,drafts]=await Promise.all([Stories.list(),Stories.drafts()]);
    records.sort((a,b)=>(b.updated||0)-(a.updated||0)||b.date.localeCompare(a.date));
    root.innerHTML='<input type="search" aria-label="按标题搜索" placeholder="按标题搜索"><div data-drafts></div><div data-records></div>';
    const draftList=root.querySelector('[data-drafts]');
    for(const draft of drafts){
      const row=document.createElement('div');
      row.className='card story-step-head';
      row.innerHTML=`<a href="${base}/edit/${draft.id}">继续草稿 · ${esc(draft.record.title||'未命名')}</a>
        <button type="button" class="btn ghost">丢弃</button>`;
      row.querySelector('button').onclick=async()=>{
        if(!confirm('丢弃这份草稿？')) return;
        try{await Stories.discard(draft.id);row.remove()}catch{toast('草稿删除失败')}
      };
      draftList.append(row);
    }
    const input=root.querySelector('input');
    const list=root.querySelector('[data-records]');
    function show(){
      const term=input.value.trim().toLowerCase();
      list.innerHTML=records.filter(record=>record.title.toLowerCase().includes(term)).map(record=>
        `<a class="card story-link" href="${base}/${record.id}"><span class="story-summary"><img alt="" hidden data-id="${record.cover||record.steps[0]?.photo||''}"><strong>${esc(record.title)}</strong></span><span class="muted">${esc(record.date)} · ${record.steps.length} 步</span></a>`
      ).join('')||'<p class="empty">没有匹配的步骤记录</p>';
      list.querySelectorAll('img').forEach(async img=>{
        const url=await photoURL(img.dataset.id);
        if(url&&img.isConnected){img.src=url;img.hidden=false}
      });
    }
    input.oninput=show;
    show();
  }));
  route(/^\/stories\/new$/,()=>location.replace(`${base}/edit/${uid()}`));
  route(/^\/stories\/edit\/([\w-]+)$/,id=>screen('编辑步骤记录','',root=>editor(root,id)));
  route(/^\/stories\/([\w-]+)$/,id=>screen('步骤记录','',async root=>{
    const record=await Stories.get(id);
    if(record) detail(root,record);
    else root.innerHTML='<a href="#/stories">‹ 全部步骤记录</a><p>这条记录已不存在。</p>';
  }));

  async function editor(root,id){
    const [saved,draft]=await Promise.all([Stories.get(id),Stories.draft(id)]);
    if(!root.isConnected) return;
    const record=draft?.record||saved||{id,date:today(),steps:[{photo:'',note:''}],fit:'contain'};
    const assets=new Map(draft?.assets||[]);
    root.innerHTML=`<a href="${base}">‹ 全部步骤记录</a><form class="story-form">
      <section class="card">${Object.entries(fields).map(([name,label])=>{
        const value=esc(record[name]);
        if(['ingredients','seasoning','tips'].includes(name)) return `<label>${label}（选填）<textarea name="${name}" maxlength="240">${value}</textarea></label>`;
        const required=name==='title'||name==='date';
        return `<label>${label}${required?'':'（选填）'}<input name="${name}" type="${name==='date'?'date':'text'}" maxlength="${name==='title'?40:24}" value="${value}" ${required?'required':''}></label>`;
      }).join('')}
        <div data-cover></div>
      </section>
      <p class="muted" role="status"></p>
      <div class="story-steps"></div>
      <button class="btn ghost" type="button" data-add>＋ 添加下一步</button>
      <button class="btn" type="submit">保存并生成长图</button>
    </form>`;
    const form=root.querySelector('form'), steps=root.querySelector('.story-steps'), status=root.querySelector('[role=status]');
    const pending=new Set();
    const urls=new Set();
    const observer=new MutationObserver(()=>{
      if(root.isConnected) return;
      for(const url of urls) URL.revokeObjectURL(url);
      observer.disconnect();
    });
    observer.observe(view,{childList:true});
    let writing=Promise.resolve();
    let saving=false;
    let generation=0;
    function remember(){
      const version=++generation;
      const snapshot=structuredClone(record);
      const images=[...assets];
      writing=writing.catch(()=>{}).then(()=>Stories.putDraft({id,record:snapshot,assets:images}));
      writing.then(()=>{
        if(version===generation&&!saving) status.textContent='已保存草稿';
      },()=>{
        if(version===generation) status.textContent='草稿写入失败，请保留页面并重试。';
      });
      return writing;
    }
    form.oninput=event=>{
      if(Object.hasOwn(fields,event.target.name)){
        record[event.target.name]=event.target.value;
        remember();
      }
    };
    function picker(container,label,item,key){
      container.innerHTML=`<div class="story-picker-label">${label}</div>
        <label class="story-picker"><input type="file" accept="image/*" aria-label="${label}">
          <img class="story-thumb" alt="" hidden><span class="story-picker-icon" aria-hidden="true">＋</span><span data-picker-text>添加照片</span>
        </label><button class="btn ghost" type="button" hidden>移除照片</button><p class="muted" aria-live="polite"></p>`;
      const input=container.querySelector('input'), img=container.querySelector('img'), remove=container.querySelector('button'), message=container.querySelector('p');
      let url='';
      async function preview(){
        const id=item[key];
        if(url){URL.revokeObjectURL(url);urls.delete(url);url=''}
        img.hidden=true;
        remove.hidden=!id;
        container.querySelector('[data-picker-text]').textContent=id?'更换照片':'添加照片';
        if(!id) return;
        const local=assets.get(id);
        const source=local?URL.createObjectURL(asPhoto(local)):await photoURL(id);
        if(!container.isConnected||id!==item[key]){
          if(local) URL.revokeObjectURL(source);
          return;
        }
        if(local){url=source;urls.add(url)}
        if(source){img.src=source;img.hidden=false}
        else message.textContent='照片缺失，请重新选图。';
      }
      input.onchange=()=>{
        const file=input.files[0];
        if(!file) return;
        input.value='';
        input.disabled=true;
        message.textContent='正在处理照片…';
        const job=(async()=>{
          try{
            const blob=await compress(file);
            if(!blob) throw new Error();
            const asset=await encodePhoto(blob);
            if(container.closest('.story-card')&&!record.steps.includes(item)) return;
            assets.delete(item[key]);
            item[key]='p_'+uid();
            assets.set(item[key],asset);
            message.textContent='';
            await preview();
            remember();
          }catch{message.textContent='无法读取照片，请换一张照片或使用截图。'}
          finally{input.disabled=false}
        })();
        pending.add(job);
        job.finally(()=>pending.delete(job));
      };
      remove.onclick=()=>{
        assets.delete(item[key]);
        item[key]='';
        message.textContent='';
        preview();
        remember();
      };
      preview();
    }
    picker(root.querySelector('[data-cover]'),'成品封面（选填）',record,'cover');
    function updateNumbers(){
      [...steps.children].forEach((card,i)=>{
        card.querySelector('strong').textContent=`第 ${i+1} 步`;
        card.querySelector('[data-up]').disabled=i===0;
        card.querySelector('[data-down]').disabled=i===steps.children.length-1;
      });
    }
    function cardFor(step,before=null){
      const card=document.createElement('section');
      card.className='card story-card';
      card.innerHTML=`<div class="story-step-head"><strong></strong><div class="story-controls">
        <button type="button" class="btn ghost" data-up>上移</button><button type="button" class="btn ghost" data-down>下移</button>
        <button type="button" class="btn ghost" data-insert>插入下一步</button><button type="button" class="btn ghost" data-remove>移除步骤</button></div></div>
        <div data-photo></div><label>操作说明<textarea maxlength="200" rows="3" required>${esc(step.note)}</textarea></label>`;
      steps.insertBefore(card,before);
      picker(card.querySelector('[data-photo]'),'步骤照片',step,'photo');
      card.querySelector('textarea').oninput=event=>{step.note=event.target.value;remember()};
      function move(offset){
        const i=record.steps.indexOf(step);
        const target=steps.children[i+offset];
        if(!target) return;
        record.steps.splice(i,1);
        record.steps.splice(i+offset,0,step);
        steps.insertBefore(card,offset<0?target:target.nextSibling);
        updateNumbers();
        remember();
      }
      card.querySelector('[data-up]').onclick=()=>move(-1);
      card.querySelector('[data-down]').onclick=()=>move(1);
      card.querySelector('[data-insert]').onclick=()=>add(record.steps.indexOf(step)+1,card.nextSibling);
      card.querySelector('[data-remove]').onclick=()=>{
        if(record.steps.length===1){toast('请保留至少一个步骤');return}
        record.steps.splice(record.steps.indexOf(step),1);
        assets.delete(step.photo);
        card.remove();
        updateNumbers();
        remember();
      };
      return card;
    }
    function add(index,before=null){
      const step={photo:'',note:''};
      record.steps.splice(index,0,step);
      const card=cardFor(step,before);
      updateNumbers();
      remember();
      card.scrollIntoView({block:'nearest'});
    }
    record.steps.forEach(step=>cardFor(step));
    updateNumbers();
    root.querySelector('[data-add]').onclick=()=>add(record.steps.length);
    form.onsubmit=async event=>{
      event.preventDefault();
      if(saving) return;
      saving=true;
      form.inert=true;
      status.textContent='正在保存…';
      try{
        await Promise.all(pending);
        const missing=record.steps.findIndex(step=>!step.photo||!step.note.trim());
        if(!record.title.trim()||missing>=0){
          status.textContent=missing>=0?`请补齐第 ${missing+1} 步的照片和说明。`:'请填写标题。';
          return;
        }
        try{await writing}catch{}
        const keep=new Set(photoIds(record));
        const result=await Stories.change({...record,title:record.title.trim()},[...assets].filter(([id])=>keep.has(id)));
        if(!result){status.textContent='这条记录已在其他页面修改或删除。你的草稿仍可从列表打开。';return}
        if(root.isConnected) location.replace(`${base}/${id}?poster=1`);
      }catch(error){status.textContent=error.message||'保存失败，请检查本机存储后重试。'}
      finally{saving=false;form.inert=false}
    };
  }

  function detail(root,record) {
    root.innerHTML=`<a href="${base}">‹ 全部步骤记录</a>
      <section class="card story-export" aria-label="长图导出">
        <fieldset class="story-theme-picker"><legend>成图主题</legend>
          <div class="story-theme-grid">${Object.entries(STORY_THEMES).map(([key,theme])=>`<button type="button" class="story-theme-choice" data-theme-choice="${key}" aria-pressed="${key==='cream'}">
            <span class="story-theme-mini motif-${theme.motif} composition-${STORY_COMPOSITIONS[key].hero} steps-${STORY_COMPOSITIONS[key].steps}" style="${['bg','card','ink','accent','tint'].map((part,i)=>'--mini-'+part+':'+theme.colors[i]).join(';')}"><i></i><b></b><em></em><span></span><span></span><span></span></span>
            <span>${theme.name}</span>
          </button>`).join('')}</div>
        </fieldset>
        <div class="story-export-options">
          <label>版式<select data-layout>${Object.entries(STORY_LAYOUTS).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
          <label>照片<select data-fit><option value="contain">显示整张</option><option value="cover">填满画面</option></select></label>
        </div>
        <div class="story-controls"><button type="button" class="btn ghost" data-subject hidden>抠出封面主体</button><button class="btn ghost" data-prev>上一页</button><button class="btn ghost" data-next>下一页</button></div>
        <div role="status" data-subject-status></div>
        <button class="btn" data-generate>生成长图</button>
        <p role="status" data-poster-status></p><div class="story-poster"></div>
        <div class="story-controls"><button class="btn" data-album hidden>存到相册</button><a class="btn ghost" data-download hidden>下载 PNG 文件</a></div>
      </section>
      <article class="card">
        <h2>${esc(record.title)}</h2><p class="muted">${esc(record.date)}</p>
        <div data-cover></div>
        ${Object.entries(fields).filter(([key])=>!['title','date'].includes(key)&&record[key]).map(([key,label])=>`<h3>${label}</h3><p class="story-text">${esc(record[key])}</p>`).join('')}
      </article>
      <div class="story-controls"><a class="btn" href="${base}/edit/${record.id}">编辑记录</a><button class="btn ghost" data-delete>删除记录</button></div>
      <ol class="story-readable">${record.steps.map((step,i)=>`<li class="card"><strong>第 ${i+1} 步</strong><div data-step></div><p class="story-text">${esc(step.note)}</p></li>`).join('')}</ol>
      <dialog class="story-album"><div><button class="btn" type="button">关闭</button><p>长按下面的图片，选择「存储到照片」。</p></div><img alt="可长按保存的长图"></dialog>
      <dialog class="story-lightbox"><button class="btn" type="button">关闭大图</button><img alt=""></dialog>`;
    const dialog=root.querySelector('.story-lightbox');
    dialog.querySelector('button').onclick=()=>dialog.close();
    async function display(container,id,label){
      if(!id) return;
      const url=await photoURL(id);
      if(!root.isConnected) return;
      if(!url){container.textContent='照片缺失，可在编辑记录中补图。';return}
      const button=document.createElement('button');
      button.type='button';
      button.className='story-photo-button';
      button.setAttribute('aria-label',`查看${label}大图`);
      const img=new Image();
      img.alt=label;img.loading='lazy';img.src=url;
      img.onerror=()=>{container.textContent='照片无法读取，可在编辑记录中换图。'};
      button.append(img);
      button.onclick=()=>{dialog.querySelector('img').src=url;dialog.querySelector('img').alt=label;dialog.showModal()};
      container.append(button);
    }
    display(root.querySelector('[data-cover]'),record.cover,'成品封面');
    root.querySelectorAll('[data-step]').forEach((node,i)=>display(node,record.steps[i].photo,`第 ${i+1} 步`));
    root.querySelector('[data-delete]').onclick=async()=>{
      if(!confirm('删除这条步骤记录？')) return;
      try{
        if(await Stories.change(record,[],true)) location.replace(base);
        else toast('记录已变化，请刷新后重试');
      }catch{toast('删除失败，请重试')}
    };

    const count=Math.ceil(record.steps.length/pageSize);
    const status=root.querySelector('[data-poster-status]');
    const download=root.querySelector('[data-download]'), album=root.querySelector('[data-album]');
    const albumDialog=root.querySelector('.story-album');
    const albumImage=albumDialog.querySelector('img');
    albumDialog.querySelector('button').onclick=()=>albumDialog.close();
    const layout=root.querySelector('[data-layout]'), fit=root.querySelector('[data-fit]');
    let selectedTheme='cream';
    try {
      const previous=localStorage.getItem('breadnotes.story-theme');
      if(STORY_THEMES[previous]) selectedTheme=previous;
    } catch {}
    const choices=[...root.querySelectorAll('[data-theme-choice]')];
    function selectTheme(key) {
      selectedTheme=key;
      choices.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeChoice===key)));
    }
    selectTheme(selectedTheme);
    choices.forEach(button=>button.onclick=()=>{
      selectTheme(button.dataset.themeChoice);
      try{localStorage.setItem('breadnotes.story-theme',selectedTheme)}catch{}
      renderPoster(current);
    });
    const poster=root.querySelector('.story-poster');
    const generate=root.querySelector('[data-generate]');
    const prev=root.querySelector('[data-prev]'), next=root.querySelector('[data-next]');
    let current=0, version=0, url='';
    let subject=null, useSubject=false, subjectTask=null;
    const subjectButton=root.querySelector('[data-subject]');
    const subjectStatus=root.querySelector('[data-subject-status]');
    subjectButton.onclick=async()=>{
      if(subjectTask){
        subjectTask.abort();
        return;
      }
      if(subject){
        useSubject=!useSubject;
        subjectButton.textContent=useSubject?'恢复原图':'使用抠图';
        renderPoster(current);
        return;
      }
      const task=new AbortController();
      subjectTask=task;
      subjectButton.textContent='取消抠图';
      subjectStatus.textContent='正在后台抠图，首次需要联网加载模型。';
      try{
        const source=await photoURL(record.cover);
        if(!source)throw new Error('封面照片缺失。');
        const photo=await fetch(source,{signal:task.signal}).then(response=>response.blob());
        subject=await separateStorySubject(photo,task.signal);
        if(!root.isConnected||task.signal.aborted)return;
        useSubject=true;
        subjectStatus.textContent='';
        if(current===0)renderPoster(0);
      }catch(error){
        subjectStatus.textContent=task.signal.aborted?'已取消抠图。':error.message||'抠图失败，已保留原图。';
      }finally{
        subjectTask=null;
        subjectButton.textContent=useSubject?'恢复原图':'抠出封面主体';
      }
    };
    function controls(){
      subjectButton.hidden=!record.cover||current!==0;
      prev.hidden=next.hidden=count===1;
      prev.disabled=current===0;
      next.disabled=current===count-1;
    }
    controls();
    const observer=new MutationObserver(()=>{
      if(root.isConnected) return;
      subjectTask?.abort();
      if(url) URL.revokeObjectURL(url);
      observer.disconnect();
    });
    observer.observe(view,{childList:true});
    async function renderPoster(page){
      current=page;
      controls();
      const token=++version;
      if(url){URL.revokeObjectURL(url);url=''}
      poster.replaceChildren();
      download.hidden=album.hidden=true;
      generate.disabled=true;
      status.textContent=`正在生成第 ${page+1} / ${count} 页…`;
      try{
        const offset=page*pageSize;
        const blob=await makeStoryPoster({...record,fit:fit.value,layout:layout.value,theme:selectedTheme,cover:page===0?record.cover:'',ingredients:page===0?record.ingredients:'',seasoning:page===0?record.seasoning:'',tips:page===count-1?record.tips:'',steps:record.steps.slice(offset,offset+pageSize)},photoURL,offset,count,page,page===0&&useSubject?subject:null);
        if(!root.isConnected||token!==version) return;
        const name=record.title.replace(/[\\/:*?"<>|]/g,'_')+(count>1?`-${page+1}`:'');
        const file=new File([blob],`${name}.png`,{type:'image/png'});
        url=URL.createObjectURL(file);
        const img=new Image();
        img.src=url;img.alt=`${record.title}长图第 ${page+1} 页`;
        poster.append(img);
        download.href=url;download.download=file.name;download.hidden=false;
        album.hidden=false;
        album.onclick=async()=>{
          if(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})){
            try{await navigator.share({files:[file],title:record.title});return}
            catch(error){if(error.name==='AbortError') return}
          }
          albumImage.src=url;
          albumDialog.showModal();
        };
        status.textContent=`第 ${page+1} / ${count} 页`;
      }catch{
        if(token===version) status.textContent='生成失败。可以重试，或在编辑页检查缺失照片。';
      }finally{
        if(token===version){generate.disabled=false;generate.textContent='重新生成'}
      }
    }
    generate.onclick=()=>renderPoster(current);
    prev.onclick=()=>renderPoster(current-1);
    next.onclick=()=>renderPoster(current+1);
    for(const control of [layout,fit]) control.onchange=()=>renderPoster(current);
    renderPoster(0);
  }
}

async function separateStorySubject(photo,signal) {
  const image=new Image();
  const source=URL.createObjectURL(photo);
  try{
    image.src=source;
    await image.decode();
  }finally{URL.revokeObjectURL(source)}
  signal.throwIfAborted();
  const scale=Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight));
  const input=document.createElement('canvas');
  input.width=Math.max(1,Math.round(image.naturalWidth*scale));
  input.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const context=input.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,0,0,input.width,input.height);
  const pixels=context.getImageData(0,0,input.width,input.height);
  const rawPhoto=new Blob([pixels.data],{type:'image/x-rgba8;width='+input.width+';height='+input.height});
  input.width=input.height=1;
  const blob=await new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker('./js/story-subject-worker.js',{type:'module'});
    const timeout=setTimeout(()=>finish(new Error('抠图超时，已保留原图。')),90000);
    const abort=()=>finish(signal.reason);
    function finish(error,result){
      clearTimeout(timeout);
      signal.removeEventListener('abort',abort);
      worker.terminate();
      if(error)reject(error);
      else resolve(result);
    }
    const failure=()=>finish(new Error('抠图暂不可用，已保留原图。'));
    worker.onmessage=({data})=>data.blob?finish(null,data.blob):failure();
    worker.onerror=worker.onmessageerror=failure;
    signal.addEventListener('abort',abort,{once:true});
    try{worker.postMessage(rawPhoto)}catch{failure()}
  });
  const width=Number(/width=(\d+)/.exec(blob.type)?.[1]);
  const height=Number(/height=(\d+)/.exec(blob.type)?.[1]);
  const data=new Uint8ClampedArray(await blob.arrayBuffer());
  if(!width||!height||data.length!==width*height*4)throw new Error('抠图数据无法读取');
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  canvas.getContext('2d').putImageData(new ImageData(data,width,height),0,0);
  let left=width, top=height, right=-1, bottom=-1;
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      if(data[(y*width+x)*4+3]<24)continue;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  if(right<left||bottom<top)throw new Error('未识别到主体');
  const subject=document.createElement('canvas');
  subject.width=right-left+1;
  subject.height=bottom-top+1;
  subject.getContext('2d').drawImage(canvas,left,top,subject.width,subject.height,0,0,subject.width,subject.height);
  return subject;
}

function paintStorySubject(ctx,image,x,y,w,h){
  const inset=Math.min(36,w*.12,h*.12);
  const scale=Math.min((w-inset)/image.width,(h-inset)/image.height);
  const iw=image.width*scale, ih=image.height*scale;
  ctx.save();
  ctx.shadowColor='rgba(42,24,12,.32)';
  ctx.shadowBlur=28;
  ctx.shadowOffsetY=14;
  ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
  ctx.restore();
}

function paintStoryBackground(ctx, width, height, theme) {
  const [base,,ink,accent,tint]=theme.colors;
  const motif=theme.motif;
  let seed=518721;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function rounded(x,y,w,h,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  function wash(x,y,r,color){
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color);gradient.addColorStop(1,base+'00');
    ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function sprig(x,y,angle,scale){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);
    ctx.strokeStyle='#697d49';ctx.lineWidth=2.8;ctx.globalAlpha=.48;
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(12,-62,-5,-124);ctx.stroke();
    for(let i=0;i<6;i++){
      const yy=-18-i*18, side=i%2?1:-1;
      ctx.fillStyle=i%3===0?'#b99e50':'#84935d';
      ctx.beginPath();ctx.moveTo(3,yy);ctx.quadraticCurveTo(side*29,yy-28,side*42,yy-22);
      ctx.quadraticCurveTo(side*34,yy+1,3,yy);ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle=base;ctx.fillRect(0,0,width,height);
  ctx.save();
  if(motif==='garden'){
    for(let y=130;y<height+130;y+=310){
      wash(80,y,260,'#dae3b3aa');wash(width-45,y+135,210,'#cad5acce');
      sprig(22,y,-.43,1.18);sprig(width-13,y+140,.54,1.05);
    }
    ctx.strokeStyle='#a6b28b';ctx.lineWidth=3;ctx.setLineDash([9,12]);ctx.strokeRect(15,15,width-30,height-30);ctx.setLineDash([]);
  }else if(motif==='scrapbook'){
    ctx.strokeStyle='#eabed2';ctx.globalAlpha=.48;ctx.lineWidth=1.5;
    for(let x=18;x<width;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}
    for(let y=18;y<height;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
    ctx.globalAlpha=1;
    for(let y=115;y<height;y+=340){
      wash(width-40,y,210,'#f0c0d4a0');wash(30,y+150,210,'#f8dcb0a0');
      for(let i=0;i<5;i++){
        ctx.save();ctx.translate(10+(i%2?width-45:0),y+i*9);ctx.rotate((i-2)*.35);
        rounded(-10,-3,22,6,3,'#d387b0');ctx.restore();
      }
    }
  }else if(motif==='editorial'){
    wash(width*.12,90,440,'#eac8a0a0');wash(width*.9,height-60,300,'#dca36c30');
    ctx.strokeStyle='#b38c6770';ctx.lineWidth=2;ctx.strokeRect(13,13,width-26,height-26);
    ctx.strokeStyle='#d7be9d';ctx.lineWidth=1;ctx.strokeRect(19,19,width-38,height-38);
  }else if(motif==='luxury'){
    wash(width*.8,130,580,'#795f3733');wash(width*.12,height*.75,430,'#73542d33');
    ctx.strokeStyle='#b99a60';ctx.lineWidth=2;ctx.strokeRect(12,12,width-24,height-24);
    ctx.strokeStyle='#b99a6055';ctx.lineWidth=1;ctx.strokeRect(20,20,width-40,height-40);
    for(let y=100;y<height;y+=180){
      ctx.strokeStyle='#e1bd782c';ctx.beginPath();ctx.moveTo(18,y);ctx.lineTo(30,y+12);ctx.lineTo(18,y+24);ctx.stroke();
    }
  }else if(motif==='diner'){
    const size=25;
    for(let y=0;y<height;y+=size){
      for(const x of [0,width-size]){
        if((Math.floor(y/size)+Math.floor(x/size))%2===0)rounded(x,y,size,size,0,'#b44b39');
      }
    }
    wash(width*.8,height*.3,420,'#efd18c88');
  }else if(motif==='modern'){
    wash(width*.87,90,500,'#c0dcedb0');wash(width*.08,height*.72,500,'#aac8e480');
    for(let y=190;y<height;y+=350){
      ctx.strokeStyle='#83b3d455';ctx.lineWidth=2;ctx.beginPath();ctx.arc(width-12,y,55,Math.PI*.5,Math.PI*1.5);ctx.stroke();
      ctx.beginPath();ctx.arc(8,y+120,36,-Math.PI*.5,Math.PI*.5);ctx.stroke();
    }
  }else if(motif==='japanese'){
    wash(width*.8,70,285,'#e7b8ac66');
    ctx.strokeStyle='#c8b5a1';ctx.lineWidth=1;
    for(let y=24;y<height;y+=28){ctx.beginPath();ctx.moveTo(14,y);ctx.lineTo(width-14,y);ctx.stroke()}
    ctx.strokeStyle='#b25742';ctx.lineWidth=3;ctx.strokeRect(12,12,width-24,height-24);
    for(let y=150;y<height;y+=380){wash(18,y,110,'#bfc8a766');sprig(width-12,y,.48,.55)}
  }else if(motif==='film'){
    for(let y=18;y<height;y+=44){
      rounded(7,y,18,25,4,'#c6ab7d');
      rounded(width-25,y,18,25,4,'#c6ab7d');
    }
    ctx.strokeStyle='#e0bc7c77';ctx.lineWidth=1;ctx.strokeRect(31,0,width-62,height);
  }
  // Fine deterministic grain makes the paper and dark-film backgrounds tactile.
  const noise=document.createElement('canvas');noise.width=noise.height=128;
  const nctx=noise.getContext('2d');
  const pixels=nctx.createImageData(128,128);
  for(let i=0;i<pixels.data.length;i+=4){
    const value=random()<.54?255:30;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
    pixels.data[i+3]=Math.floor(random()*18);
  }
  nctx.putImageData(pixels,0,0);ctx.fillStyle=ctx.createPattern(noise,'repeat');ctx.fillRect(0,0,width,height);
  ctx.restore();
}

async function drawComposedPoster(story,cover,photos,composition,theme,offset,pageCount,page,subject){
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  const W=1080, pad=46, gap=20, inner=W-2*pad;
  const [bg,card,ink,accent,tint]=theme.colors;
  const dark=composition.name==='主厨杂志'||composition.name==='写真食记';
  const heading=dark?'#fff4e5':ink;
  const editorial=theme.motif==='editorial';
  const font=theme.titleFace?`${editorial?86:68}px "${theme.titleFace}", "Songti SC", serif`:theme.serif?'700 68px "Songti SC","SimSun",serif':'800 68px sans-serif';
  const body='30px sans-serif';
  const lineHeight=40;
  const commands=[];
  function rect(color,x,y,w,h,r=0){
    commands.push(()=>{
      ctx.save();
      if((color===card||color===tint)&&w>140&&h>80){
        ctx.shadowColor=dark?'#00000070':'#5c3b2325';
        ctx.shadowBlur=15;ctx.shadowOffsetY=5;
      }
      ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
      ctx.restore();
    });
  }
  function text(lines,x,y,font,color,leading){
    commands.push(()=>{ctx.font=font;ctx.fillStyle=color;ctx.textBaseline='top';lines.forEach((line,i)=>ctx.fillText(line,x,y+i*leading))});
  }
  function wrap(value,w,font=body){
    ctx.font=font;
    return String(value||'').split('\n').flatMap(paragraph=>{
      const lines=[];let line='';
      for(const char of paragraph){
        if(line&&ctx.measureText(line+char).width>w){lines.push(line);line=''}
        line+=char;
      }
      return [...lines,line];
    });
  }
  function picture(img,x,y,w,h,r=12){
    commands.push(()=>{
      if(img===cover&&subject){paintStorySubject(ctx,subject,x,y,w,h);return}
      ctx.save();
      if(x>0){
        ctx.shadowColor='#2a211b30';ctx.shadowOffsetY=4;ctx.shadowBlur=12;
        ctx.fillStyle=card;ctx.beginPath();ctx.roundRect(x-4,y-4,w+8,h+8,r+4);ctx.fill();
      }
      ctx.restore();
      ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.clip();
      const {sx,sy,sw,sh}=BreadCalc.coverCrop(img.naturalWidth,img.naturalHeight,w,h);
      ctx.drawImage(img,sx,sy,sw,sh,x,y,w,h);
      if(story.fit!=='cover'){
        const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
        const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
        if(iw<w-.5||ih<h-.5){
          ctx.fillStyle=tint;ctx.fillRect(x,y,w,h);
          ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
        }
      }
      ctx.restore();
    });
  }
  const meta=[story.date,story.servings,story.duration,pageCount>1?(page+1)+' / '+pageCount:''].filter(Boolean).join('  ·  ');
  const sections=[['食材准备',story.ingredients],['调味',story.seasoning]].filter(([,content])=>content);
  let y=pad;
  function title(x,top,w){
    const lines=wrap(story.title,w,font);
    const titleLeading=editorial?100:82;
    if(!editorial)rect(accent,x,top,76,5,2);
    text(lines,x,top+17,font,theme.titleFace?accent:heading,titleLeading);
    const m=wrap(meta,w,'24px sans-serif');
    text(m,x,top+titleLeading*lines.length+27,'24px sans-serif',dark?'#f4d99f':accent,34);
    return titleLeading*lines.length+34*m.length+43;
  }
  function info(x,top,w,items,minimumHeight=0){
    let pos=top;
    const prepared=items.map(([name,content])=>({name,lines:wrap(content,w-36)}));
    const naturalHeight=prepared.reduce((sum,item)=>sum+84+lineHeight*item.lines.length+gap,0);
    const extra=editorial?0:Math.max(0,minimumHeight-naturalHeight)/prepared.length;
    for(const {name,lines} of prepared){
      const height=84+lineHeight*lines.length+extra;
      if(editorial){
        text([name],x,pos+10,'40px "Story Brush", serif',accent,48);
        rect(accent,x,pos+58,48,2);
        text(lines,x,pos+72,body,ink,lineHeight);
        pos+=height+gap;
        continue;
      }
      rect(tint,x,pos,w,height,theme.radius);
      rect(accent,x+12,pos+10,154,39,16);
      text([name],x+22,pos+15,'700 25px sans-serif',dark?'#211c18':'#fffdf7',30);
      const leading=lineHeight+Math.min(22,extra/Math.max(1,lines.length));
      text(lines,x+18,pos+60+Math.min(20,extra/5),body,ink,leading);
      pos+=height+gap;
    }
    return pos-top;
  }
  if(composition.hero==='full'){
    if(cover){
      const h=Math.min(660,Math.max(320,W*cover.naturalHeight/cover.naturalWidth));
      picture(cover,0,0,W,h,0);
      y=h+24;
    }
    y+=title(pad,y,inner);
    if(sections.length) y+=info(pad,y,inner,sections);
  }else if(cover&&sections.length){
    y+=title(pad,y,inner);
    const coverW=composition.hero==='side'?Math.round(inner*.55):Math.round(inner*.52);
    const sideW=inner-coverW-gap;
    const sidebarLeft=composition.hero==='side';
    const coverX=sidebarLeft?pad+sideW+gap:pad;
    const infoX=sidebarLeft?pad:pad+coverW+gap;
    const natural=coverW*cover.naturalHeight/cover.naturalWidth;
    const plannedInfo=sections.reduce((sum,[,content])=>sum+84+lineHeight*wrap(content,sideW-36).length+gap,0);
    const h=Math.max(300,Math.min(620,Math.max(natural,plannedInfo-gap)));
    const infoH=info(infoX,y,sideW,sections,h+gap);
    picture(cover,coverX,y,coverW,h,composition.steps==='grid'?48:theme.radius);
    y+=Math.max(h,infoH)+gap;
  }else{
    y+=title(pad,y,inner);
    if(cover){
      const h=Math.min(620,Math.max(320,inner*cover.naturalHeight/cover.naturalWidth));
      picture(cover,pad,y,inner,h,theme.radius);y+=h+gap;
    }
    if(sections.length)y+=info(pad,y,inner,sections);
  }
  if(editorial){
    text(['制作步骤'],pad,y,'42px "Story Brush", serif',accent,51);
    rect(accent,pad+200,y+28,inner-200,1);
    y+=66;
  }else if(composition.steps!=='overlay'){
    rect(accent,pad,y,190,48,theme.radius);
    text(['制作步骤'],pad+22,y+7,'700 30px sans-serif',dark?'#181818':'#fffdf7',38);
    y+=62;
  }
  const mode=composition.steps;
  function stepNumber(index,x,top){
    const number=String(offset+index+1);
    rect(accent,x,top,46,46,23);
    text([number],x+(number.length===1?14:8),top+7,'700 30px sans-serif',dark?'#231e19':'#ffffff',38);
  }
  function fullRows(){
    for(let i=0;i<photos.length;i++){
      const photoW=mode==='timeline'?Math.round(inner*.45):Math.round(inner*.37);
      const textW=inner-photoW-88;
      const lines=wrap(story.steps[i].note,textW);
      const photoH=Math.min(290,Math.max(156,photoW*photos[i].naturalHeight/photos[i].naturalWidth));
      const rowH=Math.max(photoH,68+lines.length*lineHeight);
      if(!editorial)rect(card,pad,y,inner,rowH+12,theme.radius);
      const alternate=mode==='timeline'&&i%2===1;
      const photoX=alternate?pad+6:pad+inner-photoW-6;
      const numberX=alternate?pad+photoW+20:pad+14;
      const textX=numberX+56;
      stepNumber(i,numberX,y+14);
      text(lines,textX,y+24,body,ink,lineHeight);
      picture(photos[i],photoX,y+6,photoW,rowH,theme.radius);
      y+=rowH+12+gap;
    }
  }
  function tileRows(){
    const columns=mode==='notes'?2:3;
    for(let start=0;start<photos.length;){
      const remaining=photos.length-start;
      const count=columns===3&&remaining===4?2:Math.min(columns,remaining);
      const width=(inner-gap*(count-1))/count;
      const isNotes=mode==='notes';
      const isOverlay=mode==='overlay';
      const isMosaic=mode==='mosaic';
      const photoW=isNotes?Math.floor(width*.45):width-12;
      const noteW=isNotes?width-photoW-80:width-36;
      const notes=photos.slice(start,start+count).map((_,i)=>wrap(story.steps[start+i].note,noteW));
      const lengths=notes.map(lines=>lines.length*lineHeight);
      const ratios=photos.slice(start,start+count).map(photo=>photo.naturalHeight/photo.naturalWidth).sort((a,b)=>a-b);
      const ratio=ratios[Math.floor(ratios.length/2)];
      const imageH=isNotes?240:Math.min(540,Math.max(215,width*Math.min(isOverlay?1.18:1.1,ratio)));
      const h=isNotes?Math.max(imageH,...lengths.map(n=>n+60))+16:imageH+Math.max(...lengths)+64;
      for(let column=0;column<count;column++){
        const i=start+column,x=pad+column*(width+gap),lines=notes[column];
        if(isOverlay){
          picture(photos[i],x,y,width,h,12);
          const captionH=62+lines.length*lineHeight;
          const captionTop=y+h-captionH-45;
          commands.push(()=>{
            const fade=ctx.createLinearGradient(0,captionTop,0,captionTop+captionH+45);
            fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(.22,'rgba(0,0,0,.78)');fade.addColorStop(1,'rgba(0,0,0,.9)');
            ctx.save();ctx.beginPath();ctx.roundRect(x,captionTop+captionH+45-h,width,h,12);ctx.clip();
            ctx.fillStyle=fade;ctx.fillRect(x,captionTop,width,captionH+45);ctx.restore();
          });
          stepNumber(i,x+13,y+h-captionH+8);
          text(lines,x+15,y+h-captionH+60,body,'#ffffff',lineHeight);
        }else if(isNotes){
          rect(card,x,y,width,h,theme.radius);
          stepNumber(i,x+13,y+12);
          text(lines,x+13,y+70,body,ink,lineHeight);
          picture(photos[i],x+width-photoW-7,y+8,photoW,h-16,theme.radius);
        }else{
          // The grid and film themes use captions below image-led tiles.
          rect(card,x,y,width,h,theme.radius);
          picture(photos[i],x+6,y+6,width-12,imageH,theme.radius);
          if(isMosaic){
            for(let hole=x+10;hole<x+width-12;hole+=28)rect('#292827',hole,y+imageH+9,14,7,2);
          }
          stepNumber(i,x+12,y+imageH+14);
          text(lines,x+12,y+imageH+60,body,ink,lineHeight);
        }
      }
      y+=h+gap;
      start+=count;
    }
  }
  if(mode==='list'||mode==='timeline')fullRows();
  else tileRows();
  if(story.tips) y+=info(pad,y,inner,[['小贴士',story.tips]]);
  const total=Math.max(1,y+pad);
  const scale=Math.min(1,4096/total);
  canvas.width=Math.ceil(W*scale);canvas.height=Math.ceil(total*scale);
  ctx.scale(scale,scale);
  paintStoryBackground(ctx,W,total,theme);
  if(editorial||theme.motif==='scrapbook'){
    const washX=editorial?W*.72:W*.28;
    const washY=cover?315:155;
    const wash=ctx.createRadialGradient(washX,washY,28,washX,washY,W*.49);
    wash.addColorStop(0,editorial?'#bf743a3a':'#dc8aa449');
    wash.addColorStop(.58,editorial?'#d69e631e':'#ebadc62b');
    wash.addColorStop(1,'#ffffff00');
    ctx.fillStyle=wash;
    ctx.fillRect(0,0,W,Math.min(total,W));
  }
  for(const draw of commands)draw();
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    canvas.width=canvas.height=1;
    if(blob)resolve(blob);else reject(new Error('长图编码失败'));
  },'image/png'));
}

async function makeStoryPoster(story, photoURL, offset=0, pageCount=1, page=0, subject=null) {
  async function load(id) {
    const url = await photoURL(id);
    if (!url) throw new Error('照片不存在');
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  }
  const [cover, photos] = await Promise.all([
    story.cover ? load(story.cover) : null,
    Promise.all(story.steps.map(step => load(step.photo)))
  ]);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const pageWidth = 1080, pad = 48, gap = 20;
  const theme={...(STORY_THEMES[story.theme]||STORY_THEMES.cream)};
  theme.titleFace=['rose','sage'].includes(story.theme)?'Story Hand':'Story Brush';
  try{await document.fonts.load(`68px "${theme.titleFace}"`,story.title)}
  catch{theme.titleFace=''}
  const [background,card,ink,accent,tint]=theme.colors;
  const motif=theme.motif;
  const composition=STORY_COMPOSITIONS[story.theme]||STORY_COMPOSITIONS.cream;
  if(story.layout==='auto') return drawComposedPoster(story,cover,photos,composition,theme,offset,pageCount,page,subject);
  const paperInk=motif==='film'?'#f3ebd9':ink;
  const columnOptions = {grid:3,wide:2,journal:1};
  const columns = Math.min(photos.length,columnOptions[story.layout] || (photos.length<=4?2:3));
  const width = (pageWidth - pad * 2 - gap * (columns - 1)) / columns;
  const photoHeight = columns === 3 ? 226 : columns === 2 ? 300 : 400;
  const titleFont = theme.titleFace?`58px "${theme.titleFace}", "Songti SC", serif`:theme.serif?'700 58px "Songti SC","SimSun",serif':'700 58px sans-serif';
  const bodyFont = '26px sans-serif';
  function wrap(text, max, font) {
    ctx.font = font;
    return text.split('\n').flatMap(paragraph => {
      const lines = [];
      let line = '';
      for (const char of paragraph) {
        if (line && ctx.measureText(line + char).width > max) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
      return [...lines, line];
    });
  }
  const title = wrap(story.title, pageWidth - pad * 2, titleFont);
  const sections = [
    ['食材与用量',story.ingredients],['调味',story.seasoning],['小贴士',story.tips]
  ].filter(([,text])=>text).map(([heading,text])=>({heading,lines:wrap(text,pageWidth-pad*2-48,bodyFont)}));
  const sectionHeight = section=>84+35*section.lines.length;
  const notes = story.steps.map(step => wrap(step.note, width - 32, bodyFont));
  const rows = [];
  for (let i = 0; i < notes.length; i += columns) {
    rows.push(photoHeight + 72 + 35 * Math.max(...notes.slice(i, i + columns).map(lines => lines.length)));
  }
  const coverWidth = pageWidth-pad*2;
  const coverHeight = cover ? (story.fit==='cover'?440:Math.min(740,coverWidth*cover.naturalHeight/cover.naturalWidth)) : 0;
  const infoHeight = sections.reduce((sum,section)=>sum+sectionHeight(section),0);
  const headerHeight = 101 + 68 * title.length;
  const coverBlock = cover ? coverHeight+gap : 0;
  const pageHeight = coverBlock + headerHeight + infoHeight + rows.reduce((sum, h) => sum + h + gap, 0) + pad;
  const scale = Math.min(1,4096/pageHeight);
  canvas.width = Math.ceil(pageWidth*scale);
  canvas.height = Math.ceil(pageHeight*scale);
  ctx.scale(scale,scale);
  function box(color, x, y, w, h, radius=0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,radius);
    ctx.fill();
  }
  function write(lines, x, y, font, color, lineHeight) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  }
  function image(img, x, y, w, h) {
    if(img===cover&&subject){paintStorySubject(ctx,subject,x,y,w,h);return}
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,Math.min(theme.radius,18));
    ctx.clip();
    if(story.fit!=='cover'){
      const factor=Math.min(w/img.naturalWidth,h/img.naturalHeight);
      const iw=img.naturalWidth*factor,ih=img.naturalHeight*factor;
      box(tint,x,y,w,h);
      ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
    }else{
      const {sx, sy, sw, sh} = BreadCalc.coverCrop(img.naturalWidth, img.naturalHeight, w, h);
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    }
    ctx.restore();
  }
  paintStoryBackground(ctx,pageWidth,pageHeight,theme);
  function line(x1,y1,x2,y2,color=accent,weight=2){
    ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function outline(x,y,w,h,r,color=accent){
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.stroke();
  }
  if(motif==='garden'){
    for(let i=0;i<6;i++){
      ctx.save();ctx.translate(pageWidth-pad-25-i*18,32+i*4);ctx.rotate(-.6);
      ctx.fillStyle=accent;ctx.globalAlpha=.55;ctx.beginPath();ctx.ellipse(0,0,14,7,0,0,Math.PI*2);ctx.fill();ctx.restore();
    }
  }else if(motif==='scrapbook'){
    for(let x=pad;x<pageWidth-pad;x+=34) box(tint,x,20,22,16,6);
  }else if(motif==='diner'){
    for(let x=pad;x<pageWidth-pad-12;x+=24) {
      box(accent,x,18,12,12);box(accent,x+12,30,12,12);
    }
  }else if(motif==='luxury'||motif==='editorial'||motif==='japanese'){
    line(pad,28,pageWidth-pad,28,accent,motif==='japanese'?5:2);
    if(motif==='luxury') line(pad,35,pageWidth-pad,35,accent,1);
  }else if(motif==='film'){
    for(let x=pad;x<pageWidth-pad-18;x+=38) box(tint,x,20,20,11,3);
  }else box(accent,pad,28,68,5,2);
  let y = 44;
  write(title, pad, y, titleFont, paperInk, 68);
  y += title.length * 68 + 8;
  const metadata=[story.date,story.servings,story.duration,pageCount>1?(page+1)+' / '+pageCount:''].filter(Boolean).join(' · ');
  write([metadata], pad, y, '22px sans-serif', motif==='film'?'#f3ebd9':accent, 28);
  y = headerHeight;
  if(cover){
    image(cover,pad,y,coverWidth,coverHeight);
    if(!subject&&['luxury','editorial','japanese'].includes(motif)) outline(pad,y,coverWidth,coverHeight,theme.radius);
  }
  y += coverBlock;
  function drawSection(section){
    const height=sectionHeight(section);
    box(tint,pad,y,pageWidth-pad*2,height-gap,theme.radius);
    if(motif==='editorial'||motif==='japanese'||motif==='luxury') line(pad+10,y+8,pad+10,y+height-gap-8,accent,4);
    if(motif==='scrapbook') box(accent,pad+18,y+9,156,35,7);
    write([section.heading],pad+24,y+17,'700 24px sans-serif',motif==='scrapbook'?card:accent,32);
    write(section.lines,pad+24,y+53,bodyFont,ink,35);
    y+=height;
  }
  for(const section of sections.filter(section=>section.heading!=='小贴士')) drawSection(section);
  rows.forEach((height, row) => {
    for (let col = 0; col < columns; col++) {
      const index = row * columns + col;
      if (index >= photos.length) break;
      const x = pad + col * (width + gap);
      box(card, x, y, width, height, theme.radius);
      if(['editorial','luxury','japanese'].includes(motif)) outline(x,y,width,height,theme.radius);
      image(photos[index], x + 8, y + 8, width - 16, photoHeight);
      const number=String(offset+index+1).padStart(2,'0');
      const labelY=y+photoHeight+21;
      if(motif==='garden'||motif==='diner'||motif==='modern'){
        box(accent,x+16,labelY-3,68,34,motif==='diner'?3:17);
        write([number],x+33,labelY,'700 25px sans-serif',card,32);
        write(['步骤'],x+96,labelY,'700 25px sans-serif',ink,32);
      }else if(motif==='scrapbook'){
        box(tint,x+10,labelY-4,110,38,5);
        write([`第 ${number} 步`],x+16,labelY,'700 25px sans-serif',accent,32);
      }else{
        write([motif==='film'?`FRAME ${number}`:`第 ${number} 步`],x+16,labelY,theme.serif?'700 25px serif':'700 25px monospace',accent,32);
        if(motif==='luxury'||motif==='japanese') line(x+136,labelY+15,x+width-16,labelY+15,accent,1);
      }
      write(notes[index], x + 16, y + photoHeight + 58, bodyFont, ink, 35);
    }
    y += height + gap;
  });
  for(const section of sections.filter(section=>section.heading==='小贴士')) drawSection(section);
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    canvas.width = canvas.height = 1;
    if (blob) resolve(blob);
    else reject(new Error('长图编码失败'));
  }, 'image/png'));
}
