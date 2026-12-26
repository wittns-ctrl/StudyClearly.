import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("classes in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  type Json = Record<string, unknown>;
  type Row = Json & { id: string; name: string; result: Json | null };
  type Class = Json & { code: string; learners: Row[]; quizzes: Row[] };
  let count = 0;
  const newUser = () =>
    db.sql(
      `insert into auth.users (email, email_confirmed_at)
       values ('c${(count += 1)}@example.com', now()) returning id`,
    );
  const json = (query: string) => {
    const text = db.server(`select ${query}`);
    return text ? JSON.parse(text) : null;
  };
  const ask = (user: string) =>
    db.server(`select public.ask_to_teach('${user}', 'Ms Uwase', 'Hill School')`);
  const answer = (user: string, approves = true) => {
    const id = db.sql(`select id from public.teachers where user_id = '${user}'`);
    db.server(`select public.settle_teacher('${id}', ${approves})`);
  };
  const newCode = () => `CLASS${(count += 1)}`;
  const create = (user: string, code = newCode(), limit = 10): Json =>
    json(`public.create_class('${user}', 'Biology S2', '${code}', ${limit})`);
  const join = (user: string, code: string, name: string, most = 60, limit = 10): Json =>
    json(`public.join_class('${user}', '${code}', '${name}', ${most}, ${limit})`);
  const load = (user: string, id: string): Class => json(`public.load_class('${user}', '${id}')`);
  const newId = () => db.sql("select gen_random_uuid()");
  const give = (user: string, id: string, limit = 20, most = 100) => {
    const quiz = newId();
    const status = db.server(`select public.give_class_quiz('${user}', '${id}', '${quiz}',
      'sciences', 'Leaves', '[{"question": "x?"}]', ${limit}, ${most})`);
    return status === "ok" ? quiz : status;
  };
  const copy = (user: string, quiz: string) =>
    db.server(`select public.copy_class_quiz('${user}', '${quiz}')`);
  const finish = (user: string, own: string, score: number) =>
    db.server(`select public.finish_quiz('${user}', '${own}', '${newId()}',
      '[{"answer": "a", "correct": true}]', ${score}, 5)`);
  const results = (user: string, quiz: string): Class =>
    json(`public.load_class_results('${user}', '${quiz}')`);

  /** An approved teacher, a class and two learners. */
  const newClass = () => {
    const [teacher, ann, ben] = [newUser(), newUser(), newUser()];
    ask(teacher);
    answer(teacher);
    const code = newCode();
    const id = create(teacher, code).id as string;
    join(ann, code, "Ann");
    join(ben, code, "Ben");
    return { teacher, ann, ben, code, id };
  };

  it("lets nobody teach before the team says yes", () => {
    const user = newUser();
    expect(create(user)).toEqual({ status: "none" });
    expect(ask(user)).toBe("t");
    expect(create(user)).toEqual({ status: "none" });
    expect(db.server("select public.count_waiting_teachers()")).toBe("1");
    answer(user);
    const { id } = create(user);
    expect(load(user, id as string).role).toBe("teacher");
    expect(create(user, newCode(), 1)).toEqual({ status: "limit" });
    // The name that was checked cannot be changed afterwards.
    expect(ask(user)).toBe("f");
  });

  it("closes the classes when the yes is taken back", () => {
    const { teacher, ann, code, id } = newClass();
    answer(teacher, false);
    expect(load(teacher, id)).toBeNull();
    expect(load(ann, id)).toBeNull();
    expect(json(`public.class_by_code('${code}')`)).toBeNull();
    expect(create(teacher)).toEqual({ status: "none" });
    expect(ask(teacher)).toBe("f");
  });

  it("says whose class it is before joining, and nothing about the learners", () => {
    const { ann, code, id } = newClass();
    expect(json(`public.class_by_code('${code}')`)).toEqual({
      name: "Biology S2",
      teacher: "Ms Uwase",
      school: "Hill School",
    });
    const seen = load(ann, id);
    expect(seen).toMatchObject({ role: "learner", myName: "Ann" });
    expect(JSON.stringify(seen)).not.toMatch(/Ben|code|learners/);
    expect(load(newUser(), id)).toBeNull();
  });

  it("checks who joins", () => {
    const { teacher, ann, code, id } = newClass();
    expect(join(teacher, code, "T")).toEqual({ status: "own", id });
    expect(join(newUser(), "WRONG", "Cas")).toEqual({ status: "none" });
    expect(join(newUser(), code, "ann")).toEqual({ status: "name" });
    expect(join(newUser(), code, "Cas", 2)).toEqual({ status: "full" });
    expect(join(newUser(), code, "Cas", 60, 0)).toEqual({ status: "limit" });
    const { learners } = load(teacher, id);
    const remove = (user: string) =>
      db.server(`select public.remove_class_member('${user}', '${learners[0].id}')`);
    expect(remove(ann)).toBe("f");
    expect(remove(teacher)).toBe("t");
    expect(load(ann, id)).toBeNull();
    expect(join(ann, code, "Ann")).toEqual({ status: "none" });
    db.server(`select public.renew_class_code('${teacher}', '${id}', '${newCode()}')`);
    expect(join(newUser(), code, "Cas")).toEqual({ status: "none" });
    db.sql(`update public.classes set join_until = now() where id = '${id}'`);
    expect(load(teacher, id).code).toBeNull();
  });

  it("gives a quiz free, and shows the teacher only the first try", () => {
    const { teacher, ann, ben, id } = newClass();
    const quiz = give(teacher, id);
    expect(give(ann, id)).toBe("none");
    expect(give(teacher, id, 1)).toBe("limit");
    expect(give(teacher, id, 20, 1)).toBe("full");
    const own = copy(ann, quiz);
    expect(copy(ann, quiz)).toBe(own);
    expect(copy(newUser(), quiz)).toBe("");
    finish(ann, own, 2);
    finish(ann, own, 5);
    expect(results(teacher, quiz).learners).toMatchObject([
      { name: "Ann", result: { score: 2, total: 5, answers: [{ answer: "a" }] } },
      { name: "Ben", result: null },
    ]);
    expect(results(ann, quiz)).toBeNull();
    expect(load(teacher, id).quizzes).toMatchObject([{ title: "Leaves", finished: 1 }]);
    expect(load(ann, id).quizzes[0].result).toEqual({ score: 2, total: 5 });
    const toDo = (user: string) =>
      db.server(`select is_mine, coalesce(learners::text, '-'), to_do
        from public.list_classes('${user}')`);
    expect([toDo(teacher), toDo(ann), toDo(ben)]).toEqual(["t|2|0", "f|-|0", "f|-|1"]);
    expect(
      db.sql(`select coalesce(sum(questions), 0) from public.daily_usage where user_id = '${ann}'`),
    ).toBe("0");
  });

  it("forgets a learner who leaves, and keeps the learner's own copy", () => {
    const { teacher, ann, id } = newClass();
    const quiz = give(teacher, id);
    const own = copy(ann, quiz);
    finish(ann, own, 3);
    db.server(`select public.leave_class('${ann}', '${id}')`);
    expect(results(teacher, quiz).learners.map(({ name }) => name)).toEqual(["Ben"]);
    expect(load(teacher, id).quizzes[0].finished).toBe(0);
    const close = (user: string) => db.server(`select public.close_class('${user}', '${id}')`);
    expect([close(ann), close(teacher)]).toEqual(["f", "t"]);
    expect(db.sql(`select count(*) from public.quizzes where id = '${own}'`)).toBe("1");
  });

  it("sends reports to the team, which can remove the quiz or stop the teacher", () => {
    const { teacher, ann, ben, id } = newClass();
    const [one, two] = [give(teacher, id), give(teacher, id)];
    const report = (user: string, quiz: string) =>
      db.server(`select public.report_class_quiz('${user}', '${quiz}', 'Copy', 'unkind', '')`);
    expect(report(teacher, one)).toBe("none");
    expect(report(ann, one)).toBe("ok");
    expect(report(ann, one)).toBe("none");
    expect(load(ann, id).quizzes.map((quiz) => quiz.id)).toEqual([two]);
    expect(load(ben, id).quizzes).toHaveLength(2);
    const open = () =>
      db.server(`select id, reported_name, group_name, has_item, has_person, about_teacher
        from public.list_reports() where closed_at is null`);
    const [reportId, ...rest] = open().split("|");
    expect(rest).toEqual(["Ms Uwase", "Biology S2", "t", "t", "t"]);
    db.server(`select public.settle_report('${reportId}', 'item_removed')`);
    expect(load(ben, id).quizzes.map((quiz) => quiz.id)).toEqual([two]);
    report(ben, two);
    db.server(`select public.settle_report('${open().split("|")[0]}', 'person_removed')`);
    expect(load(teacher, id)).toBeNull();
    expect(open()).toBe("");
  });

  it("goes with the teacher's account, or after a year without use", () => {
    const [one, two] = [newClass(), newClass()];
    db.sql(`delete from auth.users where id = '${one.teacher}'`);
    expect(load(one.ann, one.id)).toBeNull();
    db.sql(
      `update public.classes set last_used_at = now() - interval '13 months' where id = '${two.id}'`,
    );
    db.sql("select public.clean_up_groups()");
    expect(load(two.ann, two.id)).toBeNull();
  });

  it("is closed to learners and visitors", () => {
    const { ann, id } = newClass();
    for (const table of ["teachers", "classes", "class_members", "class_quizzes"]) {
      expect(() => db.as(ann, `select * from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    expect(() => db.as(ann, `select public.load_class('${ann}', '${id}')`)).toThrow(
      /permission denied/,
    );
    const open = db.sql(`select p.proname from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and (p.proname like '%class%' or p.proname like '%teach%'
        or p.proname in ('learns_in', 'list_reports', 'settle_report'))
        and (has_function_privilege('authenticated', p.oid, 'execute')
          or has_function_privilege('anon', p.oid, 'execute'))`);
    expect(open).toBe("");
  });
});
