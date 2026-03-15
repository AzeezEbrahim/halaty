"use client"

import { useEffect, useState, useCallback } from "react"
import { useTour, TourAlertDialog } from "@workspace/ui/components/tour"
import type { TourStep } from "@workspace/ui/components/tour"
import { useSidebar } from "@workspace/ui/components/sidebar"
import { useLocale } from "@/components/providers/locale-provider"
import { STORAGE_KEYS } from "@/lib/constants/storage-keys"

export function DashboardTour() {
  const { setSteps, isTourCompleted, setIsTourCompleted, currentStep, steps } = useTour()
  const { setOpen: setSidebarOpen, isMobile } = useSidebar()
  const { t, isRtl } = useLocale()
  const [showDialog, setShowDialog] = useState(false)

  // Check localStorage on mount
  useEffect(() => {
    const completed = localStorage.getItem(STORAGE_KEYS.TOUR_COMPLETED)
    if (!completed) {
      // Small delay to let the page render fully
      const timer = setTimeout(() => setShowDialog(true), 800)
      return () => clearTimeout(timer)
    }
  }, [])

  // Define steps with i18n and RTL-aware positioning
  // Profile completion step is only included if the element exists in the DOM
  const buildSteps = useCallback((): TourStep[] => {
    const sidePosition = isRtl ? "left" : "right"
    const profileIncomplete = !!document.getElementById("tour-profile-completion")

    const steps: TourStep[] = []

    // 1. Complete Your Profile (only if profile is incomplete)
    if (profileIncomplete) {
      steps.push({
        selectorId: "tour-profile-completion",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium flex items-center gap-2">
              {t("dashboardTour.step1.title")}
              <span className="text-xs font-medium text-red-500">
                {t("dashboardTour.step1.important")}
              </span>
            </h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step1.description")}
            </p>
          </div>
        ),
      })
    }

    // Remaining steps are always included
    steps.push(
      {
        selectorId: "tour-nav-documents",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step2.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step2.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-nav-imaging",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step3.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step3.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-nav-medications",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step4.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step4.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-nav-voice-notes",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step5.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step5.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-nav-case-studies",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step6.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step6.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-nav-shares",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step7.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step7.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-nav-ai-section",
        position: sidePosition,
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step8.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step8.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-profile-switcher",
        position: "bottom",
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step9.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step9.description")}
            </p>
          </div>
        ),
      },
      {
        selectorId: "tour-dashboard-overview",
        position: "bottom",
        content: (
          <div className="space-y-2">
            <h3 className="font-medium">{t("dashboardTour.step10.title")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("dashboardTour.step10.description")}
            </p>
          </div>
        ),
      },
    )

    return steps
  }, [t, isRtl])

  // Set steps when locale changes
  useEffect(() => {
    setSteps(buildSteps())
  }, [setSteps, buildSteps])

  // Dismiss tour entirely — persist and hide dialog
  const dismissTour = useCallback(() => {
    localStorage.setItem(STORAGE_KEYS.TOUR_COMPLETED, "true")
    setIsTourCompleted(true)
    setShowDialog(false)
  }, [setIsTourCompleted])

  // Handle skip from dialog
  const handleSkip = useCallback((isOpen: boolean) => {
    if (!isOpen) {
      dismissTour()
    }
  }, [dismissTour])

  // On mobile: expand sidebar for sidebar steps, collapse for content steps
  useEffect(() => {
    if (currentStep < 0 || !isMobile) return
    const step = steps[currentStep]
    if (!step) return
    const isContentStep = step.selectorId === "tour-profile-switcher" || step.selectorId === "tour-dashboard-overview"
    setSidebarOpen(!isContentStep)
  }, [currentStep, steps, isMobile, setSidebarOpen])

  // When tour starts, expand sidebar so nav items are visible
  const handleTourStart = useCallback(() => {
    setSidebarOpen(true)
  }, [setSidebarOpen])

  if (isTourCompleted && !showDialog) return null

  return (
    <>
      <TourAlertDialog
        isOpen={showDialog}
        setIsOpen={handleSkip}
        title={t("dashboardTour.dialogTitle")}
        description={t("dashboardTour.dialogDescription")}
        startLabel={t("dashboardTour.startTour")}
        skipLabel={t("dashboardTour.skipTour")}
      />
      <TourCompletionHandler onComplete={dismissTour} onStart={handleTourStart} />
    </>
  )
}

/**
 * Watches tour state and triggers callbacks on completion/start or close.
 */
function TourCompletionHandler({
  onComplete,
  onStart,
}: {
  onComplete: () => void
  onStart: () => void
}) {
  const { isActive } = useTour()
  const [wasActive, setWasActive] = useState(false)

  useEffect(() => {
    if (isActive && !wasActive) {
      onStart()
      setWasActive(true)
    }
    if (!isActive && wasActive) {
      // Tour ended (finished or closed mid-tour) — dismiss entirely
      onComplete()
      setWasActive(false)
    }
  }, [isActive, wasActive, onStart, onComplete])

  return null
}
