'use strict';
(() => {
  Object.assign(strings.zh,{
    awake:'休眠与唤醒', awakeIntro:'分别控制静置和摘下后的休眠，设置自动唤醒脚本。',
    awakeOn:'保活中', awakeOff:'未开启', paused:'已暂停', wakeInterval:'检查间隔', wakeDuration:'持续时间',
    wakeStart:'开始保活', wakeStop:'停止保活', wakeWait:'请稍候…', sessionUpdate:'刷新保活状态',
    awakeDesc:'按头显电源键休眠时，无限时长的保活会暂停，头显醒来后自动恢复。定时保活会结束。静置、摘下头显等原因触发休眠时，脚本会自动唤醒头显。',
    wakePaused:'已暂停，等待头显唤醒',
    autoWakeLabel:'开机自动保活', autoWakeHelp:'开启后，下次开机完成自动 root 时按上面的间隔和时长启动。开关不影响本次保活。',
    autoWakeFail:'无法确认开机设置是否已保存，请刷新核对。',
    wakeUnsupported:'无法读取电源状态或调用系统唤醒键。请刷新后再试。',
    wakeCaution:'关闭页面或断开电脑后保活仍会运行。使用结束后请停止保活，减少耗电和发热。',
    untilStop:'直到手动停止', remaining:n=>'剩余约 '+n+' 分钟', seconds:n=>n+' 秒',
    duration:n=>n<60?n+' 分钟':n/60+' 小时', wakes:n=>'已发送 '+n+' 次唤醒键',
    noLease:'系统未授予临时 CPU 唤醒锁，深度休眠后可能无法及时唤醒。', checkFailed:'检查电源状态或发送唤醒键失败，连续失败 5 次会停止。',
    wakeFail:'无法确认保活状态，请刷新重试。', startFail:'保活未能启动，请刷新状态。', stopFail:'正在等待脚本退出，请刷新确认。'
  });
  Object.assign(strings.en,{
    awake:'Sleep & wake', awakeIntro:'Control sleep when still or removed, and configure automatic wake-up.',
    awakeOn:'Active', awakeOff:'Off', paused:'Paused', wakeInterval:'Check interval', wakeDuration:'Duration',
    wakeStart:'Start session', wakeStop:'Stop session', wakeWait:'Please wait…', sessionUpdate:'Refresh session status',
    awakeDesc:'Pressing the headset power button ends timed sessions. “Until stopped” sessions resume when the headset wakes. The script wakes the headset after other sleep events, including inactivity or removal.',
    wakePaused:'Paused until the headset wakes',
    autoWakeLabel:'Start at boot', autoWakeHelp:'After KernelSU loads at the next boot, start with the interval and duration above. This switch leaves the current session unchanged.',
    autoWakeFail:'Could not confirm the startup setting. Refresh to check.',
    wakeUnsupported:'Power status or the wake key is unavailable. Refresh to check again.',
    wakeCaution:'The session continues after you close this page or disconnect the PC. Stop it when finished to reduce heat and battery use.',
    untilStop:'Until stopped', remaining:n=>'About '+n+' min left', seconds:n=>n+' sec',
    duration:n=>n<60?n+' min':n/60+(n===60?' hour':' hours'), wakes:n=>n+(n===1?' wake key sent':' wake keys sent'),
    noLease:'The temporary CPU wake lock is unavailable. Deep sleep may delay wake-up.', checkFailed:'The power check or wake key failed. Five consecutive failures end this session.',
    wakeFail:'Cannot confirm the session state. Refresh to retry.', startFail:'Could not start. Refresh to check the status.', stopFail:'Waiting for the session to stop. Refresh to confirm.'
  });
  const toggle=$('toggleWake'), auto=$('autoWake'), badge=$('wakeBadge');
  let session=null, pending=false, checked=false, boot=null, timer, errorKey='';
  function labels() {
    const running=!!session, paused=session?.state==='Paused';
    badge.hidden=!checked||!running;
    badge.textContent=badge.hidden?'':paused?t().paused:t().awakeOn;
    badge.classList.toggle('active',running&&!paused);
    for (const opt of $('seconds').options) opt.textContent=t().seconds(Number(opt.value));
    for (const opt of $('minutes').options) opt.textContent=opt.value==='0'?t().untilStop:t().duration(Number(opt.value));
    toggle.textContent=pending?t().wakeWait:running?t().wakeStop:t().wakeStart;
    toggle.disabled=pending||(!checked&&!running);
    auto.disabled=pending||!checked;
    $('readSession').disabled=pending;
    $('seconds').disabled=$('minutes').disabled=pending||running;
    $('sessionStatus').classList.toggle('on',checked&&running&&!paused);
    toggle.classList.toggle('stop',running);
    $('awakeState').textContent=!checked?(pending?t().loading:t().unavailable):paused?t().wakePaused:running?t().awakeOn:t().awakeOff;
    $('sessionInfo').textContent='';
    let warning=errorKey?(t().errors[errorKey]||t()[errorKey]||t().wakeFail):'';
    if (checked && running) {
      const {minutes,start,wakes,lease,errors,now}=session;
      const left=Math.max(0,Math.ceil((Number(start)+Number(minutes)*60-Number(now))/60));
      $('sessionInfo').textContent=(minutes==='0'?t().untilStop:t().remaining(left))+' · '+t().wakes(Number(wakes));
      warning=errors!=='0'?t().checkFailed:!paused && lease==='0'?t().noLease:'';
    }
    $('wakeWarning').textContent=warning;
    $('wakeWarning').hidden=!warning;
  }
  function display(out,includeBoot) {
    const m=/^RUN (3|5|10) (0|15|30|60|120|240|480) (\d+) (\d+) ([01]) (Awake|Dreaming|Dozing|Asleep|Paused|unknown) (\d+)\nNOW (\d+)$/m.exec(out);
    if (!m && !/^OFF$/m.test(out)) throw 'UNKNOWN';
    if (includeBoot) {
      const pref=/^AUTO (?:0|1 (3|5|10) (0|15|30|60|120|240|480))$/m.exec(out);
      if (!pref) throw 'UNKNOWN';
      boot=pref[1]?pref:null;
    }
    auto.checked=!!boot;
    const options=m||boot;
    if (options) { $('seconds').value=options[1]; $('minutes').value=options[2]; }
    session=m && {minutes:m[2],start:m[3],wakes:m[4],lease:m[5],state:m[6],errors:m[7],now:m[8]};
    checked=true; errorKey='';
  }
  async function request(action='overview') {
    if (pending) return;
    pending=true; clearTimeout(timer);
    const saving=action.startsWith('configure ');
    if (action==='overview' && checked) {
      auto.disabled=toggle.disabled=$('seconds').disabled=$('minutes').disabled=true;
    } else labels();
    try {
      const {code,out}=await exec(action,'awake');
      if (code) throw statusError(out);
      display(out,action==='overview'||saving);
    } catch(e) {
      checked=false;
      auto.checked=!!boot;
      if (boot) { $('seconds').value=boot[1]; $('minutes').value=boot[2]; }
      const failures={START:'startFail',STOP:'stopFail',UNKNOWN:'wakeFail',TIMEOUT:'wakeFail'};
      errorKey=e==='FIRMWARE'?'wakeUnsupported':saving?'autoWakeFail':failures[e]||e;
    } finally {
      pending=false; labels();
      if (session && (page==='menu'||page==='awake') && document.visibilityState==='visible') {
        timer=setTimeout(()=>request(),page==='awake'?5000:30000);
      }
    }
  }
  function refreshStatus() {
    clearTimeout(timer);
    if (document.visibilityState==='visible' && (page==='menu'||page==='awake')) request();
  }
  $('readSession').onclick=()=>request();
  function withOptions(command) {
    const sec=$('seconds').value, min=$('minutes').value;
    if (/^(3|5|10)$/.test(sec) && /^(0|15|30|60|120|240|480)$/.test(min)) request(command+' '+sec+' '+min);
  }
  auto.onchange=()=>auto.checked?withOptions('configure'):request('configure off');
  $('seconds').onchange=$('minutes').onchange=()=>{
    if (checked && auto.checked) withOptions('configure');
  };
  toggle.onclick=()=>{
    if (pending) return;
    if (session) { request('stop'); return; }
    if (checked) withOptions('start');
  };
  $('language').addEventListener('click',labels);
  document.addEventListener('toolchange',refreshStatus);
  document.addEventListener('visibilitychange',refreshStatus);
  document.addEventListener('DOMContentLoaded',refreshStatus);
})();
