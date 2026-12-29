import { reportEmailOrNull } from "./email-report";

jest.mock("expo-image-manipulator", () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: "jpeg" },
}));
jest.mock("./community", () => ({ resolveAppUserId: jest.fn(async () => "local-user") }));
jest.mock("./proxy", () => ({ apiBaseUrl: () => "https://example.test" }));

test("report email validation matches the opt-in rule", () => {
  expect(reportEmailOrNull("Hunter@Example.com")).toBe("hunter@example.com");
  expect(reportEmailOrNull("not-an-email")).toBe("invalid");
});
