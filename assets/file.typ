// Draws a file for a learner. Everything comes in as data (see blocks.ts), so nothing a learner
// or the AI wrote is ever read as Typst code.
#let doc = json(bytes(sys.inputs.doc))
#let green = rgb("#1b4332")
#let muted = rgb("#5b665f")
#let tint = rgb("#edf4ea")

#set document(title: doc.title, author: "Sage")
#set page(
  paper: "a4",
  margin: (x: 2.1cm, top: 2cm, bottom: 2.2cm),
  footer: context [
    #set text(8pt, fill: muted)
    #if not doc.at("own", default: false) [Made with Sage. AI can make mistakes, so check important facts.]
    #h(1fr) #counter(page).display("1 / 1", both: true)
  ],
)
#set text(
  font: (
    "Noto Sans", "Noto Sans Arabic", "Noto Sans Hebrew", "Noto Sans Devanagari", "Noto Sans Bengali",
    "Noto Sans Tamil", "Noto Sans Thai", "Noto Sans Ethiopic", "Noto Sans CJK", "Noto Sans Mono",
    "New Computer Modern Math", "Noto Emoji",
  ),
  size: 11pt,
)
#set par(leading: 0.75em, spacing: 1.1em)
#show math.equation: set text(font: ("New Computer Modern Math", "Noto Sans", "Noto Sans CJK"))
#show link: it => text(fill: green, underline(it))

#let variants = (
  "bold": x => math.bold(math.upright(x)),
  "bold-italic": x => math.bold(math.italic(x)),
  "double-struck": x => math.bb(x),
  "script": x => math.cal(x),
  "fraktur": x => math.frak(x),
  "normal": x => math.upright(x),
  "italic": x => math.italic(x),
  "sans-serif": x => math.sans(x),
  "monospace": x => math.mono(x),
)

// Where lines of working are lined up.
#let line-up = $&$.body

