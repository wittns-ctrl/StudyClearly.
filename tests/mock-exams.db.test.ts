import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("mock exams in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let ann: string;
  let ben: string;
  let topics = 0;
  const LIMIT = 15;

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
  const newTopic = (owner = ann) =>
    db.sql(`insert into public.topics (user_id, category, name)
      values ('${owner}', 'sciences', 'Topic ${(topics += 1)}') returning id`);
  const begin = (mock: string, topicIds: string[], cost = 2, owner = ann, limit = LIMIT) =>
    db.server(`select public.begin_mock_exam('${owner}', '${mock}', 'sciences', 10,
      array[${topicIds.join()}]::bigint[], ${cost}, ${limit})`);
  const used = (owner = ann) =>
    db.sql(`select coalesce(sum(questions), 0) from public.daily_usage where user_id = '${owner}'`);
  const write = (mock: string) =>
    db.server(`select public.save_mock_exam('${mock}', '[{"type": "short"}]')`);
  const setClock = (mock: string, timed: boolean, owner = ann) =>
    db.server(`select public.set_mock_clock('${owner}', '${mock}', ${timed})`);
  const handIn = (mock: string, answers = '["a"]', owner = ann) =>
    db.server(`select public.begin_mock_marking('${owner}', '${mock}', '${answers}')`);
  const finish = (mock: string, results: [topic: string, score: number, total: number][]) => {
    const sum = (at: 1 | 2) => results.reduce((total, result) => total + result[at], 0);
    const topicResults = results.map(([topicId, score, total]) => ({
      topicId: Number(topicId),
      score,
      total,
      answered: total,
    }));
    return db.server(`select public.finish_mock_exam('${mock}', '["a", "b"]',
      '[{"correct": false, "byAi": true}, {"correct": false, "byAi": false}]',
      ${sum(1)}, ${sum(2)}, '${JSON.stringify(topicResults)}')`);
  };
  /** A whole exam, moved back in time. */
  function sit(results: [topic: string, score: number, total: number][], daysAgo = 0) {
    const mock = newId();
    begin(
      mock,
      results.map(([topic]) => topic),
      1,
      ann,
      1000,
    );
    write(mock);
    setClock(mock, true);
    handIn(mock);
    finish(mock, results);
    db.sql(
      `update public.mock_exams set finished_at = now() - interval '${daysAgo} days' where id = '${mock}'`,
    );
    return mock;
  }
  const progress = (topic: string) =>
    db.as(
      ann,
      `select level, quiz_score, good_days from public.topic_progress('${ann}', ${topic})`,
    );

  it("counts an exam once, and gives everything back if it cannot be written", () => {
    const topic = newTopic();
    const mock = newId();
    expect(begin(mock, [topic])).toBe("ok");
    expect(begin(mock, [topic])).toBe("busy");
    expect(used()).toBe("2");
    db.server(`select public.cancel_mock_exam('${mock}')`);
    expect(used()).toBe("0");
    db.server(`select public.cancel_mock_exam('${mock}')`);
    expect(used()).toBe("0");

    expect(begin(mock, [topic], 4)).toBe("ok");
    write(mock);
    expect(begin(mock, [topic], 4)).toBe("ready");
    db.server(`select public.cancel_mock_exam('${mock}')`);
    expect(used()).toBe("4");
  });

  it("needs enough questions left for the whole exam, and only takes the learner's topics", () => {
    const topic = newTopic(ben);
    db.sql(`insert into public.daily_usage (user_id, day, questions)
      values ('${ben}', public.utc_today(), 14)`);
    expect(begin(newId(), [topic], 2, ben)).toBe("limit");
    expect(used(ben)).toBe("14");
    expect(begin(newId(), [topic], 1, ben)).toBe("ok");
    expect(begin(newId(), [topic], 1, ann, 1000)).toBe("none");
    expect(begin(newId(), [], 1, ann, 1000)).toBe("none");
  });

  it("starts the clock once, and lets it only be turned off", () => {
    const mock = newId();
    begin(mock, [newTopic()], 1, ann, 1000);
    expect(setClock(mock, true)).toBe("f");
    write(mock);
    const save = (owner = ann) =>
      db.server(`select public.save_mock_answers('${owner}', '${mock}', '["x"]')`);
    expect(save()).toBe("f");
    expect(setClock(mock, true, ben)).toBe("f");
    expect(setClock(mock, true)).toBe("t");
    db.sql(`update public.mock_exams set begun_at = begun_at - interval '5 minutes'
      where id = '${mock}'`);
    const state = () =>
      db.sql(`select timed, round(extract(epoch from now() - begun_at) / 60)
        from public.mock_exams where id = '${mock}'`);
    setClock(mock, true);
    expect(state()).toBe("t|5");
    setClock(mock, false);
    setClock(mock, true);
    expect(state()).toBe("f|5");

    expect(save(ben)).toBe("f");
    expect(save()).toBe("t");
    expect(handIn(mock, '["a"]', ben)).toBe("none");
    expect(handIn(mock)).toBe("ok");
    expect(handIn(mock)).toBe("busy");
    // A late save must not change what was handed in.
    expect(save()).toBe("f");
    db.server(`select public.cancel_mock_marking('${mock}')`);
    expect(save()).toBe("t");
  });

  it("keeps the first result, with points and the learner's own marks beside it", () => {
    const topic = newTopic();
    const points = () =>
      Number(
        db.sql(`select coalesce(sum(practice), 0) from public.study_days where user_id = '${ann}'`),
      );
    const before = points();
    const mock = sit([[topic, 2, 5]]);
    expect(points() - before).toBe(5);
    finish(mock, [[topic, 5, 5]]);
    expect(points() - before).toBe(5);
    expect(handIn(mock)).toBe("done");
    expect(setClock(mock, true)).toBe("f");

    const own = (question: number, on: boolean, owner = ann) =>
      db.server(`select public.set_mock_own_mark('${owner}', '${mock}', ${question}, ${on})`);
    expect(own(0, true, ben)).toBe("f");
    expect(own(1, true)).toBe("f");
    expect(own(7, true)).toBe("f");
    expect(own(0, true)).toBe("t");
    expect(own(0, true)).toBe("t");
    const read = () =>
      db.sql(`select score, own_marks from public.mock_exams where id = '${mock}'`);
    expect(read()).toBe("2|{0}");
    expect(own(0, false)).toBe("t");
    expect(read()).toBe("2|{}");
  });

  it("feeds each topic's level", () => {
    const [strong, weak, short] = [newTopic(), newTopic(), newTopic()];
    const results: [string, number, number][] = [
      [strong, 4, 4],
      [weak, 1, 4],
      [short, 2, 2],
    ];
    sit(results, 1);
    expect(progress(strong)).toBe("learning|100|1");
    sit(results);
    expect(progress(strong)).toBe("strong|100|2");
    expect(progress(weak)).toBe("learning|25|0");
    // Two questions are too few for a good day.
    expect(progress(short)).toBe("learning|100|0");
  });

  it("weighs an exam with the quizzes, until a later quiz replaces it", () => {
    const topic = newTopic();
    const quiz = db.sql(`insert into public.quizzes (user_id, topic_id, questions, counted_on)
      values ('${ann}', ${topic}, '[]', public.utc_today()) returning id`);
    const take = (score: number, daysAgo: number) =>
      db.sql(`insert into public.quiz_attempts (id, quiz_id, user_id, answers, score, total, finished_at)
        values (gen_random_uuid(), '${quiz}', '${ann}', '[]', ${score}, 5, now() - interval '${daysAgo} days')`);
    take(5, 3);
    sit([[topic, 0, 5]], 2);
    expect(progress(topic)).toBe("learning|50|1");
    take(5, 1);
    expect(progress(topic)).toBe("strong|100|2");
  });

  it("ticks today's plan, and keeps a topic that only an exam uses", () => {
    const plan = JSON.parse(
      db.server(`select public.save_exam_plan('${ann}', null, 'Test', 'sciences',
        current_date + 9, 30, '{0,1,2,3,4,5,6}', '{}', '{Volcanoes}')`),
    ).id;
    const topic = db.sql(`select topic_id from public.exam_plan_topics where plan_id = '${plan}'`);
    db.server(`select count(*) from public.set_plan_day('${ann}', '${plan}', (now() at time zone 'utc')::date,
      '[{"topicId": ${topic}, "kind": "learn", "minutes": 20}]')`);
    sit([[topic, 1, 5]]);
    expect(db.sql(`select done from public.plan_tasks where plan_id = '${plan}'`)).toBe("t");
    db.server(`select public.delete_exam_plan('${ann}', '${plan}')`);
    expect(db.sql(`select count(*) from public.topics where id = ${topic}`)).toBe("1");
  });

  it("shows learners only their own exams, and goes with the account", () => {
    const count = (table: string, owner: string) =>
      db.as(owner, `select count(*) from public.${table}`);
    expect(Number(count("mock_exams", ann))).toBeGreaterThan(5);
    expect(count("mock_exams", ben)).toBe("1");
    expect(count("mock_exam_topics", ben)).toBe("1");
    expect(() => db.as(ann, "update public.mock_exams set score = 10")).toThrow();
    expect(() => db.as(ann, `select public.cancel_mock_marking('${newId()}')`)).toThrow();
    db.sql(`delete from auth.users where id = '${ann}'`);
    expect(db.sql("select count(*) from public.mock_exams")).toBe("1");
    expect(db.sql("select count(*) from public.mock_exam_topics")).toBe("1");
  });
});
