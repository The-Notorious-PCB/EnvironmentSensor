import { expect, it } from "vitest";
import { axisUnit, unitLabel } from "../src/lib/unitLabel";

const point = (unit: string) => ({ timestamp: "2026-01-01T00:00:00Z", value: 1, unit });

it("writes degC as °C and leaves other units alone", () => {
  expect(["degC", "ppm", "%", "%RH", "kPa"].map(unitLabel)).toEqual(["°C", "ppm", "%", "%RH", "kPa"]);
});

it("labels the axis with the unit the points are in", () => {
  expect(axisUnit({ a: [point("degC")], b: [point("degC")] }, "x")).toBe("°C");
  expect(axisUnit({ a: [point("kPa")] }, "%")).toBe("kPa");
  expect(axisUnit({ a: [point("%")], b: [point("kPa")] }, "%")).toBe("% / kPa");
});

it("uses the fallback with no points", () => {
  expect(axisUnit({}, "degC")).toBe("°C");
  expect(axisUnit({ a: [] }, "ppm")).toBe("ppm");
});
