'use strict';
const strings = {
  zh: {
    menu:'返回菜单', library:'资源库分区', libraryIntro:'为应用指定资源库分区，导入或导出 TXT 规则。',
    pendingEdits:n=>n+' 项待保存',
    help:'各分区如何生效', close:'关闭', mounted:'已挂载', unmounted:'未挂载', unavailable:'无法连接',
    loading:'读取中…', saving:'保存中…', reload:'重新读取应用和规则', search:'搜索应用名称或包名',
    all:'全部', assigned:'已指定', changed:'待保存', auto:'跟随系统', app:'应用', game:'娱乐',
    reopen:'重开资源库', refreshed:'资源库已重开', refreshing:'正在重开…', undo:'撤销', apply:'保存并刷新', missing:'未安装，请选跟随系统', none:'没有匹配的应用', clean:'没有待保存的更改',
    noRules:'目前所有应用都跟随系统', noApps:'没有可选的第三方应用', done:'已保存并刷新', saved:'已保存',
    expired:n=>'已清理 '+n+' 条失效规则。可重开资源库刷新分类。', nChanges:n=>'有 '+n+' 项更改', nAssigned:n=>'已指定 '+n+' 项', other:'Switch to English',
    guide:'只为你信任的第三方应用指定分区。选择「跟随系统」会删除对应规则。保存后会关闭并重开资源库，无需重新安装模块或重启头显。',
    types:[['全部','汇总资源库认可的应用和娱乐内容。'],['应用 · app','直接选择此分区。'],['娱乐 · game','游戏和其他娱乐内容。'],['窗口','由应用的显示模式决定，可与其他分区重叠。'],['更新','由商店检查可用更新。'],['未安装','由商店账号和本地安装状态决定。'],['未知来源','由系统判断。移除规则后，未被商店识别的应用通常会回到这里。']],
    limits:'商店已有分类的应用可能优先沿用商店分类。已指定的分区可能改变未知来源提醒。卸载或同包名重装时，模块会在下一次核对安装记录时清理旧规则。',
    privacy:'仅在本机读取应用信息。不修改安装来源、Dock 或应用数据。',
    errors:{
      BRIDGE:'请从 KernelSU 模块页打开 WebUI。', MOUNT:'分区目录尚未挂载。请确认 meta-overlayfs 已启用，正常重启并等待自动 root 完成。',
      FIRMWARE:'分区未启用。请检查系统资源库 com.pvr.appmanager、分区目录和应用列表。安装时跳过了分区的设备需要重新安装模块才能启用。', OWNER:'请先切回机主用户。', ROOT:'KernelSU 尚未提供 root 权限。',
      REBOOT:'模块状态有变更，请正常重启后再试。', BUSY:'另一个操作正在进行，请稍后再试。', CONFLICT:'应用安装记录或规则有变化。请先撤销本页改动，再重新读取。',
      SIZE:'规则总大小不能超过 16 KiB。', RULES:'规则无效或分区标记生成失败。', LABEL:'无法设置标记权限。', PACKAGES:'应用列表有变化或包含不可用的包。请恢复缺失应用为跟随系统，或重新读取。',
      REFRESH:'资源库未能刷新。请在本页点「重开资源库」重试。', UNKNOWN:'未能确认结果，请重新读取规则。', TIMEOUT:'操作超时，请重新读取并确认规则。'
    }
  },
  en: {
    menu:'Back to menu', library:'Library sections', libraryIntro:'Assign apps to library sections and import or export rules as TXT files.',
    pendingEdits:n=>n+' pending',
    help:'How sections work', close:'Close', mounted:'Mounted', unmounted:'Not mounted', unavailable:'Unavailable',
    loading:'Loading…', saving:'Saving…', reload:'Reload apps and rules', search:'Search apps or package names',
    all:'All', assigned:'Assigned', changed:'Pending', auto:'Default', app:'Apps', game:'Entertainment',
    reopen:'Reopen library', refreshed:'Library reopened', refreshing:'Reopening…', undo:'Undo', apply:'Save & refresh', missing:'Missing app · Select Default', none:'No matching apps', clean:'No pending changes',
    noRules:'All apps use their default section', noApps:'No eligible apps installed', done:'Saved and refreshed', saved:'Saved',
    expired:n=>n+' expired '+(n===1?'rule':'rules')+' removed. Reopen the library to refresh its sections.', nChanges:n=>n+(n===1?' change':' changes'), nAssigned:n=>n+' assigned', other:'切换为中文',
    guide:'Assign only trusted third-party apps. Default removes the rule. Saving closes and reopens the library. No module reinstall or headset reboot is needed.',
    types:[['All','Includes apps and entertainment recognized by the library.'],['Apps','Select Apps to request this section.'],['Entertainment','Select Entertainment for games and other entertainment.'],['Window','Depends on display mode and may overlap other sections.'],['Update','The store checks for available updates.'],['Not Installed','Based on your store account and installed apps.'],['Unknown','Determined by the system. Apps the store does not recognize usually return here after you remove their rules.']],
    limits:'Store categories may take priority. Assignments may affect unknown source warnings. Uninstalling or reinstalling an app clears its old rule on the next installation check.',
    privacy:'App information stays on this headset. This module leaves installer records, Dock pins and app data untouched.',
    errors:{
      BRIDGE:'Open this WebUI from the module in KernelSU.', MOUNT:'Section folders are not mounted. Enable meta-overlayfs, reboot normally and wait for automatic root.',
      FIRMWARE:'Check the system library com.pvr.appmanager, section folders and app list. If setup skipped sections, reinstall the module to enable them.', OWNER:'Switch to the device owner first.', ROOT:'KernelSU root is unavailable.',
      REBOOT:'Module status changed. Reboot normally and try again.', BUSY:'Another operation is running. Try again shortly.', CONFLICT:'Apps or rules changed in another session. Undo your pending edits and reload.',
      SIZE:'Keep the rules under 16 KiB.', RULES:'Invalid rules or marker generation failed.', LABEL:'Could not set marker permissions.', PACKAGES:'Some apps are unavailable. Set missing apps to Default or reload the list.',
      REFRESH:'Could not refresh the library. Try Reopen library on this page.', UNKNOWN:'Could not confirm the result. Reload to check the rules.', TIMEOUT:'Request timed out. Reload to confirm saved rules.'
    }
  }
};
const $ = id => document.getElementById(id);
const storageKey = 'picoxr_tools.language';
let lang = /^zh/i.test(navigator.language) ? 'zh' : 'en';
try { const choice = localStorage.getItem(storageKey); if (choice === 'en' || choice === 'zh') lang = choice; } catch {}
const t = () => strings[lang];
const validPkg = p => typeof p === 'string' && p.length <= 220 && !/^(com\.)?android\./i.test(p) && /^[a-zA-Z]\w*(?:\.[a-zA-Z]\w*)+$/.test(p);
const revisionPattern = /^[0-9a-f]{64}$/;
const moduleShell = 'ASH_STANDALONE=1 /data/adb/ksu/bin/busybox sh /data/adb/modules/picoxr_tools/';
let apps = [], saved = new Map(), draft = new Map(), revision = '', mounted = false;
let expired = 0, filter = 'all', busy = '', error = '', result = '', sequence = 0;
let page = 'menu';
const scripts={manage:'manage.sh',backup:'backup.sh',power:'power.sh',awake:'awake.sh',adb:'adb.sh'};
function exec(args,tool='manage') {
  const command = moduleShell + scripts[tool] + ' ';
  return new Promise((resolve, reject) => {
    if (!window.ksu || typeof window.ksu.exec !== 'function') return reject('BRIDGE');
    const callback = '__picoxr' + (++sequence);
    const timeout = setTimeout(() => { delete window[callback]; reject('TIMEOUT'); }, 45000);
    window[callback] = (code, stdout) => {
      clearTimeout(timeout);
      delete window[callback];
      resolve({code:Number(code),out:String(stdout || '').replace(/\r/g, '')});
    };
    try { window.ksu.exec(command + args, '{}', callback); }
    catch { clearTimeout(timeout); delete window[callback]; reject('BRIDGE'); }
  });
}
function statusError(out) {
  const match = /^ERROR ([A-Z]+)$/m.exec(out);
  return match ? match[1] : 'UNKNOWN';
}
function parse(out) {
  const rules = new Map(), pkgs = new Set();
  const version = /^REV ([a-f0-9]{64})$/m.exec(out), mount = /^MOUNT ([01])$/m.exec(out);
  if (!version || !mount || !/^END$/m.test(out)) throw 'UNKNOWN';
  for (const line of out.split('\n')) {
    const [type,pkg,tab,extra] = line.split(' ');
    if (type === 'PKG' && validPkg(pkg)) pkgs.add(pkg);
    if (type === 'RULE') {
      if (!validPkg(pkg) || !['app','game'].includes(tab) || rules.has(pkg) || extra !== undefined) throw 'RULES';
      rules.set(pkg,tab);
    }
  }
  expired=Number((/^EXPIRED ([0-9]+)$/m.exec(out)||[])[1]||0);
  const labels = new Map();
  try {
    for (const entry of JSON.parse(window.ksu.getPackagesInfo(JSON.stringify([...pkgs])))) {
      if (pkgs.has(entry.packageName) && typeof entry.appLabel === 'string') {
        labels.set(entry.packageName,entry.appLabel.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,120));
      }
    }
  } catch {} // Older managers may only provide package names.
  apps = [...new Set([...rules.keys(),...pkgs])].map(pkg=>({pkg,label:labels.get(pkg) || pkg,missing:!pkgs.has(pkg)}));
  apps.sort((a,b)=>Number(b.missing)-Number(a.missing) || Number(rules.has(b.pkg))-Number(rules.has(a.pkg)) || a.label.localeCompare(b.label));
  saved = rules; draft = new Map(saved); revision = version[1]; mounted = mount[1] === '1';
}
const changed = pkg => saved.get(pkg) !== draft.get(pkg);
const countChanges = () => apps.filter(a=>changed(a.pkg)).length;
function node(tag,cls,text) {
  const el=document.createElement(tag);
  if (cls) el.className=cls;
  if (text !== undefined) el.textContent=text;
  return el;
}
function updateTitle() {
  $('pageTitle').textContent=page==='menu'?document.title:t()[page];
}
function setLanguage() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  updateTitle();
  document.querySelectorAll('[data-t]').forEach(el=>el.textContent=t()[el.dataset.t]);
  document.querySelectorAll('[data-hint]').forEach(el=>{
    el.title=t()[el.dataset.hint]; el.setAttribute('aria-label',el.title);
  });
  $('language').querySelector('span').textContent=lang==='zh'?'EN':'中文';
  $('language').setAttribute('aria-label',t().other);
  $('query').placeholder=t().search; $('query').setAttribute('aria-label',t().search);
  $('types').replaceChildren();
  for (const [title,description] of t().types) $('types').append(node('dt','',title),node('dd','',description));
  render();
}
function optionState(row,app) {
  const choice=draft.get(app.pkg) || 'auto';
  row.classList.toggle('edited',changed(app.pkg));
  row.querySelectorAll('button').forEach(btn=>{
    btn.setAttribute('aria-pressed',String(btn.dataset.tab===choice));
    btn.disabled=!!busy || !mounted || (app.missing && btn.dataset.tab!=='auto');
  });
}
function entry(app) {
  const row=node('div','entry'), ident=node('div','ident'), info=node('div','info');
  const icon=node('div','app-icon',Array.from(app.label)[0].toUpperCase());
  icon.setAttribute('aria-hidden','true');
  if (!app.missing) {
    const img=node('img');
    img.alt=''; img.loading='lazy'; img.onerror=()=>img.remove();
    img.src='ksu://icon/'+app.pkg; icon.append(img);
  }
  info.append(node('strong','',app.label));
  if (app.label!==app.pkg) info.append(node('small','',app.pkg));
  if (app.missing) info.append(node('small','missing',t().missing));
  ident.append(icon,info);
  const group=node('div','options');
  group.setAttribute('role','group'); group.setAttribute('aria-label',app.label);
  for (const tab of ['auto','app','game']) {
    const btn=node('button',tab==='auto'?'':'mark',t()[tab]);
    btn.type='button'; btn.dataset.tab=tab;
    btn.onclick=()=>{
      if (busy || !mounted || (draft.get(app.pkg)||'auto')===tab) return;
      if (tab==='auto') draft.delete(app.pkg); else draft.set(app.pkg,tab);
      result=''; error='';
      if ((filter==='assigned' && !draft.has(app.pkg)) || (filter==='changed' && !changed(app.pkg))) render();
      else { optionState(row,app); meta(); }
    };
    group.append(btn);
  }
  row.append(ident,group); optionState(row,app); return row;
}
function meta() {
  const dirty=countChanges(), counts={all:apps.length,assigned:draft.size,changed:dirty};
  $('edits').hidden=!dirty;
  $('edits').textContent=dirty?t().pendingEdits(dirty):'';
  document.querySelectorAll('[data-filter]').forEach(btn=>{
    btn.setAttribute('aria-pressed',String(btn.dataset.filter===filter));
    btn.querySelector('b').textContent=counts[btn.dataset.filter];
  });
  $('health').textContent=busy?t()[busy]:!revision?t().unavailable:mounted?t().mounted:t().unmounted;
  $('health').className=busy?'':mounted?'ok':'bad';
  $('summary').textContent=busy?t()[busy]:dirty?t().nChanges(dirty):result?t()[result]:revision?t().nAssigned(draft.size):'';
  $('reset').disabled=!dirty||!!busy;
  $('save').disabled=!!busy||!mounted;
  $('save').querySelector('span').textContent=dirty?t().apply:t().reopen;
  $('save').querySelector('use').setAttribute('href',dirty?'#check':'#loop');
  $('reload').disabled=!!busy||dirty>0;
  $('backups').disabled=!!busy||!revision;
  const problem=error || (revision && !mounted ? 'MOUNT' : '');
  $('notice').hidden=!problem && !expired;
  $('notice').textContent=problem ? t().errors[problem]||t().errors.UNKNOWN : expired?t().expired(expired):'';
}
function render() {
  const q=$('query').value.toLowerCase().trim(), fragment=document.createDocumentFragment();
  for (const app of apps) {
    if (filter==='assigned' && !draft.has(app.pkg)) continue;
    if (filter==='changed' && !changed(app.pkg)) continue;
    if (q && !(app.label+' '+app.pkg).toLowerCase().includes(q)) continue;
    fragment.append(entry(app));
  }
  $('empty').hidden=!!fragment.childElementCount || !!busy || !revision;
  $('empty').textContent=q?t().none:filter==='changed'?t().clean:filter==='assigned'?t().noRules:t().noApps;
  $('entries').replaceChildren(fragment); meta();
}
async function load() {
  if (busy||countChanges()) return;
  expired=0; busy='loading'; result=''; error=''; render();
  try {
    const {code,out}=await exec('list');
    if (code) throw statusError(out);
    parse(out);
  } catch (e) {
    error=e; revision=''; mounted=false; apps=[]; saved.clear(); draft.clear();
  } finally { busy=''; render(); $('scroll').scrollTop=0; }
}
async function save() {
  if (busy||!mounted||!revisionPattern.test(revision)) return;
  if (!countChanges()) {
    busy='refreshing'; error=''; result=''; render();
    try {
      const {code,out}=await exec('refresh');
      if (code || !/^REFRESHED$/m.test(out)) throw statusError(out);
      parse(out); expired=0; result='refreshed';
    } catch(e) { error=e; }
    finally { busy=''; render(); if (error) $('scroll').scrollTop=0; }
    return;
  }
  busy='saving'; error=''; result=''; render();
  try {
    let rules='';
    for (const [pkg,tab] of draft) {
      if (!validPkg(pkg)||!['app','game'].includes(tab)) throw 'RULES';
      if (!apps.some(a=>a.pkg===pkg && !a.missing)) throw 'PACKAGES';
      rules+=pkg+' '+tab+'\n';
    }
    if (rules.length>16384) throw 'SIZE';
    const payload=btoa(rules);
    const {code,out}=await exec("save "+revision+" '"+payload+"'");
    const commit=/^SAVED ([0-9a-f]{64})$/m.exec(out);
    if (!commit) throw statusError(out);
    revision=commit[1]; saved=new Map(draft); result='saved';
    if (code || !/^REFRESHED$/m.test(out)) throw 'REFRESH';
    expired=0; result='done';
    if (filter==='changed') filter='all';
  } catch(e) {
    error=e;
    if (e==='MOUNT'||e==='REBOOT') mounted=false;
  } finally { busy=''; render(); if (error) $('scroll').scrollTop=0; }
}
const tools=['library','awake','adb'];
function showPage(next) {
  if (next===page) return;
  const from=page;
  page=next;
  for (const id of ['menu','logo']) $(id).hidden=page!=='menu';
  for (const id of ['libraryTools','health','about','scroll','actions']) $(id).hidden=page!=='library';
  $('toMenu').hidden=page==='menu';
  $('awakePane').hidden=page!=='awake';
  $('adbPane').hidden=page!=='adb';
  updateTitle();
  if (page==='menu') $(from).focus({preventScroll:true});
  else $('pageTitle').focus({preventScroll:true});
  // load() deliberately skips a refresh while any changes are pending.
  if (page==='library') load();
  document.dispatchEvent(new Event('toolchange'));
}
for (const tool of tools) {
  $(tool).onclick=()=>{
    // Some WebView hosts do not expose the history API.
    try { history.pushState({tool},''); } catch {}
    showPage(tool);
  };
}
window.addEventListener('popstate',event=>{
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  const tool=event.state?.tool;
  showPage(tools.includes(tool)?tool:'menu');
});
$('toMenu').onclick=()=>{
  if (history.state?.tool===page) history.back();
  else showPage('menu');
};
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && page!=='menu' && !document.querySelector('dialog[open]')) $('toMenu').click();
});
$('language').onclick=()=>{
  lang=lang==='zh'?'en':'zh';
  try { localStorage.setItem(storageKey,lang); } catch {}
  setLanguage();
};
$('about').onclick=()=>$('help').showModal();
$('dismiss').onclick=()=>$('help').close();
$('reload').onclick=load; $('save').onclick=save;
$('reset').onclick=()=>{draft=new Map(saved); error=''; result=''; render();};
$('query').oninput=()=>{render(); $('scroll').scrollTop=0;};
document.querySelectorAll('[data-filter]').forEach(btn=>btn.onclick=()=>{
  filter=btn.dataset.filter; render(); $('scroll').scrollTop=0;
});
document.addEventListener('visibilitychange',()=>{
  if (page==='library' && document.visibilityState==='visible' && !$('backupPane').open && revision) load();
});
document.addEventListener('DOMContentLoaded',setLanguage);
