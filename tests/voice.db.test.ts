import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("recordings in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  it("counts recordings apart from questions, up to the limit", () => {
    const ann = db.sql(`insert into auth.users (email, email_confirmed_at)
      values ('ann@example.com', now()) returning id`);
    const record = () => db.server(`select public.use_recording('${ann}', 2)`);
    const refund = () => db.server(`select public.refund_recording('${ann}')`);
    const used = () =>
      db.sql(`select recordings, questions from public.daily_usage where user_id = '${ann}'`);
    refund();
    expect([record(), record(), record()]).toEqual(["t", "t", "f"]);
    expect(used()).toBe("2|0");
    refund();
    expect(used()).toBe("1|0");
    expect(record()).toBe("t");
    expect(() => db.as(ann, `select public.refund_recording('${ann}')`)).toThrow();
    expect(() => db.as(ann, `select public.use_recording('${ann}', 99)`)).toThrow();
  });
});
