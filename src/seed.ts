import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
export function day(n = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export async function seed(db: PrismaClient) {
  if (await db.user.count()) return;
  if (process.env.DEMO !== "yes" && !process.env.ADMIN_PASSWORD)
    throw Error("Set ADMIN_PASSWORD");
  await db.$transaction(
    async (t) => {
      const demo = process.env.DEMO === "yes";
      for (const [login, name] of [
        ["admin", "Артур Бура"],
        ["master", "Елена Волкова"],
        ["viewer", "Олег Мельник"],
      ]) {
        await t.user.create({
          data: {
            login,
            role: login,
            name,
            hash: await bcrypt.hash(
              demo ? "Demo413!" : process.env.ADMIN_PASSWORD!,
              10,
            ),
          },
        });
        if (!demo) return;
      }
      for (const name of ["Ткацкий цех", "Участок ОТК", "Склад сырья"])
        await t.department.create({ data: { name } });
      for (const [i, name] of [
        "Елена Волкова",
        "Михаил Русу",
        "Ирина Бондарь",
        "Алексей Орлов",
        "Мария Лунгу",
        "Павел Гончар",
      ].entries())
        await t.employee.create({
          data: {
            name,
            position: [
              "Мастер",
              "Ткач",
              "Ткач",
              "Ткач",
              "Контролёр",
              "Кладовщик",
            ][i],
            departmentId: i < 4 ? 1 : i - 3,
          },
        });
      for (let i = 0; i < 12; i++)
        await t.loom.create({
          data: {
            name: "СТ-" + String(i + 1).padStart(2, "0"),
            repair: [8, 11].includes(i),
          },
        });
      for (const [i, name] of [
        "Дом текстиля",
        "Линия сна",
        "Текстиль Плюс",
        "Комфорт",
        "Лён и хлопок",
        "Атлас",
        "Белый дом",
        "Уют",
        "Нить",
        "Пряжа Юг",
      ].entries())
        await t.partner.create({
          data: {
            name,
            kind: i < 8 ? "Заказчик" : "Поставщик",
            contact: "sales" + i + "@example.com",
          },
        });
      for (const [i, name] of [
        "Хлопок 20 текс",
        "Лён 30 текс",
        "Хлопок 25 текс",
        "Вискоза 18 текс",
      ].entries()) {
        const grams = [8500000, 3600000, 5100000, 1240000][i];
        await t.material.create({
          data: {
            name,
            grams,
            receipts: {
              create: { grams, partnerId: 9 + (i % 2), date: day(-14) },
            },
          },
        });
      }
      for (let j = 13; j >= 0; j--)
        await t.shift.create({
          data: { date: day(-j), period: "День", employeeId: 1 + (j % 4) },
        });
      for (const [i, done] of [
        8400, 5100, 0, 9200, 3000, 6000, 7200, 1800, 0, 5200,
      ].entries()) {
        const plan = [
          12000, 8500, 6000, 10000, 7500, 12000, 9000, 5000, 4700, 5200,
        ][i];
        const loomId = [4, 7, null, 2, 5, 8, 1, 3, null, 6][i];
        const materialId = (i % 3) + 1,
          rate = 160 + i * 5;
        const job = await t.job.create({
          data: {
            partnerId: (i % 8) + 1,
            plan,
            done,
            loomId,
            materialId,
            rate,
            fabric: ["Сатин", "Поплин", "Бязь", "Перкаль", "Твил", "Фланель"][
              i % 6
            ],
            due: day(i + 2),
          },
        });
        if (!done) continue;
        for (const [j, p] of [
          4, 8, 6, 9, 7, 4, 5, 7, 10, 6, 9, 7, 11, 7,
        ].entries()) {
          const good = (done * p) / 100,
            defect = (i + j) % 6,
            grams = (good + defect) * rate;
          await t.batch.create({
            data: {
              good,
              defect,
              grams,
              jobId: job.id,
              loomId: loomId!,
              shiftId: j + 1,
              key: crypto.randomUUID(),
              reason: defect ? "Обрыв основы" : "",
              date: day(j - 13),
            },
          });
          await t.material.update({
            where: { id: materialId },
            data: { grams: { decrement: grams } },
          });
        }
      }
      await t.event.create({
        data: { userId: 1, action: "Загружен учебный пример", entity: 1 },
      });
    },
    { timeout: 30000 },
  );
}
