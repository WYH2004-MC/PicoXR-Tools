#!/system/bin/sh
# KernelSU runs this stage after boot, including on Sparrow late load.
base=${0%/*}
export ASH_STANDALONE=1
bb=/data/adb/ksu/bin/busybox
# Apply sleep policies first. Each option can start even if another fails.
result=0
for tool in power awake adb; do
    if [ -s "$base/$tool.boot" ]; then
        "$bb" sh "$base/$tool.sh" boot || result=1
    fi
done
exit "$result"
