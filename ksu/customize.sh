# KernelSU sources this file after extracting the ZIP into MODPATH.
[ "$KSU" = true ] || abort "! 仅支持 KernelSU / KernelSU required"
[ -f /data/adb/metamodule/metamount.sh ] &&
    [ ! -e /data/adb/metamodule/disable ] &&
    [ ! -e /data/adb/metamodule/update ] &&
    [ ! -e /data/adb/metamodule/remove ] ||
    abort "! 请先启用挂载元模块 / Activate the mount metamodule first"
ui_print "- 正在检查资源库兼容性 / Checking library compatibility"
for script in manage.sh post-mount.sh power.sh awake.sh adb.sh boot-completed.sh; do
    set_perm "$MODPATH/$script" 0 0 0755
done
# Carry an explicit opt-in across upgrades. awake.sh validates it before use.
old_boot=/data/adb/modules/picoxr_tools/awake.boot
if [ -f "$old_boot" ] && [ ! -L "$old_boot" ] && [ "$(wc -c < "$old_boot")" -le 7 ]; then
    cp "$old_boot" "$MODPATH/awake.boot" || abort "! 无法保留开机设置 / Cannot keep startup settings"
    set_perm "$MODPATH/awake.boot" 0 0 0600
fi
adb_pref=/data/adb/modules/picoxr_tools/adb.boot
if [ -f "$adb_pref" ] && [ ! -L "$adb_pref" ] && printf '5555\n' | cmp -s - "$adb_pref"; then
    cp "$adb_pref" "$MODPATH/adb.boot" || abort "! 无法保留 ADB 设置 / Cannot keep ADB setting"
    set_perm "$MODPATH/adb.boot" 0 0 0600
fi
# Keep only the two preferences. Runtime snapshots belong to a single boot.
power_pref=/data/adb/modules/picoxr_tools/power.boot
if [ -f "$power_pref" ] && [ ! -L "$power_pref" ] && [ "$(wc -c < "$power_pref")" -eq 4 ]; then
    case "$(cat "$power_pref")" in
        '1 0'|'0 1'|'1 1')
            cp "$power_pref" "$MODPATH/power.boot" || abort "! 无法保留防休眠设置 / Cannot keep sleep settings"
            set_perm "$MODPATH/power.boot" 0 0 0600 ;;
    esac
fi
set_perm "$MODPATH/marker.dex" 0 0 0444
ASH_STANDALONE=1 /data/adb/ksu/bin/busybox sh "$MODPATH/manage.sh" init ||
    abort "! 无法安全初始化或保留分区规则 / Failed to initialize or preserve library rules"
if [ -d "$MODPATH/live" ]; then
    # Only compatible libraries need mount points in the overlay.
    mkdir -p "$MODPATH/system/removable_app/picoxr_tools" "$MODPATH/system/removable_game/picoxr_tools" ||
        abort "! 无法创建目录 / Cannot prepare mount points"
    ui_print "- 分区调整可能改变未知来源提醒 / Source warnings may change"
else
    ui_print "- 未检测到系统资源库、分区目录或应用列表，已跳过分区 / System library, section folders or app list unavailable. Skipping sections."
fi
ui_print "- 正常重启一次后打开 WebUI / Reboot once, then open the WebUI"
ui_print "- 不修改安装记录和 Dock / Installer and Dock are untouched"
