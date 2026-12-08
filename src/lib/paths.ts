import { BrowserFinder } from "@agent-infra/browser-finder";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { readdir, stat, realpath } from "node:fs/promises";
import { getLogger } from "./logger";

export type Platform = "win32" | "darwin" | "linux";

export function getPlatform(): Platform {
  const platform = process.platform;

  if (platform === "win32" || platform === "darwin" || platform === "linux") {
    return platform;
  }

  throw new Error(`Unsupported platform: ${platform}`);
}

export function getArch(): "x64" | "arm64" {
  const arch = process.arch;

  if (arch === "x64" || arch === "arm64") {
    return arch;
  }

  throw new Error(`Unsupported architecture: ${arch}`);
}

/**
 * Find Chrome WidevineCdm path using browser-finder
 */
export async function findChromeWidevinePath(): Promise<string | null> {
  const log = getLogger();

  try {
    const finder = new BrowserFinder();
    const chrome = finder.findBrowser("chrome");

    log.info(`Found Chrome executable at: ${chrome.path}`);

    const platform = getPlatform();
    let widevinePath: string | null = null;

    if (platform === "win32") {
      const chromePath = chrome.path;
      const appPath = dirname(chromePath);

      log.info(`Scanning Chrome Application directory: ${appPath}`);

      const entries = await readdir(appPath, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.isDirectory() && /^\d+\.\d+\.\d+\.\d+$/.test(entry.name)) {
          const versionPath = join(appPath, entry.name, "WidevineCdm");

          log.info(`Checking path: ${versionPath}`);

          try {
            const stats = await stat(versionPath);

            if (stats.isDirectory()) {
              log.info(`✓ Found WidevineCdm at: ${versionPath}`);
              widevinePath = versionPath;
              break;
            }
          } catch {
            log.info(`✗ Path does not exist: ${versionPath}`);
          }
        }
      }
    } else if (platform === "darwin") {
      const chromePath = chrome.path;
      const versionsPath = join(
        dirname(chromePath),
        "..",
        "Frameworks",
        "Google Chrome Framework.framework",
        "Versions"
      );

      log.info(`Scanning Chrome Versions directory: ${versionsPath}`);

      const entries = await readdir(versionsPath, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.isDirectory() && /^\d+\.\d+\.\d+\.\d+$/.test(entry.name)) {
          const versionWidevine = join(
            versionsPath,
            entry.name,
            "Libraries",
            "WidevineCdm"
          );

          log.info(`Checking path: ${versionWidevine}`);

          try {
            const stats = await stat(versionWidevine);

            if (stats.isDirectory()) {
              log.info(`✓ Found WidevineCdm at: ${versionWidevine}`);
              widevinePath = versionWidevine;
              break;
            }
          } catch {
            log.info(`✗ Path does not exist: ${versionWidevine}`);
          }
        }
      }
    } else {
      const chromePath = chrome.path;
      let chromeDir = dirname(chromePath);

      // On Linux, chrome.path is often a wrapper script in /usr/bin.
      // Try resolving symlinks to find the real Chrome install directory.
      try {
        const resolved = await realpath(chromePath);

        if (resolved !== chromePath) {
          chromeDir = dirname(resolved);
          log.info(`Resolved Chrome symlink to: ${chromeDir}`);
        }
      } catch {
        // ignore - continue with original path
      }

      const directPath = join(chromeDir, "WidevineCdm");

      log.info(`Checking direct path: ${directPath}`);

      try {
        const stats = await stat(directPath);

        if (stats.isDirectory()) {
          log.info(`✓ Found WidevineCdm at: ${directPath}`);
          widevinePath = directPath;
        }
      } catch {
        log.info(
          `✗ Direct path does not exist, scanning for version folders in: ${chromeDir}`
        );

        const entries = await readdir(chromeDir, { withFileTypes: true });

        for (const entry of entries) {
          if (entry.isDirectory() && /^\d+\.\d+\.\d+\.\d+$/.test(entry.name)) {
            const versionPath = join(chromeDir, entry.name, "WidevineCdm");

            log.info(`Checking path: ${versionPath}`);

            try {
              const stats = await stat(versionPath);

              if (stats.isDirectory()) {
                log.info(`✓ Found WidevineCdm at: ${versionPath}`);
                widevinePath = versionPath;
                break;
              }
            } catch {
              log.info(`✗ Path does not exist: ${versionPath}`);
            }
          }
        }
      }

      // Fallback: check well-known Linux Chrome installation directories
      if (!widevinePath) {
        const knownPaths = [
          "/opt/google/chrome/WidevineCdm",
          "/opt/google/chrome-beta/WidevineCdm",
          "/usr/lib/chromium/WidevineCdm",
          "/usr/lib/chromium-browser/WidevineCdm",
        ];

        for (const knownPath of knownPaths) {
          log.info(`Checking known Chrome path: ${knownPath}`);

          try {
            const stats = await stat(knownPath);

            if (stats.isDirectory()) {
              log.info(`✓ Found WidevineCdm at: ${knownPath}`);
              widevinePath = knownPath;
              break;
            }
          } catch {
            log.info(`✗ Path does not exist: ${knownPath}`);
          }
        }
      }
    }

    return widevinePath;
  } catch {
    return null;
  }
}

