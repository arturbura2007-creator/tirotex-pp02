import "reflect-metadata";
import {
  Controller,
  Module,
  Get,
  Post,
  Body,
  Headers,
  Param,
  Patch,
  ParseIntPipe,
  UnauthorizedException,
  Res,
  Query,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule } from "@nestjs/swagger";
import { JwtService } from "@nestjs/jwt";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { resolve } from "node:path";
import Excel from "exceljs";
import type { Response } from "express";
import { seed } from "./seed";
import {
  change,
  snapshot,
  schemas,
  actions,
  parse,
  adminOnly,
} from "./operations";
export const db = new PrismaClient();
const jwt = new JwtService({
  secret: process.env.JWT_SECRET,
  signOptions: { expiresIn: "8h" },
});
function auth(header: string) {
  try {
    if (!header?.startsWith("Bearer ")) throw Error();
    return jwt.verify(header.slice(7));
  } catch {
    throw new UnauthorizedException("Войдите в систему");
  }
}
@Controller("api")
class Api {
  @Post("login") async login(@Body() input: unknown) {
    const b = parse("login", input);
    const u = await db.user.findUnique({ where: { login: b.login } });
    if (!u || !(await bcrypt.compare(b.password, u.hash)))
      throw new UnauthorizedException("Неверный логин или пароль");
    return { token: jwt.sign({ sub: u.id, name: u.name, role: u.role }) };
  }
  @Get("state") state(@Headers("authorization") h: string) {
    return snapshot(db, auth(h));
  }
  @Post(":resource") add(
    @Headers("authorization") h: string,
    @Param("resource") r: string,
    @Body() b: unknown,
  ) {
    return change(db, auth(h), r, b);
  }
  @Patch(":resource/:id") update(
    @Headers("authorization") h: string,
    @Param("resource") r: string,
    @Param("id", ParseIntPipe) id: number,
    @Body() b: unknown,
  ) {
    if (id < 1 || id > 2147483647) throw new BadRequestException();
    return change(db, auth(h), r + "/:id", b, id);
  }
  @Get("export.xlsx") async export(
    @Headers("authorization") h: string,
    @Query("from") from: string,
    @Query("to") to: string,
    @Res() res: Response,
  ) {
    auth(h);
    if (
      !z.iso.date().safeParse(from).success ||
      !z.iso.date().safeParse(to).success ||
      from > to
    )
      throw new BadRequestException();
    const rows = await db.batch.findMany({
      where: { date: { gte: from, lte: to } },
      include: { job: true, loom: true },
      orderBy: { date: "desc" },
    });
    const book = new Excel.Workbook(),
      s = book.addWorksheet("Выпуск");
    s.addRow([
      "Дата",
      "Заказ",
      "Станок",
      "Ткань",
      "Годно, м",
      "Брак, м",
      "Расход, г",
      "Причина",
    ]);
    s.getRow(1).font = { bold: true };
    rows.forEach((b) =>
      s.addRow([
        b.date,
        b.jobId,
        b.loom.name,
        b.job.fabric,
        b.good,
        b.defect,
        b.grams,
        b.reason,
      ]),
    );
    s.columns.forEach((c) => (c.width = 22));
    res.attachment("production.xlsx");
    await book.xlsx.write(res);
    res.end();
  }
  @Get(":resource") async list(
    @Headers("authorization") h: string,
    @Param("resource") r: string,
  ) {
    const state: any = await snapshot(db, auth(h));
    if (!Object.hasOwn(state, r) || !Array.isArray(state[r]))
      throw new NotFoundException();
    return state[r];
  }
}
@Module({ controllers: [Api] })
class App {}
export function spec() {
  const paths: any = {};
  for (const r of [
    ...Object.keys(schemas),
    "state",
    "export.xlsx",
    ...Object.keys(actions).filter((x) => !x.includes(":")),
    "events",
  ]) {
    const url = "/api/" + r.replace(":id", "{id}");
    const method =
      paths[url] || ["state", "events", "export.xlsx"].includes(r)
        ? "get"
        : r.includes(":")
          ? "patch"
          : "post";
    const parameters = r.includes(":")
      ? [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer" },
          },
        ]
      : r === "export.xlsx"
        ? ["from", "to"].map((name) => ({
            name,
            in: "query",
            required: true,
            schema: { type: "string", format: "date" },
          }))
        : [];
    const schema = schemas[r]
      ? z.toJSONSchema(schemas[r], { target: "openapi-3.0" })
      : null;
    paths[url] ??= {};
    paths[url][method] = {
      summary:
        method === "get"
          ? r === "state"
            ? "Сводка цеха"
            : r === "export.xlsx"
              ? "Выгрузка Excel"
              : "Список " + r
          : actions[r] || "Вход",
      description:
        r === "login"
          ? "Получение JWT"
          : method === "get"
            ? "Чтение. Журнал событий доступен администратору."
            : adminOnly.includes(r)
              ? "Администратор"
              : "Мастер или администратор",
      parameters,
      security: r === "login" ? [] : [{ bearer: [] }],
      ...(method === "get"
        ? {}
        : {
            requestBody: {
              required: true,
              content: { "application/json": { schema } },
            },
          }),
      responses: {
        [method === "post" ? 201 : 200]: { description: "Успешно" },
        400: { description: "Ошибка полей" },
        401: { description: "Вход не выполнен" },
        403: { description: "Недостаточно прав" },
        404: { description: "Нет записи" },
        409: { description: "Конфликт данных" },
      },
    };
  }
  return {
    openapi: "3.0.3",
    info: { title: "Тиротекс • API производства", version: "2.0" },
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    },
    paths,
  } as any;
}
export async function create() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
    throw Error("JWT_SECRET must contain at least 32 characters");
  await seed(db);
  const app = await NestFactory.create<NestExpressApplication>(App, {
    logger: ["error"],
  });
  SwaggerModule.setup("docs", app, spec());
  app.useStaticAssets(resolve("public"));
  await app.init();
  return app;
}
if (process.env.NODE_ENV !== "test")
  create().then(async (app) => {
    await app.listen(
      Number(process.env.PORT || 3413),
      process.env.HOST || "127.0.0.1",
    );
    console.log(await app.getUrl());
  });
