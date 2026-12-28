#!/bin/bash

# Delete the link to the binary
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/usr/bin/${executable}'
else
    rm -f '/usr/bin/${executable}'
fi

# Preseter: a regra de energia sai só na remoção (não na atualização).
case "$1" in
    remove|purge|0) rm -f /etc/polkit-1/rules.d/49-preseter-power-profiles.rules ;;
esac
