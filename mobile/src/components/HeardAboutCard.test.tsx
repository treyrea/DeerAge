import React from "react";
import { StyleSheet, type ViewStyle } from "react-native";

import { HeardAboutCard } from "./HeardAboutCard";
import {
  HEARD_ABOUT_DELAY_MS,
  HEARD_ABOUT_OPTIONS,
  HEARD_ABOUT_THANKS_MS,
  useHeardAboutStore,
} from "../lib/heardAbout";
import { useSubscriptionStore } from "../state/subscriptionStore";

const mockSetAttributes = jest.fn((_attributes: Record<string, string>) => Promise.resolve());
const mockReadAd = jest.fn(() => Promise.resolve("denied"));

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    setAttributes: (attributes: Record<string, string>) => mockSetAttributes(attributes),
  },
}));

jest.mock("../lib/metaAttribution", () => ({
  readAdMeasurementState: () => mockReadAd(),
}));

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

jest.mock("expo-haptics", () => ({
  impactAsync: () => Promise.resolve(),
  ImpactFeedbackStyle: { Light: "light" },
}));

type Node = {
  props: { testID?: string; style?: unknown; onPress?: () => void; children?: unknown };
  findAll: (predicate: (node: Node) => boolean) => Node[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void | Promise<void>) => Promise<void> | void;
  create: (element: React.ReactElement) => {
    toJSON: () => unknown;
    root: Node;
    unmount: () => void;
  };
};

const flat = (style: unknown): ViewStyle => {
  const resolved = typeof style === "function" ? style({ pressed: false }) : style;
  return (StyleSheet.flatten(resolved as ViewStyle) ?? {}) as ViewStyle;
};

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

const mounted: ReturnType<typeof TestRenderer.create>[] = [];

async function renderCard(element: React.ReactElement) {
  let tree!: ReturnType<typeof TestRenderer.create>;
  await TestRenderer.act(async () => {
    tree = TestRenderer.create(element);
    await settle();
  });
  mounted.push(tree);
  return tree;
}

async function unmount(tree: ReturnType<typeof TestRenderer.create>) {
  const index = mounted.indexOf(tree);
  if (index >= 0) mounted.splice(index, 1);
  await TestRenderer.act(async () => {
    tree.unmount();
  });
}

beforeEach(async () => {
  jest.useRealTimers();
  mockSetAttributes.mockReset();
  mockSetAttributes.mockImplementation(() => Promise.resolve());
  mockReadAd.mockReset();
  mockReadAd.mockImplementation(() => Promise.resolve("denied"));
  useHeardAboutStore.setState({
    answer: null,
    sentToRevenueCat: false,
    leftResultUnanswered: false,
  });
  useSubscriptionStore.setState({ entitled: true, pendingPaywall: false });
  if (!useHeardAboutStore.persist.hasHydrated()) {
    await useHeardAboutStore.persist.rehydrate();
  }
});

afterEach(async () => {
  jest.useRealTimers();
  const trees = mounted.splice(0);
  if (trees.length === 0) return;
  await TestRenderer.act(async () => {
    for (const tree of trees) tree.unmount();
  });
});

describe("HeardAboutCard", () => {
  it("renders six tiles and Skip, each tile at least 48pt", async () => {
    useHeardAboutStore.setState({ leftResultUnanswered: true });
    const tree = await renderCard(<HeardAboutCard placement="home" paywallUp={false} />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("Where'd you hear about DeerAge?");
    expect(json).toContain("Skip");
    for (const option of HEARD_ABOUT_OPTIONS) {
      expect(json).toContain(option.label);
      const tile = tree.root.findAll((node) => node.props.testID === `heard-about-${option.value}`)[0];
      expect(tile).toBeTruthy();
      expect(flat(tile.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
    expect(HEARD_ABOUT_OPTIONS).toHaveLength(6);
    await unmount(tree);
  });

  it("stays hidden for a free hunter, a paywall, and an answer already saved", async () => {
    useHeardAboutStore.setState({ leftResultUnanswered: true });
    useSubscriptionStore.setState({ entitled: false });
    const free = await renderCard(<HeardAboutCard placement="home" paywallUp={false} />);
    expect(free.toJSON()).toBeNull();
    await unmount(free);

    useSubscriptionStore.setState({ entitled: true });
    const paywall = await renderCard(<HeardAboutCard placement="home" paywallUp />);
    expect(paywall.toJSON()).toBeNull();
    await unmount(paywall);

    useHeardAboutStore.setState({ answer: "skipped", leftResultUnanswered: false });
    const answered = await renderCard(<HeardAboutCard placement="home" paywallUp={false} />);
    expect(answered.toJSON()).toBeNull();
    await unmount(answered);
  });

  it("writes Skip to heard_about, says thanks, then leaves", async () => {
    jest.useFakeTimers();
    useHeardAboutStore.setState({ leftResultUnanswered: true });
    const tree = await renderCard(<HeardAboutCard placement="home" paywallUp={false} />);
    const skip = tree.root.findAll((node) => node.props.testID === "heard-about-skip")[0];
    await TestRenderer.act(async () => {
      skip.props.onPress?.();
      await settle();
    });
    expect(mockSetAttributes).toHaveBeenCalledWith({ heard_about: "skipped" });
    expect(useHeardAboutStore.getState().answer).toBe("skipped");
    expect(JSON.stringify(tree.toJSON())).toContain("Thanks");

    await TestRenderer.act(async () => {
      jest.advanceTimersByTime(HEARD_ABOUT_THANKS_MS);
    });
    expect(tree.toJSON()).toBeNull();
    await unmount(tree);
  });

  it("waits 4s on a result and stays down when the rating sheet was requested", async () => {
    jest.useFakeTimers();
    const waiting = await renderCard(
      <HeardAboutCard placement="result" paywallUp={false} ratingSettled ratingRequestedHere={false} />,
    );
    expect(waiting.toJSON()).toBeNull();
    await TestRenderer.act(async () => {
      jest.advanceTimersByTime(HEARD_ABOUT_DELAY_MS - 1);
    });
    expect(waiting.toJSON()).toBeNull();
    await TestRenderer.act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(JSON.stringify(waiting.toJSON())).toContain("Facebook");
    await unmount(waiting);

    const rated = await renderCard(
      <HeardAboutCard placement="result" paywallUp={false} ratingSettled ratingRequestedHere />,
    );
    await TestRenderer.act(async () => {
      jest.advanceTimersByTime(HEARD_ABOUT_DELAY_MS);
    });
    expect(rated.toJSON()).toBeNull();
    await unmount(rated);
  });
});
