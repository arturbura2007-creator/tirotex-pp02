import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ClipboardList,
  Factory,
  Package,
  CalendarDays,
  Users,
  Handshake,
  ChartColumn,
  ScrollText,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  ArrowRight,
  Download,
  Printer,
  X,
  CheckCircle,
  AlertCircle,
  ChevronRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import "./style.css";
type Row = Record<string, any>;
const pages: Record<string, [string, any]> = {
  home: ["Обзор", LayoutDashboard],
  jobs: ["Заказы", ClipboardList],
  looms: ["Станки", Factory],
  batches: ["Выпуск и брак", Layers],
  materials: ["Склад", Package],
  shifts: ["Смены", CalendarDays],
  employees: ["Сотрудники", Users],
  partners: ["Контрагенты", Handshake],
  reports: ["Отчёты", ChartColumn],
  events: ["Журнал", ScrollText],
};
const titles: Row = {
  jobs: "Новый заказ",
  looms: "Новый станок",
  batches: "Записать выпуск",
  materials: "Новое сырьё",
  receipts: "Приёмка сырья",
  departments: "Новое подразделение",
  employees: "Новый сотрудник",
  partners: "Новый контрагент",
  shifts: "Новая смена",
  login: "Вход в систему",
};
const roles: Row = {
  admin: "Администратор",
  master: "Мастер",
  viewer: "Наблюдатель",
};
const fmt = (v: number) =>
  v.toLocaleString("ru-RU", { maximumFractionDigits: 3 });
const date = (s: string) => s.split("-").reverse().join(".");
const shiftDate = (s: string, n: number) =>
  new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10);
const sum = (a: Row[], field: string) => a.reduce((v, b) => v + b[field], 0);
const status = (j: Row) =>
  j.plan === j.done ? "Завершён" : j.loomId ? "В работе" : "В очереди";
