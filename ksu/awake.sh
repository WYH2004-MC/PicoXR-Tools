#!/system/bin/sh
# One local wake session, started manually or via boot-completed.sh.
set -eu
umask 077
cd "${0%/*}"
base=$(pwd -P)
mode=${1:-}
fail() { echo "ERROR $1"; exit 1; }
[ "$base" = /data/adb/modules/picoxr_tools ] || fail MODULE
[ "$(id -u)" = 0 ] || fail ROOT
bb=/data/adb/ksu/bin/busybox
export ASH_STANDALONE=1

uptime_s() { read -r up rest < /proc/uptime; echo "${up%%.*}"; }
power_state() {
    # BusyBox timeout leaves a short-lived watchdog. Do not let it inherit
    # the session or control lock after the command has already returned.
    set -o pipefail
    timeout -k 1 3 /system/bin/dumpsys power 8>&- 9>&- 2>/dev/null | parse_power
}
check_wake_support() {
    [ -x /system/bin/dumpsys ] && [ -x /system/bin/input ] && [ -r /proc/uptime ] || fail FIRMWARE
    initial_state=$(power_state) || fail FIRMWARE
    [ "$initial_state" != unknown ] || fail FIRMWARE
}
send_wake() { timeout -k 1 3 /system/bin/input keyevent 224 8>&- 9>&- >/dev/null 2>&1; }
# Keep the polling process schedulable while the display is off. A short
# expiring lease also bounds the effect of an unexpected process exit.
hold_cpu() {
    [ -w /sys/power/wake_lock ] && [ -w /sys/power/wake_unlock ] || return 1
    printf 'picoxr_tools_session %s000000000\n' "$(($1+12))" 2>/dev/null > /sys/power/wake_lock
}
release_cpu() {
    printf 'picoxr_tools_session\n' 2>/dev/null > /sys/power/wake_unlock || :
}
launch_worker() {
    if [ "$mode" = boot ]; then
        # KernelSU already owns this process at boot.
        set -- "$bb" sh "$base/awake.sh" run "$1" "$2"
    else
        # A WebUI shell shares the manager's Android task lifecycle, even
        # with setsid. Use KernelSU's normal su session for a manual start.
        # base is fixed above, and start accepts only whitelisted numbers.
        set -- /system/bin/su -c "exec $bb sh $base/awake.sh run $1 $2"
    fi
    "$bb" nohup "$bb" setsid "$@" 9>&- </dev/null >/dev/null 2>&1 &
}

