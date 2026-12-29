import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buttonVariants } from "../button";
import { StepperField } from "../stepper-field";
import { Tabs, TabsList, TabsTrigger } from "../tabs";

describe("minimum 44x44px touch targets", () => {
  it.each(["default", "sm", "icon"] as const)(
    "Button size '%s' enforces min-h-11 and min-w-11",
    (size) => {
      const classes = buttonVariants({ size });
      expect(classes).toContain("min-h-11");
      expect(classes).toContain("min-w-11");
      expect(classes).not.toContain("min-h-10");
    },
  );

  it("TabsTrigger enforces min-h-11 and min-w-11", () => {
    const html = renderToStaticMarkup(
      <Tabs defaultValue="1">
        <TabsList>
          <TabsTrigger value="1">1階</TabsTrigger>
          <TabsTrigger value="2">2階</TabsTrigger>
          <TabsTrigger value="lot">敷地・車</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    expect(html).toContain("min-h-11");
    expect(html).toContain("min-w-11");
    expect(html).not.toContain("min-h-10");
  });

  it("StepperField enforces min-h-11 and min-w-11 on controls and preset chips", () => {
    const html = renderToStaticMarkup(
      <StepperField
        label="幅"
        value={910}
        min={455}
        max={3640}
        step={455}
        unit="mm"
        onChange={() => {}}
        presets={[{ label: "標準", value: 910 }]}
      />,
    );
    expect(html).toContain("min-h-11");
    expect(html).toContain("min-w-11");
    expect(html).not.toContain("min-h-10");
  });
});
