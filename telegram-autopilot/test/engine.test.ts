import { describe, expect, it } from "vitest";
import { produce, setOwners, tick } from "../src/engine";
import { runCommand, handleUpdate } from "../src/bot";
import { loadSettings } from "../src/store";
import { bishkek, draft, makeDeps } from "./helpers";

describe("produce", () => {
  it("publishes a verified draft as a photo card to the channel", async () => {
    const { deps, sent, store } = makeDeps({ now: bishkek("2026-12-02", "10:00"), drafts: [draft()] });
    const out = await produce(deps, { kind: "slot", focus: "practical", slotKey: "2026-12-02@10:00" });
    expect(out.status).toBe("published");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ chat: "@testchannel", photo: true });
    expect(await store.countPublished("2026-12-02")).toBe(1);
  });

  it("publishes text only when no suitable photo is found", async () => {
    const { deps, sent } = makeDeps({ now: bishkek("2026-12-02", "10:00"), drafts: [draft({ image_queries: [] })] });
    expect((await produce(deps, { kind: "slot", focus: "practical", slotKey: "k" })).status).toBe("published");
    expect(sent[0].photo).toBe(false);
  });

  it("falls back to text when the post is longer than a photo caption", async () => {
    const long = draft({ body: "Узун текст. ".repeat(120), kind: "explainer", hashtag: "#Түшүндүрмө" });
    const { deps, sent } = makeDeps({ now: bishkek("2026-12-02", "18:00"), drafts: [long] });
    expect((await produce(deps, { kind: "slot", focus: "analysis", slotKey: "k" })).status).toBe("published");
    expect(sent[0].photo).toBe(false);
  });

  it("never publishes author opinion automatically: sends it to the owner and publishes a neutral one", async () => {
    const opinion = draft({ headline: "Менин оюмча, бул мыйзам туура эмес кабыл алынды", contains_author_opinion: true, summary: "мнение автора о законе" });
    const neutral = draft({ headline: "Жогорку Кеңеш жер казынасы боюнча мыйзамды кабыл алды", summary: "Парламент принял поправки о недрах" });
    const { deps, sent, store } = makeDeps({ now: bishkek("2026-12-02", "18:00"), drafts: [opinion, neutral] });
    await setOwners(store, [42]);
    const out = await produce(deps, { kind: "slot", focus: "analysis", slotKey: "k" });
    expect(out.status).toBe("published");
    const toOwner = sent.find((m) => m.chat === 42)!;
    expect(toOwner.html).toContain("согласование");
    expect(toOwner.buttons?.[0][0].callback_data).toMatch(/^approve:/);
    const toChannel = sent.filter((m) => m.chat === "@testchannel");
    expect(toChannel).toHaveLength(1);
    expect(toChannel[0].html).toContain("жер казынасы");
    expect((await store.postsByStatus("pending", 5))[0].headline).toContain("Менин оюмча");
  });

  it("rejects duplicates of earlier posts and tries again", async () => {
    const { deps, sent, tasks } = makeDeps({
      now: bishkek("2026-12-02", "10:00"),
      drafts: [draft(), draft(), draft({ headline: "Кыргызстанда жаңы окуу жылына даярдык башталды", summary: "Подготовка к учебному году" })],
    });
    await produce(deps, { kind: "slot", focus: "practical", slotKey: "a" });
    const out = await produce(deps, { kind: "slot", focus: "practical", slotKey: "b" });
    expect(out.status).toBe("published");
    expect(tasks[2].previousRejection).toMatch(/повтор/);
    expect(sent.filter((m) => m.chat === "@testchannel")).toHaveLength(2);
  });

  it("rejects drafts whose sources do not exist and drafts failing fact-check", async () => {
    const bad = draft({ sources: [{ title: "x", url: "https://example.org/missing", publisher: "x", date: "" }] });
    const { deps, sent, tasks } = makeDeps({
      now: bishkek("2026-12-02", "10:00"),
      drafts: [bad, draft(), draft({ headline: "Түшүндүрмө: каттоону кантип узартуу керек", kind: "explainer", hashtag: "#Түшүндүрмө", summary: "Как продлить регистрацию" })],
      verdicts: [{ verdict: "reject", problems: ["цифра не подтверждается"], headline: "", body: "" }],
    });
    const out = await produce(deps, { kind: "slot", focus: "practical", slotKey: "a" });
    expect(out.status).toBe("published");
    expect(tasks[1].previousRejection).toMatch(/ссылка/);
    expect(tasks[2].previousRejection).toMatch(/фактчекинг/);
    expect(tasks[2].mode).toBe("fallback");
    expect(sent[0].html).toContain("каттоону кантип");
  });

  it("applies fact-check corrections", async () => {
    const { deps, sent } = makeDeps({
      now: bishkek("2026-12-02", "10:00"),
      drafts: [draft()],
      verdicts: [{ verdict: "fix", problems: ["дата"], headline: "", body: draft().body.replace("1-январдан", "15-январдан") }],
    });
    await produce(deps, { kind: "slot", focus: "practical", slotKey: "a" });
    expect(sent[0].html).toContain("15-январдан");
  });
});

