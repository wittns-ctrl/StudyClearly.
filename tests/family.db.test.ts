import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("the parent view in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  type Link = { id: string; relation?: string; name?: string; isAccepted: boolean };
  type Family = { code: { code: string } | null; parents: Link[]; children: Link[] };
  let count = 0;
  const newUser = () =>
    db.sql(
      `insert into auth.users (email, email_confirmed_at)
       values ('f${(count += 1)}@example.com', now()) returning id`,
    );
  const makeCode = (user: string, limit = 4) => {
    const code = `FAMILY${(count += 1)}`;
    const status = db.server(`select public.make_family_code('${user}', '${code}', ${limit})`);
    return status === "ok" ? code : status;
  };
  const enter = (user: string, code: string, limit = 10) =>
    db.server(`select public.enter_family_code('${user}', '${code}', 'mother', 'Ann', ${limit})`);
  const family = (user: string): Family =>
    JSON.parse(db.server(`select public.load_family('${user}')`));
  const accept = (user: string, link: string) =>
    db.server(`select public.accept_parent('${user}', '${link}')`);
  const end = (user: string, link: string) =>
    db.server(`select public.end_family_link('${user}', '${link}')`);
  const child = (user: string, link: string) => {
    const text = db.server(`select public.load_child('${user}', '${link}')`);
    return text ? JSON.parse(text) : null;
  };
  /** A learner, and a parent who typed the code. */
  const newFamily = () => {
    const [learner, parent] = [newUser(), newUser()];
    expect(enter(parent, makeCode(learner))).toBe("ok");
    return { learner, parent, link: family(parent).children[0].id };
  };

  it("shows a parent nothing before the learner says yes", () => {
    const { learner, parent, link } = newFamily();
    expect(child(parent, link)).toBeNull();
    // Only the learner can say it.
    expect(accept(parent, link)).toBe("f");
    expect(accept(newUser(), link)).toBe("f");
    expect(child(parent, link)).toBeNull();
    expect(family(learner).parents).toEqual([{ id: link, relation: "mother", isAccepted: false }]);
    expect(accept(learner, link)).toBe("t");
    expect(child(parent, link)).toEqual({ name: "Ann", days: [], topics: [], badges: [] });
    expect(family(parent).children).toEqual([{ id: link, name: "Ann", isAccepted: true }]);
  });

  it("shows days, topics and badges, and nothing else", () => {
    const { learner, parent, link } = newFamily();
    accept(learner, link);
    const topic = db.sql(`insert into public.topics (user_id, category, name)
      values ('${learner}', 'sciences', 'Leaves') returning id`);
    db.sql(`insert into public.quizzes (user_id, topic_id, questions, counted_on)
      values ('${learner}', ${topic}, '[{"question": "secret?"}]', public.utc_today());
      insert into public.study_days (user_id, day, practice) values
        ('${learner}', public.utc_today(), 7), ('${learner}', public.utc_today() - 27, 3),
        ('${learner}', public.utc_today() - 28, 3), ('${learner}', public.utc_today() - 2, 0);
      insert into public.daily_usage (user_id, day, questions) values
        ('${learner}', public.utc_today(), 4), ('${learner}', public.utc_today() - 1, 4),
        ('${learner}', public.utc_today() - 3, 0);
      insert into public.topic_badges (topic_id, user_id, earned_on)
        values (${topic}, '${learner}', '2027-01-05')`);
    const day = (ago: number) => db.sql(`select public.utc_today() - ${ago}`);
    expect(child(parent, link)).toEqual({
      name: "Ann",
      days: [day(27), day(1), day(0)],
      topics: [{ id: Number(topic), name: "Leaves", category: "sciences", level: "new" }],
      badges: [{ topicId: Number(topic), name: "Leaves", earnedOn: "2027-01-05" }],
    });
    // Neither the learner nor anyone else can use the parent's link.
    expect(child(learner, link)).toBeNull();
    expect(child(newUser(), link)).toBeNull();
  });

  it("lets either of them end it, and nobody else", () => {
    for (const side of ["learner", "parent"] as const) {
      const made = newFamily();
      accept(made.learner, made.link);
      end(newUser(), made.link);
      expect(child(made.parent, made.link)).not.toBeNull();
      end(made[side], made.link);
      expect(child(made.parent, made.link)).toBeNull();
      expect(family(made.learner).parents).toEqual([]);
      expect(family(made.parent).children).toEqual([]);
    }
  });

  it("uses each code once, and only the newest one", () => {
    const learner = newUser();
    const old = makeCode(learner);
    const code = makeCode(learner);
    expect(family(learner).code?.code).toBe(code);
    expect(enter(newUser(), old)).toBe("none");
    expect(enter(learner, code)).toBe("own");
    const parent = newUser();
    expect(enter(parent, code)).toBe("ok");
    expect(family(learner).code).toBeNull();
    expect(enter(newUser(), code)).toBe("none");
    expect(enter(parent, makeCode(learner))).toBe("already");
    db.sql(`update public.family_links set code_until = now() where learner_id = '${learner}'
      and parent_id is null`);
    expect(family(learner).code).toBeNull();
  });

  it("limits parents and children", () => {
    const { learner, parent } = newFamily();
    expect(makeCode(learner, 1)).toBe("limit");
    expect(enter(parent, makeCode(newUser()), 1)).toBe("limit");
  });

  it("clears old codes and unanswered requests, and goes with either account", () => {
    const [waiting, accepted] = [newFamily(), newFamily()];
    accept(accepted.learner, accepted.link);
    const learner = newUser();
    makeCode(learner);
    db.sql(`update public.family_links set asked_at = now() - interval '31 days'
        where parent_id is not null;
      update public.family_links set code_until = now() - interval '1 minute'
        where learner_id = '${learner}'`);
    db.sql("select public.clean_up_groups()");
    const left = (user: string) =>
      db.sql(`select count(*) from public.family_links where '${user}' in (learner_id, parent_id)`);
    expect(left(waiting.learner)).toBe("0");
    expect(left(learner)).toBe("0");
    expect(left(accepted.parent)).toBe("1");
    db.sql(`delete from auth.users where id = '${accepted.parent}'`);
    expect(left(accepted.learner)).toBe("0");
  });

  it("is closed to browsers", () => {
    const { learner, parent, link } = newFamily();
    for (const query of [
      "select * from public.family_links",
      `select public.load_child('${parent}', '${link}')`,
      `select public.accept_parent('${learner}', '${link}')`,
      `select public.load_family('${learner}')`,
    ]) {
      expect(() => db.as(learner, query)).toThrow(/permission denied/);
    }
  });
});
