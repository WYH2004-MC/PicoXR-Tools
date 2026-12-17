#!/system/bin/sh
# Run under KernelSU BusyBox ash. Only validated package names reach Marker.
set -eu
umask 022
cd "${0%/*}"
base=$(pwd -P)
module=/data/adb/modules/picoxr_tools
mode=${1:-}
fail() { echo "ERROR $1"; exit 1; }
case "$mode:$base" in
    init:/data/adb/modules_update/picoxr_tools) ;;
    boot:"$module"|list:"$module"|save:"$module"|refresh:"$module") ;;
    *) fail MODULE ;;
esac
[ "$(id -u)" = 0 ] || fail ROOT
exec 9<.
flock -n 9 || fail BUSY
[ ! -e disable ] && [ ! -e remove ] && [ ! -e update ] || fail REBOOT
# Updated system apps can run from /data/app. Check package identity, not APK location.
library_supported() {
    for dir in /system/removable_app /system/removable_game; do
        [ -d "$dir" ] && [ -r "$dir" ] && [ -x "$dir" ] || return 1
    done
    # Package Manager may not be ready during early post-mount. Only a previously
    # initialized live tree can reach this branch. Late boot and WebUI recheck the app.
    if [ "$mode" = boot ] && [ "$(getprop sys.boot_completed)" != 1 ]; then
        return 0
    fi
    packages=$(pm list packages -s --user 0 com.pvr.appmanager) || return 1
    printf '%s\n' "$packages" | grep -Fxq 'package:com.pvr.appmanager'
}

# A skipped installation has no live tree or mount points. Keep an existing
# rules/installation pair together, but never treat bundled defaults as saved rules.
skip_library() {
    case "$mode" in
        boot) exit 0 ;;
        init)
            if [ -f "$module/rules.txt" ]; then
                cp "$module/rules.txt" "$module/installations" . || fail RULES
                chmod 0600 rules.txt installations || fail RULES
            else
                rm -f rules.txt
            fi
            exit 0 ;;
        *) fail FIRMWARE ;;
    esac
}
if [ "$mode" = init ]; then
    if [ -d "$module" ]; then
        exec 8<"$module"
        flock -n 8 || fail BUSY
        [ ! -e "$module/.txn" ] || fail BUSY
        if [ -e "$module/rules.txt" ] || [ -e "$module/installations" ]; then
            for file in rules.txt installations; do
                [ -f "$module/$file" ] && [ ! -L "$module/$file" ] || fail RULES
            done
        fi
    fi
elif [ ! -d live ]; then
    skip_library
fi
library_supported || skip_library
if [ "$mode" != boot ]; then
    [ "$(am get-current-user)" = 0 ] || fail OWNER
fi

# Never replace either bind root. Swap only the children, rolling back incomplete writes.
recover() {
    if [ -d .txn ]; then
        for tab in app game; do
            if [ -d ".txn/old.$tab" ]; then
                if [ -d "live/$tab/items" ]; then mv "live/$tab/items" ".txn/drop.$tab"; fi
                mv ".txn/old.$tab" "live/$tab/items"
            fi
        done
        for data in rules.txt installations; do
            if [ -f ".txn/old.$data" ]; then mv -f ".txn/old.$data" "$data"; fi
        done
        rm -r .txn
    fi
    if [ -d .committed ]; then rm -r .committed; fi
}
recover

target() { printf '/system/removable_%s/picoxr_tools' "$1"; }
same_dir() {
    [ -d "$1" ] && [ -d "$2" ] && [ ! -L "$1" ] && [ ! -L "$2" ] &&
        [ "$(stat -c '%d.%i' "$1")" = "$(stat -c '%d.%i' "$2")" ]
}
mounted() {
    for kind in app game; do
        same_dir "live/$kind" "$1$(target "$kind")" || return 1
    done
}
mount_status() {
    mounted '' && mounted /proc/1/root || return 1
    for pid in $(pidof com.pvr.appmanager 2>/dev/null || true); do
        mounted "/proc/$pid/root" || return 1
    done
}
bind_dirs() {
    chcon -R u:object_r:system_file:s0 live
    for tab in app game; do
        dest=$(target "$tab")
        [ -d "$dest" ] && [ ! -L "$dest" ] && [ -d "live/$tab/items" ] || fail MOUNT
        if ! same_dir "live/$tab" "$dest"; then
            if mountpoint -q "$dest"; then fail MOUNT; fi
            mount -o bind "$base/live/$tab" "$dest" || fail MOUNT
        fi
        same_dir "live/$tab" "$dest" || fail MOUNT
    done
}

