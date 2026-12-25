import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

const TODAY = "(now() at time zone 'utc')::date";

describe.skipIf(!hasPostgres())("exam plans in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let ann: string;
  let ben: string;
  let cat: string;

  beforeAll(() => {
    db = startDatabase();
    const user = (name: string) =>
      db.sql(
        `insert into auth.users (email, email_confirmed_at) values ('${name}@example.com', now()) returning id`,
      );
    ann = user("ann");
    ben = user("ben");
    cat = user("cat");
  }, 60_000);
  afterAll(() => db?.stop());

  function save(
    owner: string,
    { plan = null as string | null, ids = "", names = "", minutes = 30, days = 10 } = {},
  ) {
    const typed = names
      .split(",")
      .filter(Boolean)
      .map((name) => `'${name}'`)
      .join();
    return JSON.parse(
      db.server(`select public.save_exam_plan('${owner}', ${plan ? `'${plan}'` : "null"}, 'Exam',
        'sciences', ${TODAY} + ${days}, ${minutes}, '{1,2}', '{${ids}}', array[${typed}]::text[])`),
    ) as { status: string; id: string };
  }
  const topic = (owner: string, name: string) =>
    db.sql(`select id from public.topics where user_id = '${owner}' and name = '${name}'`);
  const names = (plan: string) =>
    db.sql(`select string_agg(t.name, ',' order by t.name) from public.exam_plan_topics p
      join public.topics t on t.id = p.topic_id where p.plan_id = '${plan}'`);
  const setDay = (owner: string, plan: string, tasks: object[], day = TODAY) =>
    db.server(
      `select public.set_plan_day('${owner}', '${plan}', ${day}, '${JSON.stringify(tasks)}')`,
    );
  const tasks = (plan: string) =>
    db.sql(`select coalesce(string_agg(t.name || ':' || k.done, ',' order by k.id), '')
      from public.plan_tasks k join public.topics t on t.id = k.topic_id where k.plan_id = '${plan}'`);
  const step = (id: string) => ({ topicId: Number(id), kind: "practise", minutes: 10 });

  it("makes a plan, using a topic again whatever its capitals", () => {
    const first = save(ann, { names: "Light,Sound" });
    expect(first.status).toBe("ok");
    const second = save(ann, { ids: topic(ann, "Sound"), names: "light,Heat" });
    expect(names(second.id)).toBe("Heat,Light,Sound");
    // Typed names wait for the safety check.
    expect(db.sql(`select bool_or(screened) from public.topics where user_id = '${ann}'`)).toBe(
      "f",
    );
    // The server has to use the function, as on the live database.
    expect(() => db.server("update public.topics set screened = true")).toThrow(
      /permission denied/,
    );
    const mark = (owner: string) =>
      db.server(`select public.mark_topics_screened('${owner}', '{${topic(ann, "Light")}}')`);
    const checked = () =>
      db.sql(
        `select string_agg(name, ',') from public.topics where user_id = '${ann}' and screened`,
      );
    mark(ben);
    expect(checked()).toBe("");
    mark(ann);
    expect(checked()).toBe("Light");
    expect(() => db.as(ann, `select public.mark_topics_screened('${ann}', '{1}')`)).toThrow(
      /permission denied/,
    );
  });

  it("refuses other people's plans and topics, and empty ones", () => {
    const light = topic(ann, "Light");
    expect(save(ben, { ids: light }).status).toBe("empty");
    expect(save(ben).status).toBe("empty");
    const mine = save(ann, { ids: light }).id;
    expect(save(ben, { plan: mine, names: "Mine" }).status).toBe("none");
    expect(topic(ben, "Mine")).toBe("");
    expect(db.server(`select public.delete_exam_plan('${ben}', '${mine}')`)).toBe("f");
    setDay(ben, mine, [step(light)]);
    expect(tasks(mine)).toBe("");
  });

  it("allows five exams ahead", () => {
    const made = Array.from({ length: 6 }, () => save(cat, { names: "Light" }).status);
    expect(made).toEqual(["ok", "ok", "ok", "ok", "ok", "limit"]);
  });

  it("chooses today's tasks once, and clears what was not done before", () => {
    const { id } = save(ben, { names: "Light,Sound,Heat" });
    const [light, sound, heat] = ["Light", "Sound", "Heat"].map((name) => topic(ben, name));
    setDay(ben, id, [step(light), step(sound)]);
    setDay(ben, id, [step(heat)]);
    expect(tasks(id)).toBe("Light:false,Sound:false");
    db.server(
      `select public.set_plan_task('${ben}', ${db.sql(`select min(id) from public.plan_tasks where plan_id = '${id}'`)}, true)`,
    );
    // The next day.
    db.sql(`update public.plan_tasks set day = day - 1 where plan_id = '${id}';
      update public.exam_plans set planned_on = planned_on - 1 where id = '${id}'`);
    expect(
      db.server(
        `select public.set_plan_task('${ben}', ${db.sql(`select max(id) from public.plan_tasks where plan_id = '${id}'`)}, true)`,
      ),
    ).toBe("f");
    setDay(ben, id, [step(heat)], `${TODAY} + 1`);
    expect(tasks(id)).toBe("Light:true,Sound:false");
    setDay(ben, id, [step(sound), step(topic(ann, "Heat"))]);
    expect(tasks(id)).toBe("Light:true,Sound:false");
    expect(
      db.sql(
        `select count(*) from public.plan_tasks where plan_id = '${id}' and day = public.utc_today()`,
      ),
    ).toBe("1");
  });

  it("ticks a task after the quiz, or after the last card that is due", () => {
    const { id } = save(ben, { names: "Quizzed,Carded" });
    const [quizzed, carded] = [topic(ben, "Quizzed"), topic(ben, "Carded")];
    setDay(ben, id, [step(quizzed), step(carded)]);
    const quiz = db.sql(`insert into public.quizzes (user_id, topic_id, questions, counted_on)
      values ('${ben}', ${quizzed}, '[]', public.utc_today()) returning id`);
    db.server(
      `select public.finish_quiz('${ben}', '${quiz}', gen_random_uuid(), '[1,1,1,1,1]', 2, 5)`,
    );
    expect(tasks(id)).toBe("Quizzed:true,Carded:false");

    const set =
      db.sql(`insert into public.card_sets (user_id, topic_id, last_message_id, ready, counted_on)
      values ('${ben}', ${carded}, 1, true, public.utc_today()) returning id`);
    const cards = db
      .sql(
        `insert into public.flashcards (user_id, set_id, topic_id, front, back)
      select '${ben}', '${set}', ${carded}, 'f', 'b' from generate_series(1, 2) returning id`,
      )
      .split("\n");
    const review = (card: string) =>
      db.server(`select public.review_card('${ben}', ${card}, 0, 'good', 2, 2.5)`);
    review(cards[0]);
    expect(tasks(id)).toBe("Quizzed:true,Carded:false");
    review(cards[1]);
    expect(tasks(id)).toBe("Quizzed:true,Carded:true");
    // Points are still counted: 5 answers and 2 cards.
    expect(db.sql(`select practice from public.study_days where user_id = '${ben}'`)).toBe("7");
  });

  it("changes a plan: keeps finished tasks, plans the day again and drops unused topics", () => {
    const { id } = save(ben, { names: "Keep,Drop,Practised" });
    const [keep, drop, practised] = ["Keep", "Drop", "Practised"].map((name) => topic(ben, name));
    db.sql(`insert into public.quizzes (user_id, topic_id, questions, counted_on)
      values ('${ben}', ${practised}, '[]', public.utc_today())`);
    setDay(ben, id, [step(keep), step(drop), step(practised)]);
    db.server(
      `select public.set_plan_task('${ben}', ${db.sql(`select id from public.plan_tasks where topic_id = ${keep}`)}, true)`,
    );
    expect(save(ben, { plan: id, ids: keep, names: "Added", minutes: 60 }).id).toBe(id);
    expect(names(id)).toBe("Added,Keep");
    expect(tasks(id)).toBe("Keep:true");
    expect(
      db.sql(
        `select planned_on is null and minutes = 60 from public.exam_plans where id = '${id}'`,
      ),
    ).toBe("t");
    expect(topic(ben, "Drop")).toBe("");
    expect(topic(ben, "Practised")).toBe(practised);

    expect(db.server(`select public.delete_exam_plan('${ben}', '${id}')`)).toBe("t");
    expect(topic(ben, "Keep")).toBe("");
    expect(topic(ben, "Practised")).toBe(practised);
  });

  it("keeps each learner's plans private and unchangeable", () => {
    for (const table of ["exam_plans", "exam_plan_topics", "plan_tasks"]) {
      expect(db.as(cat, `select count(*) from public.${table} where user_id <> '${cat}'`)).toBe(
        "0",
      );
      expect(() => db.as(cat, `delete from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    for (const run of [
      `public.delete_exam_plan('${cat}', gen_random_uuid())`,
      `public.set_plan_task('${cat}', 1, true)`,
      `public.tick_plan_tasks('${cat}', 1)`,
      `public.drop_unused_topics('${cat}', '{1}')`,
    ]) {
      expect(() => db.as(cat, `select ${run}`)).toThrow(/permission denied/);
    }
  });

  it("deletes it all with the account", () => {
    db.as(ben, "select public.delete_account()");
    for (const table of ["exam_plans", "exam_plan_topics", "plan_tasks", "topics"]) {
      expect(db.sql(`select count(*) from public.${table} where user_id = '${ben}'`)).toBe("0");
    }
  });
});
