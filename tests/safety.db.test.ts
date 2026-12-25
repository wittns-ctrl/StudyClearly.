import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("safety in the database", () => {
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
  it("asks nobody for an age, and deletes no account for it", () => {
    const user = newUser();
    db.sql("select public.clean_up_safety()");
    expect(db.sql(`select count(*) from auth.users where id = '${user}'`)).toBe("1");
    expect(
      db.sql(`select count(*) from pg_class where relname in ('age_groups', 'parent_requests')`),
    ).toBe("0");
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
      db.sql(`insert into public.reports (reporter_id, reported_id, reported_name, content, reason)
        values ('${reporter}', ${about}, 'Eric', '${text}', 'unkind') returning id`);
    const first = report("Bad words");
    report("More");
    expect(db.server("select public.count_open_reports()")).toBe("2");
    expect(db.server("select content, earlier from public.list_reports()").split("\n")).toEqual([
      "Bad words|0",
      "More|1",
    ]);
    db.sql(`delete from auth.users where id = '${reported}'`);
    db.server(`select public.settle_report('${first}', 'person_removed')`);
    expect(db.server("select content from public.list_reports()").split("\n")).toEqual([
      "More",
      "Bad words",
    ]);
    db.sql("update public.reports set closed_at = closed_at - interval '91 days'");
    db.sql("select public.clean_up_safety()");
    expect(db.server("select content from public.list_reports()")).toBe("More");
  });

  it("is closed to learners and visitors", () => {
    const user = newUser();
    for (const table of ["safety_team", "blocks", "reports"]) {
      expect(() => db.as(user, `select * from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    for (const call of ["list_reports()", `is_on_safety_team('${user}')`, "clean_up_safety()"]) {
      expect(() => db.as(user, `select public.${call}`)).toThrow(/permission denied/);
    }
  });
});
