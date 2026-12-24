const Embedded =
  process.platform === "win32"
    ? null
    : (await import("embedded-postgres")).default;
import { existsSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
const url = "http://127.0.0.1:" + Number(process.env.PORT || 3413);
async function ready() {
  try {
    const response = await fetch(url + "/docs-json", {
      signal: AbortSignal.timeout(1500),
      redirect: "error",
    });
    return (
      (await response.json()).info?.title === "Тиротекс • API производства"
    );
  } catch {
    return false;
  }
}
function openSite() {
  console.log(url);
  if (process.platform === "win32" && process.env.TIROTEX_OPEN === "1") {
    try {
      execFileSync("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
        windowsHide: true,
      });
    } catch {
      console.log("Open the address above in your browser.");
    }
  }
}
if (!process.argv.includes("--test") && (await ready())) {
  console.log("Tirotex is already running.");
  openSite();
  process.exit(0);
}
const dir = process.argv.includes("--test")
  ? (await import("node:fs")).mkdtempSync(
      resolve(process.env.TEMP || "/tmp", "tirotex-test-"),
    )
  : resolve(
      process.env.FACTORY_DATA ||
        resolve(process.env.LOCALAPPDATA || ".", "Tirotex413"),
    );
mkdirSync(dir, { recursive: true });
const file = dir + "/settings.json";
if (!existsSync(file))
  writeFileSync(
    file,
    JSON.stringify({
      password: randomBytes(24).toString("hex"),
      secret: randomBytes(48).toString("hex"),
    }),
    { mode: 0o600 },
  );
const { password, secret } = JSON.parse(readFileSync(file, "utf8"));
const port = process.argv.includes("--test")
  ? 55432
  : Number(process.env.PG_LOCAL_PORT || 55431);
const db =
  process.platform === "win32"
    ? (await import("./windows.mjs")).windows(dir, port, password)
    : new Embedded({
        databaseDir: dir + "/db",
        user: "factory",
        password,
        port,
        authMethod: "scram-sha-256",
        initdbFlags: ["--encoding=UTF8", "--locale=C"],
        postgresFlags: ["-h", "127.0.0.1"],
        onLog: () => {},
      });
if (!existsSync(dir + "/db/PG_VERSION")) await db.initialise();
await db.start();
process.env.DATABASE_URL =
  "postgresql://factory:" + password + "@127.0.0.1:" + port + "/postgres";
process.env.JWT_SECRET = secret;
process.env.DEMO = "yes";
try {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "inherit" },
  );
  if (process.argv.includes("--test")) {
    execFileSync(
      process.execPath,
      [
        "--experimental-vm-modules",
        "node_modules/jest/bin/jest.js",
        "--runInBand",
        "--verbose",
      ],
      { stdio: "inherit" },
    );
    await db.stop();
  } else {
    await import("./dist/main.js");
    if (process.env.TIROTEX_OPEN === "1") {
      for (let i = 0; i < 120; i++) {
        if (await ready()) {
          openSite();
          break;
        }
        await wait(500);
      }
    }
  }
} catch (e) {
  await db.stop();
  throw e;
}
