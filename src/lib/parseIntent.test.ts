import { describe, expect, it } from "vitest";
import { parsePaydayShift, parsePurchase } from "./parseIntent.ts";
import { findNumericCopy, stripOpenUIEnvelope } from "./openuiGuards.ts";

describe("parseIntent & openuiGuards — §12 exact expectations", () => {
  it("24. buy 280 dollars headphones", () => {
    expect(parsePurchase("buy 280 dollars headphones", "USD")).toEqual({
      label: "Headphones",
      amount: 280,
    });
  });

  it("25. Can I safely buy $280 headphones?", () => {
    expect(parsePurchase("Can I safely buy $280 headphones?", "USD")).toEqual({
      label: "Headphones",
      amount: 280,
    });
  });

  it("26. headphones for $280", () => {
    expect(parsePurchase("headphones for $280", "USD")).toEqual({
      label: "Headphones",
      amount: 280,
    });
  });

  it("27. out-of-range USD amounts return undefined", () => {
    expect(parsePurchase("$0", "USD")).toBeUndefined();
    expect(parsePurchase("$2,000,000", "USD")).toBeUndefined();
  });

  it("28. beli headphone 1,2 juta & beli headphone Rp 1,2 juta", () => {
    expect(parsePurchase("beli headphone 1,2 juta", "IDR")).toEqual({
      label: "Headphone",
      amount: 1_200_000,
    });
    expect(parsePurchase("beli headphone Rp 1,2 juta", "IDR")).toEqual({
      label: "Headphone",
      amount: 1_200_000,
    });
  });

  it("29. beli sepatu Rp 350.000", () => {
    expect(parsePurchase("beli sepatu Rp 350.000", "IDR")).toEqual({
      label: "Sepatu",
      amount: 350_000,
    });
  });

  it("30. beli 280rb headphone", () => {
    expect(parsePurchase("beli 280rb headphone", "IDR")).toEqual({
      label: "Headphone",
      amount: 280_000,
    });
  });

  it("31. payday shifts in ID & EN", () => {
    expect(parsePaydayShift("Gaji mundur 3 hari")).toBe(3);
    expect(parsePaydayShift("gajian telat 5 hari")).toBe(5);
    expect(parsePaydayShift("payday +4")).toBe(4);
    expect(parsePaydayShift("Payday is 3 days late.")).toBe(3);
    expect(parsePaydayShift("payday pushed back 6 days")).toBe(6);
  });

  it("32. payday shift clamped to 14", () => {
    expect(parsePaydayShift("payday delayed by 20 days")).toBe(14);
  });

  it("33. non-payday delay returns 0", () => {
    expect(parsePaydayShift("the bus is 3 days late")).toBe(0);
  });

  it("34. combined intent parses both purchase and shift", () => {
    const intent = "Payday is 3 days late, can I still buy $280 headphones?";
    expect(parsePurchase(intent, "USD")).toEqual({
      label: "Headphones",
      amount: 280,
    });
    expect(parsePaydayShift(intent)).toBe(3);
  });

  it("35-36. findNumericCopy guard (double/single quotes, entity IDs, NextQuestionChips)", () => {
    expect(findNumericCopy('VerdictBanner("You have $280 spare")')).toEqual([
      "You have $280 spare",
    ]);
    expect(findNumericCopy("VerdictBanner('You have $280 spare')")).toEqual([
      "You have $280 spare",
    ]);
    expect(findNumericCopy('BillActionList("movable", ["b1"])')).toEqual([]);
    expect(findNumericCopy('BillActionList("movable", ["b1", "b10", "s12"])')).toEqual([]);
    expect(
      findNumericCopy('NextQuestionChips(["What if payday is 3 days late?"])')
    ).toEqual(["What if payday is 3 days late?"]);
    expect(
      findNumericCopy(
        'NextQuestionChips(["Which bills can I move?", "What subscriptions can I cut?"])'
      )
    ).toEqual([]);
    expect(
      stripOpenUIEnvelope(
        ']]>openui:content?thesys=true\n```openui-lang\nroot = Stack([])\n```\n]]>openui:end'
      )
    ).toBe("root = Stack([])");
  });
});
