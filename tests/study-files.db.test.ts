import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("studying from files in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let ann: string;
  let ben: string;
  let files = 0;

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

  const upload = (owner: string, age = "0 minutes") =>
    db.sql(`insert into public.uploads (user_id, path, name, kind, created_at)
      values ('${owner}', 'file-${(files += 1)}', 'notes.pdf', 'pdf', now() - interval '${age}')
      returning id`);
  type Begun = { status: string; id?: string; topic?: number };
  const begin = (what: "quiz" | "card_set", owner: string, file: string, limit = 15): Begun =>
    JSON.parse(db.server(`select public.begin_file_${what}('${owner}', '${file}', ${limit})`));
  const used = (owner: string) =>
    Number(
      db.sql(
        `select coalesce(sum(questions), 0) from public.daily_usage where user_id = '${owner}'`,
      ),
    );
  const discard = (file: string) => db.sql(`delete from public.uploads where id = '${file}'`);

  it.each(["quiz", "card_set"] as const)("makes one %s from a file and counts it once", (what) => {
    const file = upload(ann);
    const before = used(ann);
    const begun = begin(what, ann, file);
    expect(begun.status).toBe("ok");
    expect(begin(what, ann, file).status).toBe("busy");
    db.server(
      what === "quiz"
        ? `select public.save_quiz('${begun.id}', 'sciences', 'Light', '[{}]')`
        : `select public.save_card_set('${begun.id}', 'sciences', 'Light', '[{"front": "f", "back": "b"}]')`,
    );
    discard(file);
    // The file is gone, and asking again gives what was made.
    expect(begin(what, ann, file)).toMatchObject({ status: "ready", id: begun.id });
    expect(used(ann)).toBe(before + 1);
    // Both end up under one topic.
    expect(db.sql(`select count(*) from public.topics where user_id = '${ann}'`)).toBe("1");
  });

  it.each(["quiz", "card_set"] as const)("refuses a %s from files that cannot be used", (what) => {
    expect(begin(what, ben, upload(ann)).status).toBe("none");
    expect(begin(what, ben, upload(ben, "61 minutes")).status).toBe("none");
    expect(begin(what, ben, "00000000-0000-4000-8000-000000000000").status).toBe("none");
    expect(begin(what, ben, upload(ben), 0).status).toBe("limit");
    expect(used(ben)).toBe(0);
  });

  it("does not show one learner what another made", () => {
    const file = upload(ann);
    const { id } = begin("quiz", ann, file);
    db.server(`select public.save_quiz('${id}', 'sciences', 'Light', '[{}]')`);
    expect(begin("quiz", ben, file)).toEqual({ status: "none" });
  });

  it("gives the question back after a failure of ours, and keeps the file for another try", () => {
    const file = upload(ben);
    const quiz = begin("quiz", ben, file);
    db.server(`select public.cancel_quiz('${quiz.id}')`);
    const cards = begin("card_set", ben, file);
    db.server(`select public.cancel_card_set('${cards.id}')`);
    expect(used(ben)).toBe(0);
    expect(begin("quiz", ben, file).status).toBe("ok");
  });

  it("keeps a refused file counted", () => {
    const file = upload(ben);
    const before = used(ben);
    begin("card_set", ben, file);
    // Someone else cannot drop it.
    db.server(`select public.drop_file_study('${ann}', '${file}')`);
    expect(begin("card_set", ben, file).status).toBe("busy");
    db.server(`select public.drop_file_study('${ben}', '${file}')`);
    expect(db.sql(`select count(*) from public.card_sets where upload_id = '${file}'`)).toBe("0");
    expect(used(ben)).toBe(before + 1);
  });

  it("lets one that never finished be taken over without counting again", () => {
    const file = upload(ben);
    const first = begin("quiz", ben, file);
    const before = used(ben);
    db.sql(
      `update public.quizzes set started_at = now() - interval '3 minutes' where id = '${first.id}'`,
    );
    expect(begin("quiz", ben, file)).toEqual(first);
    expect(used(ben)).toBe(before);
  });

  it("does not use a file that belongs to a question", () => {
    const file = upload(ben);
    const chat = db.as(ben, "select public.start_chat('sciences', 'What is this?', null, '{}')");
    const message = db.sql(`select id from public.messages where chat_id = '${chat}'`);
    expect(db.server(`select public.attach_upload('${ben}', '${file}', ${message})`)).toBe("t");
    expect(begin("quiz", ben, file).status).toBe("none");
  });

  it("is closed to learners", () => {
    for (const run of [
      `begin_file_quiz('${ben}', gen_random_uuid(), 99)`,
      `begin_file_card_set('${ben}', gen_random_uuid(), 99)`,
      `drop_file_study('${ben}', gen_random_uuid())`,
      `lock_upload('${ben}', gen_random_uuid())`,
    ]) {
      expect(() => db.as(ben, `select public.${run}`)).toThrow(/permission denied/);
    }
  });
});
