'use strict';
(() => {
  Object.assign(strings.zh,{
    adb:'ADB 调试', adbIntro:'开机启用传统 ADB TCP 连接，固定使用 5555 端口。',
    adbAuto:'开机启用 ADB TCP 5555', adbProtocol:'传统 ADB TCP · 无需配对码', adbRefresh:'刷新端口状态和地址',
    adbHelp:'下次开机并获得 root 后生效。开关不会改变当前连接，关闭后请重启以停止本模块开启的监听。',
    adbConnect:'电脑连接命令', adbHost:'头显IP',
    adbAuth:'建议先通过 USB 授权电脑，再从同一局域网连接。模块不会自动批准新电脑，也不会修改已信任的密钥。',
    adbCaution:'传统 ADB TCP 不加密通信内容。仅在可信网络中启用，避免将端口暴露到公网。',
    adbState:{ON:'ADB 正在监听 5555', OFF:'5555 未监听', OCCUPIED:'5555 已被其他进程占用', UNKNOWN:'无法确认端口状态'},
    adbErrors:{
      FIRMWARE:'当前系统的 ADB 服务不可用，请稍后刷新。',
      AUTH:'无法确认系统已启用 ADB 密钥验证，已阻止自动开启。',
      CUSTOM:'系统指定了自定义 ADB 监听地址，模块不会覆盖该配置。',
      WRITE:'无法保存开机设置，请刷新后重试。', UNKNOWN:'无法读取 ADB 设置，请刷新后重试。'
    }
  });
  Object.assign(strings.en,{
    adb:'ADB debugging', adbIntro:'Start classic ADB over TCP on port 5555 at boot.',
    adbAuto:'Start ADB TCP 5555 at boot', adbProtocol:'Classic ADB TCP · No pairing code', adbRefresh:'Refresh port status and IP address',
    adbHelp:'Takes effect after root is available at the next boot. This switch leaves current connections alone. Reboot after turning it off to stop the listener started by this module.',
    adbConnect:'Connect from your computer', adbHost:'HEADSET_IP',
    adbAuth:'Authorize your computer over USB first, then connect on the same local network. This module never approves new computers or changes trusted keys.',
    adbCaution:'Classic ADB TCP traffic is unencrypted. Use only on trusted networks and keep this port off the public internet.',
    adbState:{ON:'ADB is listening on 5555', OFF:'Port 5555 is closed', OCCUPIED:'Another process is using 5555', UNKNOWN:'Port status unknown'},
    adbErrors:{
      FIRMWARE:'The system ADB service is unavailable. Refresh to check again.',
      AUTH:'Cannot confirm that ADB key authentication is enabled. Automatic startup is blocked.',
      CUSTOM:'A custom ADB listen address is already configured. This module will leave it unchanged.',
      WRITE:'Could not save the boot setting. Refresh and try again.', UNKNOWN:'Could not read ADB settings. Refresh and try again.'
    }
  });
  const toggle=$('autoAdb'), refresh=$('readAdb');
  let pref=false, status='UNKNOWN', ip='', guard='', error='', pending=false, loaded=false;
  function renderAdb() {
    toggle.disabled=pending||!loaded||(!pref && guard!=='OK');
    refresh.disabled=pending;
    $('adbStatus').classList.toggle('on',status==='ON');
    $('adbState').textContent=pending&&!loaded?t().loading:t().adbState[status];
    $('adbCommand').textContent='adb connect '+(ip||t().adbHost)+':5555';
    const problem=error||(guard!=='OK'?guard:'');
    $('adbWarning').hidden=!problem;
    $('adbWarning').textContent=problem?t().adbErrors[problem]||t().errors[problem]||t().adbErrors.UNKNOWN:'';
  }
  async function request(action='overview') {
    if (pending) return;
    pending=true;
    error='';
    renderAdb();
    try {
      const {code,out}=await exec(action,'adb');
      if (code) throw statusError(out);
      const auto=/^AUTO ([01])$/m.exec(out), port=/^PORT (ON|OFF|OCCUPIED|UNKNOWN)$/m.exec(out);
      const gate=/^GUARD (OK|AUTH|CUSTOM|FIRMWARE)$/m.exec(out);
      if (!auto||!port||!gate) throw 'UNKNOWN';
      pref=auto[1]==='1';
      status=port[1];
      guard=gate[1];
      ip=/^IP ((?:\d{1,3}\.){3}\d{1,3})$/m.exec(out)?.[1]||'';
      loaded=true;
    } catch(e) {
      loaded=false; status='UNKNOWN'; ip='';
      error=e==='TIMEOUT'?'UNKNOWN':e;
    } finally {
      toggle.checked=pref;
      pending=false;
      renderAdb();
    }
  }
  function onVisible() {
    if (page==='adb' && document.visibilityState==='visible') request();
  }
  toggle.onchange=()=>request(toggle.checked?'configure on':'configure off');
  refresh.onclick=()=>request();
  $('language').addEventListener('click',renderAdb);
  document.addEventListener('toolchange',onVisible);
  document.addEventListener('visibilitychange',onVisible);
})();
