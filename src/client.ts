import { day, slot, midnight } from "./time";
const el = (id: string) => document.getElementById(id)!;
const view = el("view"),
  user = el("user"),
  dialog = document.querySelector("dialog")!;
type Booking = {
  id: string;
  name: string;
  member: number;
  start: number;
  duration: number;
};
type Member = { id: number; name: string };
let me = 0,
  members: Member[] = [],
  rows: Booking[] = [],
  now = Date.now(),
  date = midnight(now),
  duration = 30,
  active = false,
  busy = false;
const page = location.pathname.split("/")[1];
const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const format = (t: number, opts: Intl.DateTimeFormatOptions) =>
  new Date(t).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", ...opts });
const time = (t: number) =>
  format(t, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const label = (t: number) =>
  format(t, { month: "numeric", day: "numeric", weekday: "short" });
const end = (r: Booking) => r.start + r.duration * 60000;
const range = (s: number, d: number) => time(s) + " 〜 " + time(s + d * 60000);
const button = (action: string, text: string, cls = "") =>
  `<button data-action="${action}" class="${cls}">${text}</button>`;
async function api<T = unknown>(
  path: string,
  data?: object,
  method = data ? "POST" : "GET",
) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res.status === 401) login();
  if (!res.headers.get("Content-Type")?.includes("json"))
    throw Error("接続できませんでした。もう一度お試しください");
  const value = (await res.json()) as T & { error?: string };
  if (!res.ok) throw Error(value.error);
  return value;
}
function login() {
  active = false;
  user.hidden = true;
  view.innerHTML = `<div class="welcome"><img src="/sofa.svg" alt="" width="208"><h1>おかえりなさい</h1><p>家族の合言葉を入力してください。</p><form><input aria-label="合言葉" name="key" type="password" placeholder="合言葉" required><button class="primary">入る</button></form></div>`;
}
function choose() {
  active = false;
  view.innerHTML = `<h1>どなたですか？</h1><div class="flex flex-wrap gap-2 my-6">${members.map((m) => button("select:" + m.id, escapeText(m.name))).join("")}</div><form><input name="name" aria-label="新しい名前" placeholder="新しい名前" maxlength="20" required><button class="primary">登録する</button></form>`;
}
async function init() {
  const data = await api<{ members: Member[]; member: number }>("members");
  members = data.members;
  me = data.member;
  const person = members.find((m) => m.id === me);
  if (!person) return choose();
  user.hidden = false;
  user.textContent = person.name + " ▾";
  active = true;
  await refresh();
}
let sequence = 0;
async function refresh() {
  const request = ++sequence;
  const data = await api<{ now: number; results: Booking[] }>("reservations");
  if (!active || request !== sequence) return;
  now = data.now;
  rows = data.results;
  date = Math.max(date, midnight(now));
  render();
}
function list(items: Booking[]) {
  return (
    items
      .map(
        (r) =>
          `<article><div><small>${label(r.start)}</small><strong>${range(r.start, r.duration)}</strong></div><span>${escapeText(r.name)}</span>${page === "me" ? button("cancel:" + r.id, "取り消す") : ""}</article>`,
      )
      .join("") || '<p class="empty">予約はありません。</p>'
  );
}
let lastHTML = "";
function render() {
  const today = midnight(now),
    current = rows.find((r) => r.start <= now),
    next = rows.find((r) => r.start > now);
  let html = "";
  if (page === "reserve") {
    const dates = Array.from({ length: 8 }, (_, i) => today + i * day);
    let slots = "";
    for (let s = date; s < date + day; s += slot) {
      if (s < now) continue;
      const hit = rows.find(
        (r) => r.start < s + duration * 60000 && end(r) > s,
      );
      slots += hit
        ? `<button disabled>${time(s)}<small>${hit.start >= s + slot ? "後半に予約あり" : escapeText(hit.name)}</small></button>`
        : button("book:" + s, time(s));
    }
    html = `<h1>予約する</h1><h2>${label(date)}</h2><div class="dates">${dates.map((t, i) => button("date:" + t, (i ? format(t, { weekday: "short" }) : "今日") + "<strong>" + new Date(t + 9 * 3600000).getUTCDate() + "</strong>", date === t ? "selected" : "")).join("")}</div><h2>利用時間</h2><div class="flex gap-2">${[30, 60].map((d) => button("duration:" + d, d + "分", duration === d ? "selected flex-1" : "flex-1")).join("")}</div><h2>開始時間</h2><div class="slots">${slots}</div>${slots ? "" : "<p>今日の受付は終了しました。</p>"}`;
  } else if (page === "me") {
    html = "<h1>自分の予約</h1>" + list(rows.filter((r) => r.member === me));
  } else {
    html = `<div class="welcome"><img src="/sofa.svg" alt="" width="240"><h1>${current ? escapeText(current.name) + "さんが利用中です" : "いま、ソファは空いています"}</h1><p>${current ? time(end(current)) + " までの予約です。" : next ? "次の予約は " + label(next.start) + " " + time(next.start) + " からです。" : "次の予約はまだありません。"}</p><a class="primary" href="/reserve">予約する</a></div><h2>今日の予約 <small>${label(now)}</small></h2>${list(rows.filter((r) => r.start < today + day))}`;
  }
  if (
    lastHTML !== html ||
    !view.querySelector("h1") ||
    view.querySelector("form")
  ) {
    view.innerHTML = html;
    lastHTML = html;
  }
}
async function run(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  el("message").textContent = "";
  try {
    await fn();
  } catch (e) {
    el("message").textContent = (e as Error).message;
  } finally {
    busy = false;
  }
}
user.onclick = () => {
  if (!busy) choose();
};
view.onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.target as HTMLFormElement);
  run(async () => {
    if (data.has("key")) await api("session", { key: data.get("key") });
    else
      await api("session", {
        member: (
          await api<{ id: number }>("members", { name: data.get("name") })
        ).id,
      });
    await init();
  });
};
view.onclick = (e) => {
  const action = (e.target as HTMLElement).closest("button")?.dataset.action;
  if (!action || busy) return;
  el("message").textContent = "";
  const [kind, value] = action.split(":");
  if (kind === "select")
    return run(async () => {
      await api("session", { member: +value });
      await init();
    });
  if (kind === "date") date = +value;
  else if (kind === "duration") duration = +value;
  else {
    const book = kind === "book",
      r = rows.find((r) => r.id === value);
    const start = r?.start ?? +value,
      d = r?.duration ?? duration;
    el("confirm").textContent =
      label(start) + " " + range(start, d) + "（" + d + "分）";
    el("ok").textContent = book ? "予約する" : "予約を取り消す";
    el("ok").onclick = () =>
      run(async () => {
        dialog.close();
        try {
          if (book) await api("reservations", { start, duration: d });
          else await api("reservations/" + value, undefined, "DELETE");
        } catch (e) {
          await refresh();
          throw e;
        }
        if (book) location.assign("/me");
        else await refresh();
      });
    dialog.showModal();
    return;
  }
  render();
};
el("back").onclick = () => dialog.close();
setInterval(() => {
  if (active && !dialog.open && !document.hidden && !busy)
    refresh().catch((e) => {
      el("message").textContent = e.message;
    });
}, 15000);
run(init);
