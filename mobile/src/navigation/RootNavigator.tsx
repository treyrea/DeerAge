/**
 * Navigation Structure for DeerAge App
 * Hybrid approach: Bottom tabs for main screens, hidden during capture flow
 */

import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HomeScreen } from "../screens/HomeScreen";
import { ModeSelectScreen } from "../screens/ModeSelectScreen";
import { DeerCameraScreen } from "../screens/DeerCameraScreen";
import { PhotoSelectScreen } from "../screens/PhotoSelectScreen";
import { ProcessingScreen } from "../screens/ProcessingScreen";
import { ResultsScreen } from "../screens/ResultsScreen";
import { AgeResultScreen } from "../screens/AgeResultScreen";
import { AddAnglesScreen } from "../screens/AddAnglesScreen";
import { HistoryScreen } from "../screens/HistoryScreen";
import { HistoryDetailScreen } from "../screens/HistoryDetailScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { OfflineAgeGuideScreen } from "../screens/OfflineAgeGuideScreen";
import { OnboardingScreen } from "../screens/OnboardingScreen";
import { QuickCheckCameraScreen } from "../screens/QuickCheckCameraScreen";
import { QuickCheckResultScreen } from "../screens/QuickCheckResultScreen";
import { DeerScoringResult } from "../types/deer-scoring";
import type { QuickAgeResult } from "../api/quick-age-check";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { TierPaywallScreen } from "../screens/TierPaywallScreen";
import { ManageSubscriptionScreen } from "../screens/ManageSubscriptionScreen";
import { MessagesScreen } from "../screens/MessagesScreen";
import { FeedScreen } from "../screens/FeedScreen";
import { MultiPhotoScreen } from "../screens/MultiPhotoScreen";
import { HitListScreen } from "../screens/HitListScreen";
import { BuckScreen } from "../screens/BuckScreen";
import { NameBuckScreen } from "../screens/NameBuckScreen";
import type { PaywallResultSummary } from "../lib/products";

// Stack param lists
export type HomeStackParamList = {
  HomeMain: undefined;
  Onboarding: { edit?: boolean } | undefined;
  ModeSelect: { mode: "age" | "score" };
  Camera: undefined;
  PhotoSelect: undefined;
  Processing: undefined;
  Results: undefined;
  AddAngles: undefined;
  AgeResults: undefined;
  OfflineAgeGuide: undefined;
  QuickCheckCamera: undefined;
  QuickCheckResult: { result: QuickAgeResult; imageUri: string };
  TierPaywall: { reason?: string; resultSummary?: PaywallResultSummary };
  Feed: undefined;
  MultiPhoto: { uris?: string[]; known?: import("../types/deer-scoring").OwnAgeRead[] } | undefined;
  HitList: undefined;
  Buck: { buckId: string };
  NameBuck: undefined;
};

export type HistoryStackParamList = {
  HistoryMain: undefined;
  HistoryDetail: { result?: DeerScoringResult; shotId?: string };
  MultiPhoto: { uris?: string[]; known?: import("../types/deer-scoring").OwnAgeRead[] } | undefined;
  HitList: undefined;
  Buck: { buckId: string };
  NameBuck: undefined;
};

export type SettingsStackParamList = {
  SettingsMain: undefined;
  ManageSubscription: undefined;
  Messages: undefined;
};

