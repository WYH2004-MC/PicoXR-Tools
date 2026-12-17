## 首个正式版

在 KernelSU 中启用 meta-overlayfs 后，安装 `PicoXR-Tools.zip` 并正常重启。打开模块 WebUI 即可使用中英文界面。

- **资源库分区**　按包名指定第三方应用的分区。首次安装时，若已装有 VRChat 或 YouTube VR，默认将前者归入「娱乐」，后者归入「应用」。支持恢复系统分类、清理失效规则和刷新资源库。
- **TXT 备份与恢复**　导出已保存的规则，导入时预览差异，选择合并或整份替换。
- **防止自动休眠**　分别控制静置和摘下头显后的休眠，无需后台脚本。已在国行 PICO 4 Ultra（5.15.4.U）上测试，其他机型未测试。
- **自动唤醒**　每 3、5 或 10 秒检查一次，可定时、无限运行或开机启动。识别到电源键休眠时，定时任务结束，无限任务暂停至下次唤醒。
- **网络 ADB**　可在开机后开启 TCP 5555，查看端口状态和连接命令。默认关闭，仅在可信网络中启用。
- **模块更新**　支持通过 KernelSU 管理器检查后续正式版。

安装不限定 PICO 机型。分区功能按系统资源库包名、分区目录和应用列表判断可用性，不满足条件时跳过分区。

## First stable release

Enable meta-overlayfs in KernelSU, install `PicoXR-Tools.zip`, then reboot normally. The module WebUI supports English and Simplified Chinese.

- **Library sections** — Assign installed apps by package name. On first install, VRChat goes to Entertainment and YouTube VR to Apps if present. Restore system defaults, clear stale rules and refresh the library.
- **TXT backups** — Export saved rules and preview changes before merging or replacing them.
- **Sleep prevention** — Control inactivity and headset removal independently without a background script. Tested on PICO 4 Ultra with CN firmware 5.15.4.U. Other models are untested.
- **Auto-wake** — Check every 3, 5 or 10 seconds. Choose a timer, run indefinitely or start at boot. Power-button sleep ends a timed session and pauses an unlimited session until the headset wakes.
- **ADB over TCP** — Optionally start port 5555 at boot and view the listener status and connection command. Off by default. Use only on trusted networks.
- **Module updates** — Check for future stable releases in KernelSU Manager.

Installation accepts any PICO model. Setup skips library sections if the system library package, section folders or app list are unavailable.
