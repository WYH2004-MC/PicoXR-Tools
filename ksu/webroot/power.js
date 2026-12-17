'use strict';
(() => {
  Object.assign(strings.zh,{
    preventSleep:'防止自动休眠', sleepModel:'已在国行 PICO 4 Ultra（5.15.4.U）上测试，其他机型未测试。',
    stationary:'佩戴时禁止静置休眠', stationaryHelp:'佩戴头显时，长时间静止也保持唤醒。',
    unworn:'摘下后禁止休眠', unwornHelp:'阻止未佩戴超时休眠。摘下后屏幕仍可能调暗。',
    policyHelp:'两个开关独立生效，无需启动保活脚本。下次开机取得 root 后自动应用，电源键仍可手动休眠。',
    policyRefresh:'重新读取防休眠设置', policySession:'自动唤醒脚本',
    policyDrift:'系统属性与设置不一致，请关闭后重新开启。', policyExternal:'系统属性已是目标值。',
    policyErrors:{
      PROPERTY:'无法读写系统属性，请检查 KernelSU 的 resetprop 后刷新。',
      WRITE:'未能保存设置，请刷新后重试。', PREF:'保存的防休眠设置无效。',
      UNKNOWN:'无法确认防休眠设置，请刷新核对。'
    }
  });
  Object.assign(strings.en,{
    preventSleep:'Prevent sleep', sleepModel:'Tested on PICO 4 Ultra with CN firmware 5.15.4.U. Other models are untested.',
    stationary:'Stay awake when still', stationaryHelp:'Prevent inactivity sleep while wearing the headset.',
    unworn:'Stay awake when removed', unwornHelp:'Stop the removal timeout. The display can still dim.',
    policyHelp:'These switches work independently without the wake script. They reapply after root loads at boot. The power button still puts the headset to sleep.',
    policyRefresh:'Refresh sleep settings', policySession:'Auto wake script',
    policyDrift:'The system property does not match this setting. Turn the switch off and on again.', policyExternal:'The system property already has the requested value.',
    policyErrors:{
      PROPERTY:'Cannot access system properties. Check KernelSU resetprop and refresh.',
      WRITE:'Could not save settings. Refresh and try again.', PREF:'The saved sleep settings are invalid.',
      UNKNOWN:'Could not confirm the sleep settings. Refresh to check.'
    }
  });
  const policies=['stationary','unworn'];
  let saved=null, pending=false, problem='', failedPolicy='';
  function renderPolicies() {
    $('readPolicies').disabled=pending;
    for (const id of policies) {
      const input=$(id), note=$(id+'Note'), state=saved?.[id];
      input.disabled=pending||!state||!!problem;
      if (!pending) input.checked=!!state?.enabled;
      let message='';
      if (id===failedPolicy) message=t().policyErrors.PROPERTY;
      else if (state && state.enabled!==state.applied) message=state.enabled?t().policyDrift:t().policyExternal;
      note.hidden=!message;
      note.textContent=message;
    }
    const warning=$('policyWarning');
    warning.hidden=!problem;
    warning.textContent=problem?t().policyErrors[problem]||t().errors[problem]||t().policyErrors.UNKNOWN:'';
  }
  async function request(action='overview') {
    if (pending) return;
    pending=true; problem=''; failedPolicy=''; renderPolicies();
    try {
      const {code,out}=await exec(action,'power');
      if (code) throw statusError(out);
      const next={};
      for (const [,id,enabled,applied] of out.matchAll(/^POLICY (stationary|unworn) ([01]) ([01])$/gm)) {
        next[id]={enabled:enabled==='1',applied:applied==='1'};
      }
      if (!policies.every(id=>next[id])) throw 'UNKNOWN';
      saved=next;
    } catch(e) {
      // A property write may fail on one switch while the other still works.
      if (e==='PROPERTY' && saved && action.startsWith('configure ')) {
        failedPolicy=action.split(' ')[1];
      } else {
        problem=e==='TIMEOUT'?'UNKNOWN':e;
      }
    } finally {
      pending=false; renderPolicies();
    }
  }
  function checkVisible() {
    if (page==='awake' && document.visibilityState==='visible') request();
  }
  for (const id of policies) {
    $(id).onchange=()=>request('configure '+id+($(id).checked?' on':' off'));
  }
  $('readPolicies').onclick=()=>request();
  $('language').addEventListener('click',renderPolicies);
  document.addEventListener('toolchange',checkVisible);
  document.addEventListener('visibilitychange',checkVisible);
})();
