#!/usr/bin/env bash
set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_DIR="$HOME/.local/bin"
APP_DIR="$HOME/.local/share/applications"
ICON_DIR="$HOME/.local/share/icons/hicolor/512x512/apps"

echo "🚀 Installing KeepMyTrack Desktop Application for Arch Linux..."

# Terminate any old background Electron process running in system tray
pkill -9 -f electron 2>/dev/null || true

# Ensure target directories exist
mkdir -p "$BIN_DIR"
mkdir -p "$APP_DIR"
mkdir -p "$ICON_DIR"

# 1. Make launch script executable
chmod +x "$PROJECT_DIR/scripts/launch-desktop.sh"

# 2. Symlink or create wrapper binary in ~/.local/bin
ln -sf "$PROJECT_DIR/scripts/launch-desktop.sh" "$BIN_DIR/keepmytrack"

# 3. Copy application icon
if [ -f "$PROJECT_DIR/assets/icon.png" ]; then
  cp "$PROJECT_DIR/assets/icon.png" "$ICON_DIR/keepmytrack.png"
  echo "✅ Application icon installed to $ICON_DIR/keepmytrack.png"
fi

# 4. Create Arch Linux .desktop entry
DESKTOP_FILE="$APP_DIR/keepmytrack.desktop"
cat <<EOF > "$DESKTOP_FILE"
[Desktop Entry]
Version=1.0
Type=Application
Name=KeepMyTrack
Comment=Personal Work, Task & Study Tracker
Exec=$PROJECT_DIR/scripts/launch-desktop.sh %U
Path=$PROJECT_DIR
Icon=keepmytrack
Terminal=false
Categories=Utility;Office;ProjectManagement;
StartupWMClass=keepmytrack
MimeType=x-scheme-handler/keepmytrack;
EOF

chmod +x "$DESKTOP_FILE"
echo "✅ Desktop shortcut created at $DESKTOP_FILE"

# 5. Refresh desktop icon & application databases if tools exist
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APP_DIR" || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" || true
fi

echo ""
echo "🎉 Installation complete!"
echo "KeepMyTrack is now registered on your Arch Linux system."
