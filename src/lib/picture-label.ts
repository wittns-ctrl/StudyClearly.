import "server-only";
import sharp from "sharp";
import { toPng } from "@/lib/files/raster";
import { PICTURE_NOTE } from "@/lib/picture-client";

const WIDTH = 1024;
const STRIP = 52;

/** The standard mark for pictures made by AI, which other programs can read. */
const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType></rdf:Description></rdf:RDF></x:xmpmeta>`;

/**
 * Makes the AI's picture small enough for slow connections, and writes under it that it was
 * made with AI, so that this stays with the file wherever it is sent.
 */
export async function labelPicture(picture: Buffer): Promise<Buffer> {
  const strip = toPng(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${STRIP}" width="${WIDTH}" height="${STRIP}"><rect width="100%" height="100%" fill="#f6f4ec"/><text x="20" y="35" font-family="Noto Sans" font-size="25" fill="#1d2b22">Sage · ${PICTURE_NOTE}</text></svg>`,
    WIDTH,
  );
  const { data, info } = await sharp(picture)
    .rotate()
    .resize({ width: WIDTH })
    .flatten({ background: "#ffffff" })
    .toBuffer({ resolveWithObject: true });
  return sharp(data)
    .extend({ bottom: STRIP, background: "#f6f4ec" })
    .composite([{ input: strip, left: 0, top: info.height }])
    .withXmp(XMP)
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
}
