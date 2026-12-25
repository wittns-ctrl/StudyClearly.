import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("progress in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let ann: string;
  let ben: string;
  let topics = 0;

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

  const newTopic = (owner: string) =>
    db.sql(`insert into public.topics (user_id, category, name)
      values ('${owner}', 'sciences', 'Topic ${(topics += 1)}') returning id`);
  const newQuiz = (owner: string, topic: string) =>
    db.sql(`insert into public.quizzes (user_id, topic_id, questions, counted_on)
      values ('${owner}', ${topic}, '[]', public.utc_today()) returning id`);
  /** Takes a quiz through the real function, then moves it back in time. */
  function take(owner: string, quiz: string, score: number, daysAgo = 0) {
    const id = db.sql("select gen_random_uuid()");
    db.server(
      `select public.finish_quiz('${owner}', '${quiz}', '${id}', '[1,1,1,1,1]', ${score}, 5)`,
    );
    db.sql(
      `update public.quiz_attempts set finished_at = now() - interval '${daysAgo} days' where id = '${id}'`,
    );
  }
  function newCards(owner: string, topic: string, count: number) {
    const set =
      db.sql(`insert into public.card_sets (user_id, topic_id, last_message_id, ready, counted_on)
      values ('${owner}', ${topic}, 1, true, public.utc_today()) returning id`);
    return db
      .sql(
        `insert into public.flashcards (user_id, set_id, topic_id, front, back)
        select '${owner}', '${set}', ${topic}, 'f', 'b' from generate_series(1, ${count}) returning id`,
      )
      .split("\n");
  }
  const level = (owner: string, topic: string) =>
    db.as(owner, `select level from public.topic_progress('${owner}', ${topic})`);
  const badge = (topic: string) =>
    db.sql(`select count(*) from public.topic_badges where topic_id = ${topic}`);

  it("goes from New to Learning to Strong with good quizzes on two days", () => {
    const topic = newTopic(ann);
    expect(level(ann, topic)).toBe("");
    const quiz = newQuiz(ann, topic);
    expect(level(ann, topic)).toBe("new");
    take(ann, quiz, 5, 2);
    expect(level(ann, topic)).toBe("learning");
    expect(badge(topic)).toBe("0");
    take(ann, quiz, 4);
    expect(level(ann, topic)).toBe("strong");
    expect(badge(topic)).toBe("1");
    // A weak result lowers the level, but the badge stays.
    take(ann, quiz, 1);
    expect(level(ann, topic)).toBe("learning");
    expect(badge(topic)).toBe("1");
  });

  it("uses the latest go at each quiz, and offers the weakest or an untaken one", () => {
    const topic = newTopic(ann);
    const [good, weak] = [newQuiz(ann, topic), newQuiz(ann, topic)];
    take(ann, good, 1, 3);
    take(ann, good, 5, 1);
    take(ann, weak, 2, 1);
    const read = () =>
      db.as(
        ann,
        `select quiz_score, quiz_id, good_days from public.topic_progress('${ann}', ${topic})`,
      );
    expect(read()).toBe(`70|${weak}|1`);
    const fresh = newQuiz(ann, topic);
    expect(read()).toBe(`70|${fresh}|1`);
  });

  it("needs most cards to be known when no quiz was taken", () => {
    const topic = newTopic(ann);
    const cards = newCards(ann, topic, 5);
    const review = (card: string, reviews: number, days: number, rating = "good") =>
      db.server(
        `select public.review_card('${ann}', ${card}, ${reviews}, '${rating}', ${days}, 2.5)`,
      );
    expect(level(ann, topic)).toBe("new");
    cards.forEach((card) => review(card, 0, 2));
    db.sql(`update public.card_reviews set created_at = now() - interval '2 days'
      where card_id in (${cards.join()})`);
    const goodDays = () =>
      db.as(ann, `select good_days from public.topic_progress('${ann}', ${topic})`);
    cards.slice(0, 2).forEach((card) => review(card, 1, 5));
    expect(goodDays()).toBe("1");
    review(cards[2], 1, 5);
    expect(goodDays()).toBe("2");
    expect(level(ann, topic)).toBe("learning");
    review(cards[3], 1, 5);
    expect(level(ann, topic)).toBe("strong");
    expect(badge(topic)).toBe("1");
  });

  it("does not hold back a good quiz for new cards, only for forgotten ones", () => {
    const topic = newTopic(ann);
    const quiz = newQuiz(ann, topic);
    take(ann, quiz, 5, 1);
    take(ann, quiz, 5);
    const cards = newCards(ann, topic, 3);
    expect(level(ann, topic)).toBe("strong");
    const review = (reviews: number, rating: string, days: number) =>
      db.server(
        `select public.review_card('${ann}', ${cards[0]}, ${reviews}, '${rating}', ${days}, 2.5)`,
      );
    review(0, "hard", 1);
    expect(level(ann, topic)).toBe("strong");
    review(1, "again", 0);
    expect(level(ann, topic)).toBe("learning");
    review(2, "good", 2);
    expect(level(ann, topic)).toBe("strong");
  });

  it("gives points for questions and practice, once each, and keeps them", () => {
    const topic = newTopic(ben);
    const quiz = newQuiz(ben, topic);
    const attempt = db.sql("select gen_random_uuid()");
    const finish = () =>
      db.server(
        `select public.finish_quiz('${ben}', '${quiz}', '${attempt}', '[1,1,1,1,1]', 3, 5)`,
      );
    finish();
    finish();
    const [card] = newCards(ben, topic, 1);
    for (let time = 0; time < 2; time += 1) {
      db.server(`select public.review_card('${ben}', ${card}, 0, 'good', 2, 2.5)`);
    }
    db.sql(
      `insert into public.daily_usage (user_id, day, questions) values ('${ben}', public.utc_today(), 2)`,
    );
    db.as(ben, `delete from public.flashcards`);
    expect(db.as(ben, "select points from public.study_history()")).toBe("8");
  });

  it("keeps each learner's progress private and unchangeable", () => {
    expect(db.as(ben, `select count(*) from public.topic_progress('${ann}')`)).toBe("0");
    for (const table of ["study_days", "topic_badges"]) {
      expect(db.as(ben, `select count(*) from public.${table} where user_id = '${ann}'`)).toBe("0");
      expect(() => db.as(ann, `delete from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    expect(() => db.as(ann, `select public.record_practice('${ann}', 1, 99)`)).toThrow(
      /permission denied/,
    );
    expect(() => db.sql(`set role anon; select public.study_history()`)).toThrow(
      /permission denied/,
    );
  });

  it("lets learners set only an allowed goal, only for themselves", () => {
    const set = (goal: number) =>
      db.as(ben, `update public.profiles set daily_goal = ${goal} returning id`);
    expect(set(20)).toBe(ben);
    expect(() => set(7)).toThrow(/check constraint/);
    expect(db.sql(`select daily_goal from public.profiles where id = '${ann}'`)).toBe("10");
  });

  it("deletes it all with the account", () => {
    db.as(ann, "select public.delete_account()");
    for (const table of ["study_days", "topic_badges", "topics"]) {
      expect(db.sql(`select count(*) from public.${table} where user_id = '${ann}'`)).toBe("0");
    }
  });
});