const badge = (s: string) => (
  <span
    className={
      "badge " +
      (["Свободен", "Завершён", "Годно"].includes(s)
        ? "green"
        : ["Ремонт", "В очереди", "Брак"].includes(s)
          ? "gold"
          : "")
    }
  >
    {s}
  </span>
);
const logo = (
  <div
    className="brand"
    role="img"
    aria-label="Текстильная компания Тиротекс"
  />
);
function App() {
  const [d, set] = useState<Row | null>(null),
    [page, go] = useState("home"),
    [modal, show] = useState<Row | null>(null),
    [error, fail] = useState(""),
    [q, search] = useState(""),
    [filter, choose] = useState(""),
    [days, period] = useState(7),
    [busy, lock] = useState(false);
  const logout = () => {
    sessionStorage.clear();
    set(null);
    show(null);
    go("home");
    fail("");
  };
  async function api(path: string, body?: Row) {
    const res = await fetch("/api/" + path, {
      method: body ? (path.includes("/") ? "PATCH" : "POST") : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + sessionStorage.token,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      if (res.status === 401) logout();
      throw Error((await res.json()).message || "Ошибка сервера");
    }
    return path.startsWith("export") ? res.blob() : res.json();
  }
  async function load() {
    try {
      set(await api("state"));
      fail("");
    } catch (e: any) {
      fail(e.message);
    }
  }
  useEffect(() => {
    if (sessionStorage.token) load();
  }, []);
  function open(r: string, row: Row = {}, extra: Row = {}) {
    fail("");
    show({ r, row, key: crypto.randomUUID(), ...extra });
  }
  function nav(k: string) {
    go(k);
    search("");
    choose("");
    fail("");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    lock(true);
    const r = modal?.r || "login",
      data: Row = Object.fromEntries(new FormData(e.currentTarget));
    for (const k of [
      "partnerId",
      "materialId",
      "loomId",
      "rate",
      "plan",
      "good",
      "defect",
      "grams",
      "employeeId",
      "departmentId",
      "jobId",
      "shiftId",
    ])
      if (k in data) data[k] = data[k] === "" ? null : Number(data[k]);
    if (r === "batches") data.key = modal?.key;
    if (r === "repair") data.repair = !modal?.row.repair;
    try {
      const result = await api(
        r === "edit"
          ? "jobs/" + modal?.row.id
          : r === "repair"
            ? "looms/" + modal?.row.id
            : r,
        data,
      );
      if (r === "login") sessionStorage.token = result.token;
      show(null);
      search("");
      choose("");
      await load();
    } catch (e: any) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  const err = error && (
    <div className="warn">
      <AlertCircle size={18} />
      {error}
    </div>
  );
  if (!d)
    return (
      <main className="login">
        <section className="identity">
          {logo}
          <div>
            <span>ТКАЦКИЙ ЦЕХ</span>
            <h1>
              Управление
              <br />
              производством
            </h1>
          </div>
        </section>
        <form onSubmit={submit}>
          <h2>Вход в систему</h2>
          <label>
            Логин
            <input name="login" required autoComplete="username" />
          </label>
          <label>
            Пароль
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          {err}
          <button disabled={busy}>
            Войти <ArrowRight />
          </button>
        </form>
      </main>
    );
  const admin = d.user.role === "admin",
    write = d.user.role !== "viewer";
  const by = (k: string, id: number) =>
    d[k].find((x: Row) => x.id === id) || {};
  const name = (k: string, id: number) => by(k, id).name || "—";
  const current = (id: number) =>
    d.jobs.find((j: Row) => j.loomId === id && j.done < j.plan);
  const start = shiftDate(d.today, 1 - days),
    rows: Row[] = d.batches.filter(
      (b: Row) => b.date >= start && b.date <= d.today,
    );
  const today = rows.filter((b) => b.date === d.today);
  const active = d.jobs.filter((j: Row) => status(j) === "В работе");
  const counts = [
    active.length,
    d.looms.filter((l: Row) => !current(l.id) && !l.repair).length,
    d.looms.filter((l: Row) => l.repair).length,
  ];
  const colors = ["var(--navy)", "var(--jade)", "var(--amber)"];
  const stats = [
    ["В работе", active.length, "заказов", ClipboardList],
    ["Выпуск сегодня", fmt(sum(today, "good")) + " м", "годная ткань", Layers],
    [
      "Брак сегодня",
      fmt(sum(today, "defect")) + " м",
      "по всем сменам",
      AlertCircle,
    ],
    ["Свободно", counts[1] + " из " + d.looms.length, "станков", Factory],
  ];
  const chart = Array.from({ length: days }, (_, i) => {
    const dt = shiftDate(start, i);
    return {
      date: date(dt).slice(0, 5),
      Годно: sum(
        rows.filter((b) => b.date === dt),
        "good",
      ),
    };
  });
  const range = (
    <select
      aria-label="Период"
      value={days}
      onChange={(e) => period(+e.target.value)}
    >
      {[7, 14, 30].map((n) => (
        <option key={n} value={n}>
          За {n} дней
        </option>
      ))}
    </select>
  );
  const chartBox = (
    <article className="plot">
      <div className="row">
        <h2>Выпуск ткани, м</h2>
        {range}
      </div>
      <ResponsiveContainer width="100%" height={218}>
        <BarChart data={chart} margin={{ top: 18, left: -6, right: 4 }}>
          <CartesianGrid
            vertical={false}
            strokeDasharray="4 5"
            stroke="var(--border)"
          />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            fontSize={12}
          />
          <YAxis width={57} axisLine={false} tickLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "var(--wash)" }} />
          <Bar
            dataKey="Годно"
            radius={[2, 2, 0, 0]}
            isAnimationActive={false}
            maxBarSize={42}
          >
            {chart.map((v, i) => (
              <Cell
                key={i}
                fill={i === days - 1 ? colors[0] : "var(--series)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </article>
  );
  const ring = (
    <article>
      <h2>Загрузка станков</h2>
      <div className="relative">
        <ResponsiveContainer width="100%" height={175}>
          <PieChart>
            <Pie
              data={counts.map((value) => ({ value }))}
              dataKey="value"
              innerRadius={57}
              outerRadius={74}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {colors.map((c) => (
                <Cell key={c} fill={c} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="middle">
          {Math.round((100 * counts[0]) / (d.looms.length || 1))}%
          <small>занято</small>
        </div>
      </div>
      <div className="row">
        {["Работают", "Свободны", "Ремонт"].map((v, i) => (
          <div key={i}>
            <b>
              <i style={{ background: colors[i] }} />
              {counts[i]}
            </b>
            <small>{v}</small>
          </div>
        ))}
      </div>
    </article>
  );
  function grid(
    title: string,
    head: string,
    data: Row[],
    map: (x: Row) => any[],
    action?: any,
    onClick?: (x: Row) => void,
  ) {
    return (
      <article className="tablebox">
        <div className="row">
          <h2>{title}</h2>
          {action}
        </div>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {head.split("|").map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((r, i) => (
                <tr
                  key={i}
                  onClick={() => onClick?.(r)}
                  className={onClick ? "clickable" : ""}
                >
                  {map(r).map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!data.length && <p className="p-6">Нет записей</p>}
        </div>
      </article>
    );
  }
  const btn = (r: string, secondary = false) => (
    <button className={secondary ? "light" : ""} onClick={() => open(r)}>
      <Plus />
      {titles[r]}
    </button>
  );
  const searchBox = (
    <input
      placeholder="Поиск по таблице"
      value={q}
      onChange={(e) => search(e.target.value)}
    />
  );
  const matches = (...args: any[]) =>
    args.join(" ").toLowerCase().includes(q.trim().toLowerCase());
  const jobs = d.jobs.filter(
    (j: Row) =>
      matches(j.id, j.fabric, name("partners", j.partnerId)) &&
      (!filter || status(j) === filter),
  );
  const jobTable = grid(
    page === "home" ? "Текущие заказы" : "Заказы · " + jobs.length,
    "Заказ|Заказчик|Ткань|Станок|Выполнение, м|Срок|Статус| ",
    page === "home"
      ? jobs.filter((j: Row) => j.plan !== j.done).slice(0, 6)
      : jobs,
    (j) => [
      <b>№ {j.id}</b>,
      name("partners", j.partnerId),
      j.fabric,
      name("looms", j.loomId),
      <>
        {fmt(j.done)} / {fmt(j.plan)}
        <progress value={j.done} max={j.plan} />
      </>,
      date(j.due),
      badge(status(j)),
      <ChevronRight size={16} />,
    ],
    page === "home" ? (
      <button className="text" onClick={() => nav("jobs")}>
        Все заказы <ArrowRight />
      </button>
    ) : (
      <div className="flex gap-2 flex-wrap">
        {searchBox}
        <select onChange={(e) => choose(e.target.value)} value={filter}>
          <option value="">Все статусы</option>
          {["В работе", "В очереди", "Завершён"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
    ),
    (j) => open("info", j),
  );
  const batchTable = (list: Row[]) =>
    grid(
      "Партии · " + list.length,
      "Дата|Заказ|Станок|Годно, м|Брак, м|Причина|Расход, кг",
      list,
      (b) => [
        date(b.date),
        "№ " + b.jobId,
        name("looms", b.loomId),
        fmt(b.good),
        b.defect || "—",
        b.reason || "—",
        fmt(b.grams / 1000),
      ],
      page === "batches" ? (
        <button
          className="light"
          onClick={() => choose(filter ? "" : "defects")}
        >
          {filter ? "Показать все" : "Только с браком"}
        </button>
      ) : null,
    );
  function fields(r: string, o: Row) {
    if (!d) return null;
    const input = (
      k: string,
      t: string,
      type = "text",
      v: any = "",
      min = 1,
      required = true,
    ) => (
      <label>
        {t}
        <input
          name={k}
          type={type}
          defaultValue={v}
          required={required}
          min={type === "number" ? min : undefined}
          maxLength={100}
        />
      </label>
    );
    const sel = (
      k: string,
      t: string,
      items: any[],
      v?: any,
      optional = false,
    ) => (
      <label>
        {t}
        <select name={k} defaultValue={v ?? ""} required={!optional}>
          <option value="">
            {optional ? "В очередь" : "Выберите из списка"}
          </option>
          {items.map((x) => (
            <option key={x.id || x} value={x.id || x}>
              {x.name || x}
            </option>
          ))}
        </select>
      </label>
    );
    const partner = (s: string) =>
      sel(
        "partnerId",
        s,
        d.partners.filter((p: Row) => p.kind === s),
      );
    const material = sel("materialId", "Сырьё", d.materials);
    const title = input("name", "Наименование");
    switch (r) {
      case "repair":
        return (
          <p>
            {o.repair ? "Вернуть в работу" : "Отправить на ремонт"} станок{" "}
            {o.name}?
          </p>
        );
      case "jobs":
      case "edit":
        return (
          <>
            {r === "jobs" && (
              <>
                {partner("Заказчик")}
                {input("fabric", "Ткань")}
                {material}
                {input("rate", "Расход, г/м", "number", 180)}
              </>
            )}
            {input("plan", "План, м", "number", o.plan)}
            {input("due", "Срок", "date", o.due || shiftDate(d.today, 7))}
            {sel(
              "loomId",
              "Станок",
              d.looms.filter(
                (l: Row) => !l.repair && (!current(l.id) || l.id === o.loomId),
              ),
              o.loomId,
              true,
            )}
          </>
        );
      case "batches":
        return (
          <>
            {sel(
              "jobId",
              "Заказ",
              active.map((j: Row) => ({
                id: j.id,
                name:
                  "№ " +
                  j.id +
                  " · " +
                  j.fabric +
                  " · остаток " +
                  fmt(j.plan - j.done) +
                  " м",
              })),
              o.id,
            )}
            {sel(
              "shiftId",
              "Смена",
              d.shifts
                .filter((s: Row) => s.date <= d.today)
                .map((s: Row) => ({
                  id: s.id,
                  name:
                    date(s.date) +
                    " · " +
                    s.period +
                    " · " +
                    name("employees", s.employeeId),
                })),
              d.shifts.find((s: Row) => s.date === d.today)?.id,
            )}
            {input("good", "Годная ткань, м", "number", "", 0)}
            {input("defect", "Брак, м", "number", 0, 0)}
            {input("reason", "Причина брака", "text", "", 0, false)}
          </>
        );
      case "receipts":
        return (
          <>
            {partner("Поставщик")}
            {material}
            {input("grams", "Масса, г", "number")}
          </>
        );
      case "partners":
        return (
          <>
            {title}
            {sel("kind", "Тип", ["Поставщик", "Заказчик"])}
            {input("contact", "Телефон или почта")}
          </>
        );
      case "employees":
        return (
          <>
            {input("name", "ФИО")}
            {input("position", "Должность")}
            {sel("departmentId", "Подразделение", d.departments)}
          </>
        );
      case "shifts":
        return (
          <>
            {sel("employeeId", "Ответственный", d.employees)}
            {input("date", "Дата", "date", d.today)}
            {sel("period", "Смена", ["День", "Ночь"])}
          </>
        );
      case "info":
        return (
          <>
            <p>
              {name("partners", o.partnerId)} · {o.fabric} ·{" "}
              {name("looms", o.loomId)}
            </p>
            {badge(status(o))}
            <h2 className="mt-5">
              {fmt(o.done)} из {fmt(o.plan)} м
            </h2>
            <progress value={o.done} max={o.plan} />
            <p>
              {name("materials", o.materialId)} · {o.rate} г/м
            </p>
            {write && o.done < o.plan && (
              <div className="flex gap-2">
                {o.loomId && (
                  <button type="button" onClick={() => open("batches", o)}>
                    Записать выпуск
                  </button>
                )}
                <button
                  type="button"
                  className="light"
                  onClick={() => open("edit", o)}
                >
                  Изменить заказ
                </button>
              </div>
            )}
            {grid(
              "История",
              "Дата|Станок|Годно|Брак",
              d.batches.filter((b: Row) => b.jobId === o.id),
              (b) => [date(b.date), name("looms", b.loomId), b.good, b.defect],
            )}
          </>
        );
      default:
        return title;
    }
  }
  async function excel() {
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        await api("export.xlsx?from=" + start + "&to=" + d?.today),
      );
      a.download = "Выпуск.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e: any) {
      fail(e.message);
    }
  }
  const screens: Row = {
    home: (
      <>
        <div className="metrics">
          {stats.map(([t, v, l, Icon]: any, i) => (
            <article key={t}>
              <div className="row">
                {t}
                <Icon color={[...colors, "var(--slate)"][i]} />
              </div>
              <strong>{v}</strong>
              <small>{l}</small>
            </article>
          ))}
        </div>
        <div className="charts">
          {chartBox}
          {ring}
        </div>
        {jobTable}
      </>
    ),
    jobs: jobTable,
    looms: (
      <div className="machines">
        {d.looms.map((l: Row) => {
          const j = current(l.id);
          return (
            <article key={l.id}>
              <div className="row">
                <h2>{l.name}</h2>
                {badge(l.repair ? "Ремонт" : j ? "В работе" : "Свободен")}
              </div>
              <p>{j ? "№ " + j.id + " · " + j.fabric : "Нет заказа"}</p>
              {j ? (
                <button className="light" onClick={() => open("info", j)}>
                  Открыть заказ
                </button>
              ) : (
                write && (
                  <button className="light" onClick={() => open("repair", l)}>
                    {l.repair ? "Вернуть в цех" : "На ремонт"}
                  </button>
                )
              )}
            </article>
          );
        })}
      </div>
    ),
    batches: batchTable(
      filter ? d.batches.filter((b: Row) => b.defect) : d.batches,
    ),
    materials: (
      <>
        {grid(
          "Остатки",
          "Материал|В наличии, кг|Поступило, кг|Списано, кг",
          d.materials,
          (m) => {
            const received = sum(
              d.receipts.filter((r: Row) => r.materialId === m.id),
              "grams",
            );
            return [
              m.name,
              <b>{fmt(m.grams / 1000)}</b>,
              fmt(received / 1000),
              fmt((received - m.grams) / 1000),
            ];
          },
          admin && btn("materials", true),
        )}
        {grid(
          "Поступления",
          "Дата|Сырьё|Поставщик|Масса, кг",
          d.receipts,
          (r) => [
            date(r.date),
            name("materials", r.materialId),
            name("partners", r.partnerId),
            fmt(r.grams / 1000),
          ],
        )}
      </>
    ),
    partners: grid(
      "Справочник",
      "Наименование|Тип|Контакты",
      d.partners.filter((p: Row) => matches(p.name, p.kind, p.contact)),
      (p) => [p.name, badge(p.kind), p.contact],
      searchBox,
    ),
    employees: grid(
      "Состав подразделений",
      "Сотрудник|Должность|Подразделение",
      d.employees,
      (e) => [e.name, e.position, name("departments", e.departmentId)],
      admin && btn("departments", true),
    ),
    shifts: grid(
      "График работы",
      "Дата|Смена|Ответственный|Выпуск, м|Брак, м",
      d.shifts,
      (s) => {
        const b = d.batches.filter((b: Row) => b.shiftId === s.id);
        return [
          date(s.date),
          badge(s.period),
          name("employees", s.employeeId),
          fmt(sum(b, "good")),
          fmt(sum(b, "defect")),
        ];
      },
    ),
    reports: (
      <>
        <div className="charts">
          {chartBox}
          <article>
            <h2>Итоги периода</h2>
            <p>
              {date(start)} — {date(d.today)}
            </p>
            {["Годная ткань", "Брак", "Сырьё"].map((s, i) => (
              <div key={s} className="row border-t border-slate-100 py-3">
                {s}
                <b>
                  {fmt(
                    sum(rows, ["good", "defect", "grams"][i]) /
                      (i === 2 ? 1000 : 1),
                  )}
                  {i === 2 ? " кг" : " м"}
                </b>
              </div>
            ))}
          </article>
        </div>
        {batchTable(rows)}
      </>
    ),
    events: grid(
      "Последние операции",
      "Дата и время|Сотрудник|Операция|Номер записи",
      d.events,
      (x) => [
        new Date(x.at).toLocaleString("ru-RU"),
        x.user.name,
        x.action,
        x.entity,
      ],
    ),
  };
  return (
    <>
      <aside>
        {logo}
        <nav aria-label="Разделы">
          {Object.entries(pages)
            .filter(([k]) => admin || k !== "events")
            .map(([k, [s, I]]) => (
              <button
                key={k}
                aria-current={k === page ? "page" : undefined}
                className={k === page ? "selected" : ""}
                onClick={() => nav(k)}
              >
                <I />
                {s}
              </button>
            ))}
        </nav>
        <footer>
          <span className="initials">
            {d.user.name
              .split(" ")
              .map((part: string) => part[0])
              .slice(0, 2)
              .join("")}
          </span>
          <div>
            {d.user.name}
            <small>{roles[d.user.role]}</small>
          </div>
          <button title="Выход" onClick={logout}>
            <LogOut />
          </button>
        </footer>
      </aside>
      <main>
        <div className="printLogo">{logo}</div>
        <header>
          <div>
            <h1>{page === "home" ? "Обзор производства" : pages[page][0]}</h1>
            <small>Ткацкий цех · {date(d.today)}</small>
          </div>
          <div className="flex gap-2">
            <button title="Обновить" className="light" onClick={load}>
              <RefreshCw />
            </button>
            {page === "reports" ? (
              <>
                <button onClick={excel}>
                  <Download />
                  Excel
                </button>
                <button className="light" onClick={() => window.print()}>
                  <Printer />
                  PDF
                </button>
              </>
            ) : (
              write &&
              (admin || !["looms", "employees", "partners"].includes(page)) &&
              page !== "events" &&
              btn(
                page === "home"
                  ? "jobs"
                  : page === "materials"
                    ? "receipts"
                    : page,
              )
            )}
          </div>
        </header>
        {!modal && err}
        {screens[page]}
      </main>
      {modal && (
        <div
          className="overlay"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              show(null);
              fail("");
            }
          }}
        >
          <form key={modal.key} onSubmit={submit}>
            <div className="row">
              <h2>
                {titles[modal.r] ||
                  (
                    {
                      info: "Заказ № " + modal.row.id,
                      edit: "Изменить заказ",
                      repair: "Режим станка",
                    } as Row
                  )[modal.r]}
              </h2>
              <button
                type="button"
                className="text"
                aria-label="Закрыть"
                onClick={() => {
                  show(null);
                  fail("");
                }}
              >
                <X />
              </button>
            </div>
            {fields(modal.r, modal.row)}
            {err}
            {modal.r !== "info" && <button disabled={busy}>Сохранить</button>}
          </form>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
