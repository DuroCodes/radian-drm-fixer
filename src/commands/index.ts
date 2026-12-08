import {
  findChromeWidevinePath,
  findRadianLibrariesPath,
  findRadianUserDataDir,
  getPlatform,
} from "../lib/paths";
import { copyDir } from "../lib/utils";
import { initLogger, type Logger } from "../lib/logger";
import { downloadAndExtractChrome } from "../lib/chrome-downloader";
import { join, dirname } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ora from "ora";
import chalk from "chalk";

const execFileAsync = promisify(execFile);

export interface FixRadianDrmOptions {
  verbose?: boolean;
  dryRun?: boolean;
  check?: boolean;
  chromePath?: string;
  radianPath?: string;
  forceDownload?: boolean;
}

async function getChromeWidevinePath(
  logger: Logger,
  spinner: ReturnType<typeof ora>,
  options: FixRadianDrmOptions
): Promise<string> {
  if (options.chromePath) {
    logger.info(`Using custom Chrome path: ${options.chromePath}`);
    spinner.succeed(
      chalk.green(`Using custom Chrome path: ${options.chromePath}`)
    );
    return options.chromePath;
  }

  let chromeWidevinePath = await findChromeWidevinePath();

  if (!chromeWidevinePath) {
    spinner.text = "Chrome not found. Downloading...";
    logger.info("Chrome not found. Downloading...");
    chromeWidevinePath = await downloadAndExtractChrome({
      spinner,
      logger,
      forceDownload: options.forceDownload,
    });
    spinner.succeed(
      chalk.green("Chrome downloaded and extracted successfully")
    );
  } else {
    spinner.succeed(chalk.green(`Found Chrome at: ${chromeWidevinePath}`));
  }

  return chromeWidevinePath;
}

async function getRadianLibrariesPath(
  logger: Logger,
  spinner: ReturnType<typeof ora>,
  options: FixRadianDrmOptions
): Promise<string> {
  if (options.radianPath) {
    logger.info(`Using custom Radian path: ${options.radianPath}`);
    spinner.succeed(
      chalk.green(`Using custom Radian path: ${options.radianPath}`)
    );
    return options.radianPath;
  }

  const radianLibrariesPath = await findRadianLibrariesPath();

  if (!radianLibrariesPath) {
    spinner.fail(chalk.red("Radian browser not found"));
    console.log(chalk.yellow("\n⚠️  Please install Radian first."));
    console.log(chalk.blue("   Download from: https://radian.to/\n"));
    logger.error("Radian browser not found. Please install Radian first.");
    process.exit(1);
  }

  spinner.succeed(chalk.green(`Found Radian at: ${radianLibrariesPath}`));
  logger.info(`Found Radian at: ${radianLibrariesPath}`);
  return radianLibrariesPath;
}

async function resolveRadianWidevinePath(
  chromeWidevinePath: string,
  radianLibrariesPath: string,
  logger: Logger
): Promise<{ path: string; useComponentHint: boolean }> {
  // Custom path already pointing at WidevineCdm
  if (radianLibrariesPath.endsWith("WidevineCdm")) {
    return { path: radianLibrariesPath, useComponentHint: false };
  }

  // Default: RadianKit.framework/.../Libraries/WidevineCdm
  if (radianLibrariesPath.includes("RadianKit.framework")) {
    return {
      path: join(radianLibrariesPath, "WidevineCdm"),
      useComponentHint: false,
    };
  }

  // Fallback: CEF component updater layout under user data
  const manifest = JSON.parse(
    await readFile(join(chromeWidevinePath, "manifest.json"), "utf-8")
  );
  const version: string = manifest.version;
  const userDataDir = await findRadianUserDataDir();

  if (!userDataDir) {
    console.log(chalk.red("\n✗ Could not find Radian user data directory."));
    console.log(
      chalk.yellow(
        "  Please launch Radian at least once before running this tool.\n"
      )
    );
    process.exit(1);
  }

  const path = join(userDataDir, "WidevineCdm", version);

  logger.info(`Using component updater path: ${path}`);
  return { path, useComponentHint: true };
}

