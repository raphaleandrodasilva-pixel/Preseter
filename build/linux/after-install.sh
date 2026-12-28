#!/bin/bash

if type update-alternatives 2>/dev/null >&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/${executable}' -a -e '/usr/bin/${executable}' -a "`readlink '/usr/bin/${executable}'`" != '/etc/alternatives/${executable}' ]; then
        rm -f '/usr/bin/${executable}'
    fi
    update-alternatives --install '/usr/bin/${executable}' '${executable}' '/opt/${sanitizedProductName}/${executable}' 100 || ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
else
    ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
fi

# SUID chrome-sandbox for Electron 5+
chmod 4755 '/opt/${sanitizedProductName}/chrome-sandbox' || true

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# Preseter: liga o perfil de energia "performance" sem pedir senha a quem
# está sentado no computador (sessão local ativa). A maioria das distros já
# permite; esta regra garante o mesmo onde o administrador mudou o padrão.
if [ -d /etc/polkit-1/rules.d ]; then
    cat > /etc/polkit-1/rules.d/49-preseter-power-profiles.rules <<'RULES' || true
// Instalado pelo Preseter: troca de perfil de energia sem senha na sessão local.
polkit.addRule(function(action, subject) {
    if ((action.id == "org.freedesktop.UPower.PowerProfiles.switch-profile" ||
         action.id == "org.freedesktop.UPower.PowerProfiles.hold-profile") &&
        subject.local && subject.active) {
        return polkit.Result.YES;
    }
});
RULES
    chmod 644 /etc/polkit-1/rules.d/49-preseter-power-profiles.rules || true
fi
