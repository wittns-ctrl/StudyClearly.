import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

const CARDS = `'[{"front":"One?","back":"1"},{"front":"Two?","back":"2"}]'::jsonb`;

describe.skipIf(!hasPostgres())("flashcards in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let ann: string;
  let ben: string;

  beforeAll(() => {
    db = startDatabase();
    const user = (name: string) =>
      db.sql(
        `insert into auth.users (email, email_confirmed_at) values ('${name}@example.com', now()) returning id`,
      );
    ann = user("ann");
    ben = user("ben");
  }, 60_000);
  afterAll(() => db?.stop());

  const startChat = (owner: string) =>
    db.as(owner, "select public.start_chat('sciences', 'Why?', null, '{}')");
  /** Adds an answered question to a chat. Returns the answer's id. */
  const answer = (chat: string, links = "{https://example.com}") =>
    db.sql(`with asked as (
        insert into public.messages (chat_id, role, content) values ('${chat}', 'user', 'Why?') returning id
      )
      insert into public.messages (chat_id, role, content, source_id, links)
      select '${chat}', 'assistant', 'Because.', id, '${links}' from asked returning id`);
  const begin = (owner: string, chat: string, limit = 15) =>
    JSON.parse(db.server(`select public.begin_card_set('${owner}', '${chat}', ${limit})`));
  const save = (set: string, topic = "Light") =>
    db.server(`select public.save_card_set('${set}', 'sciences', '${topic}', ${CARDS})`);
  const used = (owner: string) =>
    Number(
      db.sql(
        `select coalesce(sum(questions), 0) from public.daily_usage where user_id = '${owner}'`,
      ),
    );
  function made(owner: string, topic?: string) {
    const chat = startChat(owner);
    answer(chat);
    const { id } = begin(owner, chat);
    save(id, topic);
    const cards = db.sql(`select id from public.flashcards where set_id = '${id}' order by id`);
    return { chat, set: id as string, cards: cards.split("\n") };
  }
  const review = (owner: string, card: string, reviews: number, days = 2) =>
    db.server(`select public.review_card('${owner}', ${card}, ${reviews}, 'good', ${days}, 2.5)`);

  it("counts a set once, and covers only new answers the next time", () => {
    const chat = startChat(ann);
    expect(begin(ann, chat).status).toBe("none");
    const first = answer(chat);
    const before = used(ann);
    const set = begin(ann, chat);
    expect(set).toMatchObject({ status: "ok", after: 0 });
    expect(begin(ann, chat).status).toBe("busy");
    const topic = save(set.id);
    expect(save(set.id)).toBe(topic);
    expect(db.sql(`select count(*) from public.flashcards where set_id = '${set.id}'`)).toBe("2");
    expect(begin(ann, chat)).toEqual({ status: "ready", id: set.id, topic: Number(topic) });
    expect(used(ann)).toBe(before + 1);

    answer(chat, "{}"); // A refusal has nothing to learn.
    expect(begin(ann, chat).status).toBe("ready");
    answer(chat);
    expect(begin(ann, chat)).toMatchObject({ status: "ok", after: Number(first) });
    expect(used(ann)).toBe(before + 2);
  });

  it("can make cards again after all of them were deleted", () => {
    const { chat, set } = made(ann);
    db.as(ann, `delete from public.flashcards where set_id = '${set}'`);
    expect(begin(ann, chat)).toMatchObject({ status: "ok", after: 0 });
  });

  it("gives the question back when writing fails, and takes over a stuck set", () => {
    const chat = startChat(ann);
    answer(chat);
    const before = used(ann);
    const { id } = begin(ann, chat);
    db.server(`select public.cancel_card_set('${id}'); select public.cancel_card_set('${id}')`);
    expect(used(ann)).toBe(before);
    const second = begin(ann, chat);
    db.sql(
      `update public.card_sets set started_at = now() - interval '3 minutes' where id = '${second.id}'`,
    );
    expect(begin(ann, chat)).toMatchObject({ status: "ok", id: second.id });
    expect(used(ann)).toBe(before + 1);
    save(second.id);
    db.server(`select public.cancel_card_set('${second.id}')`);
    expect(used(ann)).toBe(before + 1);
  });

  it("stops at the daily limit, and at other people's chats", () => {
    const chat = startChat(ben);
    answer(chat);
    expect(begin(ben, chat, 0).status).toBe("limit");
    expect(begin(ann, chat).status).toBe("none");
    expect(used(ben)).toBe(0);
  });

  it("saves a review once, and only for the owner", () => {
    const { cards } = made(ann);
    expect(review(ben, cards[0], 0)).toBe("f");
    expect(review(ann, cards[0], 0)).toBe("t");
    expect(review(ann, cards[0], 0, 9)).toBe("t");
    expect(
      db.sql(`select reviews || ' ' || interval_days || ' ' || (due_on - public.utc_today())
        from public.flashcards where id = ${cards[0]}`),
    ).toBe("1 2 2");
    expect(db.sql(`select count(*) from public.card_reviews where card_id = ${cards[0]}`)).toBe(
      "1",
    );
    expect(review(ann, "999999", 0)).toBe("f");
  });

  it("lists decks with what is due, for the owner only", () => {
    const { cards } = made(ben, "Sound");
    review(ben, cards[0], 0);
    expect(db.as(ben, "select name, cards, due from public.card_decks()")).toBe("Sound|2|1");
    expect(db.as(ann, "select count(*) from public.card_decks() where name = 'Sound'")).toBe("0");
    expect(() => db.sql("set role anon; select public.card_decks()")).toThrow(/permission denied/);
  });

  it("lets learners change the words of their own cards, and nothing else", () => {
    const { cards } = made(ann);
    const update = (owner: string, change: string) =>
      db.as(owner, `update public.flashcards set ${change} where id = ${cards[0]} returning front`);
    expect(update(ann, "front = 'New'")).toBe("New");
    expect(update(ben, "front = 'Mine'")).toBe("");
    expect(db.as(ben, `delete from public.flashcards where id = ${cards[0]} returning id`)).toBe(
      "",
    );
    expect(() => update(ann, "front = ''")).toThrow(/check constraint/);
    for (const change of ["due_on = '2030-01-01'", "reviews = 9", `user_id = '${ben}'`]) {
      expect(() => update(ann, change)).toThrow(/permission denied/);
    }
    for (const table of ["card_sets", "flashcards", "card_reviews"]) {
      expect(db.as(ben, `select count(*) from public.${table} where user_id = '${ann}'`)).toBe("0");
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    for (const call of [
      `begin_card_set('${ann}', gen_random_uuid(), 99)`,
      `save_card_set(gen_random_uuid(), 'a', 'b', '[]')`,
      `cancel_card_set(gen_random_uuid())`,
      `review_card('${ann}', 1, 0, 'good', 1, 2.5)`,
    ]) {
      expect(() => db.as(ann, `select public.${call}`)).toThrow(/permission denied/);
    }
  });

  it("keeps cards when their chat is deleted, and deletes all with the account", () => {
    const { set, cards } = made(ann);
    review(ann, cards[0], 0);
    db.as(ann, "delete from public.chats");
    expect(db.sql(`select count(*) from public.flashcards where set_id = '${set}'`)).toBe("2");
    db.as(ann, "select public.delete_account()");
    for (const table of ["card_sets", "flashcards", "card_reviews", "topics"]) {
      expect(db.sql(`select count(*) from public.${table} where user_id = '${ann}'`)).toBe("0");
    }
  });
});
