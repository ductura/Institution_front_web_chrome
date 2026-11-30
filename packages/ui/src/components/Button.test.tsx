import type { MouseEvent } from "react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./Button";

// QA FAIL on aa4b3c5: a busy submit button must not submit its form nor call
// onClick, and must stay focusable (aria-disabled, never disabled).
describe("Button busy", () => {
  const click = (element: ReturnType<typeof Button>) => {
    const event = {
      preventDefault: vi.fn(),
    } as unknown as MouseEvent<HTMLButtonElement>;
    (
      element.props as { onClick?: (e: MouseEvent<HTMLButtonElement>) => void }
    ).onClick?.(event);
    return event.preventDefault as ReturnType<typeof vi.fn>;
  };

  it("cancels the click of a busy submit button and never calls onClick", () => {
    const onClick = vi.fn();
    const element = Button({
      busy: true,
      type: "submit",
      onClick,
      children: "Predaj",
    });
    expect(click(element)).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
    expect(element.props).toMatchObject({
      type: "submit",
      "aria-busy": true,
      "aria-disabled": true,
    });
    expect((element.props as { disabled?: boolean }).disabled).toBeUndefined();
  });

  it("passes the click through when not busy", () => {
    const onClick = vi.fn();
    const element = Button({ type: "submit", onClick, children: "Predaj" });
    expect(click(element)).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledOnce();
    expect(element.props).toMatchObject({
      "aria-busy": undefined,
      "aria-disabled": undefined,
    });
  });
  it("marks success with data-done, not while busy, and never disables the button", () => {
    const done = Button({ done: true, children: "Spremljeno" });
    expect(done.props).toMatchObject({
      "data-done": "",
      "aria-busy": undefined,
    });
    expect((done.props as { disabled?: boolean }).disabled).toBeUndefined();
    const both = Button({ done: true, busy: true, children: "Spremam" });
    expect(
      (both.props as Record<string, unknown>)["data-done"],
    ).toBeUndefined();
    expect(Button({ children: "Spremi" }).props).not.toHaveProperty(
      "data-done",
      "",
    );
  });

  it("keeps the label in the DOM while busy so the width stays the same", () => {
    const busy = Button({ busy: true, children: "Spremi" });
    expect((busy.props as { children?: unknown }).children).toBe("Spremi");
  });

  it("stacks the state labels in one cell and shows only the active one", () => {
    type Node_ = {
      props: {
        className?: string;
        children?: Node_[] | Node_ | string;
        "data-hidden"?: string;
        "aria-hidden"?: boolean;
        "data-label"?: string;
      };
    };
    const labels = (props: Parameters<typeof Button>[0]) => {
      const root = (Button(props).props as { children: Node_ }).children;
      return [root.props.children as Node_[]].flat().filter(Boolean) as Node_[];
    };
    const idle = labels({
      children: "Spremi",
      busyLabel: "Spremam",
      doneLabel: "Spremljeno",
    });
    expect(idle.map((n) => n.props["data-label"])).toEqual([
      "idle",
      "busy",
      "done",
    ]);
    expect(idle.map((n) => n.props["data-hidden"])).toEqual([
      undefined,
      "",
      "",
    ]);
    const busy = labels({
      children: "Spremi",
      busyLabel: "Spremam",
      doneLabel: "Spremljeno",
      busy: true,
    });
    expect(busy.map((n) => n.props["data-hidden"])).toEqual([
      "",
      undefined,
      "",
    ]);
    expect(busy[0]?.props["aria-hidden"]).toBe(true);
    expect(busy[1]?.props["aria-hidden"]).toBeUndefined();
    expect(
      Button({ busy: true, busyLabel: "Spremam", children: "Spremi" }).props,
    ).toMatchObject({ "aria-busy": true, "data-labelled": "" });
    const done = labels({
      children: "Spremi",
      doneLabel: "Spremljeno",
      done: true,
    });
    expect(done.map((n) => n.props["data-hidden"])).toEqual([
      "",
      "",
      undefined,
    ]);
  });

  it("has a danger tone", () => {
    expect(
      Button({ tone: "danger", children: "Odjavi me" }).props,
    ).toMatchObject({ "data-tone": "danger" });
  });
});
