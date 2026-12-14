import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GA_ID, analyticsConsentPending, getAnalyticsConsent, initAnalytics, setAnalyticsConsent, trackEvent } from "./analytics";

const w = window as unknown as Record<string, unknown> & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

describe("opt-in web analytics (GA4)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.querySelectorAll(`script[data-ga="${GA_ID}"]`).forEach((el) => el.remove());
    delete w.dataLayer;
    delete w.gtag;
    delete w[`ga-disable-${GA_ID}`];
  });

  afterEach(() => {
    localStorage.clear();
    document.querySelectorAll(`script[data-ga="${GA_ID}"]`).forEach((el) => el.remove());
    delete w.dataLayer;
    delete w.gtag;
    delete w[`ga-disable-${GA_ID}`];
  });

  it("never loads gtag.js when consent is unset or denied", () => {
    expect(analyticsConsentPending()).toBe(true);
    expect(getAnalyticsConsent()).toBeNull();

    initAnalytics();
    expect(document.querySelector(`script[data-ga="${GA_ID}"]`)).toBeNull();
    expect(w.gtag).toBeUndefined();

    setAnalyticsConsent(false);
    expect(analyticsConsentPending()).toBe(false);
    expect(getAnalyticsConsent()).toBe("denied");
    expect(w[`ga-disable-${GA_ID}`]).toBe(true);

    initAnalytics();
    expect(document.querySelector(`script[data-ga="${GA_ID}"]`)).toBeNull();
  });

  it("loads gtag.js once after opt-in and tracks events only while granted", () => {
    setAnalyticsConsent(true);
    expect(analyticsConsentPending()).toBe(false);
    expect(getAnalyticsConsent()).toBe("granted");
    expect(localStorage.getItem("consentAsked")).toBe("1");
    expect(w[`ga-disable-${GA_ID}`]).toBe(false);

    const scripts = document.querySelectorAll(`script[data-ga="${GA_ID}"]`);
    expect(scripts.length).toBe(1);
    expect(scripts[0].getAttribute("src")).toContain(GA_ID);
    expect(typeof w.gtag).toBe("function");

    // Calling initAnalytics / setAnalyticsConsent(true) again stays idempotent.
    initAnalytics();
    expect(document.querySelectorAll(`script[data-ga="${GA_ID}"]`).length).toBe(1);

    const before = w.dataLayer!.length;
    trackEvent("download_click", { platform: "mac" });
    expect(w.dataLayer!.length).toBe(before + 1);
    for (const item of w.dataLayer!) {
      expect(Object.prototype.toString.call(item)).toBe("[object Arguments]");
      expect(Array.isArray(item)).toBe(false);
    }

    // Revoking stops subsequent events and flips ga-disable.
    setAnalyticsConsent(false);
    expect(getAnalyticsConsent()).toBe("denied");
    expect(w[`ga-disable-${GA_ID}`]).toBe(true);
    const afterRevoke = w.dataLayer!.length;
    trackEvent("download_click", { platform: "win" });
    expect(w.dataLayer!.length).toBe(afterRevoke);
  });
});
