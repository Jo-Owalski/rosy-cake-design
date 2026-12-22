import { describe, expect, it } from "vitest";
import { isSocialUrl, socialLinkList } from "@/lib/domain/social";
import { movedImages } from "@/lib/services/catalogue";
import { localizeProduct } from "@/lib/i18n/content";
import { slideIndex } from "@/components/product/gallery";
import { freshStore } from "./helpers";

describe("social links", () => {
  it("only https links on each network's own domain", () => {
    expect(isSocialUrl("tiktok", "https://www.tiktok.com/@rosycakedesign_yyc")).toBe(true);
    expect(isSocialUrl("facebook", "https://www.facebook.com/share/1Fei4oF3kb/")).toBe(true);
    expect(isSocialUrl("instagram", "http://www.instagram.com/x")).toBe(false);
    expect(isSocialUrl("instagram", "https://instagram.com.evil.test/x")).toBe(false);
    expect(isSocialUrl("youtube", "javascript:alert(1)")).toBe(false);
    expect(isSocialUrl("tiktok", "https://user:pw@tiktok.com/x")).toBe(false);
  });
  it("lists filled links in a fixed order, hiding empty ones", () => {
    const list = socialLinkList({ youtube: "", facebook: "https://facebook.com/a", instagram: "https://instagram.com/b", tiktok: "https://tiktok.com/@c" });
    expect(list.map((l) => l.network)).toEqual(["instagram", "tiktok", "facebook"]);
    expect(socialLinkList(undefined)).toEqual([]);
  });
  it("the demo settings carry the owner's three profiles", () => {
    expect(socialLinkList(freshStore().read((s) => s.settings.social)).map((l) => l.network)).toEqual(["instagram", "tiktok", "facebook"]);
  });
});

describe("product photos", () => {
  const imgs = ["a", "b", "c"].map((id) => ({ id, src: `/media/${id}`, alt: id, width: 1, height: 1 }));
  it("reorders and sets the main photo", () => {
    expect(movedImages(imgs, "c", "first").map((i) => i.id)).toEqual(["c", "a", "b"]);
    expect(movedImages(imgs, "b", "up").map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(movedImages(imgs, "c", "down").map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(() => movedImages(imgs, "z", "up")).toThrow(/not found/);
  });
  it("French alt text per photo, falling back to English", () => {
    const p = { ...freshStore().read((s) => s.products[0]), images: imgs, fr: { imageAlts: { b: "photo b" } } };
    expect(localizeProduct(p, "fr").images.map((i) => i.alt)).toEqual(["a", "photo b", "c"]);
    expect(localizeProduct(p, "en").images.map((i) => i.alt)).toEqual(["a", "b", "c"]);
  });
  it("swipe position → slide number", () => {
    expect(slideIndex(0, 375, 3)).toBe(0);
    expect(slideIndex(380, 375, 3)).toBe(1);
    expect(slideIndex(5000, 375, 3)).toBe(2);
    expect(slideIndex(10, 0, 3)).toBe(0);
  });
});
