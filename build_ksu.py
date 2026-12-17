"""Build a standalone KernelSU WebUI module, entirely offline."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
MODULE = ROOT / "ksu"
SDK = ROOT / ".local" / "ksu-sdk"
R8_SHA = "59753e70a74f918389cc87f1b7d66b5c0862932559167425708ded159e3de439"
PLACEHOLDER = "local.pico.".ljust(220, "z")
MANIFEST = """<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="{package}">
    <uses-sdk android:minSdkVersion="29" android:targetSdkVersion="34"/>
    <application android:hasCode="false" android:allowBackup="false"/>
</manifest>
"""


TABS = {"app", "game"}


def parse_rules(text):
    rules = {}
    for n, line in enumerate(text.splitlines(), 1):
        fields = line.split("#", 1)[0].split()
        if not fields:
            continue
        if len(fields) != 2 or fields[1] not in TABS:
            raise ValueError(f"第 {n} 行应为「完整包名 app」或「完整包名 game」。")
        package, tab = fields
        if not re.fullmatch(r"[A-Za-z]\w*(?:\.[A-Za-z]\w*)+", package, re.ASCII):
            raise ValueError(f"第 {n} 行包名无效。")
        if package in rules:
            raise ValueError(f"第 {n} 行重复指定了 {package}。")
        rules[package] = tab
    return rules


def entry(archive, name, data, executable=False):
    info = ZipInfo(name)
    info.create_system = 3
    info.external_attr = (0o100755 if executable else 0o100644) << 16
    archive.writestr(info, data, compress_type=ZIP_DEFLATED)


def template(work, aapt, platform):
    xml = work / "AndroidManifest.xml"
    xml.write_text(MANIFEST.format(package=PLACEHOLDER), encoding="utf-8")
    apk = work / "template.bin"
    subprocess.run([aapt, "link", "-I", platform, "--manifest", xml, "-o", apk], check=True)
    with ZipFile(apk) as contents:
        if sorted(contents.namelist()) != ["AndroidManifest.xml", "resources.arsc"]:
            raise ValueError("分区标记包含非预期内容")
        manifest = contents.read("AndroidManifest.xml")
        if manifest.count(bytes([220, 0]) + PLACEHOLDER.encode("utf-16le")) != 1:
            raise ValueError("Android 二进制清单格式不匹配")
    return apk


def jdk(tool):
    home = os.getenv("JAVA_HOME") or "/opt/homebrew/opt/openjdk@21"
    exe = Path(home) / "bin" / tool
    return str(exe) if exe.is_file() else shutil.which(tool) or tool


def compile_marker(work, platform, rules, apk):
    r8 = Path(os.getenv("R8_JAR", SDK / "r8-8.3.37.jar"))
    if not r8.is_file() or hashlib.sha256(r8.read_bytes()).hexdigest() != R8_SHA:
        raise ValueError("请将 R8_JAR 指向校验通过的 r8-8.3.37.jar，或将该文件放入 .local/ksu-sdk/")
    subprocess.run([jdk("javac"), "--release", "8", "-Xlint:-options", "-g:none", "-d", work,
                    MODULE / "java/Marker.java"], check=True)
    # Exercise the same generator and rules as the headset before packaging.
    (work / "rules.txt").write_bytes(rules)
    for tab in ("app", "game"):
        (work / tab).mkdir()
    subprocess.run([jdk("java"), "-cp", work, "Marker", apk, work / "rules.txt", work], check=True)
    subprocess.run([jdk("java"), "-cp", r8, "com.android.tools.r8.D8", "--min-api", "29",
                    "--lib", platform, "--output", work, *sorted(work.glob("Marker*.class"))],
                   check=True)
    return (work / "classes.dex").read_bytes()


def tagged_properties(data, tag):
    if not re.fullmatch(r"v(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]{0,2})){2}", tag):
        raise ValueError("发布标签应为 v主版本.次版本.修订号，例如 v1.0.0。次版本和修订号不得超过 999")
    version = tag[1:]
    major, minor, patch = map(int, version.split("."))
    # Reserve three decimal places per component so 1.10.0 sorts after 1.9.99.
    code = major * 1_000_000 + minor * 1_000 + patch
    if not 0 < code <= 2_147_483_647:
        raise ValueError("标签对应的 versionCode 超出 32 位正整数范围")
    text = data.decode("utf-8")
    for key, value in (("version", version), ("versionCode", code)):
        text, count = re.subn(rf"^{key}=.*$", f"{key}={value}", text, flags=re.MULTILINE)
        if count != 1:
            raise ValueError(f"module.prop 需要且只能有一个 {key}")
    return text.encode("utf-8")


def build(text, aapt, platform, tag=None):
    properties = (MODULE / "module.prop").read_bytes()
    if tag is not None:
        properties = tagged_properties(properties, tag)
    rules = parse_rules(text)
    if len(set(name.lower() for name in rules)) != len(rules):
        raise ValueError("包名仅大小写不同，在当前构建目录可能冲突")
    for package in rules:
        if len(package) > 220 or package.startswith(("android.", "com.android.")):
            raise ValueError(f"仅支持普通第三方应用，包名最长 220 字符。请检查 {package}")
    data = "".join(f"{pkg} {tab}\n" for pkg, tab in rules.items()).encode("ascii")
    if len(data) > 16384:
        raise ValueError("规则文件超过 16 KiB")
    if not aapt.is_file() or not platform.is_file():
        raise ValueError("请提供 SDK 34 的 AAPT2 和 ANDROID_JAR")
    output = io.BytesIO()
    with tempfile.TemporaryDirectory() as tmp, ZipFile(output, "w") as archive:
        work = Path(tmp)
        apk = template(work, aapt, platform)
        entry(archive, "marker.dex", compile_marker(work, platform, data, apk))
        entry(archive, "template.bin", apk.read_bytes())
        entry(archive, "rules.txt", data)
        for item in sorted(MODULE.rglob("*")):
            if item.is_file() and item.suffix in {".sh", ".prop", ".js", ".html", ".css"}:
                name = item.relative_to(MODULE).as_posix()
                content = properties if name == "module.prop" else item.read_bytes()
                entry(archive, name, content, item.suffix == ".sh")
    return output.getvalue()


def build_release(archive):
    # Read the packaged metadata so the manager and the ZIP see the same version.
    with ZipFile(io.BytesIO(archive)) as module:
        lines = module.read("module.prop").decode("utf-8").splitlines()
    props = dict(line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
    version = props.get("version", "")
    code = props.get("versionCode", "")
    if not re.fullmatch(r"[0-9][0-9A-Za-z._-]*", version):
        raise ValueError("module.prop 的 version 应能用作 GitHub 标签，例如 1.0.0")
    if not re.fullmatch(r"[1-9][0-9]{0,9}", code) or int(code) > 2147483647:
        raise ValueError("module.prop 的 versionCode 应为 32 位正整数")
    repo = re.fullmatch(r"(https://github\.com/[\w.-]+/[\w.-]+)/releases/latest/download/update\.json",
                        props.get("updateJson", ""))
    if not repo:
        raise ValueError("updateJson 应指向 GitHub 最新正式版的 update.json")
    # Pin both downloads to the same tag even if a new release appears mid-update.
    base = f"{repo[1]}/releases/download/v{version}"
    update = {
        "version": version,
        "versionCode": int(code),
        "zipUrl": f"{base}/PicoXR-Tools.zip",
        "changelog": f"{base}/changelog.md",
    }
    notes = (ROOT / "changelog.md").read_text(encoding="utf-8").strip()
    if not notes:
        raise ValueError("请在 changelog.md 中填写本次更新内容")
    dest = ROOT / "dist"
    dest.mkdir(exist_ok=True)
    (dest / "PicoXR-Tools.zip").write_bytes(archive)
    (dest / "changelog.md").write_text(f"# PicoXR-Tools v{version}\n\n{notes}\n", encoding="utf-8")
    (dest / "update.json").write_text(json.dumps(update, indent=2) + "\n", encoding="utf-8")
    print(f"已生成 v{version} 的本地发布文件，目录为 {dest}")


def main():
    parser = argparse.ArgumentParser(description="离线打包 PicoXR-Tools。支持资源库分区、防休眠、自动唤醒和 ADB TCP。")
    parser.add_argument("--tag", help="从正式版标签生成包内版本和 versionCode，例如 v1.0.0，不修改源文件")
    parser.add_argument("--file", type=Path, default=ROOT / "config" / "library_rules.txt",
                        help="初始分区规则文件（默认为 config/library_rules.txt）")
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--output", type=Path, default=ROOT / "PicoXR-Tools.zip",
                        help="模块安装包路径（默认为 PicoXR-Tools.zip）")
    output.add_argument("--release", action="store_true",
                        help="在 dist/ 生成 GitHub Release 的 ZIP、update.json 和 changelog.md，不上传")
    args = parser.parse_args()
    if not args.release and (args.output.suffix.lower() != ".zip" or args.output.resolve() == args.file.resolve()):
        parser.error("输出须为单独的 ZIP 文件")
    archive = build(args.file.read_text(encoding="utf-8-sig"),
                    Path(os.getenv("AAPT2", SDK / "aapt2")),
                    Path(os.getenv("ANDROID_JAR", SDK / "android.jar")), args.tag)
    if args.release:
        build_release(archive)
    else:
        args.output.write_bytes(archive)
        print(args.output)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
