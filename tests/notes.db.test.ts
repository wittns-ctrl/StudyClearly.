import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("notes in the database", () => {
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
    category?: string;
    folder?: string | null;
    title?: string;
    content?: string;
    limit?: number;
  };
  const save = (note: string, options: Save = {}) => {
    const known = (options.known ?? []).map((version) => `'${version}'`).join();
    return db.server(`select public.save_note('${options.owner ?? ann}', '${note}',
      ${options.isNew ?? true}, array[${known}]::uuid[], '${options.version ?? newId()}',
      '${options.category ?? "sciences"}', ${options.folder ?? "null"},
      '${options.title ?? "Title"}', '${options.content ?? "Text"}', ${options.limit ?? 500})`);
  };
  const addFolder = (name: string, owner = ann, category = "sciences", limit = 100) =>
    JSON.parse(
      db.server(`select public.add_note_folder('${owner}', '${category}', '${name}', ${limit})`),
    ) as { status: string; id?: number };
  const read = (note: string, columns: string) =>
    db.sql(`select ${columns} from public.notes where id = '${note}'`);
  const search = (query: string, owner = ann) =>
    db.as(owner, `select title from public.list_notes('${query}', null, null, 50)`);
  const used = (owner = ann) =>
    db.sql(`select coalesce(sum(questions), 0) from public.daily_usage where user_id = '${owner}'`);
  function newAnswer(owner = ann, links = "{https://www.khanacademy.org/}") {
    const chat = db.sql(`insert into public.chats (user_id, category, title)
      values ('${owner}', 'mathematics', 'Chat') returning id`);
    const message = db.sql(`insert into public.messages (chat_id, role, content, source_id, links)
      select '${chat}', 'assistant', 'The answer', id, '${links}' from (select null::bigint as id) q returning id`);
    return { chat, message };
  }
  const copy = (message: string, owner = ann, limit = 500) =>
    JSON.parse(
      db.server(`select public.save_answer_note('${owner}', ${message}, 'The question', ${limit})`),
    ) as { status: string; id?: string };

  it("adds a note once, and changes it only from the newest copy", () => {
    const note = newId();
    const [first, second, third] = [newId(), newId(), newId()];
    expect(save(note, { version: first })).toBe("ok");
    expect(save(note, { version: first })).toBe("ok");
    expect(save(note, { isNew: false, known: [first], version: second, content: "Phone" })).toBe(
      "ok",
    );
    // Another screen still has the first version.
    expect(save(note, { isNew: false, known: [first], version: third, content: "Old" })).toBe(
      "changed",
    );
    expect(read(note, "content")).toBe("Phone");
  });

  it("goes on after a reply that got lost", () => {
    const note = newId();
    const [first, second] = [newId(), newId()];
    save(note, { version: first });
    // The browser never heard about the first save.
    expect(save(note, { known: [first], version: second, content: "More" })).toBe("ok");
    expect(read(note, "content")).toBe("More");
  });

  it("does not bring back a deleted note, or touch another learner's", () => {
    const note = newId();
    const version = newId();
    save(note, { version });
    expect(save(note, { owner: ben, content: "Ben" })).toBe("gone");
    expect(save(note, { owner: ben, isNew: false, known: [version] })).toBe("gone");
    db.as(ben, `delete from public.notes where id = '${note}'`);
    expect(read(note, "content")).toBe("Text");
    db.as(ann, `delete from public.notes where id = '${note}'`);
    expect(save(note, { isNew: false, known: [version] })).toBe("gone");
  });

  it("keeps to the limits", () => {
    const count = Number(db.sql(`select count(*) from public.notes where user_id = '${ann}'`));
    expect(save(newId(), { limit: count })).toBe("limit");
    expect(copy(newAnswer().message, ann, count).status).toBe("limit");
    addFolder("One", ben);
    expect(addFolder("Two", ben, "sciences", 1).status).toBe("limit");
  });

  it("has one folder of each name in a subject", () => {
    const first = addFolder("Chapter 3");
    expect(first.status).toBe("ok");
    expect(addFolder("chapter 3")).toEqual({ status: "exists", id: first.id });
    expect(addFolder("Chapter 3", ann, "mathematics").status).toBe("ok");
  });

  it("keeps notes in folders of their own subject and owner", () => {
    const folder = String(addFolder("Plants").id);
    const bens = String(addFolder("Bens", ben).id);
    const note = newId();
    const version = newId();
    save(note, { folder, version });
    expect(read(note, "folder_id")).toBe(folder);
    const next = newId();
    save(note, { isNew: false, known: [version], version: next, folder, category: "mathematics" });
    expect(read(note, "category || coalesce(folder_id::text, ' none')")).toBe("mathematics none");
    save(note, { isNew: false, known: [next], folder: bens });
    expect(read(note, "coalesce(folder_id::text, 'none')")).toBe("none");
  });

  it("keeps the notes of a deleted folder", () => {
    const folder = String(addFolder("Short lived").id);
    const note = newId();
    save(note, { folder });
    db.as(ben, `delete from public.note_folders where id = ${folder}`);
    expect(read(note, "folder_id")).toBe(folder);
    db.as(ann, `delete from public.note_folders where id = ${folder}`);
    expect(read(note, "content || coalesce(folder_id::text, ' none')")).toBe("Text none");
  });

  it("finds notes by all the words, in any place", () => {
    const folder = String(addFolder("Biology revision").id);
    save(newId(), { title: "Cells", content: "The membrane is 100% thin", folder });
    save(newId(), { title: "Cell phones", content: "Radio waves" });
    expect(search("cell").split("\n").sort()).toEqual(["Cell phones", "Cells"]);
    expect(search("MEMBRANE cell")).toBe("Cells");
    expect(search("revision thin")).toBe("Cells");
    expect(search("100%")).toBe("Cells");
    expect(search("% phones")).toBe("");
    expect(search("membrane", ben)).toBe("");
  });

  it("lists and counts a subject, with folders apart", () => {
    const folder = String(addFolder("Verbs", ben, "languages").id);
    save(newId(), { owner: ben, category: "languages", folder, title: "Inside" });
    save(newId(), { owner: ben, category: "languages", title: "Outside" });
    const list = (inFolder: string) =>
      db.as(ben, `select title from public.list_notes('', 'languages', ${inFolder}, 50)`);
    expect(list("null")).toBe("Outside");
    expect(list(folder)).toBe("Inside");
    expect(db.as(ben, "select count(*) || ' ' || sum(notes) from public.note_counts()")).toBe(
      "2 2",
    );
  });

  it("copies an answer once, and keeps the copy without its chat", () => {
    const { chat, message } = newAnswer();
    const saved = copy(message);
    expect(saved.status).toBe("ok");
    expect(copy(message)).toEqual(saved);
    expect(copy(message, ben).status).toBe("none");
    expect(copy(newAnswer(ann, "{}").message).status).toBe("none");
    db.sql(`delete from public.chats where id = '${chat}'`);
    expect(read(saved.id!, "title || ' ' || content || ' ' || category")).toBe(
      "The question The answer mathematics",
    );
  });

  it.each([
    ["quiz", "begin_note_quiz", "quizzes"],
    ["cards", "begin_note_card_set", "card_sets"],
  ])("counts a %s once for each text of a note", (kind, begin, table) => {
    const note = newId();
    const version = newId();
    save(note, { version, content: `About ${kind}` });
    const start = (owner = ann, limit = 1000) =>
      JSON.parse(db.server(`select public.${begin}('${owner}', '${note}', ${limit})`)) as {
        status: string;
        id: string;
      };
    const finish = (id: string) =>
      db.server(
        kind === "quiz"
          ? `select public.save_quiz('${id}', 'sciences', 'Cells', '[{}]')`
          : `select public.save_card_set('${id}', 'sciences', 'Cells', '[{"front": "a", "back": "b"}]')`,
      );
    const before = Number(used());
    expect(start(ben).status).toBe("none");
    expect(start(ann, before).status).toBe("limit");
    const first = start();
    expect(first.status).toBe("ok");
    expect(start().status).toBe("busy");
    finish(first.id);
    expect(start()).toMatchObject({ status: "ready", id: first.id });
    expect(Number(used())).toBe(before + 1);

    // Moving it or giving it another title is not a new text.
    const moved = newId();
    save(note, {
      isNew: false,
      known: [version],
      version: moved,
      title: "New",
      content: `About ${kind}`,
    });
    expect(start().status).toBe("ready");
    save(note, { isNew: false, known: [moved], content: "Changed" });
    const second = start();
    expect(second.status).toBe("ok");
    expect(Number(used())).toBe(before + 2);

    db.server(`select public.drop_note_study('${ann}', '${note}')`);
    expect(db.sql(`select count(*) from public.${table} where note_id = '${note}'`)).toBe("1");
    expect(Number(used())).toBe(before + 2);

    // What was made stays when the note goes.
    db.as(ann, `delete from public.notes where id = '${note}'`);
    expect(db.sql(`select count(*) from public.${table} where id = '${first.id}'`)).toBe("1");
  });

  it("lets nobody read, add or change notes another way", () => {
    const note = newId();
    save(note);
    expect(db.as(ben, `select count(*) from public.notes where id = '${note}'`)).toBe("0");
    expect(() => db.as(ann, `update public.notes set content = 'x'`)).toThrow(/permission denied/);
    expect(() => db.as(ann, `insert into public.notes (id) values ('${newId()}')`)).toThrow(
      /permission denied/,
    );
    expect(() => db.as(ann, `select public.add_note_folder('${ann}', 'sciences', 'x', 9)`)).toThrow(
      /permission denied/,
    );
  });

  it("goes with the account", () => {
    addFolder("Last", ben);
    db.sql(`delete from auth.users where id = '${ben}'`);
    expect(
      db.sql(`select (select count(*) from public.notes where user_id = '${ben}')
        + (select count(*) from public.note_folders where user_id = '${ben}')`),
    ).toBe("0");
  });
});
