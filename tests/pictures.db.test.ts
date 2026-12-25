import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("AI pictures in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  let count = 0;

  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  const user = () =>
    db.sql(`insert into auth.users (email, email_confirmed_at)
      values ('learner${(count += 1)}@example.com', now()) returning id`);
  const answer = (owner: string, links = "{https://example.org}") => {
    const chat = db.sql(`insert into public.chats (user_id, category, title)
      values ('${owner}', 'sciences', 'Water') returning id`);
    const question = db.sql(`insert into public.messages (chat_id, role, content)
      values ('${chat}', 'user', 'Why?') returning id`);
    const id = db.sql(`insert into public.messages (chat_id, role, content, source_id, links)
      values ('${chat}', 'assistant', 'Because.', ${question}, '${links}') returning id`);
    return { chat, id };
  };
  type Begun = { status: string; id: string; path: string };
  const begin = (owner: string, message: string, { limit = 2, tries = 15, site = 1000 } = {}) =>
    JSON.parse(
      db.server(`select public.begin_picture('${owner}', ${message}, ${limit}, ${tries}, ${site})`),
    ) as Begun;
  const save = (id: string) => db.server(`select public.save_picture('${id}', 'A river')`);
  const cancel = (id: string, paid = false) =>
    db.server(`select public.cancel_picture('${id}', ${paid})`);
  const used = (owner: string) =>
    db.sql(`select pictures, picture_tries from public.daily_usage where user_id = '${owner}'`);
  const site = () => Number(db.sql("select coalesce(sum(made), 0) from public.picture_days"));
  const trash = (path: string) =>
    db.sql(`select count(*) from public.picture_trash where path = '${path}'`);

  it("counts each picture, one at a time, up to the limit", () => {
    const ann = user();
    const { id } = answer(ann);
    const first = begin(ann, id);
    expect(first.status).toBe("ok");
    expect(first.path).toBe(`${ann}/${first.id}.jpg`);
    expect(begin(ann, id).status).toBe("busy");
    expect(save(first.id)).toBe("t");
    save(begin(ann, id).id);
    expect(begin(ann, id).status).toBe("limit");
    expect(used(ann)).toBe("2|2");
  });

  it("gives a failed picture back, but not the try", () => {
    const ann = user();
    const { id } = answer(ann);
    const before = site();
    cancel(begin(ann, id).id);
    expect([used(ann), site()]).toEqual(["0|1", before]);
    // One that was paid for still counts for the site.
    cancel(begin(ann, id).id, true);
    expect([used(ann), site()]).toEqual(["0|2", before + 1]);
    expect(begin(ann, id, { tries: 2 }).status).toBe("tries");
    // A finished one cannot be given back.
    const made = begin(ann, id).id;
    save(made);
    cancel(made);
    expect(used(ann)).toBe("1|3");
  });

  it("keeps one that was refused after it was made counted", () => {
    const ann = user();
    const begun = begin(ann, answer(ann).id);
    db.server(`select public.drop_picture('${begun.id}')`);
    expect(used(ann)).toBe("1|1");
    expect(save(begun.id)).toBe("f");
  });

  it("gives back one that never finished", () => {
    const ann = user();
    const { id } = answer(ann);
    const lost = begin(ann, id, { limit: 1 });
    db.sql(`update public.pictures set started_at = now() - interval '4 minutes'
      where id = '${lost.id}'`);
    expect(begin(ann, id, { limit: 1 }).status).toBe("ok");
    expect(used(ann)).toBe("1|2");
  });

  it("stops everyone at the site's limit", () => {
    const ann = user();
    expect(begin(ann, answer(ann).id, { site: site() }).status).toBe("full");
    expect(used(ann)).toBe("0|0");
  });

  it("only takes the learner's own answers, and no refusals", () => {
    const [ann, ben] = [user(), user()];
    expect(begin(ben, answer(ann).id).status).toBe("none");
    expect(begin(ann, answer(ann, "{}").id).status).toBe("none");
    expect(begin(ann, "999999").status).toBe("none");
  });

  it("shows and deletes only the learner's own finished pictures", () => {
    const [ann, ben] = [user(), user()];
    const { id } = answer(ann);
    const { id: picture, path } = begin(ann, id);
    const seen = (who: string) => db.as(who, "select count(*) from public.pictures");
    expect(seen(ann)).toBe("0");
    save(picture);
    expect([seen(ann), seen(ben)]).toEqual(["1", "0"]);
    db.as(ben, `delete from public.pictures where id = '${picture}'`);
    expect(seen(ann)).toBe("1");
    expect(() => db.as(ann, "select path from public.pictures")).toThrow();
    expect(() => db.as(ann, "update public.pictures set about = 'x'")).toThrow();
    expect(() => db.as(ann, "select * from public.picture_trash")).toThrow();
    expect(() => db.as(ann, `select public.cancel_picture('${picture}', false)`)).toThrow();
    db.as(ann, `delete from public.pictures where id = '${picture}'`);
    expect(trash(path)).toBe("1");
    // Deleting gives nothing back.
    expect(used(ann)).toBe("1|1");
  });

  it("remembers the files when a chat or an account is deleted", () => {
    const ann = user();
    const { id, chat } = answer(ann);
    const first = begin(ann, id);
    save(first.id);
    db.as(ann, `delete from public.chats where id = '${chat}'`);
    expect(trash(first.path)).toBe("1");
    const second = begin(ann, answer(ann).id);
    save(second.id);
    db.sql(`delete from auth.users where id = '${ann}'`);
    expect(trash(second.path)).toBe("1");
  });
});
