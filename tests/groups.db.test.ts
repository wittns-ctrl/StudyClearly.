import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasPostgres, startDatabase } from "./local-database";

describe.skipIf(!hasPostgres())("study groups in the database", () => {
  let db: ReturnType<typeof startDatabase>;
  beforeAll(() => {
    db = startDatabase();
  }, 60_000);
  afterAll(() => db?.stop());

  type Json = Record<string, unknown>;
  type Person = { id: string; name: string; isWaiting: boolean; isOwner: boolean };
  type Group = Json & { people: Person[]; items: (Json & { id: string })[]; code: string };
  let count = 0;
  const newUser = (age = "16_17") => {
    const id = db.sql(
      `insert into auth.users (email, email_confirmed_at)
       values ('g${(count += 1)}@example.com', now()) returning id`,
    );
    db.server(`select public.set_age_group('${id}', '${age}')`);
    return id;
  };
  const json = (query: string) => {
    const text = db.server(`select ${query}`);
    return text ? JSON.parse(text) : null;
  };
  const newCode = () => `CODE${(count += 1)}`;
  const create = (owner: string, code = newCode()) =>
    json(`public.create_group('${owner}', 'Biology', 'Owner', '${code}', 10)`).id as string;
  const join = (user: string, code: string, name: string, limit = 10): Json =>
    json(`public.join_group('${user}', '${code}', '${name}', 3, ${limit})`);
  const load = (user: string, group: string): Group =>
    json(`public.load_group('${user}', '${group}')`);
  const personIn = (owner: string, group: string, name: string) =>
    load(owner, group).people.find((person) => person.name === name)!.id;
  const accept = (owner: string, member: string, accepts = true) =>
    db.server(`select public.answer_group_request('${owner}', '${member}', ${accepts}, 3)`);
  const newId = () => db.sql("select gen_random_uuid()");
  const QUIZ = `{"questions": [{"type": "short", "question": "What is x?"}]}`;
  const share = (user: string, group: string, options: Json = {}) => {
    const {
      id = newId(),
      kind = "note",
      title = "Leaves",
      content = `{"text": "Green"}`,
    } = options;
    const { limit = 20, most = 100 } = options;
    const status = db.server(`select public.share_group_item('${user}', '${group}', '${id}',
      '${kind}', 'sciences', '${title}', '${content}', ${limit}, ${most})`);
    return status === "ok" ? String(id) : status;
  };
  const report = (user: string, item: string) =>
    db.server(
      `select public.add_report('${user}', null, '${item}', 'Copy of it', 'unkind', 'Why')`,
    );
  const sees = (user: string, group: string) => load(user, group).items.map(({ id }) => id);

  /** A group with an owner and two members. */
  const newGroup = () => {
    const [owner, ann, ben] = [newUser(), newUser(), newUser()];
    const code = newCode();
    const group = create(owner, code);
    for (const [user, name] of [
      [ann, "Ann"],
      [ben, "Ben"],
    ]) {
      expect(join(user, code, name)).toEqual({ status: "ok", id: group });
      expect(accept(owner, personIn(owner, group, name))).toBe("ok");
    }
    return { owner, ann, ben, code, group };
  };

  it("lets nobody in without the owner", () => {
    const [owner, ann] = [newUser(), newUser()];
    const code = newCode();
    const group = create(owner, code);
    share(owner, group);
    expect(join(ann, "WRONG", "Ann")).toEqual({ status: "none" });
    expect(join(ann, code, "owner")).toEqual({ status: "name" });
    expect(join(ann, code, "Ann").status).toBe("ok");
    expect(load(ann, group)).toEqual({
      status: "waiting",
      id: group,
      name: "Biology",
      myName: "Ann",
    });
    expect(share(ann, group)).toBe("none");
    expect(accept(ann, personIn(owner, group, "Ann"))).toBe("none");
    expect(accept(owner, personIn(owner, group, "Ann"), false)).toBe("ok");
    expect(load(ann, group)).toBeNull();
    join(ann, code, "Ann");
    expect(accept(owner, personIn(owner, group, "Ann"))).toBe("ok");
    expect(sees(ann, group)).toHaveLength(1);
    expect(load(ann, group).code).toBeNull();
    expect(load(newUser(), group)).toBeNull();
  });

  it("ends codes after a week, and when there is a new one", () => {
    const owner = newUser();
    const [old, code] = [newCode(), newCode()];
    const group = create(owner, old);
    db.server(`select public.renew_group_code('${owner}', '${group}', '${code}')`);
    expect(join(newUser(), old, "A")).toEqual({ status: "none" });
    db.sql(`update public.study_groups set invite_until = now() where id = '${group}'`);
    expect(join(newUser(), code, "A")).toEqual({ status: "none" });
    expect(load(owner, group).code).toBeNull();
  });

  it("has room for a few", () => {
    const { owner, ann, code, group } = newGroup();
    expect(join(newUser(), code, "Cas")).toEqual({ status: "full" });
    db.server(`select public.leave_group('${ann}', '${group}')`);
    const [cas, dan] = [newUser(), newUser()];
    expect(join(cas, code, "Cas", 0)).toEqual({ status: "limit" });
    join(cas, code, "Cas");
    join(dan, code, "Dan");
    expect(accept(owner, personIn(owner, group, "Cas"))).toBe("ok");
    expect(accept(owner, personIn(owner, group, "Dan"))).toBe("full");
  });

  it("never mixes adults and learners under 18", () => {
    const [young, adult] = [newUser(), newUser("adult")];
    const [one, two] = [newCode(), newCode()];
    const group = create(young, one);
    create(adult, two);
    expect(join(adult, one, "A")).toEqual({ status: "age" });
    expect(join(young, two, "Y")).toEqual({ status: "age" });
    db.sql(`update public.age_groups set chosen_on = chosen_on - 366 where user_id = '${young}'`);
    db.server(`select public.set_age_group('${young}', 'adult')`);
    expect(load(young, group)).toBeNull();
  });

  it("takes a learner out when the parent says no", () => {
    const kid = newUser("13_15");
    const token = `parent-of-${kid}`;
    db.server(`select public.ask_parent('${kid}', 'mum${count}@example.com', '${token}')`);
    db.server(`select public.answer_parent_request('${token}', true)`);
    const group = create(kid);
    expect(load(kid, group)).not.toBeNull();
    db.server(`select public.answer_parent_request('${token}', false)`);
    expect(load(kid, group)).toBeNull();
  });

  it("shares, at most so many a day, and only its own people take things back", () => {
    const { owner, ann, ben, group } = newGroup();
    const id = newId();
    expect(share(ann, group, { id })).toBe(id);
    expect(share(ann, group, { id })).toBe(id);
    expect(share(ann, group, { limit: 1 })).toBe("limit");
    expect(share(owner, group, { most: 1 })).toBe("full");
    expect(load(ben, group).items).toMatchObject([{ id, by: "Ann", isMine: false }]);
    const remove = (user: string) =>
      db.server(`select public.remove_group_item('${user}', '${id}')`);
    expect(remove(ben)).toBe("f");
    expect(remove(newUser())).toBe("f");
    expect(remove(owner)).toBe("t");
    expect(share(ann, group, { limit: 1 })).toBe("limit");
  });

  it("keeps cheers to one for each person", () => {
    const { ann, ben, group } = newGroup();
    const id = share(ann, group);
    const cheer = (user: string, text: string) =>
      db.server(`select public.cheer_group_item('${user}', '${id}', ${text})`);
    cheer(ben, "'thanks'");
    expect(cheer(ben, "'great'")).toBe("t");
    expect(cheer(newUser(), "'great'")).toBe("f");
    expect(load(ann, group).items[0].cheers).toEqual([
      { cheer: "great", name: "Ben", isMine: false },
    ]);
    cheer(ben, "null");
    expect(load(ann, group).items[0].cheers).toEqual([]);
  });

  it("hides blocked people from each other, and tells only the one who blocked", () => {
    const { owner, ann, ben, group } = newGroup();
    const [byAnn, byBen] = [share(ann, group), share(ben, group)];
    const block = (user: string, member: string, blocks = true) =>
      db.server(`select public.block_group_member('${user}', '${member}', ${blocks})`);
    const benIn = personIn(ann, group, "Ben");
    expect(block(newUser(), benIn)).toBe("f");
    expect(block(ann, benIn)).toBe("t");
    expect(sees(ann, group)).toEqual([byAnn]);
    expect(sees(ben, group)).toEqual([byBen]);
    expect(sees(owner, group)).toHaveLength(2);
    expect(json(`public.load_group_item('${ben}', '${byAnn}')`)).toBeNull();
    const blocked = (user: string) =>
      load(user, group).people.filter((person) => "isBlocked" in person && person.isBlocked);
    expect(blocked(ann)).toHaveLength(1);
    expect(blocked(ben)).toHaveLength(0);
    // No new groups together, whoever starts them.
    const [one, two] = [newCode(), newCode()];
    create(ann, one);
    create(ben, two);
    expect(join(ben, one, "B")).toEqual({ status: "none" });
    expect(join(ann, two, "A")).toEqual({ status: "none" });
    block(ann, benIn, false);
    expect(sees(ann, group)).toHaveLength(2);
  });

  it("hides a reported item from the reporter, and from all after two reports", () => {
    const { owner, ann, ben, group } = newGroup();
    const item = share(ann, group);
    expect(report(ann, item)).toBe("none");
    expect(report(newUser(), item)).toBe("none");
    expect(report(ben, item)).toBe("ok");
    expect(report(ben, item)).toBe("ok");
    expect([sees(owner, group), sees(ben, group)]).toEqual([[item], []]);
    expect(report(owner, item)).toBe("ok");
    expect(sees(ann, group)).toEqual([]);
    const id = db.sql(`select id from public.reports where item_id = '${item}' limit 1`);
    db.server(`select public.settle_report('${id}', 'fine')`);
    expect(db.sql(`select count(*) from public.reports where closed_at is null`)).toBe("0");
    expect([sees(ann, group), sees(ben, group)]).toEqual([[item], []]);
  });

  it("lets the safety team remove an item or a person, and keeps the report", () => {
    const { owner, ann, ben, code, group } = newGroup();
    const [first, second] = [share(ann, group), share(ann, group)];
    report(ben, first);
    const reportOf = (item: string) =>
      db.sql(`select id from public.reports where item_id = '${item}'`);
    db.server(`select public.settle_report('${reportOf(first)}', 'item_removed')`);
    expect(sees(owner, group)).toEqual([second]);
    report(ben, second);
    db.server(`select public.settle_report('${reportOf(second)}', 'person_removed')`);
    expect(load(ann, group)).toBeNull();
    expect(sees(owner, group)).toEqual([]);
    expect(join(ann, code, "Ann")).toEqual({ status: "none" });
    expect(
      db.sql(`select group_name, reported_name, content, outcome from public.reports
        where reported_id = '${ann}' order by created_at`),
    ).toBe("Biology|Ann|Copy of it|item_removed\nBiology|Ann|Copy of it|person_removed");
  });

  it("reports a person, too", () => {
    const { ann, ben, group } = newGroup();
    const who = personIn(ann, group, "Ben");
    const send = (user: string) =>
      db.server(`select public.add_report('${user}', '${who}', null, '', 'unkind', '')`);
    expect(send(ben)).toBe("none");
    expect(send(newUser())).toBe("none");
    expect(send(ann)).toBe("ok");
    expect(
      db.server(`select reported_name, has_item, has_person from public.list_reports()
        where closed_at is null`),
    ).toBe("Ben|f|t");
  });

  it("goes on when the owner leaves, and ends with the last one", () => {
    const { owner, ann, ben, group } = newGroup();
    const item = share(owner, group);
    expect(sees(ann, group)).toEqual([item]);
    db.sql(`delete from auth.users where id = '${owner}'`);
    expect(load(ann, group)).toMatchObject({ isOwner: true, items: [] });
    expect(load(ben, group)).toMatchObject({ isOwner: false });
    const remove = (user: string, name: string) =>
      db.server(`select public.remove_group_member('${user}', '${personIn(ann, group, name)}')`);
    expect(remove(ben, "Ann")).toBe("f");
    expect(remove(ann, "Ann")).toBe("f");
    expect(remove(ann, "Ben")).toBe("t");
    db.server(`select public.leave_group('${ann}', '${group}')`);
    expect(db.sql(`select count(*) from public.study_groups where id = '${group}'`)).toBe("0");
  });

  it("closes a group for everyone, or after a year without use", () => {
    const { owner, ann, group } = newGroup();
    const close = (user: string) => db.server(`select public.close_group('${user}', '${group}')`);
    expect([close(ann), close(owner)]).toEqual(["f", "t"]);
    const old = create(owner);
    db.sql(
      `update public.study_groups set last_used_at = now() - interval '13 months' where id = '${old}'`,
    );
    db.sql("select public.clean_up_groups()");
    expect(load(owner, old)).toBeNull();
  });

  it("copies an item once into the learner's own things", () => {
    const { owner, ann, group } = newGroup();
    const copy = (item: string, limit = 500) =>
      json(`public.copy_group_item('${ann}', '${item}', ${limit})`);
    const [note, quiz, cards] = [
      share(owner, group),
      share(owner, group, { kind: "quiz", content: QUIZ }),
      share(owner, group, {
        kind: "cards",
        content: `{"cards": [{"front": "a", "back": "b"}, {"front": "c", "back": "d"}]}`,
      }),
    ];
    expect(copy(note, 0)).toEqual({ status: "limit" });
    const first = copy(note);
    expect(copy(note)).toEqual(first);
    expect(db.sql(`select title, content from public.notes where id = '${first.id}'`)).toBe(
      "Leaves|Green",
    );
    const own = copy(quiz);
    expect(copy(quiz)).toEqual(own);
    expect(
      db.sql(`select t.name, q.questions -> 0 ->> 'question' from public.quizzes q
        join public.topics t on t.id = q.topic_id where q.id = '${own.id}'`),
    ).toBe("Leaves|What is x?");
    const topic = copy(cards).id;
    copy(cards);
    expect(
      db.sql(`select front from public.flashcards where topic_id = ${topic} order by id`),
    ).toBe("a\nc");
    expect(json(`public.copy_group_item('${newUser()}', '${note}', 500)`)).toEqual({
      status: "none",
    });
    db.server(`select public.close_group('${owner}', '${group}')`);
    expect(db.sql(`select count(*) from public.notes where id = '${first.id}'`)).toBe("1");
  });

  it("is closed to learners and visitors", () => {
    const { ann, group } = newGroup();
    for (const table of ["study_groups", "group_members", "group_items", "group_cheers"]) {
      expect(() => db.as(ann, `select * from public.${table}`)).toThrow(/permission denied/);
      expect(() => db.sql(`set role anon; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    expect(() => db.as(ann, `select public.load_group('${ann}', '${group}')`)).toThrow(
      /permission denied/,
    );
    const open = db.sql(`select p.proname from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and (p.proname like '%group%' or p.proname like '%report%'
        or p.proname in ('my_membership', 'expel_member', 'safety_team_emails'))
        and (has_function_privilege('authenticated', p.oid, 'execute')
          or has_function_privilege('anon', p.oid, 'execute'))`);
    expect(open).toBe("");
  });
});
