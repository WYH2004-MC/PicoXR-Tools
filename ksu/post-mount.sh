#!/system/bin/sh
# One bind per category per boot. The destination directories belong to us.
export ASH_STANDALONE=1
exec /data/adb/ksu/bin/busybox sh "${0%/*}/manage.sh" boot
