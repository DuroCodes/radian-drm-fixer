# Radian DRM Fixer

A CLI tool that fixes DRM issues in the [Radian](https://radian.to/) browser by copying WidevineCdm from Chrome (or other Chrome-based browsers).

## Why Radian DRM?

Radian (Lustral) is a CEF-based Chromium browser and often ships without WidevineCdm. This tool copies WidevineCdm from your Chrome installation into RadianKit, enabling basic Widevine support for sites that accept it.

## Installation

```bash
bun install
```

## Usage

```bash
bun start
```

Or after building:

```bash
bun run build
./dist/fix-radian-drm
```

## How It Works

1. **Finds Chrome WidevineCdm**: Searches for your Chrome (or other Chromium-based browser) installation and locates the WidevineCdm directory.
2. **Finds Radian installation**: Locates `RadianKit.framework` under `/Applications/Radian.app`.
3. **Copies WidevineCdm**: Copies the WidevineCdm files from Chrome into Radian's Libraries directory.
4. **Re-signs on macOS**: Ad-hoc re-signs `Radian.app` after modifying framework contents.
5. **Automatic download**: If Chrome is not found locally, the tool will download it from GitHub releases (Windows only).

## Limitations

This tool only makes Radian able to load Widevine. It does not change Radian's Chromium/CEF build, browser identity, codecs, HDCP support, Widevine certification, or Verified Media Path status.

That is why DRM can work on some sites, such as YouTube or Crunchyroll, but still fail on stricter services such as Netflix or Amazon Prime Video. Those services can require an approved browser, output protection, VMP, or other license-server checks that copying `WidevineCdm` cannot satisfy.

## Features

- Automatic Chrome/Radian detection
- Automatic Chrome download if not found (Windows only)
- Download caching with checksum verification
- Progress tracking for downloads
- Type-safe TypeScript implementation
- Bun runtime

## Custom paths

If this script fails to find your browser, you can specify the path to it manually:

```bash
sudo bun start --chrome-path "/path/to/WidevineCdm" --radian-path "/Applications/Radian.app/Contents/Frameworks/RadianKit.framework/Versions/Current/Libraries"
```

## Development

```bash
# Run tests
bun test

# Type checking
bun run typecheck

# Build executable
bun run build
```

## Troubleshooting

### "Radian browser not found"
Ensure you have Radian installed. Download it from [https://radian.to/](https://radian.to/).

### "Chrome not found"
Install Chrome from [https://www.google.com/chrome/](https://www.google.com/chrome/). On Windows the tool can download Chrome automatically.

### "Failed to copy WidevineCdm"
Make sure you have write permissions to the Radian application directory. Try running with `sudo`.

### "Failed to re-sign Radian.app"
Run manually:

```bash
codesign --force --deep --sign - "/Applications/Radian.app"
```

## License

This project is private.

## Credits

- [Radian](https://radian.to/) — The browser this tool fixes
- [helium-drm-fixer](https://github.com/vikas5914/helium-drm-fixer) — Inspiration / structure
- [Bun](https://bun.sh/) — Fast JavaScript runtime
