import schema from "../migrations/0001.sql?raw";
import { Hono } from "hono";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import { valid } from "./time";
const app = new Hono<{
  Bindings: { DB: D1Database; FAMILY_KEY: string };
  Variables: { member: number };
}>();
let initialized = false;
async function initialize(db: D1Database) {
  if (initialized) return;
  await db.batch(
    schema
      .trim()
      .split(/;\r?\n(?=CREATE )/)
      .map((sql) => db.prepare(sql)),
  );
  initialized = true;
}
app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (!c.env.FAMILY_KEY) return c.json({ error: "合言葉が未設定です" }, 503);
  if (
    c.req.method !== "GET" &&
    c.req.header("Origin") !== new URL(c.req.url).origin
  )
    return c.json({ error: "送信元を確認してください" }, 403);
  if (c.req.path !== "/api/session") {
    const value = await getSignedCookie(c, c.env.FAMILY_KEY, "family");
    if (!value) return c.json({ error: "合言葉を入力してください" }, 401);
    c.set("member", Number(value));
  }
  if (c.req.path !== "/api/session") await initialize(c.env.DB);
  await next();
});
app.post("/api/session", async (c) => {
  const { key, member = 0 } = await c.req.json<{
    key?: string;
    member?: number;
  }>();
  if (
    key !== c.env.FAMILY_KEY &&
    !(await getSignedCookie(c, c.env.FAMILY_KEY, "family"))
  )
    return c.json({ error: "合言葉が違います" }, 401);
  if (!Number.isSafeInteger(member) || member < 0)
    return c.json({ error: "名前を選んでください" }, 400);
  await initialize(c.env.DB);
  if (
    member &&
    !(await c.env.DB.prepare("SELECT id FROM members WHERE id=?")
      .bind(member)
      .first())
  )
    return c.json({ error: "名前を選んでください" }, 400);
  await setSignedCookie(c, "family", String(Number(member)), c.env.FAMILY_KEY, {
    httpOnly: true,
    sameSite: "Strict",
    secure: c.req.url.startsWith("https:"),
    path: "/",
    maxAge: 31536000,
  });
  return c.json({ ok: true });
});
app.get("/api/members", async (c) =>
  c.json({
    member: c.get("member"),
    members: (await c.env.DB.prepare("SELECT * FROM members ORDER BY id").all())
      .results,
  }),
);
app.post("/api/members", async (c) => {
  const { name } = await c.req.json<{ name: string }>();
  if (typeof name !== "string" || !name.trim() || name.trim().length > 20)
    return c.json({ error: "名前は1〜20文字で入力してください" }, 400);
  const row = await c.env.DB.prepare(
    "INSERT INTO members(name) VALUES(?) ON CONFLICT DO NOTHING RETURNING id",
  )
    .bind(name.trim())
    .first();
  return row ? c.json(row, 201) : c.json({ error: "登録済みの名前です" }, 409);
});
app.get("/api/reservations", async (c) => {
  const now = Date.now();
  const { results } = await c.env.DB.prepare(
    "SELECT r.*,m.name FROM reservations r JOIN members m ON m.id=r.member WHERE start+duration*60000>? ORDER BY start",
  )
    .bind(now)
    .all();
  return c.json({ now, results });
});
app.post("/api/reservations", async (c) => {
  const { start, duration } = await c.req.json<{
    start: number;
    duration: number;
  }>();
  if (!c.get("member") || !valid(start, duration, Date.now()))
    return c.json({ error: "時間と名前を確認してください" }, 400);
  try {
    const id = crypto.randomUUID();
    await c.env.DB.prepare("INSERT INTO reservations VALUES(?,?,?,?)")
      .bind(id, c.get("member"), start, duration)
      .run();
    return c.json({ id }, 201);
  } catch (e) {
    if (String(e).includes("UNIQUE constraint failed: reservation_slots.start"))
      return c.json(
        { error: "先に予約が入りました。別の時間を選んでください" },
        409,
      );
    throw e;
  }
});
app.delete("/api/reservations/:id", async (c) => {
  const { meta } = await c.env.DB.prepare(
    "DELETE FROM reservations WHERE id=? AND member=? AND start+duration*60000>?",
  )
    .bind(c.req.param("id"), c.get("member"), Date.now())
    .run();
  return meta.changes
    ? c.json({ ok: true })
    : c.json({ error: "取り消せる予約がありません" }, 404);
});
export default app;
