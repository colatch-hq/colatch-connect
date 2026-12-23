// Ways to reach a creator from what is saved on their profile. Sheets often hold "98200 00000 / 022 1234 5678" or
// "a@b.com, c@d.com" in one cell, so only the first number and the first address are used.
import { profileUrl } from "./discovery";

/** First phone number in the text, digits only, with 91 added to a 10-digit Indian mobile. "" when there isn't one. */
export function phoneDigits(raw) {
  const m = String(raw ?? "").match(/\+?\d[\d\s().-]{7,}\d/);
  if (!m) return "";
  let d = m[0].replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 11 && d[0] === "0") d = d.slice(1);
  // Two numbers separated only by a space: keep the first.
  if (d.length === 20 && /^[6-9]/.test(d)) d = d.slice(0, 10);
  if (d.length === 10) d = "91" + d;
  return d.length >= 10 && d.length <= 15 ? d : "";
}

export function emailOf(raw) {
  return String(raw ?? "").match(/[^\s,;<>()"']+@[^\s,;<>()"']+\.[a-z]{2,}/i)?.[0] ?? "";
}

export function contactLinks(c) {
  const d = phoneDigits(c.phone), mail = emailOf(c.email), yt = String(c.handle).startsWith("yt:");
  // Indian landlines have no WhatsApp; a mobile starts with 6 to 9.
  const mobile = d && !/^91[0-5]/.test(d);
  return { wa: mobile ? `https://wa.me/${d}` : "", tel: d ? `tel:+${d}` : "", mail: mail ? `mailto:${encodeURIComponent(mail).replace(/%40/g, "@")}` : "", profile: profileUrl(c.handle), site: yt ? "YouTube" : "Instagram" };
}