export async function fixRadianDrm(options: FixRadianDrmOptions = {}) {
  const logger = initLogger(options.verbose || false);

  console.log(chalk.bold.cyan("\n🔧 Fixing Radian DRM...\n"));

  if (getPlatform() !== "darwin" && !options.radianPath) {
    console.log(
      chalk.yellow(
        "Radian (Lustral) is currently macOS-only. Pass --radian-path if you have a custom install.\n"
      )
    );
  }

  const chromeSpinner = ora("Looking for Chrome installation...").start();
  logger.info("Looking for Chrome installation...");

  let chromeWidevinePath: string;

  try {
    chromeWidevinePath = await getChromeWidevinePath(
      logger,
      chromeSpinner,
      options
    );
  } catch (error) {
    chromeSpinner.fail(chalk.red("Failed to find/download Chrome"));
    logger.error("Failed to find/download Chrome", { error });
    process.exit(1);
  }

  const radianSpinner = ora("Looking for Radian installation...").start();
  logger.info("Looking for Radian installation...");

  const radianLibrariesPath = await getRadianLibrariesPath(
    logger,
    radianSpinner,
    options
  );

  const { path: radianWidevinePath, useComponentHint } =
    await resolveRadianWidevinePath(
      chromeWidevinePath,
      radianLibrariesPath,
      logger
    );

  if (options.check) {
    console.log(chalk.bold.green("\n✅ Check complete. Fix can be applied.\n"));
    logger.info("Check complete. Fix can be applied.");
    return;
  }

  if (options.dryRun) {
    console.log(chalk.bold.yellow("\n🔍 Dry run - no changes made."));
    console.log(chalk.dim(`   Would copy: ${chromeWidevinePath}`));
    console.log(chalk.dim(`   To: ${radianWidevinePath}\n`));
    logger.info("Dry run complete", {
      source: chromeWidevinePath,
      dest: radianWidevinePath,
    });
    return;
  }

  const copySpinner = ora(
    "Copying WidevineCdm from Chrome to Radian..."
  ).start();
  logger.info("Copying WidevineCdm from Chrome to Radian...");

  try {
    await copyDir(chromeWidevinePath, radianWidevinePath);

    if (useComponentHint) {
      const hintFile = join(
        dirname(radianWidevinePath),
        "latest-component-updated-widevine-cdm"
      );

      await writeFile(hintFile, JSON.stringify({ Path: radianWidevinePath }));
      logger.info(`Wrote hint file: ${hintFile}`);
    }

    copySpinner.succeed(chalk.green("WidevineCdm copied successfully!"));
    logger.info("WidevineCdm copied successfully!");
  } catch (error) {
    copySpinner.fail(chalk.red("Failed to copy WidevineCdm"));
    logger.error("Failed to copy WidevineCdm", { error });
    process.exit(1);
  }

  if (getPlatform() === "darwin") {
    const signSpinner = ora(
      "Re-signing Radian.app to include WidevineCdm..."
    ).start();
    logger.info("Re-signing Radian.app after modifying framework contents...");

    try {
      const radianAppPath = "/Applications/Radian.app";

      await execFileAsync("xattr", ["-cr", radianAppPath]);
      await execFileAsync("codesign", [
        "--force",
        "--deep",
        "--sign",
        "-",
        radianAppPath,
      ]);
      signSpinner.succeed(chalk.green("Radian.app re-signed successfully"));
      logger.info("Radian.app re-signed successfully");
    } catch (error) {
      signSpinner.fail(chalk.red("Failed to re-sign Radian.app"));
      logger.error("Failed to re-sign Radian.app", { error });
      console.log(
        chalk.yellow("\n⚠️  You may need to run with sudo, or manually run:")
      );
      console.log(
        chalk.dim(
          '   codesign --force --deep --sign - "/Applications/Radian.app"\n'
        )
      );
    }
  }

  console.log(
    chalk.bold.green("\n✅ Done! Restart Radian browser for DRM to work.\n")
  );
  logger.info("Done! Restart Radian browser for DRM to work.");
}
