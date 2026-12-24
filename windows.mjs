import { cpSync, existsSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
export function windows(dir, port, password) {
  const location = dir + "/pg17",
    data = dir + "/db";
  if (!existsSync(location + "/bin/postgres.exe"))
    cpSync("node_modules/@embedded-postgres/windows-x64/native", location, {
      recursive: true,
    });
  const run = (exe, ...args) =>
    execFileSync(location + "/bin/" + exe + ".exe", ["-D", data, ...args], {
      cwd: dir,
      stdio: "inherit",
      windowsHide: true,
    });
  let started = false;
  function stop() {
    if (started) {
      started = false;
      run("pg_ctl", "stop", "-m", "fast", "-w");
    }
  }
  process.on("exit", stop);
  process.on("SIGINT", () => process.exit());
  process.on("SIGTERM", () => process.exit());
  return {
    initialise() {
      const pw = dir + "/init.pw";
      writeFileSync(pw, password, { mode: 0o600 });
      try {
        run(
          "initdb",
          "--locale=C",
          "-E",
          "UTF8",
          "-U",
          "factory",
          "-A",
          "scram-sha-256",
          "--pwfile=" + pw,
        );
      } finally {
        unlinkSync(pw);
      }
    },
    start() {
      run(
        "pg_ctl",
        "start",
        "-l",
        dir + "/server.log",
        "-o",
        "-p " + port + " -h 127.0.0.1",
        "-w",
      );
      started = true;
    },
    stop,
  };
}
