# PKGBUILD for KeepMyTrack Desktop Application (Arch Linux)
# Build using: makepkg -si

pkgname=keepmytrack-desktop
pkgver=1.0.0
pkgrel=1
pkgdesc="KeepMyTrack — Personal Work, Task & Study Tracker Desktop App"
arch=('x86_64')
url="https://keepmytrack.app"
license=('MIT')
depends=('electron' 'gtk3' 'alsa-lib' 'nss')
makedepends=('nodejs' 'npm')
provides=('keepmytrack')
conflicts=('keepmytrack-bin')

package() {
  local target_dir="$pkgdir/opt/keepmytrack"
  install -d "$target_dir"
  
  # Copy application files
  cp -r "$srcdir/../../electron" "$target_dir/"
  cp -r "$srcdir/../../dist" "$target_dir/"
  cp -r "$srcdir/../../assets" "$target_dir/"
  cp "$srcdir/../../package.json" "$target_dir/"

  # Install launcher script
  install -d "$pkgdir/usr/bin"
  cat <<EOF > "$pkgdir/usr/bin/keepmytrack"
#!/bin/sh
exec electron /opt/keepmytrack/electron/main.js "\$@"
EOF
  chmod +x "$pkgdir/usr/bin/keepmytrack"

  # Install icon
  install -Dm644 "$srcdir/../../assets/icon.png" "$pkgdir/usr/share/icons/hicolor/512x512/apps/keepmytrack.png"

  # Install desktop entry
  install -d "$pkgdir/usr/share/applications"
  cat <<EOF > "$pkgdir/usr/share/applications/keepmytrack.desktop"
[Desktop Entry]
Version=1.0
Type=Application
Name=KeepMyTrack
Comment=Personal Work, Task & Study Tracker
Exec=/usr/bin/keepmytrack %U
Icon=keepmytrack
Terminal=false
Categories=Utility;Office;ProjectManagement;
StartupWMClass=KeepMyTrack
MimeType=x-scheme-handler/keepmytrack;
EOF
}
