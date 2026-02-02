"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@workspace/ui/components/button";
import { PricingSection, type Plan } from "@workspace/ui/components/pricing-section";
import { IconHeart, IconArrowLeft } from "@tabler/icons-react";

const plans: Plan[] = [
  {
    name: "Free",
    info: "Perfect for getting started",
    price: { monthly: 0, yearly: 0 },
    features: [
      { text: "1 profile" },
      { text: "10 records (docs/imaging)", tooltip: "Upload up to 10 documents and imaging files" },
      { text: "100MB storage" },
      { text: "1 case study (2 records)", tooltip: "Create a medical case study with up to 2 records" },
      { text: "5 AI credits/month", tooltip: "AI-powered document analysis and insights" },
      { text: "1 share for 24 hours", tooltip: "Share your records with a doctor for 24 hours" },
    ],
    btn: {
      text: "Get Started",
      href: "/signup",
    },
  },
  {
    name: "Basic",
    info: "For individuals with more needs",
    price: { monthly: 49, yearly: 348 },
    features: [
      { text: "1 profile" },
      { text: "100 records", tooltip: "Upload up to 100 documents and imaging files" },
      { text: "10GB storage" },
      { text: "10 case studies", tooltip: "Create up to 10 medical case studies" },
      { text: "50 AI credits/month", tooltip: "AI-powered document analysis and insights" },
      { text: "Share via link/QR + custom expiry", tooltip: "Share records with custom expiration dates" },
    ],
    highlighted: true,
    btn: {
      text: "Get Started",
      href: "/signup",
    },
  },
  {
    name: "Family",
    info: "For families managing health together",
    price: { monthly: 99, yearly: 708 },
    features: [
      { text: "All basic features" },
      { text: "Up to 6 family members", tooltip: "1 owner + up to 5 family member profiles" },
      { text: "50GB storage" },
      { text: "200 AI credits/month", tooltip: "Shared pool of AI credits for the whole family" },
      { text: "Multi-profile dashboards", tooltip: "Color-coded dashboards for each family member" },
      { text: "Extended share expiration", tooltip: "Longer share durations for your records" },
    ],
    btn: {
      text: "Get Started",
      href: "/signup",
    },
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <div className="size-8 rounded-lg bg-foreground flex items-center justify-center">
              <IconHeart className="size-4 text-background" />
            </div>
            <span className="text-lg font-semibold tracking-tight">Halaty</span>
          </Link>

          <div className="flex items-center gap-4">
            <Link href="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Home
            </Link>
            <Button size="sm" asChild>
              <Link href="/signup">Get started</Link>
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-8 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl md:text-5xl font-semibold tracking-tight mb-4"
          >
            Simple, transparent pricing
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-lg text-muted-foreground"
          >
            Choose the plan that fits your health management needs
          </motion.p>
        </div>
      </section>

      {/* Pricing Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <PricingSection
          heading=""
          plans={plans}
          className="py-8"
        />
      </motion.div>

      {/* Currency Note */}
      <div className="text-center pb-8">
        <p className="text-sm text-muted-foreground">
          Prices shown in SAR (Saudi Riyal)
        </p>
      </div>

      {/* Footer */}
      <footer className="border-t border-border py-8 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="size-6 rounded bg-foreground flex items-center justify-center">
              <IconHeart className="size-3 text-background" />
            </div>
            <span className="text-sm font-medium">Halaty</span>
          </div>

          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link href="/contact" className="hover:text-foreground transition-colors">Contact</Link>
          </div>

          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} Halaty
          </p>
        </div>
      </footer>
    </div>
  );
}
