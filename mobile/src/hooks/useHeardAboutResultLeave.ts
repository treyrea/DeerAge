import { useEffect, useRef } from "react";
import { useNavigation } from "@react-navigation/native";
import { markHeardAboutLeftIfUnanswered } from "../lib/heardAbout";
import { useSubscriptionStore } from "../state/subscriptionStore";

/**
 * A paywall is pushed on top of the result, so the result stays on the stack.
 * beforeRemove runs when he actually leaves (Home, another scan, Done).
 */
export function useHeardAboutResultLeave(finished: boolean): void {
  const navigation = useNavigation();
  const finishedRef = useRef(finished);
  finishedRef.current = finished;

  useEffect(() => {
    return navigation.addListener("beforeRemove", () => {
      if (!finishedRef.current) return;
      markHeardAboutLeftIfUnanswered(useSubscriptionStore.getState().entitled);
    });
  }, [navigation]);
}
