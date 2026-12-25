import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("hints in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let count = 0;

  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  const user = () =>
    db.sql(`insert into auth.users (email, email_confirmed_at)
      values ('learner${(count += 1)}@example.com', now()) returning id`);
  const start = (owner: string, more = "") =>
    db.as(owner, `select public.start_chat('general', 'Solve 2x = 6', null, '{}'${more})`);
  const last = (chat: string) =>
    db.sql(`select id from public.messages where chat_id = '${chat}' order by id desc limit 1`);
  const begin = (owner: string, source: string, fix: string | null, fixes = 60) =>
    db.server(`select public.begin_answer('${owner}', ${source},
      ${fix ? `'${fix}'` : "null"}, 15, ${fixes})`);
  const save = (source: string, fix: string | null, hint: number | null) =>
    db.server(`select public.save_answer(${source}, ${fix ? `'${fix}'` : "null"}, 'Text',
      '{}', ${hint ?? "null"}::smallint)`);
  const used = (owner: string) =>
    db.sql(`select questions, quick_fixes from public.daily_usage where user_id = '${owner}'`);

  it("keeps the switch with the chat, off unless chosen", () => {
    const ann = user();
    const hints = (chat: string) =>
      db.sql(`select hints_first from public.chats where id = '${chat}'`);
    expect(hints(start(ann))).toBe("f");
    const chat = start(ann, ", true");
    expect(hints(chat)).toBe("t");
    db.as(ann, `update public.chats set hints_first = false where id = '${chat}'`);
    expect(hints(chat)).toBe("f");
    db.as(user(), `update public.chats set hints_first = true where id = '${chat}'`);
    expect(hints(chat)).toBe("f");
  });

  it("counts one question, then quick fixes, and never refuses the answer", () => {
    const ann = user();
    const chat = start(ann, ", true");
    const question = last(chat);
    expect(begin(ann, question, null)).toBe("ok");
    save(question, null, 1);
    const first = last(chat);
    expect(begin(ann, first, "next_hint")).toBe("ok");
    save(first, "next_hint", 2);
    expect(used(ann)).toBe("1|1");

    const second = last(chat);
    expect(begin(ann, second, "next_hint", 1)).toBe("limit");
    expect(begin(ann, second, "full_answer", 1)).toBe("ok");
    save(second, "full_answer", null);
    expect(used(ann)).toBe("1|2");
    expect(begin(ann, second, "full_answer")).toBe("done");
    expect(
      db.sql(`select string_agg(coalesce(hint::text, '-'), '' order by id)
        from public.messages where chat_id = '${chat}'`),
    ).toBe("-12-");
  });

  it("leaves hints out of quizzes and the answer metrics", () => {
    const ann = user();
    const chat = start(ann, ", true");
    begin(ann, last(chat), null);
    save(last(chat), null, 1);
    expect(db.server(`select public.begin_quiz('${ann}', ${last(chat)}, 15)`)).toContain("none");
    expect(db.sql("select count(*) from public.answer_metrics")).toBe("0");
  });

  it("does not let learners write hints", () => {
    const ann = user();
    const chat = start(ann);
    expect(() =>
      db.as(
        ann,
        `insert into public.messages (chat_id, role, content, hint)
          values ('${chat}', 'user', 'x', 1)`,
      ),
    ).toThrow();
    expect(() => save(last(chat), null, 4)).toThrow();
    expect(() =>
      db.as(ann, `select public.save_answer(${last(chat)}, null, 'x', '{}', null)`),
    ).toThrow();
  });
});
