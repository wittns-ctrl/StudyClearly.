/** Diagram types the AI is asked to use. Others are shown as text. */
const ALLOWED_TYPES =
  /^(flowchart|graph|timeline|mindmap|sequenceDiagram|stateDiagram(-v2)?|pie)\b/;
export const MAX_DIAGRAM_LENGTH = 4000;

/** Removes settings blocks, so a diagram cannot change how Mermaid is set up. */
export function cleanDiagram(code: string): string | null {
  const text = code
    .replace(/^\s*---[\s\S]*?\n---\s*\n/, "")
    .replace(/%%\{[\s\S]*?\}%%/g, "")
    .trim();
  if (!text || text.length > MAX_DIAGRAM_LENGTH || !ALLOWED_TYPES.test(text)) return null;
  return text;
}