// Combined type for backward compatibility
export type RootStackParamList = HomeStackParamList & HistoryStackParamList & SettingsStackParamList & {
  Home: undefined;
  History: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const HistoryStack = createNativeStackNavigator<HistoryStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();

// Home stack navigator - contains all capture flow screens
const HomeStackNavigator = () => {
  return (
    <HomeStack.Navigator
      screenOptions={{
        headerShown: false,
        animation: "fade",
        contentStyle: { backgroundColor: "#2B3420" },
      }}
    >
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />
      <HomeStack.Screen name="Onboarding" component={OnboardingScreen} />
      <HomeStack.Screen name="ModeSelect" component={ModeSelectScreen} />
      <HomeStack.Screen name="Camera" component={DeerCameraScreen} />
      <HomeStack.Screen name="PhotoSelect" component={PhotoSelectScreen} />
      <HomeStack.Screen name="MultiPhoto" component={MultiPhotoScreen} />
      <HomeStack.Screen name="HitList" component={HitListScreen} />
      <HomeStack.Screen name="Buck" component={BuckScreen} />
      <HomeStack.Screen name="NameBuck" component={NameBuckScreen} />
      <HomeStack.Screen name="Processing" component={ProcessingScreen} />
      <HomeStack.Screen name="Results" component={ResultsScreen} />
      <HomeStack.Screen name="AddAngles" component={AddAnglesScreen} />
      <HomeStack.Screen name="AgeResults" component={AgeResultScreen} />
      <HomeStack.Screen name="OfflineAgeGuide" component={OfflineAgeGuideScreen} />
      <HomeStack.Screen name="QuickCheckCamera" component={QuickCheckCameraScreen} />
      <HomeStack.Screen name="QuickCheckResult" component={QuickCheckResultScreen} />
      <HomeStack.Screen name="Feed" component={FeedScreen} />
      <HomeStack.Screen
        name="TierPaywall"
        component={TierPaywallScreen}
        options={{ presentation: "modal" }}
      />
    </HomeStack.Navigator>
  );
};

// History stack navigator
const HistoryStackNavigator = () => {
  return (
    <HistoryStack.Navigator
      screenOptions={{
        headerShown: false,
        animation: "fade",
        contentStyle: { backgroundColor: "#2B3420" },
      }}
    >
      <HistoryStack.Screen name="HistoryMain" component={HistoryScreen} />
      <HistoryStack.Screen name="HistoryDetail" component={HistoryDetailScreen} />
      <HistoryStack.Screen name="MultiPhoto" component={MultiPhotoScreen} />
      <HistoryStack.Screen name="HitList" component={HitListScreen} />
      <HistoryStack.Screen name="Buck" component={BuckScreen} />
      <HistoryStack.Screen name="NameBuck" component={NameBuckScreen} />
    </HistoryStack.Navigator>
  );
};

// Settings stack navigator
const SettingsStackNavigator = () => {
  return (
    <SettingsStack.Navigator
      screenOptions={{
        headerShown: false,
        animation: "fade",
        contentStyle: { backgroundColor: "#2B3420" },
      }}
    >
      <SettingsStack.Screen name="SettingsMain" component={SettingsScreen} />
      <SettingsStack.Screen name="ManageSubscription" component={ManageSubscriptionScreen} />
      <SettingsStack.Screen name="Messages" component={MessagesScreen} />
    </SettingsStack.Navigator>
  );
};

export const RootNavigator = () => {
  const insets = useSafeAreaInsets();
  const historyCount = useDeerScoringStore((s) => s.history.length);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#1a1f16",
          borderTopColor: "#3D4A2F",
          borderTopWidth: 1,
          height: 60 + insets.bottom,
          paddingBottom: insets.bottom,
          paddingTop: 8,
        },
        tabBarActiveTintColor: "#D4AF37",
        tabBarInactiveTintColor: "#C9B48F",
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginTop: 2,
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = "home";

          if (route.name === "Home") {
            iconName = focused ? "home" : "home-outline";
          } else if (route.name === "History") {
            iconName = focused ? "time" : "time-outline";
          } else if (route.name === "Settings") {
            iconName = focused ? "settings" : "settings-outline";
          }

          return <Ionicons name={iconName} size={24} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeStackNavigator}
        options={({ route }) => ({
          tabBarLabel: "Home",
          // Hide tab bar when in capture flow (any screen beyond HomeMain)
          tabBarStyle: ((navRoute) => {
            const routeName = getFocusedRouteNameFromRoute(navRoute) ?? "HomeMain";
            const hideOnScreens = [
              "ModeSelect",
              "Camera",
              "PhotoSelect",
              "MultiPhoto",
              "HitList",
              "Buck",
              "NameBuck",
              "Processing",
              "Results",
              "AddAngles",
              "AgeResults",
              "OfflineAgeGuide",
              "Onboarding",
              "QuickCheckCamera",
              "QuickCheckResult",
              "TierPaywall",
            ];
            if (hideOnScreens.includes(routeName)) {
              return { display: "none" };
            }
            return {
              backgroundColor: "#1a1f16",
              borderTopColor: "#3D4A2F",
              borderTopWidth: 1,
              height: 60 + insets.bottom,
              paddingBottom: insets.bottom,
              paddingTop: 8,
            };
          })(route),
        })}
      />
      <Tab.Screen
        name="History"
        component={HistoryStackNavigator}
        options={({ route }) => ({
          tabBarLabel: "History",
          tabBarBadge: historyCount > 0 ? historyCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: "#D4AF37",
            color: "#1a1f16",
            fontSize: 10,
            fontWeight: "bold",
            minWidth: 18,
            height: 18,
            borderRadius: 9,
          },
          // Hide tab bar on detail view
          tabBarStyle: ((navRoute) => {
            const routeName = getFocusedRouteNameFromRoute(navRoute) ?? "HistoryMain";
            if (routeName === "HistoryDetail" || routeName === "MultiPhoto" || routeName === "HitList" || routeName === "Buck" || routeName === "NameBuck") {
              return { display: "none" };
            }
            return {
              backgroundColor: "#1a1f16",
              borderTopColor: "#3D4A2F",
              borderTopWidth: 1,
              height: 60 + insets.bottom,
              paddingBottom: insets.bottom,
              paddingTop: 8,
            };
          })(route),
        })}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsStackNavigator}
        options={{
          tabBarLabel: "Settings",
        }}
      />
    </Tab.Navigator>
  );
};

