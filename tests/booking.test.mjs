import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { valid, slot, midnight, day } from "../src/time.ts";
test("JST rollover and booking limits", () => {
  const now = Date.parse("2026-12-31T23:59:00+09:00");
  const today = midnight(now);
  assert.equal(today + day, now + 60000);
  assert.ok(valid(today + 8 * day - slot, 60, now));
  for (const [s, d] of [
    [today, 30],
    [today + 8 * day, 30],
    [today + day, 45],
    [now, 60],
  ])
    assert.ok(!valid(s, d, now));
});
test("overlap rolls back both slots and cancellation releases both", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/0001.sql", "utf8"));
  db.exec("INSERT INTO members VALUES(1,'A'),(2,'B')");
  const add = db.prepare("INSERT INTO reservations VALUES(?,?,?,?)");
  add.run("a", 1, slot, 30);
  assert.throws(() => add.run("b", 2, 0, 60), /UNIQUE/);
  add.run("c", 2, 0, 30);
  db.exec("DELETE FROM reservations");
  add.run("d", 1, 0, 60);
  assert.throws(() => add.run("e", 2, slot, 30), /UNIQUE/);
  db.close();
});
