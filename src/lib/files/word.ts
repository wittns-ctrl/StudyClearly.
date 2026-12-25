import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  ImageRun,
  ImportedXmlComponent,
  LevelFormat,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type IRunOptions,
  type ParagraphChild,
} from "docx";
import type { Block, Inline } from "./blocks";
import type { StudyFile } from "./documents";
import type { MathNode } from "./math";
import { toPng } from "./raster";
import { toWordMath } from "./word-math";

// Makes a Word file from the same blocks as the PDF. Fonts are ones every device can replace.

const GREEN = "1B4332";
const MUTED = "5B665F";
const TINT = "EDF4EA";
const GREY = "F3F4F2";
const LINE = "BFC7C1";
const CODE_FONT = "Consolas";
/** Word measures in twentieths of a point. A4 with margins of 2.1 cm. */
const MARGIN = 1190;
const WIDTH = 11906 - 2 * MARGIN;
const INDENT = 360;

const NAMESPACES =
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function math(node: MathNode, display: boolean): ParagraphChild {
  const xml = toWordMath(node, display).replace(/^<(m:\w+)/, `<$1 ${NAMESPACES}`);
  const component = ImportedXmlComponent.fromXmlString(xml);
  return component as unknown as ParagraphChild;
}

/** How everything inside a list item, quote or box is set. */
type Place = Pick<IParagraphOptions, "indent" | "shading" | "border" | "keepNext">;

function runs(parts: Inline[], look: IRunOptions = {}, rtl = false): ParagraphChild[] {
  return parts.map((part) => {
    switch (part.t) {
      case "text":
        return new TextRun({
          ...look,
          text: part.v,
          rightToLeft: rtl,
          ...(part.b && { bold: true }),
          ...(part.i && { italics: true }),
          ...(part.s && { strike: true }),
        });
      case "code":
        return new TextRun({
          ...look,
          text: part.v,
          font: CODE_FONT,
          shading: { type: ShadingType.CLEAR, fill: GREY },
        });
      case "math":
        return math(part.m, false);
      case "link":
        return new ExternalHyperlink({
          link: part.href,
          children: [new TextRun({ ...look, text: part.v, color: GREEN, underline: {} })],
        });
      case "break":
        return new TextRun({ break: 1 });
    }
  });
}

/** Counts the numbered lists: each starts again from its own number. */
type Numbering = { format: "decimal" | "upperLetter"; start: number; level: number }[];

export async function toWord(file: StudyFile): Promise<Buffer> {
  const lists: Numbering = [];
  const children = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: file.title })],
    }),
    new Paragraph({
      spacing: { after: 280 },
      children: [new TextRun({ text: file.about, color: MUTED, size: 19 })],
    }),
    ...write(file.blocks, {}, 0, lists),
  ];
  const document = new Document({
    title: file.title,
    creator: "Sage",
    lastModifiedBy: "Sage",
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22 }, paragraph: { spacing: { after: 140 } } },
        title: {
          run: { size: 40, bold: true, color: GREEN },
          paragraph: { spacing: { after: 60 } },
        },
        heading1: headingLook(36),
        heading2: headingLook(27),
        heading3: headingLook(23),
      },
    },
    numbering: {
      config: [
        {
          reference: "dots",
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: LevelFormat.BULLET,
            text: level % 2 === 0 ? "•" : "◦",
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: INDENT * (level + 1), hanging: INDENT } } },
          })),
        },
        ...lists.map(({ format, start, level }, index) => ({
          reference: `list-${index}`,
          levels: Array.from({ length: level + 1 }, (_, depth) => ({
            level: depth,
            format: format === "decimal" ? LevelFormat.DECIMAL : LevelFormat.UPPER_LETTER,
            text: `%${depth + 1}.`,
            start,
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: INDENT * (depth + 1), hanging: INDENT } } },
          })),
        })),
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1130, bottom: 1130, left: MARGIN, right: MARGIN },
          },
        },
        footers: { default: footer(file.own) },
        children,
      },
    ],
  });
  return Packer.toBuffer(document);
}

const headingLook = (size: number) => ({
  run: { size, bold: true, color: GREEN },
  paragraph: { spacing: { before: 280, after: 120 }, keepNext: true },
});

const footer = (isOwn = false) =>
  new Footer({
    children: [
      new Paragraph({
        tabStops: [{ type: TabStopType.RIGHT, position: WIDTH }],
        children: [
          new TextRun({
            size: 16,
            color: MUTED,
            children: [
              isOwn ? "\t" : "Made with Sage. AI can make mistakes, so check important facts.\t",
              PageNumber.CURRENT,
              " / ",
              PageNumber.TOTAL_PAGES,
            ],
          }),
        ],
      }),
    ],
  });