describe("tick", () => {
  it("publishes the 10:00 and 18:00 slots once each", async () => {
    const d1 = draft();
    const d2 = draft({ headline: "Кыргызстандын экономикасы 10 айда өстү: Улуттук статистика", hashtag: "#Экономика", summary: "Рост экономики за 10 месяцев" });
    const { deps, sent, clock } = makeDeps({ now: bishkek("2026-12-02", "09:50"), drafts: [d1, d2] });
    await setUrgentOff(deps);
    expect(await tick(deps)).toBe("idle");
    clock.now = bishkek("2026-12-02", "10:00");
    expect(await tick(deps)).toBe("published 2026-12-02@10:00");
    clock.now = bishkek("2026-12-02", "10:10");
    expect(await tick(deps)).toBe("idle");
    clock.now = bishkek("2026-12-02", "18:00");
    expect(await tick(deps)).toBe("published 2026-12-02@18:00");
    expect(sent.filter((m) => m.chat === "@testchannel")).toHaveLength(2);
  });

  it("retries a failed slot and notifies the owner after 3 failures", async () => {
    const { deps, sent, store, clock } = makeDeps({ now: bishkek("2026-12-03", "10:00"), drafts: [] });
    await setUrgentOff(deps);
    await setOwners(store, [7]);
    for (let i = 0; i < 3; i++) {
      clock.now = new Date(bishkek("2026-12-03", "10:00").getTime() + i * 600_000);
      expect(await tick(deps)).toMatch(/^failed/);
    }
    expect(sent.some((m) => m.chat === 7 && m.html.includes("не вышла"))).toBe(true);
    clock.now = bishkek("2026-12-03", "11:00");
    expect(await tick(deps)).toBe("idle");
  });

  it("guarantees the daily minimum in the evening", async () => {
    const { deps, store, clock } = makeDeps({ now: bishkek("2026-12-04", "20:00"), drafts: [draft(), draft({ headline: "Бишкекте жаңы мектеп ачылды: 1200 орун", summary: "Новая школа в Бишкеке", hashtag: "#Коом" })] });
    await setUrgentOff(deps);
    await runCommand(deps, "/schedule 21:00", 1);
    // schedule auto-extends to the minimum of 2 slots
    const s = await loadSettings(store, "@testchannel", "m");
    expect(s.slots.length).toBe(2);
    clock.now = bishkek("2026-12-04", "21:30");
    await tick(deps);
    await tick(deps);
    expect(await store.countPublished("2026-12-04")).toBe(2);
  });

  it("does nothing when paused", async () => {
    const { deps } = makeDeps({ now: bishkek("2026-12-02", "10:00"), drafts: [draft()] });
    await runCommand(deps, "/pause", 1);
    expect(await tick(deps)).toBe("paused");
  });

  it("publishes urgent news out of schedule when found", async () => {
    const urgent = draft({ headline: "Орусия чет өлкөлүктөр үчүн жаңы талапты бүгүндөн киргизди", summary: "Новое требование для иностранцев с сегодняшнего дня" });
    const { deps, sent, store } = makeDeps({ now: bishkek("2026-12-02", "12:00"), drafts: [urgent] });
    await setOwners(store, [5]);
    await store.setSlot("2026-12-02@10:00", { status: "done", attempts: 1, note: null }, 0);
    expect(await tick(deps)).toBe("urgent published");
    expect(sent.some((m) => m.chat === 5 && m.html.includes("Внеочередная"))).toBe(true);
    expect(await store.countPublished("2026-12-02", "urgent")).toBe(1);
  });

  it("processes /now requests from the queue", async () => {
    const { deps, sent, tasks, store } = makeDeps({ now: bishkek("2026-12-02", "13:00"), drafts: [draft()] });
    await setOwners(store, [5]);
    await store.setSlot("2026-12-02@10:00", { status: "done", attempts: 1, note: null }, 0);
    expect(await runCommand(deps, "/now analysis про бюджет 2027", 5)).toMatch(/Принято/);
    expect(await tick(deps)).toBe("manual published");
    expect(tasks[0].extraInstruction).toBe("про бюджет 2027");
    expect(sent.some((m) => m.chat === "@testchannel")).toBe(true);
  });
});

