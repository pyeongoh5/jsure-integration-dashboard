import { BadRequestException } from "@nestjs/common";
import {
  parseApplicationProductOptions,
  parseCampaignProductOptions,
  selectProductOptions,
} from "./product-options";

const groups = [
  { name: "호수", values: ["19호", "21호", "23호"], multiple: false },
  { name: "사이즈", values: ["S", "M"], multiple: false },
];
const multiGroups = [
  { name: "사이즈", values: ["S", "M", "L"], multiple: true },
];

describe("selectProductOptions", () => {
  it("캠페인 그룹 순서대로 선택값을 확정한다", () => {
    expect(
      selectProductOptions(groups, [
        { name: "사이즈", value: "M" },
        { name: "호수", value: "21호" },
      ]),
    ).toEqual([
      { name: "호수", value: "21호" },
      { name: "사이즈", value: "M" },
    ]);
  });

  it("옵션이 없는 캠페인은 빈 배열", () => {
    expect(selectProductOptions([], [])).toEqual([]);
  });

  it("그룹을 빠뜨리면 거부한다", () => {
    expect(() =>
      selectProductOptions(groups, [{ name: "호수", value: "21호" }]),
    ).toThrow(BadRequestException);
  });

  it("허용되지 않은 값은 거부한다", () => {
    expect(() =>
      selectProductOptions(groups, [
        { name: "호수", value: "25호" },
        { name: "사이즈", value: "M" },
      ]),
    ).toThrow(BadRequestException);
  });

  it("설정에 없는 옵션명은 거부한다", () => {
    expect(() =>
      selectProductOptions([], [{ name: "호수", value: "21호" }]),
    ).toThrow(BadRequestException);
  });

  it("값이 비어 있는 임시저장 잔재 그룹은 선택 대상에서 제외한다", () => {
    expect(
      selectProductOptions([{ name: "호수", values: [], multiple: false }], []),
    ).toEqual([]);
  });

  it("복수 선택 그룹은 여러 값을 쉼표로 묶어 저장한다", () => {
    expect(
      selectProductOptions(multiGroups, [{ name: "사이즈", value: "S, L" }]),
    ).toEqual([{ name: "사이즈", value: "S, L" }]);
  });

  it("단일 선택 그룹에 값을 여러 개 보내면 거부한다", () => {
    expect(() =>
      selectProductOptions(
        [{ name: "사이즈", values: ["S", "M", "L"], multiple: false }],
        [{ name: "사이즈", value: "S, L" }],
      ),
    ).toThrow(BadRequestException);
  });

  it("복수 선택이어도 허용되지 않은 값이 섞이면 거부한다", () => {
    expect(() =>
      selectProductOptions(multiGroups, [{ name: "사이즈", value: "S, XL" }]),
    ).toThrow(BadRequestException);
  });

  it("복수 선택이어도 하나도 고르지 않으면 거부한다", () => {
    expect(() =>
      selectProductOptions(multiGroups, [{ name: "사이즈", value: " " }]),
    ).toThrow(BadRequestException);
  });
});

describe("parse", () => {
  it("깨진 Json 은 빈 배열로 떨어뜨린다", () => {
    expect(parseCampaignProductOptions("broken")).toEqual([]);
    expect(parseApplicationProductOptions([{ name: "호수" }])).toEqual([]);
  });

  it("null 은 빈 배열", () => {
    expect(parseCampaignProductOptions(null)).toEqual([]);
    expect(parseApplicationProductOptions(null)).toEqual([]);
  });
});
