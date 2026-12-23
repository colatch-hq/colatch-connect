import { test } from "node:test";
import assert from "node:assert/strict";
import { phoneDigits, emailOf, contactLinks } from "@/lib/net/contact";

test("phone numbers from messy sheet cells become one dialable number", () => {
  assert.equal(phoneDigits("98200 00000"), "919820000000");
  assert.equal(phoneDigits("+91-98200-00000"), "919820000000");
  assert.equal(phoneDigits("09820000000"), "919820000000");
  assert.equal(phoneDigits("9820000000 / 9830000000"), "919820000000");
  assert.equal(phoneDigits("9820000000, 9830000000"), "919820000000");
  assert.equal(phoneDigits("9820000000 9830000000"), "919820000000");
  assert.equal(phoneDigits("+44 20 7946 0958"), "442079460958");
  for (const x of ["", null, "123", "ask manager"]) assert.equal(phoneDigits(x), "");
});

test("contact links: only what is known, and no WhatsApp on a landline", () => {
  assert.equal(emailOf("a@b.com, c@d.com"), "a@b.com");
  assert.equal(emailOf("none"), "");
  const l = contactLinks({ handle: "x", phone: "9820000000", email: "a+b@c.in" });
  assert.equal(l.wa, "https://wa.me/919820000000");
  assert.equal(l.tel, "tel:+919820000000");
  assert.equal(l.mail, "mailto:a%2Bb@c.in");
  const n = contactLinks({ handle: "yt:abc", phone: "022 4000 0000", email: null });
  assert.equal(n.wa, "");
  assert.equal(n.mail, "");
  assert.equal(n.site, "YouTube");
});