describe("control bot", () => {
  it("lets only the channel creator claim the bot", async () => {
    const { deps, store } = makeDeps({ now: bishkek("2026-12-02", "12:00") });
    const replies: Array<[number | string, string]> = [];
    const tg = {
      sendMessage: async (c: number | string, h: string) => void replies.push([c, h]),
      answerCallback: async () => undefined,
      editReplyMarkup: async () => undefined,
      getChatAdministrators: async () => [
        { status: "creator", user: { id: 111, is_bot: false } },
        { status: "administrator", user: { id: 999, is_bot: true } },
      ],
    };
    const msg = (from: number, text: string) => ({ update_id: 1, message: { message_id: 1, chat: { id: from, type: "private" }, from: { id: from }, text } });
    await handleUpdate(deps, tg, msg(222, "/start"));
    expect(replies[0][1]).toMatch(/служебный бот/);
    await handleUpdate(deps, tg, msg(111, "/start"));
    expect(replies[1][1]).toMatch(/Управление каналом/);
    expect(JSON.parse((await store.getKV("owners"))!)).toEqual([111]);
  });

  it("changes schedule, count, topics and urgent settings", async () => {
    const { deps, store } = makeDeps({ now: bishkek("2026-12-02", "12:00") });
    await runCommand(deps, "/schedule 9:30 13:00 19:00", 1);
    let s = await loadSettings(store, "@testchannel", "m");
    expect(s.slots.map((x) => x.time)).toEqual(["09:30", "13:00", "19:00"]);
    expect(s.minPerDay).toBe(3);
    await runCommand(deps, "/slot 13:00 practical", 1);
    await runCommand(deps, "/count 4", 1);
    await runCommand(deps, "/topic_add analysis Энергетика и строительство ГЭС", 1);
    await runCommand(deps, "/topic_off 1", 1);
    await runCommand(deps, "/urgent interval 90", 1);
    await runCommand(deps, "/urgent max 5", 1);
    await runCommand(deps, "/lang ky+ru", 1);
    s = await loadSettings(store, "@testchannel", "m");
    expect(s.slots).toHaveLength(4);
    expect(s.slots.find((x) => x.time === "13:00")?.focus).toBe("practical");
    expect(s.topics.at(-1)?.title).toBe("Энергетика и строительство ГЭС");
    expect(s.topics[0].enabled).toBe(false);
    expect(s.urgent).toMatchObject({ intervalMin: 90, maxPerDay: 5 });
    expect(s.language).toBe("ky+ru");
    expect(await runCommand(deps, "/schedule 25:00", 1)).toMatch(/Укажите время/);
    expect(await runCommand(deps, "/urgent interval 5", 1)).toMatch(/Формат/);
  });

  it("approves a pending opinion post via button", async () => {
    const opinion = draft({ headline: "Менин оюмча, бул мыйзам туура эмес кабыл алынды", contains_author_opinion: true, summary: "мнение" });
    const { deps, sent, store } = makeDeps({ now: bishkek("2026-12-02", "18:00"), drafts: [opinion, draft()] });
    await setOwners(store, [42]);
    await produce(deps, { kind: "slot", focus: "analysis", slotKey: "k" });
    const pending = (await store.postsByStatus("pending", 1))[0];
    const tg = {
      sendMessage: async () => undefined,
      answerCallback: async () => undefined,
      editReplyMarkup: async () => undefined,
      getChatAdministrators: async () => [],
    };
    await handleUpdate(deps, tg, { update_id: 2, callback_query: { id: "c", from: { id: 42 }, data: `approve:${pending.id}` } });
    expect((await store.getPost(pending.id))?.status).toBe("published");
    expect(sent.filter((m) => m.chat === "@testchannel" && m.html.includes("Менин оюмча"))).toHaveLength(1);
  });
});

async function setUrgentOff(deps: Parameters<typeof runCommand>[0]) {
  await runCommand(deps, "/urgent off", 1);
}

describe("weekly guide", () => {
  it("prepares the guide on the chosen day and sends it to the owner instead of publishing", async () => {
    // 2026-12-06 is a Sunday; default guide time is 12:00 Bishkek.
    const guide = draft({ headline: "Россияда каттоого кантип туруу керек: кадам-кадам", hashtag: "#Түшүндүрмө", kind: "explainer", summary: "Как встать на миграционный учёт" });
    const { deps, sent, store, tasks } = makeDeps({ now: bishkek("2026-12-06", "12:05"), drafts: [guide] });
    await setOwners(store, [42]);
    await runCommand(deps, "/urgent off", 42);
    // Mark the day's regular slots as done so the tick reaches the guide.
    await store.setSlot("2026-12-06@10:00", { status: "done", attempts: 1, note: null }, 0);
    const res = await tick(deps);
    expect(res).toContain("guide sent for approval");
    expect(tasks[0].mode).toBe("guide");
    expect(sent).toHaveLength(1);
    expect(sent[0].chat).toBe(42);
    expect(sent[0].html).toContain("Еженедельная памятка");
    expect(sent[0].buttons?.[0][0].callback_data).toMatch(/^approve:/);
    expect(await store.countPublished("2026-12-06")).toBe(0);
    // Not repeated on the next tick.
    expect(await tick(deps)).not.toContain("guide");
  });

  it("/guide changes the day and time", async () => {
    const { deps, store } = makeDeps({ now: bishkek("2026-12-06", "09:00") });
    await setOwners(store, [42]);
    await runCommand(deps, "/guide сб 15:30", 42);
    const s = await loadSettings(store, "@testchannel", "m");
    expect(s.guide).toEqual({ enabled: true, weekday: 6, time: "15:30" });
  });
});
