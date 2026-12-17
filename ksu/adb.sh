#!/system/bin/sh
# Classic ADB over TCP. Only boot may change the live service.
set -eu
umask 077
cd "${0%/*}"
fail() { echo "ERROR $1"; exit 1; }
[ "$(pwd -P)" = /data/adb/modules/picoxr_tools ] || fail MODULE
[ "$(id -u)" = 0 ] || fail ROOT
exec 9>>.adb.control
flock -n 9 || fail BUSY
[ ! -e disable ] && [ ! -e remove ] && [ ! -e update ] || fail REBOOT
[ "$(am get-current-user)" = 0 ] || fail OWNER

enabled() {
    [ -f adb.boot ] && [ ! -L adb.boot ] && printf '5555\n' | cmp -s - adb.boot
}
guard() {
    # Gate opt-in and startup only. Keep opt-out available after a firmware change.
    case "$(getprop init.svc.adbd)" in
        running|stopped) ;;
        *) echo FIRMWARE; return ;;
    esac
    command -v setprop >/dev/null 2>&1 || { echo FIRMWARE; return; }
    case "$(getprop ro.adb.secure)" in
        1|true|yes|on) ;;
        *) echo AUTH; return ;;
    esac
    if [ -n "$(getprop service.adb.listen_addrs)" ]; then echo CUSTOM; else echo OK; fi
}
# Match the LISTEN socket on 0x15B3 to adbd's file descriptors. A property
# alone, or a different process listening on 5555, does not prove readiness.
listener() {
    set -- /proc/net/tcp
    if [ -r /proc/net/tcp6 ]; then set -- "$@" /proc/net/tcp6; fi
    sockets=$(awk '$2 ~ /:15B3$/ && $4 == "0A" {print $10}' "$@" 2>/dev/null) ||
        { echo UNKNOWN; return; }
    if [ -z "$sockets" ]; then echo OFF; return; fi
    for pid in $(pidof adbd 2>/dev/null || :); do
        [ -r "/proc/$pid/fd" ] || { echo UNKNOWN; return; }
        for fd in /proc/"$pid"/fd/*; do
            target=$(readlink "$fd" 2>/dev/null) || continue
            for inode in $sockets; do
                if [ "$target" = "socket:[$inode]" ]; then echo ON; return; fi
            done
        done
    done
    echo OCCUPIED
}
overview() {
    if enabled; then echo 'AUTO 1'; else echo 'AUTO 0'; fi
    echo "PORT $(listener)"
    echo "GUARD $(guard)"
    /system/bin/ip -o -4 addr show dev wlan0 scope global 2>/dev/null |
        awk 'NR==1 {split($4,ip,"/"); print "IP",ip[1]}'
}
wait_for_adb() {
    left=$1
    while [ "$left" -gt 0 ]; do
        sleep 1
        [ "$(listener)" != ON ] || return 0
        left=$((left-1))
    done
    return 1
}
start_tcp() {
    enabled || return 0
    gate=$(guard)
    [ "$gate" = OK ] || fail "$gate"
    state=$(listener)
    case "$state" in ON) return 0 ;; OFF) ;; *) fail "$state" ;; esac
    # Use adb tcpip's volatile property. Never change authentication, keys,
    # persistent USB settings or the TLS pairing service.
    previous=$(getprop service.adb.tcp.port)
    setprop service.adb.tcp.port 5555 || fail START
    # Some builds restart adbd on the property change. Avoid a second restart.
    wait_for_adb 2 && return 0
    if [ "$(getprop init.svc.adbd)" = running ]; then action=ctl.restart; else action=ctl.start; fi
    if setprop "$action" adbd && wait_for_adb 6; then return 0; fi
    if [ "$(getprop service.adb.tcp.port)" = 5555 ]; then
        setprop service.adb.tcp.port "$previous" || fail WRITE
    fi
    fail START
}

case "$*" in
    overview) overview ;;
    'configure on')
        gate=$(guard)
        [ "$gate" = OK ] || fail "$gate"
        [ ! -d adb.boot ] || fail WRITE
        tmp=$(mktemp .adb.boot.XXXXXX) || fail WRITE
        if ! printf '5555\n' > "$tmp" || ! mv -f "$tmp" adb.boot; then
            rm -f "$tmp"
            fail WRITE
        fi
        overview ;;
    'configure off')
        rm -f adb.boot || fail WRITE
        overview ;;
    boot) start_tcp ;;
    *) fail RANGE ;;
esac
