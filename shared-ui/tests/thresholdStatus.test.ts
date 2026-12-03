import { describe, expect, it } from "vitest";
import { THRESHOLDS } from "../src/config/thresholds";
import { getStatus } from "../src/lib/thresholdStatus";

describe("getStatus", () => {
  it("returns ok inside the configured safe range", () => {
    const [low, high] = THRESHOLDS.co2.okRange;
    expect(getStatus("co2", (low + high) / 2, "ppm")).toBe("ok");
  });

  it("returns ok at the exact boundary of the safe range", () => {
    const [low, high] = THRESHOLDS.co2.okRange;
    expect(getStatus("co2", low, "ppm")).toBe("ok");
    expect(getStatus("co2", high, "ppm")).toBe("ok");
  });

  it("returns warn just outside the safe range but inside the warn range", () => {
    const [, okHigh] = THRESHOLDS.co2.okRange;
    const [, warnHigh] = THRESHOLDS.co2.warnRange;
    const midpoint = (okHigh + warnHigh) / 2;
    expect(getStatus("co2", midpoint, "ppm")).toBe("warn");
  });

  it("returns danger outside the warn range", () => {
    const [, warnHigh] = THRESHOLDS.co2.warnRange;
    expect(getStatus("co2", warnHigh + 1000, "ppm")).toBe("danger");
  });

  it("treats warnRange as inclusive of its own boundary", () => {
    const [, warnHigh] = THRESHOLDS.co2.warnRange;
    expect(getStatus("co2", warnHigh, "ppm")).toBe("warn");
  });

  it("turns red exactly where the ground box's alarm starts (safety_limits.h)", () => {
    expect(getStatus("co2", 4990, "ppm")).toBe("warn"); // the box sees CO2 in 10 ppm steps
    expect(getStatus("co2", 5000, "ppm")).toBe("danger");
    expect(getStatus("o2", 19.5, "%")).toBe("ok");
    expect(getStatus("o2", 19.4, "%")).toBe("danger");
    expect(getStatus("o2", 23.5, "%")).toBe("warn");
    expect(getStatus("o2", 23.6, "%")).toBe("danger");
  });

  it("calls normal Boulder air pressure ok", () => {
    expect(getStatus("pressure", 83.3, "kPa")).toBe("ok");
  });

  it("doesn't judge a value in a unit the limits aren't written in", () => {
    expect(getStatus("o2", 21, "kPa")).toBe("unknown");
  });
});