# Session logic
parse_power() {
    # A button sleep and wake can both happen between polls. Carry the
    # timestamp so a timed session can distinguish this from an old event.
    awk '
      { sub(/^[[:space:]]+/, ""); sub(/[[:space:]]+$/, "") }
      /^mWakefulness=/ { state=substr($0, index($0, "=")+1); states++ }
      /^mLastSleepReason=/ {
        reason=substr($0, index($0, "=")+1); reasons++
        if (reason=="power_button") button=1
      }
      /^mLastSleepTime=[0-9]+([[:space:]]|$)/ {
        split($0, fields, /[=[:space:]]+/); stamp=fields[2]
      }
      END {
        if (states!=1) print "unknown"
        else if (state=="Awake" || state=="Dreaming")
          print state (button && stamp!="" ? "@" stamp : "")
        else if (state=="Asleep" || state=="Dozing") {
          # PICO also uses sleep_button for gyroscope inactivity (reason 6).
          # Require a readable reason before sending a wake key.
          if (button) print "Paused"
          else if (reasons==1 && reason ~ /^[a-z][a-z0-9_]*$/) print state
          else print "unknown"
        } else print "unknown"
      }'
}
valid() {
    case "${1:-}" in 3|5|10) ;; *) return 1 ;; esac
    case "${2:-}" in 0|15|30|60|120|240|480) ;; *) return 1 ;; esac
}
read_boot() {
    # Accept only a single canonical line written by set_boot.
    if [ -f awake.boot ] && [ ! -L awake.boot ] && [ "$(wc -c < awake.boot)" -le 7 ] &&
        read -r sec min < awake.boot && valid "$sec" "$min" &&
        printf '%s %s\n' "$sec" "$min" | cmp -s - awake.boot; then
        echo "AUTO 1 $sec $min"
    else
        echo "AUTO 0"
    fi
}
set_boot() {
    if [ "$#" = 1 ] && [ "$1" = off ]; then
        rm -f awake.boot || fail WRITE
    else
        [ "$#" = 2 ] && valid "$1" "$2" || fail RANGE
        [ ! -d awake.boot ] || fail WRITE
        tmp=$(mktemp .awake.boot.XXXXXX) || fail WRITE
        if ! printf '%s %s\n' "$1" "$2" > "$tmp" || ! mv -f "$tmp" awake.boot; then
            rm -f "$tmp"
            fail WRITE
        fi
    fi
    read_boot
}
available() {
    [ ! -e disable ] && [ ! -e remove ] && [ ! -e update ] && [ ! -e .awake.stop ] &&
        [ "$base" -ef . ]
}
finish() {
    if [ "$leased" = 1 ]; then release_cpu; fi
    for f in .awake.state .awake.next .awake.stop; do
        if [ -f "$f" ]; then rm "$f"; fi
    done
}
worker() {
    valid "$1" "$2" || fail RANGE
    interval=$1
    minutes=$2
    started=$(uptime_s)
    deadline=$((started + minutes*60))
    leased=0
    initial_button=
    wakes=0
    errors=0
    trap 'finish' EXIT
    trap 'exit 0' TERM INT HUP
    while available; do
        now=$(uptime_s)
        if [ "$minutes" != 0 ] && [ "$now" -ge "$deadline" ]; then break; fi
        sample=$(power_state) || sample=unknown
        state=${sample%%@*}
        if [ "$minutes" != 0 ] && [ "$state" != unknown ]; then
            # A button ends this timed session only. Never change awake.boot.
            [ "$state" != Paused ] || break
            case "$sample" in
                *@*) button=${sample#*@} ;;
                *) button=none ;;
            esac
            if [ -z "$initial_button" ]; then initial_button=$button; fi
            if [ "$button" != none ] && [ "$button" != "$initial_button" ]; then break; fi
        fi
        if [ "$state" = Paused ]; then
            if [ "$leased" = 1 ]; then release_cpu; leased=0; fi
        elif [ "$state" != unknown ] && hold_cpu "$interval"; then
            leased=1
        fi
        case "$state" in
            Asleep|Dozing)
                available || break
                if send_wake; then wakes=$((wakes+1)); errors=0
                else errors=$((errors+1)); fi ;;
            Awake|Dreaming|Paused) errors=0 ;;
            *) state=unknown; errors=$((errors+1)) ;;
        esac
        # Never keep a failed worker alive indefinitely.
        if [ "$errors" -ge 5 ]; then break; fi
        line="RUN $interval $minutes $started $wakes $leased $state $errors"
        if [ "$line" != "${last:-}" ]; then
            echo "$line" > .awake.next
            mv -f .awake.next .awake.state
            last=$line
        fi
        left=$interval
        if [ "$minutes" != 0 ] && [ $((deadline-now)) -lt "$left" ]; then left=$((deadline-now)); fi
        while [ "$left" -gt 0 ] && available; do
            sleep 1
            left=$((left-1))
        done
    done
}

# Commands
running() (
    exec 7>>.awake.lock
    ! flock -n 7
)
report() {
    if running && [ -s .awake.state ]; then
        cat .awake.state
        echo "NOW $(uptime_s)"
    else
        echo OFF
    fi
}
if [ "$mode" = run ]; then
    exec 8>>.awake.lock
    flock -n 8 || fail BUSY
    worker "${2:-}" "${3:-}"
    exit 0
fi
exec 9>>.awake.control
flock -n 9 || fail BUSY
if [ "$mode" = boot ]; then
    config=$(read_boot)
    case "$config" in
        "AUTO 1 "*) opts=${config#AUTO 1 }; set -- boot "${opts% *}" "${opts#* }" ;;
        *) exit 0 ;;
    esac
fi
case "$mode" in
    status) report ;;
    overview) report; read_boot ;;
    configure)
        [ ! -e disable ] && [ ! -e remove ] && [ ! -e update ] || fail REBOOT
        if [ "$#" = 3 ] && valid "$2" "$3"; then check_wake_support; fi
        shift
        set_boot "$@"
        report ;;
    start|boot)
        [ "$#" = 3 ] && valid "$2" "$3" || fail RANGE
        [ "$(am get-current-user)" = 0 ] || fail OWNER
        if running; then report; exit 0; fi
        check_wake_support
        for f in .awake.stop .awake.state; do if [ -f "$f" ]; then rm "$f"; fi; done
        available || fail REBOOT
        # A timed worker started during button sleep would exit before
        # publishing a RUN state. Report that case directly to the caller.
        if [ "$3" != 0 ] && [ "$initial_state" = Paused ]; then echo OFF; exit 0; fi
        launch_worker "$2" "$3"
        i=0
        while [ "$i" -lt 85 ]; do
            if [ -s .awake.state ] && running; then report; exit 0; fi
            sleep 0.1; i=$((i+1))
        done
        : > .awake.stop
        fail START ;;
    stop)
        if running; then
            : > .awake.stop
            i=0
            while running && [ "$i" -lt 95 ]; do sleep 0.1; i=$((i+1)); done
            if running; then fail STOP; fi
        fi
        echo OFF ;;
    *) fail RANGE ;;
esac
