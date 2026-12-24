const request = require("supertest");
const { create, db } = require("../dist/main");
const { randomUUID } = require("node:crypto");
let app, api, a, v, m;
const login = async (login) =>
  "Bearer " +
  (await api.post("/api/login").send({ login, password: "Demo413!" })).body
    .token;
const send = (path, body, token = a) =>
  api
    .post("/api/" + path)
    .set("Authorization", token)
    .send(body);
const patch = (path, body) =>
  api
    .patch("/api/" + path)
    .set("Authorization", a)
    .send(body);
const state = async () =>
  (await api.get("/api/state").set("Authorization", a)).body;
const lot = (b = {}) => ({
  jobId: 1048,
  shiftId: 14,
  good: 100,
  defect: 2,
  reason: "Обрыв",
  key: randomUUID(),
  ...b,
});
beforeAll(async () => {
  app = await create();
  api = request(app.getHttpServer());
  a = await login("admin");
  v = await login("viewer");
  m = await login("master");
}, 30000);
afterAll(async () => {
  await db.$disconnect();
  await app?.close();
});
test("Запрос без токена", () => api.get("/api/state").expect(401));
test("Ошибочный пароль", () =>
  api.post("/api/login").send({ login: "admin", password: "bad" }).expect(401));
test("Наблюдатель не пишет", () => send("batches", lot(), v).expect(403));
test("Мастер не меняет справочник", () =>
  send("looms", { name: "X" }, m).expect(403));
test("Отрицательный выпуск", () =>
  send("batches", lot({ good: -1 })).expect(400));
test("Брак без причины", () =>
  send("batches", lot({ reason: "" })).expect(409));
test("План превышен на метр", () =>
  send("batches", lot({ good: 3601 })).expect(409));
test("Очередь без станка", () =>
  send("batches", lot({ jobId: 1050 })).expect(409));
test("Занятый станок в ремонт", () =>
  patch("looms/4", { repair: true }).expect(409));
const job = {
  partnerId: 1,
  materialId: 1,
  rate: 200,
  loomId: 9,
  plan: 123,
  due: "2026-12-31",
  fabric: "Бязь",
};
test("Назначение в ремонт", () => send("jobs", job).expect(409));
test("Двойное назначение", () =>
  send("jobs", { ...job, loomId: 4 }).expect(409));
test("Создание заказа", () =>
  send("jobs", { ...job, loomId: null }).expect(201));
test("Нехватка сырья без изменения заказа", async () => {
  const s = await state();
  await send("batches", lot({ defect: 100000 })).expect(409);
  const t = await state();
  expect(t.jobs).toEqual(s.jobs);
  expect(t.materials).toEqual(s.materials);
  expect(t.events).toEqual(s.events);
});
test("Два повтора одной партии", async () => {
  const b = lot(),
    s = await state();
  const results = await Promise.all([
    send("batches", b, m),
    send("batches", b, m),
  ]);
  expect(results[0].status).toBe(201);
  expect(results[0].body.id).toBe(results[1].body.id);
  const t = await state();
  expect(s.materials[0].grams - t.materials[0].grams).toBe(16320);
  expect(t.events.length).toBe(s.events.length + 1);
});
test("Конкуренция за остаток", async () => {
  const results = await Promise.all([
    send("batches", lot({ good: 3500 })),
    send("batches", lot({ good: 3500 })),
  ]);
  expect(results.map((x) => x.status).sort()).toEqual([201, 409]);
});
test("Ремонт после закрытия", () =>
  patch("looms/4", { repair: true }).expect(200));
test("Поступление от заказчика", () =>
  send("receipts", { partnerId: 1, materialId: 1, grams: 500 }).expect(409));
test("Поступление от поставщика", () =>
  send("receipts", { partnerId: 9, materialId: 1, grams: 500 }).expect(201));
test("Экспорт XLSX", () =>
  api
    .get("/api/export.xlsx?from=2026-01-01&to=2030-01-01")
    .set("Authorization", a)
    .expect(200)
    .expect("Content-Type", /spreadsheet/));
test("Журнал скрыт для наблюдателя", async () =>
  expect((await api.get("/api/events").set("Authorization", v)).body).toEqual(
    [],
  ));