/**
 * Find RadianKit Libraries directory (where WidevineCdm should live).
 * Radian (Lustral) is a CEF browser: RadianKit.framework/Versions/Current/Libraries
 */
export async function findRadianLibrariesPath(): Promise<string | null> {
  const log = getLogger();
  const platform = getPlatform();

  if (platform !== "darwin") {
    log.info("Radian browser is currently macOS-only");
    return null;
  }

  const candidates = [
    join(
      "/Applications",
      "Radian.app",
      "Contents",
      "Frameworks",
      "RadianKit.framework",
      "Versions",
      "Current",
      "Libraries"
    ),
    join(
      "/Applications",
      "Radian.app",
      "Contents",
      "Frameworks",
      "RadianKit.framework",
      "Versions",
      "A",
      "Libraries"
    ),
  ];

  for (const librariesPath of candidates) {
    log.info(`Checking Radian Libraries path: ${librariesPath}`);

    try {
      const stats = await stat(librariesPath);

      if (stats.isDirectory()) {
        log.info(`✓ Found Radian Libraries at: ${librariesPath}`);
        return librariesPath;
      }
    } catch {
      log.info(`✗ Path does not exist: ${librariesPath}`);
    }
  }

  log.info("✗ No Radian Libraries directory found");
  return null;
}

/**
 * Find Radian's CEF user data directory.
 * Chromium/CEF can also load WidevineCdm via the component updater format.
 */
export async function findRadianUserDataDir(): Promise<string | null> {
  const log = getLogger();
  const candidates = [
    join(homedir(), "Library", "Application Support", "Radian", "RadianKit"),
    join(homedir(), "Library", "Application Support", "Radian"),
  ];

  for (const dir of candidates) {
    log.info(`Checking Radian user data dir: ${dir}`);

    try {
      const stats = await stat(dir);

      if (stats.isDirectory()) {
        log.info(`✓ Found Radian user data dir: ${dir}`);
        return dir;
      }
    } catch {
      log.info(`✗ Path does not exist: ${dir}`);
    }
  }

  return null;
}

/**
 * Get download asset pattern for Chrome installer
 * Returns a regex pattern to match the correct asset (version is dynamic)
 */
export function getChromeAssetPattern(): RegExp {
  const platform = getPlatform();
  const arch = getArch();

  if (platform === "win32") {
    // Pattern: x64_143.0.7499.170_chrome_installer_uncompressed.exe
    const archPrefix = arch === "arm64" ? "arm64" : "x64";

    return new RegExp(
      `^${archPrefix}_[\\d.]+_chrome_installer_uncompressed\\.exe$`
    );
  }

  // This GitHub repo only has Windows builds
  throw new Error(
    "Chrome download is only supported on Windows. Please install Chrome manually on macOS/Linux."
  );
}
