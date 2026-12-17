# PicoXR-Tools

[简体中文](README.md) · [Latest release](https://github.com/WYH2004-MC/PicoXR-Tools/releases/latest) · [Release notes](changelog.md)

A KernelSU module for PICO headsets.

![PicoXR-Tools main menu with Library sections, Sleep and wake, and ADB debugging](assets/menu-en.png)

## Features

- Assign apps to Apps or Entertainment by package name
- Refresh the library and automatically remove stale rules
- Prevent sleep while wearing the headset without moving
- Prevent sleep when the headset is removed
- Auto-wake and optional startup at boot, with timed or unlimited sessions
- Start ADB over TCP on port 5555 at boot
- WebUI in English and Simplified Chinese

## Compatibility

These features were tested on a **PICO 4 Ultra (P4U)** running **CN firmware 5.15.4.U**. They should also work on other PICO models, but those models remain untested.

## Install and update

- **PICO 4 Ultra (P4U)** owners can use [KernelSU_Sparrow](https://github.com/aeongdesu/KernelSU_Sparrow/) for temporary root access. Check its [supported firmware list](https://github.com/aeongdesu/KernelSU_Sparrow/#supported-firmwares) first.
- For **other PICO models**, check compatibility first. The standard setup requires you to unlock the bootloader (BL) and [install KernelSU](https://kernelsu.org/guide/installation.html) yourself.

1. Install and enable a mount metamodule such as [meta-overlayfs](https://github.com/KernelSU-Modules-Repo/meta-overlayfs/releases) in KernelSU. If you just installed the metamodule, reboot first.
2. Download **`PicoXR-Tools.zip`** from [Releases](https://github.com/WYH2004-MC/PicoXR-Tools/releases) and install the ZIP from the Modules page in KernelSU Manager.
3. Reboot normally, wait for KernelSU to load, then open **PicoXR-Tools → WebUI**.

You can check for and install updates in KernelSU Manager.

> [!WARNING]
> ADB over TCP is off by default. Some firmware versions may accept new connections without a confirmation prompt. Enable it only on trusted networks.

<details>
<summary>Build and release from source</summary>

Use Python 3, JDK 21 and the following files. Place them in `.local/ksu-sdk/` or set the corresponding environment variables to absolute paths.

| File | Source | Environment variable |
| --- | --- | --- |
| `aapt2` | Android SDK Build Tools 34.0.0 | `AAPT2` |
| `android.jar` | Android SDK Platform 34 | `ANDROID_JAR` |
| `r8-8.3.37.jar` | [Google Maven](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.3.37/r8-8.3.37.jar) | `R8_JAR` |

```sh
python3 build_ksu.py
python3 build_ksu.py --release --tag v1.0.0
```

The first command writes the module ZIP to the project root. The second creates the ZIP, `update.json` and `changelog.md` in `dist/` without uploading them. Pass `--file` to supply your own initial rules.

Pushing a new `vMAJOR.MINOR.PATCH` tag to GitHub triggers the [release workflow](.github/workflows/release.yml). It derives the version from the tag and publishes all three assets. Release notes come from [changelog.md](changelog.md). If that file is unchanged since the last stable release, the workflow uses commit subjects from that interval.

</details>

## Acknowledgments

Thanks to [aeongdesu](https://github.com/aeongdesu) for maintaining [KernelSU_Sparrow](https://github.com/aeongdesu/KernelSU_Sparrow/), which brings temporary KernelSU root access to the PICO 4 Ultra through DFRoot.
