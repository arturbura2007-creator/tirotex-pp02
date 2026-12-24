import { z } from "zod";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, PrismaClient } from "@prisma/client";
import { day } from "./seed";
const id = z.int().positive().max(2147483647),
  name = z.string().trim().min(1).max(100),
  date = z.iso.date();
const job = {
  partnerId: id,
  materialId: id,
  fabric: name,
  rate: id.max(10000),
  plan: id.max(10000000),
  due: date,
  loomId: id.nullable(),
};
export const schemas: Record<string, z.ZodObject<any>> = {
  login: z.strictObject({ login: name, password: z.string().min(1).max(72) }),
  jobs: z.strictObject(job),
  "jobs/:id": z.strictObject({
    loomId: id.nullable(),
    plan: job.plan,
    due: date,
  }),
  batches: z.strictObject({
    jobId: id,
    shiftId: id,
    good: z.int().min(0).max(10000000),
    defect: z.int().min(0).max(10000000),
    reason: z.string().trim().max(160),
    key: z.uuid(),
  }),
  looms: z.strictObject({ name }),
  "looms/:id": z.strictObject({ repair: z.boolean() }),
  materials: z.strictObject({ name }),
  receipts: z.strictObject({ materialId: id, partnerId: id, grams: id }),
  partners: z.strictObject({
    name,
    kind: z.enum(["Поставщик", "Заказчик"]),
    contact: name,
  }),
  departments: z.strictObject({ name }),
  employees: z.strictObject({ name, position: name, departmentId: id }),
  shifts: z.strictObject({
    employeeId: id,
    date,
    period: z.enum(["День", "Ночь"]),
  }),
};
export const actions: Record<string, string> = {
  jobs: "Создание заказа",
  "jobs/:id": "Изменение заказа",
  batches: "Регистрация партии",
  looms: "Добавление станка",
  "looms/:id": "Смена режима станка",
  materials: "Добавление сырья",
  receipts: "Приёмка сырья",
  partners: "Новый контрагент",
  departments: "Новое подразделение",
  employees: "Новый сотрудник",
  shifts: "Планирование смены",
};
export const adminOnly = [
  "employees",
  "departments",
  "looms",
  "materials",
  "partners",
];
export function parse(route: string, input: unknown) {
  if (!Object.hasOwn(schemas, route)) throw new NotFoundException();
  const r = schemas[route].safeParse(input);
  if (!r.success)
    throw new BadRequestException(
      "Проверьте поля формы: " +
        r.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  return r.data as any;
}
type Tx = Prisma.TransactionClient;
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ConflictException(message);
}
async function record(t: Tx, b: any) {
  const old = await t.batch.findUnique({ where: { key: b.key } });
  if (old) {
    check(
      Object.keys(b).every((k) => b[k] === old[k as keyof typeof old]),
      "Ключ уже использован",
    );
    return old;
  }
  const job = await t.job.findUniqueOrThrow({ where: { id: b.jobId } });
  const shift = await t.shift.findUniqueOrThrow({ where: { id: b.shiftId } });
  check(shift.date <= day(), "Смена ещё не наступила");
  check(job.loomId && job.done < job.plan, "Заказ не в работе");
  check(
    b.good + b.defect > 0 && job.done + b.good <= job.plan,
    "Проверьте метраж и остаток заказа",
  );
  check(!b.defect || b.reason, "Укажите причину брака");
  const grams = (b.good + b.defect) * job.rate;
  check(grams <= 2147483647, "Слишком большая партия");
  const debit = await t.material.updateMany({
    where: { id: job.materialId, grams: { gte: grams } },
    data: { grams: { decrement: grams } },
  });
  check(debit.count === 1, "Недостаточно сырья на складе");
  await t.job.update({
    where: { id: job.id },
    data: { done: { increment: b.good } },
  });
  return t.batch.create({
    data: { ...b, grams, date: shift.date, loomId: job.loomId },
  });
}
async function apply(t: Tx, r: string, b: any, num: number) {
  const where = { id: num };
  switch (r) {
    case "jobs":
    case "jobs/:id": {
      if (b.loomId)
        check(
          !(await t.loom.findUniqueOrThrow({ where: { id: b.loomId } })).repair,
          "Станок в ремонте",
        );
      if (r === "jobs") {
        check(
          (await t.partner.findUniqueOrThrow({ where: { id: b.partnerId } }))
            .kind === "Заказчик",
          "Выберите заказчика",
        );
        return t.job.create({ data: b });
      }
      const j = await t.job.findUniqueOrThrow({ where });
      check(
        j.done < j.plan && b.plan >= j.done,
        "План меньше выпуска или заказ закрыт",
      );
      return t.job.update({ where, data: b });
    }
    case "looms/:id":
      if (b.repair)
        check(
          !(await t.job.count({
            where: { loomId: num, done: { lt: t.job.fields.plan } },
          })),
          "Сначала снимите заказ со станка",
        );
      return t.loom.update({ where, data: b });
    case "batches":
      return record(t, b);
    case "receipts":
      check(
        (await t.partner.findUniqueOrThrow({ where: { id: b.partnerId } }))
          .kind === "Поставщик",
        "Выберите поставщика",
      );
      await t.material.update({
        where: { id: b.materialId },
        data: { grams: { increment: b.grams } },
      });
      return t.receipt.create({ data: { ...b, date: day() } });
    case "looms":
      return t.loom.create({ data: b });
    case "partners":
      return t.partner.create({ data: b });
    case "departments":
      return t.department.create({ data: b });
    case "employees":
      return t.employee.create({ data: b });
    case "shifts":
      return t.shift.create({ data: b });
    case "materials":
      return t.material.create({ data: b });
    default:
      throw new NotFoundException();
  }
}
export async function change(
  db: PrismaClient,
  user: any,
  r: string,
  body: unknown,
  num = 0,
) {
  if (
    user.role === "viewer" ||
    (adminOnly.includes(r) && user.role !== "admin")
  )
    throw new ForbiddenException("Нет прав на изменение");
  const b = parse(r, body);
  try {
    return await db.$transaction(async (t) => {
      await t.$executeRaw`SELECT pg_advisory_xact_lock(41302)`;
      if (
        r === "batches" &&
        (await t.batch.findUnique({ where: { key: b.key } }))
      )
        return record(t, b);
      const row = await apply(t, r, b, num);
      await t.event.create({
        data: { action: actions[r], entity: row.id, userId: user.sub },
      });
      return row;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2025") throw new NotFoundException("Запись не найдена");
      throw new ConflictException(
        e.code === "P2002"
          ? "Запись уже существует или станок занят"
          : "Проверьте связи и допустимые значения",
      );
    }
    throw e;
  }
}
export async function snapshot(db: PrismaClient, user: any) {
  return db.$transaction(
    async (t) => ({
      today: day(),
      user: { name: user.name, role: user.role },
      jobs: await t.job.findMany({ orderBy: { id: "desc" } }),
      looms: await t.loom.findMany({ orderBy: { id: "asc" } }),
      partners: await t.partner.findMany(),
      materials: await t.material.findMany({ orderBy: { id: "asc" } }),
      receipts: await t.receipt.findMany({ orderBy: { id: "desc" } }),
      employees: await t.employee.findMany(),
      departments: await t.department.findMany(),
      shifts: await t.shift.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
      }),
      batches: await t.batch.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
      }),
      events:
        user.role === "admin"
          ? await t.event.findMany({
              orderBy: { id: "desc" },
              take: 200,
              include: { user: { select: { name: true } } },
            })
          : [],
    }),
    { isolationLevel: "RepeatableRead" },
  );
}