#let formula(n) = {
  let kind = n.k
  if kind == "sym" {
    if n.v == "" { return [] }
    // The bars of |x| stand close to it.
    if n.v == "∣" and "style" in n { return math.class("normal", "|") }
    let sign = if n.v.clusters().len() == 1 { symbol(n.v) } else { n.v }
    if "style" in n and n.style in variants { (variants.at(n.style))(sign) } else { [#sign] }
  } else if kind == "text" or kind == "words" {
    if "style" in n and n.style in variants { (variants.at(n.style))(n.v) }
    // A name such as "sin" keeps a little distance.
    else if kind == "text" and n.v.match(regex("^\\p{L}+$")) != none { math.op(n.v) }
    else { [#n.v] }
  } else if kind == "row" {
    n.c.map(formula).join()
  } else if kind == "frac" {
    if n.bar { math.frac(formula(n.a), formula(n.b)) } else {
      math.mat(delim: none, (formula(n.a),), (formula(n.b),))
    }
  } else if kind == "root" {
    if "n" in n { math.root(formula(n.n), formula(n.a)) } else { math.sqrt(formula(n.a)) }
  } else if kind == "attach" {
    let base = if n.limits { math.limits(formula(n.a)) } else { math.scripts(formula(n.a)) }
    math.attach(
      base,
      t: if "t" in n { formula(n.t) },
      b: if "b" in n { formula(n.b) },
    )
  } else if kind == "accent" {
    math.accent(formula(n.a), n.v)
  } else if kind == "over" {
    if n.v == "line" { math.overline(formula(n.a)) } else { math.overbrace(formula(n.a)) }
  } else if kind == "under" {
    if n.v == "line" { math.underline(formula(n.a)) } else { math.underbrace(formula(n.a)) }
  } else if kind == "fence" {
    let side(v) = if v == "" { [] } else { [#symbol(v)] }
    math.lr(side(n.open) + formula(n.a) + side(n.close))
  } else if kind == "table" {
    if n.tight {
      // Lines of working, kept in line at the "=".
      n.rows.map(cells => cells.map(formula).join(line-up)).join(linebreak())
    } else {
      let side = n.align.dedup()
      math.mat(
        delim: none,
        align: if side.len() == 1 { (left: left, right: right, center: center).at(side.first()) } else { center },
        ..n.rows.map(cells => cells.map(formula)),
      )
    }
  } else if kind == "arrow" {
    math.attach(
      math.limits(math.stretch(symbol(n.v), size: 100% + 1em)),
      t: if "t" in n { formula(n.t) },
      b: if "b" in n { formula(n.b) },
    )
  } else if kind == "cancel" {
    math.cancel(formula(n.a))
  } else if kind == "box" {
    box(stroke: 0.5pt, inset: 4pt, baseline: 4pt, math.equation(formula(n.a)))
  } else if kind == "style" {
    if n.large { math.display(formula(n.a)) } else { math.inline(formula(n.a)) }
  } else if kind == "space" {
    h(n.em * 1em)
  }
}

#let code-font = ("Noto Sans Mono", "Noto Sans CJK", "Noto Sans Arabic", "Noto Emoji")

#let inline(parts) = for part in parts {
  if part.t == "text" {
    let body = text(part.v)
    if part.at("b", default: false) { body = strong(body) }
    if part.at("i", default: false) { body = emph(body) }
    if part.at("s", default: false) { body = strike(body) }
    body
  } else if part.t == "code" {
    box(fill: luma(240), inset: (x: 3pt), outset: (y: 3pt), radius: 2pt, text(font: code-font, size: 0.88em, part.v))
  } else if part.t == "math" {
    math.equation(formula(part.m))
  } else if part.t == "link" {
    link(part.href, part.v)
  } else if part.t == "break" {
    linebreak()
  }
}

#let blocks(items) = {
  let aligned(from-right, body) = if from-right { block(width: 100%, align(right, text(dir: rtl, body))) } else { body }
  for item in items {
    let kind = item.t
    if kind == "heading" {
      let size = (18pt, 13.5pt, 11.5pt).at(item.level - 1)
      block(above: 1.5em, below: 0.8em, sticky: true, aligned(
        item.rtl,
        heading(level: item.level, text(size, fill: green, inline(item.c))),
      ))
    } else if kind == "text" {
      block(aligned(item.rtl, inline(item.c)))
    } else if kind == "small" {
      block(text(9pt, fill: muted, item.v))
    } else if kind == "question" {
      block(width: 100%, fill: tint, radius: 6pt, inset: 10pt, above: 1.6em, blocks(item.blocks))
    } else if kind == "quote" {
      block(stroke: (left: 2pt + luma(200)), inset: (left: 10pt, y: 2pt), blocks(item.blocks))
    } else if kind == "list" {
      let entries = item.items.map(blocks)
      block(aligned(item.rtl, if item.start == none {
        list(indent: 0.4em, spacing: 0.8em, ..entries)
      } else {
        enum(indent: 0.4em, spacing: 0.8em, start: item.start, ..entries)
      }))
    } else if kind == "choices" {
      block(enum(numbering: "A.", indent: 0.8em, spacing: 0.8em, ..item.items.map(blocks)))
    } else if kind == "lines" {
      for _ in range(item.count) { block(above: 2em, line(length: 100%, stroke: 0.5pt + luma(170))) }
    } else if kind == "code" {
      block(width: 100%, fill: luma(244), radius: 4pt, inset: 9pt, {
        set text(font: code-font, size: 9pt)
        set par(leading: 0.6em)
        // Each line on its own, so long code can go over to the next page.
        item.v.replace("\t", "    ").split("\n").map(row => {
          let start = row.len() - row.trim(" ", at: start).len()
          "\u{a0}" * start + row.slice(start)
        }).join(linebreak())
      })
    } else if kind == "math" {
      block(width: 100%, align(center, math.equation(block: true, formula(item.m))))
    } else if kind == "table" {
      let sides = (left: left, right: right, center: center)
      block(aligned(item.rtl, table(
        columns: item.align.map(_ => auto),
        align: item.align.map(side => sides.at(side)),
        stroke: 0.5pt + luma(190),
        inset: 6pt,
        fill: (_, y) => if y == 0 { tint },
        table.header(..item.head.map(cell => strong(inline(cell)))),
        ..item.rows.join().map(cell => inline(cell)),
      )))
    } else if kind == "picture" {
      block(width: 100%, breakable: false, align(center, image(
        bytes(item.svg), format: "svg", width: item.width * 1pt, alt: item.about,
      )))
    } else if kind == "rule" {
      line(length: 100%, stroke: 0.5pt + luma(200))
    } else if kind == "page" {
      pagebreak(weak: true)
    }
  }
}

#block(below: 0.5em, text(20pt, weight: "bold", fill: green, doc.title))
#block(below: 1.6em, text(9.5pt, fill: muted, doc.about))
#blocks(doc.blocks)
