import { useNotification } from "@/contexts/notification";
import { Analytics } from "@/utils/analytics";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { PurchasesPackage } from "react-native-purchases";
import { tokens, getContrastText } from "../theme/tokens";
import { useRevenueCat } from "../contexts/revenuecat";
import { useTheme } from "../contexts/themecontext";

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
}

export function PaywallModal({ visible, onClose }: PaywallModalProps) {
  const { theme, themeMode } = useTheme();
  const { showNotification } = useNotification();
  const isDark = themeMode === "dark";
  const { isPro, offerings, purchasePackage, restorePurchases } =
    useRevenueCat();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  console.log("📦 PaywallModal offerings:", offerings?.identifier);
  console.log(
    "📦 availablePackages:",
    offerings?.availablePackages?.map((p) => p.identifier),
  );
  // FIX: offerings from context is already the current PurchasesOffering object
  // so we can access availablePackages directly
  const availablePackages = offerings?.availablePackages || [];

  // Trial detection helpers
  const getTrialInfo = (pkg: PurchasesPackage) => {
    // Check if package has intro pricing (free trial)
    // introPrice can be a string or object depending on SDK version
    const introPrice = pkg.product.introPrice;
    if (!introPrice) return null;

    // Handle both string and object types
    const introPriceValue = typeof introPrice === "string" 
      ? parseFloat(introPrice) 
      : (introPrice as any).priceValue || (introPrice as any).price || 0;

    const isFreeIntro = introPriceValue === 0;
    if (!isFreeIntro) return null;

    // Extract trial length from introductory period
    // Try multiple paths for different SDK versions
    const introPeriod = (pkg.product as any).introductoryPrice;
    
    let trialLengthText = "7 days"; // default
    if (introPeriod) {
      const periodUnit = introPeriod.periodUnit || "D";
      const periodCount = introPeriod.periodNumberOfUnits || 7;
      
      if (periodUnit === "D") {
        trialLengthText = `${periodCount} day${periodCount > 1 ? "s" : ""}`;
      } else if (periodUnit === "W") {
        trialLengthText = `${periodCount} week${periodCount > 1 ? "s" : ""}`;
      } else if (periodUnit === "M") {
        trialLengthText = `${periodCount} month${periodCount > 1 ? "s" : ""}`;
      }
    }

    return {
      hasFreeTrial: true,
      periodUnit: trialLengthText,
      postTrialPrice: pkg.product.priceString,
    };
  };

  // Track when paywall is viewed
  useEffect(() => {
    if (visible) {
      Analytics.trackPaywallViewed("banner");
    }
  }, [visible]);

  const handlePurchase = async (pkg: PurchasesPackage) => {
    setLoading(true);
    setError(null);
    Analytics.trackPurchaseStarted(pkg.identifier, pkg.product.priceString);
    try {
      const result = await purchasePackage(pkg);
      if (result.success) {
        Analytics.trackPurchaseCompleted(
          pkg.identifier,
          pkg.product.priceString,
        );
        showNotification(
          "Welcome to Pro!",
          "You now have access to all premium sounds, features, and an ad-free experience!",
          "success",
        );
        onClose();
      } else if (result.error && result.error !== "cancelled") {
        Analytics.trackPurchaseFailed(pkg.identifier, result.error);
        showNotification("Purchase Failed", result.error, "error");
        setError(result.error);
      } else {
        Analytics.trackPurchaseFailed(pkg.identifier, "Purchase cancelled");
      }
    } catch (err: any) {
      setError(err?.message || "Unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    setLoading(true);
    Analytics.trackRestorePurchases(true);
    const result = await restorePurchases();
    setLoading(false);

    if (result.success) {
      onClose();
    }
  };

  const handleClose = () => {
    Analytics.trackPaywallDismissed();
    onClose();
  };

  // Don't show paywall if already pro
  if (isPro) {
    return null;
  }

  const features = [
    {
      icon: "musical-notes",
      text: "Access to all 44 premium sounds",
    },
    {
      icon: "infinite",
      text: "Unlimited offline sounds (free users: 1 only)",
    },
    {
      icon: "layers",
      text: "Sound mixing offline (free users: streaming only)",
    },
    {
      icon: "cloud-offline-outline",
      text: "Auto-save favorites for offline use",
    },
    {
      icon: "volume-mute",
      text: "No ads, ever",
    },
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <LinearGradient
          colors={
            isDark
              ? ["#0A0E1A", "#0F1628", "#141C2E", "#0A0E1A"]
              : ["#f0f3fa", "#e8ecf7", "#e0e6f3", "#d9dfef"]
          }
          style={[
            styles.content,
            {
              borderTopColor: theme.border,
            },
          ]}
          locations={[0, 0.3, 0.65, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        >
          {/* Close button */}
          <TouchableOpacity
            style={[styles.closeButton, { backgroundColor: theme.border }]}
            onPress={handleClose}
            disabled={loading}
          >
            <Ionicons name="close" size={24} color={theme.text} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.badge}>
                <Ionicons name="star" size={24} color="#6C7CE0" />
              </View>
              <Text style={[styles.title, { color: theme.text }]}>
                Upgrade to Nitefold Pro
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Save unlimited sounds offline • Advanced mixing • No ads
              </Text>
            </View>

            {/* Features */}
            <View style={styles.features}>
              {features.map((feature, index) => (
                <View key={index} style={styles.featureRow}>
                  <View style={styles.featureIcon}>
                    <Ionicons
                      name={feature.icon as any}
                      size={20}
                      color="#6C7CE0"
                    />
                  </View>
                  <Text style={[styles.featureText, { color: theme.text }]}>
                    {feature.text}
                  </Text>
                </View>
              ))}
            </View>

            {/* Error message */}
            {error && (
              <View
                style={{
                  marginBottom: 12,
                  padding: 10,
                  backgroundColor: "#fee",
                  borderRadius: 8,
                }}
              >
                <Text style={{ color: "#b00", textAlign: "center" }}>
                  Error: {error}
                </Text>
              </View>
            )}
            {/* Pricing */}
            {availablePackages.length > 0 ? (
              <View style={styles.pricingContainer}>
                {/* Main Pricing: Monthly and Yearly */}
                <View style={styles.pricing}>
                  {availablePackages
                    .filter(
                      (pkg: PurchasesPackage) =>
                        pkg.identifier === "$rc_monthly" ||
                        pkg.identifier === "$rc_annual",
                    )
                    .sort((a: PurchasesPackage, b: PurchasesPackage) => {
                      // Show yearly first, then monthly
                      if (a.identifier === "$rc_annual") return -1;
                      if (b.identifier === "$rc_annual") return 1;
                      return 0;
                    })
                    .map((pkg: PurchasesPackage) => {
                      const isYearly = pkg.identifier === "$rc_annual";
                      const trialInfo = isYearly ? getTrialInfo(pkg) : null;
                      
                      // Calculate savings for yearly
                      const monthlyPkg = availablePackages.find(
                        (p: PurchasesPackage) => p.identifier === "$rc_monthly",
                      );
                      const monthlyCost = monthlyPkg?.product.price || 0;
                      const yearlyCost = pkg.product.price || 0;
                      const monthlySavings = (
                        ((monthlyCost * 12 - yearlyCost) / (monthlyCost * 12)) *
                        100
                      ).toFixed(0);

                      return (
                        <View key={pkg.identifier}>
                          <TouchableOpacity
                            style={[
                              styles.priceButton,
                              { backgroundColor: theme.primary },
                              isYearly && styles.bestValueButton,
                            ]}
                            onPress={() => handlePurchase(pkg)}
                            disabled={loading}
                          >
                            {isYearly && (
                              <View style={styles.savingsBadge}>
                                <Text style={styles.savingsText}>
                                  Save {monthlySavings}%
                                </Text>
                              </View>
                            )}
                            {loading ? (
                              <ActivityIndicator color={getContrastText(theme.primary)} />
                            ) : (
                              <>
                                <Text style={[styles.priceTitle, { color: getContrastText(theme.primary) }]}>
                                  {isYearly ? "Yearly" : "Monthly"}
                                </Text>
                                <Text style={[styles.priceAmount, { color: getContrastText(theme.primary) }]}>
                                  {trialInfo
                                    ? `Free trial`
                                    : pkg.product.priceString}
                                </Text>
                                <Text style={[styles.priceSubtext, { color: getContrastText(theme.primary) }]}>
                                  {trialInfo
                                    ? `Then ${pkg.product.priceString}/year`
                                    : isYearly
                                    ? "per year"
                                    : `${(pkg.product.price / 12).toFixed(2)}$/month`}
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>

                          {/* Trial CTA Button */}
                          {isYearly && (
                            <TouchableOpacity
                              style={[
                                styles.ctaButton,
                                { backgroundColor: theme.primary },
                              ]}
                              onPress={() => handlePurchase(pkg)}
                              disabled={loading}
                            >
                              <Text
                                style={[
                                  styles.ctaButtonText,
                                  { color: getContrastText(theme.primary) },
                                ]}
                              >
                                {trialInfo ? "Start free trial" : "Subscribe"}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {/* Trial terms disclosure */}
                          {isYearly && trialInfo && (
                            <View style={[styles.trialTerms, { borderColor: theme.border }]}>
                              <Text style={[styles.trialTermsText, { color: theme.textSecondary }]}>
                                • {trialInfo.periodUnit} free trial
                              </Text>
                              <Text style={[styles.trialTermsText, { color: theme.textSecondary }]}>
                                • Then {trialInfo.postTrialPrice}/year
                              </Text>
                              <Text style={[styles.trialTermsText, { color: theme.textSecondary }]}>
                                • Cancel anytime before trial ends
                              </Text>
                            </View>
                          )}
                        </View>
                      );
                    })}
                </View>

                {/* Lifetime Option (Secondary CTA - Slightly Hidden) */}
                {availablePackages.find(
                  (pkg: PurchasesPackage) => pkg.packageType === "LIFETIME",
                ) && (
                  <View style={styles.lifetimeSection}>
                    <Text
                      style={[
                        styles.lifetimeLabel,
                        { color: theme.textSecondary },
                      ]}
                    >
                      Prefer to own it?
                    </Text>
                    <TouchableOpacity
                      style={[
                        styles.lifetimeButton,
                        { borderColor: theme.primary },
                      ]}
                      onPress={() =>
                        handlePurchase(
                          availablePackages.find(
                            (pkg: PurchasesPackage) =>
                              pkg.packageType === "LIFETIME",
                          )!,
                        )
                      }
                      disabled={loading}
                    >
                      {loading ? (
                        <ActivityIndicator color={theme.primary} />
                      ) : (
                        <>
                          <Text
                            style={[
                              styles.lifetimeTitle,
                              { color: theme.primary },
                            ]}
                          >
                            Lifetime Access
                          </Text>
                          <Text
                            style={[
                              styles.lifetimePrice,
                              { color: theme.primary },
                            ]}
                          >
                            {
                              availablePackages.find(
                                (pkg: PurchasesPackage) =>
                                  pkg.packageType === "LIFETIME",
                              )?.product.priceString
                            }
                            {" one-time"}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.primary} />
                <Text
                  style={[styles.loadingText, { color: theme.textSecondary }]}
                >
                  Loading offers...
                </Text>
              </View>
            )}

            {/* Restore button */}
            <TouchableOpacity
              style={styles.restoreButton}
              onPress={handleRestore}
              disabled={loading}
            >
              <Text style={[styles.restoreText, { color: theme.text }]}>
                Restore Purchases
              </Text>
            </TouchableOpacity>

            {/* Terms */}
            <Text style={[styles.terms, { color: theme.textSecondary }]}>
              Auto-renewing subscription. Cancel anytime. Terms apply.
            </Text>
          </ScrollView>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  content: {
    borderTopLeftRadius: tokens.radius.button,
    borderTopRightRadius: tokens.radius.button,
    padding: tokens.spacing.lg,
    paddingTop: tokens.spacing.sm,
    maxHeight: "90%",
    borderTopWidth: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-end",
    marginBottom: tokens.spacing.sm,
  },
  header: {
    alignItems: "center",
    marginBottom: tokens.spacing.lg,
  },
  badge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(108, 124, 224, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: tokens.spacing.md,
  },
  title: {
    fontSize: tokens.typography.headingLarge.fontSize,
    fontWeight: "bold",
    marginBottom: tokens.spacing.sm,
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
  },
  features: {
    marginBottom: tokens.spacing.lg,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: tokens.spacing.md,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(108, 124, 224, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: tokens.spacing.lg,
  },
  featureText: {
    fontSize: 15,
    flex: 1,
  },
  pricing: {
    gap: tokens.spacing.sm,
    marginBottom: tokens.spacing.lg,
  },
  pricingContainer: {
    marginBottom: tokens.spacing.lg,
  },
  priceButton: {
    padding: tokens.spacing.lg,
    borderRadius: tokens.radius.button,
    alignItems: "center",
    position: "relative",
  },
  bestValueButton: {
    borderWidth: 2,
    borderColor: "#6C7CE0",
  },
  savingsBadge: {
    position: "absolute",
    top: -10,
    right: 10,
    backgroundColor: "#7c6dd4",
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.sm,
    borderRadius: tokens.radius.button,
  },
  savingsText: {
    color: "white",
    fontSize: 11,
    fontWeight: "800",
  },
  priceTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: tokens.spacing.sm,
  },
  priceAmount: {
    fontSize: 28,
    fontWeight: "bold",
  },
  priceSubtext: {
    fontSize: 13,
    marginTop: tokens.spacing.sm,
  },
  ctaButton: {
    width: "100%",
    paddingVertical: tokens.spacing.md,
    borderRadius: tokens.radius.button,
    alignItems: "center",
    marginTop: tokens.spacing.md,
  },
  ctaButtonText: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  trialTerms: {
    marginTop: tokens.spacing.md,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.sm,
    borderLeftWidth: 2,
  },
  trialTermsText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: tokens.spacing.sm,
  },
  lifetimeSection: {
    alignItems: "center",
    gap: tokens.spacing.md,
  },
  lifetimeLabel: {
    fontSize: 13,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: tokens.spacing.sm,
  },
  lifetimeButton: {
    width: "100%",
    paddingVertical: tokens.spacing.md,
    paddingHorizontal: tokens.spacing.lg,
    borderRadius: tokens.radius.button,
    borderWidth: 2,
    alignItems: "center",
    backgroundColor: "transparent",
  },
  lifetimeTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: tokens.spacing.sm,
  },
  lifetimePrice: {
    fontSize: 14,
    fontWeight: "500",
  },
  loadingContainer: {
    padding: tokens.spacing.xxl,
    alignItems: "center",
  },
  loadingText: {
    marginTop: tokens.spacing.md,
    fontSize: 14,
  },
  restoreButton: {
    padding: tokens.spacing.lg,
    alignItems: "center",
  },
  restoreText: {
    fontSize: 16,
    fontWeight: "600",
  },
  terms: {
    fontSize: 12,
    textAlign: "center",
    marginTop: tokens.spacing.md,
    marginBottom: tokens.spacing.sm,
  },
});
