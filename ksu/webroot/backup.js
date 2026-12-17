'use strict';
(() => {
  Object.assign(strings.zh, {
    backups:'备份与恢复', exportFile:'导出 TXT', importFile:'导入 TXT', preview:'导入预览',
    localFiles:'本地备份', reloadFiles:'刷新备份列表', emptyFiles:'还没有备份。导出后可以在这里直接恢复。',
    fileNote:'只备份包名和分区。每行填写「包名 app」或「包名 game」，UTF-8 编码。此处最多显示 100 个 TXT 文件，其他文件可以通过「导入 TXT」选择。',
    summary:n=>'当前已保存 '+n+' 条规则。每次导出都会创建新文件。',
    unsaved:'只导出已保存的规则。请先保存或撤销待处理的更改，再导入备份。',
    savedFile:(name,n)=>'已导出 '+n+' 条规则到 Download/PicoXR-Tools/'+name,
    retryList:'列表刷新失败，请点本地备份旁的刷新图标重试。',
    openFile:'预览此备份', mergeFile:'合并', replaceFile:'整份替换',
    mergeHelp:'同一应用采用 TXT 中的分区，保留文件里没列出的现有规则。',
    replaceHelp:'文件里没列出的应用会恢复为「跟随系统」。请核对下面的移除项。',
    diff:(add,edit,drop,skip)=>'新增 '+add+' · 修改 '+edit+' · 移除 '+drop+' · 跳过 '+skip,
    skipped:'未安装或不可选，跳过', unchanged:'不变', noChange:'与现有分区相同，无需保存。',
    backToFiles:'返回', stageRules:'加入待保存', hint:'导入后仍可撤销。回到「资源库分区」点击「保存并刷新」才会生效。',
    syntax:n=>'第 '+n+' 行格式不正确。请使用完整包名和 app 或 game。',
    duplicate:n=>'第 '+n+' 行包名重复。每个应用只能指定一次。',
    fileErrors:{
      BIG:'TXT 文件不能超过 32 KiB。', EMPTY:'文件中没有规则。', FILE:'无法读取此 TXT 文件，请重新选择。',
      STORAGE:'无法访问下载目录，请检查存储空间。', ENCODING:'请将 TXT 文件保存为 UTF-8 编码。',
      INELIGIBLE:'没有匹配的已安装应用，已保留现有规则。', EXT:'请选择扩展名为 .txt 的文件。'
    }
  });
  Object.assign(strings.en, {
    backups:'Backups', exportFile:'Export TXT', importFile:'Import TXT', preview:'Import preview',
    localFiles:'Local backups', reloadFiles:'Refresh backups', emptyFiles:'Your exported files will appear here.',
    fileNote:'Backups contain package names and sections only. Use one “package app” or “package game” per line in UTF-8. Up to 100 TXT files appear here. Use Import TXT for other files.',
    summary:n=>n+' saved '+(n===1?'rule':'rules')+'. Each export creates a new file.',
    unsaved:'Only saved rules are exported. Save or undo pending changes before importing.',
    savedFile:(name,n)=>'Exported '+n+' '+(n===1?'rule':'rules')+' to Download/PicoXR-Tools/'+name,
    retryList:'The list could not be refreshed. Tap refresh next to Local backups.',
    openFile:'Preview this backup', mergeFile:'Merge', replaceFile:'Replace all',
    mergeHelp:'Use the file’s section for matching apps. Keep rules for apps missing from the file.',
    replaceHelp:'Apps missing from the file will return to Default. Check the removals below.',
    diff:(add,edit,drop,skip)=>add+' new · '+edit+' changed · '+drop+' removed · '+skip+' skipped',
    skipped:'Not installed or unavailable · Skipped', unchanged:'Unchanged', noChange:'These sections already match. No changes to save.',
    backToFiles:'Back', stageRules:'Stage changes', hint:'You can undo the import. Select Save & refresh in Library sections to apply it.',
    syntax:n=>'Invalid rule on line '+n+'. Use a package name followed by app or game.',
    duplicate:n=>'Duplicate package on line '+n+'. Use one rule per app.',
    fileErrors:{
      BIG:'Choose a TXT file no larger than 32 KiB.', EMPTY:'The file contains no rules.', FILE:'Cannot read this file. Choose the TXT file again.',
      STORAGE:'Cannot access Downloads. Check the available storage.', ENCODING:'Save the TXT file with UTF-8 encoding.',
      INELIGIBLE:'No eligible installed apps matched. Your rules are unchanged.', EXT:'Choose a file with the .txt extension.'
    }
  });

  const pane=$('backupPane');
  const nameToken=/^[a-zA-Z0-9+/]{1,342}={0,2}$/;
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let working=false, newRules=null, labels=null, candidate=null;

  function decode(data) {
    try { return decoder.decode(data); } catch { throw 'ENCODING'; }
  }
  function bytes(encoded) {
    return Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  }
  function message(text='',problem=false) {
    const el=$('backupMessage');
    el.textContent=text;
    el.hidden=!text;
    el.classList.toggle('problem',problem);
  }
  function lock(active) {
    working=active;
    $('closeBackup').disabled=active;
    $('reloadFiles').disabled=active;
    $('exportFile').disabled=active||!saved.size;
    $('importFile').disabled=active||!mounted||!!countChanges();
    $('backupFiles').querySelectorAll('button').forEach(btn=>btn.disabled=$('importFile').disabled);
  }
  async function run(task) {
    if (working) return;
    lock(true);
    message();
    try { await task(); }
    catch (e) {
      message(e instanceof Error ? e.message : t().fileErrors[e] || t().errors[e] || t().errors.UNKNOWN,true);
    } finally { lock(false); }
  }
  async function request(args) {
    const {code,out}=await exec(args,'backup');
    if (code) throw statusError(out);
    return out;
  }
  function icon(name) {
    const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
    const use=document.createElementNS(ns,'use');
    use.setAttribute('href','#'+name);
    svg.setAttribute('aria-hidden','true');
    svg.append(use);
    return svg;
  }
  async function list() {
    const output=await request('list');
    if (!/^END$/m.test(output)) throw 'STORAGE';
    const files=document.createDocumentFragment();
    for (const line of output.split('\n')) {
      if (!line.startsWith('FILE ')) continue;
      const token=line.slice(5);
      if (!nameToken.test(token)) continue;
      let filename;
      try { filename=decode(bytes(token)); } catch { continue; }
      if (!/\.txt$/i.test(filename)) continue;
      const btn=node('button','backup-row');
      btn.type='button';
      btn.title=t().openFile;
      const name=node('bdi','',filename);
      btn.append(icon('txt'),name,icon('forward'));
      btn.onclick=()=>run(async()=>{
        // Only a bounded base64 identifier reaches the fixed backup command.
        const data=await request("read '"+token+"'");
        const match=/^DATA(?: ([a-zA-Z0-9+/=]*))? *$/m.exec(data);
        if (!match) throw 'FILE';
        preview(filename,bytes(match[1]||''));
      });
      files.append(btn);
    }
    if (!files.childElementCount) files.append(node('p','empty-files',t().emptyFiles));
    $('backupFiles').replaceChildren(files);
  }
  function parseText(data) {
    if (data.byteLength>32768) throw 'BIG';
    const entries=new Map(), names=new Set();
    const lines=decode(data).split(/\r\n?|\n/);
    for (let i=0;i<lines.length;i++) {
      const row=lines[i].split('#',1)[0].trim();
      if (!row) continue;
      const [pkg,tab,extra]=row.split(/[ \t]+/);
      if (extra!==undefined||!validPkg(pkg)||!['app','game'].includes(tab)) throw new Error(t().syntax(i+1));
      if (names.has(pkg.toLowerCase())) throw new Error(t().duplicate(i+1));
      names.add(pkg.toLowerCase());
      entries.set(pkg,tab);
    }
    if (!entries.size) throw 'EMPTY';
    return entries;
  }
  function preview(filename,data) {
    newRules=parseText(data);
    labels=new Map(apps.filter(a=>!a.missing).map(a=>[a.pkg,a.label]));
    $('previewName').textContent=filename;
    $('backupTitle').textContent=t().preview;
    $('backupHome').hidden=true;
    $('backupPreview').hidden=false;
    $('reviewButtons').hidden=false;
    describe(false);
    pane.scrollTop=0;
  }
  function describe(replace) {
    $('mergeFile').setAttribute('aria-pressed',String(!replace));
    $('replaceFile').setAttribute('aria-pressed',String(replace));
    $('modeHelp').textContent=replace?t().replaceHelp:t().mergeHelp;
    candidate=replace?new Map():new Map(saved);
    const details=[], skipped=[], same=[];
    let added=0,edited=0,removed=0,eligible=0;
    function row(pkg,note,status) {
      const line=node('div','diff-row '+status), info=node('div','info');
      const label=labels.get(pkg)||pkg;
      info.append(node('strong','',label));
      if (label!==pkg) info.append(node('small','',pkg));
      line.append(info,node('span','',note));
      return line;
    }
    for (const [pkg,tab] of newRules) {
      if (!labels.has(pkg)) {
        skipped.push(row(pkg,t().skipped,'skip'));
        continue;
      }
      eligible++;
      candidate.set(pkg,tab);
      const prior=saved.get(pkg);
      if (tab===prior) {
        same.push(row(pkg,t()[tab]+' · '+t().unchanged,'same'));
        continue;
      }
      if (prior) edited++; else added++;
      details.push(row(pkg,t()[prior||'auto']+' → '+t()[tab],'change'));
    }
    if (!eligible) candidate=new Map(saved);
    for (const [pkg,tab] of saved) {
      if (!candidate.has(pkg)) {
        removed++;
        details.push(row(pkg,t()[tab]+' → '+t().auto,'drop'));
      }
    }
    const size=Array.from(candidate,([p,c])=>p.length+c.length+2).reduce((a,b)=>a+b,0);
    const blocked=!eligible?t().fileErrors.INELIGIBLE:size>16384?t().errors.SIZE:!details.length?t().noChange:'';
    $('diffSummary').textContent=t().diff(added,edited,removed,skipped.length);
    $('diffList').replaceChildren(...details,...skipped,...same);
    $('reviewHint').textContent=blocked||t().hint;
    $('stageRules').disabled=!!blocked;
    if (blocked) candidate=null;
  }
  function home() {
    candidate=null; newRules=null; labels=null;
    $('backupTitle').textContent=t().backups;
    $('backupHome').hidden=false;
    $('backupPreview').hidden=true;
    $('reviewButtons').hidden=true;
    $('backupSummary').textContent=countChanges()?t().unsaved:t().summary(saved.size);
    pane.scrollTop=0;
  }
  $('backups').onclick=()=>{
    if (!revision || busy || pane.open) return;
    home();
    $('backupFiles').replaceChildren();
    pane.showModal();
    run(list);
  };
  $('reloadFiles').onclick=()=>run(list);
  $('closeBackup').onclick=()=>pane.close();
  pane.oncancel=e=>{if (working) e.preventDefault();};
  pane.onclose=()=>{home(); message();};
  $('exportFile').onclick=()=>run(async()=>{
    const out=await request('export');
    const ok=/^EXPORTED (library_rules-\d{8}-\d{6}-[a-f0-9]{8}\.txt) (\d+)$/m.exec(out);
    if (!ok) throw 'STORAGE';
    const info=t().savedFile(ok[1],Number(ok[2]));
    message(info);
    try { await list(); } catch { message(info+' · '+t().retryList,true); }
  });
  $('importFile').onclick=()=>{
    $('pickTxt').value='';
    $('pickTxt').click();
  };
  $('pickTxt').onchange=()=>{
    const file=$('pickTxt').files[0];
    if (!file||!pane.open) return;
    run(async()=>{
      if (!/\.txt$/i.test(file.name)) throw 'EXT';
      if (file.size>32768) throw 'BIG';
      const data=await file.slice(0,32769).arrayBuffer().catch(()=>{throw 'FILE';});
      preview(file.name,data);
    });
  };
  $('mergeFile').onclick=()=>describe(false);
  $('replaceFile').onclick=()=>describe(true);
  $('backToFiles').onclick=home;
  $('stageRules').onclick=()=>{
    if (!candidate||!mounted||busy||countChanges()) return;
    draft=new Map(candidate);
    filter='changed'; $('query').value='';
    error=''; result=''; expired=0;
    pane.close(); render(); $('scroll').scrollTop=0;
  };
})();