# Android 14 checkin: package-wide field 5 is the last update time.
# Use the per-user first installation time instead, so updates preserve rules.
inventory() {
    third=$(pm list packages -3 --user 0) || return 1
    printf '%s\n' "$third" > .txn/third || return 1
    dumpsys package --checkin packages | awk -F, '
      $1=="pkg" {p=$2; uid=$3}
      $1=="pkg-usr" && $2=="0" && $3~/^I/ && uid~/^[0-9]+$/ && $6~/^[0-9]+$/ && $6>0 {
         print p,uid,$6
      }' > .txn/times || return 1
    awk '
      FILENAME==ARGV[1] {stamp[$1]=$2" "$3; next}
      /^package:/ {
        sub(/^package:/,"")
        if(length($0)>220 || $0!~/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/ ||
           tolower($0)~/^(com\.)?android\./) next
        if(!($0 in stamp)) exit 1
        print $0,stamp[$0]; n++
      }
      END {if(!("android" in stamp) || !("com.pvr.appmanager" in stamp) || !n) exit 1}
    ' .txn/times .txn/third > .txn/unsorted || return 1
    sort -u .txn/unsorted > "$1"
}
# A stale WebUI must not assign a rule to a newly reinstalled package.
revision() { cat rules.txt .txn/current | sha256sum | cut -d' ' -f1; }
collect_rules() {
    input=rules.txt
    previous=installations
    if [ "$mode" = init ]; then
        if [ -f "$module/rules.txt" ]; then
            input=$module/rules.txt
            previous=$module/installations
        else
            # A fresh installation applies the bundled defaults to installed apps only.
            cp .txn/current .txn/initial
            previous=.txn/initial
        fi
        mkdir -p live/app/items live/game/items
    fi
    [ -f "$previous" ] || fail RULES
    if [ "$previous" != .txn/initial ]; then
        awk 'FILENAME==ARGV[1] {if(NF!=3 || $2!~/^[0-9]+$/ || $3!~/^[0-9]+$/) exit 1; ids[$1]=1;next}
             !($1 in ids) {exit 1}' "$previous" "$input" || fail RULES
    fi
    # Match rules to the same installation, even when the package name is reused.
    awk '
      FILENAME==ARGV[1] {current[$1]=$2" "$3;next}
      FILENAME==ARGV[2] {if(current[$1]==$2" "$3) ok[$1]=1;next}
      ($1 in ok) {print $0}
    ' .txn/current "$previous" "$input" > .txn/next
}
commit() {
    mkdir .txn/app .txn/game
    [ "$(wc -c < .txn/next)" -le 16384 ] || fail SIZE
    awk 'FILENAME==ARGV[1] {stamps[$1]=$0;next}
         !($1 in stamps){exit 1} {print stamps[$1]}' .txn/current .txn/next > .txn/newids || fail PACKAGES
    CLASSPATH="$base/marker.dex" /system/bin/app_process /system/bin Marker \
        "$base/template.bin" "$base/.txn/next" "$base/.txn" || fail RULES
    for tab in app game; do
        chmod 0755 ".txn/$tab"
        for item in ".txn/$tab/"*.pico; do
            [ -f "$item" ] || continue
            chmod 0644 "$item"
        done
        chcon -R u:object_r:system_file:s0 ".txn/$tab" || fail LABEL
    done
    chmod 0600 .txn/next .txn/newids
    inventory .txn/confirmed && cmp -s .txn/current .txn/confirmed || fail CONFLICT
    for tab in app game; do
        mv "live/$tab/items" ".txn/old.$tab"
        mv ".txn/$tab" "live/$tab/items"
    done
    mv rules.txt .txn/old.rules.txt
    if [ -f installations ]; then mv installations .txn/old.installations; fi
    mv .txn/next rules.txt
    mv .txn/newids installations
    if [ "$mode" = save ]; then
        mount_status || fail MOUNT
        while read -r pkg tab; do
            [ -r "$(target "$tab")/items/$pkg.pico" ] || fail MOUNT
        done < rules.txt
    fi
    mv .txn .committed
    trap - EXIT
    rm -r .committed
}

sync_rules() {
    mkdir -m 0700 .txn
    trap 'recover' EXIT
    if ! inventory .txn/current; then
        if [ "$mode" = init ]; then skip_library; fi
        fail PACKAGES
    fi
    collect_rules
    expired=0
    if [ "$mode" != init ]; then
        expired=$(( $(wc -l < rules.txt) - $(wc -l < .txn/next) ))
    fi
    if [ "$mode" = save ]; then
        [ "$#" = 3 ] && [ "$2" = "$(revision)" ] && cmp -s .txn/next rules.txt || fail CONFLICT
        [ "${#3}" -le 21848 ] || fail SIZE
        printf '%s' "$3" | base64 -d > .txn/next || fail RULES
    fi
    # Retain only this shell's copy of the inventory for the response.
    installed=$(cat .txn/current)
    if [ "$mode" = save ] || [ "$mode" = init ] || ! cmp -s .txn/next rules.txt; then
        commit
    else
        trap - EXIT
        rm -r .txn
    fi
    current_rev=$({ cat rules.txt; printf '%s\n' "$installed"; } | sha256sum | cut -d' ' -f1)
}
report() {
    if mount_status; then echo 'MOUNT 1'; else echo 'MOUNT 0'; fi
    echo "REV $current_rev"
    echo "EXPIRED $expired"
    sed 's/^/RULE /' rules.txt
    printf '%s\n' "$installed" | awk '{print "PKG",$1}'
    echo END
}

if [ "$mode" = boot ]; then
    # PM may still be starting. Keep the previous set intact on an incomplete read.
    if [ "$(getprop sys.boot_completed)" = 1 ] && [ -s rules.txt ]; then
        set +e
        (set -e; sync_rules)
        set -e
    fi
    bind_dirs
    exit 0
fi
case "$mode" in
    save|refresh) mount_status || fail MOUNT ;;
esac
sync_rules "$@"
case "$mode" in
    init) echo "- 已导入 / Imported $(wc -l < rules.txt)"; exit 0 ;;
    list) report; exit 0 ;;
    save) echo "SAVED $current_rev" ;;
esac
# Only explicit WebUI buttons may reopen the library.
am force-stop --user 0 com.pvr.appmanager || fail REFRESH
result=$(am start -W --user 0 -a pvr.intent.action.STORE_APP -p com.pvr.appmanager) || fail REFRESH
printf '%s\n' "$result" | grep -q '^Status: ok' || fail REFRESH
mount_status || fail MOUNT
echo 'REFRESHED'
if [ "$mode" = refresh ]; then report; fi
