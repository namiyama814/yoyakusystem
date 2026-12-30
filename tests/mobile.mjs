import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(4500);
  page.on("pageerror", (e) => console.log(e.message));
  const click = (s) =>
    page.getByRole("button", { name: s, exact: true }).click();
  try {
    await page.goto("http://localhost:5173/");
    await page
      .getByLabel("合言葉")
      .fill(readFileSync(".dev.vars", "utf8").split("FAMILY_KEY=")[1].trim());
    await click("入る");
    const name = "テスト" + Date.now();
    await page.getByLabel("新しい名前").waitFor();
    if (await page.getByRole("button", { name, exact: true }).count())
      await click(name);
    else {
      await page.getByLabel("新しい名前").fill(name);
      await click("登録する");
    }
    await page.locator(".welcome a").click();
    await page.locator(".dates button").nth(1).click();
    await click("60分");
    await page.locator(".slots button:enabled").first().click();
    await click("予約する");
    await page.locator("article").first().waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= 375),
    );
    await page.locator("article button").first().click();
    await click("予約を取り消す");
    await page.locator(".empty").waitFor();
    console.log("mobile OK");
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(0, 200));
    throw e;
  }
} finally {
  await browser.close();
}
