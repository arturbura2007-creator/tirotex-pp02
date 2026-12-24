const { chromium } = require("playwright");
const fs = require("fs");
const folder = process.env.SCREEN_DIR || "docs/screens";
fs.mkdirSync(folder, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      viewport: { width: 1376, height: 820 },
      deviceScaleFactor: 1.25,
    });
    p.setDefaultTimeout(5500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const click = (s) => p.getByText(s, { exact: true }).first().click();
    const nav = (s) => p.locator("nav").getByText(s, { exact: true }).click();
    const fill = (k, v) => p.fill("[name=" + k + "]", v);
    const snap = async (k) => {
      await p.waitForTimeout(300);
      await p.screenshot({ path: folder + "/" + k + ".png" });
    };
    const url = process.env.APP_URL || "http://127.0.0.1:3413";
    await p.goto(url);
    await snap("login");
    await fill("login", "admin");
    await fill("password", "Demo413!");
    await click("Войти");
    await p.waitForSelector("nav");
    await snap("home");
    await nav("Заказы");
    await click("№ 1048");
    await snap("detail");
    await click("Записать выпуск");
    await fill("good", process.env.WRITE_DEMO === "yes" ? "3601" : "12001");
    await click("Сохранить");
    await p.waitForSelector(".warn");
    await snap("invalid");
    await fill("good", "100");
    await fill("defect", "2");
    await fill("reason", "Обрыв основы");
    await p.locator("form .text").first().click();
    for (const [s, k] of Object.entries({
      Заказы: "jobs",
      Станки: "looms",
      "Выпуск и брак": "batches",
      Склад: "materials",
      Смены: "shifts",
      Сотрудники: "employees",
      Контрагенты: "partners",
      Отчёты: "reports",
    })) {
      await nav(s);
      await snap(k);
      if (k === "jobs") {
        await click("Новый заказ");
        await p.selectOption("[name=partnerId]", "1");
        await fill("fabric", "Сатин");
        await p.selectOption("[name=materialId]", "1");
        await fill("plan", "2400");
        await snap("new");
        await p.locator("form .text").first().click();
      }
      if (k === "batches") {
        await click("Только с браком");
        await snap("defects");
      }
    }
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      click("Excel"),
    ]);
    await file.saveAs(folder + "/report.xlsx");
    await p.pdf({
      path: folder + "/report.pdf",
      format: "A4",
      margin: { top: "16mm", bottom: "16mm", right: "10mm", left: "10mm" },
    });
    await nav("Журнал");
    await snap("events");
    await p.setViewportSize({ width: 390, height: 850 });
    await nav("Обзор");
    await snap("mobile");
    console.log(
      "mobile width",
      await p.evaluate(() => document.body.scrollWidth),
    );
    await p.setViewportSize({ width: 1376, height: 820 });
    if (process.env.WRITE_DEMO === "yes") {
      await nav("Заказы");
      await click("№ 1048");
      await click("Записать выпуск");
      await fill("good", "100");
      await fill("defect", "2");
      await fill("reason", "Обрыв основы");
      await snap("submit");
      await click("Сохранить");
      await p.waitForSelector(".overlay", { state: "detached" });
      await p.waitForTimeout(250);
      await p.reload();
      await nav("Заказы");
      await click("№ 1048");
      await p.getByText(/8.500 из/).waitFor();
      await snap("after");
      await p.locator("form .text").first().click();
      await nav("Журнал");
      await snap("events");
    }
    await p.goto(url + "/docs");
    await p.waitForSelector(".opblock");
    await snap("swagger");
    if (errors.length) throw Error(errors.join());
    console.log("Browser OK");
  } finally {
    await browser.close();
  }
})();
