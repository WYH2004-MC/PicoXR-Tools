#!/system/bin/sh
# Apply runtime overrides without writing to Android's persistent property store.
set -eu
umask 077
cd "${0%/*}"
fail() { echo "ERROR $1"; exit 1; }
[ "$(pwd -P)" = /data/adb/modules/picoxr_tools ] || fail MODULE
[ "$(id -u)" = 0 ] || fail ROOT
[ "$#" -ge 1 ] || fail RANGE
exec 9>>.power.control
flock -n 9 || fail BUSY
[ ! -e disable ] && [ ! -e remove ] && [ ! -e update ] || fail REBOOT
[ "$1" = boot ] || [ "$(am get-current-user)" = 0 ] || fail OWNER
rp=/data/adb/ksu/bin/resetprop
[ -x "$rp" ] || fail PROPERTY
boot_id=$(cat /proc/sys/kernel/random/boot_id) || fail PROPERTY
[ -n "$boot_id" ] || fail PROPERTY

# Each bit enables one override, in stationary / unworn order.
stationary=0
unworn=0
if [ -e power.boot ]; then
    [ -f power.boot ] && [ ! -L power.boot ] && [ "$(wc -c < power.boot)" -eq 4 ] || fail PREF
    read -r stationary unworn < power.boot || fail PREF
    case "$stationary $unworn" in '1 0'|'0 1'|'1 1') ;; *) fail PREF ;; esac
fi
select_policy() {
    case "$1" in
        stationary) prop=persist.pvr.sleep_by_static; target=0; enabled=$stationary ;;
        unworn) prop=pvr.sleep.mode; target=1; enabled=$unworn ;;
        *) fail RANGE ;;
    esac
    snapshot=".power.$1"
}
atomic_write() {
    local tmp
    tmp=$(mktemp .power.tmp.XXXXXX) || return 1
    if ! printf '%s\n' "$2" > "$tmp" || ! mv -f "$tmp" "$1"; then
        rm -f "$tmp"
        return 1
    fi
}
# Distinguish a missing property from an empty one. Never evaluate saved data.
read_value() {
    local value
    value=$(getprop "$prop") || return 1
    if [ -n "$value" ]; then
        case "$value" in *[!0-9]*) return 1 ;; esac
        echo "$value"
    elif getprop | grep -F "[$prop]:" >/dev/null; then
        echo empty
    else
        echo absent
    fi
}
write_value() {
    case "$1" in
        absent) "$rp" -n --delete "$prop" || return 1 ;;
        empty) "$rp" -n "$prop" "" || return 1 ;;
        ''|*[!0-9]*) return 1 ;;
        *) "$rp" -n "$prop" "$1" || return 1 ;;
    esac
    [ "$(read_value)" = "$1" ]
}
# Undo only writes from the current request, and only while our value is live.
before=
after=
change_value() {
    [ "$1" != "$2" ] || return 0
    before=$1
    after=$2
    write_value "$after"
}
rollback() {
    [ -n "$after" ] || return 0
    [ "$(read_value)" = "$after" ] || return 0
    write_value "$before" || fail PROPERTY
}
original() {
    local id value
    [ -f "$snapshot" ] && [ ! -L "$snapshot" ] && read -r id value < "$snapshot" &&
        [ "$id" = "$boot_id" ] || return 1
    case "$value" in absent|empty) ;; ''|*[!0-9]*) return 1 ;; esac
    echo "$value"
}
apply_policy() {
    local current
    current=$(read_value) || return 1
    # Never replace this boot's original value with our own override.
    if [ "$current" != "$target" ] || ! original >/dev/null; then
        atomic_write "$snapshot" "$boot_id $current" || return 1
    fi
    change_value "$current" "$target"
}
restore_policy() {
    local prior current
    current=$(getprop "$prop") || return 1
    # The OS or another tool may have changed it since we applied it.
    [ "$current" = "$target" ] || return 0
    prior=$(original) || return 0
    change_value "$current" "$prior"
}
save_preferences() {
    if [ "$stationary $unworn" = '0 0' ]; then
        rm -f power.boot
    else
        atomic_write power.boot "$stationary $unworn"
    fi
}
overview() {
    for policy in stationary unworn; do
        select_policy "$policy"
        applied=0
        if [ "$(getprop "$prop")" = "$target" ]; then applied=1; fi
        echo "POLICY $policy $enabled $applied"
    done
}
case "$1" in
    overview) overview ;;
    boot)
        result=0
        for policy in stationary unworn; do
            select_policy "$policy"
            if [ "$enabled" = 1 ]; then apply_policy || result=1; fi
        done
        exit "$result" ;;
    configure)
        [ "$#" = 3 ] || fail RANGE
        select_policy "$2"
        case "$3" in on) next=1 ;; off) next=0 ;; *) fail RANGE ;; esac
        if [ "$next" = 1 ]; then
            apply_policy || { rollback; fail PROPERTY; }
        else
            restore_policy || { rollback; fail PROPERTY; }
        fi
        if [ "$next" != "$enabled" ]; then
            if [ "$2" = stationary ]; then stationary=$next; else unworn=$next; fi
            if ! save_preferences; then
                rollback
                fail WRITE
            fi
        fi
        if [ "$next" = 0 ]; then rm -f "$snapshot"; fi
        overview ;;
    *) fail RANGE ;;
esac
