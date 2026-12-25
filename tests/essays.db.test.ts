import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("essays in the database", () => {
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

  const newId = () => db.sql("select gen_random_uuid()");
  type Save = {
    owner?: string;
    isNew?: boolean;
    known?: string[];
    version?: string;
    draft?: string;
    answers?: string[];
    copyOf?: string;
    limit?: number;
  };
  const save = (essay: string, options: Save = {}) => {
    const list = (values: string[] = []) => values.map((value) => `'${value}'`).join();
    return db.server(`select public.save_essay('${options.owner ?? ann}', '${essay}',
      ${options.isNew ?? true}, array[${list(options.known)}]::uuid[],
      '${options.version ?? newId()}', 'essay', 'Why do we need trees?',
      '${options.draft ?? "Trees give air."}', array[${list(options.answers)}]::text[],
      ${options.copyOf ? `'${options.copyOf}'` : "null"}, ${options.limit ?? 100})`);
  };
  const newEssay = (options: Save = {}) => {
    const essay = newId();
    expect(save(essay, options)).toBe("ok");
    return essay;
  };
  const redraft = (essay: string, draft: string) =>
    db.sql(`update public.essays set draft = '${draft}' where id = '${essay}'`);
  const beginPlan = (essay: string, owner = ann, limit = 1000) =>
    db.server(`select public.begin_essay_plan('${owner}', '${essay}', ${limit})`);
  const savePlan = (essay: string) =>
    db.server(`select public.save_essay_plan('${essay}', '["What do you think?"]')`);
  const beginFeedback = (essay: string, owner = ann, limit = 1000) =>
    JSON.parse(
      db.server(`select public.begin_essay_feedback('${owner}', '${essay}', ${limit})`),
    ) as { status: string; id: string };
  const saveFeedback = (id: string) =>
    db.server(`select public.save_essay_feedback('${id}', '{"points": []}')`);
  const read = (essay: string, columns: string) =>
    db.sql(`select ${columns} from public.essays where id = '${essay}'`);
  const used = () =>
    Number(
      db.sql(`select coalesce(sum(questions), 0) from public.daily_usage where user_id = '${ann}'`),
    );

  it("saves like notes: once, and only from the newest copy", () => {
    const [first, second] = [newId(), newId()];
    const essay = newEssay({ version: first });
    expect(save(essay, { version: first })).toBe("ok");
    expect(save(essay, { isNew: false, known: [first], version: second, draft: "New" })).toBe("ok");
    expect(save(essay, { isNew: false, known: [first], draft: "Old" })).toBe("changed");
    expect(read(essay, "draft")).toBe("New");
    expect(save(essay, { owner: ben, draft: "Ben" })).toBe("gone");
    db.as(ann, `delete from public.essays where id = '${essay}'`);
    expect(save(essay, { isNew: false, known: [second] })).toBe("gone");
    const count = Number(db.sql(`select count(*) from public.essays where user_id = '${ann}'`));
    expect(save(newId(), { limit: count })).toBe("limit");
  });

  it("copies the plan when words are kept as a new essay, but not from others", () => {
    const essay = newEssay();
    beginPlan(essay);
    savePlan(essay);
    const copy = newEssay({ copyOf: essay, answers: ["Air"] });
    expect(read(copy, "plan_questions->>0 || plan_answers[1]")).toBe("What do you think?Air");
    const bens = newEssay({ owner: ben, copyOf: essay });
    expect(read(bens, "plan_questions is null")).toBe("t");
  });

  it("counts the planning questions once", () => {
    const essay = newEssay();
    const before = used();
    expect(beginPlan(essay, ben)).toBe("none");
    expect(beginPlan(essay, ann, before)).toBe("limit");
    expect(beginPlan(essay)).toBe("ok");
    expect(beginPlan(essay)).toBe("busy");
    expect(used()).toBe(before + 1);
    // One that never finished is taken over.
    db.sql(
      `update public.essays set plan_started_at = now() - interval '3 minutes' where id = '${essay}'`,
    );
    expect(beginPlan(essay)).toBe("ok");
    savePlan(essay);
    expect(beginPlan(essay)).toBe("ready");
    expect(used()).toBe(before + 1);
    // Too late to cancel.
    db.server(`select public.cancel_essay_plan('${essay}', true)`);
    expect(used()).toBe(before + 1);
  });

  it("gives the question back for our failures, and not for refused texts", () => {
    const essay = newEssay();
    const before = used();
    beginPlan(essay);
    db.server(`select public.cancel_essay_plan('${essay}', true)`);
    db.server(`select public.cancel_essay_plan('${essay}', true)`);
    expect(used()).toBe(before);
    beginPlan(essay);
    db.server(`select public.cancel_essay_plan('${essay}', false)`);
    expect(used()).toBe(before + 1);

    const first = beginFeedback(essay);
    db.server(`select public.cancel_essay_feedback('${first.id}', true)`);
    db.server(`select public.cancel_essay_feedback('${first.id}', true)`);
    expect(used()).toBe(before + 1);
    const second = beginFeedback(essay);
    db.server(`select public.cancel_essay_feedback('${second.id}', false)`);
    expect(used()).toBe(before + 2);
  });

  it("counts feedback once for each draft, and keeps only the latest", () => {
    const essay = newEssay({ draft: "One" });
    const before = used();
    expect(beginFeedback(essay, ben).status).toBe("none");
    expect(beginFeedback(essay, ann, before).status).toBe("limit");
    const first = beginFeedback(essay);
    expect(first.status).toBe("ok");
    expect(beginFeedback(essay).status).toBe("busy");
    saveFeedback(first.id);
    expect(beginFeedback(essay)).toEqual({ status: "ready", id: first.id });
    expect(used()).toBe(before + 1);

    redraft(essay, "Two");
    const second = beginFeedback(essay);
    expect(second.status).toBe("ok");
    // The earlier one stays until the new one is there.
    const kept = `select string_agg(draft, ',' order by created_at) from public.essay_feedback where essay_id = '${essay}'`;
    expect(db.sql(kept)).toBe("One,Two");
    saveFeedback(second.id);
    saveFeedback(second.id);
    expect(db.sql(kept)).toBe("Two");
    expect(used()).toBe(before + 2);
  });

  it("takes over feedback that never finished, with the newest draft", () => {
    const essay = newEssay({ draft: "One" });
    const { id } = beginFeedback(essay);
    const before = used();
    redraft(essay, "Two");
    db.sql(
      `update public.essay_feedback set started_at = now() - interval '3 minutes' where id = '${id}'`,
    );
    expect(beginFeedback(essay)).toEqual({ status: "ok", id });
    expect(db.sql(`select draft from public.essay_feedback where id = '${id}'`)).toBe("Two");
    expect(used()).toBe(before);
  });

  it("saves an order only in the learner's own essay", () => {
    const essay = newEssay();
    const order = (owner: string) =>
      db.server(`select public.save_essay_order('${owner}', '${essay}', '[]')`);
    expect(order(ben)).toBe("f");
    expect(order(ann)).toBe("t");
  });

  it("is private, and only the server writes", () => {
    const essay = newEssay();
    saveFeedback(beginFeedback(essay).id);
    const count = (owner: string, table: string) =>
      db.as(owner, `select count(*) from public.${table} where user_id = '${ann}'`);
    expect(count(ben, "essays")).toBe("0");
    expect(count(ben, "essay_feedback")).toBe("0");
    expect(count(ann, "essay_feedback")).not.toBe("0");
    for (const change of [
      "update public.essays set draft = ''",
      "insert into public.essays (id) values (gen_random_uuid())",
      "delete from public.essay_feedback",
      `select public.count_question('${ann}', 5)`,
      `select public.begin_essay_feedback('${ann}', '${essay}', 5)`,
    ]) {
      expect(() => db.as(ann, change)).toThrow(/permission denied/);
    }
  });

  it("goes with the account", () => {
    db.sql(`delete from auth.users where id = '${ann}'`);
    expect(
      db.sql(`select (select count(*) from public.essays where user_id = '${ann}')
        + (select count(*) from public.essay_feedback where user_id = '${ann}')`),
    ).toBe("0");
  });
});
