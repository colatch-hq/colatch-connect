export const initials = (s) => String(s || "?").replace(/^@/, "").split(/[\s._-]+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
