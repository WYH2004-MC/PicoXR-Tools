# PicoXR-Tools

[English](README.en.md) · [下载正式版](https://github.com/WYH2004-MC/PicoXR-Tools/releases/latest) · [更新日志](changelog.md)

面向 PICO 头显的 KernelSU 模块。

![PicoXR-Tools 主菜单，包含资源库分区、休眠与唤醒、ADB 调试](assets/menu-zh.png)

## 功能

- 按包名指定资源库分区（应用或娱乐）
- 刷新资源库并自动清理失效规则
- 禁止佩戴时静置休眠
- 禁止摘下头显后休眠
- 自动唤醒与开机保活（定时或不限时）
- 开机启用网络 ADB（TCP 5555）
- 中英文 WebUI

## 兼容性

以上功能已在 **国行 PICO 4 Ultra（P4U）** 的 **5.15.4.U** 系统上测试。其他 PICO 机型理论上也可使用，尚未实测。

## 安装与更新

- **PICO 4 Ultra（P4U）** 可使用 [KernelSU_Sparrow](https://github.com/aeongdesu/KernelSU_Sparrow/) 获取临时 root 权限。请先查看[固件支持列表](https://github.com/aeongdesu/KernelSU_Sparrow/#supported-firmwares)。
- 使用**其他 PICO 机型**时，请先确认设备兼容性。按常规方式安装需自行解锁 Bootloader（BL）并[安装 KernelSU](https://kernelsu.org/zh_CN/guide/installation.html)。

1. 在 KernelSU 中安装并启用挂载元模块，推荐使用 [meta-overlayfs](https://github.com/KernelSU-Modules-Repo/meta-overlayfs/releases)。若刚安装元模块，请先重启。
2. 从 [Releases](https://github.com/WYH2004-MC/PicoXR-Tools/releases) 下载 **`PicoXR-Tools.zip`**，在 KernelSU 模块页安装该 ZIP。
3. 正常重启头显，等待 KernelSU 加载完成，打开 **PicoXR-Tools → WebUI**。

后续可在 KernelSU 管理器中检查并安装更新。

> [!WARNING]
> 网络 ADB 默认关闭。部分固件可能允许新设备在没有确认弹窗的情况下连接，请仅在可信网络中启用。

<details>
<summary>从源码构建与发布</summary>

准备 Python 3、JDK 21 和以下三个文件。可将文件放入 `.local/ksu-sdk/`，也可通过环境变量指定各自的绝对路径。

| 文件 | 来源 | 环境变量 |
| --- | --- | --- |
| `aapt2` | Android SDK Build Tools 34.0.0 | `AAPT2` |
| `android.jar` | Android SDK Platform 34 | `ANDROID_JAR` |
| `r8-8.3.37.jar` | [Google Maven](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.3.37/r8-8.3.37.jar) | `R8_JAR` |

```sh
python3 build_ksu.py
python3 build_ksu.py --release --tag v1.0.0
```

第一条命令在项目根目录生成安装包。第二条在 `dist/` 生成安装包、`update.json` 和 `changelog.md`，不上传文件。使用 `--file` 可指定其他初始规则文件。

向 GitHub 推送新的 `v主版本.次版本.修订号` 标签后，[发布工作流](.github/workflows/release.yml) 从标签生成版本信息并发布三个附件。发布说明取自 [changelog.md](changelog.md)。若文件与上次正式版相同，工作流会使用这段时间的提交标题。

</details>

## 致谢

感谢 [aeongdesu](https://github.com/aeongdesu) 维护 [KernelSU_Sparrow](https://github.com/aeongdesu/KernelSU_Sparrow/)，为 PICO 4 Ultra 用户提供基于 DFRoot 的 KernelSU 临时 root 方案。
