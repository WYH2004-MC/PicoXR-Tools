#!/system/bin/sh
# Invoked on demand by the WebUI, never during boot.
set -eu
umask 077
cd "${0%/*}"
base=$(pwd -P)
downloads=/storage/emulated/0/Download
mode=${1:-}
fail() { echo "ERROR $1"; exit 1; }
[ "$base" = /data/adb/modules/picoxr_tools ] || fail MODULE
[ "$(id -u)" = 0 ] || fail ROOT
[ "$(am get-current-user)" = 0 ] || fail OWNER
exec 9<.
flock -n 9 || fail BUSY
[ ! -e disable ] && [ ! -e remove ] && [ ! -e update ] || fail REBOOT

# File operations
LC_ALL=C
export LC_ALL
folder=$downloads/PicoXR-Tools
encode() { base64 | tr -d '\n\r'; }
valid_name() {
    case "$1" in
        .*|*/*|*\\*|*[[:cntrl:]]*) return 1 ;;
        *.[Tt][Xx][Tt]) return 0 ;;
        *) return 1 ;;
    esac
}
[ ! -L "$downloads" ] && [ ! -L "$folder" ] || fail STORAGE
if [ "$mode" = export ]; then
    [ -s "$base/rules.txt" ] && [ ! -L "$base/rules.txt" ] || fail EMPTY
    [ -d "$downloads" ] || fail STORAGE
    if [ ! -d "$folder" ]; then mkdir "$folder" || fail STORAGE; fi
fi
if [ "$mode" = list ] && [ ! -e "$folder" ]; then echo END; exit 0; fi
[ -d "$folder" ] && [ ! -L "$folder" ] && [ -r "$folder" ] || fail STORAGE
cd "$folder" || fail STORAGE
case "$mode" in
    export)
        # Use a fresh, non-clobbering filename. Never take a path from the WebUI.
        salt=$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')
        [ "${#salt}" = 8 ] || fail STORAGE
        file="library_rules-$(date +%Y%m%d-%H%M%S)-$salt.txt"
        [ ! -e "./$file" ] && [ ! -L "./$file" ] || fail STORAGE
        (set -C; cat "$base/rules.txt" > "./$file") || fail STORAGE
        cmp -s "$base/rules.txt" "./$file" || fail STORAGE
        count=$(wc -l < "$base/rules.txt")
        echo "EXPORTED $file $((count + 0))"
        ;;
    list)
        # Only filenames travel through the bridge. Never evaluate text from a backup.
        for file in *.[Tt][Xx][Tt]; do
            valid_name "$file" && [ -f "./$file" ] && [ ! -L "./$file" ] || continue
            printf 'FILE %s\n' "$(printf '%s' "$file" | encode)"
        done | awk '{line[NR%100]=$0} END {for(i=NR;i>0 && i>NR-100;i--) print line[i%100]}'
        echo END
        ;;
    read)
        [ "$#" -eq 2 ] && [ "${#2}" -le 344 ] || fail FILE
        file=$(printf '%s' "$2" | base64 -d) || fail FILE
        [ "$(printf '%s' "$file" | encode)" = "$2" ] && valid_name "$file" || fail FILE
        [ -f "./$file" ] && [ ! -L "./$file" ] || fail FILE
        exec 8< "./$file" || fail FILE
        [ "$(wc -c < "./$file")" -le 32768 ] || fail BIG
        # Bound the read even if the shared file is edited concurrently.
        printf 'DATA %s\n' "$(head -c 32769 <&8 | encode)"
        ;;
    *) fail FILE ;;
esac
