const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
/** Arabic, Hebrew and others are written from the right. The first letter decides. */
export const isRtl = (value: string) => RTL.test(/\p{L}/u.exec(value)?.[0] ?? "");
