import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("ages and safety in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  let people = 0;
  const newUser = (email = `user${(people += 1)}@example.com`) =>
    db.sql(
      `insert into auth.users (email, email_confirmed_at) values ('${email}', now()) returning id`,
    );
  const setAge = (user: string, age: string) =>
    db.server(`select public.set_age_group('${user}', '${age}')`);
  const access = (user: string) =>
    JSON.parse(db.sql(`select raw_app_meta_data -> 'access' from auth.users where id = '${user}'`));
  const ask = (user: string, email: string, token: string) =>
    db.server(`select public.ask_parent('${user}', '${email}', '${token}')`);
  const answer = (token: string, agrees: boolean) =>
    db.server(`select public.answer_parent_request('${token}', ${agrees})`);
  const request = (token: string) => {
    const found = db.server(`select public.parent_request('${token}')`);
    return found ? JSON.parse(found) : null;
  };

  it("puts the age group in the log-in token, for a year", () => {
    const user = newUser();
    expect(setAge(user, "16_17")).toBe("t");
    expect(access(user)).toMatchObject({ age: "16_17", ok: true });
    expect(setAge(user, "adult")).toBe("f");
    expect(access(user).age).toBe("16_17");
    db.sql(`update public.age_groups set chosen_on = chosen_on - 366 where user_id = '${user}'`);
    expect(setAge(user, "adult")).toBe("t");
    expect(access(user)).toMatchObject({ age: "adult", ok: true });
  });

  it("keeps the rest of the token", () => {
    const user = newUser();
    db.sql(
      `update auth.users set raw_app_meta_data = '{"provider": "google"}' where id = '${user}'`,
    );
    setAge(user, "under_13");
    expect(access(user).ok).toBe(false);
    expect(
      db.sql(`select raw_app_meta_data ->> 'provider' from auth.users where id = '${user}'`),
    ).toBe("google");
  });

  it("waits for a parent's yes, which can be taken back", () => {
    const user = newUser("amina@example.com");
    expect(ask(user, "mum@example.com", "a1")).toBe("none");
    setAge(user, "13_15");
    expect(access(user).ok).toBe(false);
    expect(ask(user, "Amina+mum@example.com", "a1")).toBe("own");
    expect(ask(user, "mum@example.com", "a1")).toBe("ok");
    expect(request("a1")).toMatchObject({ status: "waiting", learner: "am…@example.com" });
    expect(answer("wrong", true)).toBe("f");
    expect(answer("a1", true)).toBe("t");
    expect(access(user).ok).toBe(true);
    expect(
      db.sql(`select count(email) from public.parent_requests where user_id = '${user}'`),
    ).toBe("0");
    expect(ask(user, "other@example.com", "a2")).toBe("none");
    expect(answer("a1", false)).toBe("t");
    expect(access(user).ok).toBe(false);
    expect(ask(user, "other@example.com", "a2")).toBe("ok");
    expect(request("a1")).toBeNull();
  });

  it("sends at most 3 emails a day, for a learner and for a parent", () => {
    const [one, two] = [newUser(), newUser()];
    setAge(one, "13_15");
    setAge(two, "13_15");
    for (const token of ["b1", "b2", "b3"]) expect(ask(one, "dad@gmail.com", token)).toBe("ok");
    expect(ask(one, "dad@gmail.com", "b4")).toBe("limit");
    expect(ask(two, "d.a.d@gmail.com", "b5")).toBe("limit");
    expect(ask(two, "aunt@gmail.com", "b5")).toBe("ok");
    expect(request("b3")).not.toBeNull();
  });

  it("ends a link and forgets the address after a week", () => {
    const user = newUser();
    setAge(user, "13_15");
    ask(user, "late@example.com", "c1");
    db.sql(
      `update public.parent_requests set sent_at = now() - interval '8 days' where user_id = '${user}'`,
    );
    expect(request("c1")).toBeNull();
    expect(answer("c1", true)).toBe("f");
    db.sql("select public.clean_up_safety()");
    expect(JSON.parse(db.server(`select public.account_access('${user}')`))).toMatchObject({
      parent: "waiting",
      sentTo: null,
    });
  });

  it("asks again after a mistake", () => {
    const user = newUser("oops@example.com");
    setAge(user, "under_13");
    expect(db.server("select public.reset_age_group('nobody@example.com')")).toBe("f");
    expect(db.server("select public.reset_age_group(' Oops@example.com ')")).toBe("t");
    expect(access(user)).toBeNull();
    expect(setAge(user, "16_17")).toBe("t");
  });

  it("deletes accounts under 13 after a week, and no others", () => {
    const [young, paying, older] = [newUser(), newUser(), newUser()];
    setAge(young, "under_13");
    setAge(paying, "under_13");
    setAge(older, "13_15");
    const isThere = (user: string) =>
      db.sql(`select count(*) from auth.users where id = '${user}'`) === "1";
    db.sql("select public.clean_up_safety()");
    expect(isThere(young)).toBe(true);
    db.sql(`update public.age_groups set chosen_on = chosen_on - 7`);
    db.sql(`insert into public.subscriptions
      (user_id, plan, paid_until, auto_renew, status, dodo_subscription_id)
      values ('${paying}', 'plus', now() + interval '1 day', false, 'active', 's1')`);
    db.sql("select public.clean_up_safety()");
    expect([young, paying, older].map(isThere)).toEqual([false, true, true]);
  });

  it("blocks in both directions", () => {
    const [one, two, three] = [newUser(), newUser(), newUser()];
    const blocked = (a: string, b: string) => db.server(`select public.is_blocked('${a}', '${b}')`);
    db.server(`select public.block_person('${one}', '${two}')`);
    db.server(`select public.block_person('${one}', '${two}')`);
    expect([blocked(one, two), blocked(two, one), blocked(one, three)]).toEqual(["t", "t", "f"]);
    db.server(`select public.unblock_person('${two}', '${one}')`);
    expect(blocked(one, two)).toBe("t");
    db.server(`select public.unblock_person('${one}', '${two}')`);
    expect(blocked(one, two)).toBe("f");
  });

  it("keeps a report when the account is deleted, until 90 days after it is closed", () => {
    const [reporter, reported] = [newUser(), newUser()];
    const report = (text: string, about = `'${reported}'`) =>
      db.server(`select public.add_report('${reporter}', ${about}, 'Eric', '${text}',
        'unkind', '')`);
    const first = report("Bad words");
    report("More");
    expect(db.server("select public.count_open_reports()")).toBe("2");
    expect(db.server("select content, earlier from public.list_reports()").split("\n")).toEqual([
      "Bad words|0",
      "More|1",
    ]);
    db.sql(`delete from auth.users where id = '${reported}'`);
    db.server(`select public.close_report('${first}', true)`);
    expect(db.server("select content from public.list_reports()").split("\n")).toEqual([
      "More",
      "Bad words",
    ]);
    db.sql("update public.reports set closed_at = closed_at - interval '91 days'");
    db.sql("select public.clean_up_safety()");
    expect(db.server("select content from public.list_reports()")).toBe("More");
    for (let sent = 2; sent < 20; sent += 1) report("x", "null");
    db.sql(`insert into public.reports (reporter_id, reported_name, content, reason)
      values ('${reporter}', 'E', 'x', 'spam')`);
    expect(report("one too many", "null")).toBe("");
  });

  it("is closed to learners and visitors", () => {
    const user = newUser();
    for (const table of ["age_groups", "parent_requests", "safety_team", "blocks", "reports"]) {
      expect(() => db.as(user, `select * from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    for (const call of [
      `set_age_group('${user}', 'adult')`,
      "answer_parent_request('a1', true)",
      "list_reports()",
      `is_on_safety_team('${user}')`,
      `sync_access('${user}')`,
      "clean_up_safety()",
    ]) {
      expect(() => db.as(user, `select public.${call}`)).toThrow(/permission denied/);
    }
  });
});