function write(
  blocks: Block[],
  place: Place,
  depth: number,
  lists: Numbering,
): (Paragraph | Table)[] {
  return blocks.flatMap((block): (Paragraph | Table)[] => {
    switch (block.t) {
      case "heading":
        return [
          new Paragraph({
            ...place,
            heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][
              block.level - 1
            ],
            bidirectional: block.rtl,
            children: runs(block.c, {}, block.rtl),
          }),
        ];
      case "text":
        return [
          new Paragraph({
            ...place,
            bidirectional: block.rtl,
            children: runs(block.c, {}, block.rtl),
          }),
        ];
      case "small":
        return [
          new Paragraph({
            ...place,
            children: [new TextRun({ text: block.v, color: MUTED, size: 18 })],
          }),
        ];
      case "question":
        return write(
          block.blocks,
          { ...place, shading: { type: ShadingType.CLEAR, fill: TINT }, keepNext: true },
          depth,
          lists,
        );
      case "quote":
        return write(
          block.blocks,
          {
            ...place,
            indent: { left: INDENT * (depth + 1) },
            border: { left: { style: BorderStyle.SINGLE, size: 12, color: LINE, space: 8 } },
          },
          depth,
          lists,
        );
      case "list":
      case "choices": {
        let reference = "dots";
        if (block.t === "choices" || block.start !== null) {
          reference = `list-${lists.length}`;
          lists.push(
            block.t === "choices"
              ? { format: "upperLetter", start: 1, level: depth }
              : { format: "decimal", start: block.start ?? 1, level: depth },
          );
        }
        const rtl = block.t === "list" && block.rtl;
        return block.items.flatMap((item) => listItem(item, reference, place, depth, rtl, lists));
      }
      case "lines":
        return Array.from(
          { length: block.count },
          () =>
            new Paragraph({
              spacing: { before: 280, after: 0 },
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } },
            }),
        );
      case "code": {
        const rows = block.v.replaceAll("\t", "    ").split("\n");
        return rows.map(
          (row, index) =>
            new Paragraph({
              ...place,
              shading: { type: ShadingType.CLEAR, fill: GREY },
              spacing: {
                before: 0,
                after: index === rows.length - 1 ? 160 : 0,
                line: 250,
                lineRule: LineRuleType.AUTO,
              },
              children: [new TextRun({ text: row, font: CODE_FONT, size: 18 })],
            }),
        );
      }
      case "math":
        return [new Paragraph({ ...place, children: [math(block.m, true)] })];
      case "table":
        return [table(block), new Paragraph({ spacing: { after: 60 } })];
      case "picture": {
        // Word measures pictures in pixels.
        const [width, height] = [block.width / 0.75, block.height / 0.75];
        return [
          new Paragraph({
            ...place,
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({
                type: "png",
                data: toPng(block.svg, width * 3),
                transformation: { width, height },
                altText: { name: "Picture", title: "Picture", description: block.about },
              }),
            ],
          }),
        ];
      }
      // drawDiagrams() has already put a picture or a note in its place.
      case "diagram":
        return [];
      case "rule":
        return [
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } },
          }),
        ];
      case "page":
        return [new Paragraph({ children: [new PageBreak()] })];
    }
  });
}

/** The first paragraph carries the dot or number, and the rest line up below it. */
function listItem(
  item: Block[],
  reference: string,
  place: Place,
  depth: number,
  rtl: boolean,
  lists: Numbering,
) {
  const [first, ...rest] = item;
  const starts = first?.t === "text";
  return [
    new Paragraph({
      ...place,
      // The list sets its own indent.
      indent: undefined,
      spacing: { after: 80 },
      numbering: { reference, level: Math.min(depth, 8) },
      bidirectional: rtl,
      children: starts ? runs(first.c, {}, rtl) : [],
    }),
    ...write(
      starts ? rest : item,
      { ...place, indent: { left: INDENT * (depth + 1) } },
      depth + 1,
      lists,
    ),
  ];
}

function table({ align, head, rows, rtl }: Extract<Block, { t: "table" }>): Table {
  const width = Math.floor(WIDTH / head.length);
  const row = (cells: Inline[][], isHead: boolean) =>
    new TableRow({
      tableHeader: isHead,
      cantSplit: true,
      children: cells.map(
        (cell, index) =>
          new TableCell({
            width: { size: width, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            ...(isHead && { shading: { type: ShadingType.CLEAR, fill: TINT } }),
            children: [
              new Paragraph({
                spacing: { after: 0 },
                bidirectional: rtl,
                alignment: {
                  left: AlignmentType.START,
                  center: AlignmentType.CENTER,
                  right: AlignmentType.END,
                }[align[index]],
                children: runs(cell, isHead ? { bold: true } : {}, rtl),
              }),
            ],
          }),
      ),
    });
  const line = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  return new Table({
    width: { size: width * head.length, type: WidthType.DXA },
    columnWidths: head.map(() => width),
    visuallyRightToLeft: rtl,
    borders: {
      top: line,
      bottom: line,
      left: line,
      right: line,
      insideHorizontal: line,
      insideVertical: line,
    },
    rows: [row(head, true), ...rows.map((cells) => row(cells, false))],
  });
}
