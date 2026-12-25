import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

const QUESTIONS = `'[{"type":"short"}]'::jsonb`;
const ATTEMPT = "aaaaaaaa-0000-4000-8000-00000000000";

describe.skipIf(!hasPostgres())("quizzes in the database", () => {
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

  /** A chat with an answered question. Returns the answer's id. */
  function answer(owner: string, links = "{https://example.com}") {
    const chat = db.as(owner, "select public.start_chat('sciences', 'Why?', null, '{}')");
    return db.sql(`insert into public.messages (chat_id, role, content, source_id, links)
      select chat_id, 'assistant', 'Because.', id, '${links}' from public.messages where chat_id = '${chat}' returning id`);
  }
  const begin = (owner: string, message: string, limit = 15) =>
    JSON.parse(db.server(`select public.begin_quiz('${owner}', ${message}, ${limit})`));
  const save = (quiz: string, topic = "Light") =>
    db.server(`select public.save_quiz('${quiz}', 'sciences', '${topic}', ${QUESTIONS})`);
  const used = (owner: string, column = "questions") =>
    Number(
      db.sql(
        `select coalesce(sum(${column}), 0) from public.daily_usage where user_id = '${owner}'`,
      ),
    );
  function written(owner: string, topic?: string) {
    const { id } = begin(owner, answer(owner));
    save(id, topic);
    return id as string;
  }
  const finish = (owner: string, quiz: string, attempt: string, score = 1) =>
    db.server(`select public.finish_quiz('${owner}', '${quiz}', '${attempt}', '[]', ${score}, 5)`);

  it("counts a quiz once, and opens it again for free", () => {
    const message = answer(ann);
    const before = used(ann);
    const first = begin(ann, message);
    expect(first.status).toBe("ok");
    expect(begin(ann, message).status).toBe("busy");
    save(first.id);
    expect(begin(ann, message)).toEqual({ status: "ready", id: first.id });
    expect(used(ann)).toBe(before + 1);
  });

  it("gives the question back when writing fails", () => {
    const message = answer(ann);
    const before = used(ann);
    const { id } = begin(ann, message);
    db.server(`select public.cancel_quiz('${id}')`);
    db.server(`select public.cancel_quiz('${id}')`);
    expect(used(ann)).toBe(before);
    expect(begin(ann, message).status).toBe("ok");
  });

  it("does not cancel a finished quiz", () => {
    const quiz = written(ann);
    const before = used(ann);
    db.server(`select public.cancel_quiz('${quiz}')`);
    expect(used(ann)).toBe(before);
  });

  it("takes over a quiz that never finished, without counting again", () => {
    const message = answer(ann);
    const { id } = begin(ann, message);
    const before = used(ann);
    db.sql(
      `update public.quizzes set started_at = now() - interval '3 minutes' where id = '${id}'`,
    );
    expect(begin(ann, message)).toEqual({ status: "ok", id });
    expect(used(ann)).toBe(before);
  });

  it("stops at the daily limit", () => {
    expect(begin(ben, answer(ben), 0).status).toBe("limit");
    expect(used(ben)).toBe(0);
  });

  it("refuses other people's answers, questions and refusals", () => {
    const message = answer(ann);
    expect(begin(ben, message).status).toBe("none");
    expect(begin(ann, String(Number(message) - 1)).status).toBe("none");
    expect(begin(ann, answer(ann, "{}")).status).toBe("none");
  });

  it("uses one topic for the same name in the same subject", () => {
    written(ann, "Photosynthesis");
    written(ann, "photosynthesis");
    expect(db.sql("select count(*) from public.topics where lower(name) = 'photosynthesis'")).toBe(
      "1",
    );
  });

  it("limits study tools apart from questions", () => {
    const questions = used(ben);
    const use = () => db.server(`select public.use_study_tool('${ben}', 2)`);
    expect([use(), use(), use()]).toEqual(["t", "t", "f"]);
    db.server(`select public.refund_study_tool('${ben}')`);
    expect(use()).toBe("t");
    expect(used(ben)).toBe(questions);
  });

  it("keeps the first result, and marks only the learner's own quiz", () => {
    const quiz = written(ann);
    const attempt = `${ATTEMPT}1`;
    const mark = (owner: string) =>
      db.server(
        `select public.save_quiz_mark('${owner}', '${quiz}', '${attempt}', 3, '{"correct": true}')`,
      );
    expect(mark(ben)).toBe("f");
    expect(mark(ann)).toBe("t");
    expect(finish(ben, quiz, attempt)).toBe("f");
    expect(finish(ann, quiz, attempt, 4)).toBe("t");
    expect(finish(ann, quiz, attempt, 1)).toBe("t");
    expect(
      db.sql(
        `select score || ' ' || marks::text from public.quiz_attempts where id = '${attempt}'`,
      ),
    ).toBe('4 {"3": {"correct": true}}');
    expect(mark(ann)).toBe("f");
    // An attempt cannot be moved to another quiz.
    expect(finish(ann, written(ann), attempt)).toBe("f");
  });

  it("shows learners only their own rows, and lets them change nothing", () => {
    const quiz = written(ann);
    finish(ann, quiz, `${ATTEMPT}2`);
    for (const table of ["topics", "quizzes", "quiz_attempts"]) {
      expect(Number(db.as(ann, `select count(*) from public.${table}`))).toBeGreaterThan(0);
      expect(db.as(ben, `select count(*) from public.${table} where user_id = '${ann}'`)).toBe("0");
      expect(() => db.as(ann, `delete from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    expect(() => db.as(ann, `update public.quiz_attempts set score = 5`)).toThrow(
      /permission denied/,
    );
    for (const call of [
      `use_study_tool('${ann}', 9)`,
      `cancel_quiz('${quiz}')`,
      `begin_quiz('${ann}', 1, 99)`,
      `open_quiz_attempt('${ann}', '${quiz}', '${ATTEMPT}9')`,
    ]) {
      expect(() => db.as(ann, `select public.${call}`)).toThrow(/permission denied/);
    }
  });

  it("keeps quizzes when their chat is deleted, and deletes all with the account", () => {
    const quiz = written(ann);
    db.as(ann, "delete from public.chats");
    expect(db.sql(`select message_id is null from public.quizzes where id = '${quiz}'`)).toBe("t");
    db.as(ann, "select public.delete_account()");
    for (const table of ["topics", "quizzes", "quiz_attempts", "daily_usage"]) {
      expect(db.sql(`select count(*) from public.${table} where user_id = '${ann}'`)).toBe("0");
    }
  });
});
